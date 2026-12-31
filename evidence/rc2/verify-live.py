"""From the repository root, verify the RC.2 SHA-256 manifests against the public site.

Run after delivery/verify.py. This also covers the workshop, combined park,
Blender project and the five car meshes loaded outside the release manifest.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import time
from urllib.request import urlopen


def check(entry):
    path, digest = entry
    assert sha256(Path(path).read_bytes()).hexdigest() == digest, path
    for attempt in range(3):
        try:
            url = root + path
            if path.startswith("assets/"):
                url += "?v=" + spec["assets"][path[7:]]
            with urlopen(url, timeout=60) as response:
                if sha256(response.read()).hexdigest() != digest:
                    raise ValueError(f"{path} differs from RC.2")
            return path
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(3)


if __name__ == "__main__":
    folder = Path(__file__).parent
    spec = json.loads(Path("release.json").read_text())
    manifest = json.loads((folder / "public-assets.json").read_text())
    root = "https://boyyhbm.github.io/apex-ridge/"
    assert spec["revision"] == manifest["source"] and root == manifest["site"]
    assert spec["assets"].keys() == manifest["checked"].keys()
    files = {"assets/" + name: v for name, v in manifest["checked"].items()}
    files.update(json.loads((folder / "park-assets.json").read_text()))
    with ThreadPoolExecutor(max_workers=4) as pool:
        verified = list(pool.map(check, files.items()))
    print(f"{len(verified)} files matched the published SHA-256 manifests")
