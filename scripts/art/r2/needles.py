"""Resample the photographed spruce twig on the occupied cells of each crown.
Positions and density come only from the source mesh. No billboard rotation.
"""
import json,numpy as np
name='fir_sapling_medium'
doc=json.load(open(name+'.gltf'))
rng=np.random.default_rng(411)
def norm(x):
    return x/np.linalg.norm(x)
for m in doc['meshes']:
    a=doc['accessors'][m['primitives'][1]['attributes']['POSITION']]
    view=doc['bufferViews'][a['bufferView']]
    xyz=np.memmap(name+'.bin',mode='r',dtype='<f4',offset=a.get('byteOffset',0)+view.get('byteOffset',0),shape=(a['count'],3))
    step=.265
    cells,g,n=np.unique(np.floor(xyz/step).astype(int),axis=0,return_inverse=True,return_counts=True)
    mid=np.array([np.bincount(g.ravel(),weights=v)/n for v in xyz.T]).T
    pos,nor,uv,ind=[],[],[],[]
    for p,count in zip(mid,n):
        if count<19:continue
        radial=norm(p*[1,0,1])
        tangent=np.cross([0,1,0],radial)
        # Work in the local branch frame. Fit a two-segment bent shoot to each cell.
        forward=norm(radial+[0,rng.uniform(-.45,.42),0]+tangent*rng.uniform(-.42,.42))
        span=step*np.clip((count/130)**.2,.73,1.26)*rng.uniform(1.7,2.4)
        tilt=rng.uniform(-1.35,1.35)
        side=norm(np.cross([0,1,0],forward))
        side=side*np.cos(tilt)+np.cross(forward,side)*np.sin(tilt)
        up=np.cross(forward,side)
        start=len(pos)//3
        for row in range(3):
            for lr in [-1,1]:
                bend=(row-1)**2*.087
                q=p+span*((row-1)*forward*.49+side*.398*lr-up*bend)
                pos.extend(q)
                nor.extend(norm(up*.51+radial*.71+forward*(row-1)*.25+[0,.5,0]))
                uv.extend([.468+lr*.16,.787-.191*row])
        for k in [start,start+2]:
            ind.extend([k,k+2,k+1,k+1,k+2,k+3])
    print(m['name'],len(ind)//3)
    with open(m['name']+'.json','w') as f:json.dump(dict(POSITION=pos,NORMAL=nor,TEXCOORD_0=uv,indices=ind),f,default=float)
