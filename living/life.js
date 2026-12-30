import { fleet } from './fleet.js'
import { understory } from './exhibits.js'
import * as T from 'three'
import { Workshop, v, sequence, PI, sin, cos } from './fabric.js'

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
