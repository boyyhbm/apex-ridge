import * as T from 'three'

// One bucket instance per visible place. The original extrusion remains the
// middle LOD, and a single notched fascia per row carries the distant colour.
export function stand(c) {
  const group=c.spaces.circuits.group
  const benches=group.children.find(o=>o.material===c.m.bench)
  if(!benches)return
  const localClip=new T.Matrix4(), frustum=new T.Frustum()
  const slabs=[]
  for(let j=0;j<18;j++)for(let i=0;i<9;i++) {
    const x=(i-4)*10.2, y=j*.48+.66, z=6.9-.83*j
    slabs.push({
      bounds:new T.Box3(new T.Vector3(x-4.55,y,z-.32),new T.Vector3(x+4.55,y+.86,z+.32)),
      start:(j*9+i)*17,show:false
    })
  }
  let source, mould, pending=false, failed=false
  async function load() {
    pending=true
    try {
      const file=await fetch('living/media/rooms/seat.glb',{signal:c.signal})
      if(!file.ok)throw Error('Missing press seat')
      const data=await file.arrayBuffer()
      c.signal.throwIfAborted()
      const {scene}=await c.loader.parseAsync(data,'')
      const bucket=scene.children[0]
      bucket.material.dispose()
      if(c.signal.aborted)bucket.geometry.dispose()
      else mould=bucket.geometry
    } catch (e) {
      failed=true
      if(!c.signal.aborted)console.warn('Using the stadium seat proxy',e)
    } finally {pending=false}
  }
  c.signal.addEventListener('abort',()=>{
    if(mould && c.rows?.geometry!==mould)mould.dispose()
    if(source && c.rows?.geometry!==source.low)source.low.dispose()
  },{once:true})
  const range=c.eco?43:[63,84,108,136,157][c.level]
  const detail=c.eco?0:[23,29,44,55,66][c.level]
  c.updateRows=camera=>{
    const mesh=c.rows
    if(!mesh)return
    if(!source) {
      source={low:mesh.geometry,matrices:mesh.instanceMatrix.array.slice(),colors:mesh.instanceColor.array.slice()}
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    const distance=camera.position.distanceTo(group.position)
    benches.visible=distance>=range
    if(benches.visible||c.view?.interior){mesh.visible=false;return}
    if(detail>0 && distance<detail+8 && !mould && !pending && !failed)load()
    const shape=distance<detail&&mould?mould:source.low
    if(mesh.geometry!==shape) {
      mesh.geometry=shape
      mesh.material.vertexColors=shape===mould
      mesh.material.needsUpdate=true
    }
    group.updateWorldMatrix(true,false)
    localClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(group.matrixWorld)
    frustum.setFromProjectionMatrix(localClip)
    let changed=false
    for(const section of slabs) {
      const show=frustum.intersectsBox(section.bounds)
      if(show!==section.show)changed=true
      section.show=show
    }
    if(changed) {
      let count=0
      for(const {start,show} of slabs) {
        if(!show)continue
        mesh.instanceMatrix.array.set(source.matrices.subarray(start*16,(start+17)*16),count*16)
        mesh.instanceColor.array.set(source.colors.subarray(start*3,(start+17)*3),count*3)
        count+=17
      }
      mesh.count=count
      if(count) {
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceColor.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0,count*16)
        mesh.instanceColor.addUpdateRange(0,count*3)
        mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
      }
    }
    mesh.visible=mesh.count>0 && slabs.some(section=>section.show)
  }
  const seat=c.m.bench
  seat.color.setHex(0xffffff)
  seat.customProgramCacheKey=()=> 'banked-seating'
  seat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 bank;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n bank=position;')
    shader.fragmentShader='varying vec3 bank;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float row=floor((bank.y-.55)/.48);
      float red=max(1.-step(.25,abs(row-4.)),1.-step(.25,abs(row-13.)));
      float section=floor(bank.x/10.2+.5);
      vec3 colour=mix(vec3(.029,.044,.061),vec3(.066,.084,.093),mod(section,2.));
      float phase=abs(fract((bank.x-section*10.2)/.53)-.5);
      float notch=smoothstep(.03,.11,phase);
      diffuseColor.rgb=mix(colour,vec3(.281,.034,.023),red)*mix(1.-.49*notch, .91, smoothstep(.16,.53,fwidth(bank.x)));
    `)
  }
}

// Separate kinematics from topology. The 17 motors are one dynamic instance
// buffer. A stationary screen leaves its transforms untouched.
export function fins(c) {
  if(!c.fins.length)return
  const batch=new T.InstancedMesh(new T.BoxGeometry(.103,4.32,.83),c.m.steel,c.fins.length)
  batch.name='Solar fins'
  batch.castShadow=batch.receiveShadow=true
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  c.spaces.settings.group.add(batch)
  const pose=new T.Matrix4()
  let previous
  c.updateFins=(s,t)=>{
    if(s<.0001)s=0
    if(s===0 && previous===0)return
    previous=s
    c.fins.forEach((point,i)=>{
      const yaw=-.42+s*(.94+.23*Math.sin(i*.27+t))
      batch.setMatrixAt(i,pose.makeRotationY(yaw).setPosition(point))
    })
    batch.instanceMatrix.needsUpdate=true
    if(!batch.boundingSphere) {
      batch.computeBoundingSphere()
      batch.boundingSphere.radius+=1
    }
  }
  c.updateFins(0,0)
}
