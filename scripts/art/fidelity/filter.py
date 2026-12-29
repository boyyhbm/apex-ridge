# Remove Monte Carlo noise only from the linear irradiance data. Encode
# RGB as log2(1 + 8 L)/9 for WebGL. No display transform in this path.
from pathlib import Path
import numpy as np
from PIL import Image
import OpenEXR, sys, subprocess

D = Path(sys.argv[1])
for k in ["ground", "rear", "plates", "west", "south", "vault", "empty"]:
    px = next(iter(OpenEXR.File(str(D / (k + ".exr"))).channels().values())).pixels[:, :, :3]
    h, w = px.shape[:2]
    print(k, w, h, np.percentile(px, [0, 10, 50, 90, 99, 100]))
    raw = D / (k + ".pfm")
    filtered = D / (k + ".denoised.pfm")
    with raw.open("wb") as f:
        f.write(f"PF\n{w} {h}\n-1.0\n".encode())
        np.flipud(px).astype("<f4").tofile(f)
    subprocess.run(
        [sys.argv[2], "-f", "RTLightmap", "--hdr", str(raw), "--threads", "2", "-o", str(filtered)],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    v = np.fromfile(filtered, dtype="<f4", offset=filtered.stat().st_size - w * h * 12).reshape(
        (h, w, 3)
    )[::-1]
    Image.fromarray(
        (np.clip(np.log2(1 + 8 * np.maximum(v, 0)) / 9, 0, 1) * 255 + 0.5).astype("uint8")
    ).save(D / "lab" / (k + ".png"))
