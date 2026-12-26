"""Fetch the original models into a staging directory. Never fetch at runtime."""
import json, hashlib, sys, concurrent.futures
from pathlib import Path
from urllib.request import Request, urlopen

def fetch(url):
    with urlopen(Request(url, headers={"User-Agent":"ApexRidge/2 art build"}),timeout=90) as r:
        return r.read()

def download(name):
    meta = Path(name+".dat")
    if not meta.exists():
        meta.write_bytes(fetch("https://api.polyhaven.com/files/"+name))
    model = json.loads(meta.read_bytes())['gltf']['1k']['gltf']
    maps = json.loads(meta.read_bytes())
    for key in ("Alpha","leaves_alpha","twig_alpha","twigs_alpha"):
        if key in maps:
            model["include"][name+"-alpha.png"] = maps[key]["1k"]["png"]
    for local, item in {name+".gltf":model, **model['include']}.items():
        target = Path(local)
        target.parent.mkdir(exist_ok=True,parents=True)
        try:
            raw = target.read_bytes() if target.exists() else fetch(item["url"])
            if hashlib.md5(raw).hexdigest() != item['md5']:
                raise ValueError("catalog mismatch")
            target.write_bytes(raw)
            print(local,len(raw))
        except Exception as e:
            print("failed",local,e)
            failures.append(local)

if __name__=="__main__":
    failures=[]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(download,sys.argv[1:]))
    if failures: raise SystemExit(failures)
