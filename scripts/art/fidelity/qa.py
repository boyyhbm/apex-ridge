"""Structural and camera invariants for the isolated gallery prior to publication."""

import json, sys, subprocess
from pathlib import Path
from PIL import Image, ImageStat, ImageChops
from hashlib import sha256
import math

folder = Path(sys.argv[1])
rig = json.loads(Path(__file__).with_name("rig.json").read_text())
assert len(rig) == 12 and rig == json.loads((folder / "cameras.json").read_text())
assert rig[1][3] == 15 and len(set(v[0] for v in rig)) == 12
for _, eye, target, f in rig:
    assert math.dist(target, eye) > 0.36 and 15 <= f <= 70
    assert -4.84 <= eye[0] <= 4.32 and 0.12 <= eye[2] <= 3.217 and -7.35 <= eye[1] <= 2.945
for n in range(1, 13):
    d = {1: (1920, 1080), 2: (1440, 960)}.get(n, (832, 468))
    b, c = [Image.open(folder / "views" / f"{k}{n:02}.png").convert("RGB") for k in "bc"]
    assert b.size == d == c.size
    diff = sum(ImageStat.Stat(ImageChops.difference(b, c)).mean) / 3
    print(n, d, round(diff, 3))
    assert 0.1 < diff < 115
for mode in ["studio", "evening", "cloud"]:
    for k in "bc":
        im = Image.open(folder / "views" / f"{k}-{mode}.png")
        assert im.size == (640, 360)
for prev in ["cycles", "webgl"]:
    assert Image.open(folder / (prev + ".png")).size == (1920, 1080)
    assert Image.open(folder / ("before-" + prev + ".png")).size == (1920, 1080)
for k in ["day", "evening", "cloud", "studio", "sky"]:
    assert (folder / (k + ".hdr")).read_bytes().startswith(b"#?")
for name in ["garage_floor_nor_gl", "garage_floor_Rough", "garage_floor_Diffuse"]:
    assert (folder / (name + ".ktx2")).read_bytes().startswith(b"\xabKTX 20")
assert (
    len(
        {
            sha256((folder / (s + ".hdr")).read_bytes()).digest()
            for s in ["day", "cloud", "evening", "studio"]
        }
    )
    == 4
)
assert Image.open(folder / "passes.png").size == (1280, 2010)
assert Image.open(folder / "views/realtime.png").size == (1920, 1080)
assert (folder / "Bay04.blend").stat().st_size < 100 * 1024**2
print(
    subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v",
            "-show_entries",
            "stream=nb_frames,codec_name,duration,width,height",
            str(folder / "orbit.mp4"),
        ],
        text=True,
    )
)
