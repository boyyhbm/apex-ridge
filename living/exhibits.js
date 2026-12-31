import { assetURL } from '../src/asset-url.js'
import * as T from 'three'
import { standard, v, sequence } from './fabric.js'

// Meshopt source vertices are quantised. Apply each node's basis before joining
// submeshes by finish, including inverse transpose for the wheel normals.
function parts(source, full = false) {
  const finishes = {
    paint: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.49,
      roughness: 0.27,
      clearcoat: 1,
      clearcoatRoughness: 0.095,
    }),
    rubber: standard(0x1e2022, 0, 0.81),
    trim: standard(0x27292a, 0.44, 0.38),
    lens: standard(0xc0ccd0, 0.77, 0.15),
    rotor: standard(0x747579, 0.69, 0.36),
    brake: standard(0xa41f0e, 0.32, 0.4),
    glass: new T.MeshPhysicalMaterial({
      color:0x5e808a,metalness:.18,roughness:.052,ior:1.52,transparent:true,
      opacity:.31,depthWrite:false,forceSinglePass:true,specularIntensity:1,clearcoat:1,clearcoatRoughness:.032,
    }),
    alloy: standard(0xa6a7a7,.87,.24),
    optic:standard(0xb7c5c7,.26,.09,{transparent:true,opacity:.43,depthWrite:false}),
    cabin:standard(0x3e4144,.035,.68),
  }
  const packets = {}
  source.updateMatrixWorld(true)
  source.traverse((m) => {
    if (!m.isMesh) return
    const name = m.name
    const k = /^rim/.test(name)?'alloy'
      : /^lens/.test(name)?'optic'
      : name==='black'?'cabin'
      : /paint/.test(name)
      ? 'paint'
      : /^tyre/.test(name)
        ? 'rubber'
        : /red|caliper|brake/.test(name)
          ? 'brake'
          : /glass/.test(name)
            ? 'glass'
            : /steel/.test(name)
              ? 'rotor'
              : /rim|chrome|lamp|lens/.test(name)
                ? 'lens'
                : 'trim'
    const { p, n, f, ao } = (packets[k] ??= { p: [], n: [], f: [], ao:[] })
    const { position, normal } = m.geometry.attributes,
      base = p.length / 3,
      basis = new T.Matrix3().getNormalMatrix(m.matrixWorld),
      a = v()
    for (let i = 0; i < position.count; i++) {
      const vis=m.geometry.attributes.color
      const r=vis?Math.max(.22,vis.getX(i)):1
      ao.push(r,r,r)
      a.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld).toArray(p, p.length)
      a.fromBufferAttribute(normal, i).applyNormalMatrix(basis).toArray(n, n.length)
    }
    const index = m.geometry.index
    for (let i = 0; i < index.count; i += 3)
      f.push(base + index.getX(i), base + index.getX(i + 1), base + index.getX(i + 2))
  })
  return Object.entries(packets).map(([k, { p, n, f, ao }]) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    g.setIndex(f)
    const mat = finishes[k]
    mat.name=k
    if(full&&k!=='glass'){
      g.setAttribute('color',new T.Float32BufferAttribute(ao,3))
      mat.vertexColors=true
    }
    mat.side = k==='glass'?T.FrontSide:T.DoubleSide
    return { g, mat, tint: k === 'paint' }
  })
}

