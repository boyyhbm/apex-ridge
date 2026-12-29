"""Fetch the individually licensed inputs pinned at the time of the art study."""

from pathlib import Path
import hashlib, sys, requests, concurrent.futures as cf, json

root = Path(sys.argv[1]).resolve() / "input"
root.mkdir(parents=True, exist_ok=True)
files = json.loads(Path(__file__).with_name("sources.json").read_text())


def fetch(row):
    path, meta = row
    file = (root / path).resolve()
    if not file.is_relative_to(root):
        raise ValueError(path)
    file.parent.mkdir(parents=True, exist_ok=True)
    if not file.exists():
        r = requests.get(meta["url"], timeout=120)
        r.raise_for_status()
        data = r.content
    else:
        data = file.read_bytes()
    if len(data) != meta["size"] or hashlib.sha256(data).hexdigest() != meta["sha256"]:
        raise ValueError(
            f"{path} differs from the verified input. Check licence and source before updating it."
        )
    if not file.exists():
        file.write_bytes(data)
    return len(data)


with cf.ThreadPoolExecutor(5) as pool:
    result = list(pool.map(fetch, sorted(files.items())))
    print(f"{len(result)} inputs verified, {sum(result)} bytes")
