# Airlock: 3-minute demo video script

Format: screen recording (1920×1080) with voice-over in English. Target length 2:50. All data shown is fictional.
Setup before recording: Chrome with Gemini Nano ready (`chrome://on-device-internals`), signed in on
https://airlock-hybrid-2a1e8.web.app, demo receipts loaded, extension loaded unpacked, Galaxy S25 mirrored if the
Android app is ready.

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Landing page, slow scroll on the headline. | "Every day, people paste patient notes, HR cases and client files into AI chatbots. Banning AI doesn't work. So we built Airlock: use any AI at work without leaking a single secret." |
| 0:15–0:35 | The three cards Mask → Reason → Restore. | "Airlock uses Firebase AI Logic hybrid inference. Gemini Nano runs on your device and masks personal data. Gemini in the cloud reasons on the masked text only. Then your device puts the real values back." |
| 0:35–1:05 | Workspace → click **UK HR case** → **Mask on device**. Status bar shows *Gemini Nano: ready* and *Full protection*. | "Here's an HR grievance from a UK company. One click, and Gemini Nano, running locally with ONLY_ON_DEVICE, plus our rules, finds names, the National Insurance number, the bank details, the sick leave. Each becomes a token. Notice the manager and the employee get different tokens, and 'Mr Hughes' joins the same token as his full name." |
| 1:05–1:30 | Click a token to un-mask a non-sensitive value, then **Send**. Route badge: *Cloud, masked*, reason line mentions Google Search. | "The task needs legal reasoning and current UK law, so the router sends it to cloud Gemini, with Google Search grounding, and tells you why in one line. A leak check runs on every payload. If anything leaked, nothing would be sent." |
| 1:30–1:50 | Answer appears with real names restored. Open **What Google saw**. | "The answer comes back with the real names, restored on the device. And this is exactly what Google saw: tokens only. We store a privacy receipt with counts and a SHA-256 hash, never text." |
| 1:50–2:05 | Pick **US clinic note**, task "Summarize…", **Send**. Badge: *On-device*. Counter *Cloud calls avoided* goes up. | "A simple summary of a patient note? It never leaves the device. Nano answers locally." |
| 2:05–2:20 | DevTools → Network → Offline. Send a heavy task: *Queued offline*. Back online: answer appears under *Sent from the outbox*. | "Offline, masked requests wait in an outbox and are sent when you're back. Raw text is never stored." |
| 2:20–2:35 | Chrome extension: paste the EU memo into chatgpt.com → toast → **Open Airlock** → side panel. | "In the browser, Airlock warns you when you paste sensitive data into ChatGPT, Gemini or Claude, and protects it in a side panel." |
| 2:35–2:45 | Team policy (locale packs, team terms) then Audit dashboard: *PII sent to the cloud: 0*. | "Teams choose their locale packs, US, UK, EU, France, Morocco, India, and their own secret terms, synced live with Firestore and Remote Config. Compliance sees every request, and PII sent: zero." |
| 2:45–2:55 | Back to the landing headline. | "Airlock. Any AI, any country, no secrets leaked. Built with Firebase AI Logic hybrid inference." |

## Checklist before recording
- Run each sample once to warm up Nano (the first prompt is slower).
- Clear old outbox items (DevTools → Application → IndexedDB → `airlock`).
- Hide bookmarks bar and personal tabs; zoom the browser to 110%.
- Record the audio separately with the local Kokoro voice if you prefer a synthetic narrator.
