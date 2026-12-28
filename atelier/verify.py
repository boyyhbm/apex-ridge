"""Browser review. Run python atelier/verify.py http://127.0.0.1:3911/ $TMPDIR/shots"""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

base, dest = sys.argv[1:3]
dest = Path(dest)
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    page = browser.new_page(viewport=dict(width=1920,height=1080))
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: print(m.text[:180]) if m.type=='error' else None)
    page.set_default_timeout(90000)
    def snap(name):
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(800)
        page.screenshot(path=dest/(name+'.png'))
        print(name, page.locator('#header').all_text_contents()[:1],flush=True)

    page.goto(base)
    page.locator('#drive').wait_for()
    page.locator('#opening').wait_for(state='detached')
    snap('beta5')
    page.goto(base+'atelier/')
    page.locator('#editions button').first.wait_for()
    page.evaluate("document.getElementById('picture').decode()")
    snap('gallery')
    page.locator('#try').click()
    page.locator("#choices").wait_for()
    page.wait_for_function('!document.querySelector("#header").textContent.includes("Проверка")')
    for look in ('world','model','pits'):
        page.wait_for_url('**/?look='+look)
        assert page.locator('#scene').evaluate('img=>img.complete && img.naturalWidth>0')
        snap('live-'+look)
        page.keyboard.press('e')

    page.wait_for_url('**/?look=world')
    def hit(cmd):
        page.locator('[data-action="'+cmd+'"] .hit').first.click()
    def enter(cmd):
        hit(cmd)
        frame=page.frame_locator('iframe')
        frame.locator('#modal[open]' if cmd=='options' else '#menu[data-screen="'+('profile' if cmd=='pilot' else cmd)+'"]').wait_for()
        print('Opened',cmd,flush=True)
        page.keyboard.press('Escape')
        page.locator('iframe').wait_for(state='detached')
        page.locator('#choices').wait_for()
    for cmd in ('drive','cars','circuits','studio','pilot','options'):
        enter(cmd)
    if base.startswith('https://boyyhbm.github.io/'):
        enter('online')
    hit('sound')
    page.keyboard.press('ArrowLeft')
    assert page.locator('#effects').input_value()=='45'
    page.keyboard.press('Escape')
    page.wait_for_timeout(100)
    hit('full')
    page.wait_for_function("document.fullscreenElement!==null")
    hit('full')
    page.wait_for_function("document.fullscreenElement===null")
    for w,h in [(2560,1440),(3840,2160),(3440,1440),(844,390)]:
        page.set_viewport_size(dict(width=w,height=h))
        for look in ("world","model","pits"):
            page.wait_for_url("**/?look="+look)
            assert page.evaluate("""[...document.querySelectorAll('.hit')].every(e=>{
                const r=e.getBoundingClientRect()
                return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight
            })""")
            page.keyboard.press('e')
    page.wait_for_url("**/?look=world")
    page.set_viewport_size(dict(width=1920,height=1080))
    page.evaluate("""window.pad={id:'DualSense',index:0,buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,0],mapping:'standard'};
      navigator.getGamepads=()=>[window.pad]""")
    def press(btn):
        page.evaluate('(i)=>pad.buttons[i].pressed=true',btn)
        page.wait_for_timeout(155)
        page.evaluate('(i)=>pad.buttons[i].pressed=false',btn)
        page.wait_for_timeout(120)
    press(5)
    assert 'look=model' in page.url
    assert 'R1' in page.locator('#controls').text_content()
    for i in range(5):
        if page.locator('[data-action=drive]').first.get_attribute('aria-pressed')=='true': break
        press(12)
    assert page.locator('[data-action="drive"]').first.get_attribute('aria-pressed')=='true'
    page.evaluate("pad.id='Xbox Wireless Gamepad'")
    press(5)
    assert 'RB' in page.locator('#controls').text_content()
    press(13)
    press(0)
    page.frame_locator('iframe').locator('#menu[data-screen="online"]').wait_for()
    page.keyboard.press('Escape')
    page.locator('iframe').wait_for(state='detached')
    press(1)
    page.locator('#review').wait_for()
    print('DualSense/Xbox synthetic input, layout bounds, options and return verified',errors)
    page.set_viewport_size(dict(width=390,height=844))
    page.locator('#try').click()
    top=page.locator('#handTop')
    top.wait_for()
    page.locator('#handList [data-action=circuits]').click()
    page.frame_locator('iframe').locator('#menu[data-screen="circuits"]').wait_for()
    page.keyboard.press('Escape')
    page.locator('iframe').wait_for(state='detached')
    page.locator('#handList [data-action=circuits][aria-pressed=true]').wait_for()
    page.locator('#handBar [data-action=switch]').click()
    page.wait_for_url('**/?look=world')
    snap('portrait')
    page.locator('#handBar [data-action=back]').click()
    page.locator('#review').wait_for()
    page.set_viewport_size(dict(width=1920,height=1080))
    page.goto(base+'atelier/venues/')
    for name in ['spa','monza','spielberg','paddock']:
        page.wait_for_url('**/#'+name)
        assert page.locator('#photo').evaluate('img=>img.naturalWidth===2880')
        assert page.locator('#credit a').count()==3
        assert page.locator('#path').evaluate('path=>path.getTotalLength()>500')
        page.keyboard.press('ArrowRight')
    print('Portrait navigation and four photo plates verified')
    assert not errors
    browser.close()
