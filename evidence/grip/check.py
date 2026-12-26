"""Reproduce the 1.4.1 release, geometry, matched camera and keyboard evidence checks."""
from pathlib import Path
import json
from hashlib import sha256
from PIL import Image, ImageChops

base = Path(__file__).parent

def read(name):
    return json.loads((base / name).read_bytes())

def photo(name, size):
    im = Image.open(base / name).convert('RGB')
    assert im.size == size
    assert im.getextrema()[0][1] > 170
    return im

def samples(name):
    return [s for s in read(name)['samples'] if s['i'] >= 0]

def pair(a, b):
    for prop in ['eye','quaternion','s','x','gear','v','buffer','fov','sun','sunDirection','time','wet','sunset','quality','exposure']:
        assert a[prop] == b[prop], prop

for name, degrees in [('bend',-55),('tight',105),('lock',245),('center',0)]:
    prev = read('old/'+name+'.json')['meta']
    now = read('final/'+name+'.json')['meta']
    pair(prev,now)
    assert abs(now['wheelDegrees']-degrees) < 1e-5
    a,b = [photo(f'{key}/{name}.png',(800,450)) for key in ['old','final']]
    assert ImageChops.difference(a,b).getbbox()
    # Find the highest altered row between old and new captures.
    print(name, ImageChops.difference(a,b).getbbox())

# Canopy only. Same camera, same original hands. All 4 pairs rendered in High.
a,b=[samples('coverage/'+key+'/run.json') for key in ['full','trim']]
assert len(a)>=4 and len(b)==4
for i in range(4):
    assert (a[i]['s'],a[i]['v']) == (b[i]['s'],b[i]['v'])
    before,after = [photo(f'coverage/{k}/run-{i:04d}.png',(640,360)) for k in ['full','trim']]
    assert not ImageChops.difference(before,after).getbbox(), i
    assert a[i]['triangles'] > b[i]['triangles']
    print(i,a[i]['triangles'],b[i]['triangles'])

rows=samples('motion/grip.json')
assert len(rows)==33 and all(s['tick']==(i+1)*8 and not s['impact'] for i,s in enumerate(rows))
assert {s['key'] for s in rows} == {-1,0,1}
peak=max(s['wheelDegrees'] for s in rows)
low=min(s['wheelDegrees'] for s in rows)
assert peak>269 and low < -269 and abs(rows[-1]['wheelDegrees'])<.01
import subprocess
subprocess.run(['node',str(base/'replay.mjs')],check=True)
assert (base/'motion/grip.mp4').stat().st_size>10000
print('keyboard', low, peak, rows[-1]['s'], rows[-1]['lateralM'])
keys=read('events.log')
assert keys['identical'] and {x['fps'] for x in keys['results']}=={30,60,120,144}

ci=read('ci.json')
release=read('release.json')
assert release['version']=='1.4.1' and ci['conclusion']=='success'
publish=(base/'publish.log').read_text()
assert ci['headSha'] in publish and release['game'] in publish and release['style'] in publish
assert 'photolab.js?v=' in publish
assets=read('assets.json')
assert assets['source']==release['revision']
assert {k:v[:12] for k,v in assets['checked'].items()}==release['assets']
old=read('../photolab/live/results.json')[0]
live=read('live/results.json')[0]
assert not live['contextLost'] and live['error']==0
for key in ['eye','quaternion','s','v','x','sun','exposure','quality','vertical','horizontal','seconds','buffer','variant','channel']:
    assert old[key]==live[key], key
imgs=[photo(k+'live/00.png',(1920,1080)) for k in ['../photolab/','']]
print('Pages change bounds', ImageChops.difference(*imgs).getbbox())
print('Public driver PNG SHA-256', sha256((base/'live/00.png').read_bytes()).hexdigest())
print('Checked release', ci['headSha'])
for name,expected in [('sweep.json',408), ('experimental/sweep.json',0)]:
    rows=read(name)
    assert [s['deg'] for s in rows]==list(range(-270,271))
    assert max(r[k]['inside'] for r in rows for k in ('left','right'))==expected
    assert all(r[k]['sampled']==24204 for r in rows for k in ('left','right'))
    print(name, 'maximum inside:', expected)
pair(read('final/lock.json')['meta'],read('experimental/lock.json')['meta'])
pair(read('experimental/control.json')['meta'],read('experimental/lock.json')['meta'])
drive=read("drive/drive.json")
assert not drive["errors"] and drive['version']=='v'+release['version']+' · '+release['revision'][:7]
assert all(drive['peaks'][s]>0 for s in ['rawGas','rawSteer','rawBrake','brake_force_n'])
assert (base/'drive/drive.csv').stat().st_size>1000
