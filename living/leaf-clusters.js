import {Float32BufferAttribute,BufferGeometry} from 'three'

// Poly Haven tree_small_02 uses disconnected leaf clusters. Their stems
// must stay put when the coverage of subpixel leaves starts to disappear.
// Scale each cluster about its own centre before uploading the geometry.
export function spreadLeaves(g,amount) {
  const pos=g.attributes.position
  const parent=Int32Array.from({length:pos.count},(_,i)=>i)
  function find(i){
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  const idx=g.index.array
  for(let i=0;i<idx.length;i+=3){
    const j=find(idx[i])
    parent[find(idx[i+1])]=j
    parent[find(idx[i+2])]=j
  }
  const out=new Float32Array(pos.count*3)
  const sum=new Float32Array(pos.count*4)
  for(let i=0;i<pos.count;i++){
    const j=find(i)*4
    for(let k=0;k<3;k++)sum[j+k]+=pos.getComponent(i,k)
    sum[j+3]++
  }
  for(let i=0;i<pos.count;i++){
    const j=find(i)*4
    for(let k=0;k<3;k++){
      const centre=sum[j+k]/sum[j+3]
      out[3*i+k]=centre+(pos.getComponent(i,k)-centre)*amount
    }
  }
  g.setAttribute('position',new Float32BufferAttribute(out,3))
  g.computeBoundingSphere()
}

// The reduced stem retains sparse individual twigs. Add bent groups of
// leaves around branch tips, in tree space, with an open centre and a
// separate upper surface for high cameras. No camera-facing geometry here.
export function broadleafCrown(c,size){
  const vertices=[],uv=[],indices=[],brightness=[]
  for(let i=0;i<16;i++){
    const a=2.39996*i
    const radius=.189-.007*i
    const cy=.61+.017*i+.045*Math.sin(1.7*i)
    const w=.391+.076*Math.sin(3.88*i)
    const x=radius*Math.cos(a),z=radius*Math.sin(a)
    const tilt=.23+.042*i
    for(let j=0;j<3;j++)for(let k=0;k<3;k++){
      const origin=vertices.length/3
      const u=(k-1)*w*.53,v=(j-1)*.153
      const side=v*Math.sin(tilt)+.033*Math.sin(a+1.6*k)
      const y=cy+v*Math.cos(tilt)-.043*(k-1)**2+.049*Math.cos(2.2*j+a)
      vertices.push(size*(x+side*Math.cos(a)-u*Math.sin(a)),size*y,size*(z+side*Math.sin(a)+u*Math.cos(a)))
      const s=.01+k*.487,t=.265+.355*j
      uv.push(...(c.tex.forestAtlas?[(3+s)/4,(2+t)/9]:[s,t]))
      const b=.62+.65*(cy-.52)+.1*j
      brightness.push(b*.84,b,b*.78)
      if(j<2&&k<2)indices.push(origin,origin+1,origin+4,origin,origin+4,origin+3)
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new Float32BufferAttribute(brightness,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
