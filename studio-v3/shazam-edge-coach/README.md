# BREATH OS — Shazam Edge Coach
2026-12-04. Standalone module that completes **Shazam One (4.6)**. Built with Claude Code alongside the ChatGPT 4.6→5.2 line, and kept in its own folder so it does not collide with numbered versions.

## What it adds
4.6 offers a fixed ±10% ramp over 45 s. Edge Coach instead **finds the user's edge**. This follows the founder's request: "it detects the edge of their breathing and guides them how to go up or down."

1. **Listen.** SHAZAM learns the personal pattern from 3 consistent cycles: rate, inhale and exhale seconds, ratio and stability. It abstains on erratic input.
2. **Goal.** Stay, slower or faster, plus practice profiles (evening calm 6, focus 8, swimmer 7, wind player 5, morning 14). The change is capped at 40% per session, the rate is limited to 4–20, and a session lasts at most 10 min.
3. **Adaptive steps.** The guide moves 0.5/min only after the user follows it for 3 cycles (within ±12% of the guide period).
4. **Edge.** If the user falls behind for 2 cycles, or presses "קשה לי" (it's hard), the coach records the edge, steps back one step and holds there. "לנסות שוב מעבר לקצה" (try again past the edge) releases the hold.
5. **Summary.** Start → end rate, the edge, a guide-vs-user chart and a self-reported feeling. The summary is saved locally only after opt-in consent, and can be exported as JSON or deleted.

Sources:
- **Demo:** a simulated person with a comfort edge at about 72% of their natural rate.
- **Manual:** hold the button or Space while inhaling.
- **Microphone (experimental):** the `estimateEnvelope` estimator from 3.8. It gives rate only, never phase, and assumes the ratio.

Synthesized breath sound (filtered noise, not recordings) and optional vibration (1 pulse on inhale, 2 on exhale) follow the guide phase.

## Files
- `shazam-core.js`: pure logic (`createRhythmLearner`, `planTarget`, `createCoach`, `createDemoBreather`, `makeRecord`). It is UMD, so it works as a `<script>` (`window.ShazamCore`) and in Node. **This is the part to merge into the 5.x Shazam panel.**
- `index.html`: the standalone UI. It works from `file://` (classic script, no modules).
- `shazam-core.test.cjs`: `node shazam-core.test.cjs` runs 28 logic checks, including an end-to-end demo that finds the edge.
- `test.py`: `python test.py` runs 23 Playwright checks (installed Chrome channel, page time accelerated 8×). It writes `TEST-RESULTS.json` and `shots/`.

## Limits
Research prototype, not a medical device. No real microphone, headphone, vibration-hardware or clinical validation. Rate changes are practice parameters, not recommendations. Do not use while driving.
