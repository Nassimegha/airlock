// Firestore access for teams, policies, invites and privacy receipts.
// Schema (see firestore.rules):
//   users/{uid}                         { teamId, updatedAt }
//   teams/{teamId}                      { name, createdAt, memberUids[] }
//   teams/{teamId}/policies/default     { name, customTerms[], entityTypes[], locales?, scoreThreshold?,
//                                         maskingMode?, updatedAt, updatedBy }
//   invites/{code}                      { teamId, createdBy, createdAt, expiresAt, maxUses, uses, revoked }
//   teams/{teamId}/receipts/{id}        { createdAt, surface, route, entityCounts, piiSent=0, payloadSha256,
//                                         latencyMs, protectionLevel, model?, grounded?, queuedOffline?, uid, demo? }
// Receipts, policies and invites NEVER contain raw sensitive text: only counts, a hash and metadata.
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type DocumentReference,
  type Query,
} from 'firebase/firestore';
import { db } from './firebase';
import type { PrivacyReceipt, Team, TeamPolicy } from './types';
import { DEFAULT_MASKED_TYPES } from './types';
import { DEFAULT_LOCALES } from './locales';
import { DEFAULT_CUSTOM_TERMS } from './samples';
import type { ReceiptDraft } from './pipeline';
import {
  JoinTeamError,
  SwitchTeamError,
  generateInviteCode,
  normalizeInviteCode,
  normalizePolicyPatch,
  validateInviteJoin,
  validateInviteOptions,
  type InviteOptions,
  type PolicyPatch,
  type TeamInvite,
} from './teams';

/** Fictional demo team created on first sign-in. */
export const DEMO_TEAM_NAME = 'Meridian Legal Partners';
export const DEFAULT_POLICY_ID = 'default';

export const userRef = (uid: string) => doc(db, 'users', uid);
export const teamRef = (teamId: string) => doc(db, 'teams', teamId);
export const policyRef = (teamId: string, policyId = DEFAULT_POLICY_ID) =>
  doc(db, 'teams', teamId, 'policies', policyId) as DocumentReference<Omit<TeamPolicy, 'id'>>;
export const receiptsQuery = (teamId: string, max = 50) =>
  query(collection(db, 'teams', teamId, 'receipts'), orderBy('createdAt', 'desc'), limit(max)) as Query<
    Omit<PrivacyReceipt, 'id'>
  >;

/** Live policy updates. Returns an unsubscribe function. */
export function watchPolicy(
  teamId: string,
  next: (policy: Omit<TeamPolicy, 'id'> | null) => void,
  onError?: (code: string) => void
): () => void {
  return onSnapshot(
    policyRef(teamId),
    (snap) => next(snap.exists() ? snap.data() : null),
    (err) => onError?.(err.code)
  );
}

