import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { sequence } from './fabric.js'

// Replace individual crowns, never an entire tile. Distances use metres and the
// tree's projected height so a 16 m pine stays detailed longer than a sapling.
function specimen(c, root, wind, category, capacity) {
  root.updateWorldMatrix(true,true)
  const box=new T.Box3().setFromObject(root,true)
  const base=box.getCenter(new T.Vector3())
  base.y=box.min.y
  const size=box.max.y-base.y
  const packet=[]
  const matrix=new T.Matrix4(), color=new T.Color(), model=new T.Object3D()
  let count=0
  root.traverse(o=>{
    if(!o.isMesh)return
    const cutout=!!o.material.alphaTest
    const mat=category==='tree_stump_01'?o.material.clone():new T.MeshLambertMaterial({
      map:o.material.map,side:T.DoubleSide,alphaTest:cutout?.145:0,
      alphaToCoverage:cutout&&c.level>=2,
      color:cutout?0xf9ffe3:0xc9bdaf
    })
    if(cutout)mat.onBeforeCompile=s=>{
      s.uniforms.plantTime=wind
      if(category==='hero'||category==='deciduous'){
        s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',
          'diffuseColor.a=1.-pow(max(0.,1.-diffuseColor.a),2.65);\n#include <alphatest_fragment>')
      }
      s.vertexShader='uniform float plantTime;varying float branchLight;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        branchLight=clamp(.5+.5*position.y,0.,1.);
        float gust=sin(plantTime*1.68+instanceMatrix[3].x*.24+instanceMatrix[3].z*.18);
        transformed.x+=.006*branchLight*branchLight*gust;
      `)
      s.fragmentShader='varying float branchLight;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        #if NUM_DIR_LIGHTS > 0
          float trans=pow(max(0.,dot(-normal,directionalLights[0].direction)),1.6);
          outgoingLight+=diffuseColor.rgb*directionalLights[0].color*(.023+.083*trans);
        #endif
        outgoingLight*=.53+.66*branchLight;
        #include <opaque_fragment>
      `)
    }
    // Fractional coverage belongs to the instance, not the shared texture.
    // Two co-located LODs use complementary samples in the overlap interval.
    const blend=new T.InstancedBufferAttribute(new Float32Array(capacity),1)
    blend.setUsage(T.DynamicDrawUsage)
    const shape=new T.BufferGeometry()
    shape.index=o.geometry.index
    for(const [name,attr] of Object.entries(o.geometry.attributes))shape.setAttribute(name,attr)
    shape.setAttribute('plantShare',blend)
    const apply=mat.onBeforeCompile.bind(mat), key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-crown-coverage-'+category
    mat.onBeforeCompile=(s,r)=>{
      apply(s,r)
      s.vertexShader='attribute float plantShare;varying float canopyShare;\n'+s.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\ncanopyShare=plantShare;')
      s.fragmentShader='varying float canopyShare;\n'+s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',`
          #include <clipping_planes_fragment>
          float threshold=fract(52.982*.99996*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(canopyShare>=0.?threshold>canopyShare:threshold<1.+canopyShare)discard;
        `)
    }
    const batch=new T.InstancedMesh(shape,mat,capacity)
    batch.name='Plant / '+category+' / '+root.name
    batch.castShadow=batch.receiveShadow=true
    batch.frustumCulled=false
    batch.count=0
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const basis=new T.Matrix4().makeTranslation(-base.x,-base.y,-base.z).multiply(o.matrixWorld)
    c.scene.add(batch)
    packet.push({batch,basis,blend})
  })
  return {
    add(tree,amount=1,coverage=1){
      if(count>=capacity||amount<=0)return false
      const {p,rotation,shade,h}=tree
      model.position.fromArray(p)
      model.rotation.y=rotation
      const scale=h/size*amount
      model.scale.set(scale*(.78+.43*shade),scale,scale*(.86+.33*shade))
      model.updateMatrix()
      color.setRGB(.72+.40*shade,.75+.33*shade,.71+.36*shade)
      for(const {batch,basis,blend} of packet){
        blend.setX(count,coverage)
        batch.setMatrixAt(count,matrix.multiplyMatrices(model.matrix,basis))
        batch.setColorAt(count,color)
      }
      count++
      return true
    },
    finish(){
      for(const {batch,blend} of packet){
        batch.count=count
        batch.visible=count>0
        if(count) blend.needsUpdate=batch.instanceMatrix.needsUpdate=batch.instanceColor.needsUpdate=true
      }
      count=0
    }
  }
}

export function groves(c,trees,actual,wind) {
  const sources={},packets=[],requests=new Set()
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const register=(k,g)=>{
    if(!g)return
    sources[k]=g.children.map(o=>specimen(c,o,wind,k,k==='deciduous'||k==='conifers'?1024:240))
    packets.push(...sources[k])
  }
  register('hero',c.library.tree_small_02)
  register('conifers',c.forest)
  register('silverFir',c.library.fir_sapling_medium)
  function stream(k){
    if(requests.has(k)||c.signal.aborted)return
    requests.add(k)
    loader.load('living/media/forest-'+k+'.glb',({scene})=>{
      if(!c.signal.aborted)register(k,scene)
      scene.traverse(o=>{
        if(!o.isMesh)return
        if(c.signal.aborted){o.geometry.dispose();o.material.map?.dispose()}
        if(c.signal.aborted||k!=='tree_stump_01'){
          o.material.normalMap?.dispose()
          o.material.roughnessMap?.dispose()
        }
        o.material.dispose()
      })
    },undefined,()=>console.warn("Forest detail unavailable",k))
  }
  stream('deciduous')
  // Only short plants belong at the exposed meadow edge. Taller ones are
  // sheltered by the woody overstorey. Keep road clearance and avoid buildings.
  const rand=sequence(27009),under=[]
  for(const tree of trees){
    const [x,,z]=tree.p, d=Math.hypot(x,z)
    if(d>176||d<94||Math.abs(x)<65&&z<0||Math.abs(x)<31&&z>0||rand()>.42) continue
    for(let i=0;i<4;i++){
      const angle=rand()*6.28, radius=rand()*4.6+.86
      const u=x+radius*Math.sin(angle),v=z+radius*Math.cos(angle)
      if(c.paved(u,v)||u>32&&u<82&&Math.abs(v)<55)continue
      const type=i===0?'shrub_04':i===1?'searsia_lucida':i===2?'fir_sapling':'tree_stump_01'
      const h=[.28,1.56,1.84,.49][i]*(.6+.63*rand())
      if(type==='tree_stump_01'&&rand()>.21)continue
      under.push({type,p:[u,c.forestFloor(u,v)-h*(i===3?.34:.068),v],h,shade:rand(),rotation:angle})
    }
  }
  const key=(arr,t)=>arr?.[Math.floor((t.rotation*.77+t.shade*3.1)%1*arr.length)]
  const heroRadius=[18,25,35,48,64][c.level], mediumRadius=[54,73,109,134,157][c.level]
  const eye=new T.Vector3(),frustum=new T.Frustum(),sphere=new T.Sphere(),clip=new T.Matrix4()
  const candidates=trees.filter(t=>!actual.has(t)&&Math.hypot(t.p[0],t.p[2])<355)
  // Order-independent priority when the camera rises past the forest edge.
  const nearby=[]
  return camera=>{
    eye.copy(camera.position)
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const tree of candidates){
      const h=tree.h
      sphere.center.fromArray(tree.p)
      sphere.center.y+=h*.5
      sphere.radius=h*.81+4
      tree.geometry=0
      const d=eye.distanceTo(sphere.center)
      const reach=mediumRadius*(.68+.047*Math.min(h,14))
      if(d>reach||!frustum.intersectsSphere(sphere)) continue
      tree.range=d
      tree.geometry=T.MathUtils.smoothstep(reach-d,0,.24*reach)
      nearby.push(tree)
    }
    nearby.sort((a,b)=>a.range-b.range)
    for(const t of nearby){
      const oak=t.type==='oak'
      const main=oak?sources.hero:sources.silverFir
      const medium=oak?sources.deciduous:sources.conifers
      const detail=heroRadius*(.82+.42*t.shade)
      const alpha=main ? (medium ? 1-T.MathUtils.smoothstep(t.range,.82*detail,detail) : 1) : 0
      const used=alpha>0&&key(main,t)?.add(t,1,alpha)
      const second=(!used||alpha<1)&&key(medium,t)?.add(t,1,used?alpha-1:t.geometry)
      if(!used&&!second)t.geometry=0
    }
    nearby.length=0
    if(c.level>=1)for(const plant of under){
      sphere.center.fromArray(plant.p)
      sphere.radius=plant.h*1.1
      const d=eye.distanceTo(sphere.center)
      const r=heroRadius*1.49+plant.h*12
      if(d>r+15||!frustum.intersectsSphere(sphere))continue
      if(!sources[plant.type])stream(plant.type)
      else key(sources[plant.type],plant)?.add(plant,T.MathUtils.smoothstep(r-d,0,r*.31))
    }
    for(const batch of packets)batch.finish()
  }
}
