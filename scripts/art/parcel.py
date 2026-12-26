"""Original driver-side dash tooling. Run from repo root with Blender 4.3
blender -b --factory-startup --python-exit-code 1 -P scripts/art/parcel.py

Metres in the chassis mounting frame. Sections are fitted by eye to the
unbranded 992 layout, not CAD. UV coordinates are in metres before tiling.
"""

import bpy
from math import sin, cos, pi, exp, sqrt, copysign
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
bins = {}


def patch(name, n, rows, place, front=(0, 0, 1)):
    """Loft with arclength UVs. Reorient strips where needed for the AO bake."""
    pts, faces, uv = bins.setdefault(name, ([], [], []))
    a = len(pts)
    for i in range(n + 1):
        for j, section in enumerate(rows):
            p = Vector(place(i / n, *section))
            u = uv[-len(rows)][0] + (p - pts[-len(rows)]).length if i else 0
            v = uv[-1][1] + (p - pts[-1]).length if j else 0
            if i and j:
                k = len(pts)
                faces.append((k - len(rows) - 1, k - 1, k, k - len(rows)))
            pts.append(p)
            uv.append((u, v))
    face = faces[-n * len(rows) // 2]
    b, c, d, _ = face
    if (pts[c] - pts[b]).cross(pts[d] - pts[b]).dot(Vector(front)) < 0:
        faces[-n * (len(rows) - 1) :] = [f[::-1] for f in faces[-n * (len(rows) - 1) :]]


def dash(x, z, y, blend):
    # Skin rises continuously from the glass to the analogue dial. The upper
    # pad wraps around the displays, then dives into the passenger return.
    r = min(1.0, abs(x) / 0.224)
    lift = (0.102 - 0.045 * r * r - 0.016 * r**8) * exp(-((x / 0.235) ** 22))
    end = max(0, abs(x - 0.308) - 0.59) / 0.19
    return (
        x,
        y + blend * lift - 0.019 * end**2,
        z - blend * (0.024 * exp(-((x / 0.26) ** 12)) + 0.045 * end**2),
    )


section = [
    (-1.122, -0.199, 0),
    (-1.04, -0.16, 0),
    (-0.98, -0.145, 0),
    (-0.927, -0.14, 0.02),
    (-0.89, -0.141, 0.07),
    (-0.853, -0.142, 0.16),
    (-0.812, -0.141, 0.29),
    (-0.763, -0.138, 0.5),
    (-0.708, -0.139, 0.74),
    (-0.642, -0.144, 0.91),
    (-0.61, -0.146, 0.965),
    (-0.568, -0.148, 1),
    (-0.556, -0.149, 1),
    (-0.55, -0.152, 1),
    (-0.547, -0.156, 1),
    (-0.546, -0.16, 1),
    (-0.546, -0.166, 1),
    (-0.547, -0.17, 1),
    (-0.551, -0.173, 1),
    (-0.568, -0.175, 1),
    (-0.579, -0.183, 1),
    (-0.581, -0.191, 1),
    (-0.592, -0.194, 0.82),
    (-0.608, -0.203, 0.05),
]
patch("Mantle", 240, section, lambda t, *s: dash(-0.461 + 1.53 * t, *s), (0, 1, 1))


# Rolled piping, welt and lockstitch, aligned to the section tangent.
def seam(t, h, d):
    return dash(-0.46 + 1.526 * t, -0.5458 + d, -0.161 + h, 1)


patch(
    "Welt",
    210,
    [
        (-0.001, -0.001),
        (-0.0006, 0.00055),
        (0, 0.001),
        (0.0006, 0.00055),
        (0.001, -0.001),
    ],
    seam,
)
for k in range(188):
    for line in [-0.0034, 0.0034]:
        patch(
            "Thread",
            2,
            [(-0.00038, -0.00015), (0, 0.00045), (0.00038, -0.00015)],
            lambda t, h, d: seam(
                (k + 0.16 + 0.68 * t) / 188,
                line + h + 0.00017 * t,
                d + 0.00018 * sin(t * pi),
            ),
        )


# Base of the chronometer rises out of the defroster shelf. Concentric
# superellipses progressively change the cross section from foot to neck.
def rounded(a, n):
    return copysign(abs(a) ** (2 / n), a)


def pod(t, w, d, h):
    return (
        0.344 + w * rounded(cos(2 * pi * t), 3.2),
        h,
        -0.89 + d * rounded(sin(2 * pi * t), 3.2),
    )


patch(
    "Mantle",
    72,
    [
        (0.099, 0.125, -0.154),
        (0.092, 0.115, -0.143),
        (0.082, 0.106, -0.139),
        (0.066, 0.096, -0.131),
        (0.058, 0.093, -0.126),
        (0.054, 0.09, -0.116),
        (0.050, 0.087, -0.101),
        (0.046, 0.081, -0.094),
        (0.037, 0.063, -0.093),
    ],
    pod,
    (0, 1, 0),
)
# Split demister grille around the chronometer. Frame, sunken mesh and ribs.
for x, w in [(-0.343, 0.088), (0.106, 0.098), (0.64, 0.15)]:

    def slot(t, k, y):
        return (
            x + (w + k) * rounded(cos(2 * pi * t), 5),
            y,
            -0.968 + (0.029 + k) * rounded(sin(2 * pi * t), 5),
        )

    patch(
        "Graphite",
        60,
        [
            (0.006, -0.149),
            (0.005, -0.14),
            (0.003, -0.138),
            (0, -0.1385),
            (-0.001, -0.14),
            (-0.002, -0.141),
        ],
        slot,
        (0, 1, 0),
    )
    patch(
        "Well", 60, [(-0.001, -0.14), (-0.015, -0.14), (-0.028, -0.14)], slot, (0, 1, 0)
    )
    for k in range(-int(w / 0.006) + 2, int(w / 0.006) - 1):
        patch(
            "Graphite",
            2,
            [(-0.001, -0.14), (0, -0.1388), (0.001, -0.14)],
            lambda t, dx, y: (x + k * 0.006 + dx + 0.002 * t, y, -0.996 + 0.056 * t),
            (0, 1, 0),
        )

# Sculpted outboard HVAC outlets. Recessed wall and throat, milled surround,
# individual cambered vanes, brushed thumb paddle. No screen-space inserts.
for side, cx in [(-1, -0.334), (1, 0.949)]:

    def outlet(t, delta, z):
        a = t * 2 * pi
        y = (0.038 + delta) * rounded(sin(a), 7)
        x = (0.080 + delta) * rounded(cos(a), 7) * (1 - 0.9 * y)
        return (cx + x - 0.29 * side * y, -0.223 + y, z - side * x * 0.18)

    patch(
        "Graphite",
        72,
        [
            (0.01, -0.562),
            (0.009, -0.535),
            (0.007, -0.525),
            (0.005, -0.521),
            (0.002, -0.519),
            (-0.001, -0.519),
            (-0.003, -0.521),
            (-0.004, -0.529),
        ],
        outlet,
    )
    patch(
        "Nickel",
        72,
        [(0.003, -0.52), (0.002, -0.5186), (0.0008, -0.5188), (0, -0.52)],
        outlet,
    )
    patch(
        "Well",
        72,
        [(-0.003, -0.528), (-0.006, -0.544), (-0.017, -0.546), (-0.037, -0.547)],
        outlet,
    )
    for i in range(5):
        h = 0.0123 * (i - 2)

        def vane(t, dh, z):
            x = (t - 0.5) * 0.148 - 0.29 * side * h
            return cx + x, -0.223 + h + dh, z - side * 0.18 * x - 0.002 * (t - 0.5) ** 2

        patch(
            "Graphite",
            16,
            [
                (-0.004, -0.541),
                (-0.001, -0.524),
                (0, -0.523),
                (0.001, -0.524),
                (0.003, -0.541),
            ],
            vane,
        )
        if i == 2:
            patch(
                "Nickel",
                12,
                [
                    (-0.004, -0.528),
                    (-0.003, -0.515),
                    (-0.001, -0.513),
                    (0.002, -0.514),
                    (0.004, -0.528),
                ],
                lambda t, h, z: vane(0.376 + 0.248 * t, h, z),
            )


# Padded door shoulders and satin inlay follow the left belt line.
def belt(t, x, h):
    return (
        -0.466 + x - 0.018 * (2 * t - 1) ** 2,
        -0.146 + h + 0.036 * t,
        -0.884 + 0.793 * t,
    )


patch(
    "Mantle",
    64,
    [
        (-0.04, -0.025),
        (-0.024, 0.006),
        (-0.01, 0.012),
        (0.011, 0.013),
        (0.024, 0.009),
        (0.031, 0.001),
        (0.032, -0.004),
        (0.03, -0.011),
        (0.021, -0.022),
    ],
    belt,
    (1, 1, 0),
)
patch(
    "Nickel",
    64,
    [(0.02, -0.018), (0.027, -0.02), (0.028, -0.023), (0.026, -0.028), (0.01, -0.036)],
    belt,
    (1, 0, 0),
)
patch(
    "Inlay",
    64,
    [(0.018, -0.028), (0.022, -0.042), (0.023, -0.082), (0.018, -0.086)],
    belt,
    (1, 0, 0),
)

# Two shaped fillers rather than an open seam beneath the mantle.
for x0, x1 in [(-0.463, -0.217), (0.218, 1.072)]:

    def cheek(t, z, y):
        x = x0 + (x1 - x0) * t
        d = max(0, abs(x - 0.308) - 0.59) / 0.19
        return (x, y - 0.019 * d * d, z - 0.027 * d * d)

    patch(
        "Graphite",
        32,
        [
            (-0.578, -0.164),
            (-0.555, -0.17),
            (-0.553, -0.186),
            (-0.554, -0.253),
            (-0.551, -0.273),
            (-0.535, -0.28),
            (-0.524, -0.285),
            (-0.521, -0.297),
            (-0.526, -0.312),
            (-0.544, -0.329),
            (-0.61, -0.424),
        ],
        cheek,
    )
    patch(
        "Nickel",
        32,
        [
            (-0.548, -0.174),
            (-0.539, -0.178),
            (-0.538, -0.18),
            (-0.542, -0.184),
            (-0.554, -0.186),
        ],
        cheek,
    )
# Blender axes, smooth normals and joint BVH for inter-part contact occlusion.
points, tris, objects = [], [], []
for name, (pts, faces, uv) in bins.items():
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in pts], [], faces)
    assert not mesh.validate(), name
    mesh.update()
    mesh.shade_smooth()
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        u, v = uv[loop.vertex_index]
        layer.data[loop.index].uv = (u, 1 - v)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    objects.append(mesh)
    mesh.calc_loop_triangles()
    tris.extend(
        [tuple(len(points) + v for v in tri.vertices) for tri in mesh.loop_triangles]
    )
    points.extend(v.co.copy() for v in mesh.vertices)

