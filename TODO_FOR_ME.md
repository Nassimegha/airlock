# Things that need you (Nassime)

Claude worked overnight on 25-26 Nov. These steps need your hands or your OK. Nothing was pushed to GitHub.

## 1. Deploy (blocked by the permission system tonight)
Claude was not allowed to run the deploy. From the repo folder, in PowerShell:

```
pnpm deploy
```

This builds the web app and runs `firebase deploy --only hosting,firestore` (hosting + the Firestore security rules
and indexes). Then open https://airlock-hybrid-2a1e8.web.app and check that the landing page loads.
If you want Claude to deploy by itself next time, allow `firebase deploy` in Claude Code permissions.

## 2. Sign-in test (Google popup)
1. Open the site (or `pnpm dev:web` → http://localhost:5173).
2. Click **Sign in with Google** (top right) and pick your account.
3. Open **Team**: you should see the demo team policy. Add a term, click **Save policy**.
4. Open **Audit** → click **Add demo receipts**: 5 receipts appear in the table.
5. Go to **Workspace**, pick a sample, **Seal on device**, **Send sealed**. Back on **Audit**, a new receipt appears.
Tell Claude what you saw (or the error text).

## 3. Gemini Nano in your Chrome (Full protection)
Playwright can't run Nano, so this was not tested by Claude.
1. In your normal Chrome, open http://localhost:5173/app (run `pnpm dev:web` first).
2. Bottom bar: does it say **Gemini Nano: ready** and **Full protection**?
3. Pick the first sample, click **Seal on device** (it takes a few seconds), then **Send sealed**.
Tell Claude: the Nano status, how long masking took, and whether names and health terms were masked.

## 4. Chrome extension
See `apps/extension/README.md`: `chrome://extensions` → **Developer mode** → **Load unpacked** →
`apps/extension/dist`. Then select text on any page → right-click → **Protect with Airlock**, and paste a text
with an email or phone into chatgpt.com to see the warning toast.

## 5. After the "universal" refactor (locale packs)
- The Firestore rules changed (policy `locales`, stricter checks). They were not compiled here (no Java/emulator):
  `pnpm deploy` compiles them first and stops if there is a syntax error. Send Claude the error text if it fails.
- The web UI with the new international samples (US clinic, UK HR, EU law memo) was not re-checked in the browser:
  the dev server was stopped by Windows for low memory. Tests and builds pass. Quick check: `pnpm dev:web`, open
  `/app`, click each sample, **Mask on device**, look at the tokens.
- With every country pack on, a few product codes like "AB 12345" may be masked as IDs (safe side). You can turn
  packs off on the **Team** page.

## 6. Notes from tonight
- The cloud call with Google Search grounding returned **429 (quota)** once; Airlock retried automatically without
  grounding and the answer came back fine. If you see it often, set Remote Config `feature_grounding` to `false`.
- Android (Task G) not started: it needs Android Studio and your Galaxy S25.

## 7. Android setup (needed before the Android app can be built)
Checked 26 Nov morning: this PC has **no Java, no Android SDK, no Android Studio**, and no phone is plugged in.
Do these in order (about 30–60 min, mostly downloads):
1. Install Android Studio from https://developer.android.com/studio (default options;
   it installs the SDK + a JDK automatically).
2. Open Android Studio once and finish its setup wizard (installs platform tools + an emulator image).
3. On the Galaxy S25: Settings → About phone → tap **Build number** 7 times → back to
   Settings → Developer options → turn on **USB debugging**. Plug the phone into the PC
   with a data cable and tap **Allow** on the "Allow USB debugging?" prompt.
4. Tell Muse "Android ready" — it will verify with `adb devices` and continue the build.
