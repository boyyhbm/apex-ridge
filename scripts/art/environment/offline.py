"""Generate Cycles controls from exactly the civil meshes and driver poses in JS."""

import bpy as b, os, json, math, sys, numpy as np, runpy, subprocess, shutil
from mathutils import Vector, Matrix
from pathlib import Path

D = Path(os.environ["T"])
out = Path(os.environ["OUT"]) / "views"
out.mkdir(exist_ok=True)
root = Path.cwd()
src = root / "scripts/art/fidelity"
site = json.loads((D / "geometry.json").read_text())
sc = b.context.scene


def xyz(p):
    return Vector((p[0], -p[2], p[1]))


def col(x):
    a = bytes.fromhex(x)
    return tuple((v / 255.0) ** 2.2 for v in a) + (1,)


def material(key):
    m = b.data.materials.new("Alpine " + key)
    m.use_nodes = True
    m.use_backface_culling = False
    nt = m.node_tree
    surf = nt.nodes["Principled BSDF"]
    color = dict(
        rail="b4b9b8",
        bolt="adb4ba",
        dark="343637",
        wire="696c6d",
        ivory="e2ded1",
        red="b82f26",
        white="dddcd7",
        siding="999ea2",
        lamp="f8f2dd",
        roof="696b6c",
        fascia="393d44",
        edge="928575",
        channel="928c81",
        mesh="394443",
    )
    surf.inputs["Base Color"].default_value = col(color.get(key, "999999"))
    surf.inputs["Roughness"].default_value = 0.44 if key in ["bolt", "rail", "wire"] else 0.72
    if key in ("bolt", "rail", "wire"):
        surf.inputs["Metallic"].default_value = 0.72
    if key in ("land", "road", "apron", "edge", "channel", "mesh"):
        file = dict(
            land="grass_groundDiffuse.jpg",
            road="asphalt_track_Diffuse_4k.webp",
            apron="asphalt_pit_laneDiffuse.webp",
            edge="gravel_ground_01Diffuse.jpg",
            channel="concrete_wall_008_Diffuse.jpg",
            mesh="mesh.webp",
        )

        def image(path):
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = b.data.images.load(str(root / "assets" / path), check_existing=True)
            return n

        tex = image(file[key])
        base = tex.outputs["Color"]
        if key == "land":
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 3
            g = nt.nodes.new("ShaderNodeNewGeometry")
            nt.links.new(g.outputs["Position"], noise.inputs["Vector"])
            no = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(g.outputs["Normal"], no.inputs[0])
            r = nt.nodes.new("ShaderNodeMapRange")
            r.inputs[1].default_value = 0.72
            r.inputs[2].default_value = 0.94
            nt.links.new(no.outputs["Z"], r.inputs[0])
            mix = nt.nodes.new("ShaderNodeMixRGB")
            nt.links.new(r.outputs[0], mix.inputs[0])
            nt.links.new(image("rock_face_04Diffuse.jpg").outputs[0], mix.inputs[1])
            nt.links.new(base, mix.inputs[2])
            base = mix.outputs[0]
        if key == "mesh":
            nt.links.new(tex.outputs["Alpha"], surf.inputs["Alpha"])
        else:
            tint = nt.nodes.new("ShaderNodeMixRGB")
            tint.blend_type = "MULTIPLY"
            tint.inputs[0].default_value = 1
            nt.links.new(base, tint.inputs[1])
            tint.inputs[2].default_value = (
                (0.27, 0.53, 0.20, 1) if key == "land" else (0.77, 0.83, 0.94, 1)
            )
            nt.links.new(tint.outputs[0], surf.inputs[0])
        if key == "land":
            surf.inputs["Specular IOR Level"].default_value = 0.15
            surf.inputs["Roughness"].default_value = 0.94
        if key == "road":
            n = image("asphalt_track_nor_gl_4k.webp")
            n.image.colorspace_settings.name = "Non-Color"
            norm = nt.nodes.new("ShaderNodeNormalMap")
            norm.inputs[0].default_value = 0.51
            nt.links.new(n.outputs[0], norm.inputs[1])
            nt.links.new(norm.outputs[0], surf.inputs["Normal"])
    return m


