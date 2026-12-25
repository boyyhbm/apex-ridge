"""Download the original linear Poly Haven CC0 channels or verify the cached files."""

import hashlib
import json
from pathlib import Path
import sys
import urllib.request

sources = {}
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
for name in ["asphalt_pit_lane", "plastered_wall_04"]:

    def get(file, url):
        if cache:
            return (cache / file).read_bytes()
        with urllib.request.urlopen(url, timeout=60) as res:
            return res.read()

    files = json.loads(get(name + ".json", "https://api.polyhaven.com/files/" + name))
    for channel in ["nor_gl", "Rough"]:
        file = name + channel + ".jpg"
        src = files[channel]["1k"]["jpg"]
        data = get(file, src["url"])
        assert len(data) == src["size"] and hashlib.md5(data).hexdigest() == src["md5"]
        sources[file] = {
            "source": src["url"],
            "license": "https://polyhaven.com/license",
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }
        Path("assets", file).write_bytes(data)
url = "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_overcast_puresky_1k.hdr"
data = get("overcast.hdr", url)
assert hashlib.md5(data).hexdigest() == "d5c53f6432193893e7dc17eb65e67409"
Path("assets/overcast.hdr").write_bytes(data)
sources["overcast.hdr"] = {
    "source": url,
    "license": "https://polyhaven.com/license",
    "bytes": len(data),
    "sha256": hashlib.sha256(data).hexdigest(),
}
Path("evidence/phase3/assets.json").write_text(json.dumps(sources, indent=2) + "\n")
