"""Pack linear Cycles irradiance into lossless, filterable RGB logarithmic maps.
Use the same decode function as the existing automotive workshop.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

def encode(folder,target):
    for source in ['Sky','LED']:
        light=np.load(folder/(source+'.npy'))[:,:,:3]
        assert np.isfinite(light).all() and np.amax(light) < (2**9-1)/8
        assert light.shape[0] == light.shape[1] and np.mean(light)>.01
        # The three-pixel guard is wider than this filter footprint. Smooth only
        # Monte Carlo noise in the lighting field, never the material detail.
        field=gaussian_filter(light,(.85,.85,0.),truncate=2.8)
        code=np.rint(255./9.*np.log2(1.+8.*np.maximum(0.,field))).astype(np.uint8)
        bias=(2**(code.astype(float)*9/255)-1)/8-field
        assert np.max(np.abs(bias)/(field+.125)) <= .0124
        file=target/('studio-'+source.lower()+'.png')
        Image.fromarray(code).save(file,compress_level=8)
        print(file,'peak',round(float(np.amax(light)),3),'linear encoding bias',round(np.mean(bias),6))

if __name__=="__main__":
    encode(Path(sys.argv[1]),Path("living/media"))
