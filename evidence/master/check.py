"""Decode the actual comparison frames and test each camera and preset."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import shutil,sys
url,dest=sys.argv[1:3]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium") or shutil.which("google-chrome"), args=['--no-sandbox'])
    p=browser.new_page(viewport=dict(width=1440,height=900))
    errors=[]
    p.on('pageerror',lambda e: errors.append(e.stack))
    p.on('response',lambda r: errors.append([r.status,r.url]) if r.status>=400 else None)
    p.goto(url+'evidence/master/',wait_until='networkidle')
    p.wait_for_function('document.getElementById("numbers").textContent.includes("МиБ")')
    p.click('#timing-head')
    p.select_option('#scene','11')
    assert p.locator('#tier option').count()==4
    p.select_option('#tier','low')
    assert p.locator('#timing-data tr').count()==3
    assert p.locator('#timing-data tr:last-child td').count()==6
    p.select_option('#tier','high')
    p.select_option('#scene','02')
    p.click('#timing-head')
    p.screenshot(path=dest+'.png')
    n=0
    for key in p.locator('#scene option').evaluate_all('xs=>xs.map(x=>x.value)'):
        p.select_option('#scene',key)
        for grade in p.locator('#tier option').evaluate_all('xs=>xs.map(x=>x.value)'):
            if p.is_visible('#tier'):p.select_option('#tier',grade)
            check=p.evaluate("""async()=>{const imgs=[...document.querySelectorAll('figure img:not([hidden])')]
              await Promise.all(imgs.map(el=>el.decode()))
              return imgs.every(el=>el.naturalWidth>=(document.getElementById('scene').value.startsWith('touch-')?844:1280))&&!!document.getElementById('notes').textContent}""")
            assert check,(key,grade)
            n+=1
    p.click('#next')
    p.click('#only')
    assert p.locator('#split').input_value()=='0'
    p.click('#only')
    p.locator('#split').focus()
    p.keyboard.press('ArrowLeft')
    assert p.locator('#split').input_value()=='43'
    p.set_viewport_size(dict(width=390,height=844))
    p.screenshot(path=dest+'-mobile.png')
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for i in range(12):
        p.locator('#orbit').fill(str(i))
        p.locator('#angle').evaluate('el=>el.decode()')
        assert p.locator('#angle').get_attribute('src')==f'angle-{i}.webp'
        assert p.locator('#pose').inner_text()==f'{i+1:02} / 12'
    assert not errors,errors
    print(n,'view/preset combinations, 12 off-axis frames, keyboard, 390px width OK')
    browser.close()
