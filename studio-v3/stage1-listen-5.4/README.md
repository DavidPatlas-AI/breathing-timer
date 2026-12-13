# BREATH OS 5.4: Stage 1 — listen, then ease down

Branch `breath-os-studio` only. Not merged to `main`, no TestFlight, no production deploy. Research prototype, not a medical device. Historical folders, including `realistic-3d-5.3/` and `shazam-edge-coach/`, are unchanged.

## What a new person should understand in a few seconds

Open `index.html`. The living lungs are already on screen, with one sentence:

**קודם להקשיב, אחר כך להתכוונן**

The lungs move gently and are labelled as a preview, not the person's breath. One tap starts the microphone. Another choice is marking each inhale with a finger. Stop is always on screen. Nothing is stored, nothing is sent, and the copy does not claim a diagnosis.

After the microphone locks onto a real cadence, the lungs move with that cadence. The Edge Coach then eases the guide toward a slower pace (or holds the heard pace, if that was chosen) and steps back when the person presses "קשה לי".

## Why background noise was opening the lungs

Two separate things were going wrong.

1. **The picture followed raw loudness.** In `shazam-edge-coach/index.html` the latest broadband RMS sample is drawn directly: expansion = min(1, rms × 25). A clap, a syllable or a dish is one loud sample, so the lungs open and close with the room.
2. **The rate estimator treated any periodic loudness as breath.** `signalWindow51` (5.1 / 5.3) and `estimateEnvelope` (3.8 / Edge Coach) correlate the broadband RMS. They abstain when the signal is weak or irregular, and they never invent inhale versus exhale. They do not remove clicks first, and they do not separate breath-band sound from speech or rumble. A click every 5 seconds is periodic, so `signalWindow51` reports 12 per minute. In 5.3 the lungs do not follow that RMS live (they idle during mic listening), but the rate can still be wrong, and the Edge Coach screen does follow the RMS.

`breath-listen.js` replaces that path for this version. It stays in the browser and keeps no audio:

- FFT bins, not broadband RMS: breath turbulence 120–900 Hz, speech/hiss/clicks 1600–4500 Hz, rumble under 80 Hz left out.
- A ~0.45 s median filter drops impulses shorter than a breath hump.
- The window is scaled by its own noise floor (20th percentile) and peak (90th), so phone gain does not matter.
- A breath is counted only when autocorrelation and the gaps between humps agree on one period between 4 and 20 per minute. Two humps in one breath (inhale and exhale both audible) fold into one cycle.
- Until that agreement exists, lung expansion stays at rest. It does not track the spike.
- If the high band dominates, or no cadence appears, the result is `fallback` and the screen offers finger taps.
- The microphone still does not know inhale from exhale. While following, the lungs move with the locked cycle and the screen says so. Inhale/exhale words during guidance are the coach's cue, not a measurement.
- A breath report keeps going after the gap list is trimmed. Two humps are folded into one breath only when the short gap is under 3 seconds, too brief to be a breath by itself. When both gaps are long enough to be breaths, no rate is chosen. A half-gap is forgotten if the cadence lock drops, so it is not glued to the next one.
- At 10 minutes the page stops the microphone tracks with the session. A denied permission is not asked a second time. The optional tone stays silent while the microphone is the input, so the speakers are not heard as a breath. A heard pace already at the 6/min floor is held; the screen says so, and it is not guided faster. Finger marks work from the keyboard as well as from a tap.

## Run

Open `index.html` directly on desktop Chrome (`file://` is fine there). The microphone needs a user gesture.

On an iPhone, Safari allows the microphone only on `https` or on `localhost` on that same phone. An address like `http://192.168.x.x` will load the page and the finger-tap path, and the microphone will be refused. Serve the folder over HTTPS (or use the tap path) and allow the mic when asked. Start from the on-screen button so iOS will resume audio. Stop stays available. Hiding the page stops the session.

```bash
cd studio-v3/stage1-listen-5.4
python3 -m http.server 8080
```

Then on the computer: `http://localhost:8080`. Desktop Chrome will offer the microphone. iPhone on the same Wi-Fi via the LAN address will not, unless the connection is HTTPS.

## Tests

| Command | What it checks |
|---|---|
| `node breath-listen.test.cjs` | Clicks and noise spikes do not become breaths or move the lungs; a periodic breath (also with spikes, and at a tiny gain) is detected; bands sit in the right ranges; the session hands a real cadence to the Edge Coach and does not hand it spikes. Writes `TEST-RESULTS.json`. |
| `node shazam-core.test.cjs` | The unchanged Edge Coach core, 28 checks, copied here so this folder stands alone. |
| `python3 test_stage1.py` | The Hebrew screen: headline, stop, privacy, no clinic/admin controls, spike feed versus breath feed, tap, stop, and that the first screen fits a 390×844 and a 375×667 phone (lungs, headline and privacy all in view). Writes `STAGE1-TEST-RESULTS.json`. |

From the original folders (not modified by this version): `node studio-v3/shazam-edge-coach/shazam-core.test.cjs`, `node studio-v3/realistic-3d-5.3/connect-hr.test.cjs`, `node studio-v3/breath-ear-5.2/test_ear.js`, `node studio-v3/breath-ear-5.2/test_intelligence.js`.

## Not validated

A real room, a real microphone, headphones, haptics, an iPhone in the hand, clinical use, or that the acoustic cadence matches a chest-band measurement. The 3D anatomy is the 5.3 procedural illustration (Three.js r147, vendored, MIT), not a scan. Guidance pace is a practice parameter inside 4–20 breaths per minute, at most 10 minutes, not a prescription. Do not use while driving.
