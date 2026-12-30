"""Keyboard, directional pad, guest profile, real lobby, join link and migration."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,shutil
out=Path(sys.argv[2])
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"),args=['--no-sandbox','--enable-unsafe-swiftshader'])
 a,g=[b.new_page(viewport=dict(width=1920,height=1080)) for _ in range(2)]
 errors=[]
 for p in (a,g):p.on('pageerror',lambda e:errors.append(e.stack))
 a.add_init_script("""window.usb={mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false})),id:'Xbox',index:0}
 Object.defineProperty(navigator,'getGamepads',{value:()=>[window.usb]})""")
 for p in (a,g):
  p.set_default_timeout(210000)
  p.add_init_script('localStorage.setItem("apex.world",JSON.stringify({quality:0,fast:true}))')
 a.goto(sys.argv[1])
 a.wait_for_selector('#opening',state='detached')
 a.wait_for_selector('#park[data-state=Idle]')
 a.keyboard.press('Enter')
 a.wait_for_selector('#start:visible')
 a.keyboard.press('Escape')
 a.wait_for_selector('#park[data-state]:not([data-state=Loading]):visible')
 a.click('#pk-pilot')
 a.fill('#nickname','Alix')
 a.click('#saveName')
 a.wait_for_selector("#park:visible")
 a.reload()
 assert 'Alix' in a.inner_text('#pilot')
 a.wait_for_selector('#park[data-state=Idle]')
 def press(k):
  a.evaluate("k=>usb.buttons[k].pressed=true",k);a.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
  a.evaluate("k=>usb.buttons[k].pressed=false",k);a.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
 for _ in range(3):press(5)
 a.wait_for_function("document.activeElement.id=='pin-online'")
 press(0)
 a.click('#host');a.wait_for_selector('#create')
 a.fill('#roomName','Spa Club')
 a.select_option('#private','1');a.click('#create')
 a.wait_for_selector('#ready')
 code=a.inner_text('#roomCode').strip()
 assert len(code)==6 and 'Spa Club' in a.inner_text('#stage')
 link=a.input_value('#link')
 assert '#join='+code in link
 g.goto(sys.argv[1]);g.wait_for_selector('#park[data-state=Idle]');g.locator('#pin-online').focus();g.keyboard.press('Enter');g.click('#byCode')
 for ch in code:g.click('[data-key="'+ch+'"]')
 g.click('#join');g.wait_for_selector('#ready')
 assert g.inner_text('#roomCode').strip()==code
 g.click('#leave');g.wait_for_selector('#host')
 g.goto(link);g.wait_for_selector('#ready')
 assert g.inner_text('#roomCode').strip()==code
 g.click('#ready');a.click('#ready');a.wait_for_selector('#begin:enabled')
 a.screenshot(path=out/'lobby.png')
 a.click('#leave')
 g.wait_for_selector('#begin')
 g.click('#leave')
 assert not errors,errors
 b.close()
