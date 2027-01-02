"""Generate public content digests from the exact game build at repo root."""
from pathlib import Path
import json
from hashlib import sha256
dest=Path('evidence/master')
def write(name,data):
    (dest/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def digest(path):
    return sha256(Path(path).read_bytes()).hexdigest()
spec=json.loads(Path('release.json').read_text())
checked={k:digest('assets/'+k) for k in spec['assets']}
assert all(checked[k][:12]==v for k,v in spec['assets'].items())
write('public-assets.json',dict(site="https://boyyhbm.github.io/apex-ridge/",source=spec['revision'],checked=checked))
park=set(json.loads(Path('evidence/rc2/park-assets.json').read_text()))
park.update(str(p) for p in Path('living/media').rglob('*') if p.is_file())
park.update(spec['worldStyles'])
park.update(('game.js','style.css','index.html','evidence/master/index.html','evidence/master/review.js','evidence/master/cost.json'))
write('park-assets.json',{s:digest(s) for s in sorted(park)})
print('race',len(checked),'park, labs and review',len(park),'total',len(checked)+len(park))
