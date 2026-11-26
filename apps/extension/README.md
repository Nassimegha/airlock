# Airlock Chrome extension

Use ChatGPT, Gemini, Claude or any AI without leaking secrets. The extension runs the same
**Mask (on device) → Reason (cloud, masked) → Restore (on device)** pipeline as the web app
(`packages/core`), in Chrome's side panel.

- **Side panel**: paste or receive a text, mask it on the device (Gemini Nano through Firebase AI Logic
  `ONLY_ON_DEVICE`, plus rules), click tokens that are not sensitive, then send with **Auto / On-device / Cloud**.
  The answer comes back restored on the device. "What Google saw" shows the exact masked payload and its hash.
  **Copy masked text** gives you a safe version to paste into any other AI; **Copy answer** copies the result.
- **Context menu**: select text on any page, right-click, **Protect with Airlock**.
- **Paste warning** on chatgpt.com, gemini.google.com and claude.ai: when a paste looks sensitive, a small toast
  says how many items it found and offers **Open Airlock**. Nothing sensitive, no toast.
- **Team features** (sign-in, team policy, privacy receipts, audit dashboard) live in the
  [web app](https://airlock-hybrid-2a1e8.web.app). The extension does not sign in: it uses the default team
  terms and Remote Config (cloud model, router mode, masked types, outbox, grounding).

## Privacy model

- Raw text goes only to the on-device model or stays local. Cloud calls carry the masked payload, after the
  leak check (`run()` in core). "Copy masked text" goes through the same final check (`sanitizePayload`).
- The paste warning runs Airlock's rules in the page (no model, no network call, no storage, no logs; the
  content bundle is about 46 kB and contains no Firebase code). The pasted text leaves the page only if you
  click **Open Airlock**, and then only inside the browser: service worker → `chrome.storage.session`
  (kept in memory, not readable by content scripts) → side panel, which deletes it as soon as it reads it.
  A text nobody opens expires after 15 minutes. Only the host name of the page is kept, never the URL.
- The toast is drawn in a closed Shadow DOM: the page's CSS cannot restyle it and page scripts cannot read or
  click it. It never takes focus and hides itself after 8 seconds (paused while hovered).
- Content Security Policy: `script-src 'self'; object-src 'self'`. No remote script is loaded. App Check uses
  the registered debug token (`VITE_APPCHECK_DEBUG_TOKEN`), because reCAPTCHA cannot load in an MV3 page.

## Build

Needs `apps/extension/.env` with the same `VITE_*` keys as `.env.example`, including a debug token registered
in Firebase console → App Check → Apps → Manage debug tokens.

```bash
pnpm install
pnpm --filter @airlock/extension build   # one build into apps/extension/dist
pnpm dev:ext                             # rebuilds dist on every change (vite build --watch)
pnpm --filter @airlock/extension test    # unit tests (Vitest)
pnpm --filter @airlock/extension icons   # regenerate public/icons from the logo geometry
```

## Load it in Chrome

1. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick `apps/extension/dist`.
2. Pin Airlock (puzzle icon in the toolbar → pin).
3. After a rebuild, click the reload arrow on the Airlock card, then reload the chat tabs that were already open.

## Try it

- **Side panel**: click the Airlock icon. Pick a sample case, **Mask on device**, then **Send**. Open
  **What Google saw** to see the masked payload. The status bar shows the network, Gemini Nano and the
  protection level (**Full** with Nano, **Basic** with rules only).
- **Context menu**: select a paragraph on any page, right-click, **Protect with Airlock**. The side panel opens
  with the text.
- **Paste warning**: on chatgpt.com, gemini.google.com or claude.ai, paste a text with an email, a phone number
  or an ID number into the chat box. The toast appears at the top right; click **Open Airlock**. Paste plain
  text: no toast. If Chrome refuses to open the panel, the toast says so and a **1** badge appears on the
  Airlock icon: click the icon and the text is there.
- **Gemini Nano**: Chrome 138+ exposes the Prompt API to extensions. Check `chrome://on-device-internals`;
  when the model is ready, the status bar says "Gemini Nano: ready" and masking runs in **Full** protection.

## Code map

| Path | Role |
| --- | --- |
| `src/background.ts` | Service worker: context menu, toolbar behaviour, hand-off to the side panel |
| `src/content.ts`, `src/toast.ts` | Paste warning on the three chat sites (rules only, Shadow DOM toast) |
| `src/SidePanelApp.tsx`, `src/components/` | Side panel UI (shared look from `@airlock/ui`) |
| `src/lib/useAirlockPanel.ts` | Mask → route → restore engine (core pipeline, offline outbox) |
| `src/lib/messages.ts`, `sensitiveSummary.ts`, `maskedCopy.ts` | Pure helpers, unit-tested in `test/` |

## Limits

- No sign-in in the extension (MV3 pages cannot run the popup flow), so no privacy receipts and only the
  default team terms. Use the web app for team features.
- The debug App Check token is fine for an unpacked build; a store build would mint App Check tokens from a
  small backend (`CustomProvider`).
- An answer queued in the offline outbox is restored only if the side panel stays open (the token vault lives
  in memory and is never stored).
