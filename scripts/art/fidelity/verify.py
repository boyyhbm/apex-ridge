"""Read-only comparison against Pages. Check lab objects and a frozen game sample."""

import concurrent.futures as cf
import hashlib, json, subprocess, sys
from pathlib import Path
import requests

base = "https://boyyhbm.github.io/apex-ridge/"
frozen = "6e152310027ea991db13b7928c584d03dec273c3"
metrics = json.loads(Path(sys.argv[1]).read_text())
revision = sys.argv[2]
assert len(revision) == 40 and all(c in "0123456789abcdef" for c in revision)
expected = {"fidelity/" + k: v["sha256"] for k, v in metrics["files"].items()}
expected["fidelity/"] = expected["fidelity/index.html"]
for path in (
    "index.html",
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
