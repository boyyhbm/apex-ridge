#!/usr/bin/env bash
# From the repository root with ImageMagick 6 and the Basis Universal 1.16.3 CLI.
# Sources and permissions: living/credits.txt. Mip zero faces the WebGL UV origin.
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
encode() {
  local name=$1 dimensions=$2 path=$3 format=$4
  shift 4
  convert "living/media/$name.webp" -resize "$dimensions!" -strip "$format:$work/input.png"
  "${BASISU:-basisu}" -ktx2 -q 234 -mipmap -mip_srgb -mip_filter box -max_threads 2 -y_flip \
     -file "$work/input.png" -output_file "living/media/$path.ktx2" "$@"
}
encode forest-multiview 1024x2048 canopy PNG32 -mip_clamp
encode forest-multiview 512x1024 canopy-small PNG32 -mip_clamp
for surface in asphalt turf alpine stone; do
  encode "$surface" 512x512 "$surface" PNG24
done
