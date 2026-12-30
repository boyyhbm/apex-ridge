"""Public keyboard exercise, cold/warm timing and live gallery checks. No capture hooks."""

import sys, json, time, os
from check import D, browser, prepare, sync_playwright

base = sys.argv[1]


def state(p):
    return p.evaluate("({...document.body.dataset})")


def wait(p, code):
    p.wait_for_function("document.body.dataset.error || (" + code + ")", polling=250)
    assert not p.errors, p.errors
    assert not state(p).get("error")


def summary(p):
    return p.evaluate("""() => {
 const requests=performance.getEntriesByType('resource').filter(a=>!a.name.startsWith('blob:'))
 return {requests:requests.length,transfer:requests.reduce((n,a)=>n+a.transferSize,0),decoded:requests.reduce((n,a)=>n+a.decodedBodySize,0),
 timing:performance.getEntriesByName('lab-ready')[0]?.startTime,controls:document.getElementById('info').innerText}
 }""")


with sync_playwright() as pw:
    b = browser(pw)
    result = {"url": base}
    p = prepare(b, base, 960, 540)
    result["cold"] = summary(p)
    assert state(p)["gate"] == "0"
    print("cold", result["cold"], flush=True)
    p.keyboard.press("Enter")
    wait(p, 'document.body.dataset.gate==="1"')
    result["open"] = state(p)
    print("open", result["open"], flush=True)
    p.keyboard.press("Enter")
    wait(p, 'document.body.dataset.mode==="seat"')
    p.keyboard.down("w")
    wait(p, "+document.body.dataset.station>6")
    p.keyboard.up("w")
    result["exit"] = state(p)
    print("drive", result["exit"], flush=True)
    p.keyboard.press("c")
    wait(p, 'document.body.dataset.mode==="bonnet"')
    p.keyboard.press("Escape")
    wait(p, 'document.body.dataset.mode==="orbit"')
    result["stop"] = state(p)
    p.keyboard.press("r")
    wait(p, "+document.body.dataset.station===0 && +document.body.dataset.gate===0")
    assert state(p)["mode"] == "orbit"
    before = int(state(p)["frame"])
    p.mouse.move(350, 233)
    p.mouse.down()
    p.mouse.move(506, 222)
    p.mouse.up()
    wait(p, "+document.body.dataset.frame>" + str(before))
    result["orbit"] = state(p)
    p.reload(wait_until="domcontentloaded")
    wait(p, 'document.body.dataset.stage==="ready"')
    result["warm"] = summary(p)
    print("warm", result["warm"], flush=True)
    p.screenshot(path=str(D / "ui.png"))
    (D / "public.json").write_text(json.dumps(result, indent=2, ensure_ascii=False))
    if os.getenv("AFTER_GALLERY"):
        boundary = time.monotonic() + 800
        while not (D / "gallery-ready").is_file() and time.monotonic() < boundary:
            time.sleep(3)
    p.goto(base + "review.html#15", wait_until="domcontentloaded")
    p.wait_for_selector('#views option[value="16"]', state="attached")
    assert p.locator("#views").input_value() == "15"
    p.locator('button[data-pair="rt"]').click()
    p.select_option("#views", "1")
    p.locator("#cut").focus()
    p.keyboard.press("ArrowRight")
    assert p.locator("#cut").input_value() == "51"
    p.wait_for_function(
        """[...document.images].filter(x=>x.id).every(x=>x.naturalWidth===1920 && x.naturalHeight===1080)""",
        polling=300,
    )
    result["compare"] = p.evaluate("""[...document.images].filter(x=>x.id).map(a=>a.src)""")
    assert (
        all(x.endswith(("r01.png", "t01.png")) for x in result["compare"])
        and len(result["compare"]) == 2
        and not p.errors
    )
    (D / "public.json").write_text(json.dumps(result, indent=2, ensure_ascii=False))
    print("ok", result["compare"])
    b.close()
