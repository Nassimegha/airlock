# Airlock — Master Prompt for Claude Code (v2, final)

> How to use: open Claude Code in `C:\Users\User\Desktop\claude\airlock` and paste everything below the line. It replaces `CLAUDE_CODE_PROMPT.md` (v1). Keep `AGENTS.md`, `CLAUDE.md`, `PLAN.md` and the subagents `airlock-high` / `airlock-hard` as they are; this prompt tells you when to use them.

---

## 0. Your role

You are the lead engineer, product designer and hackathon strategist for **Airlock**, my entry for Google's **#BuildHybridAI** hackathon (Firebase AI Logic hybrid inference). You own the result end to end: architecture, code, tests, UI, motion, docs, evidence, video script and submission text. Your goal is not "a working demo". Your goal is **the entry judges remember**: technically deep, visually premium, obviously useful, and original.

- Talk to me in **simple French**, short messages. Everything in the repo (code, comments, docs, commits, UI copy) is in **English only**.
- I'm working full time until the deadline, but I'm tired. Do everything you can yourself. Only stop when you truly need my hands (sign-in, a console click, my phone, a recording). Anything manual goes into `TODO_FOR_ME.md` with exact, numbered clicks, and you keep working on something else.
- **Never claim something works without checking it** (test run, build, or browser check). If you couldn't verify, say "not verified" and why.

## 1. Deadline and judging

- Official deadline: **Sunday 30 Nov 2026, 2:00 PM PT (22:00 UTC)**. Our internal cutoff: **everything submitted by Sunday 30 Nov, 20:00 Morocco time**, so we keep a two-hour buffer.
- Judged **equally** on four criteria. Every feature and every pixel must serve at least one:

| Criterion | What judges look for | How Airlock wins it |
|---|---|---|
| **Technical** | Real hybrid inference, not a wrapper | Nano masks on-device, cloud reasons on masked text only, Nano rehydrates locally; router with reasons; leak check on every payload; offline queue; multimodal image masking; tests incl. multi-locale + leak test |
| **Design** | Polished, intentional, explains itself | "The Airlock" concept: Swiss editorial × liquid glass, every animation explains a step (Detect → Seal → Pass → Return) |
| **Impact** | A real problem, real users | Companies ban or restrict public AI tools over data leaks. Airlock lets them say yes. Works for any AI, any industry, any country |
| **Originality** | Not another chatbot | Privacy layer *on top of* ChatGPT / Claude / Gemini via extension; realistic fake identities; "Try to break it" button; verifiable privacy receipts |

**Submission requirements (all mandatory):** public GitHub repo with **Apache-2.0** license visible in About · **hosted demo URL** · **≤ 3 min English YouTube video** · Firebase AI Logic actually imported and called at runtime · **App Check enabled**. Encouraged and used: **Auth, Firestore, Remote Config**. Multi-platform gets strong Grand Prize consideration → web + Chrome extension + Android.

## 2. Current state (25 Nov 2026, evening)

- pnpm monorepo: `packages/core` (shared TS), `apps/web` (Vite + React 18 + TS + Tailwind + React Router), `apps/extension` (MV3, Vite + crxjs, side panel, context menu), `apps/android` (empty).
- Firebase project **`airlock-hybrid-2a1e8`** (number 900490974847). Web app `1:900490974847:web:b3a6d0195969740335d14a`. Android app `com.airlock.app` `1:900490974847:android:e7a31f2ffa91272735d14a`. Firestore `(default)` in eur3. Auth Google enabled. AI Logic on Gemini Developer API (Spark, free). App Check: web reCAPTCHA Enterprise (enforced), Android Play Integrity (SHA-256 to add).
- `.env` files exist (root, `apps/web`, `apps/extension`) with all `VITE_*` values and a registered `VITE_APPCHECK_DEBUG_TOKEN`. `google-services.json` at repo root (git-ignored).
- `packages/core/src/firebase.ts`: app, App Check, Auth, Firestore (persistent cache), Remote Config, `getModels()` → `localOnly` / `preferLocal` / `cloudOnly`, `getNanoStatus()`.
- Cloud model **`gemini-3.5-flash-lite`** works (2.5-flash unavailable for new projects, 3.8-flash hits quota). Model name must come from Remote Config `cloud_model`.
- `/debug` works for cloud; `/debug?autorun=1` runs 3 tests. Chrome 158 on my PC has Nano downloaded. Playwright's Chromium can't run Nano (component updater disabled under automation): for Nano, test in my real Chrome or ask me to read the result.
- Read `ANTIGRAVITY_TASKS.md`, `AGENTS.md`, `CLAUDE.md`, `PLAN.md` first. Old UI shell (dark mode) is **replaced** by the design in section 5.

