set -eu
d=scripts/art/environment
node "$d/site.mjs"
export SAVE=1
# Rebuild from the packed garage. Keep the two-source Blender files distinct.
env SHOTS="" blender -b "$P/Bay04.blend" -t 2 --python-exit-code 1 -P "$d/offline.py"
unset SAVE
for frame in ${FRAMES:-8 15 4 14 2 3 11 1 5 7 12 13 9 10 6 16};do
 echo "START $frame $(date -u)"
 env SHOTS=$frame W=${W:-1920} SPP=${SPP:-3} blender -b "$T/Alpine.blend" -t 2 --python-exit-code 1 -P "$d/offline.py"
done
