#!/usr/bin/env bash
# Publish উপহার খাতা to GitHub: repo + main + gh-pages (web app) + Pages + topics + release with all assets.
# Uses only api.github.com / uploads.github.com (REST), so it works where `git push` is not authenticated.
#   GH_TOKEN=ghp_xxx bash scripts/publish.sh <assets-dir> <webapp-build-dir> [--dry-run]
# GH_TOKEN may also be left unset/sentinel when the environment injects the Authorization header itself.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ASSETS="${1:?usage: publish.sh <assets-dir> <webapp-build-dir> [--dry-run]}"
PAGES="${2:?usage: publish.sh <assets-dir> <webapp-build-dir> [--dry-run]}"
shift 2
command -v git >/dev/null && command -v curl >/dev/null && command -v python3 >/dev/null
cd "$HERE/.."
git rev-parse HEAD >/dev/null    # must be a git repo with a commit
[ -f "$ASSETS/SHA256SUMS.txt" ] || { echo "missing $ASSETS/SHA256SUMS.txt"; exit 1; }
(cd "$ASSETS" && sha256sum -c --quiet SHA256SUMS.txt) || { echo "checksum mismatch in $ASSETS"; exit 1; }
# tag / notes / title default to v<VERSION> from app/web/js/app.js and docs/release_<tag>.md; override with --tag vX.Y etc.
exec python3 "$HERE/publish.py" --assets "$ASSETS" --pages "$PAGES" "$@"