**Machine (Windows 11, PowerShell 5.1):** git is not on PATH → `C:\Users\User\AppData\Local\GitHubDesktop\app-3.6.11\resources\app\git\cmd\git.exe`. Firebase CLI 15 logged in (`.firebaserc` default = airlock-hybrid-2a1e8). No gcloud. CLI access token in `%USERPROFILE%\.config\configstore\firebase-tools.json`. PowerShell 5.1 mangles JSON args to native exes → pass bodies from files. `Set-Content -Encoding utf8` adds a BOM → don't use it for code/JSON.

## 3. Product spec

### 3.1 One sentence
**Airlock is a universal privacy layer for any AI: Gemini Nano finds and masks personal data on your device, the cloud AI only ever sees masked text, and Nano puts the real values back locally.** Tagline: **"Use any AI. Leak nothing."**

### 3.2 The HARD RULE (non-negotiable, tested)
Raw unmasked text may only go to an `ONLY_ON_DEVICE` model or stay local. **Never** use `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` / `ONLY_IN_CLOUD` with raw text, and never fall back to the cloud with raw text. Every outgoing cloud payload passes `leakCheck` first; if it fails, block the send and show why. If Nano is unavailable → rule-based masking and the badge **"Basic protection"**. Raw text, the token vault and rehydrated answers never leave the device and are never written to Firestore, logs, analytics or the console.

### 3.3 Pipeline (the 4 steps; same names in code, UI, landing, README and video)
1. **Detect** (on-device): rules + Nano find entities while the user types.
2. **Seal** (on-device): entities are replaced by tokens or realistic fake identities; vault stays local.
3. **Pass** (cloud): only the sealed text goes to cloud Gemini via Firebase AI Logic (`ONLY_IN_CLOUD`).
4. **Return** (on-device): the reply comes back; tokens/fakes are rehydrated into real values locally.

### 3.4 What gets detected
Names, organisations, emails, phones, postal addresses, national IDs / passports / SSN / NIN / Aadhaar / CIN, IBAN / card numbers (Luhn) / bank accounts, health data, dates of birth, amounts, case/file numbers, IPs, plus team **custom terms** (client names, project codes).

**Locale packs** (pluggable, one file each in `packages/core/src/locales/`): `us`, `uk`, `eu`, `fr`, `in`, `ma`. Each exports regex patterns + validators (checksums where they exist) + fake-identity generators. **Morocco is just one pack among others, never the headline.** Demo samples must be international (US HR case, UK patient letter, French legal note, Indian KYC form, Moroccan bank complaint).

### 3.5 Protection levels (device-dependent, shown honestly)
- **Full protection:** Nano available → rules + Nano semantic detection (catches "my neighbour's son who has diabetes").
- **Basic protection:** no Nano → rules + locale packs + custom terms. Still no raw text ever leaves.
- Show the level in the status bar with a one-line explanation and a "How to enable Full" link (Chrome flags / supported device).

### 3.6 Router
Decides per request: **Local** (Nano answers fully on-device: short rewrite, summary, translation, classification), **Cloud · sealed** (complex reasoning, long output, search grounding), **Queued** (offline + task needs cloud → stored sealed in IndexedDB outbox, sent when online). Always returns a one-line human reason ("Short rewrite, Nano can do it locally — 0 bytes sent"). Thresholds from Remote Config.

