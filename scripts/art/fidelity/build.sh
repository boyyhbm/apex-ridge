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
bash "$src/series.sh"
PYTHONPATH="$T/oid:${PYTHONPATH:-}" python "$src/passes.py" "$T"
cp "$T/lab/views/b01.png" "$T/lab/cycles.png"
for key in cycles webgl; do
  git show "aaca2497e3878fcb3480f0bea190c80f0f2411b3:fidelity/$key.png" > "$T/lab/before-$key.png"
done
bash "$src/assets.sh"
bash "$src/textures.sh"
blender -b -t 2 --python-exit-code 1 -P "$src/backdrop.py" -- "$T"
bash "$src/probes.sh"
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
python "$src/shots.py" "$url" "$T/lab/views" day compact cloud evening studio movie
cp "$T/lab/views/c01.png" "$T/lab/webgl.png"
bash "$src/movie.sh"
W=800 python "$src/check.py" "$url" "$T/smoke" report
python "$src/compare.py" "$T/lab" > "$T/metrics.json"
