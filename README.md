# Airlock

**Use any AI at work without leaking a single secret.**

Airlock masks personal data on your device with Gemini Nano, lets cloud Gemini do the heavy thinking on the masked
text, then puts the real values back, locally. Built with **Firebase AI Logic hybrid inference** for the Google
#BuildHybridAI hackathon.

Live demo: **https://airlock-hybrid-2a1e8.web.app**

## The problem

People paste patient notes, HR cases, client memos and support tickets into chatbots every day. That sends names,
social security and national ID numbers, bank details, phone numbers and health information to a third party, often
against privacy law (GDPR, HIPAA, and many national laws) and company policy. Banning AI does not work; people just
use it on their phones.

Airlock is a privacy layer anyone can put in front of any AI, in any industry (healthcare, legal, HR, finance,
customer support, personal use) and any country.

## How it works

| Step | Where | What happens |
|---|---|---|
| 1. Mask | On-device, `InferenceMode.ONLY_ON_DEVICE` | Gemini Nano plus deterministic rules find names, emails, phones, addresses, national IDs and passports, bank accounts, IBANs and cards, health data, amounts, dates of birth and the team's own terms, and replace them with tokens like `[PERSON_1]`. The same person always gets the same token, even as "Mr van der Berg" or "Pieter van der Berg". |
| 2. Reason | Cloud, `InferenceMode.ONLY_IN_CLOUD` | A router decides where the task runs and says why in one line. Simple tasks (summaries, translations) run fully on-device. Drafting, legal reasoning and fresh facts (with Google Search grounding) go to cloud Gemini, which only ever receives the masked text. |
| 3. Restore | On-device | Tokens in the answer are swapped back with the real values. Only the user sees them. |

Every outgoing payload passes a **leak check** (no original value, no ID/phone/email/bank pattern, no team term). If it
fails, nothing is sent. The **"What Google saw"** panel shows the exact request, and a **privacy receipt** (entity
counts + SHA-256 of the payload, never text) is stored in Firestore for the compliance dashboard.

### Locale packs

Country-specific formats live in pluggable **locale packs**, enabled per team policy. An international core (email,
international phones, IBAN with checksum, payment cards with Luhn, passports, dates of birth, amounts) is always on.

| Pack | Examples |
|---|---|
| US | Social Security number, US phones, routing and account numbers |
| UK | National Insurance number, UK phones, postcodes, sort code and account |
| EU | EU VAT IDs and phone formats |
| FR | NIR (social security number), +33 phones, French health terms |
| MA | CIN, RIB, +212 phones |
| IN | Aadhaar, PAN, +91 phones |

Adding a country is one file: patterns (with validation such as checksums) plus optional health terms and name
particles.

## Why hybrid

- **Raw text only meets an on-device model.** There is no code path that sends unmasked text to the cloud, and no
  raw fallback: if the on-device model fails, the cloud still only gets the masked payload.
- **The cloud does what it is best at.** Long documents, legal reasoning and grounded answers need a large model.
- **Works on any device.** Without Nano, rules still mask IDs, phones, emails, bank numbers and known names: the UI
  shows **Basic protection** instead of **Full protection**. Offline, masked requests wait in an IndexedDB outbox.

## Surfaces

- **Web app**: paste, mask, send, restore; team policy; compliance dashboard.
- **Chrome extension**: side panel with the same flow, "Protect with Airlock" context menu, and a warning toast when
  you paste sensitive data into ChatGPT, Gemini or Claude (detection runs locally).
- **Android**: share any text to Airlock (Gemini Nano on supported devices such as the Galaxy S25).

## Tech stack

- Firebase AI Logic (Gemini Developer API) with hybrid inference: `ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `ONLY_IN_CLOUD`
- Firebase Authentication (Google), Cloud Firestore (offline cache, strict security rules), Remote Config (live
  updates: cloud model, router mode, masked types, feature flags), App Check (reCAPTCHA Enterprise / Play Integrity),
  Firebase Hosting
- TypeScript, React 18, Vite, Tailwind CSS, Vitest, pnpm workspaces; Chrome MV3; Kotlin + Jetpack Compose

## Repository

```
packages/core       masking engine, token vault, router, leak check, outbox, Firebase wiring (+ Vitest tests)
packages/ui         shared Tailwind preset and React components
apps/web            web app (Vite + React)
apps/extension      Chrome extension (MV3)
apps/android        Android app
firestore.rules     team-scoped, receipts create-only, no raw-text fields
```

## Run it locally

Requirements: Node 20+, pnpm, Firebase CLI.

```bash
pnpm install
cp .env.example apps/web/.env          # fill in your Firebase web config (+ App Check debug token for local dev)
pnpm dev:web                           # http://localhost:5173
pnpm test && pnpm lint && pnpm build
pnpm deploy                            # Firebase Hosting + Firestore rules
```

Chrome extension: `pnpm dev:ext`, then `chrome://extensions` → Developer mode → **Load unpacked** →
`apps/extension/dist`.

### Enable Gemini Nano in Chrome (desktop, Chrome 139+)

1. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → **Enabled**.
2. Open `chrome://flags/#optimization-guide-on-device-model` → **Enabled BypassPerfRequirement**.
3. Relaunch Chrome, open `chrome://on-device-internals` and wait until the model is downloaded.
4. Open Airlock: the status bar shows **Gemini Nano: ready** and **Full protection**.

Without these steps Airlock still works with Basic protection.

## Privacy by design

- Raw text lives only in memory on the device. Firestore stores counts and hashes; the rules reject any receipt with
  a field such as `text`, `raw`, `content`, `prompt` or `payload`, and any receipt with `piiSent != 0`.
- The token vault never leaves the device. The offline outbox stores masked payloads only.
- All sample data is fictional.

## License

Apache-2.0. See [LICENSE](LICENSE).
