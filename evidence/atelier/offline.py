from playwright.sync_api import sync_playwright
from time import sleep
import sys

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    p = b.new_page(viewport=dict(width=1920, height=1080))
    p.set_default_timeout(12000)
    errors = []
    p.on("pageerror", lambda m: errors.append(str(m)))

    def delay(route):
        sleep(0.8)
        route.continue_()

    p.route("**/art/model.webp", delay)
    p.goto(sys.argv[1] + "atelier/?look=world")
    p.wait_for_selector("#scene")
    p.evaluate("""window.fails=[];window.switchFrames=0;
 function check(){
    const a=document.getElementById('scene')
    if(!a || !a.complete || !a.naturalWidth || a.clientWidth<1800 || a.clientHeight<1000)fails.push(switchFrames)
    switchFrames++
    requestAnimationFrame(check)
 }
 check()""")
    p.keyboard.press("e")
    p.wait_for_url("**/?look=model")
    p.keyboard.press("e")
    p.wait_for_url("**/?look=pits")
    p.keyboard.press("e")
    p.wait_for_url("**/?look=world")
    print(p.evaluate("({switchFrames,fails:fails.length})"), errors, flush=True)
    assert p.evaluate("switchFrames>5 && !fails.length")
    p.context.set_offline(True)
    p.wait_for_function("document.querySelector('#header').textContent.includes('Нет сети')")
    p.context.set_offline(False)
    p.wait_for_function("document.querySelector('#header').textContent.includes('мс')")
    print("Offline/online verified")
    b.close()