// Cars share geometry but not reflection volumes. A garage finish must
// never leak onto a passing vehicle or a museum plinth.
export function displays(c,inst,group,model){
  const source=c.library[model]
  const medium=source?parts(source):null
  const bins=new Map(), empty=new T.Matrix4().makeScale(0,0,0)
  const rows=[]
  let full, loading=false, failed=false
  c.modelsLoaded ||= new Set()
  async function fetchDetail(){
    loading=true
    try{
      const data=await c.loader.loadAsync(assetURL(model+'.glb'))
      if(c.signal.aborted)return
      full=parts(data.scene,true)
      c.modelsLoaded.add(model)
    }catch(error){
      failed=true
      console.warn('Display geometry',model,error)
    }finally{loading=false}
  }
  function release(bin){
    for(const obj of bin.objects){
      obj.removeFromParent()
      obj.material.dispose()
      obj.dispose()
    }
    bins.delete(bin.key)
  }
  function make(tier,room){
    const key=tier+'/' + (room?.id || 'exterior')
    if(bins.has(key)) return bins.get(key)
    const objects=(tier===2?full:medium).map(({g,mat,tint})=>{
      const finish=mat.clone()
      const batch=new T.InstancedMesh(g,finish,group.length)
      batch.count=0
      batch.userData.body=tint
      batch.userData.fleet=true
      batch.name=model+'/'+key+'/'+mat.name
      batch.castShadow=!finish.transparent
      batch.receiveShadow=true
      batch.visible=false
      if(room)c.projectRoom(finish,room)
      c.scene.add(batch)
      return batch
    })
    const bin={objects,key,count:0,signature:'',tick:0}
    bins.set(key,bin)
    return bin
  }
  group.forEach((car,i)=>{
    if(car.role)return
    const pose=new T.Matrix4(),color=new T.Color()
    inst.getMatrixAt(i,pose)
    inst.getColorAt(i,color)
    rows.push({i,pose,color,location:new T.Vector3().setFromMatrixPosition(pose),mobile:!car.p,tier:0})
  })
  const discard=()=>{
    for(const bin of bins.values())release(bin)
    for(const v of [...(medium||[]),...(full||[])]){v.g.dispose();v.mat.dispose()}
  }
  c.signal.addEventListener('abort',discard,{once:true})
  const range=[30,42,55,72,92][c.level],hero=[12,15,20,26,34][c.level]
  return ()=>{
    for(const bin of bins.values()){bin.count=0;bin.tick++}
    let closest=Infinity
    for(const row of rows){
      const {i,pose,color,location,mobile}=row
      if(mobile){
        inst.getMatrixAt(i,pose)
        location.setFromMatrixPosition(pose)
      }
      const d=c.camera.position.distanceTo(location)
      closest=Math.min(closest,d)
      if(!full&&!failed&&!loading&&d<hero+12)fetchDetail()
      const tier=full&&d<hero+(row.tier===2?3:0)?2:medium&&d<range+(row.tier?4:0)?1:0
      // Missing optional meshes should not expose the distant impostor in a close shot.
      const hidden=tier>0 || d<29
      if(hidden!==row.hidden || mobile){
        inst.setMatrixAt(i,hidden?empty:pose)
        inst.instanceMatrix.needsUpdate=true
        row.hidden=hidden
      }
      row.tier=tier
      if(!tier)continue
      if(!mobile && row.room===undefined)row.room=c.roomOf?.(location) || null
      const bin=make(tier,row.room)
      for(const obj of bin.objects){
        obj.setMatrixAt(bin.count,pose)
        if(obj.userData.body)obj.setColorAt(bin.count,color)
      }
      bin.count++
      bin.tick=0
    }
    for(const bin of bins.values()){
      if(bin.tick>160){release(bin);continue}
      for(const obj of bin.objects){
        obj.visible=!!bin.count
        if(!obj.visible)continue
        obj.count=bin.count
        obj.instanceMatrix.needsUpdate=true
        if(obj.instanceColor)obj.instanceColor.needsUpdate=true
        obj.computeBoundingSphere()
      }
    }
    if(full && closest>hero+57){
      for(const bin of bins.values())if(bin.key.startsWith('2/'))release(bin)
      for(const {g,mat} of full){g.dispose();mat.dispose()}
      full=null
      c.modelsLoaded.delete(model)
    }
  }
}

// Parametric furniture from the Blender shop drawings. Batch by workshop,
// material and component so each building has its own bounds.
export function fittingShop(c) {
  const list = new Map()
  const mount = new T.Object3D()
  c.fit = (w, key, finish, x, y, z, yaw = 0, tilt = 0, scale = 1, tint = 0xffffff) => {
    const source = c.library.fittings?.getObjectByName(key)
    if (!source) return
    if (!list.has(w)) list.set(w, new Map())
    const sets = list.get(w)
    const part = sets.get(key + finish) ?? { source, finish, items: [] }
    sets.set(key + finish, part)
    mount.position.set(x, y, z)
    mount.rotation.set(tilt, yaw, 0, 'YXZ')
    mount.scale.setScalar(scale)
    mount.updateMatrix()
    part.items.push([mount.matrix.clone(), new T.Color(tint)])
  }
  c.install = () => {
    for (const [w, sets] of list)
      for (const { source, finish, items } of sets.values()) {
        const b = new T.InstancedMesh(source.geometry, c.m[finish], items.length)
        items.forEach(([m, color], i) => {
          b.setMatrixAt(i, m)
          b.setColorAt(i, color)
        })
        b.receiveShadow = true
        b.castShadow = finish !== 'seating'
        b.name = source.name
        if (finish === 'seating') c.rows = b
        w.group.add(b)
      }
    list.clear()
  }
}

