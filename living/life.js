import { displays, understory } from './exhibits.js'
import * as T from 'three'
import { Workshop, mesh, standard, v, geometry, sequence, PI, sin, cos } from './fabric.js'

export function logistics(c) {
  const trees = [],
    vehicles = [],
    rand = sequence(1144)
  c.car = (w, x, z, a, y, role) => {
    vehicles.push({ role, p: w.world(x, z, y), a: w.angle + a })
    if (role !== 'heritage') w.spot(x, z, 4.9, 5.8, y + 0.018)
  }
  c.plant = (w, x, z, h, type, y = 0) => {
    const p = w.world(x, z, y)
    trees.push({ p, h, type, rotation: rand() * 6.28, shade: rand() })
    if (Math.hypot(x, z) < 130) w.spot(x, z, h * 1.12, h * 0.96, 0.116)
  }
  c.populate = () => {
    c.shadeStand(trees)
    const wind = { value: 0 }
    const needle = trees.filter((t) => t.type === 'fir')
    const near = needle.filter((r) => Math.hypot(r.p[0], r.p[2]) < 163)
       .sort((a,b)=>Math.hypot(a.p[0],a.p[2]-16)-Math.hypot(b.p[0],b.p[2]-16))
       .slice(0, c.q.trees)
    if (c.forest) {
      const source = c.forest
      source.updateMatrixWorld(true)
      source.children.forEach((tree, j) => {
        const rows = near.filter((e, i) => i % source.children.length === j)
        if (!rows.length) return
        const box = new T.Box3().setFromObject(tree, true),
          size = box.max.y - box.min.y
        const center = box.getCenter(v())
        center.y = box.min.y
        tree.traverse((o) => {
          if (!o.isMesh) return
          const m = o.material
          const mat = new T.MeshLambertMaterial({
            map: m.map,
            alphaTest: m.alphaTest ? 0.16 : 0,
            side: T.DoubleSide,
            color: m.alphaTest ? 0xe9f7d8 : 0xb4a89a,
          })
          if (m.alphaTest) {
            mat.onBeforeCompile = shader=>{
              shader.uniforms.windTime=wind
              shader.vertexShader='uniform float windTime;varying float crownHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                crownHeight=clamp(.5+.5*position.y,0.,1.);
                transformed.x+=.006*crownHeight*crownHeight*sin(windTime*1.72+instanceMatrix[3].x*.24);
              `)
              shader.fragmentShader='varying float crownHeight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
                float backlight=0.;
                #if NUM_DIR_LIGHTS > 0
                  backlight=max(0.,-dot(normal,directionalLights[0].direction));
                  backlight*=dot(directionalLights[0].color,vec3(.2126,.7152,.0722));
                #endif
                outgoingLight+=diffuseColor.rgb*(.28+backlight*.079);
                outgoingLight*=.7+.55*crownHeight;
                #include <opaque_fragment>
              `)
            }
          }
          const b = new T.InstancedMesh(o.geometry, mat, rows.length)
          const offset = new T.Matrix4()
            .makeTranslation(-center.x, -center.y, -center.z)
            .multiply(o.matrixWorld)
          rows.forEach(({ p, h, rotation,shade }, i) => {
            const d = new T.Object3D()
            d.rotation.y = rotation
            const scale=h/size
            d.scale.set(scale*(.78+.54*shade),scale,scale*(.86+.44*shade))
            b.setColorAt(i,new T.Color(.84+.19*shade,.87+.23*shade,.91+.11*shade))
            d.position.set(...p)
            d.updateMatrix()
            b.setMatrixAt(i, d.matrix.multiply(offset))
          })
          b.castShadow = b.receiveShadow = true
          c.scene.add(b)
        })
      })
    }
    // Beyond the local conifers, oriented leaf clusters and view-facing distant crowns.
    const sprites = []
    const actual = new Set(c.forest ? near : [])
    const beds = understory(c, trees, actual)
    const batches = new Map(),
      trunks = new Workshop(c.scene, c.m)
    for (const t of trees) {
      if (actual.has(t)) continue
      const [x, y, z] = t.p,
        dist = Math.hypot(x, z),
        local = dist < 125
      const key = [t.type, local, Math.floor(x / 210), Math.floor(z / 210)].join()
      if (!batches.has(key)) batches.set(key, { type: t.type, local, items: [] })
      const list = batches.get(key).items
      if (local) {
        trunks.beam('truss', [x, y, z], [x, y + t.h * 0.55, z], t.h * 0.015, 5, 0.046)
        for (let i = 0; i < 3; i++) list.push({ ...t, i })
      } else list.push(t)
    }
    trunks.finish()
    const leaves = (type, local) => {
      const m = new T.MeshLambertMaterial({
        map: c.tex[type],
        alphaTest: local ? 0.275 : 0.21,
        side: T.DoubleSide,
        alphaToCoverage: false,
      })
      m.onBeforeCompile = (s) => {
        s.uniforms.breeze = wind
        s.vertexShader =
          'uniform float breeze;varying float seedVar;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `
     #include <begin_vertex>
     seedVar=fract(sin(dot(instanceMatrix[3].xz,vec2(2.33,9.24)))*713.);
     transformed.x+=.009*uv.y*uv.y*sin(breeze*1.91+instanceMatrix[3].x*.24+uv.y);
     transformed.x+=(seedVar-.5)*.24*uv.y;
     transformed.x*=1.+.27*(seedVar-.5)*sin(uv.y*5.7);
     ${
       local
         ? ''
         : `
      vec2 right=vec2(viewMatrix[0].x,viewMatrix[2].x);
      transformed.xz=right*transformed.x;
      // Preserve the footprint as a steep drone view looks down the trunk.
      float tilt=smoothstep(.57,.98,viewMatrix[1].z);
      transformed.xz+=vec2(right.y,-right.x)*(uv.y-.27)*tilt*.83;
      `
     }
    `,
          )
        s.fragmentShader = 'varying float seedVar;\n'+s.fragmentShader.replace(
          '#include <alphatest_fragment>',`
          // A crooked lower bough is more natural than a horizontal cut at grade.
          float lowEdge=smoothstep(.018,.19,vMapUv.y);
          diffuseColor.a*=mix(clamp(1.13-abs(vMapUv.x-.5)*4.7,0.,1.),1.,lowEdge);
          #include <alphatest_fragment>
          `
        ).replace(
          '#include <opaque_fragment>',
          `
     float light = max(dot(outgoingLight,vec3(.26,.64,.1)),0.);
     vec3 tone=vec3(1.,1.,1.);
     ${type === 'oak' ? `tone=vec3(1.09,1.08,.54)*pow(max(vec3(.002),diffuseColor.rgb),vec3(.58));` : `tone=vec3(.83,.94,.71)*pow(max(vec3(.001),diffuseColor.rgb),vec3(.84));`}
     float rel=clamp(light/(.001+dot(diffuseColor.rgb,vec3(.26,.64,.1))),.02,2.);
     float radial=1.-abs(vMapUv.x-.5)*1.85;
     float crown=mix(.51,1.22,vMapUv.y)*(.76+.32*radial);
     vec3 skylight=vec3(.89,.99,1.12);
     #if NUM_DIR_LIGHTS > 0
       float diffuseSun=dot(directionalLights[0].color,vec3(.2126,.7152,.0722));
       float flank=(.5-vMapUv.x)*directionalLights[0].direction.x;
       float rake=.52+vMapUv.y*.48-.56*flank;
       tone*=mix(vec3(.86,.95,1.14),vec3(1.09,1.,.79),seedVar);
       outgoingLight=tone*crown*(
         skylight*(.035+.31*min(rel,1.))+
         directionalLights[0].color*.146*rake*(.48+.52*min(rel,1.)) );
     #else
       outgoingLight=tone*crown*rel;
     #endif

     #include <opaque_fragment>
    `,
        )
      }
      m.customProgramCacheKey = () => type + local
      return m
    }
    const mats = {},
      plane = new T.PlaneGeometry(1, 1, 1, 2).translate(0, 0.5, 0),
      crownSurface = new T.PlaneGeometry(1,1,5,4).translate(0,.5,0)
    const shape=crownSurface.attributes.position
    for(let i=0;i<shape.count;i++){
      const u=shape.getX(i),v=shape.getY(i)
      shape.setZ(i,(.34-.72*Math.abs(u))*Math.sin(v*2.67))
    }
    crownSurface.computeVertexNormals()
    for (const { items, local, type } of batches.values()) {
      const mat = (mats[type + local] ??= leaves(type, local))
      const obj = new T.InstancedMesh(local?crownSurface:plane, mat, items.length)
      const d = new T.Object3D()
      items.forEach(({ p, h, rotation, shade, i }, j) => {
        d.position.set(...p)
        d.rotation.y = local ? (i === 0 ? rotation * 0.14 - 0.44 : rotation + (i * PI) / 3) : 0
        d.rotation.x = local ? (i - 1) * 0.071 : 0
        const shape=(type==='fir'?.51:.925)*(.66+rotation*.097)
        d.scale.set(h * shape, h, h * (local ? .56 : shape))
        d.updateMatrix()
        obj.setMatrixAt(j, d.matrix)
        obj.setColorAt(j, new T.Color().setRGB(0.63 + shade * 0.77, 0.82 + shade * 0.38, 0.59 + shade * 0.23))
      })
      obj.castShadow = local
      obj.receiveShadow = local
      c.scene.add(obj)
      if (!local) {
        obj.computeBoundingSphere()
        sprites.push(obj)
      }
    }
    const cars = fleet(c, vehicles)
    c.life = (t, camera, night) => {
      wind.value = t
      beds(camera, t)
      const p = c.flags.attributes.position
      for (let i = 0; i < p.count; i++)
        p.setZ(
          i,
          p.getX(i) *
            0.146 *
            (sin(4.5 * t - p.getX(i) * 2.65 + p.getY(i) * 0.41) + 0.3 * cos(6 * t - p.getX(i))),
        )
      p.needsUpdate = true
      for (const g of sprites) {
        g.visible =
          g.boundingSphere.center.distanceTo(camera.position) - g.boundingSphere.radius <
          400 * c.q.density + 670
      }
      cars(t, night)
    }
  }
}
import { heritage } from './heritage.js'
function fleet(c, parked) {
  let off = 0
  const moving = [
    { route: c.track, s: 93, speed: 30, d: 1.55 },
    { route: c.track, s: 127, speed: 31.2, d: -1.45 },
    { route: c.track, s: 350, speed: 24, d: 0.04 },
    { route: c.road, s: 35, speed: 5.7, d: -1.34 },
  ]
  // One shared metre-space footprint for parked cars. The wider diffuse
  // occlusion in the site mesh stays independent of the four contact patches.
  const floorCars = parked.filter(car => car.role !== 'heritage')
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
    inst.frustumCulled = false
    inst.castShadow = inst.receiveShadow = true
    c.scene.add(inst)
    group.forEach((car,i) => {
      if (car.role==='heritage') detail.push(heritage(c, car, inst, i))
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
    for (const apply of detail) apply()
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
  }
}
