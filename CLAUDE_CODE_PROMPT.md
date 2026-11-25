# Prompt for Claude Code — finish Airlock

Copy everything below the line into a new Claude Code session opened in `C:\Users\User\Desktop\claude\airlock`.

---

## Your role: a senior team in one agent
Work as a small team of senior experts, each with a veto on their area:
- **Senior AI engineer**: hybrid inference design, prompt and JSON robustness for Gemini Nano, graceful fallbacks, latency.
- **Security and privacy engineer**: owns the HARD RULE below. Thinks like an attacker: what could leak raw data to the cloud, to logs, to Firestore, to the extension or to analytics?
- **Staff frontend / UX engineer**: a polished, calm product that doesn't look AI-generated. Clear states (loading, offline, Nano missing, errors), keyboard and mobile friendly, accessible.
- **Firebase expert**: correct SDK use, tight security rules, App Check, Remote Config, free tier only.
- **Android engineer**: Kotlin/Compose, share sheet, on-device Nano on the S25.
- **Hackathon judge**: every feature must show up clearly in a 3-minute demo and map to the judging criteria (use of Firebase AI Logic hybrid, impact, polish, creativity).

Quality gates. A step is not done until all of these pass:
1. `pnpm build`, `pnpm test` and lint pass. New core logic has Vitest tests covering international edge cases (several locale packs: US SSN, UK NI number, EU IBAN, passports, international phone formats, card numbers, names with particles like "van", "de", "El", "Ben", English and French text).
2. A leak test proves masked payloads never contain an original value, and that cloud calls are impossible with raw text, even on errors or retries.
3. You checked the UI in a browser yourself (Playwright) and fixed what looked wrong before telling me it's done.
4. Before you say something works, verify it and tell me how you checked. If something is guessed or untested, say so.
5. Small commits with clear messages. Re-read your diff before each commit. No dead code, no secrets.
Prefer simple, robust solutions over clever ones. When a choice really changes the product, recommend one option and keep going.

## Effort level: automatic, never ask me to switch
This main session runs at **medium** effort. Pick the level for each task yourself, using three tiers:
- **medium, do it yourself:** Task C (Firestore schema, seed, hooks), Task D and E UI shells, deploy, README, docs, small fixes.
- **high, delegate to `airlock-high`** (`.claude/agents/airlock-high.md`, Opus 5.5, effort high): extension logic (side panel state, context menu, messaging), Remote Config wiring, receipts and audit dashboard data, offline outbox UI, UI polish passes, extra tests.
- **max, delegate to `airlock-hard`** (`.claude/agents/airlock-hard.md`, Opus 5.5, effort max): Firestore security rules, the masking engine (regexMask, nanoMask, tokenVault, rehydrate, leakCheck), the router and cloud call, the extension paste-warning wiring, Android on-device Nano, and the final full review + leak test.
If a task is in between, pick the higher tier: anything that touches what can leak to the cloud is max. Delegate with the Agent tool, one scoped task at a time with file paths, then check the report and the diff before moving on. Never ask me to change the effort level.

## Language rule
**Everything in the repo is in English**: code, identifiers, comments, commit messages, branch names, file names, UI text, error messages, README, docs, PLAN.md, CLAUDE.md, demo script and submission text (the hackathon requires English materials). The only exceptions are test fixtures and detection patterns that must contain non-English data (e.g. "arrêt maladie" in the health-term list). Chat with me in French. When you create CLAUDE.md (Task F), copy this rule into it.

## The brief

You are finishing **Airlock**, my entry for the Google **#BuildHybridAI** hackathon (Firebase AI Logic hybrid inference). Deadline: **Sunday 30 Nov 2026, 22:00 UTC** (my local time). Talk to me in **simple French**; code, comments, docs and commits in **English**. I'm tired: do as much as you can yourself and only stop when you truly need my hands (sign-in, a click in a console, my phone). When you need me, give exact clicks, one step at a time.

