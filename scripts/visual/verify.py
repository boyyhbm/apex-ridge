"""Integrity checks for the retained visual acceptance evidence. Run at repo root."""

from pathlib import Path
from PIL import Image
from hashlib import sha256
import re
import json


def read(name):
    return json.loads(Path(name).read_text())


status = read("ACCEPTANCE_STATUS.json")
stages = ["before", "after", "seams", "final", "woodland"]
scenes = read("scripts/visual/scenes.json")
for stage in stages:
    directory = Path("evidence") / stage
    env = read(directory / "environment.json")
    assert env["three"] == "180"
    if stage == "before":
        assert env["revision"] == status["productionRevision"]
    if stage == stages[-1]:
        assert env["revision"] == status["matrixRevision"]
    for scene in scenes:
        base = directory / scene["id"]
        with Image.open(base.with_suffix(".png")) as im:
            assert im.size == (640, 360)
            im.verify()
        record = read(base.with_suffix(".json"))
        assert record["scene"] == scene and record["meta"]["quality"] == 2
        assert len(record["samples"]) == env["warmup"] + env["frames"]
        sample = record["samples"][-1]
        assert sample["calls"] > 0 and sample["triangles"] > 0

hd = Path("evidence/hd")
assert read(hd / "environment.json")["revision"] == status["matrixRevision"]
for name in ["close", "cockpit"]:
    item = read(hd / (name + ".json"))
    assert item["meta"]["buffer"] == [1920, 1080]
    assert item["meta"]["quality"] == 2
    assert item["scene"] == next(s for s in scenes if s["id"] == name)
    with Image.open(hd / (name + ".png")) as im:
        assert im.size == (1920, 1080)
        im.verify()

assert read("evidence/hd-joints/environment.json")["revision"] == status["gameRevision"]
assert (
    read("evidence/hd-joints/close.json")["meta"]
    == read("evidence/hd/close.json")["meta"]
)
with Image.open("evidence/hd-joints/close.png") as im:
    assert im.size == (1920, 1080)
    im.verify()
for name in (
    "BASELINE_AUDIT",
    "ENGINE_ARCHITECTURE",
    "RENDERING_PIPELINE",
    "ASSET_INVENTORY",
    "VISUAL_GAP_ANALYSIS",
    "PERFORMANCE_BENCHMARKS",
    "VISUAL_REGRESSION_REPORT",
    "KNOWN_LIMITATIONS",
    "NEXT_ACTIONS",
):
    for link in re.findall(r"\]\(([^)]+)\)", Path(name + ".md").read_text()):
        if not link.startswith(("http", "mailto")):
            assert Path(link.split("#")[0]).exists(), (name, link)
assert len(status["visualCriteria"]) == 14
for criterion in [
    *status["visualCriteria"].values(),
    *status["technicalCriteria"].values(),
]:
    assert criterion["reason"]
    for f in criterion["evidence"]:
        assert Path(f).is_file(), f
if status["status"] == "PASS":
    assert status["independentReview"]
    assert all(
        c["score"] >= status["minimumScoreEach"] and c["status"] == "PASS"
        for c in status["visualCriteria"].values()
    )
    assert all(c["status"] == "PASS" for c in status["technicalCriteria"].values())
summary = read("evidence/visual.json")
assert set(summary) == {s["id"] for s in scenes}
for key, metrics in summary.items():
    assert "current" in metrics and "canopy" in metrics
    for m in metrics.values():
        assert -1 <= m["ssim"] <= 1 and (m["lpips"] is None or m["lpips"] >= 0), key
assets = read("evidence/assets-final.json")
assert set(assets) == {p.name for p in Path("assets").iterdir() if p.is_file()}
for name, info in assets.items():
    assert sha256(Path("assets", name).read_bytes()).hexdigest() == info["sha256"]
print(
    "Verified",
    len(scenes) * len(stages),
    "PNGs with frame data, plus three 1080p captures,",
    len(assets),
    "assets, documents and criterion links.",
)
