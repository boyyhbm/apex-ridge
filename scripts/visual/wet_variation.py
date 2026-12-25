"""Measure row-wise luminance variation in fixed wet-road regions at 768 by 432."""

import json
from pathlib import Path
from PIL import Image
import numpy as np

base = Path("evidence/phase3")
regions = {
    "rain": (336, 201, 441, 226),
    "showers": (355, 213, 418, 231),
    "endurance": (91, 184, 257, 225),
}
d = {}
for key, (left, top, right, bottom) in regions.items():
    d[key] = {"bounds": [left, top, right, bottom]}
    for stage in ["current", "saturation"]:
        path = base / stage / (key + ".png")
        assert Image.open(path).size == (768, 432)
        arr = (
            np.array(Image.open(path), dtype=np.float64)[top:bottom, left:right, :3]
            / 255
        )
        coeff = np.array([0.2126, 0.7152, 0.0722])
        light = (
            np.where(arr <= 0.04045, arr / 12.92, ((arr + 0.055) / 1.055) ** 2.4)
            @ coeff
        )
        d[key][stage] = dict(
            mean=round(float(light.mean()), 5),
            horizontalRms=round(float(np.mean(light.var(axis=1)) ** 0.5), 5),
        )
print(json.dumps(d, indent=2))
