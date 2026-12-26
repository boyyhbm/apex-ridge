"""Integrity checks for the retained visual acceptance evidence. Run at repo root."""

from pathlib import Path
from PIL import Image
from hashlib import sha256
import re
import json
import gzip


def read(name):
    return json.loads(Path(name).read_text())


# Texture loading order follows asynchronous completion. Require the same multiset.
def pose(meta):
    return {**meta, "loadedWebP": sorted(meta["loadedWebP"])}


status = read("ACCEPTANCE_STATUS.json")
stages = ["before", "after", "seams", "final", "woodland"]
scenes = read("scripts/visual/scenes.json")
for stage in stages:
    directory = Path("evidence") / stage
    env = read(directory / "environment.json")
    assert env["three"] == "180"
    if stage == "before":
        assert env["revision"] == status["phaseI"]["productionRevision"]
    if stage == stages[-1]:
        assert env["revision"] == status["phaseI"]["matrixRevision"]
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
assert read(hd / "environment.json")["revision"] == status["phaseI"]["matrixRevision"]
for name in ["close", "cockpit"]:
    item = read(hd / (name + ".json"))
    assert item["meta"]["buffer"] == [1920, 1080]
    assert item["meta"]["quality"] == 2
    assert item["scene"] == next(s for s in scenes if s["id"] == name)
    with Image.open(hd / (name + ".png")) as im:
        assert im.size == (1920, 1080)
        im.verify()

assert (
    read("evidence/hd-joints/environment.json")["revision"]
    == status["phaseI"]["gameRevision"]
)
assert (
    read("evidence/hd-joints/close.json")["meta"]
    == read("evidence/hd/close.json")["meta"]
)
with Image.open("evidence/hd-joints/close.png") as im:
    assert im.size == (1920, 1080)
    im.verify()
for name in (
    "RENDERING_2",
    "PHASE_II_AUDIT",
    "PHASE_II_RESULTS",
    "PHASE_III",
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
    *status["rendering2"]["criteria"].values(),
    *status["phaseII"]["criteria"].values(),
    *status["phaseIII"]["criteria"].values(),
    *status["visualCriteria"].values(),
    *status["technicalCriteria"].values(),
]:
    assert criterion["reason"]
    for f in criterion["evidence"]:
        assert Path(f).is_file(), f
if status["status"] == "PASS":
    assert status["independentReview"]
    assert all(c["status"] == "PASS" for c in status["phaseIII"]["criteria"].values())
    assert all(c["status"] == "PASS" for c in status["phaseII"]["criteria"].values())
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
sector = Path("evidence/phase2")
timeline = read(sector / "summary.json")
assert len(status["phaseII"]["criteria"]) == 10
assert (
    timeline["stages"]["current"]["revision"]
    == status["phaseII"]["gameRevision"]
    == status["phaseII"]["matrixRevision"]
)
assert timeline["stages"]["before"]["revision"] == status["phaseII"]["baseline"]
assert len(timeline["shots"]) == 9
retained = 0
for scene in read("scripts/visual/sector.json") + read("scripts/visual/endurance.json"):
    key = scene["id"]
    row = timeline["shots"][key]
    required = (
        ("before", "current")
        if key == "endurance"
        else ("before", "optics", "trim", "foliage", "lane", "current")
    )
    assert all(k in row for k in required)
    prev = None
    for stage, env in timeline["stages"].items():
        if stage not in row:
            continue
        path = sector / stage
        assert env == read(path / "environment.json")
        record = read(path / (key + ".json"))
        assert record["scene"] == scene
        assert record["samples"][-1] == row[stage]["sample"]
        assert row[stage]["sample"]["calls"] > 0
        assert {k: v for k, v in record["meta"].items() if k != "loadedWebP"} == row[
            "meta"
        ]
        if prev is not None:
            assert row[stage]["from"] == prev
            delta = row[stage]["delta"]
            assert -1 <= delta["ssim"] <= 1 and (
                delta["lpips"] is None or delta["lpips"] >= 0
            )
        assert (
            sha256((path / (key + ".png")).read_bytes()).hexdigest()
            == row[stage]["sha256"]
        )
        with Image.open(path / (key + ".png")) as im:
            assert list(im.size) == row["meta"]["buffer"] == [768, 432]
            im.verify()
        prev = stage
        retained += 1
