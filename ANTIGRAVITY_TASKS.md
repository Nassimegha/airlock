# Airlock — setup tasks for Antigravity

You are the setup agent for **Airlock** (Google #BuildHybridAI hackathon, deadline Sun 30 Nov 2026, 22:00 Morocco time / UTC+0).

**Airlock in one line:** a privacy airlock for using AI at work. Gemini Nano (on-device, via Firebase AI Logic hybrid inference) masks personal data (names, Moroccan CIN, RIB, +212 phones, health info) into tokens like `[PERSON_1]`; Gemini in the cloud reasons on the masked text only; Nano restores the real values locally. Without an on-device model, a rule-based "Basic protection" mode is used.

Your job is the **simple setup only**: structure, config, empty UI with mock data, deploy. The hard logic is done later by Claude Code.

## How to work

1. Do the tasks **in order**, A → G. Start with the first task that is not checked in the progress list at the bottom.
2. After each task: check that it builds and starts, then `git commit` with a clear message, then tick the task in the progress list below (and commit that too). Do **not** push unless the user asks.
3. When a task needs the user's hands, **stop and ask** with exact clicks. Manual steps are marked **[USER]**. Never invent Firebase config values.
4. **Never implement the hard logic** (masking, vault, router, rehydrate, leak check, outbox, receipts logic). Leave empty stubs with `// TODO(claude-code): ...` comments.
5. Everything stays free: Firebase Spark plan, Gemini Developer API. Never commit secrets: `.env`, `google-services.json` stay git-ignored.
6. Talk to the user in **simple French**. Code, comments, docs and commit messages in English.
7. Use the official docs for exact API names and versions: https://firebase.google.com/docs/ai-logic/hybrid/web/get-started

---

## Task 0 — [USER] Firebase console (ask the user to do this first)

> **Status (done by Claude via CLI, 25 Nov):** project `airlock-hybrid-2a1e8` exists, Firebase CLI is logged in, `.firebaserc` points to it.
> Done: APIs enabled (Firestore, Auth, App Check, reCAPTCHA Enterprise, Remote Config, AI Logic, Gemini API, Play Integrity); Firestore `(default)` created in `eur3`; Android app `com.airlock.app` created (`google-services.json` saved at repo root, git-ignored, copy it to `apps/android/app/` in Task G); reCAPTCHA Enterprise key created (localhost, *.web.app, *.firebaseapp.com) and registered in App Check for `airlock-web`; Play Integrity registered for Android.
> `.env` with all `VITE_*` values (incl. `VITE_RECAPTCHA_ENTERPRISE_KEY`) is written at the repo root and in `apps/web/.env` and `apps/extension/.env`. **Do not ask the user for these values again.**
> Remaining for the user, in the console: Authentication → Google → Enable (step 3) and AI Logic → Get started → Gemini Developer API (step 2) if not done yet.

Ask the user to do these steps, one at a time, and to paste the `firebaseConfig` block back to you:

1. https://console.firebase.google.com → **Create a project** → name `airlock-hybrid` (Google Analytics: off).
2. **Build → AI Logic → Get started** → choose **Gemini Developer API**.
3. **Build → Authentication → Get started → Google → Enable** → Save.
4. **Build → Firestore Database → Create database** → production mode, region `eur3`.
5. **Build → Remote Config**: open the page once.
6. ⚙️ **Project settings → Your apps → Web (</>)** → name `airlock-web`, tick **Firebase Hosting** → Register → copy the `firebaseConfig` block.
7. Same page → **Add app → Android** → package `com.airlock.app` → download `google-services.json` (keep it for Task G).
8. **App Check**: Web → register with **reCAPTCHA Enterprise** (create the key, add `localhost` and `airlock-hybrid.web.app`), copy the site key. Android → **Play Integrity**.
9. On the PC: `npm i -g firebase-tools` then `firebase login`.

Put the values in `apps/web/.env` and `apps/extension/.env` (git-ignored) once Task B creates `.env.example`.

---

## Task A — monorepo structure

```
Set up a pnpm monorepo for a project called "Airlock" in the current repo (keep existing README and LICENSE). If pnpm is missing, install it with `npm i -g pnpm`.

Structure:
- packages/core      → TypeScript library shared by web + extension. For now only: src/types.ts (Entity, EntityType = PERSON|ORG|HEALTH|ADDRESS|ID|MONEY|PHONE|EMAIL|IBAN|CIN|RIB|DATE|CUSTOM|OTHER, MaskResult, RouteDecision, PrivacyReceipt, TeamPolicy), src/index.ts exporting them, and EMPTY stub files with TODO(claude-code) comments: regexMask.ts, tokenVault.ts, rehydrate.ts, leakCheck.ts, router.ts, nanoMask.ts. Vitest configured with one placeholder test.
- apps/web           → Vite + React 18 + TypeScript + Tailwind CSS + React Router. Imports @airlock/core.
- apps/extension     → Chrome Manifest V3 extension built with Vite (+ @crxjs/vite-plugin), React + Tailwind, a Side Panel page, a background service worker, and a context-menu item "Protect with Airlock" that sends the selected text to the side panel. Imports @airlock/core.
- apps/android       → leave EMPTY with a README.md saying "Android Studio project, created manually".

Root: pnpm-workspace.yaml, tsconfig.base.json, .editorconfig, .prettierrc, ESLint flat config, .gitignore (node_modules, dist, .env*, !.env.example, google-services.json, .firebase, Android build folders).
Root scripts: dev:web, dev:ext, build, test, lint, deploy (firebase deploy --only hosting).
Make sure `pnpm i && pnpm build && pnpm test` pass. Do not implement any AI logic.
```

## Task B — Firebase wiring (web + extension)

Needs the `firebaseConfig` from Task 0. If you don't have it, stop and ask.

```
Wire Firebase into apps/web and apps/extension through a shared file packages/core/src/firebase.ts (or a small packages/firebase package if cleaner).

- Use the latest Firebase JS SDK (modular). Config from env vars: VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_RECAPTCHA_ENTERPRISE_KEY. Create .env.example (no real values); .env is git-ignored.
- App Check: initializeAppCheck with ReCaptchaEnterpriseProvider, isTokenAutoRefreshEnabled true. In dev (import.meta.env.DEV) set self.FIREBASE_APPCHECK_DEBUG_TOKEN = true BEFORE init.
- Auth: Google sign-in (popup on web; on the extension use chrome.identity or fall back to an "open web app to sign in" button). A useAuth hook.
- Firestore: getFirestore with persistent local cache (offline).
- Remote Config: getRemoteConfig with defaults: cloud_model="gemini-3.5-flash-lite" (check the docs for a currently available model name), router_mode="auto", masked_entity_types="PERSON,ORG,HEALTH,ADDRESS,ID,MONEY,PHONE,EMAIL,IBAN,CIN,RIB", feature_outbox=true. minimumFetchIntervalMillis 60000 in dev.
- Firebase AI Logic: export getModels(ai) returning THREE models from getGenerativeModel ("firebase/ai", GoogleAIBackend):
    localOnly   → mode: InferenceMode.ONLY_ON_DEVICE
    preferLocal → mode: InferenceMode.PREFER_ON_DEVICE
    cloudOnly   → mode: InferenceMode.ONLY_IN_CLOUD
  Follow https://firebase.google.com/docs/ai-logic/hybrid/web/get-started exactly. Add a "Nano status" helper that calls LanguageModel.availability() when present and returns "available" | "downloadable" | "downloading" | "unavailable".
- Add a debug page /debug in the web app with 3 buttons (one per model) that send "Say hello in 5 words" and display the result plus where it ran. This only proves the SDK works.
```

Then **[USER]**: ask the user to enable Gemini Nano in Chrome desktop (139+):
1. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → **Enabled**.
2. Open `chrome://flags/#optimization-guide-on-device-model` → **Enabled BypassPerfRequirement**.
3. Click **Relaunch**. Then open `chrome://on-device-internals` and check the model is downloaded (it can take a few minutes).
4. Run `pnpm dev:web`, open `/debug`, open DevTools console, copy the **App Check debug token** printed there, and add it in Firebase console → **App Check → Apps → ⋮ → Manage debug tokens**.
5. Test the 3 buttons and tell you the result.

## Task C — Firestore schema, rules, seed data

```
Create Firestore schema, rules and seed data for Airlock.

Collections:
- teams/{teamId}: { name, createdAt, memberUids: string[] }
- teams/{teamId}/policies/{policyId}: { name, customTerms: string[] (e.g. client names, case numbers), entityTypes: string[], updatedAt, updatedBy }
- teams/{teamId}/receipts/{receiptId}: { createdAt, surface: "web"|"extension"|"android", route: "local"|"cloud", entityCounts: map<string, number>, piiSent: number (must be 0), payloadSha256: string, latencyMs: number, protectionLevel: "full"|"basic" }
  IMPORTANT: receipts and policies must NEVER contain raw sensitive text.

- firestore.rules: only authenticated members of a team (request.auth.uid in memberUids) can read/write that team and its subcollections. Receipts are create-only (no update/delete). Validate that piiSent == 0 and that no field named text/raw/content exists on receipts.
- firestore.indexes.json for receipts ordered by createdAt desc.
- scripts/seed.ts: creates a demo team "Atlas Legal Casablanca" with one policy (customTerms: ["Dossier n°", "Benali"]) and 5 fake receipts, using the current signed-in user (or the emulator).
- firebase.json: hosting public = apps/web/dist, SPA rewrite to /index.html, firestore rules + indexes. Emulators config (auth, firestore) and a script "emulators".
- Typed hooks in the web app: useTeam, usePolicy (live onSnapshot), useReceipts (live, last 50).
```

## Task D — web UI shell (mock data, no AI)

```
Build the UI shell of apps/web with mocked data only (NO AI calls). Style: polished dark mode, Inter font, Tailwind, subtle animations (framer-motion allowed), mobile responsive. Avoid a generic "AI template" look.

Pages (React Router):
1. "/" Landing: hero "Use any AI at work without leaking a single secret.", 3-step visual Mask → Reason → Restore, "Open Airlock" button, Google sign-in.
2. "/app" Main workspace, 3 columns:
   - Left: textarea "Sensitive input", a task input ("What should the AI do?"), 3 sample-case buttons (HR complaint with Moroccan CIN + sick leave; lawyer client note; patient referral letter) that fill realistic FAKE English texts with Moroccan names, CIN like "BE 784512", +212 phones, RIB numbers.
   - Center: "Masking view": the text with highlighted spans (mock entities) and token chips like [PERSON_1]; clicking a span toggles masked/unmasked.
   - Right: result card with a route badge ("🔒 On-device" green / "☁️ Cloud · masked" blue), a one-line router reason, latency in ms, and the answer text.
   - A slide-over drawer "What Google saw" showing a JSON payload.
   - Footer status bar: network online/offline (real navigator.onLine), Nano status (from the helper), protection level badge ("Full protection" / "Basic protection"), counters: PII masked, PII sent (always 0), cloud calls avoided.
3. "/team" Team settings: edit policy customTerms (chips input) and entity types (toggles), wired to Firestore usePolicy.
4. "/audit" Compliance dashboard: KPI tiles (Protected items, PII sent = 0, Cloud calls avoided, Surfaces used) + receipts table (live from Firestore).
5. "/debug" keep from before.

Reusable components in apps/web/src/components (RouteBadge, TokenChip, StatusBar, PayloadDrawer, KpiTile). All mock data in apps/web/src/mocks.ts so it can be replaced later.
```

## Task E — Chrome extension UI shell (mock data, no AI)

```
Build the UI shell of apps/extension (mock data only, no AI):
- Side panel with the same look as the web app (reuse Tailwind config): the selected text received from the context menu, the masking view, a task input, a "Send" button and a result card with RouteBadge.
- A content script that detects pastes into textareas on chatgpt.com, gemini.google.com, claude.ai and shows a small non-blocking toast "Airlock: this may contain sensitive data — open side panel?" (detection stub: just a regex for emails/phones for now).
- Manifest permissions: sidePanel, contextMenus, storage, activeTab, scripting. Host permissions only for the 3 chat sites above.
- `pnpm dev:ext` builds to apps/extension/dist, loadable via chrome://extensions → Load unpacked. Instructions in apps/extension/README.md.
```

Then **[USER]**: ask the user to open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, pick `apps/extension/dist`, then right-click selected text → **Protect with Airlock** and confirm the side panel opens.

## Task F — deploy + docs for Claude Code

```
1. Make `pnpm build && firebase deploy --only hosting,firestore` work. Tell me the hosting URL.
2. Create these docs at repo root:
   - PLAN.md: checklist of remaining HARD tasks (for Claude Code later): regexMask, nanoMask (ONLY_ON_DEVICE + structured JSON), tokenVault with alias merging, router (local vs cloud with reason), cloud call with Google Search grounding on masked text only, rehydrate, leakCheck, offline outbox (IndexedDB, masked payloads only), privacy receipts to Firestore, Remote Config live updates, extension wiring, Android app (Kotlin, Firebase AI Logic hybrid, Gemini Nano on Galaxy S25, share-sheet target, "basic protection" fallback), README final, demo video.
   - CLAUDE.md: concise context for a coding agent: what Airlock is, the HARD RULE ("raw unmasked text may only be sent to an ONLY_ON_DEVICE model; never fall back to cloud with raw text; if on-device is unavailable use regex-only masking and show 'Basic protection'"), monorepo map (one line per folder), commands (dev, build, test, deploy, emulators), where mocks live, Firestore schema summary, coding conventions. Under 120 lines.
   - README.md: clean draft: tagline, problem, how it works (Mask → Reason → Restore), why hybrid, tech stack (Firebase AI Logic hybrid inference, Auth, Firestore, Remote Config, App Check, Hosting), setup instructions incl. how to enable Gemini Nano in Chrome desktop 139+, live demo URL, license Apache-2.0.
3. Commit everything with clear messages. Ask the user before pushing to main.
```

## Task G — Android app

**[USER]** first, in Android Studio (not Antigravity):
1. **New Project → Empty Activity (Compose)**, name `Airlock`, package **`com.airlock.app`**, Kotlin, minSdk 26, location `apps/android` in this repo.
2. Copy `google-services.json` (from Task 0) into `apps/android/app/` (it is git-ignored).

Then:

```
In apps/android (an Android Studio Compose project, package com.airlock.app):
- Add Firebase via the BoM: google-services plugin, firebase-auth, firebase-firestore, firebase-config, firebase-appcheck-playintegrity + firebase-appcheck-debug (debug builds), and Firebase AI Logic (firebase-ai) with the on-device/hybrid dependency described at https://firebase.google.com/docs/ai-logic/hybrid (Android section). Follow the official doc for exact artifact names and versions.
- App Check: Debug provider in debug builds, Play Integrity in release.
- An intent-filter so the app appears in the Android share sheet for text/plain (ACTION_SEND). Show the shared text on the main screen.
- Main screen (Compose, Material 3, dark theme) mirroring the web: shared text, masking view placeholder, task field, result card with route badge, status row (online/offline, "Nano: checking…", protection level). Mock data only.
- A debug button "Test on-device" that creates a model with ONLY_ON_DEVICE inference mode and asks "Say hello in 5 words", displaying the result or the exception message. This tells us if Gemini Nano works on the Galaxy S25.
- Make `./gradlew assembleDebug` pass.
```

Then **[USER]**: connect the Galaxy S25 (USB debugging on), install the debug build, share text from WhatsApp to Airlock, press **Test on-device**, and report the exact result or error.

---

## Done = hand over to Claude Code

When everything below is checked, tell the user (in their chat language) that setup is finished and that they should send Claude the Nano test results (Chrome and S25) and the site URL.

## Progress (tick as you go)

- [x] Task 0 — Firebase console (done via CLI, except Google sign-in + AI Logic console clicks)
- [x] Task A — monorepo structure
- [x] Task B — Firebase wiring + /debug + App Check debug token (cloud OK; Nano to confirm in the user's Chrome)
- [ ] Task C — Firestore schema, rules, seed
- [ ] Task D — web UI shell
- [ ] Task E — extension UI shell (loaded in Chrome)
- [ ] Task F — deploy + PLAN.md / CLAUDE.md / README.md
- [ ] Task G — Android app (S25 Nano test reported)
