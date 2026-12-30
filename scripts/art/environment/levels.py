"""Non-deployed, neutral-background inspection of all four production LOD changes."""

from check import browser, read, sync_playwright, D
import sys, subprocess, json
from pathlib import Path

folder = D / "www" / "lod-test"
folder.mkdir(exist_ok=True)
(folder / "index.html").write_text(
    '<!doctype html><link rel="icon" href="data:,"><base href="../environment/"><canvas width="1436" height="846"></canvas><script src="../lod-test/check.js"></script>'
)
subprocess.run(
    [
        "node_modules/.bin/esbuild",
        "scripts/art/environment/levels.js",
        "--bundle",
        "--outfile=" + str(folder / "check.js"),
    ],
    check=True,
)
with sync_playwright() as pw:
    b = browser(pw)
    p = b.new_page()
    p.errors = []
    p.on("console", lambda msg: p.errors.append(msg.text) if msg.type == "error" else None)
    p.on("pageerror", lambda e: p.errors.append(e.message))
    p.goto(sys.argv[1] + "../lod-test/")
    p.wait_for_function("window.finished!==undefined", timeout=290000)
    assert p.evaluate("window.finished") and not p.errors, p.errors
    assert read(p, D / "tiers.png") == (1436, 846)
    (D / "tiers.json").write_text(json.dumps(p.evaluate("window.finished"), indent=2))
    b.close()