for stage, key in [("hd", "foliage"), ("hd-lane", "lane"), ("hd-road", "current")]:
    base = sector / stage
    assert (
        read(base / "environment.json")["revision"]
        == timeline["stages"][key]["revision"]
    )
    with Image.open(base / "driver.png") as im:
        assert im.size == (1920, 1080)
        im.verify()
    record = read(base / "driver.json")
    assert record["meta"]["buffer"] == [1920, 1080] and record["scene"]["s"] == 885
    if key == "foliage":
        original = record["meta"]
    else:
        assert pose(original) == pose(record["meta"])
extra = timeline["extra"]
assert len(extra["images"]) == 15
for name, digest in extra["images"].items():
    assert sha256((sector / (name + ".png")).read_bytes()).hexdigest() == digest
for group, frames in [("hd", 1), ("motion", 4)]:
    assert len(extra[group]) == 2
    for values in extra[group].values():
        assert len(values) == frames
        assert all(
            -1 <= v["ssim"] <= 1 and (v["lpips"] is None or v["lpips"] >= 0)
            for v in values
        )
lap = read(sector / "lap.json")
assert (
    lap["revision"] == status["phaseII"]["gameRevision"]
    and lap["identicalSampledStates"]
)
move = read(sector / "move/chase.json")
assert (
    read(sector / "move/environment.json")["revision"]
    == status["phaseII"]["gameRevision"]
)
samples = [r for r in move["samples"] if r["i"] >= 0]
assert len(samples) >= 3 and all(a["s"] < b["s"] for a, b in zip(samples, samples[1:]))
assert len(
    {
        sha256((sector / "move" / ("chase-%04d.png" % s["i"])).read_bytes()).digest()
        for s in samples
    }
) == len(samples)
for directory, stage in [
    ("move-initial", "foliage"),
    ("move-lane", "lane"),
    ("move", "current"),
]:
    base = sector / directory
    assert (
        read(base / "environment.json")["revision"]
        == timeline["stages"][stage]["revision"]
    )
    initial = read(base / "chase.json")
    assert [(a["s"], a["v"]) for a in initial["samples"]] == [
        (a["s"], a["v"]) for a in move["samples"]
    ]
    assert pose(initial["meta"]) == pose(move["meta"])
    for i in range(len(samples)):
        with Image.open(base / f"chase-{i:04d}.png") as im:
            assert im.size == (640, 360)
            im.verify()
assert status["phaseII"]["steps"] == {
    k: v["revision"] for k, v in timeline["stages"].items()
}
kit = read(sector / "kit/report.json")
assert kit["revision"] == status["phaseII"]["gameRevision"] and not kit["errors"]
assert kit["acceleration"] == "software" and not kit["comparable"]
assert (sector / "kit/sector.webm").stat().st_size == kit["video"]["bytes"] > 0
assert int(read(sector / "kit/probe.json")["streams"][0]["nb_read_frames"]) > 1
print(
    "Sector frames", retained, "plus", len(samples), "motion frames and diagnostic WebM"
)
assets = (
    read("evidence/assets-final.json")
    | read(sector / "assets.json")
    | read("evidence/phase3/assets.json")
)
# Phase III shipped 64 files. Later Lab releases add the fascia and verge.
# Validate the old subset against its own public manifest below, and every
# local file (including additions) against the current full Pages checksums.
published = read("evidence/rendering/final/assets.json")
release = read("release.json")
current_hashes = published["checked"]
assert published["version"] == release["version"]
assert published["source"] == release["revision"] == status["gameRevision"]
assert {k: v[:12] for k, v in current_hashes.items()} == release["assets"]
assert set(current_hashes) == {p.name for p in Path("assets").iterdir() if p.is_file()}
for name, digest in current_hashes.items():
    assert sha256(Path("assets", name).read_bytes()).hexdigest() == digest, name
