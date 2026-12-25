"""Measure registered successive sector captures without scoring photographs."""

import json
from hashlib import sha256
import numpy as np
from PIL import Image


def read(p):
    return json.loads(p.read_text())


def export(root, html, evaluate, data):
    d = root / "evidence" / "phase2"
    stages = [
        "before",
        "layout",
        "detail",
        "optics",
        "sun",
        "cabin",
        "trim",
        "foliage",
        "current",
    ]
    env = {k: read(d / k / "environment.json") for k in stages}
    summary = {"stages": env, "shots": {}, "sources": read(d / "references.json")}
    embed = {}
    for scene in read(root / "scripts/visual/sector.json"):
        key = scene["id"]
        series = summary["shots"][key] = {}
        previous = None
        for k in stages:
            path = d / k / (key + ".png")
            if not path.exists() and k not in (
                "before",
                "current",
                "foliage",
                "trim",
                "optics",
            ):
                continue
            record = read(path.with_suffix(".json"))
            meta = {f: v for f, v in record["meta"].items() if f != "loadedWebP"}
            if k == "before":
                anchor = meta
            if (
                record["scene"] != scene
                or meta != anchor
                or env[k]["config"] != env["before"]["config"]
                or env[k]["viewport"] != env["before"]["viewport"]
            ):
                raise ValueError(f"Unregistered comparison {key} {k}")
            with Image.open(path) as im:
                if list(im.size) != meta["buffer"]:
                    raise ValueError(f"Buffer mismatch {key} {k}")
                current = np.asarray(im.convert("RGB"), dtype=np.float64) / 255
            if k == "before":
                series["meta"] = meta
                baseline = current
            entry = series[k] = {
                "sample": record["samples"][-1],
                "sha256": sha256(path.read_bytes()).hexdigest(),
            }
            if previous is not None:
                entry["delta"] = evaluate(previous, current)
                entry["from"] = prevStage
            if k == "current":
                entry["baseline"] = evaluate(baseline, current)
            if html:
                embed[k + "/" + key] = data(path)
            previous = current
            prevStage = k
        print(key, series["current"]["baseline"]["ssim"], flush=True)
    (d / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    )
    if html:
        write_viewer(root, html, data, embed, summary)


def write_viewer(root, html, data, embed, summary):
    d = root / "evidence" / "phase2"
    for k in ["hd", "hd-lane"]:
        embed[k + "/driver"] = data(d / k / "driver.png")
    for stage in ["move-initial", "move"]:
        for i in range(4):
            stem = f"{stage}/chase-{i:04d}"
            embed[stem] = data(d / (stem + ".png"))
    embed["cycles"] = data(d / "cycles.png")
    source = (root / "phase2.html").read_text()
    payload = json.dumps(
        dict(summary=summary, images=embed), ensure_ascii=False, allow_nan=False
    ).replace("<", "\\u003c")
    assert "<!--OFFLINE-->" in source
    html.write_text(
        source.replace(
            "<!--OFFLINE-->",
            '<script type="application/json" id="offline">' + payload + "</script>",
        )
    )


def package(root, html, data):
    # Repack the stored metrics only when the corresponding PNG files match.
    d = root / "evidence" / "phase2"
    summary = read(d / "summary.json")
    embed = {}
    for key, series in summary["shots"].items():
        for stage in summary["stages"]:
            if stage not in series:
                continue
            stem = stage + "/" + key
            path = d / (stem + ".png")
            if sha256(path.read_bytes()).hexdigest() != series[stage]["sha256"]:
                raise ValueError("Recompute metrics for " + stem)
            embed[stem] = data(path)
    write_viewer(root, html, data, embed, summary)
