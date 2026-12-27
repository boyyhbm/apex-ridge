from playwright.sync_api import sync_playwright
from pathlib import Path
Path("capture/screens").mkdir(exist_ok=True, parents=True)
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 sockets=[]; errors=[]
 p.on('websocket',lambda ws:sockets.append(ws.url))
 p.on('pageerror',lambda e: errors.append(e.stack))
 p.goto("https://boyyhbm.github.io/apex-ridge/#host=https%3A%2F%2Fapex-ridge-grid.example.workers.dev")
 p.wait_for_selector('#opening',state='detached')
 version=p.inner_text('#version')
 assert '4d671c0' in version
 p.click('#online')
 p.wait_for_selector('#server')
 assert p.input_value('#server')=='https://apex-ridge-grid.example.workers.dev'
 p.fill('#server','http://example.invalid')
 p.click('#connect')
 assert 'workers.dev' in p.inner_text('#netStatus')
 p.wait_for_timeout(350)
 p.screenshot(path='capture/screens/error.png')
 assert not errors and not sockets
 print(json.dumps(dict(version=version,shortcutPrefill=True,insecureRejected=True,openSockets=sockets,errors=errors),ensure_ascii=False))
 b.close()
