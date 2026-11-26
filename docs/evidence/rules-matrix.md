# Rules matrix — team spaces (Phase 3, Stage 1)

Hand-written allow/deny matrix for the new `firestore.rules` clauses. It stands
in for the emulator suite until Java is available on a machine that can run it
(see TODO_FOR_ME.md section 7). Status of every row below: **reasoned, not
executed** — the rules themselves are compile-checked only at `firebase deploy`.

Conventions: `M` = signed-in member of the target team, `N` = signed-in
non-member, `A` = anonymous. `teamA` is the invite's team.

## invites/{code}

| # | Actor | Operation | Expect | Why |
|---|-------|-----------|--------|-----|
| I1 | A | get | DENY | `signedIn()` fails |
| I2 | N | get with exact code of a live invite | ALLOW | codes are capabilities: holding one grants one read |
| I2b | N | get with exact code of a revoked/expired/exhausted invite | DENY | dead invites (and their teamIds) stay hidden, so they cannot feed a direct team append |
| I3 | N | get with wrong code | DENY | document does not exist |
| I4 | N | list (any query) | DENY | per-doc `isMember` fails for every candidate |
| I5 | M | list `where teamId == own` | ALLOW | per-doc `isMember(teamId)` holds |
| I6 | M | list `where teamId == other` | DENY | per-doc `isMember` fails, no docs leak |
| I7 | M | create valid invite (expiry <= 30d, maxUses 1-50, uses 0, revoked false, createdBy self, 10-char id) | ALLOW | `validInvite` + membership |
| I8 | N | create invite for teamA | DENY | not a member |
| I9 | M | create with maxUses 0 / 51 | DENY | bounds |
| I10 | M | create with expiry > 30 days | DENY | `duration.value(30, 'd')` bound |
| I11 | M | create with uses != 0 or revoked true | DENY | fresh invites start unused |
| I12 | N (holder) | update uses +1 on live invite | ALLOW | join path; no membership check by design |
| I13 | anyone | update uses +2 or any other field change | DENY | exactly-one-use + field freeze |
| I14 | anyone | update uses on revoked/expired/exhausted invite | DENY | liveness re-verified in rules |
| I15 | M | update revoked false -> true | ALLOW | member revoke, uses untouched |
| I16 | N | update revoked false -> true | DENY | `isMember` fails |
| I17 | M | update revoked true -> false | DENY | revokes are one-way |
| I18 | anyone | delete | DENY | invites are never deleted |

Adjustment vs docs/plan-team-spaces.md: the plan says "no list" for invites,
but the manage list (`listInvites`) needs a query. Listing is scoped per
document to members of the invite's team (row I5/I6), so codes stay
non-enumerable across teams while the manage list works. Reason stated here
per the plan's "adjust only with a stated reason".

## teams/{teamId} read + update

| # | Actor | Operation | Expect | Why |
|---|-------|-----------|--------|-----|
| T0a | N | get by exact teamId | ALLOW | join flow must read memberUids pre-membership; teamIds unguessable, no list |
| T0b | N | list (any query) | DENY unless every candidate is own team | per-doc `isMember`; `array-contains self` passes |
| T1 | M | rename, members untouched | ALLOW | existing member-edit path |
| T2 | M | rewrite memberUids arbitrarily (still containing self) | ALLOW | unchanged pre-existing behavior, no roles yet |
| T3 | N (holder) | append own uid only, name/createdAt untouched, size <= 50 | ALLOW | join path (`appendsOwnUid`) |
| T4 | N | append another uid, or append self plus other changes | DENY | `appendsOwnUid` shape |
| T5 | N | any update without touching memberUids | DENY | neither member nor joiner |
| T6 | M (already) | append own uid again | ALLOW via T1 path | member edit; client `joinTeam` throws `already-member` first |

## users/{uid}

| # | Actor | Operation | Expect | Why |
|---|-------|-----------|--------|-----|
| U1 | self | create pointing at own fresh team | ALLOW | first sign-in: team created first, self is member |
| U2 | self | update teamId into a team of membership | ALLOW | team switch |
| U3 | self | update teamId into a foreign team | DENY | new `isMember(teamId)` switch rule |
| U4 | other | any write | DENY | uid must equal writer |

## policies (new fields)

| # | Actor | Operation | Expect | Why |
|---|-------|-----------|--------|-----|
| P1 | M | save with scoreThreshold 0-100 + maskingMode tokens/fakes | ALLOW | extended `hasOnly` + validators |
| P2 | M | save with scoreThreshold -1 / 101 / string | DENY | number 0-100 |
| P3 | M | save with maskingMode 'emoji' | DENY | enum |
| P4 | M | save with an unknown extra key | DENY | `hasOnly` |

## Client/transaction notes (covered by unit tests, not rules)

- `joinTeam` runs one transaction: invite read -> validity checks
  (`invalid-code`, `revoked`, `expired`, `exhausted`, `already-member`) ->
  memberUids append -> uses +1. Rules re-verify liveness on the invite update,
  so two racing joins cannot both consume the last use (one transaction
  retries and then fails the `uses < maxUses` rule). Reads of dead invites are
  denied by the get rule, so the client maps any denial to one plain sentence
  ("invalid, expired, or out of uses") without leaking which reason it was.
- `switchTeam` reads the team, checks membership, then updates `users/{uid}`.
  Rules enforce the same membership check server-side.
