"""Update the live High workshop frame after a 4 5 18 19 2 sweep via campus.py."""
from pathlib import Path
import json,sys
from PIL import Image

dest=Path(__file__).parent
camera=Path(sys.argv[1])
def read(path):
    return json.loads(path.read_text())
def save(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
new=read(camera/'cost.json')
assert list(new)==['04','05','18','19','02']
for key,cell in [('05','bay4'),('18','bay4'),('19','salon')]:
    record=new[key]
    assert record['size']==[1920,1080] and record['zone']==cell
    assert record['submitted'][key=='19']=='coupe'
    if cell=='bay4':
        assert all(not frame['capture'] or frame['capture'].startswith('bay') for frame in record['trace'])
        assert not any(v[0]=='rotunda' for v in record['volumes'])
cost=read(dest/'cost.json')
if not (dest/'service-before.json').exists():
    assert cost['high']['05']['zone']=='outdoor'
    save(dest/'service-before.json',{k:cost['high'][k] for k in new})
    (dest/'service-before.webp').write_bytes((dest/'05.webp').read_bytes())
save(dest/'service-after.json',new)
cost['high']['05']=new['05']
save(dest/'cost.json',cost)
Image.open(camera/'05.png').save(dest/'05.webp',quality=92,method=4)
