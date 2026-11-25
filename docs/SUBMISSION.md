# Airlock: submission text

## Name
Airlock

## Tagline
Use any AI at work without leaking a single secret.

## Links
- Live demo: https://airlock-hybrid-2a1e8.web.app
- Code (Apache-2.0): https://github.com/Nassimegha/airlock
- Video: <YouTube link>

## Description

**The problem.** People paste patient notes, HR cases, client memos and support tickets into AI chatbots every day.
Names, social security numbers, bank details and health information end up on third-party servers, against privacy
law and company policy. Banning AI doesn't work: people just use it on their phones.

**What Airlock does.** Airlock is a privacy airlock between people and cloud AI, built on Firebase AI Logic hybrid
inference:

1. **Mask, on-device.** Gemini Nano (`InferenceMode.ONLY_ON_DEVICE`, structured JSON output) and deterministic rules
   find personal data: names, emails, phones, addresses, national IDs and passports, bank accounts, IBANs and cards,
   health data, amounts, dates of birth and the team's own secret terms. Each value becomes a stable token like
   `[PERSON_1]`; aliases ("Mr van der Berg") join the same token as the full name.
2. **Reason, in the cloud.** A router picks where each task runs and explains why in one line. Simple tasks
   (summaries, translations) run fully on-device. Heavy tasks (drafting, legal reasoning, fresh facts with Google
   Search grounding) go to Gemini with `ONLY_IN_CLOUD`, on masked text only.
3. **Restore, on-device.** Tokens in the answer are swapped back with the real values locally.

**The hard rule.** Raw text only ever meets an on-device model. There is no raw cloud fallback: if Nano fails, the
cloud still only receives the masked payload, and every outgoing payload must pass a leak check (no original value,
no ID, phone, email, card or bank pattern, no team term). Without Nano, Airlock still works with rule-based
"Basic protection" and says so clearly. Offline, masked requests wait in an IndexedDB outbox.

**Universal by design.** Country formats are pluggable locale packs (US, UK, EU, France, Morocco, India) enabled per
team, on top of an international core with checksums (IBAN mod-97, Luhn).

**Trust you can check.** The "What Google saw" panel shows the exact request sent to the cloud. Each request writes
a privacy receipt to Firestore with entity counts and a SHA-256 hash of the payload, never text; Firestore security
rules reject any receipt with a text field or with `piiSent != 0`. A compliance dashboard shows protected items,
cloud calls avoided and "PII sent: 0".

**Surfaces.** Web app, Chrome extension (side panel, context menu, and a warning when you paste sensitive data into
ChatGPT, Gemini or Claude), and an Android app that receives text from the share sheet.

## How we used Firebase
- **Firebase AI Logic hybrid inference** (Gemini Developer API): `ONLY_ON_DEVICE` for detection and on-device answers,
  `ONLY_IN_CLOUD` for masked reasoning with Google Search grounding, `PREFER_ON_DEVICE` on the debug page.
- **Remote Config** with real-time updates: cloud model, router mode, masked types, outbox and grounding flags.
- **Cloud Firestore** with offline persistence and strict rules: team policies, create-only privacy receipts.
- **Authentication** (Google), **App Check** (reCAPTCHA Enterprise on web, Play Integrity on Android), **Hosting**.

## Challenges
- Making Nano's output reliable: structured output schema, tolerant JSON parsing, span re-location in the original
  text, chunking and timeouts, with rules as a safety net.
- Proving the hard rule: tests show the cloud function is never called with a payload that fails the leak check,
  including on fallbacks and retries.

## What's next
More locale packs, an admin view for policy rollout, and on-device restore inside the chat page itself.
