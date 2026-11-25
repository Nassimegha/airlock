# Airlock: context for coding agents

Airlock lets people use any AI at work without leaking secrets. Entry for the Google **#BuildHybridAI** hackathon
(Firebase AI Logic hybrid inference). Deadline: Sun 30 Nov 2026, 22:00 Morocco time (UTC+0).

1. **Mask (on-device):** Gemini Nano (`InferenceMode.ONLY_ON_DEVICE`) + rules find personal data (names, emails, phones,
   addresses, national IDs, passports, bank accounts, IBAN, cards, health, amounts, dates of birth, team terms) and
   replace it with tokens like `[PERSON_1]`.

**Positioning: universal.** Any industry, any country. UI, samples, seed data and demo use international examples.
Country formats live in pluggable locale packs (`US`, `UK`, `EU`, `FR`, `MA`, `IN`) enabled per team policy; Moroccan
patterns are just the `MA` pack, never the headline.
2. **Reason (cloud):** Gemini (`ONLY_IN_CLOUD`) only ever sees the masked text.
3. **Restore (on-device):** tokens are swapped back with the real values locally.

## HARD RULE
Raw unmasked text may only be sent to an `ONLY_ON_DEVICE` model or stay local. Never fall back to the cloud with raw
text. Every outgoing payload goes through `sanitizePayload` + `leakCheck`; if the check fails, nothing is sent.
If on-device is unavailable, use rules-only masking and show "Basic protection".
Raw text is never written to Firestore, IndexedDB, localStorage, logs or analytics. Receipts hold counts + SHA-256 only.

## Language rule
Everything in the repo is in English: code, identifiers, comments, commits, branch and file names, UI text, errors,
docs. Only exceptions: test fixtures and detection patterns that must contain non-English data
(e.g. "arrêt maladie" in the health-term list). Chat with the user in simple French.

## Monorepo map
- `packages/core`: pure TS logic (no React/Firebase in the main entry) + Firebase wiring in subpaths.
  - `regexMask.ts` rules (international core + locale packs), `nanoMask.ts` Nano prompt/JSON parsing/span location,
    `tokenVault.ts` stable tokens + alias merging, `mask.ts` propagation + masked text, `rehydrate.ts`,
    `leakCheck.ts`, `router.ts` (local / cloud / outbox / blocked + one-line reason), `pipeline.ts`
    (`analyze` → `maskAnalysis` → `run`), `outbox.ts` (IndexedDB, masked payloads only), `samples.ts` (fake cases).
  - `@airlock/core/firebase`: app, App Check, Firestore (persistent cache), Remote Config (live), AI Logic models
    (`nanoGenerate`, `localGenerate`, `makeCloudGenerate`, `getModels` for /debug), `getNanoStatus`.
  - `@airlock/core/auth` (Google sign-in hook), `@airlock/core/firestore` (teams, policies, receipts).
  - `test/`: Vitest, incl. international edge cases per locale pack and leak tests.
- `packages/ui`: shared Tailwind preset, styles and React components (badges, masked text, answers).
- `apps/web`: Vite + React 18 + Tailwind + React Router. Pages `/`, `/app`, `/team`, `/audit`, `/debug`.
  Engine hook: `src/lib/useAirlock.ts`; app state: `src/lib/session.tsx`.
- `apps/extension`: Chrome MV3 (Vite + crxjs): side panel, context menu, paste warning on chatgpt.com,
  gemini.google.com, claude.ai.
- `apps/android`: Android app (Kotlin, Compose) — Task G.
- `scripts/seed.ts`: seeds the emulators with the demo team.

## Commands (repo root, pnpm)
- `pnpm dev:web` (http://localhost:5173), `pnpm dev:ext` (build to `apps/extension/dist`, load unpacked)
- `pnpm build`, `pnpm test`, `pnpm lint`
- `pnpm deploy` (build + `firebase deploy --only hosting,firestore`)
- `pnpm emulators` + `pnpm seed` (needs Java 11+)

## Firestore schema
- `users/{uid}` `{ teamId, updatedAt }`
- `teams/{teamId}` `{ name, createdAt, memberUids[] }`
- `teams/{teamId}/policies/default` `{ name, customTerms[], entityTypes[], locales[], updatedAt, updatedBy }`
- `teams/{teamId}/receipts/{id}` `{ createdAt, surface, route, entityCounts, piiSent: 0, payloadSha256, latencyMs,
  protectionLevel, model?, grounded?, queuedOffline?, uid, demo? }` — create-only, validated in `firestore.rules`.

## Remote Config
`cloud_model` (default `gemini-3.5-flash-lite`), `router_mode` (auto | local_first | cloud_first | local_only),
`masked_entity_types`, `feature_outbox`, `feature_grounding`. Live updates via `onConfigUpdate`.

## Machine notes (Windows 11, PowerShell 5.1)
- git is not on PATH: `C:\Users\User\AppData\Local\GitHubDesktop\app-3.6.11\resources\app\git\cmd\git.exe`.
  Commit after each step. Ask before pushing.
- Avoid PowerShell string ops on non-ASCII text and `Set-Content` for code (BOM): use node scripts or the editor.
- Playwright's Chromium cannot run Gemini Nano; test Nano in the user's Chrome.

## Conventions
- TypeScript strict, small pure functions in core with Vitest tests; UI never calls the cloud directly, only
  through `pipeline.run()`.
- Calm, dark, accessible UI (keyboard focus, aria labels, reduced motion). No generic "AI template" look.
- Small commits with clear messages. No dead code, no secrets (`.env*`, `google-services.json` are git-ignored).
