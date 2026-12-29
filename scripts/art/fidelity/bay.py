"""Rebuild Bay 04 in metres. Execute with Blender 4.3.2 -- /path/to/work."""

import bpy as b, bmesh, sys, os, math, json, random
from mathutils import Vector, Matrix
from math import sin, cos, pi, radians as rad
from pathlib import Path

D = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
I = D / "input"
LAB = D / "lab"
LAB.mkdir(exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
sc = b.context.scene
sc.unit_settings.system = "METRIC"
sc.render.engine = "CYCLES"
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 7
sc.cycles.glossy_bounces = 4
sc.cycles.diffuse_bounces = 3
sc.cycles.transmission_bounces = 6
sc.cycles.transparent_max_bounces = 14
sc.cycles.sample_clamp_indirect = 7
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.035
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = -0.25
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.world = b.data.worlds.new("Skylight")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.45
hdr = sc.world.node_tree.nodes.new("ShaderNodeTexEnvironment")
hdr.image = b.data.images.load(str(I / "sky.hdr"))
sc.world.node_tree.links.new(hdr.outputs[0], sc.world.node_tree.nodes["Background"].inputs[0])


def collection(n):
    c = b.data.collections.new(n)
    sc.collection.children.link(c)
    return c


architecture = collection("04 / construction")
equipment = collection("04 / equipment")
vehicle = collection("997 / Antonis_zks + APEX")
rig = collection("04 / optical rig")
target = architecture


def link(o, where=None):
    (where or target).objects.link(o)
    return o


def mat(n, color, r=0.45, m=0, emit=0):
    a = b.data.materials.new(n)
    a.use_nodes = True
    a.diffuse_color = (*color, 1)
    p = surf(a)
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = r
    p.inputs["Metallic"].default_value = m
    if emit:
        p.inputs["Emission Color"].default_value = (*color, 1)
        p.inputs["Emission Strength"].default_value = emit
    return a


def surf(a):
    return a.node_tree.nodes.get("Principled BSDF")


def bump(a, scale, dist, strength):
    tree = a.node_tree
    new = tree.nodes.new
    coord = new("ShaderNodeTexCoord")
    noise = new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 2
    bump = new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = dist
    tree.links.new(coord.outputs["Object"], noise.inputs[0])
    tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs[0], surf(a).inputs["Normal"])
    return noise


def enamel():
    a = mat("Riviera | 2K coat", (0.005, 0.134, 0.47), 0.285, 0.28)
    p = surf(a)
    for k, v in [("Coat Weight", 1.0), ("Coat Roughness", 0.088), ("Coat IOR", 1.51)]:
        p.inputs[k].default_value = v
    noise = bump(a, 2950, 0.000026, 0.27)
    nt = a.node_tree
    flake = nt.nodes.new("ShaderNodeValToRGB")
    flake.color_ramp.elements[0].position = 0.52
    flake.color_ramp.elements[0].color = (0.001, 0.12, 0.485, 1)
    flake.color_ramp.elements[1].position = 0.73
    flake.color_ramp.elements[1].color = (0.015, 0.26, 0.645, 1)
    nt.links.new(noise.outputs[0], flake.inputs[0])
    nt.links.new(flake.outputs[0], p.inputs["Base Color"])
    return a


def glass(n, alpha, rough):
    # Thin safety glass. One interface for a sheet, no solid refraction through an open mesh.
    a = mat(n, (0.43, 0.50, 0.53), rough, 1.0)
    nt = a.node_tree
    p = surf(a)
    p.inputs["IOR"].default_value = 1.51
    f = nt.nodes.new("ShaderNodeFresnel")
    f.inputs[0].default_value = 1.51
    tint = nt.nodes.new("ShaderNodeBsdfTransparent")
    tint.inputs[0].default_value = (0.74, 0.82, 0.86, 1)
    mix = nt.nodes.new("ShaderNodeMixShader")
    g = nt.nodes.new("ShaderNodeMath")
    g.operation = "MULTIPLY_ADD"
    g.inputs[1].default_value = 1 - alpha * 0.26
    g.inputs[2].default_value = alpha * 0.26
    nt.links.new(f.outputs[0], g.inputs[0])
    nt.links.new(g.outputs[0], mix.inputs[0])
    nt.links.new(tint.outputs[0], mix.inputs[1])
    nt.links.new(p.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs[0])
    return a


def mapped(title, name, tint, r, weight, normal):
    a = mat(title, tint, r)
    nt = a.node_tree
    p = surf(a)

    def texture(k):
        q = nt.nodes.new("ShaderNodeTexImage")
        q.image = b.data.images.load(str(I / (name + "_" + k + ".jpg")), check_existing=True)
        if k != "Diffuse":
            q.image.colorspace_settings.name = "Non-Color"
        return q

    def variation(key, val, node, factor):
        q = nt.nodes.new("ShaderNodeMixRGB")
        q.blend_type = "MIX"
        q.inputs[1].default_value = (*val, 1)
        q.inputs[0].default_value = factor
        nt.links.new(node.outputs[0], q.inputs[2])
        nt.links.new(q.outputs[0], p.inputs[key])

    variation("Base Color", tint, texture("Diffuse"), weight)
    variation("Roughness", (r, r, r), texture("Rough"), 0.18)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs[0].default_value = normal
    nt.links.new(texture("nor_gl").outputs[0], nm.inputs[1])
    nt.links.new(nm.outputs[0], p.inputs["Normal"])
    return a


