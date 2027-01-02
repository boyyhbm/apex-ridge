"""Use only with local verification bundle. Read all six real WebGL probe faces directly."""
from campus import launch,context,sync_playwright
from pathlib import Path
import json,sys
url,bundle,name=sys.argv[1:4]
assert url.startswith("http://127.0.0.1:")
with sync_playwright() as pw:
 b=launch(pw)
 p=context(b,1280,720,2)
 p.route("**/game.js*",lambda r:r.fulfill(path=bundle,content_type='application/javascript'))
 p.goto(url+'?inspect&view=8',wait_until='domcontentloaded')
 for idx,n in enumerate([8,17,20,4,5,18,19]):
  if idx:p.evaluate("n=>parkSurvey.shot(n)",n)
  p.wait_for_function('window.parkSurvey?.rig?.c?.frames>=3 && !parkSurvey.rig.pending()',polling=250)
  out=p.evaluate('window.compareProof')
  assert out,(p.errors,n)
  print(n,len(out),out[-1],flush=True)
  Path(name).write_text(json.dumps(out,indent=2))
 assert not p.errors,p.errors
 assert all(not sum(row['different']) and row['nonempty'] for row in out),out
 b.close()
