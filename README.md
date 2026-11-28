# Airlock

**Use any AI. Leak nothing.**

Airlock is a universal privacy layer for any AI: Gemini Nano finds and seals
personal data on your device, the cloud AI only ever sees sealed text, and Nano
puts the real values back locally. Built with **Firebase AI Logic hybrid
inference** for the Google #BuildHybridAI hackathon.

Live demo: **https://airlock-hybrid-2a1e8.web.app**

![Airlock landing page](docs/hero-landing.png)

## The problem

People paste patient notes, HR cases, client memos and support tickets into AI
chatbots every day. Names, social security numbers, bank details and health
information end up on third-party servers — against privacy law (GDPR, HIPAA,
and many national laws) and company policy. In May 2023, Samsung restricted
generative AI on company devices after engineers pasted internal source code
into ChatGPT ([TechCrunch, May 2023](https://techcrunch.com/2023/05/02/samsung-bans-chatgpt-generative-ai-use-by-staff-after-data-leak/)).
Banning AI does not work; people just use it on their phones.

## How it works (Detect → Seal → Pass → Return)

![Airlock workspace sealing a clinic note](docs/hero-app.png)

| Step | Where | What happens |
|---|---|---|
| 1. Detect | On-device, `InferenceMode.ONLY_ON_DEVICE` | Gemini Nano plus deterministic rules find personal data while you type: names, emails, phones, addresses, national IDs and passports, bank accounts, IBANs and cards, health data, amounts, dates of birth, and the team's own terms. |
| 2. Seal | On-device | Each value becomes a stable token like `[PERSON_1]` ("Mr van der Berg" joins the same token as his full name) — or, optionally, a realistic locale-appropriate fake identity. A privacy score (0–100) shows what is still at risk and can block sending. |
| 3. Pass | Cloud, `InferenceMode.ONLY_IN_CLOUD` | A router picks where each task runs and explains why in one line. Simple tasks never leave the device. Heavy tasks go to cloud Gemini on sealed text only, with Google Search grounding when needed. Offline, sealed requests wait in an outbox. |
| 4. Return | On-device | The answer comes back with real values restored locally — including live inside ChatGPT, Gemini and Claude through the Chrome extension. |

![Airlock architecture](docs/architecture.svg)

Every outgoing payload passes a **leak check** (no original value, no
ID/phone/email/card/bank pattern, no team term). If it fails, nothing is sent.
Each send writes a **verifiable privacy receipt**: entity counts, route,
latency, PII sent = 0, and the SHA-256 of exactly what left the device. Paste
any payload + hash on the `/verify` page to recompute it. Feeling skeptical?
The **Try to break it** button asks the cloud who the person is — from sealed
text — and shows its real answer.

### Locale packs

Country-specific formats live in pluggable **locale packs**, enabled per team
policy. An international core (email, international phones, IBAN with checksum,
payment cards with Luhn, passports, dates of birth, amounts) is always on.

| Pack | Examples |
|---|---|
| US | Social Security number, US phones, routing and account numbers |
| UK | National Insurance number, NHS number, UK phones, postcodes, sort code and account |
| EU | EU VAT IDs, DNI/NIE, BSN, continental phones, addresses |
| FR | NIR (key-checked), +33 phones, SIRET, work-leave terms |
| MA | CIN, RIB, +212 phones |
| IN | Aadhaar (Verhoeff), PAN, +91 phones |

## Why hybrid

- **Raw text only meets an on-device model.** There is no code path that sends
  unmasked text to the cloud, and no raw fallback: if the on-device model
  fails, the cloud still only gets the sealed payload.
- **The cloud does what it is best at.** Long documents, legal reasoning and
  grounded answers need a large model.
- **Works on any device.** Without Nano, rules still seal IDs, phones, emails,
  cards, bank numbers and known names: the UI shows **Basic protection**
  instead of **Full protection**. Offline, sealed requests wait in an
  IndexedDB outbox.

## Exactly how Firebase AI Logic hybrid inference is used

| Mode | Used for | Code |
|---|---|---|
| `ONLY_ON_DEVICE` | Entity detection ([nanoMask](packages/core/src/nanoMask.ts)), live highlight ([liveDetect](apps/web/src/lib/liveDetect.ts)), local answers, in-page sealing ([nanoLocal](apps/extension/src/lib/nanoLocal.ts)) | [firebase.ts](packages/core/src/firebase.ts) |
| `ONLY_IN_CLOUD` | Sealed reasoning with optional Google Search grounding + grounding retry | [firebase.ts](packages/core/src/firebase.ts) (`makeCloudGenerate`) |
| Model + behavior | Cloud model name, router mode, masked types, locales, fake default, feature flags, kill switch — all from Remote Config, live | [firebase.ts](packages/core/src/firebase.ts) (`watchRemoteSettings`) |

The other Firebase products: **Authentication** (Google, team spaces),
**Cloud Firestore** (live team policies + invite codes, create-only receipts,
strict rules in [firestore.rules](firestore.rules)), **Remote Config**
(real-time), **App Check** (reCAPTCHA Enterprise on web, Play Integrity on
Android, enforced), **Hosting**.

## Surfaces

- **Web app**: seal, send, restore; privacy score; team spaces with invite
  codes; audit dashboard; hash verifier.
- **Chrome extension**: side panel with the same flow; seals prompts inside
  ChatGPT, Gemini and Claude and rehydrates replies as they stream; per-site
  switches; paste-warning toast (detection runs locally). In-page mechanics
  are proven on a mock harness ([apps/extension/e2e](apps/extension/e2e));
  real-site runs are verified in a real Chrome.
- **Android** (planned next): share-sheet target with the same pipeline.

## Repository

```
packages/core       detection, sealing, vault, router, cloud call, rehydrate,
                    leak check, outbox, teams, Firebase wiring (+ Vitest tests)
packages/core/fixtures  42-case multilingual test corpus (shared with Android later)
packages/ui         design tokens + shared React components
apps/web            web app (Vite + React + framer-motion)
apps/extension      Chrome extension (MV3)
apps/android        Android app (planned)
firestore.rules     team-scoped; invites capability-checked; receipts
                    create-only with no raw-text fields
scripts/bench.ts    benchmark behind docs/evidence/metrics.md
```

## Run it locally

Requirements: Node 20+, pnpm, Firebase CLI.

```bash
pnpm install
cp .env.example apps/web/.env          # fill in your Firebase web config (+ App Check debug token for local dev)
pnpm dev:web                           # http://localhost:5173
pnpm test && pnpm lint && pnpm build
npx tsx scripts/bench.ts               # benchmark (see docs/evidence/metrics.md)
pnpm deploy                            # Firebase Hosting + Firestore rules
```

Chrome extension: `pnpm dev:ext`, then `chrome://extensions` → Developer mode →
**Load unpacked** → `apps/extension/dist`.

### Enable Gemini Nano in Chrome (desktop, Chrome 139+)

1. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → **Enabled**.
2. Open `chrome://flags/#optimization-guide-on-device-model` → **Enabled BypassPerfRequirement**.
3. Relaunch Chrome, open `chrome://on-device-internals` and wait until the model is downloaded.
4. Open Airlock: the status bar shows **Gemini Nano: ready** and **Full protection**.

Without these steps Airlock still works with Basic protection.

## Tests and evidence

- `pnpm test`: 300 core tests (incl. the 42-fixture corpus asserting sealed
  output, leak checks and rehydrate round-trips) + 70 extension tests.
- `pnpm lint`, `pnpm build`: clean.
- [docs/evidence/](docs/evidence/): benchmark metrics, Firestore rules matrix,
  and the screenshot set behind every claim. The end-to-end network test
  ([apps/web/e2e/network-leak.mjs](apps/web/e2e/network-leak.mjs)) proves
  sealing makes zero network calls and no PII appears in any request body.

## Limitations (honest)

- Full protection needs a device with Gemini Nano; everything else gets
  rule-based Basic protection (always labeled as such).
- In-page sealing on chat sites depends on their DOM; if a site redesigns,
  the extension falls back to copy-sealed-text mode and says so.
- The token vault lives in memory: answers queued offline restore only if the
  app/panel stays open.
- Team member removal is not implemented yet; policies sync but receipt history
  is visible to anyone who joins a team.

## License

Apache-2.0. See [LICENSE](LICENSE).
