"""Reproduce the direct-load race in the original RC.2 or verify its fix.
PYTHONPATH=scripts/delivery python evidence/rc2/cold.py SITE OUTPUT [--original]
Hold only the hero mesh request until the inspection renderer has stopped.
"""
import json
from pathlib import Path
import sys
from campus import launch, context, sync_playwright

site, folder = sys.argv[1:3]
original = '--original' in sys.argv
out = Path(folder)
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = launch(pw)
    page = context(browser, 1920, 1080, 2)
    delayed = []
    page.route("**/environment/coupe.glb", lambda route: delayed.append(route))
    page.goto(site.rstrip('/') + '/?inspect&view=19', wait_until='domcontentloaded')
    page.wait_for_function('window.parkSurvey && parkSurvey.rig.c.frames >= 3 && !parkSurvey.rig.pending()', polling=200)
    assert delayed
    def measure():
        return page.evaluate("""() => {
          const {c, renderer} = parkSurvey.rig
          const d = c.galleryCar?.userData
          return {selected:d?.lod || null, drawn:d?.drawnFrame===renderer.info.render.frame?d.drawnLod:null,
            frame:renderer.info.render.frame, triangles:renderer.info.render.triangles}
        }""")
    before = measure()
    print('waiting for mesh', before, flush=True)
    for route in delayed:
        route.continue_()
    page.wait_for_function("parkSurvey.rig.c.galleryCar?.userData.lod==='coupe'")
    decoded = measure()
    assert before['frame'] == decoded['frame']
    if original:
        assert before['selected'] in ('traffic','far','middle')
    else:
        assert before['selected'] is None
        await_draw = 'parkSurvey.rig.c.frames>=3 && !parkSurvey.rig.pending()'
        page.evaluate('() => parkSurvey.shot(19)')
        page.wait_for_function(await_draw, polling=200)
        assert measure()['drawn'] == 'coupe'
    page.screenshot(path=out/'19.png')
    result = dict(before=before, decoded=decoded, submitted=measure(), site=site, original=original,
                  release=page.locator('#version').text_content())
    print(result, flush=True)
    (out/'entry.json').write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n')
    assert not page.errors, page.errors
    browser.close()