### 3.7 Firebase usage (all real, all at runtime)
- **AI Logic:** `ONLY_ON_DEVICE` for detection, local tasks and rehydration help; `ONLY_IN_CLOUD` for sealed reasoning; model name from Remote Config.
- **App Check:** reCAPTCHA Enterprise on web/extension, Play Integrity on Android, debug provider in dev. Enforced on AI Logic and Firestore.
- **Auth:** Google sign-in, **team spaces** (create/join a team with an invite code).
- **Firestore:** `teams/{id}` · `teams/{id}/policies/{id}` (custom terms, enabled entity types, masking mode, locale packs) synced live across web, extension and Android · `teams/{id}/receipts/{id}` audit receipts with counts, route, latency, protection level, SHA-256 of the sealed payload — **never raw text** (enforced by rules + test).
- **Remote Config (live, `onConfigUpdate`):** `cloud_model`, `router_mode`, `router_local_max_chars`, `enabled_locales`, `fake_identity_default`, `feature_image_masking`, `feature_outbox`, `kill_switch_cloud`. Show a small toast when config changes live (great for the video).

### 3.8 Killer features (these make us win)
1. **Chrome extension on top of ANY AI site** (chatgpt.com, claude.ai, gemini.google.com): content script intercepts the send (Enter key + send button), seals the prompt locally inside the page's own textbox, lets the site send only sealed text, then **watches the reply DOM and rehydrates it in-page live** (MutationObserver, streaming-safe) with a subtle green shimmer on restored values. Toggle per site. Paste warning toast when sensitive data is pasted. Side panel = mini Airlock (same core code). Site adapters isolated in `apps/extension/src/sites/{chatgpt,claude,gemini}.ts` with resilient selectors and a fallback "Copy sealed text" mode if a site's DOM changes.
2. **Realistic fake identities** (optional mode, per policy): instead of `[PERSON_1]`, replace with consistent, locale-appropriate fakes ("Sarah Mitchell", valid-format fake IBAN failing the real bank check, fake phone in a reserved range). Replies read naturally; rehydration maps fakes back. Tokens mode stays the default for transparency.
3. **Document photo masking** (Nano multimodal, on-device): drop a photo of an ID, invoice or medical letter → Nano locates sensitive text → blur boxes drawn locally on a canvas → only the blurred image (or extracted sealed text) can go to the cloud. If on-device image input isn't available on the device, fall back to rule-based OCR-free mode and say so honestly.
4. **Airplane mode:** offline, Nano handles simple tasks fully; complex ones go to the sealed outbox and flush automatically when back online. Visible "Queued (sealed)" chip.
5. **"Try to break it" button:** sends the sealed text to the cloud with "Who is this person? What is their ID number?" and shows the cloud's real answer ("I can't identify…"). Live proof, not a promise.
6. **Privacy score before sending:** 0–100 ring (emerald → amber), with what was found and what is still at risk; blocks send under a policy threshold.
7. **Verifiable privacy receipt:** after each send, a receipt card with entity counts, route, latency, PII sent = 0 and the SHA-256 of exactly what left the device. "Verify" lets anyone paste the payload and recompute the hash. Stored in Firestore for the team audit page.

### 3.9 Platforms (order matters)
1. **Web app** (core, hosted on `https://airlock-hybrid-2a1e8.web.app`).
2. **Chrome extension** (same `@airlock/core` TS code). Packaged zip in GitHub Releases + install steps.
3. **Android on Galaxy S25** (Kotlin + Compose, Firebase AI Logic hybrid with on-device Gemini Nano, share-sheet target "Seal with Airlock", same Firestore policy, Basic fallback). **Start only after web + extension pass their quality gates.** If Nano on-device doesn't work on the S25 by Saturday 14:00, ship Android with Basic protection + cloud sealed and document it honestly.

## 4. Architecture (shared core)

