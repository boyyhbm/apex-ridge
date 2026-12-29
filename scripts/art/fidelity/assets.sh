#!/usr/bin/env bash
# Sets up the delivery directory from one saved scene. Reference keeps all triangles. Compact is exported separately.
set -eu
src=scripts/art/fidelity
export OMP_NUM_THREADS=2 VIPS_CONCURRENCY=2
: "${GLTF:=gltf-transform}"
export SHOT=transfer
EXPORT=1 bash "$src/saved.sh"
for part in shell service coupe; do
  "$GLTF" join "$T/$part.glb" "$T/$part-joined.glb"
  from="$T/$part-joined.glb"
  if [ "$part" = service ]; then
    "$GLTF" webp "$from" "$T/tools.glb" --quality 90
    from="$T/tools.glb"
  fi
  "$GLTF" meshopt "$from" "$T/lab/$part.glb" --quantize-position 16 --quantize-normal 14
done
for name in garage_floor painted_concrete_02 worn_concrete_floor;do
  dim=1024
  [ "$name" != garage_floor ] || dim=2048
  for channel in Diffuse Rough nor_gl;do
    convert "$T/input/${name}_$channel.jpg" -resize "${dim}x${dim}" -strip -quality 91 "$T/lab/${name}_$channel.webp"
  done
done
"$GLTF" simplify "$T/coupe-joined.glb" "$T/light.glb" --ratio 0.26 --error 0.0015
"$GLTF" meshopt "$T/light.glb" "$T/lab/compact.glb" --quantize-position 16 --quantize-normal 14
# Downsample the decoded tool textures for integrated graphics.
"$GLTF" resize "$T/tools.glb" "$T/tools-lod.glb" --width 768 --height 768
"$GLTF" meshopt "$T/tools-lod.glb" "$T/lab/service-lod.glb" --quantize-position 16 --quantize-normal 14
