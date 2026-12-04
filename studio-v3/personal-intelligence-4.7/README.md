# BREATH OS 4.7 — Personal Intelligence + Breath Mini
2026-12-04 | Separate test prototype; derived from exact local 4.6 HTML. All existing Shazam, Guardian, worlds, haptics and experimental XR code retained; no change to live site.
## New
- Compact browser view using existing live rendered scene, manual marks and stop, return to full view. `?mini=1` opens compact view (route itself not browser-tested). No native floating overlay/widget.
- Seven-day event report filters acoustic, Guardian manual, Shazam manual and demo; source separation, local dates, hourly peaks with ties, self-report, context, export summary. Counts are recorded events not continuous respiratory measurements or stress. Shazam summaries memory-only by default, opt-in persistence and deletion. Guardian has its own existing storage controls. Reports do not upload health data.
- Guardian direction gate fix: alternating rises/falls no longer qualify as one sustained directional change.
- iOS Swift source scaffold: manual SceneKit illustrative 3D, app shortcut, static WidgetKit launcher. Requires Xcode project, configuration/signing and testing on physical iPhone; not built or installed. No live activity yet.
## Verification
20/20 Chromium checks passed using set_content and mocked localStorage; screenshots and test.py included. Direct file and test-origin navigation blocked by the test runner, so persistence across actual reloads and deep link not tested. No real microphone, physiological validation, headset, iPhone, or Apple widget tested. No claim of clinical efficacy. No new actual auto rate guidance. Production untouched.
