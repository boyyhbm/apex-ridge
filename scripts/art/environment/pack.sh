set -eu
export VIPS_CONCURRENCY=2 OMP_NUM_THREADS=2
python scripts/art/environment/prepare.py
for obj in shell coupe; do
 "$GLTF" prune "$T/$obj-rig.glb" "$T/$obj-clean.glb" --keep-attributes true
 "$GLTF" join "$T/$obj-clean.glb" "$T/$obj-joined.glb"
 "$GLTF" meshopt "$T/$obj-joined.glb" "$OUT/$obj.glb" --quantize-position 16 --quantize-normal 14
done
for cfg in game:0.26:0.0015 middle:0.075:0.006 far:0.022:0.012 traffic:0.008:0.04;do
 n=${cfg%%:*};p=${cfg#*:}
 if [ "$n" = game ]; then
 "$GLTF" simplify "$T/coupe-joined.glb" "$T/$n.glb" --ratio "${p%:*}" --error "${p#*:}"
 else
 cp scripts/art/environment/distance.mjs "$T/"
 node "$T/distance.mjs" "$T/coupe-joined.glb" "$T/$n.glb" "${p%:*}" "${p#*:}"
 fi
 "$GLTF" meshopt "$T/$n.glb" "$OUT/$n.glb" --quantize-position 16 --quantize-normal 14
done