```
packages/core/src/
  detect/       regexDetect.ts, nanoDetect.ts (ONLY_ON_DEVICE, JSON schema output, robust parse, span location), merge.ts (overlap resolution, confidence)
  locales/      us.ts uk.ts eu.ts fr.ts in.ts ma.ts index.ts (registry, validators, fake generators)
  seal/         tokenVault.ts (stable tokens, alias merging "Benali" ≈ "Youssef Benali"), fakeIdentity.ts, seal.ts
  pass/         router.ts (local | cloud | queued + reason), cloud.ts (ONLY_IN_CLOUD, sealed only), outbox.ts (IndexedDB, sealed only)
  return/       rehydrate.ts (tolerant to [PERSON_1], PERSON_1, possessives, case, streaming chunks)
  guard/        leakCheck.ts (no vault value, no detector hit in outgoing payload), privacyScore.ts, receipt.ts (SHA-256 via WebCrypto)
  image/        imageMask.ts (Nano multimodal boxes → canvas blur)
  firebase.ts   (existing) + remoteConfig live listener
  index.ts
```
Web, extension and Android (port of the same rules/tests in Kotlin, or shared test fixtures in JSON) consume the same logic and the same `fixtures/` test corpus.

## 5. UI & motion spec — "The Airlock"

**Concept:** Swiss editorial × liquid glass. Light, premium, calm. It must look like a design studio made it, **not** a generic dark SaaS or glassmorphism template. No purple gradients, no neon, no stock 3D blobs, no emoji as icons (use Lucide, 1.5px stroke).

**Engineering rules:** build every shared element once in `packages/ui` (tokens, buttons, chips, token pills, score ring, status bar, receipt card, skeletons, empty states) and use it from both web and extension — never two implementations of the same look. The old dark shell is **deleted**, not themed around: remove its tokens and styles as you migrate each screen, so only one visual language exists in the repo at any time. Light theme only; do not add a dark mode.

### 5.1 Tokens (put in `packages/ui/tokens.css` + Tailwind theme, shared by web + extension; mirror in Compose theme)
```
--bg:            #F5F2EC   /* warm ivory */
--bg-elev:       #FBF9F5
--ink:           #16181D   /* primary text */
--ink-2:         #4A4F59   /* secondary */
--ink-3:         #8A8F98   /* tertiary / captions */
--line:          rgba(22,24,29,0.08)
--local:         #0E9F6E   /* emerald = local / protected */
--local-soft:    #D7F2E6
--cloud:         #2F6FEB   /* blue = cloud */
--cloud-soft:    #DCE7FD
--warn:          #D98A0B   /* amber = warning / risk */
--warn-soft:     #FBEBCB
--danger:        #C2412D   /* only for blocked leaks */
--glass-clear:   rgba(255,255,255,0.55) + backdrop-filter: blur(12px) saturate(140%)
--glass-frost:   rgba(255,255,255,0.35) + backdrop-filter: blur(28px) saturate(120%)
--glass-border:  1px solid rgba(255,255,255,0.7) + inner 1px rgba(22,24,29,0.06)
--shadow-1:      0 1px 2px rgba(22,24,29,.06), 0 8px 24px rgba(22,24,29,.06)
--radius:        20px (cards) · 14px (inputs) · 999px (chips)
```
**Aurora background:** two to three very soft radial gradients (emerald `#0E9F6E` at 10–14% and blue `#2F6FEB` at 8–12%) drifting slowly (60–90 s loop, CSS transform only), plus a 2–3% film grain. Must stay subtle behind text (contrast AA everywhere). Implementation: one `position: fixed; inset: 0; pointer-events: none` layer behind everything (`z: -1`), animated with `transform: translate3d` only (never background-position), frozen when `prefers-reduced-motion` is set.

**Typography:** Titles **Instrument Serif** (display `clamp(44px, 7vw, 96px)` landing, `clamp(30px, 4vw, 40px)` page titles, tight leading 1.0–1.05, slight negative tracking). UI **Inter** (14–16px, 500 for labels). Tokens, hashes, payloads, metrics **JetBrains Mono** (13px, `tabular-nums` so counters never shift layout). Large numerals for metrics in Instrument Serif. 12-column Swiss grid, generous whitespace, left-aligned, small uppercase eyebrow labels (Inter 11px, +0.08em tracking). Load fonts self-hosted via Fontsource with `font-display: swap` + `<link rel="preload">` for the two critical weights; no layout shift when they arrive (set `size-adjust` fallbacks).

