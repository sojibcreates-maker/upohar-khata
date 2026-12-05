#!/usr/bin/env bash
# Build the desktop app: bash build.sh [linux] [win] [mac]   (default: all three)
# Stages into $STAGE (default /tmp/ukdesk; keeps node_modules there), copies ../web, runs electron-builder,
# renames artifacts to the x64/arm64 naming and copies them to <project>/desktop_builds/ (+ SHA256SUMS.txt).
# macOS: the .app bundles are ad-hoc signed with rcodesign (if $RCODESIGN points to it) and re-zipped, because
# Apple Silicon refuses to run arm64 code with a broken signature. See ../README.md for the arm64-sandbox tool tricks.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJ="$(cd "$HERE/../.." && pwd)"
STAGE="${STAGE:-/tmp/ukdesk}"
OUT="${OUT:-$PROJ/desktop_builds_v24}"
mkdir -p "$STAGE" "$OUT"
cp "$HERE"/{main.js,preload.js,updater.js,icon.png,package.json} "$STAGE"/
rm -rf "$STAGE/build" "$STAGE/web"; cp -r "$HERE/build" "$STAGE/build"; cp -r "$HERE/../web" "$STAGE/web"
cd "$STAGE"
[ -d node_modules/electron-builder ] || npm install
for p in ${@:-linux win mac}; do
  rm -rf dist
  case $p in
    linux)
      npx electron-builder --linux
      cp dist/UpoharKhata-2.4-Linux-arm64.AppImage "$OUT"/
      cp dist/UpoharKhata-2.4-Linux-x86_64.AppImage "$OUT"/UpoharKhata-2.4-Linux-x64.AppImage
      cp dist/UpoharKhata-2.4-Linux-arm64.deb "$OUT"/
      cp dist/UpoharKhata-2.4-Linux-amd64.deb "$OUT"/UpoharKhata-2.4-Linux-x64.deb ;;
    win)
      npx electron-builder --win            # portable .exe + .zip (NSIS installer needs wine on Linux)
      cp dist/UpoharKhata-2.4-Windows-x64.exe dist/UpoharKhata-2.4-Windows-x64.zip "$OUT"/ ;;
    mac)
      npx electron-builder --mac            # unsigned .app → zip (dmg needs macOS)
      for a in arm64:mac-arm64 x64:mac; do
        arch=${a%%:*}; dir=dist/${a##*:}
        if [ -n "$RCODESIGN" ]; then "$RCODESIGN" sign "$dir/UpoharKhata.app" >/dev/null; fi
        rm -f "dist/UpoharKhata-2.4-macOS-$arch.zip"; (cd "$dir" && zip -qry "../UpoharKhata-2.4-macOS-$arch.zip" UpoharKhata.app)
        cp "dist/UpoharKhata-2.4-macOS-$arch.zip" "$OUT"/
      done ;;
  esac
done
(cd "$OUT" && sha256sum UpoharKhata-* > SHA256SUMS.txt)
ls -la "$OUT"
