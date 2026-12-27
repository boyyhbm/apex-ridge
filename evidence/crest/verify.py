"""Cross-check the crest comparison and published 1.5.4. Run from repository root."""

import json
from pathlib import Path
from PIL import Image, ImageChops

d = Path(__file__).parent


def read(p):
    return json.loads((d / p).read_text())


def compare(old, new, name, size):
    key = f"/{name}"
    a, b = [read(folder + key + ".json") for folder in (old, new)]
    assert a["scene"] == b["scene"]
    for k in (
        "eye",
        "quaternion",
        "s",
        "x",
        "v",
        "gear",
        "time",
        "fov",
        "near",
        "far",
        "wet",
        "sunset",
        "quality",
        "buffer",
        "exposure",
        "damage",
        "plain",
        "sun",
        "sunDirection",
    ):
        assert a["meta"][k] == b["meta"][k], (k, name, old, new)
    first, second = [
        Image.open(d / (folder + key + ".png")).convert("RGB") for folder in (old, new)
    ]
    assert first.size == second.size == size == tuple(b["meta"]["buffer"])
    delta = ImageChops.difference(first, second)
    changed = delta.getbbox()
    if name == "summit" and new in ["final", "tall", "trim", "coverage"]:
        assert changed, (old, new)
    return dict(
        view=name,
        variant=new,
        changed=changed,
        **{k: b["samples"][0][k] for k in ["calls", "triangles", "syncMs"]},
    )


if __name__ == "__main__":
    release = read("release.json")
    ci = read("ci.json")
    assert ci["conclusion"] == "success"
    assert (
        ci["headSha"]
        == read("final/environment.json")["revision"]
        == read("motion/environment.json")["revision"]
    )
    assert ci["headSha"] in (d / "publish.log").read_text()
    assert read("assets.json")["source"] == release["revision"]
    assert release["assets"] == {
        k: v[:12] for k, v in read("assets.json")["checked"].items()
    }
    assert set(release["assets"]) - set(
        read("../raidillon/release.json")["assets"]
    ) == {"r2-conifers.glb"}
    assert (
        read("base/environment.json")["revision"]
        == read("../raidillon/ci.json")["headSha"]
    )
    for name in ("rise", "summit", "driver"):
        for new in ("tall", "layer", "trim", "pad", "coverage"):
            print(compare("base", new, name, (1120, 630)))
        print(compare("../raidillon/final", "final", name, (1920, 1080)))
    trials = read("inputs.json")
    assert len(trials) == 24 and not any(r["impact"] for r in trials)
    for speed in [27, 36]:
        for x in [-0.8, 1.6]:
            trial = {
                r["mode"]: r for r in trials if r["x"] == x and r["speed"] == speed
            }
            assert all(t["ticks"] == 168 for t in trial.values())
            assert set(trial) == {120, 350, 620, 890, "turn", "motion"}
            assert trial[120]["peakWheel"] > trial[620]["peakWheel"]
    motion = read("motion/run.json")
    assert motion["scene"] == read("motion.json")[0]
    assert [s["tick"] for s in motion["samples"]] == list(range(0, 144, 12))
    assert motion["samples"][-1]["s"] > 1170
    assert not any(s["impact"] for s in motion["samples"])
    assert (d / "motion/run.mp4").stat().st_size > 10000
    live = read("live/run.json")
    assert (
        not live["errors"] and live["version"] == "v1.5.4 · " + release["revision"][:7]
    )
    checks = {s["label"]: s for s in live["samples"]}
    assert all(not s["error"] and not s["lost"] for s in checks.values())
    assert all(
        checks["initial"][k] == checks["legacy"][k]
        for k in ("s", "v", "x", "position", "quaternion", "fov", "time")
    )
    assert (
        checks["paused"]["input"] == "keyboard"
        and checks["paused"]["s"] > 1147
        and not checks["paused"]["playing"]
    )
    assert (
        checks["reset"]["s"] == checks["initial"]["s"] == 1146
        and checks["camera"]["cam"] == 4
    )
    print(ci["url"], len(release["assets"]), live["page"])
    trees = read("roots.json")["trees"]
    assert len(trees) == 137
    assert all(t["depth"] >= 0 and t["shadow"] and t["probe"] for t in trees)
    assert min(t["distance"] for t in trees) > 14
    assert read("pages.json")["status"] == "built"
    assert read("pages.json")["commit"] == ci["headSha"]
    for row in read("difference.json"):
        assert -1 <= row["ssim"] <= 1 and row["lpips"] >= 0
    kit = read("kit/report.json")
    assert kit["revision"] == ci["headSha"] and not kit["errors"]
    assert not kit["comparable"] and kit["acceleration"] == "software"
    assert int(read("kit/probe.json")["streams"][0]["nb_read_frames"]) > 1
