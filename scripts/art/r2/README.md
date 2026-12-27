# APEX Rendering 2.0 | Asset build

Use a fresh staging directory outside the web root. No automatic download of Sketchfab files. Supply the licensed archived GLB with UID d01b254483794de3819786d93e0e1ebf and the SHA-256 checked by coupe.py. Its author, attribution, source and share-alike terms are in licenses/rendering.txt. Other exports remain separate CC0 files. The source has opaque rear masks and simplified inserts. The derivative removes those masks and adds hand-authored seat and door profiles, a console bulkhead and rear deck for exterior sightlines. Its native wheelbase is 2.44 m. This is a visual surrogate only.

Blender 4.3.2 in background mode, Python with NumPy and Pillow, Node 24, dependencies in the adjacent package.json. Run npm install in scripts/art/r2 once. From staging, set ROOT to the repository and CAR to the source file.

```bash
A="$ROOT/scripts/art/r2"
OUT="$ROOT/assets"
blender -b -t 2 --python-exit-code 1 -P "$A/coupe.py" -- "$CAR" car.glb
python "$A/lamps.py" "$CAR" "$OUT/r2-lamps.webp"
species="tree_small_02 grass_medium_02 shrub_02 fern_02 pine_sapling_small concrete_road_barrier fir_sapling_medium"
python "$A/sources.py" $species
python "$A/needles.py"
node "$A/pack.mjs" "$OUT" car $species
curl -fL https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/kloofendal_38d_partly_cloudy_puresky_2k.hdr -o day.hdr
echo "38ee83ed18b97311af058e41056999ea  day.hdr" | md5sum -c - && cp day.hdr "$OUT/r2-day.hdr"
```

The staging tools verify Poly Haven catalog checksums before processing. Blender applies node transforms, validates meshes and preserves split normals. It makes metric UVs where none exist. The two front wheels arrive turned together by 20 degrees. Their unposed centers were measured from the tyre vertices, then corrected before axle separation. The clear-coat duplicate is replaced with one layered material. The lamp atlas omits all lettering and badges. The pack step keeps material identities, simplifies by error, compresses geometry with Meshopt and encodes WebP color and data maps. Reopen every GLB and reject invalid indices, attributes or cutout maps without alpha. The two levels of the car are exported separately. The current single-car preview loads the near asset only.

The spruce reduction uses the three separate Poly Haven meshes. Bin the source twigs in 26.5 cm cells, preserve the occupied crown volume and bend textured shoots in the radial branch frame. The method is a view-independent LOD. It does not reconstruct individual needles. Broadleaf and understory models retain their authored UVs and placements are in track coordinates. Always inspect the sky silhouette and base of the trunks at full size after reduction.

## Raidillon façade

Build from the repository root with Blender 4.3.2. The hand-authored section in metres has five material slots. The concrete frame spans every bay. Shutters occupy the six lower bays. A retaining wall replaces the openings farther uphill. The slope and layout are estimates from the in-game centreline, SPW relief and a circuit photograph, without survey accuracy.

```bash
blender -b -t 2 --python-exit-code 1 -P scripts/art/r2/gallery.py -- assets/r2-gallery.glb
node --test test/gallery.test.js
```

The GLB is uncompressed. The mesh remains under 60 KiB. Precast surfaces sample the existing Poly Haven concrete maps in the renderer. The GLB contains only the original geometry and material definitions.

## Conifers on the crest

Use the original fir_tree_01 and pine_tree_01 files from Poly Haven under CC0. The sibling scripts/forest/fetch.py script checks the hashes in scripts/forest/sources.json. Run it in the external staging directory, with room for at least 1.4 GB of binary sources plus the other entries in the catalog. Keep input file names as listed there. Build with the Node dependencies from this directory, then run the test at the repository root.

```bash
node "$ROOT/scripts/art/r2/conifers.mjs" . "$ROOT/assets/r2-conifers.glb"
cd "$ROOT"
node --test test/conifers.test.js
```

The six models retain the reduced wood and use occupied volumes of source shoots to distribute oriented needle patches. One fir trunk needs new cylindrical UVs. Isolate a connected twig with a transparent gutter before resizing, otherwise the next region of the pine atlas leaks into its mip chain. The experimental flags `--atlas` and `--fine` reproduce the earlier shared twig atlas and the more expensive curved geometry respectively. Omit both for the shipping asset.
