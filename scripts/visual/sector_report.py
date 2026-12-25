"""Measure registered successive sector captures without scoring photographs."""

import json
from hashlib import sha256
import numpy as np
from PIL import Image


def read(p):
    return json.loads(p.read_text())


# Captures outside the 768-pixel sequence have different buffers and timing.
# Compare the same camera and tick across builds. Never compare adjacent
# moving frames as if their geometry were registered.
def extra_pairs(directory, stages, evaluate):
    def registered(prefix, stage, stem):
        base = directory / prefix
        env = read(base / "environment.json")
        assert env["revision"] == stages[stage]["revision"]
        record = read(base / (stem + ".json"))
        meta = record["meta"]
        meta["loadedWebP"].sort()
        return dict(
            meta=meta,
            scene=record["scene"],
            config=env["config"],
            steps=[(f["i"], f["s"], f["v"]) for f in record["samples"]],
        )

    def image(prefix, file, buffer):
        path = directory / prefix / (file + ".png")
        with Image.open(path) as im:
            assert list(im.size) == buffer
            return np.asarray(im.convert("RGB"), dtype=np.float32) / 255

    result = {"images": {}, "hd": {}, "motion": {}}
    for group, stem, old, new in [
        ("hd", "driver", [("hd", "foliage"), ("hd-lane", "lane")], "hd-road"),
        (
            "motion",
            "chase",
            [("move-initial", "foliage"), ("move-lane", "lane")],
            "move",
        ),
    ]:
        anchor = registered(new, "current", stem)
        files = (
            [stem]
            if group == "hd"
            else [f"{stem}-{i:04d}" for i, _, _ in anchor["steps"] if i >= 0]
        )
        for prefix, stage in old:
            if registered(prefix, stage, stem) != anchor:
                raise ValueError(f"Unregistered comparison {prefix} vs {new}")
            rows = result[group][prefix] = []
            for file in files:
                for folder in (prefix, new):
                    name = folder + "/" + file
                    result["images"][name] = sha256(
                        (directory / (name + ".png")).read_bytes()
                    ).hexdigest()
                rows.append(
                    evaluate(
                        *[
                            image(k, file, anchor["meta"]["buffer"])
                            for k in (prefix, new)
                        ]
                    )
                )
    return result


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
        "lane",
        "coupe",
        "current",
    ]
    env = {k: read(d / k / "environment.json") for k in stages}
    summary = {"stages": env, "shots": {}, "sources": read(d / "references.json")}
    embed = {}
    core = read(root / "scripts/visual/sector.json")
    for scene in core + read(root / "scripts/visual/endurance.json"):
        key = scene["id"]
        series = summary["shots"][key] = {}
        previous = None
        for k in stages:
            if key == "endurance" and k not in ("before", "current"):
                continue
            path = d / k / (key + ".png")
            if not path.exists() and k not in (
                "before",
                "current",
                "foliage",
                "lane",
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
    summary["extra"] = extra_pairs(d, env, evaluate)
    (d / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    )
    if html:
        write_viewer(root, html, data, embed, summary)


def write_viewer(root, html, data, embed, summary):
    d = root / "evidence" / "phase2"
    for name, digest in summary["extra"]["images"].items():
        file = d / (name + ".png")
        if sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError("Recompute metrics for " + name)
        embed[name] = data(file)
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
