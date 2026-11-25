# Airlock Chrome Extension

Chrome Manifest V3 Extension for Airlock.

## How to load unpacked in Google Chrome:

1. Build the extension:
   ```bash
   pnpm --filter @airlock/extension build
   ```
   (or run `pnpm dev:ext` in the repo root).

2. Open Google Chrome and navigate to:
   ```
   chrome://extensions
   ```

3. Toggle on **Developer mode** in the top right corner.

4. Click **Load unpacked** in the top left.

5. Select the folder `apps/extension/dist`.

6. Select any text on a web page, right-click, and choose **Protect with Airlock** to open the side panel.
