"""Preserve only the two unbranded lamp islands in the original UV atlas."""
from PIL import Image
from io import BytesIO
from pathlib import Path
import struct,sys,json
raw=Path(sys.argv[1]).read_bytes()
length,=struct.unpack_from('<I',raw,12)
j=json.loads(raw[20:20+length])
view=j['bufferViews'][j['images'][j['textures'][6]['source']]['bufferView']]
a=length+28+view.get('byteOffset',0)
src=Image.open(BytesIO(raw[a:a+view['byteLength']])).convert('RGB')
out=Image.new('RGB',src.size)
y=int(src.height*.635)
out.paste(src.crop((0,y,src.width,src.height)),(0,y))
out.save(sys.argv[2],quality=96,method=6)
