# Recording guide (OBS backup plan)

The demo video (≤ 3:00, English) is recorded by Nassime from `docs/VIDEO_SCRIPT.md`.
This file sets up OBS so every shot is one click, plus a fallback if live recording fails.

## OBS setup (once)

1. Install OBS Studio (Windows). Settings → Video: Base 1920x1080, Output 1920x1080, 30 fps.
2. Settings → Output → Recording: format MP4, encoder NVENC (or x264), quality "High".
3. Settings → Audio: one mic input only; mute desktop audio to avoid notification sounds.
4. Create one Scene Collection "Airlock demo" with these scenes (hotkeys F1–F5):
   - `1-landing`: Browser Source → `https://airlock-hybrid-2a1e8.web.app` (or localhost), 1920x1080.
     Hide the cursor (right-click source → uncheck "Capture Cursor") except when clicking.
   - `2-workspace`: Browser Source → `/app`. Pre-load the UK HR sample before recording.
   - `3-extension`: Window Capture → Chrome with the side panel open + chatgpt.com tab.
   - `4-phone`: Window Capture → scrcpy mirror of the Galaxy S25 (only if Android is ready).
   - `5-receipt`: Browser Source → `/verify` with a sample payload + hash pre-pasted.
5. Do a 10-second test recording per scene; check text is readable at 1080p.

## Recording day checklist

- Close mail/chat; enable Do Not Disturb. Charge the phone.
- Chrome: signed in, Nano ready (`chrome://on-device-internals`), demo receipts loaded,
  extension loaded unpacked, Remote Config defaults (grounding ON for the video).
- Print the voice-over text from `VIDEO_SCRIPT.md`; read it once out loud first.
- Record each timestamp block as its own clip (OBS Start/Stop Recording per block);
  clap once on camera at the start of each clip for easy sync.

## Fallback (if anything breaks live)

For every block in the shot list, keep one pre-recorded good take in
`docs/evidence/video-takes/` (not committed if > 50 MB — keep on disk + YouTube
unlisted). If the live site misbehaves during recording, narrate over the fallback
take instead. Never fake a screen: only use takes recorded from the real running app.
