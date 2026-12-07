# BREATH OS 5.3: Realistic 3D (living lungs)
Branch `breath-os-studio` only. Not merged to `main`, no TestFlight, no production deploy. Research prototype, not a medical device.

## What it is
A unified shell over the 5.2 engines with real GPU 3D lungs (Three.js r147, vendored locally under `vendor/three/`, MIT license in `vendor/three/LICENSE`).
- **Lungs (`lungs3d.js`)**: a procedural anatomical prototype, not a scan. It has asymmetric lungs (right 3 lobes, left 2 with a cardiac notch), a trachea with cartilage rings, lobar bronchi, separate arterial and venous meshes, and a capillary network. All branching grows inside a lung-shaped volume measured from the mesh itself, slice by slice. Modes: hologram, tissue, X-ray and thermal (the last two are visual effects only). There are also orbit, zoom and views, reduced motion, local GLB/glTF import (never uploaded) and a labelled 2D fallback when WebGL is missing.
- **One phase driver**: the lungs, the Ear sound, haptics and the bottom bar all read one expansion value.
- **Listen → Sync**: manual marks (the only source of phase), a labelled demo breather, or the microphone, which is **experimental** and gives rate only (5.1 `signalWindow51`) and abstains when unreliable. Sync uses the 5.2 goals (same / -10% / +10%) plus **edge finding** with the Edge Coach (`shazam-core.js`).
- **Heart rate (`connect-hr.js`)**, ported from 5.2 Connect. It uses only the standard BLE Heart Rate service (0x180D/0x2A37), with the same parser as 5.2 (uint8/uint16, 1–300). A value is shown only while fresh (15 s) and always with its source: "חיישן BLE מחובר" (connected BLE sensor) or "סימולציה בלבד" (simulation only) for the demo. **HRV is not computed and shows "לא נמדד" (not measured)**, and coherence also shows "לא נמדד".
- **Guardian, consent and the full 5.2** open in a drawer (`classic-5.2.html`). Opening it first stops everything in the shell (guide, audio, mic, BLE) so two engines never run at once. Closing it unloads 5.2. The shell itself writes nothing to `localStorage`. Saving exists only inside the 5.2 Guardian/Insights, and only with the opt-in checkboxes, which are off by default.
- **Stop all** (and a hidden page) halts the guide, listening, mic, Ear audio, BLE (closes GATT and removes listeners), vibration and the render loop.

## Run
Open `index.html` directly (`file://` works and Chrome treats it as a secure context). Web Bluetooth needs Chrome/Edge (desktop or Android). iOS Safari has no Web Bluetooth.

## Tests (Windows, Python Playwright + installed Chrome, `PYTHONUTF8=1`)
| Suite | What it checks | Result (2026-12-07) |
|---|---|---|
| `node connect-hr.test.cjs` | HR parser, freshness, source labels, disconnect/race/cancel, no HRV (fake GATT) | 22/22 |
| `python test_shell_53.py` | HR in the shell (demo/sensor/stale), stopAll, hidden page, drawer stops the shell, Guardian present, consent off, no storage without consent | 30/30 |
| `python test_53.py` | WebGL geometry/anatomy, modes/layers/views, GLB import, manual/demo/edge flows, Ear route gating, mobile, reduced motion, 2D fallback | 33/33 at `9df5a0d` (ChatGPT run). **Not re-confirmed here**: on this machine today SwiftShader frames took 20–30 s of page time under heavy CPU load, so `manual_profile` times out. The same failure reproduces on the committed `9df5a0d` page, so it comes from the environment and not from this change |

Page time runs 8× in the browser suites (patched `performance.now`). WebGL runs on SwiftShader (a software renderer), so FPS numbers say nothing about real devices.

## Not validated
Real BLE chest strap or watch, real microphone breathing, headphones, haptics hardware, iPhone, real GPU performance, clinical use. The anatomy is a rule-based prototype, not a validated mesh.
