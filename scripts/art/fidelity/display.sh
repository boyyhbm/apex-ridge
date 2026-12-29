set -eu
blender -b -t 2 --python-exit-code 1 -P scripts/art/fidelity/display.py -- "$T"
convert "$T/display.png" -flip -depth 8 "rgba:$T/lab/display.rgba"
test "$(stat -c %s "$T/lab/display.rgba")" = 442368
