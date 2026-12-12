#!/usr/bin/env bash
# Publish the version in package.json as a GitHub release with the download zip.
# The zip name has no version, so .../releases/latest/download/agentcore-gateway-interceptor.zip always works.
set -euo pipefail
cd "$(dirname "$0")"
NAME=agentcore-gateway-interceptor
VERSION="v$(node -p 'JSON.parse(require("fs").readFileSync("package.json")).version')"
git fetch -q origin main
[ -z "$(git status --porcelain)" ] || { echo "Commit or remove local changes first." >&2; exit 1; }
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "HEAD is not origin/main." >&2; exit 1; }
node --test
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT
git archive --format=zip --prefix="$NAME/" -o "$OUT/$NAME.zip" HEAD
gh release create "$VERSION" "$OUT/$NAME.zip" --target "$(git rev-parse HEAD)" --title "$VERSION" "$@"
