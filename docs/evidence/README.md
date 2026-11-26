# Evidence pack

Every hackathon claim must be verifiable from this folder. Nothing here is hand-written:
each artifact comes from a real command, test run, or screenshot.

| Claim | Evidence | How to reproduce |
|---|---|---|
| Masked payloads never leak PII | `leak-test-output.txt` | `pnpm --filter @airlock/core test` (corpus suite) |
| 0 PII in network requests | `network-*.png` | Playwright run on `/app` with request interception |
| Benchmark numbers | `metrics.md` | `npx tsx scripts/bench.ts` from the repo root |
| Extension seals before send | `ext-*-before/after.png` | Manual run on chatgpt.com / gemini.google.com / claude.ai |
| Try to break it | `break-it.png` | "Try to break it" button on `/app` |
| Offline outbox works | `outbox.png` | Airplane-mode run on `/app` |
| Remote Config is live | `remote-config.png` | Change a value, screenshot the toast + new behavior |
| App Check enforced | `appcheck.png` | Console screenshot + failing call without token |

Rules: real numbers only, no invented stats. Re-run everything the night before submission.
