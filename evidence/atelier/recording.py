from playwright.sync_api import sync_playwright
from pathlib import Path
import sys

base = "http://127.0.0.1:3911/" if len(sys.argv) == 1 else sys.argv[1]
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    )
    context = b.new_context(
        viewport={"width": 1920, "height": 1080},
        record_video_dir="clip",
        record_video_size={"width": 1920, "height": 1080},
    )
    p = context.new_page()
    p.on("pageerror", lambda error: print(str(error)[:250], flush=True))
    p.goto(base + "atelier/", wait_until="networkidle")
    pause = p.wait_for_timeout

    def key(k, ms=950):
        p.keyboard.press(k)
        pause(ms)

    pause(1350)
    p.locator("#try").click()
    pause(2200)
    for k in ("ArrowUp", "ArrowDown", "ArrowRight", "ArrowRight", "ArrowDown"):
        key(k)
    key("e", 1600)
    for k in ("ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown"):
        key(k)
    key("e", 1800)
    for k in ("ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp"):
        key(k)
    key("Enter", 100)
    p.frame_locator("iframe").locator('#menu[data-screen="drive"]').wait_for()
    pause(1900)
    key("Escape", 1550)
    key("q", 950)
    key("q", 850)
    key("ArrowRight")
    key("Enter", 100)
    p.frame_locator("iframe").locator("#host").wait_for()
    pause(2100)
    key("Escape", 1000)
    key("Escape", 1200)
    print(p.url, flush=True)
    f = p.video.path()
    context.close()
    b.close()
    Path(f).rename("navigation.webm")
