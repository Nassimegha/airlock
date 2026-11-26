# Team spaces backend — design for Phase 3

V2 requires team spaces: create/join a team with an invite code, shared policy,
shared receipts. This is the design the Phase 3 agent implements (adjust only
with a stated reason). Nothing here is built yet.

## Schema (additive, current solo-team data keeps working)

- `teams/{teamId}` (exists): `{ name, createdAt, memberUids[] }`.
- `teams/{teamId}/policies/{policyId}` (exists): add nothing here; invite state
  lives outside policies so policy listeners stay small.
- `invites/{code}` (new): `{ teamId, createdBy (uid), createdAt, expiresAt,
  maxUses, uses, revoked (bool) }`. `code`: 10 chars from an unambiguous
  alphabet (no 0/O/1/I), generated client-side with `crypto.getRandomValues`.
  Codes are unguessable capabilities: anyone holding a valid code may join once.

## Rules (extend `firestore.rules`)

- `invites/{code}`: `get` allowed for any signed-in user ONLY with the exact
  code (no `list` — codes must not be enumerable). `create` allowed for team
  members (`isMember(teamId)` on the referenced team, `createdBy == uid`,
  expiry ≤ 30 days, `maxUses` 1–50). `update` allowed only to increment `uses`
  by exactly 1 on join, or to set `revoked: true` by a member. No `delete`.
- `teams/{teamId}` update: currently any member may rewrite memberUids. Tighten:
  a joiner may only append their own uid, and only with a transaction that also
  consumes an invite (client-side transaction: read invite → check
  valid/expired/uses → add self to memberUids → increment uses). Rules enforce
  shape (`memberUids` stays a list ≤ 50, still contains the writer); the invite
  checks are client + rules-field-validation (rules re-verify `uses < maxUses`,
  `expiresAt > request.time`, `revoked == false` on the invite update, which is
  atomic per document).

## Client flows (`packages/core/src/firestore.ts` + `/team` UI)

- `createInvite(teamId, uid, { maxUses, daysValid })`: writes `invites/{code}`,
  returns the code. UI shows code + copy button + expiry/uses + revoke button.
- `joinTeam(code, uid)`: Firestore transaction as above; returns teamId or a
  typed error (`invalid-code`, `expired`, `exhausted`, `revoked`,
  `already-member`). UI: input + Join button, one error sentence per case.
- `listInvites(teamId)`: member-only query for the manage list (order by
  createdAt desc, limit 20). No global invite listing anywhere.

## Edge cases

- Solo demo teams from `ensureUserTeam` are unaffected (no invites needed).
- A user in two teams: `users/{uid}.teamId` holds the *current* team; switching
  teams is a `users/{uid}` update to any team whose memberUids include the uid
  (rules: allow switch only into teams the writer belongs to).
- Receipts stay per-team and create-only; joining a team exposes its past
  receipts to the joiner (documented behavior, shown in the join confirm copy).
- Abuse: codes are 10^~16 space, single-purpose, expiring, use-capped. No
  email/invite spam vector (codes are shared out-of-band by the member).

## Verification (Phase 3)

- Unit-test code generation format + join validation logic with a fake store.
- Rules: mirror every new allow/deny in a hand-written rules test matrix doc
  (`docs/evidence/rules-matrix.md`) until the emulator suite exists (needs Java,
  absent on this machine — see TODO_FOR_ME.md section 7).
- Manual: two accounts (or one + incognito), create → copy → join → shared
  policy edit appears live on both.
