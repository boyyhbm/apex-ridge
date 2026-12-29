set -eu
blender -b "$T/Bay04.blend" -t 2 --python-exit-code 1 -P scripts/art/fidelity/bake.py -- "$T" >"$T/bake.log" 2>&1 || { tail -12 "$T/bake.log";exit 1; }
PYTHONPATH="$T/oid:${PYTHONPATH:-}" python scripts/art/fidelity/filter.py "$T" "${OIDN:-$T/oidn-2.3.3.x86_64.linux/bin/oidnDenoise}"