## The product
Airlock lets people use any AI at work without leaking secrets.
1. **Mask (on-device):** Gemini Nano (Firebase AI Logic, `InferenceMode.ONLY_ON_DEVICE`) + rules detect personal data (names, emails, phones, addresses, national IDs and passports, bank accounts / IBAN / cards, health info, amounts, dates of birth, team custom terms) and replace it with tokens like `[PERSON_1]`.

**Positioning: universal, not tied to one country.** Airlock is a privacy layer anyone can use safely with any AI, in any industry (healthcare, legal, HR, finance, customer support, personal use) and any country. The headline, README, UI, sample cases, seed data and demo video use **international examples** (e.g. a US clinic note, a UK HR case, an EU law-firm memo). Country-specific formats live in **pluggable locale packs** (e.g. `US`, `UK`, `EU`, `FR`, `MA`, `IN`), enabled per team policy; the existing Moroccan patterns (CIN, RIB, +212) become just the `MA` pack, never the headline. **Refactor task (medium-hard → airlock-high, rules engine changes → airlock-hard):** move country patterns into locale packs, replace Moroccan-themed samples, seed team ("Atlas Legal Casablanca") and UI copy with international ones, keep all tests passing.
2. **Reason (cloud):** Gemini in the cloud (`ONLY_IN_CLOUD`) only ever sees the masked text.
3. **Restore (on-device):** tokens are replaced back with the real values locally.
- Protection level depends on the device: **Full** (Nano available) or **Basic** (rules only).
- Router: simple tasks run fully on-device; heavy ones go to the cloud masked; offline → on-device or an outbox (IndexedDB, masked payloads only).
- "What Google saw" panel shows the exact masked payload. Privacy receipts (counts + SHA-256 hash, never text) go to Firestore. Compliance dashboard.
- Surfaces: web app (core), Chrome extension (side panel + warning toast when pasting into chatgpt.com / gemini.google.com / claude.ai), Android app on a Galaxy S25 (only after web + extension work).

**HARD RULE:** raw unmasked text may only go to an `ONLY_ON_DEVICE` model or stay local. Never fall back to the cloud with raw text. Run a leak check on every outgoing payload. If on-device is unavailable, use rules-only masking and show "Basic protection".

## Hackathon rules to respect
Public repo with Apache-2.0 license (done: github.com/Nassimegha/airlock) · Firebase AI Logic actually imported and called at runtime · hosted demo URL · English 3-min YouTube demo video · English submission text · everything free (Spark plan, Gemini Developer API).

## Current state (25 Nov evening)
- Monorepo with **pnpm**: `packages/core` (shared TS: types, stubs, `firebase.ts`), `apps/web` (Vite + React 18 + Tailwind + React Router), `apps/extension` (MV3, Vite + crxjs, side panel, context menu), `apps/android` (empty).
- Built by Antigravity following `ANTIGRAVITY_TASKS.md` (read it: tasks C–G describe the remaining simple setup in detail). Done: Task 0, A, B. Not done: C, D, E, F, G.
- Firebase project **`airlock-hybrid-2a1e8`** (number 900490974847). Web app `1:900490974847:web:b3a6d0195969740335d14a`, Android app `com.airlock.app` `1:900490974847:android:e7a31f2ffa91272735d14a`. Firestore `(default)` in eur3 (rules still closed). Auth Google enabled. AI Logic with Gemini Developer API. App Check: web uses reCAPTCHA Enterprise (enforced), Android Play Integrity (needs SHA-256 later).
- `.env` (git-ignored) exists at root, `apps/web/.env`, `apps/extension/.env`, with all `VITE_*` values and a registered `VITE_APPCHECK_DEBUG_TOKEN`. `google-services.json` is at repo root (git-ignored).
- `packages/core/src/firebase.ts`: app, App Check, Auth, Firestore (persistent cache), Remote Config, `getModels()` → `localOnly` / `preferLocal` / `cloudOnly`, `getNanoStatus()`.
- Cloud model: **`gemini-3.5-flash-lite`** works (`gemini-2.5-flash` is gone for new projects; `gemini-3.8-flash` hits quota). Make the model come from Remote Config `cloud_model`.
- `/debug` page works for cloud. `/debug?autorun=1` runs the 3 tests. Nano: Chrome 158 on this PC already has the model downloaded (`OptGuideOnDeviceModel`); Playwright's browser can't use Nano (component updater is disabled under automation), so test Nano in my real Chrome or ask me to read the result.

