#!/usr/bin/env bash
# Expand the lossless two-panel art boards into separate, cacheable menu images.
set -euo pipefail
test "$#" = 3 || { echo "Usage: pack.sh silver.png models.png grid.png"; exit 1; }
convert "$1" -strip -quality 94 assets/club-91.webp
atlas(){
 local h
 h=$(identify -format '%h' "$1")
 convert "$1" -gravity North -crop "$(identify -format %w "$1")x$((h/2))+0+0" +repage -strip -quality 94 "assets/$2.webp"
 convert "$1" -gravity South -crop "$(identify -format %w "$1")x$((h/2))+0+0" +repage -strip -quality 94 "assets/$3.webp"
}
atlas "$2" club-28 club-46
atlas "$3" paddock gridline
