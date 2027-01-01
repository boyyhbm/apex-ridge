import {Float32BufferAttribute} from 'three'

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
