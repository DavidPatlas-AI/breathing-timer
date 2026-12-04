# BREATH OS 4.9 — Smart Connect
2026-12-04. Standalone staging prototype based on 4.8. Existing public deployment unchanged.

## New
- Explicit Web Bluetooth request for compatible Heart Rate Service devices; reads 8/16-bit Heart Rate Measurement packets. Invalid values rejected, last reading hidden after 15 seconds. Stops on disconnect, page hide or user cancellation. No continuous background monitoring, no logging of sensor data, no automatic intervention based on heart rate. Demo is separate and explicitly labelled.
- Manual confirmation of audio destination, not automatic headphone detection; devicechange revokes confirmation and attempts to stop playback/sessions. Browser does not guarantee notification of physical audio route changes. Confirmation is informational, not a global audio playback gate.
- iOS/BreathHealthReader.swift is a read-only starter for user-requested recent heart rate and respiratory rate HealthKit samples. Requires Xcode project, HealthKit entitlement, permission purpose string, integration and real device testing. Successful permission request does not prove read access. Historical rate samples do not provide inhale/exhale phase.
- Existing Shazam, Guardian, Insights, Mini, Anatomy Studio and prior Swift starter sources retained. No change to production, no actual hardware access or clinical validation.

## Tests
32 regression checks (test.py) and 20 connect checks (test_connect.py) passed. Both Chromium set_content, simulated mobile viewport, storage mocked; new Bluetooth and secure-context tests mocked. Localhost navigation blocked by test environment. No physical sensor/headset or audible output testing. Swift parser only: swiftc -frontend -parse ios/*.swift. No iOS SDK typechecking/build/signing/install.

## References
https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice
https://developer.apple.com/documentation/avfaudio/responding-to-audio-route-changes
https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/respiratoryrate
https://developer.apple.com/documentation/healthkit/reading-data-from-healthkit

Next: integrate and harden a single staging application. Test hardware and permissions, native audio routing, validated sensor timing and clinical feasibility before claims. No claim of automated physiological synchronization.
