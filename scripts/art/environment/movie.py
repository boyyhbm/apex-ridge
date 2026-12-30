"""One continuous simulation, recording the controller signal, never setting the pose."""

import sys, json, subprocess
from check import D, browser, prepare, read, out, sync_playwright

film = D / "film"
film.mkdir(exist_ok=True)
events = json.loads((D / "signals.json").read_text())
frames = []


def grab(p):
    path = film / f"{len(frames):03d}.png"
    assert read(p, path) == (768, 432)
    frames.append(dict(p.evaluate("({...document.body.dataset})")))
    print(path.name, frames[-1]["station"], frames[-1]["speed"], flush=True)


with sync_playwright() as pw:
    b = browser(pw)
    p = prepare(b, sys.argv[1] + "?capture=1&mode=realtime")
    grab(p)
    p.evaluate("lab.draw(2,768,432)")
    for f in [0, 0.24, 0.48, 0.72, 1]:
        p.evaluate("v=>lab.gate(v)", f)
        grab(p)
    p.evaluate("lab.start()")
    for i in range(0, len(events), 44):
        chunk = events[i : i + 44]
        last = chunk[-1]
        mode = "seat" if last["s"] < 19 or 87 < last["s"] < 137 else "chase"
        actual = p.evaluate("([a,c])=>lab.trace(a,c)", [[x["raw"] for x in chunk], mode])
        assert all(abs(n - last[k]) < 0.001 for n, k in zip(actual, ["s", "x", "v"])), (
            i,
            actual,
            last,
        )
        grab(p)
    b.close()
(D / "film.json").write_text(json.dumps(frames, indent=2))
subprocess.run(
    [
        "ffmpeg",
        "-v",
        "error",
        "-framerate",
        "6",
        "-i",
        str(film / "%03d.png"),
        "-frames:v",
        str(len(frames)),
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-crf",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-y",
        str(out.parent / "drive.mp4"),
    ],
    check=True,
)