/** Live list of the latest receipts. Returns an unsubscribe function. */
export function watchReceipts(
  teamId: string,
  next: (rows: (Omit<PrivacyReceipt, 'id'> & { id: string; demo?: boolean })[]) => void,
  onError?: (code: string) => void,
  max = 50
): () => void {
  return onSnapshot(
    receiptsQuery(teamId, max),
    (snap) => next(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => onError?.(err.code)
  );
}

/** Returns the user's team id, creating a demo team + default policy on first sign-in. */
export async function ensureUserTeam(uid: string): Promise<string> {
  const u = await getDoc(userRef(uid));
  const existing = u.exists() ? (u.data().teamId as string | undefined) : undefined;
  if (existing) return existing;

  const tRef = doc(collection(db, 'teams'));
  await setDoc(tRef, { name: DEMO_TEAM_NAME, createdAt: serverTimestamp(), memberUids: [uid] });
  await setDoc(policyRef(tRef.id), {
    name: 'Default policy',
    customTerms: [...DEFAULT_CUSTOM_TERMS],
    entityTypes: DEFAULT_MASKED_TYPES,
    locales: [...DEFAULT_LOCALES],
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  });
  await setDoc(userRef(uid), { teamId: tRef.id, updatedAt: serverTimestamp() });
  return tRef.id;
}

/**
 * Saves the team policy. Optional fields (`locales`, `scoreThreshold`,
 * `maskingMode`) are kept as stored when omitted. `watchPolicy` returns the
 * stored document, so new fields flow to listeners without further changes.
 */
export async function savePolicy(teamId: string, uid: string, patch: PolicyPatch): Promise<void> {
  const p = normalizePolicyPatch(patch);
  await setDoc(
    policyRef(teamId),
    {
      name: 'Default policy',
      customTerms: p.customTerms,
      entityTypes: p.entityTypes,
      ...(p.locales ? { locales: p.locales } : {}),
      ...(p.scoreThreshold !== undefined ? { scoreThreshold: p.scoreThreshold } : {}),
      ...(p.maskingMode ? { maskingMode: p.maskingMode } : {}),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    },
    { merge: true }
  );
}

// ---------------------------------------------------------------------------------------------
// Team spaces: invites, join, switch
// ---------------------------------------------------------------------------------------------

export const inviteRef = (code: string) => doc(db, 'invites', normalizeInviteCode(code));

/** Member-only invite query. Sorted client-side so no composite index is needed. */
export const invitesQuery = (teamId: string) =>
  query(collection(db, 'invites'), where('teamId', '==', teamId), limit(20));

function toTeamInvite(code: string, data: Record<string, unknown>): TeamInvite {
  const ms = (v: unknown): number | null => {
    if (v instanceof Timestamp) return v.toMillis();
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    return null;
  };
  return {
    code,
    teamId: String(data.teamId ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: ms(data.createdAt),
    expiresAt: ms(data.expiresAt),
    maxUses: Number(data.maxUses) || 0,
    uses: Number(data.uses) || 0,
    revoked: !!data.revoked,
  };
}

/**
 * Creates an invite for a team (caller must be a member, enforced by rules).
 * Returns the code to share out-of-band.
 */
export async function createInvite(teamId: string, uid: string, opts: InviteOptions): Promise<string> {
  const { maxUses, daysValid } = validateInviteOptions(opts);
  const code = generateInviteCode();
  await setDoc(inviteRef(code), {
    teamId,
    createdBy: uid,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + daysValid * 86400000),
    maxUses,
    uses: 0,
    revoked: false,
  });
  return code;
}

/** Lists a team's invites, newest first. Members only (enforced by rules). */
export async function listInvites(teamId: string): Promise<TeamInvite[]> {
  const snap = await getDocs(invitesQuery(teamId));
  return snap.docs
    .map((d) => toTeamInvite(d.id, d.data()))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** Revokes an invite. Only a member of the invite's team may revoke (rules). */
export async function revokeInvite(code: string): Promise<void> {
  await updateDoc(inviteRef(code), { revoked: true });
}

/**
 * Joins the team behind an invite code. One transaction: reads the invite,
 * checks validity, appends the uid to memberUids and consumes one use.
 * Returns the joined teamId, or throws a JoinTeamError.
 */
export async function joinTeam(code: string, uid: string): Promise<string> {
  const ref = inviteRef(code);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const invite = snap.exists() ? toTeamInvite(snap.id, snap.data()) : null;
      // The team read must precede validation: already-member needs memberUids.
      const teamId = invite?.teamId ?? '';
      const teamSnap = invite ? await tx.get(teamRef(teamId)) : null;
      const memberUids =
        teamSnap?.exists() && Array.isArray(teamSnap.data().memberUids)
          ? (teamSnap.data().memberUids as string[])
          : [];
      const valid = validateInviteJoin(invite, memberUids, uid);
      if (!teamSnap?.exists()) throw new JoinTeamError('invalid-code', 'No invite uses this code.');
      tx.update(teamRef(teamId), { memberUids: [...memberUids, uid] });
      tx.update(ref, { uses: valid.uses + 1 });
      return teamId;
    });
  } catch (err) {
    if (err instanceof JoinTeamError) throw err;
    // Rules hide dead invites (revoked/expired/exhausted read as denied), so a
    // denial means the code cannot be used. Never leak which reason it was.
    // Anything else (network, …) is rethrown untouched.
    if ((err as { code?: string } | null)?.code === 'permission-denied') {
      throw new JoinTeamError('invalid-code', 'This invite is invalid, expired, or out of uses.');
    }
    throw err;
  }
}

/** Teams the user belongs to, for the team switcher. */
export async function listMyTeams(uid: string): Promise<Team[]> {
  const snap = await getDocs(query(collection(db, 'teams'), where('memberUids', 'array-contains', uid), limit(20)));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      name: String(data.name ?? 'Untitled team'),
      createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : data.createdAt ?? null,
      memberUids: Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [],
    };
  });
}

