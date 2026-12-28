"""Verify actual Pages bytes rather than the Git ref or only HTTP status."""

from pathlib import Path
import sys, hashlib, time, concurrent.futures as cf, urllib.request, json

root = "https://boyyhbm.github.io/apex-ridge/"
rev = sys.argv[1]


def compare(path):
    size = path.stat().st_size
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    last = "different content"
    for delay in (0, 3, 8, 15, 20, 25, 30, 40):
        time.sleep(delay)
        try:
            with urllib.request.urlopen(root + str(path) + "?rev=" + rev[:12], timeout=30) as f:
                data = f.read()
                if hashlib.sha256(data).hexdigest() == digest:
                    print(path, "OK")
                    return {"path": str(path), "sha256": digest, "bytes": size}
        except OSError as e:
            last = str(e)[:90]
    raise RuntimeError(f"{path} {last}")


first = compare(Path("living/index.html"))
paths = [
    Path(n)
    for n in (
        "game.js",
        "style.css",
        "index.html",
        "release.json",
        "living/park.js",
        "living/park.css",
        "living/review.js",
        "living/review.css",
        "living/review.html",
        "living/credits.txt",
        "atelier/proofs/live-world.webp",
        "assets/mesh.webp",
        "assets/r2-conifers.glb",
        "assets/r2-day.hdr",
        "assets/overcast.hdr",
    )
]
paths += list(Path("living/proofs/v7").glob("*")) + list(Path("living/media").glob("*"))
paths += [Path("assets", f"ar-{n}-lod.glb") for n in [28, 46, 91]]
paths += [
    Path("assets", "r2-" + key + ".glb")
    for key in ["pine_sapling_small", "grass_medium_02", "shrub_02", "tree_small_02"]
]
with cf.ThreadPoolExecutor(5) as pool:
    files = [first] + list(pool.map(compare, sorted(paths)))
Path(sys.argv[2]).write_text(
    json.dumps({"pages": rev, "base": root, "files": files}, indent=2) + "\n"
)
