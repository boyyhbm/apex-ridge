"""Partial sky visibility at vehicle vertices. Exclude thin windows and lenses from the blockers."""

from mathutils.bvhtree import BVHTree
from mathutils import Vector
import math


def transfer_occlusion(parts):
    verts = []
    tri = []
    for o in parts:
        if not o.active_material or o.active_material.name in ["Laminated", "Optic"]:
            continue
        start = len(verts)
        verts.extend([o.matrix_world @ v.co for v in o.data.vertices])
        o.data.calc_loop_triangles()
        tri.extend([tuple(start + i for i in t.vertices) for t in o.data.loop_triangles])
    tree = BVHTree.FromPolygons(verts, tri, all_triangles=True)
    del verts, tri
    samples = [
        Vector(
            (
                math.cos(i * 2.4) * math.sqrt((i + 0.5) / 12),
                math.sin(i * 2.4) * math.sqrt((i + 0.5) / 12),
                math.sqrt(1 - (i + 0.5) / 12),
            )
        )
        for i in range(12)
    ]
    up = Vector((0, 0, 1))
    for o in parts:
        if not o.active_material or o.active_material.name in ["Laminated", "Optic"]:
            continue
        data = o.data
        ao = data.color_attributes.new(name="Incident", type="BYTE_COLOR", domain="POINT")
        data.color_attributes.active_color = ao
        normal = o.matrix_world.to_3x3().inverted_safe().transposed()
        colors = []
        for p in data.vertices:
            n = (normal @ p.normal).normalized()
            pos = o.matrix_world @ p.co + n * 0.0014
            basis = up.rotation_difference(n).to_matrix()
            value = 0
            for s in samples:
                d = tree.ray_cast(pos, basis @ s, 0.36)[3]
                if d is not None:
                    value += 1 - d / 0.36
            v = 1 - 0.78 * value / 12
            colors.extend((v, v, v, 1))
        ao.data.foreach_set("color", colors)
