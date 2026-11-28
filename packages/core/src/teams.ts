// Team spaces: invite codes, join validation and policy patch normalization.
// Pure logic (no Firebase, no React): safe to import anywhere, including tests.
// The Firestore layer (./firestore) uses these helpers; the same rules are
// mirrored in firestore.rules. See docs/plan-team-spaces.md.
import type { EntityType, LocaleId, SealMode } from './types';
import { normalizeLocales } from './locales';
import { DEFAULT_BLOCK_THRESHOLD } from './guard/privacyScore';

/** Invite codes are 10 chars from an unambiguous alphabet (no 0/O/1/I). */
export const INVITE_CODE_LENGTH = 10;
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Bounds mirrored by firestore.rules (maxUses 1-50, expiry within 30 days). */
export const INVITE_MIN_USES = 1;
export const INVITE_MAX_USES = 50;
export const INVITE_MAX_DAYS_VALID = 30;

/** A team invite, with timestamps as epoch milliseconds. */
export interface TeamInvite {
  code: string;
  teamId: string;
  createdBy: string;
  createdAt: number | null;
  expiresAt: number | null;
  maxUses: number;
  uses: number;
  revoked: boolean;
}

/** Typed join failures, one error sentence per case in the UI. */
export type JoinTeamErrorCode = 'invalid-code' | 'expired' | 'exhausted' | 'revoked' | 'already-member';

export class JoinTeamError extends Error {
  readonly code: JoinTeamErrorCode;
  constructor(code: JoinTeamErrorCode, message: string) {
    super(message);
    this.name = 'JoinTeamError';
    this.code = code;
  }
}

/** Typed team-switch failure. */
export class SwitchTeamError extends Error {
  readonly code = 'not-member' as const;
  constructor(message = 'You are not a member of that team.') {
    super(message);
    this.name = 'SwitchTeamError';
  }
}

/**
 * Generates an unguessable invite code. `randomByte` is injectable for tests;
 * by default it uses crypto.getRandomValues.
 */
export function generateInviteCode(randomByte?: () => number): string {
  const next =
    randomByte ??
    (() => {
      const b = new Uint8Array(1);
      crypto.getRandomValues(b);
      return b[0] as number;
    });
  let code = '';
  // The 32-char alphabet divides 256 evenly, so a plain modulo is unbiased.
  while (code.length < INVITE_CODE_LENGTH) {
    code += INVITE_ALPHABET[(next() % 256) % INVITE_ALPHABET.length];
  }
  return code;
}

/** True when the value looks like an invite code (shape only, not validity). */
export function isInviteCodeShape(code: string): boolean {
  const c = normalizeInviteCode(code);
  if (c.length !== INVITE_CODE_LENGTH) return false;
  for (const ch of c) {
    if (!INVITE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

/** Trims, uppercases and strips inner whitespace so pasted codes still join. */
export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '');
}

export interface InviteOptions {
  maxUses: number;
  daysValid: number;
}

/** Validates invite options the same way on the client and in the rules. */
export function validateInviteOptions(opts: InviteOptions): { maxUses: number; daysValid: number } {
  const maxUses = Math.floor(opts.maxUses);
  const daysValid = Number(opts.daysValid);
  if (!Number.isInteger(maxUses) || maxUses < INVITE_MIN_USES || maxUses > INVITE_MAX_USES) {
    throw new Error(`Invite uses must be between ${INVITE_MIN_USES} and ${INVITE_MAX_USES}.`);
  }
  if (!Number.isFinite(daysValid) || daysValid <= 0 || daysValid > INVITE_MAX_DAYS_VALID) {
    throw new Error(`Invite expiry must be between 0 and ${INVITE_MAX_DAYS_VALID} days.`);
  }
  return { maxUses, daysValid };
}

/**
 * Validates a join attempt against an invite snapshot. Returns the invite when
 * the join may proceed, otherwise throws a JoinTeamError. `nowMs` defaults to
 * Date.now() and is injectable for tests.
 */
export function validateInviteJoin(
  invite: TeamInvite | null,
  memberUids: readonly string[],
  uid: string,
  nowMs: number = Date.now()
): TeamInvite {
  if (!invite) throw new JoinTeamError('invalid-code', 'No invite uses this code.');
  if (invite.revoked) throw new JoinTeamError('revoked', 'This invite was revoked.');
  if (invite.expiresAt != null && invite.expiresAt <= nowMs) {
    throw new JoinTeamError('expired', 'This invite has expired.');
  }
  if (invite.uses >= invite.maxUses) throw new JoinTeamError('exhausted', 'This invite has no uses left.');
  if (memberUids.includes(uid)) throw new JoinTeamError('already-member', 'You are already a member of this team.');
  return invite;
}

// ---------------------------------------------------------------------------------------------
// Policy patch normalization (shared by savePolicy and tests)
// ---------------------------------------------------------------------------------------------

export interface PolicyPatch {
  customTerms: string[];
  entityTypes: EntityType[];
  locales?: LocaleId[];
  scoreThreshold?: number;
  maskingMode?: SealMode;
}

export interface NormalizedPolicyPatch {
  customTerms: string[];
  entityTypes: EntityType[];
  locales?: LocaleId[];
  scoreThreshold?: number;
  maskingMode?: SealMode;
}

/** Clamps any value to a whole 0-100 threshold; undefined stays undefined. */
export function normalizeScoreThreshold(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/** Keeps a valid masking mode; anything else stays undefined (stored value kept). */
export function normalizeMaskingMode(value: unknown): SealMode | undefined {
  return value === 'tokens' || value === 'fakes' ? value : undefined;
}

/**
 * Effective seal mode. Precedence: team policy > Remote Config default >
 * 'tokens'. Every input is normalized, so garbage can never enable fakes.
 */
export function resolveSealMode(policyMode?: unknown, rcDefault?: unknown): SealMode {
  return normalizeMaskingMode(policyMode) ?? normalizeMaskingMode(rcDefault) ?? 'tokens';
}

/**
 * Effective score threshold. Precedence: team policy > fallback
 * (DEFAULT_BLOCK_THRESHOLD). Always a whole 0-100 number.
 */
export function resolveScoreThreshold(policyThreshold?: unknown, fallback = DEFAULT_BLOCK_THRESHOLD): number {
  return normalizeScoreThreshold(policyThreshold) ?? normalizeScoreThreshold(fallback) ?? 50;
}

/**
 * Normalizes a policy patch exactly as savePolicy stores it: terms are
 * trimmed, empties dropped, capped at 200; locales normalized; the threshold
 * clamped to 0-100; an invalid masking mode dropped.
 */
export function normalizePolicyPatch(patch: PolicyPatch): NormalizedPolicyPatch {
  const locales = patch.locales === undefined ? undefined : (normalizeLocales(patch.locales) ?? []);
  const scoreThreshold = normalizeScoreThreshold(patch.scoreThreshold);
  const maskingMode = normalizeMaskingMode(patch.maskingMode);
  return {
    customTerms: patch.customTerms.map((t) => t.trim()).filter(Boolean).slice(0, 200),
    entityTypes: patch.entityTypes,
    ...(locales ? { locales } : {}),
    ...(scoreThreshold !== undefined ? { scoreThreshold } : {}),
    ...(maskingMode ? { maskingMode } : {}),
  };
}
