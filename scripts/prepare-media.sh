#!/bin/bash
# Generate and check a private four-card post. No browser, network or account writes.
set -euo pipefail
cd "$(dirname "$0")/.."
slug="${1:-}"
if [[ $# -ne 1 || ! "$slug" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]]; then
  echo "Usage: bash scripts/prepare-media.sh <slug>" >&2
  exit 2
fi
dir=".private/social-publish/$slug"
test -f "$dir/post.json" || { echo "Missing $dir/post.json" >&2; exit 1; }
ffmpeg=".tmp/social-media-runtime/bin/ffmpeg"
if [[ ! -x "$ffmpeg" ]]; then ffmpeg="$(command -v ffmpeg)"; fi
mkdir -p .tmp/social-publish
swift -module-cache-path .tmp/social-publish/swift-cache scripts/media-cards.swift "$dir"
node scripts/media-loop-ams.mjs "$slug"
(
  cd "$dir"
  zip -q -X "upload-$(node -p "require('./manifest.json').revision.slice(0,12)").zip" cards/{01,02,03,04}.png copy.md
)
"$ffmpeg" -loglevel error -start_number 1 -i "$dir/cards/%02d.png" \
  -vf 'scale=378:504,tile=2x2' -frames:v 1 -y "$dir/preview.png"
echo "Local only: $dir/preview.png + $dir/copy.md"
