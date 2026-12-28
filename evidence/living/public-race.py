"""Two pristine clients. No server override, fake rooms, simulated network or server clock."""

import os
import json
import time
from pathlib import Path
import shutil
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright


def check_build(page):
    version = page.locator('script[src*="living/park.js"]').get_attribute("src").split("?v=")[1]
    expected = os.environ.get("APEX_PARK_REV")
    print("Living World bundle", version, flush=True)
    assert version and (not expected or version == expected)
    return version


bundles = []
site, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(exist_ok=True, parents=True)
public = urlparse(site).hostname not in ("localhost", "127.0.0.1")
expected = (
    Path("src/hub/grid-endpoint.js")
    .read_text()
    .split("export const publicGrid = '")[1]
    .split("'")[0]
)
if public and not expected.startswith("wss://"):
    raise SystemExit(
        "No WSS origin has passed binding checks yet. Public validation remains incomplete."
    )

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
        args=[
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--no-sandbox",
            "--disable-backgrounding-occluded-windows",
            "--disable-renderer-backgrounding",
        ],
    )
    errors, laps = [], []
    origins, players, starts = [[] for _ in range(2)], [[], []], [[], []]
    finishes, movement, counts = [[], []], [[], []], [[], []]

    phases, engine = [[], []], [[], []]

    def sent(i, msg):
        data = json.loads(msg)
        if data["type"] == "loaded":
            print("Client", i, "finished loading", flush=True)
        if data["type"] == "input" and "gas" in data:
            u = data["gas"] > 0.05
            if not engine[i] or engine[i][-1] != u:
                engine[i].append(u)
                print("Client", i, "throttle", u, flush=True)

    def listen(i, msg):
        m = json.loads(msg)
        if m["type"] == "error":
            errors.append(m["code"])
        if m["type"] == "joined":
            players[i].append(m["id"])
        if m["type"] == "room":
            r = m["room"]
            if not phases[i] or phases[i][-1] != r["phase"]:
                phases[i].append(r["phase"])
                print("Client", i, "phase", r["phase"], flush=True)
            if r["phase"] == "countdown" and r["start"] not in starts[i]:
                starts[i].append(r["start"])
            if r["phase"] == "results":
                finishes[i].append([[v["name"], v["result"]] for v in r["players"]])
        if m["type"] == "snapshot" and len(m["cars"]) == 2:
            movement[i].append([m["tick"], [c["values"][0] for c in m["cars"]]])

            if i == 0 and len(movement[i]) % 100 == 1:
                print("Server snapshot", movement[i][-1], flush=True)

    def client(i):
        p = browser.new_page(viewport={"width": 1920, "height": 1080})
        p.set_default_timeout(230000)
        p.on("pageerror", lambda e: errors.append(e.stack))
        p.on(
            "response",
            lambda r: (
                print("Asset HTTP error", r.status, urlparse(r.url).path)
                if r.status >= 400
                else None
            ),
        )
        p.on(
            "console",
            lambda m: print("Browser error", i, m.text[:200]) if m.type == "error" else None,
        )

        def connected(socket):
            origins[i].append(socket.url)
            socket.on("framesent", lambda msg: sent(i, msg))
            socket.on("framereceived", lambda msg: listen(i, msg))

        p.on("websocket", connected)
        p.on(
            "console",
            lambda m: counts[i].append(int(m.text[6:])) if m.text.startswith("count=") else None,
        )
        opts = dict(
            quality=0,
            sound=False,
            cam=1,
            model=i,
            light=0,
            pilot=dict(id="guest" + str(i), name=["Porsche", "Audi"][i], history=[], favorites=[]),
        )
        p.add_init_script("localStorage.apex=JSON.stringify(" + json.dumps(opts) + ");" + r"""
        // Observe the rendered countdown and expose only a disconnect switch.
        window.WebSocket=class extends WebSocket {
          constructor(...args){ super(...args); window.cutConnection=()=>this.close(4001,'QA disconnect') }
        }
        addEventListener('DOMContentLoaded',()=>{
          const node=document.getElementById('count'); if(!node)return;
          new MutationObserver(()=>{
            if(/^\d+$/.test(node.innerText)) console.log('count='+node.innerText)
          }).observe(node,{childList:true})
        })""")
        p.add_init_script('localStorage["apex.world"]=JSON.stringify({quality:0,fast:true})')
        p.set_viewport_size(dict(width=864, height=486))
        p.goto(site)
        bundles.append(check_build(p))
        p.wait_for_selector('#park[data-state="Idle"]')
        p.keyboard.press("q")
        p.keyboard.press("q")
        p.keyboard.press("q")
        assert p.locator("#pin-online").get_attribute("aria-pressed") == "true"
        p.keyboard.press("Enter")
        p.locator("#host").wait_for(timeout=55000)
        assert not p.locator("#parkView").count()
        p.set_viewport_size(dict(width=1920, height=1080))
        return p

    a, g = client(0), client(1)
    print("Both clients launched Grid from the 3D park", flush=True)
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
    a.wait_for_function("document.getElementById('roster').innerText.includes('Audi')")
    g.screenshot(path=out / "code.png")
    print("Joined by code via B", flush=True)
    g.click("#leave")
    g.wait_for_selector("#host")
    g.goto(link)
    print("Navigated to official invite URL", flush=True)
    g.wait_for_selector("#ready")
    g.click("#ready")
    a.click("#ready")
    a.wait_for_selector("#begin:enabled")
    g.evaluate("cutConnection()")
    g.wait_for_function(
        "document.getElementById('netStatus')?.innerText.includes('потеряна')", polling=10
    )
    g.wait_for_function("document.getElementById('netStatus')?.innerText.includes('Подключено')")
    bundles.append(check_build(g))
    assert len(set(bundles)) == 1
    assert len(players[1]) >= 3 and players[1][-1] == players[1][-2]
    a.wait_for_selector("#begin:enabled")
    a.screenshot(path=out / "lobby.png")
    print(
        "Both clients in lobby, joined by code, rejoined by link, resumed same driver", flush=True
    )
    retries = 0
    for n in range(2):
        movement = [[], []]
        if n:
            a.click("#ready")
            g.click("#ready")
        a.wait_for_selector("#begin:enabled")
        for p in (a, g):
            p.set_viewport_size(dict(width=480, height=270))
        # No client-side clocks or fabricated inputs. If a slow renderer misses the
        # server's 150s deadline, both players must explicitly ready up again.
        for attempt in range(2):
            started = time.monotonic()
            a.click("#begin")
            while time.monotonic() - started < 260:
                a.wait_for_timeout(250)
                if all(t and t[-1] in ("countdown", "live") for t in phases):
                    break
                if all(t[-2:] == ["loading", "lobby"] for t in phases):
                    if attempt or n:
                        raise AssertionError("Second load timeout")
                    retries += 1
                    print(
                        "Server cancelled the first cold start. Readying both drivers again.",
                        flush=True,
                    )
                    for p in (a, g):
                        p.wait_for_selector("#ready:visible")
                        p.click("#ready")
                    a.wait_for_selector("#begin:enabled")
                    break
            else:
                raise TimeoutError("No common race start")
            if all(t[-1] in ("countdown", "live") for t in phases):
                break
        for p in (a, g):
            p.wait_for_selector("#race:visible")
        print(
            "Start confirmed by both clients after",
            round(time.monotonic() - started, 2),
            flush=True,
        )
        for p in (a, g):
            p.keyboard.down("w")
        print("Both held W", flush=True)
        for p in (a, g):
            p.wait_for_selector("#leave:visible")
            p.keyboard.up("w")
            p.set_viewport_size(dict(width=1280, height=720))
            assert "Результаты" in p.inner_text("#stage")
        assert starts[0] == starts[1] and len(starts[0]) == n + 1
        assert finishes[0][-1] == finishes[1][-1]
        assert all(t > 0 for _, t in finishes[0][-1])
        assert all(any(min(s) > 40 for _, s in track) for track in movement)
        laps.append(
            dict(start=starts[0][-1], results=finishes[0][-1], received=list(map(len, movement)))
        )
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
    assert all(origins) and len(set(origins[0] + origins[1])) == 1
    assert not public or origins[0][0] == expected
    assert not errors, errors
    assert all(value <= 4 for readings in counts for value in readings), counts
    report = dict(
        public=public,
        parkBundle=bundles[0],
        site=site,
        origin=origins[0][0],
        reconnect=True,
        independentNetworks=False,
        rounds=laps,
        coldStartRetries=retries,
        phases=phases,
        throttle=engine,
        countdown=counts,
        retainedFinish=True,
        returnedWithOneDriver=True,
        errors=errors,
    )
    (out / "acceptance.json").write_text(json.dumps(report, indent=2))
    a.keyboard.press("Escape")
    a.wait_for_selector("#parkView")
    print("Returned to the park", flush=True)
    print(report)
    browser.close()
