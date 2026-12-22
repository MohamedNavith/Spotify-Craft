#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_BASE_PATH=/Spotify-Craft
export NEXT_PUBLIC_SUPABASE_URL=https://fixture.invalid NEXT_PUBLIC_SUPABASE_ANON_KEY=public-fixture
unset NEXT_PUBLIC_API_URL NEXT_PUBLIC_JAMENDO_CLIENT_ID NEXT_STANDALONE
export QA_ARTIFACT_DIR="${QA_ARTIFACT_DIR:-$PWD/qa-artifacts}"
mkdir -p "$QA_ARTIFACT_DIR"
if [[ ${1:-} != --campaign ]]; then
  npm run lint
  node scripts/test-policies.js
  node scripts/test-apple-playback.js
  npm run build:frontend
  frontend/node_modules/.bin/tsc --noEmit -p frontend
fi
export CHROME_PATH="${CHROME_PATH:-$(node -p 'require("playwright-core").chromium.executablePath()')}"
export BASE_URL=http://127.0.0.1:3160/Spotify-Craft/
export WAVELENGTH_URL="$BASE_URL"
root=$(mktemp -d)
ln -s "$PWD/frontend/out" "$root/Spotify-Craft"
python3 -m http.server 3160 --bind 127.0.0.1 --directory "$root" >"$root/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; unlink "$root/Spotify-Craft"; unlink "$root/server.log"; rmdir "$root"' EXIT
curl --retry 8 --retry-connrefused --retry-delay 1 -fsS "$BASE_URL" >/dev/null
kill -0 "$pid"
if [[ ${1:-} == --campaign ]]; then
  node scripts/capture-launch.js
else
  status=0
  for suite in playwright-live playlists player-ux mobile-gestures verci-repeat background-playback accounts-and-verci-e2e stress; do
    echo "Running $suite"
    timeout 300 node "scripts/test-$suite.js" || status=1
  done
  for browser in chromium firefox webkit; do
    ENGINE="$browser" timeout 300 node scripts/test-release.js || status=1
  done
  exit "$status"
fi
