# Airlock plan

Status as of 25 Nov 2026 (night). `[x]` done and verified, `[~]` done but not verified on real hardware, `[ ]` to do.

## V2 build (per `CLAUDE_CODE_PROMPT_V2.md`)
- [x] Phase 1 core expansion: `guard/` (privacy score, receipts), `seal/fakeIdentity.ts`, `leakCheck` fakes option, 42 fixtures + corpus tests (269 core tests green)
- [x] Phase 2 web UI rebuild: pipeline fake-mode (8 tests) → tokens + 11 shared components → `/app` 3-zone + motion → landing/team/audit/`/verify` → gates green (277 core + 34 ext tests, screenshots at 1440+375, 0 overflow)
- [~] Real-Chrome pass still needed: Nano highlight, cloud send visuals, receipt save, sign-in flows (cannot run headless)
- [x] Phase 3 extension + teams: in-page intercept/rehydrate (mock-harness proven), light restyle, team spaces backend + UI, kill switch (297 core + 70 ext tests, gates green)
- [~] Phase 3 needs real Chrome: real-site runs, Nano paths, signed-in Firestore verification, rules compile at deploy
- [ ] Phase 4 Android: share sheet, Nano on S25 (Basic fallback if Nano unavailable by Sat 14:00)
- [x] Policy consumption: seal/threshold defaults from team policy > Remote Config (tested resolvers, both apps)
- [x] README (V2 shape + diagram + hero shots), architecture diagram (SVG+PNG), video script, submission text, evidence pack + bench
- [x] Final review: HARD RULE audit (all cloud calls sealed), secrets sweep clean, all README links resolve, gates green (300 core + 70 ext)
- [ ] Deploy, real-Chrome verification passes, Android (waiting on user setup)

## Core logic (`packages/core`)
- [x] `regexMask`: Moroccan + international patterns, team custom terms, overlap resolution
- [x] `nanoMask`: `ONLY_ON_DEVICE`, structured JSON `[{type,text}]`, robust parsing, span location, chunking, timeout
- [x] `tokenVault`: stable tokens, alias merging ("Benali" → token of "Youssef Benali")
- [x] `rehydrate`: tolerant to `[PERSON_1]` / `PERSON_1` / `[person 1]` variants
- [x] `leakCheck` + `sanitizePayload`: no original value, no structured pattern, no custom term in any payload
- [x] `router`: local vs cloud vs outbox vs blocked, with a one-line reason
- [x] Cloud call on masked text only, Google Search grounding with automatic retry without it
- [x] Offline outbox (IndexedDB, masked payloads only, leak-checked again before sending)
- [x] Privacy receipts to Firestore (counts + SHA-256 only, validated by rules)
- [x] Remote Config live updates (`cloud_model`, `router_mode`, ...)

## Universal positioning (locale packs)
- [x] Country patterns moved into locale packs (`US`, `UK`, `EU`, `FR`, `MA`, `IN`), generic entity types
- [x] International samples (US clinic note, UK HR case, EU law-firm memo) and demo team "Meridian Legal Partners"
- [x] Team policy `locales[]` (rules + UI), copy in web/extension/README is country-neutral
- [x] 105 core Vitest tests (all packs, validators, leak tests); `STRUCTURED_TYPES` shared by web/extension

## Web app (`apps/web`)
- [x] Landing, workspace (`/app`), team policy (`/team`), audit dashboard (`/audit`), `/debug`
- [x] Workspace wired to the real pipeline; verified in Playwright: mask → cloud → restore (Basic protection)
- [x] Team policy locales picker (compiles; needs a signed-in look)
- [~] Full protection with Gemini Nano: to verify in the user's Chrome (Playwright cannot run Nano)
- [~] Sign-in, team policy save and receipts: to verify signed in (Google popup needs the user)
- [ ] Deploy to https://airlock-hybrid-2a1e8.web.app (`pnpm deploy`)

## Chrome extension (`apps/extension`)
- [x] Side panel wired to the pipeline, context menu "Protect with Airlock" (renders + masks at 400px, 0 overflow)
- [x] Paste warning toast on chatgpt.com, gemini.google.com, claude.ai (local detection only, Firebase-free bundle)
- [x] Icons, README, 34 Vitest tests
- [ ] Loaded unpacked in the user's Chrome and tested

## Android (`apps/android`, Task G)
- [ ] Compose app `com.airlock.app`, Firebase BoM, App Check (debug provider in debug builds)
- [ ] Share-sheet target (text/plain), on-device Nano via Firebase AI Logic hybrid on the Galaxy S25
- [ ] Basic-protection fallback, debug SHA-256 registered (`firebase apps:android:sha:create`)

## Submission
- [ ] README final, demo video (3 min, English), submission text
- [ ] Final full review + leak test
