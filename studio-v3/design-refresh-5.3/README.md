# BREATH OS — START HERE
Updated: 2026-12-04 | Design handoff for the next development milestone (5.3)

## Read first
- Repository: `DavidPatlas-AI/breathing-timer`, development branch `breath-os-studio`.
- Latest verified functional baseline: `studio-v3/breath-ear-5.2/index.html` (standalone Hebrew RTL app). Do not replace it with a static concept or overwrite the live site. Baseline SHA-256: `4f4c32f9d019ac44398be7395fd1d67fa1b00d8695554d7b02b13c237daf71cc`.
- Source/tests: `studio-v3/breath-ear-5.2/README.md`, `ear.js`, `intelligence.js`, `test_ear.js`, `test_ear.py`, `test_intelligence.js`, `test_lab.py`, `test.py`, `test_connect.py`, `test_unified.py`, seven `*RESULTS.json` files, and `ios/` starter.
- Design references: `desktop-concept.webp`, `mobile-concept.webp` in this folder. These are generated static visual mockups, not running software, actual measured data, or mesh assets. Do not implement the displayed example health metrics as real values.
- Requirements: `../feature-recovery-2026-12-04.md` and `../breath-mini-ios-spec.md`. Keep all earlier versions intact.

## Product architecture and status
| Version | Delivered prototype |
| --- | --- |
| 4.1–4.4 | Living worlds; immersive interface, experimental WebGL/WebXR, stereo audio and simulated haptics |
| 4.5 | Guardian: acoustic change proposals, optional synthetic demo intervention, local reports |
| 4.6 | Shazam One: manual profile, acoustic periodicity estimate, demo and explicit guided transition |
| 4.7 | Personal Intelligence: weekly report, source labels, compact Mini; Swift/Shortcuts/WidgetKit source starter |
| 4.8 | Anatomy studio: illustrative bronchial/vessel/lobe layers, visual X-ray/thermal/wire views, local OBJ |
| 4.9 | Smart Connect: experimental BLE heart-rate service, device lifecycle, HealthKit source starter |
| 5.0 | Unified Studio: navigation, central consent/status/stop, report controls |
| 5.1 | Signal Intelligence: overlapping-window agreement, abstain on unreliable signal, absolute-time guidance |
| 5.2 | Breath Ear: separate synthetic inhale/exhale textures, three presets, explicit audio-route confirmation, mute and stop |
| 5.3 | Next milestone: premium visual redesign + genuine real-time 3D, mobile-ready. Not implemented yet. |

## 5.3 acceptance criteria — implement, do not merely create screenshots
1. Create an isolated feature branch/worktree after `git status` and fetch. Never discard local edits or overwrite main/production. Preserve 5.2, run baseline tests, document existing failures separately. Implement in a new directory with a runnable preview and source, not a static HTML image of the mockup.
2. Desktop: dark deep teal, translucent restrained glass panels, central anatomical lungs, clear Shazam action, compact mode navigation and truthful session details. Mobile: responsive large lung viewer, reachable primary action, accessible RTL Hebrew (English mode optional). Keep existing settings and features accessible. No fake coherence, stress, focus, HRV or oxygen numbers from concept images. Show unavailable state and source labels.
3. Use actual GPU geometry in Three.js (or equivalent) with licensed, anatomically credible GLB/glTF lung mesh; document source, license, attribution and any changes. If no suitable mesh available, use a clearly labeled procedural anatomical prototype, not a fabricated medical scan. Preserve left/right asymmetry, lobes, trachea, primary bronchi; separate vessel and bronchial meshes. PBR lighting, tissue and translucent holographic modes, realistic texture and subtle glow; orbit/zoom, front/side, fit to view, reduced motion. X-ray/thermal modes are illustrative only. Import local models without uploading them. Add local asset fallback; avoid dependence on an unpinned CDN. Test GPU rendering and frame rate on real devices, distinguish Canvas fallback from true WebGL. Never describe a still image as interactive 3D.
4. Connect morph targets or deformation to the shared absolute-time phase (reference `phase51`, `guideCycles51`, `shazamGuide`, `frame`). Start from natural listening; manual phase markers and demo are allowed, live acoustic periodicity is not validated physiological phase. No invented real-time phase, automatic acceleration/slowdown, or automatic live audio intervention. Reuse Ear phase for audiovisual coordination; keep volume consent and stop.
5. Preserve Guardian's daily/weekly reports, source segregation, user feedback, consent/opt-out/export/delete; no silent recording or uploading personal health data. Unknown/invalid signals must abstain. Ensure stopAll cancels pending microphone/BLE/audio operations and stale signals. Maintain existing focus/Mini, haptics and VR fallback.
6. Native mobile: extend existing `ios/` starters, App Intents/Shortcuts launch and WidgetKit snapshots; continuous 3D belongs in the foreground app, not a widget. Test Xcode build and real device before claiming installation. Android is planned, not delivered. Headset routing, real sensors, always-on monitoring and clinical validation remain research/engineering work.
7. Run all previous automated checks and new desktop/mobile/WebGL tests; verify phase continuity, reduced motion, navigation, consent, cleanup, mobile layout, offline asset path and failure fallback. Record exact results, failures, environment, screenshots and commit. Do not count unrun tests. No public deployment without user approval.

## Test commands and known limits
From `studio-v3/breath-ear-5.2/`: `node test_ear.js`; `node test_intelligence.js`; `python test_ear.py`; `python test_lab.py`; `python test.py`; `python test_connect.py`; `python test_unified.py` (Python Playwright, Chromium, currently hardcoded `/usr/bin/chromium`; adapt runner path on Windows/macOS).
Recorded baseline: 130 checks passed across seven result files (32 anatomy/mini/insights, 20 connect, 21 unified, 23 intelligence, 12 lab, 8 Ear unit, 14 Ear browser). This is historical software evidence, not a new run in this handoff or medical accuracy. Storage and BLE were mocked; Web Audio digital output tested, no physical headphone sound-quality/safety, mic/physiological validation, real iPhone/watch/VR. Native code syntax only. Existing Canvas and experimental WebGL paths are not professional anatomical assets. No real-world clinical efficacy claims.

## Delivery
Keep this handoff and reference images alongside new implementation. Update the development branch, save release ZIP/readme/source/tests/screenshots separately in the private Drive archive; report exact commit, verification, remaining blockers, and dates. Do not publish production or make private data public.
