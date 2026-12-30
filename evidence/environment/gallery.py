"""Verify the comparison UI including the expandable counters on a deployed build."""

from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts/art/environment"))
from check import browser, sync_playwright, D

with sync_playwright() as pw:
    b = browser(pw)
    p = b.new_page(viewport=dict(width=1920, height=1080))
    errors = []
    p.on("pageerror", lambda e: errors.append(e.message))
    p.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    p.goto(sys.argv[1] + "review.html#1", wait_until="domcontentloaded")
    p.locator("#cost summary").click()
    cost = p.evaluate("async () => (await fetch('cost.json')).json()")
    results = {}
    for i in [1, 3, 5, 7, 9, 12, 13, 14, 15, 16, 2, 4, 6, 8, 10, 11]:
        p.select_option("#views", str(i))
        p.wait_for_function('document.querySelector("#counts").children.length===2')
        readings = p.locator("#counts tr").evaluate_all(
            "rows=>rows.map(r=>Array.from(r.cells,c=>c.innerText))"
        )
        for key, values in zip("rt", readings):
            record = cost[key][str(i)]
            assert int("".join(values[1].split())) == record["triangles"]["vehicle"]
            assert int("".join(values[4].split())) == record["calls"]
        results[str(i)] = {"table": readings}
        for pair in ["br", "rt", "bt"]:
            p.locator(f'button[data-pair="{pair}"]').click()
            p.wait_for_function(
                """[...document.images].filter(el=>el.id).every(el=>el.complete&&el.naturalWidth===1920&&el.naturalHeight===1080)"""
            )
            assert p.locator("#left").get_attribute("src") == f"views/{pair[0]}{i:02}.png"
            assert p.locator("#right").get_attribute("src") == f"views/{pair[1]}{i:02}.png"
        results[str(i)]["pairs"] = ["br", "rt", "bt"]
        print("Verified", i, readings[0][4], readings[1][4], flush=True)
    assert not errors, errors[:1]
    (D / "gallery.json").write_text(json.dumps(results, indent=2, ensure_ascii=False))
    b.close()
