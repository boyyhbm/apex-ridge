set -eu
d="$T/${SHOT:-look}"
p=scripts/art/fidelity
PYTHONPATH="$T/oid:${PYTHONPATH:-}" python "$p/denoise.py" "$d.exr" "${OIDN:-$T/oidn-2.3.3.x86_64.linux/bin/oidnDenoise}" > "$d.oid"
blender -b -t 2 --python-exit-code 1 -P "$p/agx.py" -- "$d"
