# Airlock — Devpost submission text (DRAFT)

> Draft written before the final review gate. Before submitting, re-check every
> claim against the shipped app and `docs/evidence/`. Links marked `<…>` are filled on submission day.
>
> - Live demo: https://airlock-hybrid-2a1e8.web.app
> - Code (Apache-2.0): https://github.com/Nassimegha/airlock
> - Video: <YouTube link>

## Inspiration

Every day, people paste patient notes, HR cases, client memos and support tickets
into AI chatbots. Names, social security numbers, bank details and health
information end up on third-party servers — against privacy law and company
policy. Companies respond by banning AI tools, and employees just use them on
their phones. We wanted a third option: say yes to AI, with a privacy airlock
in front of it.

## What it does

Airlock is a universal privacy layer for any AI, in any industry, in any country.
**Use any AI. Leak nothing.**

1. **Detect (on-device).** Gemini Nano plus deterministic rules find personal
   data while you type: names, emails, phones, addresses, national IDs and
   passports, bank accounts, IBANs and cards, health data, amounts, dates of
   birth, and your team's own secret terms. Country formats are pluggable
   locale packs (US, UK, EU, France, Morocco, India).
2. **Seal (on-device).** Each value becomes a stable token like `[PERSON_1]`
   ("Mr van der Berg" joins the same token as his full name) — or, optionally,
   a realistic locale-appropriate fake identity. A privacy score (0–100) shows
   what is still at risk and can block sending under your threshold.
3. **Pass (cloud).** A router picks where each task runs and explains why in one
   line. Simple tasks never leave the device. Heavy tasks go to cloud Gemini on
   sealed text only, with Google Search grounding when needed. Offline, sealed
   requests wait in an outbox.
4. **Return (on-device).** The answer comes back with real values restored
   locally — including live inside ChatGPT, Gemini and Claude through the
   Chrome extension, which seals prompts in the page and rehydrates replies
   as they stream.

The hard rule, enforced by tests: raw text only ever meets an on-device model.
Every outgoing payload passes a leak check (no original value, no ID, phone,
email, card or bank pattern, no team term) — if it fails, nothing is sent.
Each send writes a verifiable privacy receipt: entity counts, route, latency,
PII sent = 0, and the SHA-256 of exactly what left the device. Anyone can
recompute the hash on the `/verify` page. Feeling skeptical? The
"Try to break it" button asks the cloud who the person is — from sealed text —
and shows its real answer.

## How we built it

A pnpm monorepo with a framework-free TypeScript core (`detection → sealing →
routing → cloud → rehydrate → leak check`), consumed by a Vite + React web app,
a Chrome MV3 extension (side panel + in-page adapters), and a Kotlin/Compose
Android app with a share-sheet target. Firebase AI Logic hybrid inference does
the heavy lifting: `ONLY_ON_DEVICE` for detection, local answers and restore,
`ONLY_IN_CLOUD` for sealed reasoning. Auth + Firestore sync team policies and
audit receipts live; Remote Config (model, router mode, locales, feature flags,
kill switch) updates running clients in real time; App Check enforces genuine
clients on every call. 300+ Vitest tests include a 42-fixture multilingual
corpus asserting masked output, leak checks and rehydration round-trips, plus a
Playwright end-to-end test proving zero PII in every network request body.

## Challenges we ran into

- Making Nano reliable: structured JSON output, tolerant parsing, span
  re-location, chunking, timeouts — with deterministic rules as a safety net
  ("Basic protection" when Nano is missing, stated honestly).
- Proving a negative: the leak test asserts the cloud is never called with a
  payload that fails the check, including fallbacks, retries, and the offline
  outbox flush.
- Extension surgery: sealing prompts inside three different chat apps and
  rehydrating streaming replies via MutationObserver without breaking their UI.

## Accomplishments that we're proud of

- A real hybrid pipeline where the privacy boundary is architectural, not a promise.
- Evidence over claims: receipts, hashes, benchmarks, and a break-it button.
- Universal by design: six locale packs with checksum-validated detectors.

## What we learned

On-device AI changes the trust equation: when raw data provably never leaves,
features that were "too risky" (HR grievances, patient notes in AI tools)
become safe. Small models + good rules beat a big model for detection
reliability — and every claim needs a receipt.

## What's next

More locale packs, policy rollout for admins, on-device image redaction for
document photos, and a hosted team tier.

## Built with

Firebase AI Logic (hybrid inference), Cloud Firestore, Authentication,
Remote Config, App Check, Hosting, Gemini Nano, React, Chrome Extensions,
Kotlin + Compose.