export function understory(c, trees, actual) {
  const batches = new Map(),
    rand = sequence(2318),
    time = { value: 0 }
  function seed(key, x, y, z, h) {
    const root = c.library[key]
    if (!root) return false
    const plant = root.children[Math.floor(rand() * root.children.length)]
    if (!batches.has(plant)) batches.set(plant, { key, points: [] })
    batches.get(plant).points.push([x, y, z, h, rand() * 6.28, rand()])
    return true
  }
  // Specimens in the arrival court are visible through both levels of the
  // pavilion. Other shade gardens use multi-stem shrubs and understory.
  for (const {
    p: [x, y, z],
    h,
    type,
  } of trees) {
    if (type !== 'oak' || Math.hypot(x, z) > 96 || y > 0.5) continue
    if (h === 6.6) {
      seed('shrub_02', x + 0.94, 0.15, z + 0.7, 0.96)
      seed('shrub_02', x - 0.76, 0.15, z - 0.76, 0.78)
    }
  }
  for (const tree of trees) {
    const [x, y, z] = tree.p
    if (tree.h === 6.6 && z < 28 && tree.type === 'oak' && seed('tree_small_02', x, 0.13, z, tree.h))
      actual.add(tree)
  }
  for (const [x, z, r] of [
    [-19, 51, 3],
    [17, 62, 3],
    [-32, 61, 6],
    [32, 71, 7],
    [59, 66, 8],
    [60, 33, 3],
    [-59, 7, 4],
    [-54, -11, 4],
    [12, -34, 3],
    [73, -38, 3],
    [55, 38, 3],
  ]) {
    seed('pine_sapling_small', x, 0, z, 2.1 + rand() * 2.2)
    for (let i = 0; i < 5; i++) {
      const a = rand() * 6.28,
        d = r * rand(),
        u = x + d * Math.cos(a),
        v = z + d * Math.sin(a)
      if (c.paved(u, v)) continue
      seed(
        i % 2 ? 'grass_medium_02' : 'shrub_02',
        u,
        -0.06,
        v,
        i % 2 ? 0.28 + rand() * 0.32 : 0.76 + rand() * 0.86,
      )
    }
  }
  const groups = []
  for (const [plant, { key, points }] of batches) {
    plant.updateWorldMatrix(true, true)
    const box = new T.Box3().setFromObject(plant, true),
      foot = box.getCenter(v())
    foot.y = box.min.y
    const specimen = key === 'tree_small_02',
      grass = key === 'grass_medium_02'
    if (specimen) foot.x = foot.z = 0
    plant.traverse((o) => {
      if (!o.isMesh) return
      const m = o.material
      const mat = new T.MeshLambertMaterial({
        map: m.map,
        side: T.DoubleSide,
        alphaTest: m.alphaTest ? (grass ? 0.06 : specimen ? 0.117 : 0.21) : 0,
        alphaToCoverage: c.level >= 2 && !!m.alphaTest,
        alphaMap: m.alphaMap,
      })
      if (m.alphaTest)
        mat.onBeforeCompile = (s) => {
          s.uniforms.season = time
          s.vertexShader =
            'uniform float season;\n' +
            s.vertexShader.replace(
              '#include <project_vertex>',
              `
       #include <project_vertex>
       mvPosition.x+=sin(season*1.6+instanceMatrix[3].x+position.z*1.8)*.009*max(position.y,0.);
       gl_Position=projectionMatrix*mvPosition;`,
            )
          // Retain broadleaf coverage when a leaf cluster shrinks below a pixel.
          // Keep the 0 and 1 endpoints of the original cutout unchanged.
          if(specimen)s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',
            'diffuseColor.a=1.-pow(max(0.,1.-diffuseColor.a),3.1);\n#include <alphatest_fragment>')
          s.fragmentShader = s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
       outgoingLight+=diffuseColor.rgb*vec3(.18,.23,.134);
       #include <opaque_fragment>`,
          )
        }
      mat.customProgramCacheKey=()=>key+'-'+(m.alphaTest?'leaf':'stem')
      const batch = new T.InstancedMesh(o.geometry, mat, points.length)
      const matrix = new T.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z).multiply(o.matrixWorld)
      points.forEach(([x, y, z, h, a, t], i) => {
        const d = new T.Object3D()
        d.position.set(x, y, z)
        d.rotation.y = a
        d.scale.setScalar(h / (box.max.y - box.min.y))
        d.updateMatrix()
        batch.setMatrixAt(i, d.matrix.multiply(matrix))
        batch.setColorAt(i, new T.Color().setRGB(0.76 + t * 0.44, 0.82 + t * 0.31, 0.53 + t * 0.39))
      })
      batch.castShadow = !grass
      batch.receiveShadow = true
      c.scene.add(batch)
      if (!specimen)
        groups.push({
          batch,
          points,
          base: batch.instanceMatrix.array.slice(),
          colors: batch.instanceColor.array.slice(),
          range: grass ? 60 : 135,
        })
    })
  }
  return (camera, t) => {
    time.value = t
    for (const g of groups) {
      const { batch, points, range, base, colors } = g
      let n = 0
      for (let i = 0; i < points.length; i++) {
        const [x, y, z] = points[i],
          dist = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z)
        if (dist >= range) continue
        const factor = T.MathUtils.smoothstep(range - dist, 0, range * 0.24)
        batch.instanceMatrix.array.set(base.subarray(i * 16, i * 16 + 16), n * 16)
        for (let j = 0; j < 12; j++) batch.instanceMatrix.array[n * 16 + j] *= factor
        batch.instanceColor.array.set(colors.subarray(i * 3, i * 3 + 3), n * 3)
        n++
      }
      batch.frustumCulled = false
      batch.count = n
      if (n) batch.instanceColor.needsUpdate = batch.instanceMatrix.needsUpdate = true
    }
  }
}
