import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { sequence } from './fabric.js'
import { crowns } from './crowns.js'
import { spreadLeaves } from './leaf-clusters.js'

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
    const oak=category==='hero'||category==='deciduous'
    const mat=category==='tree_stump_01'?o.material.clone():new T.MeshLambertMaterial({
      map:o.material.map,side:T.DoubleSide,alphaTest:cutout?(oak?.08:.148):0,
      alphaToCoverage:cutout&&c.level>=2&&!oak,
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
    if(oak&&cutout)spreadLeaves(shape,category==='hero'?1.43:1.75)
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
    batch.castShadow=!c.eco&&['deciduous','conifers','silverFir'].includes(category)
    batch.receiveShadow=true
    batch.userData.vegetation=true
    batch.count=0
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const basis=new T.Matrix4().makeTranslation(-base.x,-base.y,-base.z).multiply(o.matrixWorld)
    c.scene.add(batch)
    packet.push({batch,basis,blend})
  })
  return {
    triangles:packet.reduce((s,{batch})=>s+batch.geometry.index.count/3,0),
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
        if(count){
          batch.computeBoundingSphere()
          for(const attribute of [blend,batch.instanceMatrix,batch.instanceColor]){
            attribute.clearUpdateRanges()
            attribute.addUpdateRange(0,count*attribute.itemSize)
            attribute.needsUpdate=true
          }
        }
      }
      count=0
    }
  }
}

// Cost is the actual triangle count of each source, including secondary
// primitives. Do not spend the entire foliage budget on one specimen.
export const forestBudget = c=>c.eco?23000:[56000,122000,274000,515000,890000][c.level]
const smooth=T.MathUtils.smoothstep

function undergrowth(c,trees){
  const rand=sequence(27009),under=[]
  function seed(type,x,z,h,y){
    under.push({type,p:[x,y??c.forestFloor(x,z)-h*.06,z],h,shade:rand(),rotation:rand()*6.28})
  }
  for(const tree of trees){
    const [x,,z]=tree.p, d=Math.hypot(x,z)
    if(tree.h===6.6&&d<38){
      tree.p[1]=.13
      seed('shrub_02',x+.94,z+.7,.96,.15)
      seed('shrub_02',x-.76,z-.76,.78,.15)
    }
    if(d>176||d<94||Math.abs(x)<65&&z<0||Math.abs(x)<31&&z>0||rand()>.42)continue
    for(let i=0;i<5;i++){
      const angle=rand()*6.28, radius=rand()*4.6+.86
      const u=x+radius*Math.sin(angle),v=z+radius*Math.cos(angle)
      if(c.paved(u,v)||u>32&&u<82&&Math.abs(v)<55)continue
      const type=['shrub_04','searsia_lucida','fir_sapling','tree_stump_01','grass_medium_02'][i]
      const h=[.28,1.56,1.84,.49,.48][i]*(.6+.63*rand())
      if(type==='tree_stump_01'&&rand()>.21)continue
      seed(type,u,v,h,c.forestFloor(u,v)-h*(i===3?.34:.068))
    }
  }
  for(const [x,z,r] of [[-19,51,3],[17,62,3],[-32,61,6],[32,71,7],[59,66,8],[60,33,3],
      [-59,7,4],[-54,-11,4],[12,-34,3],[73,-38,3],[55,38,3]]){
    if(!c.paved(x,z))seed('pine_sapling_small',x,z,2.1+rand()*2.2)
    for(let i=0;i<7;i++){
      const a=rand()*6.28,d=r*rand(),u=x+d*Math.cos(a),v=z+d*Math.sin(a)
      if(!c.paved(u,v))seed(i%2?'grass_medium_02':'shrub_02',u,v,i%2?.28+rand()*.32:.76+rand()*.86)
    }
  }
  return under
}

