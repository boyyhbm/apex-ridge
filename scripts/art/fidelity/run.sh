set -eu
blender -b -t 2 --python-exit-code 1 -P scripts/art/fidelity/bay.py -- "$T" > "$T/${SHOT:-look}.log" 2>&1 || { tail -18 "$T/${SHOT:-look}.log";exit 1; }
tail -6 "$T/${SHOT:-look}.log"
