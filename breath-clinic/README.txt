BREATH OS — Unified therapist workspace

Open index.html or the Netlify preview. No build is required.

Integrated flows
- Guided practice: configurable inhale/exhale, duration, opt-in local summary,
  self-report, export/delete, reduced motion, optional sound and vibration.
- The existing 5.3 Three.js lungs and Breath Ear sound engines run directly in
  guided practice from one phase clock. 3D is loaded only when selected.
- Shazam, personal sync, sound and anatomy share one live 5.3 engine while
  switching among those tools, so a learned profile remains available.
- Learned profiles can be transferred explicitly to guided practice. Manual,
  demo and acoustic sources retain labels in the setup, practice and reports.
  Acoustic estimates supply rate only; a 50/50 guidance split is chosen and
  labelled, never presented as detected inhale/exhale phases.
- Guardian, its reports, privacy and the full legacy studio are embedded tools
  with the workspace navigation. They retain separate opt-in storage controls.
- Native ConnectHR panel reuses the 5.3 BLE implementation (15-second freshness).
- Central stop and navigation tear down embedded tools, disconnect sensors and
  stop sound/vibration. Guided practice must be ended before changing tools;
  clicking another tool pauses it. Hiding the app pauses native practice and
  unloads embedded tools. Resume/reload requires user action.

Storage and scope
No patient identities or raw audio are collected by the new workspace. Native
summaries and legacy reports remain separate datasets, accessible from one
reports/privacy area. No cloud account, patient management or cross-device sync.
Local records belong to the current browser origin; old deployment links do not
share their localStorage with the new preview hostname.

Verification
Node checks cover timing, pause/stop, consent, persistence/deletion, imported
profiles and provenance, cross-origin rejection and resource references.
Browser verification covered demo profile learning, profile preservation across
sync, transfer to setup, rendered 3D guided practice and embedded Guardian.
Real microphone accuracy, audio output, vibration, BLE hardware, clinical use
and physical mobile devices have not been validated.

The original desktop project and production deployment were not changed.
This is a testable research prototype, not a production/medical release.
