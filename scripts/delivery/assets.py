"""Verify every member of the release, including optional high resolution scans."""

import json, hashlib, sys, concurrent.futures, time
from pathlib import Path
from urllib.request import urlopen

site = "https://boyyhbm.github.io/apex-ridge/"
spec = json.loads(Path("release.json").read_text())


def check(item):
    name, want = item
    url = site + "assets/" + name + "?v=" + want
    for attempt in range(3):
        try:
            with urlopen(url, timeout=60) as response:
                data = response.read()
            sha = hashlib.sha256(data).hexdigest()
            if (
                not sha.startswith(want)
                or hashlib.sha256(Path("assets", name).read_bytes()).hexdigest() != sha
            ):
                raise ValueError("Asset mismatch " + name)
            return name, sha
        except Exception as e:
            print(url, e, file=sys.stderr, flush=True)
            if attempt == 2:
                raise
            time.sleep(3)


with concurrent.futures.ThreadPoolExecutor(5) as pool:
    result = dict(pool.map(check, spec["assets"].items()))
print(
    json.dumps(
        dict(
            site=site, version=spec["version"], source=spec["revision"], checked=result
        ),
        indent=2,
    )
)