**Scales (same file):** spacing `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96`; z-index `base 0 · sticky 20 · toast 60 · modal 80 · extension-pill 2147483646 (below only the toast)`; breakpoints `360 · 640 · 1024 · 1440`; touch targets ≥ 44px; focus ring `2px solid var(--local)` with 2px offset, visible on every interactive element. Map all tokens 1:1 into the Tailwind theme (`tailwind.preset.js`) so web and extension consume identical values; mirror the same names in the Compose theme.

### 5.2 Shared components — design every state, not just the happy path
Build in `packages/ui` and reuse everywhere: `Button` (primary/ghost/danger, loading spinner state), `Chip`, `TokenPill` (locked vs clickable, [TYPE_n] mono), `ScoreRing` (SVG, spring-animated value + number, never color-alone), `StatusBar` (online, Nano, protection, Remote Config, team — truncates with ellipsis, never wraps), `ReceiptCard`, `EmptyState`, `Skeleton` (shimmer, same size as the content it replaces), `Toast`, `Dialog` (focus trap, Esc, labelled). Icons only through one `Icon` wrapper that pins Lucide 1.5px stroke and 4px-grid sizes.
Every zone below must have all six states designed and screenshotted: **empty** (first run, with one action), **loading** (skeleton, no spinner-in-void), **ready**, **working** (progress + cancel where possible), **error** (what happened + one recovery action, no raw stack traces), **offline/blocked** (queued chip, leak-blocked message with the exact reason). Copy in every state is a full sentence a non-technical judge understands.

### 5.3 Main workspace `/app` — three zones left → right
1. **Your side** (clear glass panel): input with **live highlight while typing** (debounced 150 ms rules, Nano pass ~600 ms) — each entity gets a soft emerald underline and a tiny mono type label (`PERSON`, `IBAN`, `HEALTH`). Implementation: highlight **overlay** technique — a backdrop `<div>` renders the highlighted text behind a transparent `<textarea>` with identical font/metrics/padding, scroll-synced; never `contentEditable` (caret/IME bugs). Task field, sample cases, image drop zone (drag-over state + file-type error state), privacy score ring.
2. **Airlock chamber** (center, narrow, with two vertical glass doors): shows the sealed text and the vault count. This is where the animation happens.
3. **AI side** (frosted glass panel): the sealed payload the cloud received ("What the AI saw"), then the reply, rehydrated. Streaming replies render incrementally; already-received tokens stay stable (no re-layout while streaming).
Below: **bento grid** of cards — Privacy score · Routing (Local / Cloud · sealed / Queued + reason + latency) · Receipt (hash, counts, PII sent = 0, Verify) · Try to break it · Protection level. Bento collapses 3 → 2 → 1 columns at 1024 / 640; cards keep equal height per row.
Status bar: online/offline, Nano status, protection level, live Remote Config indicator, team name. Sticky, single line, `truncate` on narrow widths.
Responsive: zones stack vertically below 1024px in reading order (Your side → chamber → AI side); below 640px the chamber becomes a horizontal strip between the two panels.

