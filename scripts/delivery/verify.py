"""Compare the public, default Pages entry point and linked files with this checkout."""

import hashlib
from pathlib import Path
import re
from urllib.request import urlopen

site = "https://boyyhbm.github.io/apex-ridge/"
html = Path("index.html").read_text()
for url in ["", *re.findall(r'(?:src|href)="((?:game.js|style.css)[^"]*)"', html)]:
    with urlopen(site + url, timeout=30) as resp:
        body = resp.read()
    path = Path(url.split("?")[0] or "index.html")
    if body != path.read_bytes():
        raise SystemExit(f"Stale {path}")
    print(site + url, hashlib.sha256(body).hexdigest())
