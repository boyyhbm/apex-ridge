"""Integrity checks for the 1.5.3 gallery acceptance set. Run from repository root."""
import json
from pathlib import Path
from math import isclose
from PIL import Image, ImageChops

d = Path(__file__).parent
def read(p):
    return json.loads((d / p).read_text())

release = read('release.json')
ci = read('ci.json')
assert ci['conclusion'] == 'success'
assert ci['headSha'] == read('final/environment.json')['revision']
assert ci['headSha'] in (d/'publish.log').read_text()
assert read('assets.json')['source'] == release['revision']
assert release['assets'] == {k:v[:12] for k,v in read('assets.json')['checked'].items()}
assert set(release['assets']) - set(read('../daylight/release.json')['assets']) == {'r2-gallery.glb'}

for shot in ('rise','stand','summit','body','chase','driver'):
    before = 'previous/' if shot in ('rise','stand','summit') else '../daylight/final/'
    assert read(before+'environment.json')['revision'].startswith('42534dc')
    a, b = [read(folder+shot+'.json') for folder in (before,'final/')]
    assert a['scene']==b['scene']
    for k in ('eye','quaternion','s','x','v','gear','time','fov','near','far','wet','sunset','quality','buffer','exposure','damage','plain','sunDirection'):
        assert a['meta'][k] == b['meta'][k], (k,shot)
    x,y=[Image.open(d/(folder+shot+'.png')).convert('RGB') for folder in (before,'final/')]
    assert x.size==y.size==(1920,1080)
    changed=ImageChops.difference(x,y).getbbox()
    if before=='previous/':
        assert changed
    print(shot, a['meta']['s'], changed)

for folder in ('turn','motion'):
    replay = read(folder+'/simulation.json')
    samples = read(folder+'/run.json')['samples']
    assert replay['candidate']=='7b39c01' and replay['reference']=='42534dc'
    assert len(samples)==15 and len(replay['states'])==169
    assert [s['tick'] for s in samples]==list(range(0,169,12))
    assert read(folder+'/environment.json')['revision'].startswith('7b39c01' if folder=='turn' else '4ee1d01')
    for s in samples:
        for key,value in replay['states'][s['tick']].items():
            assert isclose(value,s[key],abs_tol=1e-8,rel_tol=0), (key,value,s[key])
    assert not any(state['impact'] for state in replay['states'])
    maximum=max(abs(v['lateralM']) for v in replay['states'])
    print(folder, 'maximum lateral offset', maximum)
    assert (maximum < 6.02) == (folder=='turn')

live = read('live/run.json')
assert not live['errors'] and live['version']=='v1.5.3 · '+release['revision'][:7]
checks={s['label']:s for s in live['samples']}
assert all(not s['error'] and not s['lost'] for s in checks.values())
assert all(checks['initial'][k]==checks['legacy'][k] for k in ('s','v','x','position','quaternion','fov','time'))
assert checks['paused']['input']=='keyboard' and checks['paused']['s']>1005 and not checks['paused']['playing']
assert checks['reset']['s']==checks['initial']['s']==1004 and checks['camera']['cam']==4
kit=read('kit/report.json')
assert kit['revision']==ci['headSha'] and not kit['errors'] and not kit['comparable']
print(ci['url'],len(release['assets']),live['page'])