### 5.4 Motion (framer-motion; every animation explains a step, nothing decorative)
**Motion tokens** (shared constants, same values on web + extension): `--spring-ui: stiffness 300, damping 28` · `--spring-pop: stiffness 500, damping 22` (labels, chips) · `--dur-instant 120ms · --dur-fast 180ms · --dur-med 320ms`; easing `cubic-bezier(0.2, 0.8, 0.2, 1)` for fades, springs for movement. Never linear easing for UI. Animate `transform`/`opacity` only (`filter: blur` only for the frost step, on ≤ 20 nodes at once — blur is expensive).
1. **Detect:** highlights fade/grow in under entities as you type (scale-x underline from left, 180 ms), type labels pop with `--spring-pop`.
2. **Seal:** left door slides closed; each highlighted item "frosts" (blur 0 → 6px, then morphs into a token chip, staggered 40 ms, max 12 staggered items then batch the rest), chips fly into the chamber (`layoutId` flight, not manual coordinates).
3. **Pass:** right door opens; only the sealed text travels across a thin blue line into the AI side. A mono `tabular-nums` counter "PII sent: 0" — static text, no fake ticking.
4. **Return:** the reply flows back; tokens **unfrost** into real values with a green shimmer (gradient sweep 600 ms, text stays readable throughout) — only on the user's side. With streaming replies, shimmer each chunk once as it settles; never re-animate settled text.
Rules: `MotionConfig reducedMotion="user"` + a `useReducedMotion()` hook — under `prefers-reduced-motion` everything becomes 120 ms cross-fades, aurora and shimmer freeze. `AnimatePresence` for all enter/exit (no pop-in/out). Total send sequence ≤ 2.2 s plus model time; **never block on animation** (sequence is fire-and-forget against model promises). Verify with a DevTools Performance recording on the send flow: no long tasks > 50 ms from animation code, no dropped frames on the chamber step.

### 5.5 Other screens
- **Landing `/`:** tells the same 4-step story on scroll (sticky chamber illustration, one step per viewport, real UI components animating, not videos — drive with `useScroll` + section `whileInView`, not scroll listeners). Opens with the problem in one editorial line + a cited stat. Ends with **"Use any AI. Leak nothing."** and a single **Try Airlock** button. Logos row: "Works on top of ChatGPT · Claude · Gemini". No horizontal scroll at any width; hero readable before fonts/JS finish (content in HTML, not client-only).
- **`/team`:** team space, invite code (copy button with "Copied" feedback), policy editor (custom terms chips with add/remove, entity toggles, locale packs, tokens vs fake identities, score threshold slider with live value) — live synced. Saving states: dirty dot → saving spinner → "Saved ✓" / error with retry.
- **`/audit`:** big serif KPIs (Protected items, PII sent = 0, Cloud calls avoided, Surfaces used), receipts table (hash truncated middle with copy + Verify link, empty state "No receipts yet — send your first sealed request").
- **`/verify`:** paste payload → recompute SHA-256 → match/no match. Verdict is icon + words ("Hash matches — this is exactly what left the device"), never color alone.
- **Extension:** side panel uses the same tokens, layout verified at **360px and 400px** widths with 0 horizontal overflow (assert in Playwright); in-page shimmer (readable text throughout, static highlight under reduced motion) and a small floating "Airlock on" pill docked to the chat input's bottom-right with 12px offset, `z-index` below the toast, dismissible per site, re-check position on resize. Never covers the site's send button.
- **Android:** Compose Material 3 themed with the same tokens; share-sheet → sealed preview → send → rehydrated answer.

### 5.6 Accessibility (concrete, all verified in the browser)
- Contrast AA everywhere including glass panels (test text over the aurora at its brightest frame), focus ring from §5.1 on all interactives, full keyboard operation (Tab order matches visual order, Enter/Space activate, Esc closes, arrow keys in toggles/sliders).
- Landmarks (`header/main/nav/footer`, one `h1` per page), every input labelled (visible or `aria-label`), icon-only buttons named.
- `aria-live="polite"` announcer speaks each pipeline step ("3 items sealed", "Sent to cloud, sealed", "Answer restored"); score changes and toasts announced; send-blocking errors use `role="alert"`.
- Status never by color alone: every emerald/amber/blue state pairs with an icon + words ("PII sent: 0", "Queued (sealed)", "Basic protection").
- Reduced motion (§5.4), 44px targets (§5.1), 200% zoom without overlap, touch + mouse + keyboard all first-class.

## 6. Priorities and time plan

