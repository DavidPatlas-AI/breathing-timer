# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is
"שזם נשימות" / BREATH OS: a Hebrew (RTL) research prototype of a "Shazam for breathing". It listens to the user's breathing, learns the personal pattern and guides the pace gradually up or down. Remote: `DavidPatlas-AI/breathing-timer`. Not a medical device, and the UI copy has to stay honest about that (see "Conventions").

## Branches and layout. Read this first
- `main` holds the 2025 legacy prototypes in the repo root (`advanced_breathing_shazam*.html`, `next_gen_biometric_system*.html`, `breathing_shazam_project/` …). Several of their "metrics" are `Math.random()` demo values. Mine them for feature ideas only (see `studio-v3/feature-recovery-2026-12-04.md`, F01–F60). Do not present those numbers as measurements.
- **`breath-os-studio` is the active branch.** Every new version lives in `studio-v3/<name>-<version>/` as a **self-contained folder**: `index.html` + `README.md` + tests + `TEST-RESULTS*.json`. Versions are never edited in place. A new version copies its predecessor into a new folder, and older folders stay untouched as an archive.
- Version line (2026-12-04): 3.7 phase-lab → 3.8 intelligence → 3.9 clinic → 4.1–4.4 worlds/universe/touch → 4.5 guardian → **4.6 shazam-one** → 4.7 personal-intelligence → 4.8 living-lungs → 4.9 smart-connect → 5.0 unified-studio → 5.1 signal-intelligence → 5.2 breath-ear → **5.3 realistic-3d** (current; `design-refresh-5.3/README.md` is its spec/acceptance list). From 4.9 on, each folder carries all earlier test suites (`test_connect.py`, `test_unified.py`, …) as regressions, plus an `ios/` Swift starter (planned, not built).
- `studio-v3/shazam-edge-coach/` is a module outside the numbered line: the adaptive edge-finding coach (`shazam-core.js`). It is meant to be merged into the 5.x Shazam panel, which still uses a fixed ±10% ramp.
- **5.3 is a shell, not a copy of 5.2.** `realistic-3d-5.3/index.html` loads the 5.2 engines unchanged (`ear.js`, `intelligence.js`), the Edge Coach (`shazam-core.js`), `connect-hr.js` (BLE heart rate, ported from the 5.2 Connect block) and `lungs3d.js` (Three.js r147 vendored in `vendor/three/`, classic scripts, so no CDN and no modules). The full 5.2 (Guardian, consent, reports) is `classic-5.2.html`, opened in a drawer iframe. Opening the drawer calls the shell's `stopAll("drawer")` first, and closing it sets the iframe to `about:blank`. Debug hook: `window.__bos53 = { S, lungs, hr, stopAll, resumeAll, … }`. `lungs.stats()` returns renderer/anatomy/camera data that the tests assert on.
- `lungs3d.js` builds the anatomy procedurally. Each lung mesh exports a slice-measured `vol` (`geo.userData.vol.inside(p,k)`), and the airway, vessel and capillary growth must stay inside it. Visual changes need a look: `python tools/peek.py [tissue xray thermal]` writes `shots/peek-*.png`.
- `studio-v3/components`, `pages`, `helpers`, `base.css` (3.x) are a Floot React snapshot, not standalone. They need a seeded Floot project to run.

## Two parallel authors
ChatGPT (Codex, chat "המשך רעיון שזם נשימות") commits to `breath-os-studio` too, often one file per commit (`BREATH OS x.y — file (date)`), and it may be mid-version. **Always `git fetch` and fast-forward before working**, pick folder names that will not collide with its next number, and do not rewrite its folders.

## Running and testing
- Open any version's `index.html` directly. Standalone files embed their JS inline or use classic `<script src>`, so `file://` works. The microphone needs a secure context (localhost) and permission.
- Node unit tests: `node test_ear.js`, `node test_intelligence.js`, `node sync-controller.test.mjs`, `node shazam-core.test.cjs` (run inside the version folder).
- Browser tests are Playwright Python scripts per folder (`python test.py`, `test_connect.py`, `test_unified.py` …). Each writes its `*RESULTS.json`. **The ChatGPT-authored ones hard-code `executable_path='/usr/bin/chromium'`, which is its Linux sandbox. On this Windows machine use `p.chromium.launch(channel="chrome")` instead** (Python Playwright is installed, Chrome is installed). Some of them use `page.set_content()` with an injected `localStorage` mock.
- 5.3: `node connect-hr.test.cjs`, `python test_shell_53.py` (HR, stopAll, drawer and Guardian consent, with a fake `navigator.bluetooth`), `python test_53.py` (3D and flows). WebGL tests launch Chrome with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. On a loaded machine, SwiftShader frames can take seconds, so page loads need `wait_until="domcontentloaded"` with long timeouts, and the timing-sensitive manual-marking check (`manual_profile`) can fail for environmental reasons. Reproduce it on the committed page before you blame a change.
- `tools/run_pw.py <test.py>` runs a ChatGPT-authored suite unchanged on Windows by swapping `/usr/bin/chromium` for the Chrome channel.
- `shazam-edge-coach/test.py` accelerates page time 8× via an init script that patches `performance.now`, so full sessions finish in seconds. Reuse that trick for timing-heavy flows.

## Architecture patterns that span versions
- **Signal honesty pipeline.** Manual marks (hold or tap on inhale, release on exhale) are the only source of inhale/exhale *phase*. `estimateEnvelope()` (born in `intelligence-3.8/sync-controller.mjs`, copied forward) turns microphone RMS into a *rate only*, with a 16–45 s window, and returns `weak`/`irregular` instead of guessing. `reconcilePhase()` never lets audio establish phase. Demo/synthetic data is always labelled. Heart rate is shown only from a connected standard BLE Heart Rate sensor, only while fresh (15 s) and with its source label. HRV and coherence are never computed, so they show "לא נמדד" (not measured). Keep these distinctions in any new feature.
- **One phase driver.** Lungs animation, synthesized breath sound (filtered noise via Web Audio, not recordings) and vibration (`navigator.vibrate`: 1 pulse on inhale, 2 on exhale, from 4.4 "Breath Touch") all read the same phase/expansion value.
- **Privacy defaults.** Nothing is persisted without an explicit opt-in checkbox. Data stays in `localStorage` only, with JSON export and delete. No raw audio is stored. Sessions stop on `visibilitychange` (hidden).
- **Safety bounds** recur in every version: rate 4–20/min, capped session length, an always-visible stop, no breath-hold competitions, a "not while driving" note.

## Conventions
- All UI copy is Hebrew, RTL. Numbers and Latin labels need `direction:ltr` (and `ctx.direction="ltr"` when drawing on canvas, otherwise RTL clips the labels).
- Each version README states what was **not** validated (real mic, headphones, hardware, clinical). Keep doing that. Never claim stress or calm detection from rate alone.
- Deployment: there is no Netlify site for this repo, and "Floot/main/Netlify not modified" is the standing rule in the version READMEs. Published copies go to the owner's Google Drive (BREATH OS folder per version) and to GitHub. Commits and pushes need the owner's explicit approval each time. No `main`, TestFlight or production work unless asked.
