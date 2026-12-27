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
        if key == "results":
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
    p.on("pageerror",lambda e: errors.append(str(e)))
    opts = dict(quality=0, sound=False, cam=1, model=int(host), light=0,
                pilot=dict(id=name, name=name, history=[], favorites=[]))
    p.add_init_script("localStorage.apex=JSON.stringify(" + json.dumps(opts) + ");" + """
    const controls = {id:'Xbox test', mapping:'standard', axes:[0,0], index:0,
        buttons:Array.from({length:16},()=>({pressed:false,value:0}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[controls]})
    controls.buttons[7].value=""" + ("0.10" if host else "0.092"))
    try:
        p.goto(base)
        assert release["revision"][:7] in p.inner_text("#version")
        p.wait_for_selector("#opening",state="detached")
        p.screenshot(path=out/"home.png")
        p.click("#online")
        p.wait_for_selector("#host",timeout=30000)
        assert origins == [target]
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
        p.wait_for_function("name=>document.querySelector('#stage').innerText.includes(name)",arg=other,timeout=105000)
        assert p.input_value("#link") == base + "#join=" + p.inner_text("#roomCode").strip()
        p.click("#ready")
        if host:
            p.wait_for_selector("#begin:enabled")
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
        p.screenshot(path=out/"results.png")
        p.wait_for_timeout(2000)
        p.click("#leave")
        (out/"run.json").write_text(json.dumps(report,indent=2))
    finally:
        ctx.close()
        p.video.save_as(out/"drive.webm")
        p.video.delete()
        browser.close()
