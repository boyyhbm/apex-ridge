"""Publish comparable counters. Distinguish application data and submitted passes."""

import json, os
from pathlib import Path

src = Path(os.environ["T"])
out = Path(os.environ["OUT"])
keys = ["calls", "submitted", "triangles", "buffersMiB", "texturesMiB", "cpuSubmitMs", "lod"]
report = {}
for key in "rt":
    items = json.loads((src / (key + "-views.json")).read_text())
    assert len(items) == 16
    report[key] = {n: {k: items[n][k] for k in keys} for n in sorted(items, key=int)}
    for n, v in report[key].items():
        assert v["lod"] == ("coupe" if key == "r" else "game")
        assert v["submitted"] > 0 and v["triangles"]["environment"] > 0
(out / "cost.json").write_text(json.dumps(report, indent=2))
