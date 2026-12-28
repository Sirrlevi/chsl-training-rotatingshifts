#!/usr/bin/env bash
# Builds ShiftLife.apk. Used by GitHub Actions (.github/workflows/build-apk.yml).
set -euo pipefail

# Binary assets are kept as base64 text in the repo (so the whole project can
# live in git without a zip); decode them back before building.
decode_b64() { [ -f "$1" ] || base64 -d "$2" > "$1"; }
decode_b64 ci/debug.keystore ci/debug.keystore.b64
decode_b64 public/icon-512.png ci/icon-512.png.b64
decode_b64 public/icon-192.png ci/icon-192.png.b64

npm install --no-audit --no-fund       # install dependencies
# Bake the build number into the web bundle too (updater fallback version).
export VITE_APP_VERSION_CODE="${GITHUB_RUN_NUMBER:-1}"
export VITE_APP_VERSION_NAME="1.0.${GITHUB_RUN_NUMBER:-1}"
npm run build:mobile                   # static web build -> dist-mobile/
npx cap add android                    # generate the Android project
node scripts/patch-android.mjs         # permissions, icons, version, status bar
npx cap sync android                   # copy web build into the Android project

# Fixed signing key => each new APK installs over the old one and keeps your data.
mkdir -p ~/.android
cp ci/debug.keystore ~/.android/debug.keystore

(cd android && chmod +x gradlew && ./gradlew assembleDebug --no-daemon)
cp android/app/build/outputs/apk/debug/app-debug.apk ShiftLife.apk
echo "Built ShiftLife.apk"