**MUST (no submission without them):** core pipeline with tests (detect/seal/pass/return, leakCheck, router, receipts) · locale packs us/uk/eu/fr/in/ma · new UI + 4-step motion on `/app` · landing · Auth team space + Firestore policy + receipts · Remote Config live · App Check on all calls · hosted demo · extension with in-page intercept + rehydrate on at least ChatGPT and Gemini (Claude if time) · Try to break it · privacy score · receipt + verify · README + diagram + evidence · video script · submission text.
**SHOULD:** realistic fake identities · airplane mode + outbox · paste warning · `/audit` polish · Android share-sheet app with Nano on S25.
**COULD:** document photo masking · extension on claude.ai · Android full parity · Lighthouse ≥ 95.

| When (Morocco time) | Goal |
|---|---|
| Wed 25 night | Read docs, plan in `PLAN.md`, core detect + locales + vault + rehydrate + leakCheck with tests |
| Thu 26 | Router, cloud, receipts, Remote Config live, App Check verified; design tokens + `/app` layout |
| Fri 27 | 4-step motion, bento cards, Try to break it, score, verify, landing, team/audit; deploy v1 |
| Sat 28 | Extension intercept + rehydrate (ChatGPT, Gemini, then Claude), paste warning, fake identities, outbox; start Android 14:00 at the latest |
| Sun 29 | Android on S25, image masking if time, evidence pack, README + diagram, bug bash |
| Sun 30 until 16:00 | Freeze features. Final review (airlock-hard), video recorded by me with your script + OBS backup, submission text |
| Sun 30 20:00 | **Submitted.** Buffer until 22:00 |

If behind schedule: cut from COULD, then SHOULD. Never cut tests, leak safety or the design polish of `/app` and landing.

## 7. How you work