alu = mat("Polished edge", (0.55, 0.55, 0.55), 0.18, 0.97)
silver = mat("Galvanized", (0.415, 0.427, 0.435), 0.37, 0.68)
steel = mat("Cold rolled", (0.11, 0.125, 0.14), 0.31, 0.72)
rail = mat("Gunmetal", (0.036, 0.039, 0.043), 0.43, 0.42)
dark = mat("ABS", (0.014, 0.017, 0.021), 0.38)
coal = mat("Charcoal", (0.006, 0.007, 0.009), 0.58)
seal = mat("EPDM", (0.009, 0.011, 0.013), 0.63)
tire = mat("Vulcanised", (0.016, 0.017, 0.018), 0.56)
bump(tire, 560, 0.00027, 0.39)
leather = mat("Seat microsuede", (0.027, 0.031, 0.033), 0.76)
bump(leather, 365, 0.00018, 0.24)
surf(leather).inputs["Sheen Weight"].default_value = 0.32
rim = mat("Forged satin", (0.088, 0.09, 0.092), 0.27, 0.83)
ceramic = mat("Carbon ceramic", (0.112, 0.107, 0.099), 0.44, 0.68)
bump(ceramic, 250, 0.00023, 0.6)
gold = mat("Caliper", (0.98, 0.48, 0.009), 0.23, 0.32)
paint = enamel()
glazing = glass("Laminated", 0.16, 0.057)
lens = glass("Optic", 0.07, 0.04)
red = mat("Ruby", (0.56, 0.007, 0.002), 0.115, 0.46)
ind = mat("Signal", (0.9, 0.22, 0.006), 0.14, 0.36)
powder = mat("Porcelain steel", (0.57, 0.60, 0.615), 0.36, 0.16)
white = mat("Oyster", (0.73, 0.735, 0.7), 0.53)
accent = mat("Vermilion", (0.55, 0.024, 0.014), 0.31, 0.24)
lamp = mat("Opal", (0.96, 0.982, 1), 0.23, 0, 21)
blue = mat("Hose", (0.012, 0.065, 0.24), 0.4)
floor = mapped("Polyaspartic", "garage_floor", (0.255, 0.252, 0.24), 0.186, 0.38, 0.28)
wall = mapped("Cast", "painted_concrete_02", (0.433, 0.453, 0.451), 0.67, 0.26, 0.54)
ceil = mapped("Soffit", "worn_concrete_floor", (0.28, 0.29, 0.29), 0.72, 0.35, 0.6)


def geo(n, verts, faces, material, bevel=0, loc=(0, 0, 0), rot=(0, 0, 0), uv=None):
    me = b.data.meshes.new(n)
    me.from_pydata(verts, [], faces)
    me.materials.append(material)
    me.update()
    o = link(b.data.objects.new(n, me))
    o.location = loc
    o.rotation_euler = rot
    if uv:
        layer = me.uv_layers.new()
        for f in me.polygons:
            a, bx = max(((0, 1), (1, 2), (0, 2)), key=lambda t: abs(f.normal[3 - sum(t)]))
            for j in f.loop_indices:
                v = me.vertices[me.loops[j].vertex_index].co
                layer.data[j].uv = ((v[a] + loc[a]) / uv, (v[bx] + loc[bx]) / uv)
    if bevel:
        mod = o.modifiers.new("Fold radius", "BEVEL")
        mod.segments = 3
        mod.width = bevel
        mod.harden_normals = True
        mod = o.modifiers.new("Face normals", "WEIGHTED_NORMAL")
        mod.keep_sharp = True
    return o


def extrude(n, outline, h, a, loc, bevel=0, rot=(0, 0, 0), uv=None):
    N = len(outline)
    return geo(
        n,
        [(x, y, z) for z in (-h / 2, h / 2) for x, y in outline],
        [tuple(reversed(range(N))), tuple(range(N, 2 * N))]
        + [(i, (i + 1) % N, (i + 1) % N + N, i + N) for i in range(N)],
        a,
        bevel,
        loc,
        rot,
        uv,
    )


def slab(n, loc, d, a, bev=0.004, rot=(0, 0, 0), uv=None):
    x, y, z = d[0] / 2, d[1] / 2, d[2]
    return extrude(n, [(-x, -y), (x, -y), (x, y), (-x, y)], z, a, loc, bev, rot, uv)


