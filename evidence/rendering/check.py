"""Audit captures and both Pages receipts without network access."""
from pathlib import Path
import json, hashlib, math, struct
from statistics import median

base=Path(__file__).parent
def read(name):return json.loads((base/name).read_text())
def close(a,b):
    if isinstance(a,list):
        return len(a)==len(b) and all(close(p,q) for p,q in zip(a,b))
    return math.isclose(a,b,abs_tol=1e-8,rel_tol=0)

for view in ['body','chase','driver']:
    meta=read('final/'+view+'.json')['meta']
    for version in ('legacy','candidate','final'):
        png=(base/version/(view+'.png')).read_bytes()
        assert png[:8]==b'\x89PNG\r\n\x1a\n'
        assert struct.unpack_from('!II',png,16)==(1920,1080)
        record=read(version+'/'+view+'.json')
        ref=record[0] if isinstance(record,list) else record['meta']
        for field in ('eye','quaternion','s','v','x'):
            assert close(meta[field],ref[field]),(version,view,field,meta[field],ref[field])
        assert close(meta['fov'],ref.get('vertical',ref.get('fov')))
        assert ref.get('sunset',False)==ref.get('wet',False)==False
    print(view,meta['s'],meta['fov'])
for version,folder in [('1.5.0',''),('1.5.1','final/')]:
    release=read(folder+'release.json')
    ci=read(folder+'ci.json')
    assert ci['conclusion']=='success'
    assert ci['headSha'] in (base/folder/'publish.log').read_text()
    report=read(folder+'assets.json')
    assert version==report['version']==release['version']
    assert release['revision']==report['source']
    assert {k:h[:12] for k,h in report['checked'].items()}==release['assets']
    if folder:
        assert all(hashlib.sha256((base.parent.parent/'assets'/k).read_bytes()).hexdigest()==v for k,v in report['checked'].items())
    sample=read(folder+'live.json')
    assert sample['site']=='https://boyyhbm.github.io/apex-ridge/'
    assert not sample['errors']
    obs={x['label']:x for x in sample['samples']}
    assert all(not x['lost'] and not x['error'] for x in obs.values())
    assert all(obs['initial'][k]==obs['legacy'][k] for k in ('s','v','x','time','fov','quaternion','position'))
    assert obs['paused']['input']=='keyboard' and obs['paused']['s']>886 and not obs['paused']['playing']
    assert obs['reset']['s']==885 and obs['camera']['cam']==4
    print(version,ci['headSha'],obs['paused']['s'])
for folder in ('motion','final/motion'):
    record=read(folder+'/run.json')
    samples=record['samples']
    assert len(samples)>=12
    assert all(b['s']>a['s'] for a,b in zip(samples,samples[1:]))
    ms=sorted(t['syncMs'] for t in samples[1:])
    print('SwiftShader, offline sync ms',folder,median(ms),ms[math.ceil(.95*len(ms))-1],ms[math.ceil(.99*len(ms))-1])

kit = read('final/kit/report.json')
assert not kit['errors'] and not kit['comparable']
assert kit['revision'] == read('final/ci.json')['headSha']
assert kit['engine']=='Rendering 2.0 · local' and kit['acceleration']=='software'
assert [s['id'] for s in kit['scenes']] == ['chase','body','driver']
for scene in kit['scenes']:
    assert scene['buffer']==[640,360]
    with (base/'final/kit'/(scene['id']+'.png')).open('rb') as f:
        assert struct.unpack_from('!II',f.read(24),16)==(640,360)
assert int(read('final/kit/probe.json')['streams'][0]['nb_read_frames'])>=2
drive=read('final/race/drive.json')
assert drive['url']==read('final/live.json')['site'] and not drive['errors']
assert drive['version']=='v1.5.1 · '+read('final/release.json')['revision'][:7]
assert all(drive['peaks'][x]>0 for x in ('rawGas','rawBrake','road_angle_deg','brake_force_n'))
