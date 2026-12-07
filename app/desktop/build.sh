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
V="$(node -p "require('$HERE/package.json').version.replace(/\\.0$/, '')")"   # 2.5.0 -> 2.5 (release asset naming)
OUT="${OUT:-$PROJ/desktop_builds_v${V//./}}"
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
      cp dist/UpoharKhata-$V-Linux-arm64.AppImage "$OUT"/
      cp dist/UpoharKhata-$V-Linux-x86_64.AppImage "$OUT"/UpoharKhata-$V-Linux-x64.AppImage
      cp dist/UpoharKhata-$V-Linux-arm64.deb "$OUT"/
      cp dist/UpoharKhata-$V-Linux-amd64.deb "$OUT"/UpoharKhata-$V-Linux-x64.deb ;;
    win)
      npx electron-builder --win            # portable .exe + .zip (NSIS installer needs wine on Linux)
      cp dist/UpoharKhata-$V-Windows-x64.exe dist/UpoharKhata-$V-Windows-x64.zip "$OUT"/ ;;
    mac)
      npx electron-builder --mac            # unsigned .app → zip (dmg needs macOS)
      for a in arm64:mac-arm64 x64:mac; do
        arch=${a%%:*}; dir=dist/${a##*:}
        if [ -n "$RCODESIGN" ]; then "$RCODESIGN" sign "$dir/UpoharKhata.app" >/dev/null; fi
        rm -f "dist/UpoharKhata-$V-macOS-$arch.zip"; (cd "$dir" && zip -qry "../UpoharKhata-$V-macOS-$arch.zip" UpoharKhata.app)
        cp "dist/UpoharKhata-$V-macOS-$arch.zip" "$OUT"/
      done ;;
  esac
done
(cd "$OUT" && sha256sum UpoharKhata-$V-* > SHA256SUMS.txt)
ls -la "$OUT"
