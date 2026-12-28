"""Transcode full-frame camera evidence. No compositing, interpolation or cropping."""

from pathlib import Path
import sys, time, shutil
from PIL import Image

T = Path(sys.argv[1])
D = Path("living/proofs/v7")
D.mkdir(parents=True, exist_ok=True)


def convert(file, name, size):
    for _ in range(1200):
        if file.exists():
            try:
                with Image.open(file) as im:
                    im.load()
                    assert im.size == size
                    im.convert("RGB").save(D / (name + ".webp"), quality=92, method=4)
                    print(name, (D / (name + ".webp")).stat().st_size)
                    return
            except OSError:
                pass
        time.sleep(1)
    raise TimeoutError(file)


convert(T / "diagnostic.png", "cycles", (1280, 720))
for mode in ("A", "B", "hybrid"):
    for cam in ["03", "05"]:
        convert(T / mode / (cam + ".png"), mode + cam, (960, 540))
for job in ["before", "after"]:
    for j in range(1, 16):
        cam = f"{j:02}"
        convert(T / job / (cam + ".png"), job + cam, (1920, 1080))