def rod(n, points, r, a, closed=False, res=2):
    c = b.data.curves.new(n, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = res
    c.use_fill_caps = True
    s = c.splines.new("POLY")
    s.points.add(len(points) - 1)
    for v, p in zip(s.points, points):
        v.co = (*p, 1)
    s.use_cyclic_u = closed
    o = link(b.data.objects.new(n, c))
    o.data.materials.append(a)
    return o


def ring(n, center, axis, r, R, a, count=64, span=(0, 2 * pi)):
    u, v = [k for k in range(3) if k != axis]
    pts = []
    for i in range(count + 1):
        t = span[0] + (span[1] - span[0]) * i / count
        p = list(center)
        p[u] += r * cos(t)
        p[v] += r * sin(t)
        pts.append(p)
    return rod(n, pts, R, a)


def turn(n, loc, profile, a, axis=2, N=48):
    rot = [(0, pi / 2, 0), (-pi / 2, 0, 0), (0, 0, 0)][axis]
    vs = [
        (r * cos(t * 2 * pi / N), r * sin(t * 2 * pi / N), z) for r, z in profile for t in range(N)
    ]
    fs = [
        (i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j)
        for i in range(len(profile) - 1)
        for j in range(N)
    ]
    o = geo(n, vs, fs, a, 0, loc, rot)
    for f in o.data.polygons:
        f.use_smooth = True
    return o


def import_gltf(path, coll):
    prev = set(b.data.objects)
    b.ops.import_scene.gltf(filepath=str(path), merge_vertices=False)
    b.context.view_layer.update()
    parts = []
    for obj in set(b.data.objects) - prev:
        if obj.type != "MESH":
            continue
        obj.data.transform(obj.matrix_world)
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        for cc in list(obj.users_collection):
            cc.objects.unlink(obj)
        coll.objects.link(obj)
        parts.append(obj)
    for obj in set(b.data.objects) - prev - set(parts):
        b.data.objects.remove(obj, do_unlink=True)
    return parts


def body():
    mats = {
        18: paint,
        57: rail,
        40: silver,
        34: alu,
        35: dark,
        36: silver,
        33: alu,
        32: dark,
        39: alu,
        38: silver,
        37: silver,
        21: lens,
        20: seal,
        19: glazing,
        43: alu,
        41: dark,
        44: alu,
        29: red,
        58: red,
        22: dark,
        51: rail,
        23: coal,
        24: rail,
        25: dark,
        26: coal,
        27: alu,
        28: coal,
        59: gold,
        60: accent,
        55: silver,
        54: rail,
        42: silver,
        56: coal,
        52: rail,
        53: paint,
        9: alu,
        31: rim,
        30: rim,
        86: ceramic,
        93: rail,
        61: accent,
        91: gold,
        1: tire,
        5: tire,
        50: silver,
        49: silver,
        92: dark,
        47: rail,
        45: rail,
        46: silver,
        48: silver,
        88: gold,
        62: accent,
        142: leather,
    }
    for o in import_gltf(I / "997.glb", vehicle):
        idx = int(o.active_material.name.split(".")[-1]) if "." in o.active_material.name else 0
        if idx in [0, 2, 56]:
            b.data.objects.remove(o, do_unlink=True)
            continue
        o.name = f"GT3 {idx}"
        o.data.materials.clear()
        o.data.materials.append(mats[idx])
        o.data.transform(Matrix.Translation((0.66, 0, -0.006)) @ Matrix.Scale(0.622, 4))
        if idx in (24, 25, 26):
            # The supplied wire meshes extend beyond the air intakes.
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.delete(
                bm, geom=[v for v in bm.verts if v.co.z < 0.205 or v.co.z > 0.61], context="VERTS"
            )
            bm.to_mesh(o.data)
            bm.free()


def light(n, pos, aim, w, h, power, color=(1, 1, 1)):
    l = b.data.lights.new(n, "AREA")
    l.energy = power
    l.shape = "RECTANGLE"
    l.size = w
    l.size_y = h
    l.color = color
    o = link(b.data.objects.new(n, l), rig)
    o.location = pos
    o.rotation_euler = (Vector(aim) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    return o


def camera(pos, aim, focal):
    cam = link(b.data.objects.new("Inspection", b.data.cameras.new("36 mm")), rig)
    cam.location = pos
    cam.rotation_euler = (Vector(aim) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = focal
    cam.data.clip_start = 0.06
    sc.camera = cam
    (LAB / "camera.json").write_text(
        json.dumps(dict(eye=pos, aim=aim, mm=focal, exposure=sc.view_settings.exposure))
    )


target = vehicle
body()
target = architecture


def build(name):
    f = Path(__file__).with_name(name + ".py")
    exec(compile(f.read_text(), str(f), "exec"), globals())


build("room")
build("finish")
build("surface")
build("daylight")
build("workshop")
build("optics")
build("setup")
if not sc.camera:
    camera((-3.25, -6.45, 1.35), (0, 0, 0.92), 44)
b.context.view_layer.update()
sc.cycles.samples = 48
sc.render.resolution_x = 1920
sc.render.resolution_y = 1080
if os.getenv("SAVE"):
    b.ops.file.pack_all()
    b.ops.wm.save_as_mainfile(filepath=str(D / "Bay04.blend"), compress=True)
if os.getenv("EXPORT"):
    build("exchange")
if os.getenv("RENDER", "1") == "1":
    build("expose")
