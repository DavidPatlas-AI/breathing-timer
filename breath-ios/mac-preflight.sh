#!/bin/bash
# Read-only checks; no installation, signing, upload or account changes.
set -u
cd "$(dirname "$0")" || exit 1
fail=0
check() { if "$@"; then printf 'OK: %s\n' "$*"; else printf 'MISSING: %s\n' "$*"; fail=1; fi; }
check test "$(uname -s)" = Darwin
check node -e 'if(Number(process.versions.node.split(".")[0])<24)process.exit(1)'
check npm --version
check xcode-select -p
check xcrun --find xcodebuild
check xcodebuild -version
check node -e 'const cp=require("node:child_process");const v=cp.execFileSync("xcodebuild",["-version"],{encoding:"utf8"}).match(/Xcode (\d+)/);if(!v||Number(v[1])<27)process.exit(1)'
check xcrun --sdk iphonesimulator --show-sdk-path
check test -f ios/App/App.xcodeproj/project.pbxproj
check test -f package-lock.json
check test -f www/index.html
printf '\nNext: npm ci && npm test && npx cap sync ios && npx cap open ios\n'
printf 'In Xcode: select your Team, confirm Bundle ID, then build on an iPhone.\n'
exit "$fail"
