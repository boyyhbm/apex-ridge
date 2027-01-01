import * as T from 'three'

// Partition the already-welded survey, preserving vertex normals and contact
// heights on sector boundaries. The GPU gets one index range, updated only
// when a cell enters or leaves the frustum, and no seam skirts or extra draws.
export function terrainSectors(g,cols,radii){
  const pos=g.attributes.position
  const src=g.index.array
  const sectors=[]
  const point=new T.Vector3()
  let first=1
  for(const distance of [124,240,470,820,1320,Infinity]){
    let end=first
    while(end<radii.length&&radii[end]<=distance)end++
    const count=distance<180?8:24
    for(let i=0;i<count;i++){
      const left=Math.floor(i*cols/count),right=Math.floor((i+1)*cols/count)
      const indices=new src.constructor((right-left)*(end-first)*6)
      const box=new T.Box3()
      for(let j=first;j<end;j++){
        const start=((j-1)*cols+left)*6
        indices.set(src.subarray(start,start+(right-left)*6),(j-first)*(right-left)*6)
      }
      for(const k of indices)box.expandByPoint(point.fromBufferAttribute(pos,k))
      sectors.push({box,indices,visible:true})
    }
    first=end
  }
  g.index.setUsage(T.DynamicDrawUsage)
  return view=>{
    if(!view||view.interior==='studio')return
    let changed=false
    for(const sector of sectors){
      const inView=view.frustum.intersectsBox(sector.box)
      if(sector.visible!==inView){changed=true;sector.visible=inView}
    }
    if(!changed)return
    let n=0
    for(const sector of sectors)if(sector.visible){
      src.set(sector.indices,n)
      n+=sector.indices.length
    }
    g.index.clearUpdateRanges()
    if(n){g.index.addUpdateRange(0,n);g.index.needsUpdate=true}
    g.setDrawRange(0,n)
  }
}
