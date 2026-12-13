#!/bin/bash
# Stops at the first failure. Does not sign, archive or upload.
set -euo pipefail
cd "$(dirname "$0")"
bash mac-preflight.sh
if [[ "${1:-}" != "--resume" ]]; then node release-integrity.cjs; fi
npm ci
npm test
node check-release.cjs
npx cap sync ios
node check-ios-sync.cjs
npx cap open ios
