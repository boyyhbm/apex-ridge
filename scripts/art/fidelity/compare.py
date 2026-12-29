"""Diagnostic pixel deltas for the two aligned renders. No quality rating."""

from pathlib import Path
import numpy as np
from PIL import Image
from hashlib import sha256
import struct, json, sys

d = Path(sys.argv[1])


def read(k):
    with Image.open(d / (k + ".png")) as im:
        assert im.size == (1920, 1080) and im.format == "PNG"
        return np.asarray(im.convert("RGB"), dtype=np.float32)


b = read("cycles")
c = read("webgl")


def luma(x):
    return x @ np.array([0.2126, 0.7152, 0.0722], dtype="f")


def stats(roi):
    a, bx, y, z = roi
    offline, live = b[bx:z, a:y], c[bx:z, a:y]
    delta = luma(live) - luma(offline)
    return dict(
        region=roi,
        meanLumaCycles=round(float(luma(offline).mean()), 2),
        meanLumaWebGL=round(float(luma(live).mean()), 2),
        meanAbsLumaDifference=round(float(abs(delta).mean()), 2),
    )


def triangles(f):
    with open(f, "rb") as glb:
        glb.seek(12)
        g = json.loads(glb.read(struct.unpack("<II", glb.read(8))[0]))
        assert "EXT_meshopt_compression" in g["extensionsUsed"]
        return sum(
            g["accessors"][p["indices"]]["count"] // 3 for m in g["meshes"] for p in m["primitives"]
        )


summary = {
    "definition": "Mean Rec.709-weighted sRGB codes, range 0-255. WebGL and Cycles masks are identical x0 y0 x1 y1 pixel rectangles. No photographic similarity score.",
    "pose": json.loads((d / "camera.json").read_text()),
    "images": {
        name: stats(rect)
        for name, rect in {
            "full": (0, 0, 1920, 1080),
            "door": (952, 660, 1230, 790),
            "windscreen": (778, 518, 895, 610),
            "frontWheel": (530, 715, 788, 931),
            "bench": (460, 322, 843, 550),
            "underSill": (957, 881, 1198, 924),
            "floor": (896, 985, 1555, 1064),
        }.items()
    },
    "triangles": {p.stem: triangles(p) for p in sorted(d.glob("*.glb"))},
    "files": {
        p.relative_to(d).as_posix(): {
            "bytes": p.stat().st_size,
            "sha256": sha256(p.read_bytes()).hexdigest(),
        }
        for p in sorted(d.rglob("*"))
        if p.is_file()
    },
}


# Pixel correspondence is useful only between matching Blender and WebGL cameras.
# Keep the requested photo external. No image content or embedding is derived from it.
def pair(k):
    def get(mark):
        with Image.open(d / "views" / (mark + k + ".png")) as im:
            return np.asarray(im.convert("RGB"), dtype=np.float32)

    left, right = get("b"), get("c")
    assert left.shape == right.shape
    return dict(
        width=left.shape[1],
        height=left.shape[0],
        meanAbsoluteLumaDelta=round(float(np.abs(luma(left) - luma(right)).mean()), 2),
        medianCycles=round(float(np.median(luma(left))), 2),
        medianWebGL=round(float(np.median(luma(right))), 2),
    )


summary["pairs"] = {
    k: pair(k) for k in [f"{i:02}" for i in range(1, 13)] + ["-cloud", "-evening", "-studio"]
}
assert summary["images"]["full"]["meanAbsLumaDifference"] > 0.5, "Unexpected identical captures"
print(json.dumps(summary, indent=2))
