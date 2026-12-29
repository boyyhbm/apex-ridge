set -eu
src=scripts/art/fidelity
for preset in ${LIGHTS:-day cloud evening studio}; do
  w=768; n=3
  if [ "$preset" = day ]; then w=1152; n=4; fi
  SHOT="probe_$preset" PROBE=1 PROBE_WIDTH=$w LIGHT=$preset SPP=$n bash "$src/saved.sh"
  blender -b -t 2 --python-exit-code 1 -P "$src/probe.py" -- "$T" "${OIDN:-$T/oidn-2.3.3.x86_64.linux/bin/oidnDenoise}"
  mv "$T/filtered.hdr" "$T/lab/$preset.hdr"
done
rm -f "$T/lab/room.hdr"
