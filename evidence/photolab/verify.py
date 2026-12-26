"""Run from the root after archiving a Photorealism Lab candidate."""

from pathlib import Path
import json
import struct
import hashlib

root = Path(__file__).parent


def load(file):
    return json.loads((root / file).read_bytes())


def png(file, size):
    b = (root / file).read_bytes()
    assert (
        b.startswith(b"\x89PNG\r\n\x1a\n") and struct.unpack(">II", b[16:24]) == size
    ), file


ci = load("ci.json")
release = load("release.json")
assert ci["conclusion"] == "success"
log = (root / "publish.log").read_text()
assert ci["headSha"] in log
assert release["game"] in log and release["style"] in log
assert "photolab.html " in log and "photolab.js?v=" in log
assets = load("assets.json")
assert release["revision"] == assets["source"]
assert {k: v[:12] for k, v in assets["checked"].items()} == release["assets"]
review = load("../../ACCEPTANCE_STATUS.json")["photoLab"]
assert review["status"] == "INCOMPLETE"
for item in review["criteria"].values():
    for path in item["evidence"]:
        assert Path(path).exists(), path
shots = []
for group in ["labA", "labB", "live"]:
    png(group + "/00.png", (1920, 1080))
    info = load(group + "/results.json")[0]
    assert not info["error"] and not info["contextLost"]
    assert (
        info["quality"] == 2
        and info["v"] == 60
        and info["s"] == 885
        and info["x"] == -0.48
    )
    shots.append(
        [
            info[x]
            for x in [
                "buffer",
                "eye",
                "quaternion",
                "horizontal",
                "vertical",
                "seconds",
                "exposure",
            ]
        ]
    )
assert shots[0] == shots[1] == shots[2]
assert load("check.json")["meanLiveRGBError"] < 3
channels = load("mapsB/results.json")
assert len(set(c["channel"] for c in channels)) == 11
unique = set()
for i, c in enumerate(channels):
    path = f"mapsB/{i:02d}.png"
    png(path, (640, 360))
    assert (
        not c["error"] and not c["contextLost"] and c["s"] == 885 and c["seconds"] == 5
    )
    unique.add(hashlib.sha256((root / path).read_bytes()).digest())
assert len(unique) == 11
drive = load("mapsB/drive.json")
assert drive["s"] > 885 and drive["steer"] < 0 and drive["device"] == "keyboard"
assert not drive["error"] and not drive["contextLost"]
touch = load("touch/practice-touch.json")
assert (
    touch["revision"] == ci["headSha"]
    and touch["preferencesPreserved"]
    and not touch["errors"]
)
keys = load("events.log")
assert keys["identical"] and set(r["fps"] for r in keys["results"]) == {
    30,
    60,
    120,
    144,
}
seq = []
for key in ["before", "after"]:
    env = load(key + "/environment.json")
    assert env["config"]["playbackHz"] == 12 and env["config"]["plain"]
    track = load(key + "/run.json")
    seq.append([(r["i"], r["s"], r["v"]) for r in track["samples"] if r["i"] >= 0])
assert len(seq[0]) == 24 and seq[0] == seq[1]
print(
    "Checked the release manifest, A/B and live capture, channels, input and matched motion."
)
