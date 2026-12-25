"""Fetch the original CC0 geometry for an optional atlas rebuild in a scratch directory."""

from pathlib import Path
import hashlib, json, shutil, urllib.request


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


for name, source in json.loads(
    Path(__file__).with_name("sources.json").read_text()
).items():
    path = Path(name)
    if path.exists() and digest(path) == source["sha256"]:
        continue
    temporary = path.with_suffix(path.suffix + ".download")
    print(name, flush=True)
    with urllib.request.urlopen(source["url"], timeout=120) as r, temporary.open(
        "wb"
    ) as out:
        shutil.copyfileobj(r, out)
    if digest(temporary) != source["sha256"]:
        raise ValueError(f"Source changed for {name}. Verify version and licence.")
    temporary.replace(path)
