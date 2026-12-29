set -eu
# Realtime floor, linear-channel UASTC. Keep reference-resolution WebP as fallback.
basis=node_modules/three/examples/jsm/libs/basis
mkdir -p "$T/lab/basis"
cp "$basis"/basis_transcoder.{js,wasm} "$T/lab/basis/"
cp "$basis/README.md" "$T/lab/basis/"
cp /usr/share/common-licenses/Apache-2.0 "$T/lab/basis/LICENSE.txt"
for layer in nor_gl Rough Diffuse; do
  tf=linear
  if [ "$layer" = Diffuse ]; then tf=srgb; fi
  name=garage_floor_$layer
  convert "$T/input/$name.jpg" -resize 1024x1024 -strip "PNG24:$T/$name.png"
  toktx --t2 --genmipmap --threads 1 --encode uastc --uastc_quality 0 --zcmp 5 --assign_oetf "$tf" --assign_primaries bt709 "$T/lab/$name.ktx2" "$T/$name.png"
done
