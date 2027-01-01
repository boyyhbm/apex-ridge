"""Resolve Cycles' floating-point radiance before runtime. Never filter across UV islands."""
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, median_filter

folder = Path(sys.argv[1])
target = Path(sys.argv[2]) if len(sys.argv)>2 else Path('living/media/rooms')
target.mkdir(parents=True,exist_ok=True)
charts = json.loads((folder/'charts.json').read_text())
assert len(charts)==118

def smooth(a, sigma):
    return gaussian_filter(a, (sigma, sigma, 0), mode='nearest')

def resolve(name):
    source=np.load(folder/(name+'.npy'))[::-1,:,:3]
    assert source.shape==(1024,1024,3) and np.isfinite(source).all()
    result=np.zeros_like(source)
    for zone, material, x,y,w,h in charts:
        # Filter Monte Carlo variance in log space. An edge guide made from a
        # shorter kernel keeps the base of posts, cabinet feet and wall returns.
        raw=source[y:y+h,x:x+w]
        middle=median_filter(raw, size=(3,3,1), mode='nearest')
        fenced=np.minimum(raw, middle*1.65+.08)
        a=np.log1p(8*smooth(fenced,.72))
        mean=smooth(a,1.9)
        variance=np.maximum(0,smooth(a*a,1.9)-mean*mean)
        threshold=.043 if name=='Sky' else .026
        ratio=variance/(variance+threshold)
        # Blend toward the local solution only near high contrast features.
        field=np.expm1(mean+(a-mean)*ratio*.78)/8
        # Replicate a chart's own edge on all four sides, including corners.
        result[y-4:y+h+4,x-4:x+w+4]=np.pad(field,((4,4),(4,4),(0,0)),mode='edge')
    return result[::-1]

basis=np.concatenate([resolve('Sky'),resolve('LED')],axis=0)
assert np.max(basis)<(2**9-1)/8
for scale in (1,2):
    n=1024//scale
    field=basis.reshape(2*n,scale,n,scale,3).mean((1,3))
    packed=np.rint(255/9*np.log2(1+8*field)).astype('uint8')
    bias=(2**(packed.astype(float)*9/255)-1)/8-field
    assert np.max(np.abs(bias)/(field+.125))<=.0124
    path=target/('transfer-'+str(n)+'.webp')
    Image.fromarray(packed).save(path,lossless=True,method=6)
    assert np.array_equal(np.asarray(Image.open(path)),packed)
    print(path, path.stat().st_size, 'mean bias',float(np.mean(bias)))

# CC0 Poly Haven reflectance statistics, in the same metric UV frame as the
# normal detail. The three scalar channels are data, never sRGB in the shader.
for pixels in [256,512]:
    channels=[]
    for key in ['garage_floor_Diffuse','garage_floor_Rough','painted_concrete_02_Diffuse']:
        with Image.open(Path('fidelity')/(key+'.webp')) as tex:
            channels.append(tex.convert('L').resize((pixels,pixels),Image.Resampling.LANCZOS))
    packed=Image.merge('RGB',channels)
    packed.save(target/('finish-'+str(pixels)+'.webp'),lossless=True,method=6)
