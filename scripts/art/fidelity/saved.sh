set -eu
blender -b "$T/Bay04.blend" -t 2 --python-exit-code 1 -P scripts/art/fidelity/offline.py -- "$T" > "$T/$SHOT.log" 2>&1 || { tail -18 "$T/$SHOT.log";exit 1; }
tail -5 "$T/$SHOT.log"
