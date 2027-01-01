import { assetURL } from '../src/asset-url.js'
import * as T from 'three'
import { standard } from './fabric.js'
import { finishSurface } from '../src/surface.js'
import { lamps } from '../src/lamps.js'
import { tub } from '../src/tub.js'
import { glazing, lacquer, sheet } from '../fidelity/optical.js'
import { storage, transport } from './transport.js'

// Keep the optical surfaces independent. The opaque trim uses packed albedo,
// roughness and metalness so brakes, tyres, wheels and cabin share one draw.
const finishes = {
  rim: [0x9ba0a3,.87,.255],
  tyre: [0x1d1f20,.01,.79],
  black: [0x242729,.03,.68],
  chrome: [0xb9c2c7,.95,.16],
  steel: [0x67696b,.68,.39],
  caliper: [0xb32c13,.29,.34],
  red: [0x7d0805,.38,.16],
  brake: [0xc8160e,.19,.24],
  lens: [0x515f66,.72,.15],
  lamp: [0x9eb1bf,.76,.18],
  carbon: [0x232528,.42,.33],
  trim: [0x222629,.35,.42]
}
function material(name, id, full) {
  let m
  if (name === 'paint') {
    m = new T.MeshPhysicalMaterial({
      color:0xffffff, metalness:[.29,.41,.37][id], roughness:.247,
      clearcoat:1, clearcoatRoughness:full?.064:.126, vertexColors:full
    })
    if (full) {
      m.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 bayP;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nbayP=position;')
        shader.fragmentShader = 'varying vec3 bayP;\n' + shader.fragmentShader.replace(
          '#include <clearcoat_normal_fragment_maps>',lacquer)
      }
    }
  } else if (name === 'glass') {
    m = standard(0xf1f6fc,1,.051,{transparent:true,opacity:.35,depthWrite:false,forceSinglePass:true})
    m.onBeforeCompile = shader => {
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',sheet(glazing.Laminated))
    }
  } else if (name === 'red' || name === 'lens') {
    m = name === 'red' ? standard(0x630504,.36,.15) : standard(0x1e2b30,.23,.086)
    m.onBeforeCompile = shader => {
      shader.vertexShader='varying vec4 wearMask;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nwearMask=vec4(position,0.);')
      lamps(shader,id,name==='red',{value:0})
      shader.vertexShader=shader.vertexShader.replace(
        'lightEye=(cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz)*mat3(modelMatrix);',
        'lightEye=(cameraPosition-(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz)*mat3(modelMatrix*instanceMatrix);')
    }
  } else {
    m = standard(0xffffff,1,1,{vertexColors:true})
    m.onBeforeCompile = shader => {
      shader.vertexShader='attribute vec2 finish; varying vec2 coat;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\ncoat=finish;')
      shader.fragmentShader='varying vec2 coat;\n'+shader.fragmentShader
        .replace('#include <metalnessmap_fragment>','float metalnessFactor = coat.x;')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor = coat.y;')
    }
  }
  m.name = name
  m.side = name==='glass' ? T.FrontSide : T.DoubleSide
  m.customProgramCacheKey = () => 'park/'+name+'/'+(name==='lens'||name==='red'?id:full)
  return m
}

