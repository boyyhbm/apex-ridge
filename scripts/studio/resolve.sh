#!/bin/sh
# Optional RT denoising pass for small Cycles diagnostics. Keep original
# noise-bearing images in the output directory for direct comparison.
set -eu
for view in "$@"; do
  file="${APEX_BUILD:-studio-build}/cycles-$view"
  convert "$file.png" -alpha off -depth 32 -endian LSB "$file.pfm"
  oidnDenoise -d cpu --ldr "$file.pfm" --threads 1 --srgb -o "$file-rt.pfm"
  convert "$file-rt.pfm" -set colorspace sRGB -depth 8 "$file-rt.png"
done
