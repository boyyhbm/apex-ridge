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

// The camera index above clips the back of the mountain. A local cube needs
// all 360 degrees, but a six-face, 256 px capture cannot resolve every rock.
// Reuse the full-resolution position, UV and normal buffers, sample complete
// rings, and keep the road apron intact for the lower hemisphere.
export function reflectionTerrain(geometry,cols,rows,inner) {
  const shape=new T.BufferGeometry()
  for (const [k,v] of Object.entries(geometry.attributes))shape.setAttribute(k,v)
  const indices=[],step=Math.max(2,Math.ceil(cols/124))
  for(let j=0;j<rows;) {
    const next=Math.min(rows,j+(j<inner?4:step))
    for(let i=0;i<cols;i+=step) {
      const k=i+step<cols?i+step:0
      indices.push(j*cols+i,next*cols+i,j*cols+k, j*cols+k,next*cols+i,next*cols+k)
    }
    j=next
  }
  shape.setIndex(indices)
  shape.computeBoundingSphere()
  return shape
}