export function displayGeometry(source, id, full) {
  const packets = new Map()
  function append(mesh, name, params) {
    const packet=packets.get(name) || {list:[], vertices:0, indices:0}
    const g=mesh.geometry
    packet.vertices += g.attributes.position.count
    packet.indices += g.index?.count ?? g.attributes.position.count
    packet.list.push({mesh,params})
    packets.set(name,packet)
  }
  source.updateMatrixWorld(true)
  source.traverse(mesh=>{
    if (!mesh.isMesh) return
    const code = mesh.name.replace(/[FR][LR]$/,'')
    const name = ['glass','paint'].includes(code) || (full && ['lens','red'].includes(code)) ? code : 'trim'
    append(mesh,name,finishes[code] || finishes.trim)
  })
  if (full) {
    // At inspection distance the open glazing must reveal actual seat backs,
    // a cage and a steering column. Leave the driver's helmet in the race.
    const cabin=new T.Group()
    tub(id,cabin)
    cabin.updateMatrixWorld(true)
    for (const mesh of [cabin.children[0],cabin.children[2]]) append(mesh,'trim',[0xffffff,.02,.76])
  }
  return [...packets].map(([name,{list,vertices,indices}])=>{
    const g=new T.BufferGeometry()
    const position=new Float32Array(vertices*3), normal=new Float32Array(vertices*3)
    const rgb=name==='trim' || (name==='paint' && full) ? new Uint8Array(vertices*3) : null
    const surface=name==='trim' ? new Uint8Array(vertices*2) : null
    const faces=vertices>=65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    const vector=new T.Vector3(), basis=new T.Matrix3()
    let base=0, offset=0
    for(const {mesh,params:[tint,metal,rough]} of list) {
      basis.getNormalMatrix(mesh.matrixWorld)
      const {geometry:geom}=mesh, {position:p,normal:n,color}=geom.attributes
      const albedo = new T.Color(name==='paint' ? 0xffffff : tint)
      for(let i=0;i<p.count;i++){
        const j=i+base
        vector.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).toArray(position,3*j)
        vector.fromBufferAttribute(n,i).applyNormalMatrix(basis).toArray(normal,3*j)
        if(rgb){
          const cabin=tint===0xffffff
          const ao=color && !cabin ? .17+.83*color.getX(i) : 1
          rgb[3*j] = Math.round(255*(cabin ? color.getX(i)*.45 : albedo.r*ao))
          rgb[3*j+1] = Math.round(255*(cabin ? color.getY(i)*.45 : albedo.g*ao))
          rgb[3*j+2] = Math.round(255*(cabin ? color.getZ(i)*.45 : albedo.b*ao))
        }
        if(surface) {
          surface[2*j]=Math.round(255*metal)
          surface[2*j+1]=Math.round(255*rough)
        }
      }
      const index=geom.index
      for(let i=0,count=index?.count ?? p.count;i<count;i++)faces[offset++]=base+(index?index.getX(i):i)
      base+=p.count
    }
    g.setAttribute('position',new T.BufferAttribute(position,3))
    g.setAttribute('normal',new T.BufferAttribute(normal,3))
    if (rgb) g.setAttribute('color',new T.BufferAttribute(rgb,3,true))
    if (surface) g.setAttribute('finish',new T.BufferAttribute(surface,2,true))
    g.setIndex(new T.BufferAttribute(faces,1))
    if(full && name==='paint')finishSurface(g)
    return {name,g}
  })
}

// An idle bin retains its small instance buffer only while its asset is in
// the LRU. Re-submit transforms only on a visibility change or for traffic.
export function displays(c, model, capacity) {
  const {pool,load,record} = transport(c)
  const id = ['ar-91','ar-28','ar-46'].indexOf(model)
  const bins = new Set()
  async function asset(full, signal, report) {
    const file = model + (full?'':'-lod') + '.glb'
    const source=await load(assetURL(file),signal,report)
    const parts=displayGeometry(source,id,full), rooms=new Map()
    if (full) c.modelsLoaded.add(model)
    return {
      bytes:storage(parts.map(p=>p.g)) + capacity*(parts.length*64+12),
      at(room) {
        if (rooms.has(room)) return rooms.get(room)
        const objects=parts.map(({name,g})=>{
          const finish=material(name,id,full)
          if (room) c.projectRoom(finish,room)
          const b=new T.InstancedMesh(g,finish,capacity)
          b.name=file+'/'+(room?.id || 'exterior')+'/'+name
          b.userData.fleet=true
          b.castShadow=name==='paint' || (!full && name==='trim' && c.level>=2)
          b.receiveShadow=true
          b.visible=false
          c.scene.add(b)
          return b
        })
        const bin={objects,ids:[],count:0,dirty:false}
        rooms.set(room,bin)
        bins.add(bin)
        return bin
      },
      dispose() {
        for (const bin of rooms.values()) {
          for (const obj of bin.objects) {
            obj.removeFromParent()
            obj.material.dispose()
            obj.dispose()
          }
          bins.delete(bin)
        }
        for(const {g} of parts) g.dispose()
        if (full) c.modelsLoaded.delete(model)
      }
    }
  }
  return {
    add(row) {
      const target=row.promote && !pool.failed(model)
      let full=target
      const key=full?model:model+'-lod'
      let item=pool.demand(key,row.pixels,(signal,report)=>asset(target,signal,report))
      if (!item && full) {
        item=pool.peek(model+'-lod')
        if (item) full=false
      }
      if (!item) return false
      const bin=item.at(row.room)
      const slot=bin.count++
      if (row.mobile || bin.ids[slot]!==row) {
        bin.ids[slot]=row
        bin.dirty=true
        for (const obj of bin.objects) {
          obj.setMatrixAt(slot,row.pose)
          if(obj.material.name==='paint')obj.setColorAt(slot,row.color)
        }
      }
      record(full?'full':'medium')
      return true
    },
    finish() {
      for (const bin of bins) {
        for (const obj of bin.objects) {
          obj.visible=bin.count>0
          if (!obj.visible || (!bin.dirty && obj.count===bin.count)) continue
          obj.count=bin.count
          obj.instanceMatrix.needsUpdate=true
          if(obj.instanceColor)obj.instanceColor.needsUpdate=true
          obj.computeBoundingSphere()
        }
        bin.count=0
        bin.dirty=false
      }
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
        else if(c.level<2)b.userData.cutoff=1
        w.group.add(b)
      }
    list.clear()
  }
}