for name, info in assets.items():
    assert current_hashes[name] == info["sha256"], name
print(
    "Verified",
    len(scenes) * len(stages),
    "PNGs with frame data, plus three 1080p captures,",
    len(current_hashes),
    "assets, documents and criterion links.",
)

# Distinguish the published source from its bundle commit and from the two
# earlier visual audits. Never silently rebase their reference frames.
third = Path("evidence/phase3")
delivery = third / "v1.2.0"
manifest = read(delivery / "release.json")
public = read(delivery / "assets2.json")
assert public["version"] == manifest["version"] == "1.2.0"
assert public["source"] == manifest["revision"]
assert public["site"] == status["phaseIII"]["site"]
assert (
    "985a27349d0e744b543dbfa7d26439f28e8c7c39"
    in (delivery / "publish2.log").read_text()
)
assert len(public["checked"]) == 64
assert public["checked"] == {k: v["sha256"] for k, v in assets.items()}
assert {k: v[:12] for k, v in public["checked"].items()} == manifest["assets"]
drive = read(delivery / "public2/drive.json")
assert drive["url"] == public["site"] and not drive["errors"]
assert drive["version"] == "v" + manifest["version"] + " · " + public["source"][:7]
assert all(
    drive["peaks"][key] > 0
    for key in ["road_angle_deg", "rawGas", "rawBrake", "brake_force_n"]
)
assert read(third / "current/environment.json")["revision"] == status["matrixRevision"]
comparison = read(third / "comparison.json")
assert set(comparison) == {"showers", "driver", "porsche", "rain", "endurance"}
for key, data in comparison.items():
    assert len(data["stages"]) >= 2
    for stage in data["stages"]:
        path = Path(stage["file"])
        assert (
            path.stem == key
            and sha256(path.read_bytes()).hexdigest() == stage["sha256"]
        )
moving = read(third / "move/chase.json")
assert [(a["s"], a["v"]) for a in moving["samples"]] == [
    (a["s"], a["v"]) for a in move["samples"]
]
for s in samples:
    with Image.open(third / "move" / ("chase-%04d.png" % s["i"])) as im:
        assert im.size == (640, 360)
        im.verify()

with gzip.open(third / "driving.json.gz") as f:
    drives = json.load(f)
assert len(drives) == 120 and not any(d["impact"] for d in drives)
names = {d["name"] for d in drives}
assert len(names) == 10
for name in names:
    for kind in ("keyboard", "gamepad", "wheel"):
        runs = [d for d in drives if d["name"] == name and d["kind"] == kind]
        assert {d["fps"] for d in runs} == {30, 60, 120, 144}
        assert len({(d["v"], d["s"], d["x"], d["yaw"]) for d in runs}) == 1
assert read(third / "events.json")["identical"]
print(
    "Phase III: five registered pairs, motion, 120 drives, public controls and asset digests"
)


# The QA archive often advances beyond the last stable game. Check the
# matching publication record rather than claiming the lab is live.
version = status["phaseIII"]["version"]
current = third / ("v" + version)
shipped = read(current / "release.json")
assert shipped["revision"] == status["phaseIII"].get("gameRevision",status["gameRevision"]) and shipped["version"] == version
assert (
    status["phaseIII"].get("productionRevision",status["productionRevision"])
    in (
        current / ("publish2.log" if current == delivery else "publish.log")
    ).read_text()
)
if current != delivery:
    checks = read(current / "assets.json")
    assert checks["checked"] == public["checked"]
    assert checks["version"] == version and checks["source"] == shipped["revision"]
    touch = read(current / "touch/practice-touch.json")
    assert not touch["errors"] and touch["wet"] and touch["preferencesPreserved"]
    assert touch["url"].startswith(public["site"])
    assert touch["version"] == "v" + version + " · " + shipped["revision"][:7]
