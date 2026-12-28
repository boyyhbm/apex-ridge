"""blender -b -t 2 -P scripts/art/living/cycles.py -- path/to/survey.jsonl
Sky visibility and single diffuse bounce transfer for two floor elevations.
The Cycles plate is for comparison only. The game never displays it.
"""

import bpy, json, base64, sys, struct, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path

src = Path(sys.argv[sys.argv.index("--") + 1])
D = src.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def link(name, data):
    o = bpy.data.objects.new(name, data)
    sc.collection.objects.link(o)
    return o


v = []
idx = []
albedo = []
for row in src.open():
    data = json.loads(row)
    name = data["key"]
    points = list(struct.iter_unpack("<fff", base64.b64decode(data["p"])))
    triangles = list(struct.iter_unpack("<III", base64.b64decode(data["i"])))
    if name not in ("glazing", "grass", "road", "apron", "tiles", "other", "white", "lamp", "gold"):
        off = len(v)
        v.extend(points)
        idx.extend((a + off, b + off, c + off) for a, b, c in triangles)
        albedo.extend([min(0.55, sum(data["color"]) / 3)] * len(triangles))
    m = bpy.data.meshes.new(name)
    m.from_pydata(points, [], triangles)
    m.update()
    obj = link(name, m)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF").inputs
    bsdf["Base Color"].default_value = (*data["color"], 1)
    bsdf["Roughness"].default_value = data["rough"]
    bsdf["Metallic"].default_value = data["metal"]
    if name == "glazing":
        bsdf["Transmission Weight"].default_value = 0.84
        bsdf["Metallic"].default_value = 0
        bsdf["IOR"].default_value = 1.48
        obj.visible_shadow = False
    if name in ("lamp", "gold"):
        bsdf["Emission Color"].default_value = (1, 0.72, 0.44, 1)
        bsdf["Emission Strength"].default_value = 3
    m.materials.append(mat)
if "render-only" not in sys.argv:
    tree = BVHTree.FromPolygons(v, idx, all_triangles=True)
    n = 224
    dirs = []
    for i in range(32):
        r = math.sqrt((i + 0.5) / 32)
        dirs.append(Vector((r * math.cos(2.4 * i), r * math.sin(2.4 * i), math.sqrt(1 - r * r))))
    print("BVH", len(idx), flush=True)
    with open(D / "transfer.bin", "wb") as atlas:
        for j in range(n):
            for i in range(n):
                for h in (0.48, 5.51):
                    origin = Vector(((i + 0.5) * 144 / n - 72, (j + 0.5) * 144 / n - 72, h))
                    indirect = 0
                    for d in dirs:
                        loc, normal, k, distance = tree.ray_cast(origin, d, 21)
                        if k is None:
                            indirect += 1
                        else:
                            bounce = albedo[k] * 0.56 * (1 + normal.z * 0.66)
                            indirect += bounce + (1 - bounce) * (distance / 21) ** 2
                    atlas.write(bytes([round(255 * indirect / len(dirs))]))
    print("Finished sky transfer", flush=True)
cam = link("Pavilion", bpy.data.cameras.new("36mm"))
sc.camera = cam
cam.data.lens = 18 / (0.283 * 16 / 9)
cam.data.clip_end = 3500
az = -0.24
el = math.radians(21)
target = Vector((1, -2, 3))
cam.location = target + 91 * Vector(
    (math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))
)
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
sun = link("Day", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy = 6.16
sun.data.color = (1, 0.738, 0.412)
sun.data.angle = math.radians(0.54)
sun.rotation_euler = (-Vector((-124, 26, 64))).to_track_quat("-Z", "Y").to_euler()
world = bpy.data.worlds.new("Atmosphere")
world.use_nodes = True
sc.world = world
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.51, 0.7, 1, 1)
bg.inputs[1].default_value = 0.75
sc.render.engine = "CYCLES"
sc.cycles.samples = 6
sc.cycles.max_bounces = 5
sc.cycles.use_denoising = False
sc.render.resolution_x = 1280
sc.render.resolution_y = 720
sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"
sc.render.filepath = str(D / "diagnostic.png")
bpy.ops.render.render(write_still=True)
