# Breath Mini iOS source starter
Not a compiled or installable application. These Swift files are an unverified source scaffold, separate from the tested HTML.
- In Xcode on macOS create iOS app (SwiftUI, target iOS 18+), add BreathMiniApp.swift and BreathShortcuts.swift to app target (replace default @main). Create Widget Extension, add BreathMiniWidget.swift to extension only (replace its default @main). Register `breathmini` URL scheme in app target. Test launch from Shortcuts and widget on a real device.
- App has manual expansion/contraction of two stylized 3D meshes. Widget is static, not a live 3D surface. No background audio, microphone, live activity, shared app group or clinical measurements. ActivityKit status and a validated sensing bridge remain future work. No entitlements or signing configured.
- Never present a predicted phase as measured breathing. No automatic action on uncertain signals. Need Xcode build, accessibility, permissions, performance, and physical device tests before release.

## 4.9 HealthKit starter
BreathHealthReader.swift belongs in the iOS app target, not widget. Add HealthKit capability and NSHealthShareUsageDescription. Invoke requestReadAccess() explicitly from a user action, then recent(.heartRate) or recent(.respiratoryRate). Display sample time and distinguish historical data from live signals. Empty results may mean no data or permission denial. No background delivery or watchOS app implemented. Swift syntax parsed only, not compiled against Apple SDK. Do not use for automatic guidance.
