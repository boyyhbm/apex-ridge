import * as T from 'three'
import { displays } from './exhibits.js'
import { Workshop, standard, geometry } from './fabric.js'
import { heritage } from './heritage.js'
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
  floorCars.forEach(({p,a},i)=>{
    const pose=new T.Matrix4().makeRotationY(a).multiply(new T.Matrix4().makeRotationX(-Math.PI/2))
    pose.setPosition(p[0],p[1]+.009,p[2])
    contact.setMatrixAt(i,pose)
  })
  c.scene.add(contact)
  const all = parked.concat(moving)
  const paint = [0xf1f0eb, 0xd2291b, 0x353942, 0xb4bdc3, 0xe29d26, 0x1e436d, 0x657376]
  const detail = []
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
    group.forEach((car, i) => {
      if (car.p) {
        o.rotation.y = car.a
        o.position.set(...car.p)
        o.updateMatrix()
        inst.setMatrixAt(i, o.matrix)
      } else slots.push({ car, inst, index: i })
      inst.setColorAt(i, new T.Color(paint[(j * 5 + i * 4) % paint.length]))
    })
    inst.userData.fleet = true
    inst.frustumCulled = false
    inst.castShadow = inst.receiveShadow = true
    c.scene.add(inst)
    group.forEach((car,i) => {
      if (car.role==='heritage'||car.role==='museum') detail.push(heritage(c, car, inst, i))
    })
    detail.push(displays(c, inst, group, ['ar-28', 'ar-46', 'ar-91'][j]))
  }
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
      const { inst, car, index } = slots[i],
        s = car.s + car.speed * t
      const p = car.route.at(s, car.d, 0.035),
        q = car.route.at(s + 0.32, car.d)
      o.position.set(...p)
      o.rotation.y = Math.atan2(p[0] - q[0], p[2] - q[2])
      o.updateMatrix()
      inst.setMatrixAt(index, o.matrix)
      inst.instanceMatrix.needsUpdate = true
      const lights = footprints[i]
      lights.position.copy(o.position)
      lights.rotation.y = o.rotation.y
      lights.children.forEach((m) => {
        m.visible = m.material === c.m.shadow || night > 0.04
      })
      if (i === 0) c.leader = o.position.clone()
    }
    for (const apply of detail) apply()
  }
}
