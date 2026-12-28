from PIL import Image, ImageStat, ImageChops
from pathlib import Path
import math, statistics, os, json, subprocess

root = Path(os.environ["T"], "movie")
data = {}
for name, n in [("flight", 52), ("service", 46)]:
    p = root / name
    files = sorted(p.glob("*.png"))
    assert len(files) == n
    out = root / (name + ".mp4")
    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v",
                "-of",
                "json",
                "-show_entries",
                "stream=nb_frames,width,height,r_frame_rate,duration",
                str(out),
            ]
        )
    )["streams"][0]
    assert int(probe["nb_frames"]) == n
    prev = None
    d = []
    for f in files:
        a = Image.open(f).convert("L")
        if prev:
            d.append(round(ImageStat.Stat(ImageChops.difference(prev, a)).mean[0], 3))
        prev = a
    print(name, min(d), statistics.median(d), max(d))
    data[name] = {
        "encoding": probe,
        "bytes": out.stat().st_size,
        "meanLumaChanges": d,
        "quality": "Low" if name == "flight" else "Medium",
    }
Path("evidence/alpine/motion.json").write_text(json.dumps(data, indent=2) + "\n")
