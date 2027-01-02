"""Publish measured frames, with no crop or colour processing. Run at repo root.
Arguments: survey directory from camera QA, handoff output, meter output,
and optionally survey directory from a later network recording.
For a new measured park + car + UI pass only, use "collect.py SURVEY --survey".
Keeps solo captures, meter diagnostics and the aligned two-client videos intact."""
import json,sys,shutil
from pathlib import Path
from PIL import Image
survey_only = sys.argv[2:] == ['--survey']
if survey_only:
    root = Path(sys.argv[1])
else:
    root,manual,meter=map(Path,sys.argv[1:4])
online=Path(sys.argv[4]) if len(sys.argv)>4 else root
dest=Path(__file__).parent
def picture(key,src):
    image=Image.open(src)
    if image.size not in [(1920,1080),(1280,720)]:raise ValueError((src,image.size))
    image.save(dest/(key+'.webp'),method=4,quality=92)
def receipt(output,path):
    with open(path) as f: data=json.load(f)
    (dest/output).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
if '--ui' not in sys.argv:
    cost={'high':{}}
    for folder,grade in [('park','high'),('studios','high'),('time','high'),('towers','high'),('economy','eco'),('compact','low'),('medium','medium'),('ultra','ultra'),('cinema','cinematic')]:
        dataset=json.loads((root/folder/'cost.json').read_text())
        cost.setdefault(grade,{}).update(dataset)
        for key in dataset:
            picture(('' if grade=='high' else grade+'-')+key,root/folder/(key+'.png'))
    assert len(cost['high'])==20
    (dest/'cost.json').write_text(json.dumps(cost,ensure_ascii=False,indent=2)+'\n')
    for key,model in [('garage','ar-91'),('audi','ar-28'),('bmw','ar-46'),('997','997')]:
        picture(key,root/'workshop'/(model+'.png'))
    if not survey_only:
        for src in manual.glob('*.png'):picture(src.stem,src)
        receipt('handoff.json',manual/'handoff.json')
        for name in ['first.json','reload.json']:receipt(name,meter/name)
for name in 'profile collection garage circuit drive rooms browse create code lobby settings controls results'.split():
    picture({'garage':'garage-r8','code':'join'}.get(name,name),online/'story'/(name+'.png'))
receipt('candidate-grid.json',online/'journey/acceptance.json')
if survey_only:
    sys.exit(0)
for name in ['one','two']:
    shutil.copyfile(online/'story'/(name+'.webm'),dest/('journey.webm' if name=='one' else 'guest.webm'))
