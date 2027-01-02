import * as T from 'three'
import { displays } from './exhibits.js'
import { Workshop, standard, geometry } from './fabric.js'
import { heritage } from './heritage.js'
import { transport } from './transport.js'
export function fleet(c, parked) {
  let off = 0
  const moving = [
    { route: c.track, s: 93, speed: 30, d: 1.55 },
    { route: c.track, s: 127, speed: 31.2, d: -1.45 },
    { route: c.track, s: 350, speed: 24, d: 0.04 },
    { route: c.road, s: 35, speed: 5.7, d: -1.34 },
  ]
  // One shared metre-space footprint for parked cars. The wider diffuse
  // occlusion in the site mesh stays independent of the four contact patches.
  const floorCars = parked.filter(car => !car.role)
  const footprintsMat = new T.ShaderMaterial({
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    vertexShader:`varying vec2 q;
      void main(){
        q=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 q;
      void main(){
        vec2 p=abs(q);
        vec2 outside=max(vec2(0.), p-vec2(.63,1.56));
        float body=1.-smoothstep(.0,.6,length(outside));
        vec2 delta=(p-vec2(.804,1.316))*vec2(1.32,.93);
        float tire=1.-smoothstep(.06,.32,length(delta));
        gl_FragColor=vec4(.008,.009,.012,.51*body+.48*tire);
      }`
  })
  const contact = new T.InstancedMesh(new T.PlaneGeometry(2.5,4.4), footprintsMat, floorCars.length)
  const stream=transport(c)
  contact.frustumCulled=false
  c.scene.add(contact)
  const all = parked.concat(moving)
  const paint = [0xf1f0eb, 0xd2291b, 0x353942, 0xb4bdc3, 0xe29d26, 0x1e436d, 0x657376]
  const groups = [], candidates = []
  const slots = [],
    o = new T.Object3D()
  for (let j = 0; j < 3; j++) {
    const [count, num] = new Uint32Array(c.binary.slice(off, off + 8))
    const src = new Int16Array(c.binary, off + 8, count * 4)
    const idx = new Uint16Array(c.binary, off + 8 + count * 8, num)
    off += 8 + count * 8 + num * 2
    const p = [],
      col = []
    const pal = [0xffffff, 0xdf1010, 0xcccbcb, 0x283a45, 0x191c20].map((v) => new T.Color(v))
    for (let i = 0; i < count * 4; i += 4) {
      p.push(src[i] / 1e4, src[i + 1] / 1e4, src[i + 2] / 1e4)
      col.push(...pal[src[i + 3]].toArray(), src[i + 3] === 0 ? 1 : 0)
    }
    const g = geometry(p, null, Array.from(idx))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 4))
    const m = standard(0xffffff, 0.34, 0.29, { vertexColors: true, side: T.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <color_vertex>',
        'vColor = vec4(color.rgb*mix(vec3(1.),instanceColor,color.a),1.);',
      )
    }
    const group = all.filter((x, i) => i % 3 === j)
    const inst = new T.InstancedMesh(g, m, group.length)
    const rows = group.map((car, i) => {
      const row = {
        car, pose:new T.Matrix4(), location:new T.Vector3(), mobile:!car.p,
        color:new T.Color(paint[(j * 5 + i * 4) % paint.length]),
      }
      if (car.p) {
        row.location.fromArray(car.p)
        row.pose.makeRotationY(car.a).setPosition(row.location)
        if (car.role) row.show = heritage(c,row)
        else {
          row.contact=row.pose.clone().multiply(new T.Matrix4().makeRotationX(-Math.PI/2))
          row.contact.elements[13]+=.009
        }
      } else slots.push(row)
      return row
    })
    inst.name='Traffic / '+j
    inst.userData.fleet = true
    inst.frustumCulled = false
    inst.castShadow = c.level>=2
    inst.receiveShadow = true
    c.scene.add(inst)
    groups.push({rows,inst,batches:displays(c,['ar-28','ar-46','ar-91'][j],rows.length)})
  }
  c.binary=null
  const footprints = slots.map(() => {
    const w = new Workshop(c.scene, c.m)
    w.spot(0, 0, 4.35, 6.4, 0.083)
    for (const s of [-1, 1]) {
      w.spot(0.74 * s, -5, 2.9, 8, 0.128, 'pool')
      w.box('lamp', 0.72 * s, 0.61, -2.14, 0.36, 0.15, 0.13)
      w.box('tail', 0.71 * s, 0.73, 2.17, 0.43, 0.115, 0.095)
    }
    return w.finish()
  })
  return (t, night) => {
    for (let i = 0; i < slots.length; i++) {
      const { pose, car, location } = slots[i],
        s = car.s + car.speed * t
      const p = car.route.at(s, car.d, 0.035),
        q = car.route.at(s + 0.32, car.d)
      o.position.set(...p)
      o.rotation.y = Math.atan2(p[0] - q[0], p[2] - q[2])
      o.updateMatrix()
      pose.copy(o.matrix)
      location.copy(o.position)
      const lights = footprints[i]
      lights.position.copy(o.position)
      lights.rotation.y = o.rotation.y
      lights.children.forEach((m) => {
        m.visible = m.material === c.m.shadow || night > 0.04
      })
      slots[i].lights = lights
      if (i === 0) c.leader = location
    }
    stream.begin()
    candidates.length=0
    const h=c.renderer.domElement.height
    const detailSize=Math.max(130,h*(stream.eco?.49:[.39,.31,.235,.19,.16][c.level]))
    const midSize=Math.max(44,h*(stream.eco?.19:[.135,.098,.077,.057,.044][c.level]))
    for(const {rows} of groups)for(const row of rows) {
      if(row.room===undefined)row.room=row.mobile ? null : c.roomOf?.(row.location) || null
      row.distance=c.camera.position.distanceTo(row.location)
      row.pixels=stream.throughDoor(row.room,row.location) ? stream.coverage(row.pose) : 0
      row.promote=false
      if(!row.show && row.pixels>detailSize && row.distance < [10,14,18,23,28][c.level]) candidates.push(row)
    }
    // A clipped foreground bumper should not force all seven cars into the
    // hero preset. Resolve competing requests globally, before any fetch.
    candidates.sort((a,b)=>b.pixels-a.pixels)
    const cap=Math.min(candidates.length,[1,1,2,2,3][c.level])
    for(let i=0;i<cap;i++)candidates[i].promote=true
    // A cached material may outlive its visible car. Only visible room
    // receivers need a fresh cubemap when daylight changes.
    c.visibleBays=0
    c.visibleRooms??=new Set()
    c.visibleRooms.clear()
    contact.count=0
    for(const {rows,inst,batches} of groups) {
      inst.count=0
      for(const row of rows) {
        const {distance:d,pixels}=row
        let drawn=row.show?.(pixels,d) || false
        if(row.lights)row.lights.visible=false
        if(pixels<2)continue
        if(!row.show && (d<29 || (pixels>=midSize && d<54)))drawn=batches.add(row)
        if(drawn && row.room) {
          c.visibleRooms.add(row.room)
          if(row.room.id.startsWith('bay'))c.visibleBays|=1 << (+row.room.id.slice(3)-1)
        }
        if(!drawn && d>=29) {
          inst.setMatrixAt(inst.count,row.pose)
          inst.setColorAt(inst.count++,row.color)
          drawn=true
        }
        if(!drawn)continue
        if(row.lights)row.lights.visible=true
        if(row.contact)contact.setMatrixAt(contact.count++,row.contact)
      }
      batches.finish()
      inst.visible=inst.count>0
      if(inst.visible) {
        stream.record('trafficProxy',inst.count)
        inst.instanceMatrix.needsUpdate=true
        inst.instanceColor.needsUpdate=true
      }
    }
    contact.visible=contact.count>0
    if(contact.visible)contact.instanceMatrix.needsUpdate=true
    stream.end()
  }
}
