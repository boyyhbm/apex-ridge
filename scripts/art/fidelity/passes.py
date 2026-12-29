"""Visualize EXR passes without grading the final composite."""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import OpenEXR, sys

d = Path(sys.argv[1])
c = OpenEXR.File(str(d / "b-passes.exr")).channels()
print(list(c))


def read(key):
    k = "ViewLayer." + key
    # Blender writes scalar VALUE AOVs as one .X channel, vectors as .X/.Y/.Z.
    if k not in c and k + ".X" in c and k + ".Y" not in c:
        k += ".X"
    if k not in c:
        return np.stack([c[k + "." + i].pixels for i in "XYZ"], axis=-1)
    a = c[k].pixels
    if a.ndim == 2:
        return np.repeat(a[..., None], 3, 2)
    return a[:, :, :3]


def preview(a):
    # Fixed scene-linear 18% midtone. Bright sources roll off for inspection only.
    a = np.maximum(a, 0)
    return (a / (1 + a)) ** (1 / 2.2)


spec = read("GlossCol")
images = [
    ("Direct diffuse", preview(read("DiffDir") * read("DiffCol"))),
    ("Indirect diffuse", preview(read("DiffInd") * read("DiffCol"))),
    ("Direct specular", preview(read("GlossDir") * spec)),
    ("Indirect specular", preview(read("GlossInd") * spec)),
    ("Albedo / denoiser", np.maximum(0, read("Denoising Albedo")) ** (1 / 2.2)),
    ("Normals / world", 0.5 + 0.5 * read("Normal")),
    ("Roughness", read("Rough")),
    ("Ambient occlusion", read("AO")),
    ("Specular sum", preview((read("GlossDir") + read("GlossInd")) * spec)),
    ("Final / AgX", None),
]
w, h = 640, 360
tile = Image.new("RGB", (w * 2, 5 * (h + 42)), "#101416")
draw = ImageDraw.Draw(tile)
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 20)
for i, (label, a) in enumerate(images):
    im = (
        Image.open(d / "b-passes.png")
        if a is None
        else Image.fromarray((255 * np.clip(a, 0, 1) + 0.5).astype("uint8"))
    )
    x, y = (i % 2) * w, (i // 2) * (h + 42)
    tile.paste(im.resize((w, h)), (x, y))
    draw.text((x + 14, y + h + 8), label, font=font, fill="#f4f4f2")
tile.save(d / "lab" / "passes.png")
