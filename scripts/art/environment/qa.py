"""Audit the deployable directory without credentials or network access."""

from pathlib import Path
import struct, os, hashlib, json, subprocess
from PIL import Image, ImageStat

D = Path(os.environ["T"])
root = Path(os.environ["OUT"])


def gltf(path):
    raw = path.read_bytes()
    assert raw[:4] == b"glTF" and len(raw) == struct.unpack_from("<I", raw, 8)[0]
    (n,) = struct.unpack_from("<I", raw, 12)
    g = json.loads(raw[20 : 20 + n])
    assert "EXT_meshopt_compression" in g["extensionsUsed"]
    materials = [m.get("name", "") for m in g["materials"]]
    if path.name == "shell.glb":
        assert any(m.startswith("gate/") for m in materials)
    elif path.stem in tiers:
        for k in ["spin/", "hub/"]:
            assert any(m.startswith(k) for m in materials)
    return sum(
        g["accessors"][p["indices"]]["count"] // 3 for m in g["meshes"] for p in m["primitives"]
    )


tiers = ["coupe", "game", "middle", "far", "traffic"]
count = {k: gltf(root / (k + ".glb")) for k in tiers + ["shell"]}
assert all(count[a] > count[b] for a, b in zip(tiers, tiers[1:]))
out = {"triangles": count, "files": {}}
for p in sorted(root.rglob("*")):
    if not p.is_file():
        continue
    assert 0 < p.stat().st_size < 49 * 1024**2
    data = p.read_bytes()
    out["files"][p.relative_to(root).as_posix()] = {
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
    }
shots = set()
for k in "brt":
    for i in range(1, 17):
        key = f"views/{k}{i:02}.png"
        shots.add(out["files"][key]["sha256"])
        with Image.open(root / key) as im:
            assert im.size == (1920, 1080) and im.format == "PNG"
            im.draft("RGB", (480, 270))
            im.thumbnail((480, 270))
            assert min(ImageStat.Stat(im.convert("RGB")).stddev) > 4, key
            if k in "rt" and i in {1, 3, 4, 5, 14, 15, 16}:
                # The garage threshold regression affected only the car.
                # Whole-frame luminance checks missed a black vehicle.
                rgb = im.convert("RGB")
                pixels = (
                    rgb.get_flattened_data()
                    if hasattr(rgb, "get_flattened_data")
                    else rgb.getdata()
                )
                blue = sum(b > 45 and b > 1.8 * r and b > 1.24 * g for r, g, b in pixels)
                assert blue > 240, (key, blue)
assert len(shots) == 48 and len(list((root / "views").iterdir())) == 48
v = subprocess.check_output(
    [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,duration,nb_frames,codec_name,r_frame_rate",
        "-of",
        "json",
        root / "drive.mp4",
    ]
)
out["video"] = json.loads(v)["streams"][0]
assert (
    int(out["video"]["nb_frames"]) == len(json.loads((D / "film.json").read_text()))
    and float(out["video"]["duration"]) >= 9
)
out["bytes"] = sum(i["bytes"] for i in out["files"].values())
(D / "metrics.json").write_text(json.dumps(out, indent=2))
print({k: v for k, v in out.items() if k != "files"})
