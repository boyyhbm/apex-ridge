"""Two pristine clients. No server override, fake rooms, simulated network or server clock."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

site, folder = sys.argv[1:3]
candidate = '--wan-candidate' in sys.argv and urlparse(site).hostname in ('localhost','127.0.0.1')
out = Path(folder)
out.mkdir(exist_ok=True, parents=True)
public = urlparse(site).hostname not in ("localhost", "127.0.0.1")
expected = Path("src/hub/grid-endpoint.js").read_text().split("export const publicGrid = '")[1].split("'")[0]
if public and not expected.startswith("wss://"):
    raise SystemExit("No WSS origin has passed binding checks yet. Public validation remains incomplete.")

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox",
              "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
    )
    errors, laps = [], []
    origins, players, starts = [[] for _ in range(2)], [[], []], [[], []]
    finishes, movement, counts = [[], []], [[], []], [[], []]

    def listen(i, msg):
        m = json.loads(msg)
        if m["type"] == "error":
            errors.append(m["code"])
        if m["type"] == "joined":
            players[i].append(m["id"])
        if m["type"] == "room":
            r = m["room"]
            if r["phase"] == "countdown" and r["start"] not in starts[i]:
                starts[i].append(r["start"])
            if r["phase"] == "results":
                finishes[i].append([[v["name"], v["result"]] for v in r["players"]])
        if m["type"] == "snapshot" and len(m["cars"]) == 2:
            movement[i].append([m["tick"], [c["values"][0] for c in m["cars"]]])

    def client(i):
        p = browser.new_page(viewport={"width": 1280, "height": 720})
        p.set_default_timeout(230000)
        p.on("pageerror", lambda e: errors.append(e.stack))
        def connected(socket):
            origins[i].append(socket.url)
            socket.on("framereceived", lambda msg: listen(i, msg))
        p.on("websocket", connected)
        p.on("console", lambda m: counts[i].append(int(m.text[6:])) if m.text.startswith("count=") else None)
        opts = dict(quality=0, sound=False, cam=1, model=i, light=0,
                    pilot=dict(id="guest" + str(i), name=["Porsche", "Audi"][i], history=[], favorites=[]))
        if candidate: opts['server'] = expected
        p.add_init_script("localStorage.apex=JSON.stringify(" + json.dumps(opts) + ");" + r"""
        // Observe the rendered countdown and expose only a disconnect switch.
        window.WebSocket=class extends WebSocket {
          constructor(...args){ super(...args); window.cutConnection=()=>this.close(4001,'QA disconnect') }
        }
        addEventListener('DOMContentLoaded',()=>{
          const node=document.getElementById('count')
          // Sample the actual presentation layer on animation frames, independently
          // from the accessible text. Do not equate DOM updates with presentation.
          window.lampFrames=[]
          let last=''
          function frame(){
            const light=Array.from(document.querySelectorAll('.start-lamps span')).find(e=>e.getClientRects().length&&+getComputedStyle(e).opacity>.5)
            if(light&&last!==light.textContent)lampFrames.push([light.textContent,Math.round(performance.now())])
            last=light?.textContent||''
            requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
          new MutationObserver(()=>{
            if(/^\d+$/.test(node.innerText)) console.log('count='+node.innerText)
          }).observe(node,{childList:true})
        })""")
        p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,fast:true}))')
        p.goto(site)
        p.click("#pin-online")
        p.wait_for_selector("#host", timeout=35000)
        return p

    a, g = client(0), client(1)
    a.click("#host")
    a.fill("#roomName", "Spa · connection check")
    a.select_option("#netMode", "sprint")
    a.select_option("#private", "1")
    a.click("#create")
    code = a.inner_text("#roomCode").strip()
    link = a.input_value("#link")
    assert len(code) == 6 and "#join=" + code in link
    if public:
        assert link == site.split("#")[0] + "#join=" + code, "unexpected host override"
    g.click("#byCode")
    g.fill("#code", code)
    g.click("#join")
    g.wait_for_selector("#ready")
    assert g.inner_text("#roomCode").strip() == code
    g.click("#leave")
    g.wait_for_selector("#host")
    g.goto(link)
    g.wait_for_selector("#ready")
    g.click("#ready")
    a.click("#ready")
    a.wait_for_selector("#begin:enabled")
    g.evaluate("cutConnection()")
    g.wait_for_function("document.getElementById('netStatus')?.innerText.includes('потеряна')", polling=10)
    g.wait_for_function("document.getElementById('netStatus')?.innerText.includes('Подключено')")
    assert len(players[1]) >= 3 and players[1][-1] == players[1][-2]
    a.wait_for_selector("#begin:enabled")
    a.screenshot(path=out / "lobby.png")
    print("Both clients in lobby, joined by code, rejoined by link, resumed same driver", flush=True)
    for n in range(2):
        movement = [[], []]
        if n:
            a.click("#ready")
            g.click("#ready")
        a.wait_for_selector("#begin:enabled")
        for p in (a, g):
            p.set_viewport_size(dict(width=480, height=270))
        a.click("#begin")
        for p in (a, g):
            p.wait_for_selector("#race:visible")
            p.keyboard.down("w")
        for p in (a, g):
            p.wait_for_selector("#leave:visible")
            p.keyboard.up("w")
            p.set_viewport_size(dict(width=1280, height=720))
            assert "Результаты" in p.inner_text("#stage")
        assert starts[0] == starts[1] and len(starts[0]) == n + 1
        assert finishes[0][-1] == finishes[1][-1]
        assert all(t > 0 for _, t in finishes[0][-1])
        assert all(any(min(s) > 40 for _, s in track) for track in movement)
        laps.append(dict(start=starts[0][-1], results=finishes[0][-1], received=list(map(len, movement))))
        print(laps[-1], flush=True)
        a.screenshot(path=out / f"results-{n}.png")
        if n == 0:
            a.click("#begin")
            for p in (a, g):
                p.wait_for_selector("#ready")
    # The leader leaves at the finish. Transfer the controls, retain the
    # classification until the remaining driver explicitly returns to the lobby.
    order = g.inner_text("#roster")
    assert len(laps[-1]["results"]) == 2 and all(
        name in order and f"{seconds:.3f}" in order for name, seconds in laps[-1]["results"]
    )
    a.click("#leave")
    g.wait_for_selector("#begin:enabled")
    assert g.inner_text("#roster") == order
    g.screenshot(path=out / "finish-after-host-left.png")
    g.click("#begin")
    g.wait_for_selector("#ready")
    assert g.locator("#roster .field").count() == 1
    assert "Porsche" not in g.inner_text("#roster")
    g.click("#leave")
    assert all(origins) and len(set(origins[0]+origins[1])) == 1
    assert not (public or candidate) or origins[0][0] == expected
    assert not errors, errors
    assert all(value <= 4 for readings in counts for value in readings), counts
    report = dict(public=public, wan_candidate=candidate, site=site, origin=origins[0][0], reconnect=True, independentNetworks=False,
                  rounds=laps, countdown=counts, lampFrames=[p.evaluate("lampFrames") for p in (a,g)], retainedFinish=True, returnedWithOneDriver=True, errors=errors)
    (out / "acceptance.json").write_text(json.dumps(report, indent=2))
    print(report)
    browser.close()