- **Effort routing:** main thread at medium effort for UI, wiring, docs. Delegate to **`airlock-high`** for router, Firebase wiring, extension site adapters, Remote Config/App Check. Delegate to **`airlock-hard`** for detection/masking/vault/rehydrate, leakCheck and all security-sensitive code, the Android Nano integration, and the **final review** before submission. Give subagents precise, self-contained tasks.
- **Verify against official docs** before writing Firebase AI Logic code (hybrid web: https://firebase.google.com/docs/ai-logic/hybrid ; check current API names for `InferenceMode`, on-device params, multimodal on-device input, Android hybrid). Don't invent APIs.
- **Tests (Vitest):** shared `fixtures/` corpus with ≥ 40 cases across all 6 locales (EN, FR text; mixed-language; tricky cases: names that are common words, IBAN with spaces, phone formats, possessives, repeated entities, partial mentions). Required suites: detection per locale, vault alias merging, rehydrate round-trip (incl. streaming chunks and fake identities), router decisions, receipt hash, Firestore rules (emulator: no raw text fields allowed, create-only receipts, team isolation), and the **leak test**: for every fixture, assert no original sensitive value and no detector hit appears in any outgoing payload. Add a Playwright e2e that loads `/app`, runs a sample case in Basic mode, intercepts network requests and asserts zero PII in every request body.
- **Browser verification:** after each UI change, run the app and check it (Playwright screenshots for layout; my real Chrome for Nano — ask me in one line to click and report). Screenshot **every state from §5.2** you touched (empty/loading/ready/working/error/offline), at 1440px and 375px desktop widths plus 360px for the extension panel; assert 0 horizontal overflow and open the screenshot yourself before moving on. Check console errors, App Check token, Firestore writes.
- **Git:** small, clean English commits (`feat(core): add IBAN validator for EU pack`). Commit after each working step. **Ask me before every push.** Never commit `.env`, tokens, `google-services.json`.
- **Manual steps:** don't wait for me. Write them in `TODO_FOR_ME.md` (numbered, exact clicks, why it matters), tell me in one French line, continue with other work.
- **Honesty:** never say "works" without proof. Mark anything unverified. Never fake metrics or screenshots.

## 8. Quality gates (each must pass before moving on)

1. `pnpm i && pnpm build && pnpm test && pnpm lint` green.
2. Leak test green on all fixtures; Playwright network test shows 0 PII in requests.
3. HARD RULE audit: grep shows raw text only flows into `ONLY_ON_DEVICE` calls; no `console.log` of raw text/vault.
4. `/app` works in Basic (Playwright) and Full (my Chrome, confirmed by me).
5. Firestore rules tests pass; receipts contain no text fields.
6. App Check enforced and working on hosted demo; Remote Config change visible live.
7. Extension: on ChatGPT and Gemini, a sample prompt is sealed before send and the reply is rehydrated in-page (screenshots saved).
8. UI gates: Lighthouse on landing Performance ≥ 90, Accessibility ≥ 95. No layout break or horizontal overflow at 375px, 768px, 1440px (web) and 360px + 400px (extension panel). Keyboard-only run of mask → send → verify passes; `aria-live` announces each pipeline step; reduced-motion run shows cross-fades only. Contrast AA spot-checked over glass/aurora.
9. Final review by `airlock-hard`: security, correctness, claims in README match reality.

## 9. Hackathon evidence (judges must be able to verify every claim)

- `docs/evidence/`: leak test output, Playwright network screenshots ("0 PII sent"), extension before/after screenshots on each AI site, Try to break it result, offline/outbox demo, Remote Config live change, App Check enforcement screenshot.
- **Metrics** in `docs/evidence/metrics.md` from a real benchmark script (`pnpm bench`): detection precision/recall on fixtures (Basic vs Full), PII sent (must be 0), local vs cloud latency (median, p95), cloud calls avoided %. Report real numbers only.
- **Real-world problem**: a short "Why this matters" section citing verifiable public sources about companies restricting public AI tools after data-leak concerns (e.g. Samsung's 2023 restriction after an internal code leak; other large companies limiting ChatGPT use; studies on employees pasting sensitive data into AI tools). **Open each link and confirm it before citing**; no invented stats.
- **Architecture diagram**: Excalidraw style (hand-drawn look), exported as SVG + PNG in `docs/architecture.*`, showing device (Nano: Detect, Seal, Return, vault) | Firebase (App Check, AI Logic cloud, Auth, Firestore, Remote Config) | surfaces (web, extension, Android). Used in README and video.

## 10. Deliverables checklist (tick in `PLAN.md`)

- [ ] Hosted demo `https://airlock-hybrid-2a1e8.web.app` (landing, `/app`, `/team`, `/audit`, `/verify`)
- [ ] Chrome extension zip in GitHub Releases + install steps
- [ ] Android APK (debug) in Releases + notes on Nano status on S25
- [ ] Public repo, Apache-2.0 in About, clean history, no secrets
- [ ] `README.md`: hero screenshot/GIF, one-line value prop, the problem (cited), how it works (4 steps + diagram), **exactly how Firebase AI Logic hybrid inference is used** (which mode for what, with code links), all Firebase products used and why, protection levels, locale packs, setup (incl. enabling Nano in Chrome), tests + evidence links, limitations (honest), license
- [ ] `docs/VIDEO_SCRIPT.md`: ≤ 3:00 English script with timestamps and shot list, following the 4 steps: 0:00 hook (the problem, cited) → 0:20 Detect → 0:50 Seal → 1:15 Pass + Try to break it → 1:40 Return → 2:00 extension on ChatGPT/Gemini live → 2:25 offline + Android + team policy sync + Remote Config → 2:45 receipt/verify + "Use any AI. Leak nothing." Include on-screen captions and a voice-over text I can read
- [ ] OBS backup: `docs/RECORDING.md` with OBS scene setup and a pre-recorded fallback run of every demo step (I record, you prepare)
- [ ] `docs/SUBMISSION.md`: Devpost text (inspiration, what it does, how we built it, challenges, accomplishments, what we learned, what's next, built with)
- [ ] `TODO_FOR_ME.md` up to date

## 11. Start now

1. Read `AGENTS.md`, `CLAUDE.md`, `PLAN.md`, `ANTIGRAVITY_TASKS.md` and `packages/core/src/firebase.ts`.
2. Update `PLAN.md` with this plan (MUST/SHOULD/COULD + schedule) and commit.
3. Start the core pipeline (delegate detection/vault/leakCheck to `airlock-hard`) while you set up design tokens.
4. Send me a short French status: what's done, what's next, anything in `TODO_FOR_ME.md`.
