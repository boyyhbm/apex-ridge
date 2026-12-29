"""Render from a saved, packed .blend. PROBE hides only the car and uses a spherical camera."""

import bpy as b, os, sys, math
from pathlib import Path

D = Path(sys.argv[-1]).resolve()
sc = b.context.scene
import runpy

st = runpy.run_path(str(Path(__file__).with_name("rig.py")))
st["preset"](b, sc, os.getenv("LIGHT", "day"))
n = int(os.getenv("VIEW", "1"))
st["place"](b, sc, b.data.objects[st["poses"][n - 1][0]], n)
if os.getenv("PROBE"):
    for o in b.data.collections["997 / Antonis_zks + APEX"].objects:
        o.hide_render = True
    cam = sc.camera
    cam.data.type = "PANO"
    cam.data.panorama_type = "EQUIRECTANGULAR"
    cam.location = (0, 0, 0.92)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.resolution_x = int(os.getenv("PROBE_WIDTH", "1152"))
    sc.render.resolution_y = sc.render.resolution_x // 2
    sc.render.image_settings.file_format = "HDR"
    sc.render.filepath = str(D / "lab/room.hdr")
    sc.cycles.samples = int(os.getenv("SPP", "4"))
    b.ops.render.render(write_still=True)
elif os.getenv("EXPORT"):
    vehicle = b.data.collections["997 / Antonis_zks + APEX"]
    architecture = b.data.collections["04 / construction"]
    equipment = b.data.collections["04 / equipment"]
    glazing, lens, paint, floor, wall, ceil, tire, ceramic, leather, frost = [
        b.data.materials[n]
        for n in (
            "Laminated",
            "Optic",
            "Riviera | 2K coat",
            "Polyaspartic",
            "Cast",
            "Soffit",
            "Vulcanised",
            "Carbon ceramic",
            "Seat microsuede",
            "Frit",
        )
    ]

    def surf(a):
        return a.node_tree.nodes.get("Principled BSDF")

    script = Path(__file__).with_name("exchange.py")
    exec(compile(script.read_text(), str(script), "exec"))
else:
    script = Path(__file__).with_name("expose.py")
    exec(compile(script.read_text(), str(script), "exec"))
