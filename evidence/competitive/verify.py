"""Recheck the paired cockpit evidence. Run at the repository root."""
import gzip
import json
from hashlib import sha256
from pathlib import Path
import subprocess
from PIL import Image

root = Path(__file__).parent
def read(file):
    return json.loads((root / file).read_bytes())

status = json.loads(Path("ACCEPTANCE_STATUS.json").read_bytes())
latest = status["competitive"]
for item in latest["criteria"].values():
    for path in item["evidence"]:
        assert Path(path).is_file(), path

for suffix, folder in (("", "touch"),("2","touch2")):
    ci = read("ci" + suffix + ".json")
    release = read("release" + suffix + ".json")
    assets = read("assets" + suffix + ".json")
    log = (root / ("publish" + suffix + ".log")).read_text()
    assert ci["headSha"] in log and ci["conclusion"] == "success"
    assert assets["source"] == release["revision"]
    assert assets["version"] == release["version"]
    assert release["game"] in log and release["style"] in log
    assert {k:v[:12] for k,v in assets["checked"].items()} == release["assets"]
    live = read(folder+"/practice-touch.json")
    assert live["revision"] == ci["headSha"]
    assert live["version"] == "v" + release["version"] + " · " + release["revision"][:7]
    assert not live["errors"] and live["preferencesPreserved"]
assert status["gameRevision"] == release["revision"]
assert status["productionRevision"] == ci["headSha"]
assert read("hd3/environment.json")["revision"] == ci["headSha"]
assert read("approved/environment.json")["revision"] == ci["headSha"]
assert read("hd3/environment.json")["software"]
for path in root.glob("*/*.png"):
    with Image.open(path) as im:
        if path.parent.name.startswith("hd"):
            assert im.size == (1920,1080)
        im.verify()

def drive(folder):
    run=read(folder+"/run.json")
    return [(v["i"],v["s"],v["v"]) for v in run["samples"] if v["i"]>=0]
before, after = drive("motion0"), drive("motion1")
assert before == after and len(before) == read("paired.json")["matchedFrames"] == 48
assert drive("approved") == drive("hotel") == before[:1]
for scene in ["driver","showers"]:
    reference = Path("evidence/phase3/hd/driver.json" if scene=="driver" else "evidence/phase3/v1.2.1/hd/showers.json")
    base = json.loads(reference.read_bytes())
    capture = read("hd/"+scene+".json")
    for key in ["s","v","x","wet","sunset","quality","camera","model","plain","time"]:
        assert base["meta"][key]==capture["meta"][key],key
for key in ["s","v","x","eye","quaternion","fov","camera","plain","time"]:
    assert read("hd/driver.json")["meta"][key] == read("hd3/driver.json")["meta"][key]
with gzip.open(root/"driving.json.gz") as f, gzip.open("evidence/phase3/v1.2.1/driving.json.gz") as g:
    data=f.read()
    assert data == g.read() and len(json.loads(data)) == 120
    assert sha256(data).hexdigest()==read("paired.json")["drivingUncompressedSHA256"]
for path in [root/"compare.mp4",root/"motion0/drive.mp4",root/"motion1/drive.mp4"]:
    raw=subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(path)])
    stream, = json.loads(raw)["streams"]
    assert stream["codec_type"]=="video" and stream["avg_frame_rate"]=="24/1"
    assert stream["nb_frames"]=="48" and stream["height"]==360
print("Validated Pages records, paired images, matched motion and telemetry.")
