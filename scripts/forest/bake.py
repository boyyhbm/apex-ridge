from ctypes import CDLL, c_int, c_float, c_void_p
from scipy.ndimage import gaussian_filter
import numpy as np, json, os
from PIL import Image

draw = CDLL("./layers.so").draw
draw.argtypes = [
    c_void_p,
    c_void_p,
    c_void_p,
    c_int,
    c_void_p,
    c_float,
    c_void_p,
    c_void_p,
    c_int,
    c_int,
]


def bitmap(name):
    return Image.open(name).resize((1024, 1024)).convert("RGBA")


# A direction field in tree coordinates. Estimate the outward normals of
# groups of shoots on two scales from the actual projected GLTF depths.
normals = Image.new("RGB", (6 * 150, 6 * 250))


def direction(depth, axis):
    valid = (depth > -0.9).astype("f4")
    reduce = lambda data: data.reshape(250, 6, 150, 6).mean(axis=(1, 3))
    density = reduce(valid)
    samples = reduce(depth * valid)

    def average(sigma):
        return gaussian_filter(samples, sigma) / np.maximum(
            gaussian_filter(density, sigma), 1e-6
        )

    near = average(1.3)
    broad = average(5)
    y, x = np.mgrid[0:250, 0:150].astype("f4")
    u = (x - 74.5) / 245
    dy, dx = np.gradient(near * 155 + broad * 90)
    # A two-sided cluster contains needles at many angles. Bias the
    # outer tips upwards and retain the sign of each depth layer.
    a = 4.8 * u - 0.62 * np.tanh(dx)
    b = 0.27 + 0.18 * (1 - y / 250) + 0.64 * np.tanh(dy)
    c = 5 * near
    n = np.stack((c, b, -a) if axis else (a, b, c), axis=-1)
    n /= np.sqrt((n * n).sum(axis=-1, keepdims=True) + 0.0001)
    return Image.fromarray(np.uint8(127.5 + 127.5 * n))


atlas = Image.new("RGBA", (6 * 300, 6 * 500))
for row, (key, no) in enumerate(
    [("fir_tree_01", q) for q in range(3)]
    + [("pine_tree_01", q) for q in [1, 2]]
    + [("fir_sapling_medium", 2)]
):
    d = json.load(open(key + ".gltf"))
    data = np.memmap(key + ".bin", mode="r", dtype="uint8")

    def attr(q):
        ac = d["accessors"][q]
        off = d["bufferViews"][ac["bufferView"]]["byteOffset"]
        ct = ac["count"] * dict(SCALAR=1, VEC2=2, VEC3=3)[ac["type"]]
        return np.frombuffer(
            data,
            dtype={5123: "u2", 5125: "u4", 5126: "f4"}[ac["componentType"]],
            count=ct,
            offset=off,
        )

    prim = d["meshes"][no]["primitives"]
    h = max(d["accessors"][a["attributes"]["POSITION"]]["max"][1] for a in prim)
    for axis in [0, 1]:
        depth = np.full((3, 1500, 900), -1, dtype="f4")
        out = np.zeros((*depth.shape, 4), "u1")
        for a in prim:
            if "TEXCOORD_0" not in a["attributes"]:
                continue
            mat = d["materials"][a["material"]]["name"]
            leaf = "twig" in mat
            name = mat + "_diff_1k.jpg"
            if not os.path.exists(name):
                name = (
                    key + "_trunk_a_diff_1k.jpg"
                    if "sapling" not in key
                    else key + "_branches_diff_1k.jpg"
                )
            t = bitmap(name)
            if leaf:
                t.putalpha(bitmap(key + "-alpha").convert("L"))
            buf = np.asarray(t).copy()
            p = attr(a["attributes"]["POSITION"])
            uv = attr(a["attributes"]["TEXCOORD_0"])
            idx = attr(a["indices"]).astype("u4")
            draw(
                p.ctypes.data,
                uv.ctypes.data,
                idx.ctypes.data,
                len(idx),
                buf.ctypes.data,
                h,
                depth.ctypes.data,
                out.ctypes.data,
                axis,
                leaf,
            )
        for col in range(3):
            normals.paste(
                direction(depth[col], axis), ((3 * axis + col) * 150, row * 250)
            )
            im = Image.fromarray(out[col]).resize((300, 500), Image.Resampling.LANCZOS)
            alpha = np.array(im.getchannel("A")).astype(float)
            im.putalpha(Image.fromarray(np.uint8(255 * (alpha / 255) ** 0.65)))
            atlas.paste(im, ((3 * axis + col) * 300, row * 500))
    print(row, key, h, flush=True)
normals.save("ardennes_nor_gl.webp", quality=95, method=5)
atlas.save("ardennes.webp", quality=91, method=5)
t = bitmap("modular_chainlink_fence_wire_diff_1k.jpg")
t.putalpha(bitmap("modular_chainlink_fence-alpha").convert("L"))
t.save("mesh.webp", quality=85)


im = Image.open("ardennes.webp")
m = Image.new("RGBA", (600, 2500))
for i, j in enumerate([0, 1, 3, 4, 5]):
    for a in range(2):
        for z in range(3):
            x = 300 * (a * 3 + z)
            m.alpha_composite(
                im.crop((x, j * 500, x + 300, j * 500 + 500)), (a * 300, i * 500)
            )
m.save("ardennes-lod.webp", quality=90)
