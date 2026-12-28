#!/usr/bin/env bash
# Linear data maps. Do not colour-correct normal or roughness channels.
set -eu
convert assets/asphalt_tracknor_gl.jpg -resize 1024x1024 -strip -quality 91 living/media/aggregate.webp
convert assets/asphalt_trackRough.jpg -resize 1024x1024 -strip -quality 88 living/media/wear.webp
convert assets/concrete_wall_008_nor_gl.jpg -resize 512x512 -strip -quality 91 living/media/formwork.webp
