"""Instrument the actual Race and world modules in an isolated loopback browser."""

import argparse, functools, http.server, json, shutil, subprocess, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument("tree", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--width", type=int, default=640)
parser.add_argument("--height", type=int)
parser.add_argument("--quality", type=int, default=2)
parser.add_argument("--scenes", nargs="*")
parser.add_argument("--manifest", type=Path, default=here / "scenes.json")
parser.add_argument("--software", action="store_true")
parser.add_argument("--warmup", type=int, default=1)
parser.add_argument("--frames", type=int, default=1)
parser.add_argument("--mobile", action="store_true")
parser.add_argument("--live", action="store_true")
parser.add_argument("--drive", action="store_true")
parser.add_argument("--playback-hz", type=int, default=60,
                    help="Offline --drive samples per second, must divide 120.")
parser.add_argument(
    "--paced",
    action="store_true",
    help="Real frame intervals, fixed 120 Hz simulation and automatic steering. Requires --live.",
)
parser.add_argument("--plain", action="store_true")
parser.add_argument("--engine", choices=["legacy","sky","local"],default="legacy")
parser.add_argument("--browser", default=shutil.which("chromium"))
cfg = parser.parse_args()
if cfg.playback_hz <= 0 or 120 % cfg.playback_hz:
    parser.error("--playback-hz must be a positive divisor of 120")
if cfg.playback_hz != 60 and (not cfg.drive or cfg.live):
    parser.error("--playback-hz requires offline --drive")
if cfg.paced and (not cfg.live or cfg.drive):
    parser.error("--paced requires --live and is mutually exclusive with --drive")
if cfg.frames < 1 or cfg.warmup < 0:
    parser.error("Use at least one measured frame and non-negative warmup")
scenes = json.loads(cfg.manifest.read_text())
unknown = set(cfg.scenes or []) - {s["id"] for s in scenes}
if unknown:
    parser.error("Unknown scenes: " + ", ".join(sorted(unknown)))
root = cfg.tree.resolve()
out = cfg.output.resolve()
out.mkdir(exist_ok=True, parents=True)


class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


with http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Local, directory=root)
) as srv, sync_playwright() as pw:
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    args = ["--enable-gpu", "--enable-precise-memory-info"]
    if cfg.software:
        args += ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
    b = pw.chromium.launch(executable_path=cfg.browser, args=args)
    size = dict(width=cfg.width, height=cfg.height or round(cfg.width * 9 / 16))
    page = b.new_page(
        viewport=size, is_mobile=cfg.mobile, has_touch=cfg.mobile, device_scale_factor=1
    )
    session = page.context.new_cdp_session(page)
    session.send("Performance.enable", {"timeDomain": "threadTicks"})

    def threadtime():
        return next(
            (
                t["value"]
                for t in session.send("Performance.getMetrics")["metrics"]
                if t["name"] == "ThreadTime"
            ),
            None,
        )

    page.set_default_timeout(360000)
    errors = []
    page.on(
        "console",
        lambda m: print(m.text[:1600], flush=True) if m.type == "error" else None,
    )
    page.on(
        "console",
        lambda m: (
            errors.append(m.text)
            if m.type == "error"
            or "INVALID_" in m.text
            or "feedback loop" in m.text.lower()
            else None
        ),
    )
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on(
        "response",
        lambda r: errors.append([r.url, r.status]) if r.status >= 400 else None,
    )
    html = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>"""
    page.route("**/lab.html", lambda r: r.fulfill(body=html, content_type="text/html"))
    module = (root / "src/world.js").read_text()
    assert "return draw" in module
    if cfg.engine != "legacy":
        module = f"""import {{ world as create }} from "/src/r2/world.js";
        export {{preload}} from "/src/r2/world.js";
        export const world=(...args)=>create(...args,"{cfg.engine}");"""
    page.route(
        "**/src/world.js",
        lambda r: r.fulfill(
            body=module.replace(
                "return draw",
                "globalThis.lab={renderer,camera,scene,cars,quality:()=>quality};return draw",
            ),
            content_type="text/javascript",
        ),
    )
    page.goto("http://127.0.0.1:%s/lab.html" % srv.server_port)
    options = dict(quality=cfg.quality, drive=cfg.drive, plain=cfg.plain)
    if cfg.drive and not cfg.live:
        options["playbackHz"] = cfg.playback_hz
    if cfg.paced:
        options["paced"] = True
        page.route(
            "**/lab-pilot.mjs",
            lambda r: r.fulfill(
                path=here / "pilot.mjs", content_type="text/javascript"
            ),
        )
    env = page.evaluate((here / "harness.js").read_text(), options)
    try:
        rev = subprocess.check_output(
            ["git", "-C", root, "rev-parse", "HEAD"], text=True
        ).strip()
    except Exception:
        rev = None
    env.update(
        engine=cfg.engine,
        browser=b.version,
        revision=rev,
        viewport=size,
        flags=args,
        config=options,
        live=cfg.live,
        mobile=cfg.mobile,
        warmup=cfg.warmup,
        frames=cfg.frames,
    )
    print(env, flush=True)
    if not cfg.software and env["software"]:
        raise RuntimeError(
            "No hardware renderer, use --software to collect diagnostic samples"
        )
    (out / "environment.json").write_text(json.dumps(env, indent=2))
    for scene in scenes:
        name = scene["id"]
        if cfg.scenes and name not in cfg.scenes:
            continue
        start = time.time()
        page.evaluate("d=>setup(d)", scene)
        samples = []
        if cfg.live:
            samples = page.evaluate("o=>profileFrames(o)", [cfg.warmup, cfg.frames])
        for i in ([] if cfg.live else range(-cfg.warmup, cfg.frames)):
            a = threadtime()
            try:
                sample = page.evaluate("i=>renderFrame(i)", [i, i == -cfg.warmup])
            except Exception:
                for error in errors[:4]:
                    print(str(error)[:2000], flush=True)
                raise
            if errors:
                raise RuntimeError(str(errors)[:2100])
            end = threadtime()
            if a is not None and end is not None:
                sample["mainThreadMs"] = (end - a) * 1000
            samples.append(sample)
            if cfg.drive and i >= 0:
                page.screenshot(path=out / (name + "-%04d.png" % i), timeout=360000)
        page.screenshot(path=out / (name + ".png"), timeout=360000)
        if errors:
            raise RuntimeError(str(errors)[:2100])
        record = dict(scene=scene, meta=page.evaluate("()=>meta()"), samples=samples)
        if cfg.live:
            import numpy as np

            rows = [s for s in samples if s["i"] >= 0]
            record["fps"] = 1000 / float(np.mean([s["intervalMs"] for s in rows]))
            if cfg.paced:
                record["simulation"] = dict(
                    ticks=rows[-1]["ticks"],
                    clampedSeconds=rows[-1]["clampedSeconds"],
                    wallMs=sum(s["intervalMs"] for s in rows),
                    warmupIncludedInTicks=True,
                )
            record["p50_p95_p99"] = {
                key: np.percentile(values, [50, 95, 99]).tolist()
                for key in [
                    "intervalMs",
                    "submitMs",
                    "gpuMs",
                    "calls",
                    "triangles",
                    "heap",
                ]
                if (values := [s[key] for s in rows if s.get(key) != None])
            }
        (out / (name + ".json")).write_text(json.dumps(record, indent=2))
        print(name, round(time.time() - start, 1), samples[-1], flush=True)
    b.close()
    srv.shutdown()
