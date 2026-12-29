set -eu
blender -b "$T/Bay04.blend" -t 2 --python-exit-code 1 -P scripts/art/fidelity/batch.py -- "$T" >"$T/series.log" 2>&1 || { tail -18 "$T/series.log"; exit 1; }
