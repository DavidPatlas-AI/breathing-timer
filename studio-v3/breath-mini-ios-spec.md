# Breath Mini — iOS integration requirements
2026-12-04. Planned, not implemented.

- App Intents/App Shortcuts: user-initiated Shazam, stop and report actions; explicit microphone permission.
- WidgetKit: lung thumbnail, status, launch link; timeline-driven snapshots, no continuous 3D rendering or microphone in widget.
- ActivityKit: session status/time/stop on lock screen and supported Dynamic Island; show unknown when signal unavailable.
- Full app: RealityKit or suitable 3D engine, shared visual/audio/haptic state, distinguish manual, guided and validated sensor data; never claim acoustic periodicity is breath phase.
- Interim home-screen shortcut to hosted HTML demo; not a native widget. Requires real iPhone tests and native app development.

Apple references: https://developer.apple.com/documentation/widgetkit/adding-interactivity-to-widgets-and-live-activities ; https://developer.apple.com/documentation/widgetkit/animating-data-updates-in-widgets-and-live-activities ; https://developer.apple.com/documentation/activitykit
