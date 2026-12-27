"""Measure registered game frames only. SqueezeNet v0.1 and Gaussian luminance SSIM."""

from pathlib import Path
import json
import numpy as np
from scipy.ndimage import gaussian_filter
import lpips
import torch
from PIL import Image
from verify import compare

torch.set_num_threads(1)
network = lpips.LPIPS(net="squeeze", verbose=False).eval()
base = Path(__file__).parent


def open_frame(folder, name):
    return (
        np.asarray(
            Image.open(base / folder / (name + ".png")).convert("RGB"), dtype=np.float32
        )
        / 255
    )


def tensor(a):
    return torch.from_numpy(a).permute(2, 0, 1).unsqueeze(0) * 2 - 1


def smooth(a):
    return gaussian_filter(a, sigma=1.5, radius=5, mode="reflect")


def diff(name):
    old, new = "../raidillon/final", "final"
    result = compare(old, new, name, (1920, 1080))
    a, b = [open_frame(f, name) for f in (old, new)]
    y, z = (x @ np.array([0.2126, 0.7152, 0.0722]) for x in (a, b))
    u, v = smooth(y), smooth(z)
    c, d = 0.01**2, 0.03**2
    sim = ((2 * u * v + c) * (2 * (smooth(y * z) - u * v) + d)) / (
        (u * u + v * v + c) * (smooth(y * y) + smooth(z * z) - u * u - v * v + d)
    )
    with torch.inference_mode():
        distance = network(tensor(a), tensor(b)).item()
    result.update(ssim=float(sim[5:-5, 5:-5].mean()), lpips=distance)
    return result


print(json.dumps([diff(k) for k in ("rise", "summit", "driver")], indent=2))
