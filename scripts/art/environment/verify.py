"""Read-only comparison against Pages. Check lab objects and a frozen game sample."""

import concurrent.futures as cf
import hashlib, json, subprocess, sys
from pathlib import Path
import requests

base = "https://boyyhbm.github.io/apex-ridge/"
frozen = "37ae70084962408927d0d71f9e38e5aa668bb5e6"
metrics = json.loads(Path(sys.argv[1]).read_text())
revision = sys.argv[2]
assert len(revision) == 40 and all(c in "0123456789abcdef" for c in revision)
expected = {"environment/" + k: v["sha256"] for k, v in metrics["files"].items()}
expected["environment/"] = expected["environment/index.html"]
for path in (
    "index.html",
    "fidelity/index.html",
    "fidelity/webgl.png",
    "fidelity/lab.js",
    "game.js",
    "release.json",
    "assets/mark.svg",
    "living/park.js",
    "living/index.html",
    "living/proofs/v7/after05.webp",
):
    data = subprocess.check_output(["git", "show", frozen + ":" + path])
    expected[path] = hashlib.sha256(data).hexdigest()


def verify(path):
    url = base + path + "?labcheck=" + revision[:12]
    with requests.get(url, timeout=160, stream=True) as resp:
        resp.raise_for_status()
        digest = hashlib.sha256()
        for data in resp.iter_content(262144):
            digest.update(data)
        if digest.hexdigest() != expected[path]:
            raise ValueError(f"Content mismatch for {path}")
        return dict(path=path, status=resp.status_code, sha256=digest.hexdigest())


with cf.ThreadPoolExecutor(4) as pool:
    checks = list(pool.map(verify, expected))
print(json.dumps(dict(revision=revision, previous=frozen, root=base, checks=checks), indent=2))