tree = BVHTree.FromPolygons(points, tris, all_triangles=True)
N = 48
disk = [
    (
        sqrt((i + 0.5) / N) * cos(i * 2.399963),
        sqrt((i + 0.5) / N) * sin(i * 2.399963),
        sqrt(1 - (i + 0.5) / N),
    )
    for i in range(N)
]
for mesh in objects:
    colors = mesh.color_attributes.new(
        name="Visibility", type="FLOAT_COLOR", domain="POINT"
    )
    for v in mesh.vertices:
        normal = v.normal
        axis = normal.orthogonal().normalized()
        cross = normal.cross(axis)
        origin = v.co + 0.00024 * normal
        hits = 0.0
        for x, y, z in disk:
            _, _, _, dist = tree.ray_cast(
                origin, axis * x + cross * y + normal * z, 0.091
            )
            if dist is not None:
                hits += (1 - dist / 0.091) ** 2
        colors.data[v.index].color = (*([1 - 0.95 * hits / N] * 3), 1)
    print(mesh.name, len(mesh.vertices), len(mesh.loop_triangles))
bpy.ops.export_scene.gltf(
    filepath=str(Path("assets/parcel.glb").resolve()),
    export_format="GLB",
    export_materials="NONE",
    export_vertex_color="ACTIVE",
    export_animations=False,
)
