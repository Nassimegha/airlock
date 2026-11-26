# Airlock — video script (≤ 3:00, English)

Screen recording 1920x1080 + read-aloud voice-over. All data fictional.
Target 2:50. Setup: Chrome with Nano ready, signed in, demo receipts loaded,
extension loaded unpacked, S25 mirrored if Android is ready. On-screen captions
mirror the bold lines.

| Time | Shot | Voice-over (read this) |
|---|---|---|
| 0:00–0:18 | Landing headline + scroll. Caption: **The problem**. | "Every day, people paste patient notes, HR cases and client files into AI chatbots. Banning AI doesn't work. So we built Airlock: use any AI — and leak nothing." |
| 0:18–0:38 | Workspace: UK HR sample, live emerald underlines as it loads. Caption: **1. Detect — on your device**. | "Here's an HR grievance. Before sending anything, Gemini Nano — running only on this device — plus our rules find every name, ID number, bank detail and health term. Six country packs, one engine." |
| 0:38–0:58 | Click Seal: frost animation, tokens fly into the chamber. Score ring settles ~95. Caption: **2. Seal**. | "One click seals it all. Each value becomes a token — 'Mister Hughes' joins the same token as his full name. The privacy score shows exactly what's left at risk." |
| 0:58–1:20 | Route card: Cloud · sealed + reason. Press Send. "PII sent: 0" visible. Caption: **3. Pass — sealed only**. | "Legal reasoning needs the cloud, so the router sends only the sealed text to Gemini — and tells you why. A leak check guards every payload. If anything leaked, nothing would be sent." |
| 1:20–1:35 | Try to break it: cloud answers "I can't identify…". Caption: **Proof, not promises**. | "Don't trust us — try to break it. We ask the cloud who this person is, from the sealed text. It can't tell." |
| 1:35–1:55 | Answer restores with green shimmer. Open receipt: hash, counts, PII sent 0. Caption: **4. Return + receipt**. | "The answer comes home and real values return — only here. Every send writes a receipt: counts, route, and the exact hash of what left. Anyone can verify it." |
| 1:55–2:20 | chatgpt.com: paste EU memo → toast → seal in-page → reply rehydrates live. Caption: **Works on top of any AI**. | "And it works where you already type. Airlock seals prompts inside ChatGPT, Gemini and Claude, and restores replies as they stream." |
| 2:20–2:40 | Offline toggle → Queued (sealed) chip → back online → answer. Quick: locale packs in Team, Remote Config toast. Caption: **Offline, teams, live config**. | "Offline, sealed requests queue. Teams share policies and receipts live. And every threshold updates in real time." |
| 2:40–2:50 | Landing tagline. Caption: **Use any AI. Leak nothing.** | "Airlock. Any AI, any country — leak nothing. Built with Firebase AI Logic hybrid inference." |

## Recording notes

- Warm up Nano: run each sample once first (first prompt is slower).
- Zoom browser to 110%, hide bookmarks and personal tabs.
- Clear the outbox before the offline shot (DevTools → Application → IndexedDB).
- If a live step fails, cut in the fallback take from `docs/evidence/video-takes/` (same shot, real app).
