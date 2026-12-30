#!/usr/bin/env bash
set -euo pipefail
port=${PORT:-3861}
python -m http.server "$port" --bind 127.0.0.1 > /dev/null 2>&1 &
server=$!
# Main menu probes Grid before any session has been selected.
PORT=3971 node server/node.js &
grid=$!
trap 'kill "$server" "$grid" || true' EXIT
curl --retry 5 --retry-connrefused -fsS http://127.0.0.1:3971/health
kill -0 "$grid"
sleep 1
url="http://127.0.0.1:$port/"
curl --retry 5 --retry-connrefused -fsS "$url" >/dev/null
kill -0 "$server"
python -u scripts/delivery/controls.py "$url" "${OUT:-/tmp/apex-smoke}"
python -u scripts/visual/smoke.py "$url" "${OUT:-/tmp/apex-smoke}"
python -u scripts/delivery/drive.py "$url" "${OUT:-/tmp/apex-smoke}/drive"
node scripts/validation/grid.mjs
python -u scripts/delivery/hub.py "$url" "${OUT:-/tmp/apex-smoke}/lobby"
