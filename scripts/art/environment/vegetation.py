"""Lossless unpack to glTF for the Blender 4.3 importer, retaining original cutouts."""

import os, subprocess, struct, json, io
from pathlib import Path
from PIL import Image

d = Path(os.environ["T"])
for (
    name
) in "conifers tree_small_02 grass_medium_02 fir_sapling_medium pine_sapling_small shrub_02 fern_02".split():
    path = d / (name + ".glb")
    subprocess.run(
        [os.environ["GLTF"], "copy", "assets/r2-" + name + ".glb", str(path)], check=True
    )
    data = path.read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    g = json.loads(data[20 : n + 20])
    buf = data[n + 28 :]
    for prop in ["extensionsUsed", "extensionsRequired"]:
        if "EXT_texture_webp" in g.get(prop, []):
            g[prop].remove("EXT_texture_webp")
    for tex in g["textures"]:
        if "EXT_texture_webp" in tex.get("extensions", {}):
            tex.update(tex["extensions"].pop("EXT_texture_webp"))
    for i, im in enumerate(g["images"]):
        v = g["bufferViews"][im.pop("bufferView")]
        a = v.get("byteOffset", 0)
        im["uri"] = name + str(i) + ".png"
        im["mimeType"] = "image/png"
        Image.open(io.BytesIO(buf[a : a + v["byteLength"]])).save(d / im["uri"])
    g["buffers"][0]["uri"] = name + ".bin"
    (d / (name + ".bin")).write_bytes(buf)
    (d / (name + ".gltf")).write_text(json.dumps(g))
