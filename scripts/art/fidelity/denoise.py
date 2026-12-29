"""Supply linear Cycles radiance, albedo and normal passes to Intel OIDN."""

import sys, subprocess
from pathlib import Path
import numpy as np
import OpenEXR

src = Path(sys.argv[1])
c = OpenEXR.File(str(src)).channels()


def chan(k):
    return c["ViewLayer." + k].pixels


rgb = chan("Combined")[:, :, :3]
albedo = chan("Denoising Albedo")[:, :, :3]
normal = np.stack([chan("Denoising Normal." + k) for k in "XYZ"], axis=-1)
h, w = rgb.shape[:2]
args = [sys.argv[2], "--threads", "2"]
for key, p in [("hdr", rgb), ("alb", albedo), ("nrm", normal)]:
    f = src.with_suffix("." + key + ".pfm")
    with f.open("wb") as fp:
        fp.write(f"PF\n{w} {h}\n-1.0\n".encode())
        np.flipud(p).astype("<f4").tofile(fp)
    args += ["--" + key, str(f)]
out = src.with_suffix(".clean.pfm")
subprocess.run(args + ["-o", str(out)], check=True)
pixels = np.fromfile(out, dtype="<f4", offset=out.stat().st_size - w * h * 12).reshape((h, w, 3))
OpenEXR.File({}, {"RGB": np.ascontiguousarray(pixels[::-1])}).write(
    str(src.with_suffix(".linear.exr"))
)
