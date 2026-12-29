#!/usr/bin/env bash
# Run from the repository root. No deploy and no changes to application files.
set -euo pipefail
: "${T:?Set T to the absolute path of a separate build directory}"
[[ "$T" == /* ]] && [[ "$T" != / ]] || exit 2
mkdir -p "$T/lab" "$T/www"
src=scripts/art/fidelity
export T
unset EXPORT PROBE CLOSE
python "$src/acquire.py" "$T"
SHOT=assemble SAVE=1 RENDER=0 bash "$src/run.sh"
cp "$T/Bay04.blend" "$T/lab/"
SHOT=master WIDTH=1920 SPP=32 bash "$src/saved.sh"
SHOT=master bash "$src/finish.sh"
cp "$T/master.png" "$T/lab/cycles.png"
bash "$src/assets.sh"
SHOT=local PROBE=1 bash "$src/saved.sh"
blender -b -t 2 --python-exit-code 1 -P "$src/probe.py" -- "$T" "${OIDN:-$T/oidn-2.3.3.x86_64.linux/bin/oidnDenoise}"
cp "$T/filtered.hdr" "$T/lab/room.hdr"
bash "$src/transfer.sh"
bash "$src/display.sh"
node fidelity/build.mjs "$T/lab"
for part in assets living;do ln -sfnT "$PWD/$part" "$T/www/$part";done
ln -sfnT "$T/lab" "$T/www/fidelity"
port=${PORT:-3937}
python -m http.server "$port" --bind 127.0.0.1 --directory "$T/www" >"$T/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
url="http://127.0.0.1:$port/fidelity/"
curl --retry 5 --retry-connrefused --retry-delay 1 -fsS -o /dev/null "$url"
kill -0 "$server"
W=1920 python "$src/check.py" "$url" "$T/hd" quick
cp "$T/hd/webgl.png" "$T/lab/"
W=800 python "$src/check.py" "$url" "$T/smoke" report
python "$src/compare.py" "$T/lab" > "$T/metrics.json"
