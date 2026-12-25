"""Measure dark outliers in fixed, registered 1080p crops of the white 911."""

from pathlib import Path
from PIL import Image
import json
import numpy as np


def load(folder):
    root = Path("evidence") / folder
    meta = json.loads((root / "close.json").read_text())["meta"]
    with Image.open(root / "close.png") as im:
        rgb = np.asarray(im.convert("RGB"), dtype=float)
    return meta, rgb @ np.array([0.2126, 0.7152, 0.0722])


first, a = load("hd")
second, b = load("hd-joints")
assert first == second and a.shape == b.shape == (1080, 1920)
report = {}
for key, box in {
    "rearDoorEdge": [660, 548, 704, 696],
    "frontDoorEdge": [865, 557, 919, 636],
    "bonnetEdge": [1390, 622, 1530, 704],
}.items():
    x, y, r, d = box

    def stats(image):
        sample = image[y:d, x:r]
        return dict(
            total=sample.size,
            below80=int((sample < 80).sum()),
            p01=float(np.percentile(sample, 1)),
        )

    report[key] = dict(xyxy=box, before=stats(a), after=stats(b))
print(json.dumps(report, indent=2))