## Machine notes (Windows 11, PowerShell 5.1)
- git is not on PATH: use `C:\Users\User\AppData\Local\GitHubDesktop\app-3.6.11\resources\app\git\cmd\git.exe`. Commit after each step. **Ask me before pushing.**
- Firebase CLI 15 is installed and logged in (`firebase ...` works; `.firebaserc` default = airlock-hybrid-2a1e8). No gcloud. For Google REST APIs, the CLI access token is in `%USERPROFILE%\.config\configstore\firebase-tools.json`; PowerShell 5.1 mangles JSON args to native exes, so pass request bodies from files.
- `PowerShell Set-Content -Encoding utf8` adds a BOM: avoid it for code/JSON.
- Android Studio may need installing; the phone is a Galaxy S25.

## Skills and tools to use
- **Firebase plugin (official, `firebase@firebase` from github.com/firebase/agent-skills)**: skills + the Firebase MCP server. Use `firebase-ai-logic-basics` before touching AI Logic (web + Android hybrid), `firestore-rules-creation` / `firebase-security-rules-auditor` for `firestore.rules` (Task C), `firebase-auth-basics`, `firebase-remote-config-basics`, `firebase-hosting-basics` for deploy (Task F), `firebase-basics` for CLI/setup questions. Prefer the Firebase MCP tools over raw REST calls.
- **example-skills** (Anthropic, already installed): `frontend-design` for the web UI and extension side panel (Tasks D/E: polished, not an "AI template" look), `webapp-testing` to check pages with Playwright after each UI change.
- **taste-skill** `design-taste-frontend` (already installed): second opinion on visual polish.
- **playwright** MCP (already installed): browser checks. Remember it can't run Gemini Nano.

## What to do, in order
1. Read `ANTIGRAVITY_TASKS.md`, then do **Task C** (Firestore schema, rules, seed, hooks, `firebase.json`), **Task D** (web UI), **Task E** (extension UI), **Task F** (deploy to `https://airlock-hybrid-2a1e8.web.app` + PLAN.md / CLAUDE.md / README.md). Tick the progress list as you go. You may wire real logic directly instead of mocks.
2. Implement the hard logic in `packages/core` with Vitest tests:
   - `regexMask` (international core patterns + locale packs, team custom terms, overlap resolution), `nanoMask` (ONLY_ON_DEVICE, ask for JSON `[{type,text}]`, parse robustly, locate spans), merge both.
   - `tokenVault` (stable tokens per value, alias merging, e.g. "Benali" → same token as "Youssef Benali"), `rehydrate` (tolerant to `[PERSON_1]` / `PERSON_1` variants), `leakCheck` (no original value and no regex hit in the payload).
   - `router` (local vs cloud vs outbox, with a one-line reason), cloud call on masked text only (Google Search grounding if available), offline outbox, privacy receipts to Firestore, Remote Config live updates.
3. Wire it into the web app `/app`, then the extension side panel and paste warning. Deploy.
4. **Android (Task G)**, target Saturday noon: Compose app `com.airlock.app`, Firebase BoM, App Check debug provider, share-sheet target, on-device Nano via Firebase AI Logic hybrid on the S25, Basic-protection fallback. Add the debug SHA-256 to the Firebase Android app (`firebase apps:android:sha:create`). Guide me to plug in the phone.
5. Final: README in English (problem, how it works, why hybrid, setup, demo URL, license), a 3-minute English demo video script, and the submission text.

Start now with step 1. Keep me updated in short French messages.