export function groves(c,trees,wind) {
  const sources={},packets=[],requests=new Set()
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const planes=crowns(c,trees.length,wind)
  let dirty=true
  function register(k,g) {
    if(!g)return
    const n=k==='hero'?16:k==='deciduous'||k==='conifers'?192:64
    sources[k]=g.children.map(o=>specimen(c,o,wind,k,n))
    packets.push(...sources[k])
    dirty=true
  }
  register('hero',c.library.tree_small_02)
  register('conifers',c.forest)
  register('silverFir',c.library.fir_sapling_medium)
  for(const k of ['deciduous','shrub_02','grass_medium_02','pine_sapling_small'])register(k,c.library[k])
  async function stream(k){
    if(requests.has(k)||c.signal.aborted)return
    requests.add(k)
    try{
      const response=await fetch('living/media/forest-'+k+'.glb',{signal:c.signal})
      if(!response.ok)throw Error(response.status)
      const {scene}=await loader.parseAsync(await response.arrayBuffer(),'')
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
    }catch{if(!c.signal.aborted)console.warn('Forest detail unavailable',k)}
  }
  const under=c.level>0?undergrowth(c,trees):[]
  const cells=new Map(),rand=sequence(41082)
  const sphere=new T.Sphere()
  for(const tree of trees){
    const [x,y,z]=tree.p
    const key=Math.floor(x/52)+128*Math.floor(z/52)
    if(!cells.has(key))cells.set(key,{box:new T.Box3(),items:[]})
    const cell=cells.get(key)
    const shape=tree.type==='oak'?2:rand()<(tree.h<9?.81:.70)?0:1
    const selected=rand()
    tree.variant=shape*4+Math.floor(rand()*4)
    if(shape===0&&selected<.42)tree.variant=3
    if(shape===2&&selected<(Math.hypot(x,z)<130?.78:.4))tree.variant=11
    tree.width=[.58,.54,.88][shape]*(.82+rand()*.39)
    sphere.center.set(x,y+tree.h*.5,z)
    sphere.radius=tree.h*.85
    cell.box.expandByPoint(sphere.center)
    cell.radius=Math.max(cell.radius||0,sphere.radius)
    cell.items.push(tree)
  }
  for(const cell of cells.values())cell.box.expandByScalar(cell.radius)
  const key=(arr,t)=>arr?.[Math.floor((t.rotation*.77+t.shade*3.1)%1*arr.length)]
  const eye=new T.Vector3(),frustum=new T.Frustum(),clip=new T.Matrix4(),last=new T.Matrix4()
  const visible=[],nearby=[],stands=[]
  const reach=c.eco?34:[49,66,90,116,146][c.level]
  const detail=[0,0,26,38,52][c.level]
  return camera=>{
    planes.lighting()
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(!dirty&&last.equals(clip))return
    last.copy(clip)
    dirty=false
    eye.copy(camera.position)
    const view=c.view?.frustum||frustum.setFromProjectionMatrix(clip)
    const interior=c.view?.interior
    const limit=interior==='studio'?0:c.eco?745:1070
    for(const cell of cells.values()){
      if(!view.intersectsBox(cell.box))continue
      cell.d=cell.box.distanceToPoint(eye)
      if(cell.d<limit)stands.push(cell)
    }
    stands.sort((a,b)=>a.d-b.d)
    for(const cell of stands){
      for(const tree of cell.items){
        const h=tree.h
        sphere.center.fromArray(tree.p)
        sphere.center.y+=h*.5
        sphere.radius=h*.85
        if(!view.intersectsSphere(sphere))continue
        const d=eye.distanceTo(sphere.center)
        tree.geometry=0
        visible.push(tree)
        if(d>reach*1.35)continue
        const r=reach*(.52+.052*Math.min(h,15))
        if(d>=r)continue
        tree.range=d
        tree.priority=d/(h+4)
        tree.cover=1
        nearby.push(tree)
      }
    }
    nearby.sort((a,b)=>a.priority-b.priority)
    const budget=forestBudget(c)*(interior?.58:1)
    let main=budget*.46, medium=budget*.43
    for(const t of nearby){
      const oak=t.type==='oak'
      const hero=key(oak?sources.hero:sources.silverFir,t)
      const model=key(oak?sources.deciduous:sources.conifers,t)
      const r=detail*(.73+.04*t.h)
      if(oak&&!model)stream('deciduous')
      const alpha=hero&&t.range<r&&main>=hero.triangles?1:0
      if(alpha>0&&hero.add(t,1,alpha)){
        main-=hero.triangles
        t.geometry=alpha
      }
      if(t.geometry<1&&model&&medium>=model.triangles&&model.add(t,1,t.geometry?t.geometry-1:t.cover)){
        medium-=model.triangles
        t.geometry=alpha>0?1:t.cover
      }
    }
    let available=budget*.11
    for(const plant of under){
      sphere.center.fromArray(plant.p)
      sphere.radius=plant.h*1.1
      const d=eye.distanceTo(sphere.center)
      const r=18+plant.h*14+.48*detail
      if(d>r||!view.intersectsSphere(sphere))continue
      if(!sources[plant.type]){
        if(!['shrub_02','grass_medium_02','pine_sapling_small'].includes(plant.type))stream(plant.type)
        continue
      }
      const model=key(sources[plant.type],plant)
      if(model.triangles<=available&&model.add(plant,smooth(r-d,0,r*.31)))available-=model.triangles
    }
    for(const batch of packets)batch.finish()
    for(const t of visible)if(t.geometry<1)planes.add(t)
    planes.finish()
    visible.length=nearby.length=stands.length=0
  }
}
