# Contributing to Airlock

Welcome. Read `CLAUDE.md` first (5 minutes): it has the repo map, the commands and the rules.

## 1. Setup (about 10 minutes)
1. Install Node 20+, pnpm (`npm i -g pnpm`) and, if you will deploy, the Firebase CLI (`npm i -g firebase-tools`).
2. `pnpm install`
3. Ask the repo owner for the `.env` values **in a private message** (never in an issue, a commit or a chat
   channel). Create three files from `.env.example`: `.env` (root), `apps/web/.env`, `apps/extension/.env`.
4. Local App Check: the owner registers a debug token for you in the Firebase console (App Check → Apps →
   Manage debug tokens). Put it in `VITE_APPCHECK_DEBUG_TOKEN`. Without it, cloud calls fail with an App Check error.
5. `pnpm dev:web` → http://localhost:5173

## 2. Before every commit
```bash
pnpm test && pnpm lint && pnpm build
```
All three must pass. Add a Vitest test for any change in `packages/core`.

## 3. The one rule you must not break
Raw, unmasked text never goes to the cloud. It can only go to an `ONLY_ON_DEVICE` model or stay local. Every
outgoing payload goes through `sanitizePayload` + `leakCheck` in `packages/core/src/pipeline.ts`. The UI never calls
the cloud directly, only through `run()`. Raw text is never written to Firestore, IndexedDB, localStorage or logs.
If you touch `leakCheck.ts`, `mask.ts`, `pipeline.ts` or `firestore.rules`, ask for a review before merging.

## 4. Workflow
- Work on a branch (`feat/...`, `fix/...`) and open a pull request into `main`. Do not push straight to `main`.
- Small commits, Conventional Commits style (`feat(web): ...`, `fix(core): ...`).
- Everything in the repo is in English (code, comments, UI text, docs).
- Never commit `.env*` (except `.env.example`), `google-services.json` or keys. They are git-ignored; keep it so.
- Deploy (`pnpm deploy`) only after agreeing with the owner: it publishes the live site and the Firestore rules.

## 5. Where things are
- What is done and what is left: `PLAN.md`
- Steps that need a human (Nano in Chrome, sign-in, extension, Android): `TODO_FOR_ME.md`
- Demo script and submission text: `docs/`
- Deadline: Sun 30 Nov 2026, 22:00 Morocco time (UTC+0).
