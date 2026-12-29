"""Remove Monte Carlo variance from the empty-room reflection probe, in linear light.
Wrap the azimuth before filtering. Keep the fixture highlights in floating point.
"""

from pathlib import Path
import numpy as np
import bpy
import sys
import subprocess

d = Path(sys.argv[-2])
src = bpy.data.images.load(str(d / "lab/room.hdr"))
w, h = src.size
rgba = np.empty(w * h * 4, np.float32)
src.pixels.foreach_get(rgba)
rgba = rgba.reshape(h, w, 4)
rgb = rgba[:, :, :3]
pad = 64
data = np.pad(rgb, ((0, 0), (pad, pad), (0, 0)), mode="wrap")
path = d / "probe.pfm"
clean = d / "probe-clean.pfm"
with path.open("wb") as f:
    f.write(f"PF\n{w+pad*2} {h}\n-1.0\n".encode())
    data.tofile(f)
subprocess.run([sys.argv[-1], "--hdr", str(path), "-o", str(clean), "--threads", "2"], check=True)
out = np.fromfile(clean, dtype="<f4", offset=clean.stat().st_size - data.nbytes).reshape(data.shape)
filtered = out[:, pad:-pad, :]
print("linear mean / peak before", rgb.mean(), rgb.max(), "after", filtered.mean(), filtered.max())
assert np.isfinite(filtered).all() and 0.91 < filtered.mean() / rgb.mean() < 1.09
rgb[:] = filtered
src.pixels.foreach_set(rgba.ravel())
src.filepath_raw = str(d / "filtered.hdr")
src.file_format = "HDR"
src.save()