/**
 * Switches the user's current team. Only into teams the user belongs to
 * (checked here and enforced by rules). Callers reload so listeners rebind.
 */
export async function switchTeam(uid: string, teamId: string): Promise<void> {
  const snap = await getDoc(teamRef(teamId));
  const memberUids = snap.exists() && Array.isArray(snap.data().memberUids) ? snap.data().memberUids : [];
  if (!snap.exists() || !memberUids.includes(uid)) throw new SwitchTeamError();
  await updateDoc(userRef(uid), { teamId, updatedAt: serverTimestamp() });
}

/** Only whitelisted, non-textual fields are written, whatever the caller passes. */
export function toReceiptDoc(r: ReceiptDraft, uid: string) {
  return {
    createdAt: serverTimestamp(),
    surface: r.surface,
    route: r.route,
    entityCounts: Object.fromEntries(Object.entries(r.entityCounts).map(([k, v]) => [k, Number(v) || 0])),
    piiSent: 0 as const,
    payloadSha256: r.payloadSha256,
    latencyMs: Math.max(0, Math.round(r.latencyMs)),
    protectionLevel: r.protectionLevel,
    model: r.model ?? '',
    grounded: !!r.grounded,
    queuedOffline: !!r.queuedOffline,
    uid,
  };
}

export async function saveReceipt(teamId: string, uid: string, r: ReceiptDraft): Promise<void> {
  if (r.piiSent !== 0) throw new Error('Refusing to store a receipt with piiSent != 0');
  await addDoc(collection(db, 'teams', teamId, 'receipts'), toReceiptDoc(r, uid));
}

/** Seeds 5 fake receipts (spread over the last days) for the demo dashboard. */
export async function seedDemoReceipts(teamId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  const now = Date.now();
  const fake: Array<Partial<ReceiptDraft> & { ago: number }> = [
    { ago: 3.2, surface: 'web', route: 'cloud', protectionLevel: 'full', entityCounts: { PERSON: 4, NATIONAL_ID: 1, PHONE: 1, BANK_ACCOUNT: 2, HEALTH: 2 }, latencyMs: 2140, grounded: true },
    { ago: 2.6, surface: 'extension', route: 'local', protectionLevel: 'full', entityCounts: { PERSON: 2, EMAIL: 1, DATE: 1 }, latencyMs: 860 },
    { ago: 1.9, surface: 'web', route: 'local', protectionLevel: 'full', entityCounts: { PERSON: 3, HEALTH: 3, ADDRESS: 2, NATIONAL_ID: 1 }, latencyMs: 1320 },
    { ago: 1.1, surface: 'android', route: 'cloud', protectionLevel: 'basic', entityCounts: { PHONE: 2, MONEY: 1, IBAN: 1, CARD: 1 }, latencyMs: 1780 },
    { ago: 0.4, surface: 'extension', route: 'cloud', protectionLevel: 'full', entityCounts: { PERSON: 2, CUSTOM: 2, ID: 1, PASSPORT: 1 }, latencyMs: 1990 },
  ];
  for (const f of fake) {
    const ref = doc(collection(db, 'teams', teamId, 'receipts'));
    batch.set(ref, {
      createdAt: Timestamp.fromMillis(now - f.ago * 86400000),
      surface: f.surface,
      route: f.route,
      entityCounts: f.entityCounts,
      piiSent: 0,
      payloadSha256: fakeSha(ref.id),
      latencyMs: f.latencyMs,
      protectionLevel: f.protectionLevel,
      model: f.route === 'local' ? 'gemini-nano (on-device)' : 'gemini-3.5-flash-lite',
      grounded: !!f.grounded,
      queuedOffline: false,
      uid,
      demo: true,
    });
  }
  await batch.commit();
}

function fakeSha(seed: string): string {
  let h = 0x811c9dc5;
  let out = '';
  for (let i = 0; i < 64; i++) {
    h ^= seed.charCodeAt(i % seed.length) + i;
    h = Math.imul(h, 0x01000193) >>> 0;
    out += (h & 0xf).toString(16);
  }
  return out;
}

export function receiptDate(createdAt: unknown): Date | null {
  if (!createdAt) return null;
  if (createdAt instanceof Timestamp) return createdAt.toDate();
  if (typeof createdAt === 'number' || typeof createdAt === 'string') return new Date(createdAt);
  const anyTs = createdAt as { toDate?: () => Date };
  return anyTs.toDate ? anyTs.toDate() : null;
}
