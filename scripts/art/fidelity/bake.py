"""Bake diffuse illumination only. Receiver planes are temporary, outside the asset export."""

import bpy as b, sys, os
from pathlib import Path

D = Path(sys.argv[-1])
sc = b.context.scene
sc.cycles.samples = 4
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 4
sc.cycles.diffuse_bounces = 2
sc.cycles.glossy_bounces = 1
sc.render.bake.use_clear = True


def capture(n, xyz, width, height):
    factor = float(os.environ.get("DENSITY", ".75"))
    width, height = round(width * factor), round(height * factor)
    me = b.data.meshes.new(n)
    me.from_pydata(xyz, [], [(0, 1, 2, 3)])
    me.update()
    uv = me.uv_layers.new()
    for v, q in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        v.uv = q
    obj = b.data.objects.new(n, me)
    sc.collection.objects.link(obj)
    m = b.data.materials.new(n)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = 1
    p.inputs["Specular IOR Level"].default_value = 0
    p.inputs["Base Color"].default_value = (0.24, 0.24, 0.24, 1)
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    image = tex.image = b.data.images.new(n, width, height, alpha=False, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    m.node_tree.nodes.active = tex
    obj.data.materials.append(m)
    b.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    b.context.view_layer.objects.active = obj
    b.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=1)
    image.filepath_raw = str(D / (n + ".exr"))
    image.file_format = "OPEN_EXR"
    image.save()
    b.data.objects.remove(obj, do_unlink=True)


capture(
    "ground",
    [(-5.4, -7.65, 0.00025), (5.4, -7.65, 0.00025), (5.4, 4.23, 0.00025), (-5.4, 4.23, 0.00025)],
    960,
    1056,
)
capture(
    "rear", [(-5.36, 4.209, 0), (5.36, 4.209, 0), (5.36, 4.209, 4.2), (-5.36, 4.209, 4.2)], 896, 352
)
# The main receiver is under the service plates. Sample just above their
# highest fastener as well, so they don't read their own shadow.
capture(
    "plates",
    [(-1.04, -1.16, 0.016), (1.04, -1.16, 0.016), (1.04, 1.16, 0.016), (-1.04, 1.16, 0.016)],
    288,
    320,
)
# The return path is inspectable from the other side of the car.
sc.cycles.samples = 3
capture(
    "west",
    [(-5.299, -7.62, 0), (-5.299, 4.21, 0), (-5.299, 4.21, 4.2), (-5.299, -7.62, 4.2)],
    512,
    192,
)
capture(
    "south",
    [(4.44, -7.619, 0), (-5.30, -7.619, 0), (-5.30, -7.619, 4.2), (4.44, -7.619, 4.2)],
    416,
    192,
)
capture(
    "vault",
    [(-5.30, 4.21, 4.199), (4.44, 4.21, 4.199), (4.44, -7.62, 4.199), (-5.30, -7.62, 4.199)],
    480,
    576,
)
for ob in b.data.collections["997 / Antonis_zks + APEX"].objects:
    ob.hide_render = True
capture(
    "empty",
    [(-5.4, -7.65, 0.00025), (5.4, -7.65, 0.00025), (5.4, 4.23, 0.00025), (-5.4, 4.23, 0.00025)],
    512,
    564,
)
