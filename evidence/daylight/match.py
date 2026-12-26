from pathlib import Path
import math, json, struct
from hashlib import sha256
from statistics import median

d = Path(__file__).parent
before = d.parent / 'rendering/final'
def read(p):
    return json.loads(p.read_text())

def images():
    stats = {}
    for kind in ('body', 'chase', 'driver'):
        def load(root):
            frame = (root / (kind+'.png')).read_bytes()
            assert frame[:8] == b'\x89PNG\r\n\x1a\n'
            assert struct.unpack_from('!II',frame,16) == (1920,1080)
            return read(root / (kind+'.json')), sha256(frame).hexdigest()
        old,a = load(before)
        new,b = load(d/'final')
        assert a != b
        assert old['scene'] == new['scene']
        for k in ('eye','quaternion','s','x','v','gear','time','fov','near','far','wet','sunset','quality','buffer','exposure','damage','plain'):
            assert old['meta'][k] == new['meta'][k], (k, kind)
        stats[kind] = dict(before=a, after=b, fov=new['meta']['fov'], sun=new['meta']['sunDirection'])
    return stats

def driving():
    new = read(d/'motion/run.json')
    old = read(before/'motion/run.json')
    assert old['scene'] == new['scene']
    assert len(old['samples']) == len(new['samples']) == 13
    fields=('i','tick','s','v','key','command','wheelDegrees','lateralM','impact')
    for a,b in zip(old['samples'],new['samples']):
        for k in fields:
            assert a[k] == b[k], (k, a[k], b[k])
        assert not b['impact']
    assert new['samples'][-1]['tick'] == 144
    ms=sorted(s['syncMs'] for s in new['samples'][1:])
    return dict(compared=list(fields), samples=13, syncMedian=median(ms), syncP95=ms[math.ceil(.95*len(ms))-1], syncP99=ms[math.ceil(.99*len(ms))-1])

def delivery():
    build=read(d/'ci.json')
    assert build['conclusion']=='success'
    assert build['headSha']==read(d/'final/environment.json')['revision']==read(d/'motion/environment.json')['revision']
    log=(d/'publish.log').read_text()
    assert build['headSha'] in log
    release=read(d/'release.json')
    assert release['version']=='1.5.2'
    assert read(d/'assets.json')['source']==release['revision']
    assert read(d/'assets.json')['checked']==read(before/'assets.json')['checked']
    live=read(d/'live/run.json')
    assert live['site']=='https://boyyhbm.github.io/apex-ridge/' and not live['errors']
    obs={x['label']:x for x in live['samples']}
    assert all(not x['lost'] and not x['error'] for x in obs.values())
    assert all(obs['initial'][k]==obs['legacy'][k] for k in ('s','v','x','time','fov','quaternion','position'))
    assert obs['paused']['input']=='keyboard' and obs['paused']['s']>886 and not obs['paused']['playing']
    assert obs['reset']['s']==885 and obs['camera']['cam']==4
    kit=read(d/'kit/report.json')
    assert kit['revision']==build['headSha']
    assert kit['engine']=='Rendering 2.0 · local' and not kit['errors'] and not kit['comparable']
    assert int(read(d/'kit/probe.json')['streams'][0]['nb_read_frames'])>=2
    print(build['url'],obs['paused']['s'])

if __name__=='__main__':
    data={'frames':images(),'input':driving()}
    assert data == read(d/'paired.json')
    print(data['input'])
    delivery()
