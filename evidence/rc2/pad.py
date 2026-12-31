"""Exercise the showroom on a virtual standard controller.
Run with PYTHONPATH=scripts/delivery python evidence/rc2/pad.py URL output
"""
from pathlib import Path
import sys
from campus import context, launch, sync_playwright

url, folder = sys.argv[1:3]
R = Path(folder)
R.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
 b=launch(pw)
 a=context(b,1000,566,0)
 a.add_init_script("""localStorage.apex=JSON.stringify({model:0,sound:false,still:true})
 window.stick={id:'DualSense (virtual)',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
 Object.defineProperty(navigator,'getGamepads',{value:()=>[stick]})""")
 a.goto(url.rstrip("/") + "/?view=1&inspect")
 a.wait_for_selector('#park[data-state=Idle]')
 a.click('#pin-studio')
 a.wait_for_selector('#turntable[data-model=ar-91][data-ready=true]')
 def push(n):
  a.evaluate("i=>stick.buttons[i].pressed=true",n)
  a.wait_for_timeout(240)
  a.evaluate("i=>stick.buttons[i].pressed=false",n)
  a.wait_for_timeout(230)
 push(3);assert a.evaluate("menu.hasAttribute('data-inspect')")
 before=a.screenshot(path=R/'pad-before.png')
 a.evaluate('stick.axes[2]=.87;stick.buttons[7].value=.85')
 a.wait_for_timeout(420)
 a.evaluate('stick.axes[2]=0;stick.buttons[7].value=0')
 a.wait_for_timeout(600)
 after=a.screenshot(path=R/'pad-after.png')
 assert before!=after
 push(11)
 push(3);assert not a.evaluate("menu.hasAttribute('data-inspect')")
 push(5)
 a.wait_for_selector('#turntable[data-model=ar-28][data-ready=true]')
 push(4)
 a.wait_for_selector('#turntable[data-model=ar-91][data-ready=true]')
 push(1)
 a.wait_for_selector('#park:visible')
 assert not a.errors,a.errors
 print("Simulated standard controller, showroom controls on the selected C4S. Inspect, right stick, trigger, reset, RB/LB model cycle, back to park. No JS or WebGL errors.")
 b.close()
