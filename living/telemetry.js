// Attach only when the user requests measurements. All times here are client
// submission costs; compilation can continue asynchronously inside the driver.
export function observe(c) {
  const {renderer:r}=c,gl=r.getContext()
  let group, stats
  const counter=()=>({calls:0,triangles:0})
  const begin=()=>{
    group='reflection'
    stats={main:counter(),shadow:counter(),reflection:counter(),transparent:counter(),
      cutout:counter(),instances:0,linked:0,linkMs:0,uploads:0,uploadMs:0}
  }
  begin()
  const original=r.renderBufferDirect
  r.renderBufferDirect=function(camera,scene,g,m,o,b){
    const info=r.info.render,t=info.triangles,n=info.calls
    original.call(r,camera,scene,g,m,o,b)
    const phase=group==='reflection'?group:camera===c.camera?'main':'shadow'
    const add=kind=>{stats[kind].triangles+=info.triangles-t;stats[kind].calls+=info.calls-n}
    add(phase)
    if(phase==='main'){
      if(m.transparent)add('transparent')
      if(m.alphaTest)add('cutout')
      if(o.isInstancedMesh)stats.instances+=o.count
    }
  }
  const old={}
  for(const name of ['compileShader','linkProgram','texImage2D','texSubImage2D','compressedTexImage2D','compressedTexSubImage2D']){
    const shader=name==='compileShader'||name==='linkProgram'
    old[name]=gl[name]
    gl[name]=function(...args){
      const start=performance.now()
      const v=old[name].apply(gl,args)
      stats[shader?'linkMs':'uploadMs']+=performance.now()-start
      if(name==='linkProgram')stats.linked++
      if(!shader)stats.uploads++
      return v
    }
  }
  return {begin,primary(){group='primary'},data:()=>stats,
    stop(){r.renderBufferDirect=original;Object.assign(gl,old)}}
}
export function resident(c) {
  const maps=new Map(),vertices=new Set(),rt=new Set()
  let buffers=0
  function buffer(a){
    const arr=a?.isInterleavedBufferAttribute?a.data.array:a?.array
    if(arr&&!vertices.has(arr.buffer)){vertices.add(arr.buffer);buffers+=arr.buffer.byteLength}
  }
  function map(t){
    if(!t?.isTexture||maps.has(t.source))return
    const image=t.image
    if(t.isRenderTargetTexture){rt.add(t);return}
    if(!image?.width)return
    const component=t.type===1016?2:t.type===1015?4:1
    const n=t.format===1028?1:t.format===1030?2:4
    maps.set(t.source,t.isCompressedTexture?t.mipmaps.reduce((a,m)=>a+m.data.byteLength,0):
      image.width*image.height*component*n*(t.generateMipmaps?4/3:1))
  }
  c.scene.traverse(o=>{
    if(o.geometry){
      buffer(o.geometry.index)
      for(const a of Object.values(o.geometry.attributes))buffer(a)
      buffer(o.instanceMatrix);buffer(o.instanceColor)
    }
    const mat=o.material
    if(mat)for(const m of Array.isArray(mat)?mat:[mat]){
      for(const tex of Object.values(m))map(tex)
      if(m.uniforms)for(const u of Object.values(m.uniforms))map(u.value)
    }
  })
  for(const t of Object.values(c.tex))map(t)
  map(c.scene.environment)
  const mapBytes=Math.ceil([...maps.values()].reduce((a,b)=>a+b,0))
  const gl=c.renderer.getContext(),samples=gl.getParameter(gl.SAMPLES)||1
  const framebuffer=gl.drawingBufferWidth*gl.drawingBufferHeight*(8*samples+4)
  const shadow=c.sun.shadow.mapSize.x**2*8
  const pmrem=n=>Math.max(3*n,336)*4*n*8
  const sky=c.scene.environment?pmrem(c.scene.environment.image.width/4):0
  const probes=(c.probeState?.()||[]).reduce((a,[,n])=>a+pmrem(n),0)+6*(c.probeScratch?.()||0)**2*12
  return {buffers,mapBytes,shadow,sky,probes,framebuffer,total:buffers+mapBytes+shadow+sky+probes+framebuffer}
}
