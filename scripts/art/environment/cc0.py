"""CC0 Poly Haven files. Preserve source, attribution and checksums."""

import hashlib, os, json, requests, concurrent.futures as cf
from pathlib import Path

src = Path(os.environ["T"])
dest = Path(os.environ["OUT"])


def fetch(path, meta):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        r = requests.get(meta["url"], timeout=70)
        r.raise_for_status()
        path.write_bytes(r.content)
    assert hashlib.md5(path.read_bytes()).hexdigest() == meta["md5"]
    return dict(
        path=path.name, source=meta["url"], sha256=hashlib.sha256(path.read_bytes()).hexdigest()
    )


jobs = []
for key in ["rock_moss_set_01", "dead_tree_trunk", "rock_09", "forest_ground_04"]:
    info = requests.get("https://api.polyhaven.com/files/" + key, timeout=40).json()
    if key == "forest_ground_04":
        jobs.extend(
            [(dest / ("litter-" + k + ".jpg"), info[k]["1k"]["jpg"]) for k in ["Diffuse", "nor_gl"]]
        )
    else:
        file = info["gltf"]["1k"]["gltf"]
        jobs.append((src / (key + ".gltf"), file))
        jobs.extend([(src / k, v) for k, v in file["include"].items()])
with cf.ThreadPoolExecutor(5) as pool:
    items = list(pool.map(lambda p: fetch(*p), jobs))
(dest / "cc0.json").write_text(json.dumps(items, indent=2))
