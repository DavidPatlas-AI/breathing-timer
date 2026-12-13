# Breath Clinic — import note

This folder is Codex’s 13 December 2026, 10:47 snapshot of the Stage 2 therapist workspace, the preview published at `clinic-unified--breath-os-53.netlify.app`.

It was copied from the verified archive `breath-clinic-2026-12-13.zip` (`BREATH-OS-Complete-2026-12-13/outputs/breath-clinic/`) onto a new branch from `breath-os-studio`. No existing `main` or `breath-os-studio` file was modified, renamed, or deleted.

The matching iOS starter (`breath-os-ios` 0.1.0, build 1) is the sibling folder `../breath-ios/`. The redundant nested package `BREATH-OS-iOS-starter.zip` was left out of git. Capacitor’s own `ios/.gitignore` hides the copied web bundle under `ios/App/App/public` and a few generated config files; those snapshot files are still committed, because the starter’s checks compare them with `www/`. `node_modules`, Pods, and build output are not included.

Open `index.html` directly. There is no build step. This is a research prototype, not a medical device. Real microphone accuracy, audio output, vibration, BLE hardware, clinical use, and a physical iPhone were not validated by this import.

After the import, the local GLB/glTF picker refuses any resource that is not embedded in the chosen file. A model that points at an external address is not loaded.