def build():
    runpy.run_path(str(src / "rig.py"))["preset"](b, sc, "day")
    for o in list(b.data.collections["04 / construction"].objects):
        k = o.name.split(".")[0]
        if k in [
            "Service annex",
            "Roof deck",
            "Ribbon window",
            "Mullion",
            "Sill",
            "Cladding overlap",
            "Downpipe",
            "Traffic post",
            "Reflector",
            "Apron",
        ]:
            b.data.objects.remove(o, do_unlink=True)
        elif (
            k
            in [
                "Day lite",
                "Door leaf",
                "Joint rail",
                "Rail cap",
                "Seal",
                "Stile",
                "Pin",
                "Hinge",
                "Swage",
            ]
            and o.location.y > -2.36
        ):
            o["moves"] = True
    for o in b.data.collections["997 / Antonis_zks + APEX"].objects:
        o.hide_render = False
    for name in site["info"]:

        def data(k, n=3, ty="f"):
            return np.fromfile(D / (name + "." + k), dtype=ty).reshape(-1, n)

        pos = data("positions")[:, [0, 2, 1]]
        pos[:, 1] *= -1
        idx = data("indices", 3, "i")
        uv = data("uv", 2)
        me = b.data.meshes.new(name)
        me.vertices.add(len(pos))
        me.vertices.foreach_set("co", pos.ravel())
        me.loops.add(idx.size)
        me.loops.foreach_set("vertex_index", idx.ravel())
        me.polygons.add(len(idx))
        me.polygons.foreach_set("loop_start", np.arange(0, idx.size, 3, dtype=np.int32))
        me.update()
        me.uv_layers.new().data.foreach_set("uv", uv[idx].ravel())
        me.materials.append(material(name))
        ob = b.data.objects.new("Site " + name, me)
        sc.collection.objects.link(ob)
        if name == "land":
            me.polygons.foreach_set("use_smooth", np.ones(len(idx), bool))
    for key in sorted(set(a[0] for a in site["trees"])):
        gltf = D / (key + ".gltf")
        doc = json.loads(gltf.read_text())
        b.ops.import_scene.gltf(filepath=str(gltf), import_pack_images=False)
        models = [b.data.objects[n["name"]] for n in doc["nodes"] if "mesh" in n]
        for i, ob in enumerate(models):
            verts = [ob.matrix_world @ Vector(v) for v in ob.bound_box]
            h = min(p.z for p in verts)
            height = max(p.z for p in verts) - h
            c = sum(verts, Vector()) / 8
            c.z = h
            if key in ["conifers", "tree_small_02"]:
                c.x = c.y = 0
            if key == "fir_sapling_medium":
                c.x = i * 5
                c.y = 0
            ob.data.transform(Matrix.Translation(-c) @ ob.matrix_world)
            for mat in ob.data.materials:
                p = mat.node_tree.nodes.get("Principled BSDF")
                if p and p.inputs["Alpha"].links:
                    a = p.inputs["Alpha"].links[0].from_socket
                    alpha = mat.node_tree.nodes.new("ShaderNodeMath")
                    alpha.operation = "GREATER_THAN"
                    alpha.inputs[1].default_value = (
                        0.12
                        if key in ["conifers", "grass_medium_02", "fir_sapling_medium"]
                        else 0.28
                    )
                    mat.node_tree.links.new(a, alpha.inputs[0])
                    mat.node_tree.links.new(alpha.outputs[0], p.inputs["Alpha"])
                    mat.use_transparent_shadow = True
            for kind, j, x, y, z, size, yaw, v, tint in site["trees"]:
                if kind != key or j != i:
                    continue
                copy = b.data.objects.new(kind, ob.data)
                copy.location = (x, -z, y)
                copy.rotation_euler.z = yaw
                f = size / height
                copy.scale = (v * f, (1.8 if key.startswith("grass") else 1) * f, f)
                sc.collection.objects.link(copy)
            b.data.objects.remove(ob, do_unlink=True)
        print("Planted", key, flush=True)
    sun = b.data.lights.new("Sunlight", "SUN")
    sun.energy = 5.85
    sun.angle = 0.022
    sun.color = (1, 0.87, 0.73)
    lamp = b.data.objects.new("Sunlight", sun)
    sc.collection.objects.link(lamp)
    lamp.rotation_euler = (
        (-xyz([math.cos(-2.51), math.tan(0.66), math.sin(-2.51)]))
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
    # Clip solar disk in the HDR so it is counted only in the direct lamp.
    nt = sc.world.node_tree
    bg = nt.nodes["Background"]
    bg.inputs[1].default_value = 2.13
    sky = nt.nodes.new("ShaderNodeTexEnvironment")
    sky.image = b.data.images.load(str(root / "assets/r2-day.hdr"))
    rot = nt.nodes.new("ShaderNodeVectorRotate")
    rot.inputs["Angle"].default_value = math.pi - 3.14
    nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"], rot.inputs["Vector"])
    nt.links.new(rot.outputs[0], sky.inputs[0])
    clip = nt.nodes.new("ShaderNodeVectorMath")
    clip.operation = "MINIMUM"
    clip.inputs[1].default_value = (5, 5, 5)
    nt.links.new(sky.outputs[0], clip.inputs[0])
    nt.links.new(clip.outputs[0], bg.inputs[0])
    for i, v in enumerate(site["views"]):
        cam = b.data.cameras.new("Field %02d" % (i + 1))
        cam.sensor_fit = "HORIZONTAL"
        cam.sensor_width = 36
        cam.lens = v["mm"]
        cam.clip_start = 0.059
        cam.clip_end = 1600
        o = b.data.objects.new(cam.name, cam)
        sc.collection.objects.link(o)
        o.location = xyz(v["eye"])
        o.rotation_euler = (xyz(v["aim"]) - o.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = b.data.objects["Field 01"]
    b.context.view_layer.update()


if not b.data.objects.get("Field 01"):
    build()
    if os.getenv("SAVE"):
        b.ops.file.pack_all()
        b.ops.wm.save_as_mainfile(filepath=str(D / "Alpine.blend"), compress=True)
base = {o: o.matrix_world.copy() for o in b.data.collections["997 / Antonis_zks + APEX"].objects}
sc.render.use_persistent_data = True
for k in os.getenv("SHOTS", "4").split():
    i = int(k)
    v = site["views"][i - 1]
    cam = b.data.objects["Field %02d" % i]
    sc.camera = cam
    cam.location = xyz(v["eye"])
    cam.rotation_euler = (xyz(v["aim"]) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = v["mm"]
    for o in b.data.collections["04 / construction"].objects:
        if o.get("moves"):
            o.hide_render = v["open"]
    s = v["s"]
    origin = v["origin"]
    rot = v["yaw"]
    tr = (
        Matrix.Translation(xyz(origin))
        @ Matrix.Rotation(rot, 4, "Z")
        @ Matrix.Rotation(v["slope"], 4, "Y")
    )
    for o in base:
        o.matrix_world = tr @ base[o]
    dest = "b%02d" % i
    os.environ.update(
        SHOT=dest,
        VIEW="0",
        EV="-.25",
        WIDTH=os.getenv("W", "960"),
        SPP=os.getenv("SPP", "3"),
        DEPTH="3",
    )
    exec(compile((src / "expose.py").read_text(), str(src / "expose.py"), "exec"))
    subprocess.run(["bash", str(src / "finish.sh")], check=True)
    shutil.copyfile(D / (dest + ".png"), out / (dest + ".png"))
    print("Saved", dest, flush=True)
