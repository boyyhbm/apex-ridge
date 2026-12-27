"""One real Pages client per network. Launch host and guest from the same commit.
Only the analogue gas pedal is scripted. No injected network target or game state.
"""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

role, folder = sys.argv[1:3]
assert role in ("host", "guest")
host = role == "host"
tag = subprocess.check_output(["git", "rev-parse", "--short=10", "HEAD"], text=True).strip()
title = "Spa QA " + tag
name, other = ("Audi", "Porsche") if host else ("Porsche", "Audi")
out = Path(folder)
out.mkdir(parents=True, exist_ok=True)
base = "https://boyyhbm.github.io/apex-ridge/"
target = Path("src/hub/grid-endpoint.js").read_text().split("export const publicGrid = '")[1].split("'")[0]
release = json.loads(Path("release.json").read_text())
report = dict(role=role, page=base, revision=release["revision"], events={}, snapshots=0, moved=False)
errors, origins = [], []

def listen(raw):
    m = json.loads(raw)
    if m["type"] == "error":
        errors.append(m["code"])
    if m["type"] == "room":
        r = m["room"]
        if r["title"] != title:
            errors.append("Unexpected room")
        key = r["phase"]
        if key not in report["events"]:
            report["events"][key] = round(time.monotonic() - started, 3)
            print(role, key, report["events"][key], flush=True)
        if key == "countdown":
            report["start"] = r["start"]
        if key == "results" and "results" not in report:
            report["results"] = [[v["name"], v["result"]] for v in r["players"]]
    if m["type"] == "snapshot" and len(m["cars"]) == 2:
        report["snapshots"] += 1
        if all(v["values"][0] > 80 for v in m["cars"]):
            report["moved"] = True

def connect(socket):
    origins.append(socket.url)
    socket.on("framereceived", listen)

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
              "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
    )
    ctx = browser.new_context(viewport={"width":1920,"height":1080},
                              record_video_size={"width":640,"height":360},record_video_dir=str(out))
    started = time.monotonic()
    p = ctx.new_page()
    p.set_default_timeout(185000)
    p.on("websocket",connect)
    def report_error(e):
        print("Browser error",str(e)[:250],flush=True)
        errors.append(str(e))
    p.on("pageerror",report_error)
    p.on("response", lambda r:print("Asset HTTP", r.status, r.url.split("?")[0][:100], flush=True) if r.status>=400 else None)
    p.on("requestfailed",lambda r:print("Request failed",r.failure,r.url.split("?")[0][:100],flush=True))
    p.on("console",lambda m:print("Console error", m.text[:230],flush=True) if m.type=="error" else None)
    opts = dict(quality=0, sound=False, cam=1, model=int(host), light=0,
                pilot=dict(id=name, name=name, history=[], favorites=[]))
    p.add_init_script("localStorage.apex=JSON.stringify(" + json.dumps(opts) + ");" + """
    const controls = {id:'Xbox test', mapping:'standard', axes:[0,0], index:0,
        buttons:Array.from({length:16},()=>({pressed:false,value:0}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[controls]})
    controls.buttons[7].value=""" + ("0.10" if host else "0.092"))
    try:
        p.goto(base,wait_until="domcontentloaded")
        print("Page loaded",p.inner_text("#version"),flush=True)
        assert release["revision"][:7] in p.inner_text("#version")
        p.wait_for_selector("#drive",state="attached",timeout=30000)
        if p.locator("#opening").is_visible():
            p.locator("#opening").evaluate("btn=>btn.click()")
        p.wait_for_selector("#opening",state="detached",timeout=15000)
        p.screenshot(path=out/"home.png")
        p.click("#online")
        p.wait_for_selector("#host",timeout=30000)
        assert origins == [target]
        print("Connected",origins[0],flush=True)
        report["server"] = origins[0]
        p.screenshot(path=out/"grid.png")
        if host:
            p.click("#host")
            p.fill("#roomName",title)
            p.select_option("#netMode","sprint")
            p.select_option("#netTrack","spa")
            p.select_option("#cap","2")
            p.select_option("#private","0")
            p.screenshot(path=out/"create.png")
            p.click("#create")
        else:
            p.click("#browse")
            p.locator("#roomList .pick").filter(has_text=title).click(timeout=90000)
        p.wait_for_selector("#ready")
        p.wait_for_function("() => document.querySelector('#stage').innerText.includes('2/2')",timeout=100000)
        assert p.input_value("#link") == base + "#join=" + p.inner_text("#roomCode").strip()
        assert other in p.inner_text("#stage")
        p.click("#ready")
        if host:
            p.wait_for_selector("#begin:enabled")
        p.wait_for_timeout(450)
        p.screenshot(path=out/"lobby.png")
        p.set_viewport_size(dict(width=640,height=360))
        if host:
            p.click("#begin")
        p.wait_for_selector("#race:visible")
        p.wait_for_selector("#leave:visible")
        assert "Результаты" in p.inner_text("#stage")
        assert report["moved"] and all(t>0 for _,t in report["results"])
        assert report["start"] and not errors
        print(json.dumps(report),flush=True)
        p.set_viewport_size(dict(width=1920,height=1080))
        p.wait_for_timeout(600)
        order = p.inner_text("#roster")
        assert len(report["results"]) == 2 and all(
            driver in order and f"{seconds:.3f}" in order for driver, seconds in report["results"]
        )
        p.screenshot(path=out/"results.png")
        if host:
            p.wait_for_timeout(6500)
        else:
            p.wait_for_selector("#begin:enabled", timeout=35000)
            assert p.inner_text("#roster") == order
            p.wait_for_timeout(400)
            p.screenshot(path=out/"after-leave.png")
            p.click("#begin")
            p.wait_for_selector("#ready")
            assert p.locator("#roster .field").count()==1
            assert "Audi" not in p.inner_text("#roster")
            report["retainedFinish"]=True
            print("Finish order kept, hosting transferred and active roster restored", flush=True)
        p.click("#leave")
        (out/"run.json").write_text(json.dumps(report,indent=2))
    finally:
        if "results" not in report:
            print("Phases seen",list(report["events"]),flush=True)
        ctx.close()
        p.video.save_as(out/"drive.webm")
        p.video.delete()
        browser.close()
