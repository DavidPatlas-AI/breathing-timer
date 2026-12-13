#!/bin/bash
# Unsigned simulator build only. No signing, archive, upload or device install.
set -euo pipefail
cd "$(dirname "$0")"
bash mac-preflight.sh
node check-ios-sync.cjs
node check-release.cjs
mkdir -p build-check
plutil -lint ios/App/App/Info.plist ios/App/App/PrivacyInfo.xcprivacy
xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build-check/DerivedData \
  CODE_SIGNING_ALLOWED=NO build 2>&1 | tee build-check/simulator-build.log
printf '\nSimulator compilation passed. Test the app on a physical iPhone before Archive.\n'
