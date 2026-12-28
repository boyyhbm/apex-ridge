"""Blender 4.3. blender -b -t 2 -P scripts/art/living/fittings.py
Origin is bottom centre for the seat, wheel axis for the tyre, pivot for others.
Use construction sections in metres. Shared finishes are assigned in Three.
"""

from pathlib import Path
from math import sin, cos, tau
import bpy

root = Path(__file__).resolve().parents[3]
bpy.ops.wm.read_factory_settings(use_empty=True)


def part(name, verts, faces, smooth=False):
    m = bpy.data.meshes.new(name)
    # right-handed metre convention X right, Y vertical, Z towards the street
    m.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    assert not m.validate()
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(o)
    for poly in m.polygons:
        poly.use_smooth = smooth
    return o


def lathe(name, section, count=32):
    v = []
    f = []
    n = len(section)
    for i in range(count):
        a = tau * i / count
        for j, (r, h) in enumerate(section):
            v.append((sin(a) * r, h, cos(a) * r))
            k = i * n + j
            l = i * n + (j + 1) % n
            f.append((k, (k + n) % (n * count), (l + n) % (n * count), l))
    part(name, v, f, True)


def seat():
    # double curvature bucket, radiused knees and lumbar support
    profile = [
        (0.205, 0.325, 0.182),
        (0.207, 0.374, 0.231),
        (0.22, 0.403, 0.208),
        (0.218, 0.355, -0.073),
        (0.219, 0.384, -0.171),
        (0.225, 0.52, -0.193),
        (0.212, 0.676, -0.229),
        (0.168, 0.715, -0.241),
    ]
    v = []
    f = []
    for side in [0, 1]:
        for j, (w, y, z) in enumerate(profile):
            for r in [-1, 0, 1]:
                crown = r * r
                v.append(
                    (r * w, y + 0.032 * crown - 0.029 * side, z + 0.043 * crown - 0.024 * side)
                )
        for j in range(len(profile) - 1):
            for i in range(2):
                k = j * 3 + i + side * 24
                f.append((k, k + 1, k + 4, k + 3)[:: 1 - 2 * side])
    edge = [0, 1, 2, 5, 8, 11, 14, 17, 20, 23, 22, 21, 18, 15, 12, 9, 6, 3]
    for i, b in enumerate(edge):
        a = edge[i - 1]
        f.append((b, a, a + 24, b + 24))
    part("Shell", v, f, True)


seat()
lathe(
    "Slick",
    [
        (0.23, -0.145),
        (0.325, -0.147),
        (0.352, -0.122),
        (0.355, -0.109),
        (0.355, -0.06),
        (0.349, -0.057),
        (0.349, -0.051),
        (0.355, -0.048),
        (0.355, 0.048),
        (0.349, 0.051),
        (0.349, 0.057),
        (0.355, 0.06),
        (0.355, 0.111),
        (0.35, 0.124),
        (0.335, 0.144),
        (0.233, 0.147),
        (0.22, 0.141),
        (0.22, -0.142),
    ],
)
lathe(
    "FanRing",
    [(0.54, 0), (0.54, 0.081), (0.52, 0.095), (0.489, 0.095), (0.48, 0.068), (0.48, 0.014)],
)
lathe(
    "Receiver",
    [
        (0.005, -0.646),
        (0.105, -0.621),
        (0.187, -0.57),
        (0.218, -0.482),
        (0.219, 0.482),
        (0.187, 0.57),
        (0.105, 0.621),
        (0.005, 0.646),
    ],
)
lathe(
    "Bollard",
    [
        (0.001, 0),
        (0.114, 0),
        (0.114, 0.042),
        (0.081, 0.061),
        (0.081, 0.677),
        (0.064, 0.702),
        (0.025, 0.717),
        (0.001, 0.717),
    ],
    12,
)
lathe(
    "Planter",
    [
        (0.42, 0),
        (0.468, 0.085),
        (0.56, 0.51),
        (0.575, 0.55),
        (0.565, 0.59),
        (0.499, 0.59),
        (0.443, 0.105),
        (0.385, 0.044),
    ],
)
# Twisted fan blades and a slim hub, with linked copies for each roof unit.
v = []
f = []
for i in range(9):
    for j, (r, t, h) in enumerate(
        [(0.078, 0, 0.03), (0.47, 0.37, 0.025), (0.437, 0.72, 0.066), (0.084, 0.65, 0.054)]
    ):
        a = i * tau / 9 + t
        v.append((r * sin(a), h, r * cos(a)))
    f.append(tuple(range(i * 4, i * 4 + 4)))
part("Impeller", v, f)
bpy.ops.export_scene.gltf(
    filepath=str(root / "living/media/fittings.glb"),
    export_format="GLB",
    export_normals=True,
    export_yup=True,
    export_animations=False,
)
