// Repack Blender's world-space model into local, independently streamable sectors.
// The material index is stored per vertex, so a curved reveal and its diffuser
// can share one indexed draw without losing their PBR response.
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { readFile, mkdir } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3, Matrix3 } from 'three'
import { park } from '../../living/registry.js'

const require = createRequire(resolve(process.env.APEX_TOOLS || '.', 'package.json'))
const { Document, NodeIO } = require('@gltf-transform/core')
const { KHRMeshQuantization, EXTMeshoptCompression } = require('@gltf-transform/extensions')
const { MeshoptEncoder } = require('meshoptimizer')
const src = process.argv[2], target = process.argv[3] || 'living/media/rooms'
const ids = { Hall:'drive', Museum:'cars', Pit:'studio', Press:'circuits', Tower:'online', Tech:'settings' }
const surface = ['Concrete', 'Gypsum', 'Resin', 'Slate', 'Teak', 'Terrazzo']
const charts = JSON.parse(await readFile(join(src, 'charts.json'), 'utf8'))
const input = await readFile(join(src, 'studio.glb'))
const { scene } = await new GLTFLoader().parseAsync(
  input.buffer.slice(input.byteOffset, input.byteOffset+input.byteLength), '')
const packets = new Map()
const u8 = n => Math.round(Math.max(0, Math.min(1, n)) * 255)
function packet(name, room) {
  const key = name+'/'+room
  if (!packets.has(key)) packets.set(key, {
    room, name, p:[], n:[], f:[], rgb:[], finish:[], uv:[], lux:[], shared:new Map()
  })
  return packets.get(key)
}
const position = new Vector3(), normal = new Vector3()
scene.updateMatrixWorld()
scene.traverse(o => {
  if (!o.isMesh) return
  const { material:m, geometry:g } = o
  const a = g.attributes
  const normalTransform = new Matrix3().getNormalMatrix(o.matrixWorld)
  const rgb = m.color.toArray().map(u8)
  const finish = [u8(m.metalness), u8(m.roughness), Math.max(0,surface.indexOf(m.name)), m.name==='Frost'?255:0]
  for (let i=0; i<g.index.count; i+=3) {
    const index = g.index.getX(i)
    let id = ids[o.name.split('_')[0]]
    if (a.uv1) {
      const px = a.uv1.getX(index)*1024, py = (1-a.uv1.getY(index))*1024
      const chart = charts.find(([zone, key, x,y,w,h]) =>
        key===m.name && px>=x-.05 && px<=x+w+.05 && py>=y-.05 && py<=y+h+.05)
      if (!chart) throw Error('Missing chart at '+[px,py,m.name])
      id = ids[chart[0]]
    }
    const model = park.find(z=>z.id===id)
    if (!model) throw Error('Missing room '+o.name)
    const [x,,z] = model.position, s = Math.sin(model.rotation), c = Math.cos(model.rotation)
    const batch = packet(a.uv1?'shell':id, id)
    for (let k=0; k<3; k++) {
      const n = g.index.getX(i+k), key = o.id+':'+n
      if (!batch.shared.has(key)) {
        batch.shared.set(key,batch.p.length/3)
        position.fromBufferAttribute(a.position,n).applyMatrix4(o.matrixWorld)
        normal.fromBufferAttribute(a.normal,n).applyNormalMatrix(normalTransform)
        const dx = position.x-x, dz = position.z-z
        batch.p.push(dx*c-dz*s, position.y, dx*s+dz*c)
        batch.n.push(normal.x*c-normal.z*s,normal.y,normal.x*s+normal.z*c)
        batch.rgb.push(...rgb)
        batch.finish.push(...finish)
        if (a.uv1) {
          batch.uv.push(a.uv.getX(n),a.uv.getY(n))
          batch.lux.push(a.uv1.getX(n),a.uv1.getY(n))
        }
      }
      batch.f.push(batch.shared.get(key))
    }
  }
})
await mkdir(target,{recursive:true})
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
  .registerDependencies({'meshopt.encoder':MeshoptEncoder})
for (const name of ['shell',...Object.values(ids)]) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(name)
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE})
  const attr = (type,data,normalized=true) =>
    doc.createAccessor().setBuffer(buffer).setType(type).setArray(data).setNormalized(normalized)
  let tris=0
  for (const b of packets.values()) {
    if (b.name!==name)continue
    tris+=b.f.length/3
    const radius = Math.max(1,...b.p.reduce((r,n,i) => {
      r[i%3]=Math.max(r[i%3],Math.abs(n)); return r
    },[0,0,0]))
    const indices = b.p.length/3>65535 ? Uint32Array.from(b.f) : Uint16Array.from(b.f)
    const p = doc.createPrimitive().setIndices(attr('SCALAR',indices,false))
      .setAttribute('POSITION',attr('VEC3',Int16Array.from(b.p,n=>Math.round(n*32767/radius))))
      .setAttribute('NORMAL',attr('VEC3',Int8Array.from(b.n,n=>Math.round(n*127))))
      .setAttribute('COLOR_0',attr('VEC3',Uint8Array.from(b.rgb)))
      .setAttribute('_FINISH',attr('VEC4',Uint8Array.from(b.finish)))
    if (b.lux.length) p.setAttribute('TEXCOORD_0',attr('VEC2',Float32Array.from(b.uv),false))
      .setAttribute('TEXCOORD_1',attr('VEC2',Uint16Array.from(b.lux,n=>Math.round(n*65535))))
    scene.addChild(doc.createNode(b.room).setScale([radius,radius,radius]).setMesh(doc.createMesh().addPrimitive(p)))
  }
  if (!tris) throw Error('Empty export '+name)
  const file=join(target,name+'.glb')
  await io.write(file,doc)
  console.log(file,tris)
}
