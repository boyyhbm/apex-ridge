import * as T from 'three'
import { geometry } from './stream.js'
export const bits = `
float bandHash(vec2 q){
 vec3 p=fract(q.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float patchNoise(vec2 st){
 vec2 a=floor(st),u=fract(st);u=u*u*(3.-2.*u);
 return mix(mix(bandHash(a),bandHash(a+vec2(1,0)),u.x),mix(bandHash(a+vec2(0,1)),bandHash(a+vec2(1)),u.x),u.y);
}
// Crossfade two decorrelated patches, retain hardware derivatives across cell boundaries.
vec3 mottled(sampler2D t,vec2 q){
 float f=patchNoise(q*.51);
 return mix(texture2D(t,q).rgb,texture2D(t,q*1.17+vec2(.421,.705)).rgb,smoothstep(.22,.79,f));
}
`
export async function landscape(root, streams, compact, sets) {
  const { texture, load } = streams
  const key = compact
    ? ['asphalt_trackDiffuse.jpg', 'asphalt_tracknor_gl.jpg', 'asphalt_trackRough.jpg']
    : ['asphalt_track_Diffuse_4k.webp', 'asphalt_track_nor_gl_4k.webp', 'asphalt_track_Rough_4k.webp']
  const [
    asphalt,
    normal,
    rough,
    height,
    grass,
    rock,
    soil,
    groundN,
    litter,
    pit,
    pitN,
    pitR,
    wire,
    concrete,
    concreteN,
    gravel,
  ] = await Promise.all([
    texture(key[0]),
    texture(key[1], false),
    texture(key[2], false),
    texture('asphalt_track_disp_2k.jpg', false),
    texture('grass_groundDiffuse.jpg'),
    texture('rock_face_04Diffuse.jpg'),
    load('litter-Diffuse.jpg'),
    texture('grass_groundnor_gl.jpg', false),
    compact ? null : load('litter-nor_gl.jpg'),
    texture('asphalt_pit_laneDiffuse.webp'),
    texture('asphalt_pit_lanenor_gl.jpg', false),
    texture('asphalt_pit_laneRough.jpg', false),
    texture('mesh.webp'),
    texture('concrete_wall_008_Diffuse.jpg'),
    texture('concrete_wall_008_nor_gl.jpg', false),
    texture('gravel_ground_01Diffuse.jpg'),
  ])
  soil.colorSpace = T.SRGBColorSpace
  for (const t of [soil, litter].filter(Boolean)) t.wrapS = t.wrapT = T.RepeatWrapping
  const materials = {
    land: { map: grass, normalMap: groundN, roughness: 0.94, vertexColors: true },
    road: { map: asphalt, normalMap: normal, roughnessMap: rough, roughness: 0.96 },
    apron: { map: pit, normalMap: pitN, roughnessMap: pitR, roughness: 0.93 },
    mesh: { map: wire, alphaTest: 0.28, metalness: 0.61, roughness: 0.52 },
    rail: { color: 0xb4bdc6, metalness: 0.72, roughness: 0.42 },
    wire: { color: 0x606468, metalness: 0.66, roughness: 0.52 },
    bolt: { color: 0x9ca3aa, metalness: 0.81, roughness: 0.31 },
    dark: { color: 0x353639, metalness: 0.45, roughness: 0.44 },
    edge: { map: gravel },
    channel: { map: concrete, normalMap: concreteN },
    roof: { color: 0x65696b, metalness: 0.54, roughness: 0.39 },
    fascia: { color: 0x343b42, metalness: 0.52, roughness: 0.39 },
    siding: { color: 0x919a9f, metalness: 0.36, roughness: 0.44 },
    lamp: { color: 0xfef5e2, emissive: 0xffe6c1, emissiveIntensity: 2 },
    white: { color: 0xe9e9d8 },
    ivory: { color: 0xe4ddca },
    red: { color: 0xc52c1e },
  }
  for (const [name, v] of Object.entries(sets)) {
    const g = new T.BufferGeometry()
    for (const [k, ar, size] of [
      ['position', v.positions, 3],
      ['uv', v.uv, 2],
      ['color', v.color, 3],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(ar, size))
    g.setIndex(v.indices)
    g.computeVertexNormals()
    const m = new T.MeshStandardMaterial({ name, side: T.DoubleSide, ...materials[name] })
    if (['white', 'ivory', 'red'].includes(name)) {
      m.map = concrete
      m.normalMap = concreteN
      m.normalScale.setScalar(0.29)
      m.color.multiplyScalar(1.42)
      m.polygonOffset = true
      m.polygonOffsetFactor = -1
      m.polygonOffsetUnits = -1
    }
    if (name === 'land' || name === 'road') {
      m.normalScale.setScalar(name === 'land' ? 0.47 : 0.54)
      m.customProgramCacheKey = () => name
      m.onBeforeCompile = (s) => {
        s.vertexShader =
          'varying vec3 siteP;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n siteP=position;')
        s.fragmentShader = 'varying vec3 siteP;\n' + bits + '\n' + s.fragmentShader
        if (name === 'land') {
          Object.assign(s.uniforms, {
            stone: { value: rock },
            earth: { value: soil },
            leafN: { value: litter },
          })
          s.fragmentShader =
            'uniform sampler2D stone,earth,leafN;\n' +
            s.fragmentShader.replace(
              '#include <map_fragment>',
              `
       vec2 q=siteP.xz;
       vec3 n=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
       float clump=patchNoise(q*.108)+patchNoise(q*.89)*.24;
       float exposed=1.-smoothstep(.72,.93,n.y+.12*(clump-.5));
       float edge=smoothstep(.49,.86,clump);
       vec3 turf=mottled(map,vMapUv)*vec3(.69,1.08,.48);
       vec3 cut=mix(texture2D(stone,siteP.zy*.21).rgb,texture2D(stone,siteP.xy*.21).rgb,n.z/max(.001,n.x+n.z));
       vec3 loam=mottled(earth,q*.34);
       diffuseColor.rgb*=mix(mix(turf,loam*.84,edge*.81),cut,exposed)*(.63+.65*patchNoise(q*.046));`,
            )
          // Normal maps are expanded only after onBeforeCompile. Resolve this
          // chunk here to preserve the same soil weight for colour and microrelief.
          if (litter)
            s.fragmentShader = s.fragmentShader.replace(
              '#include <normal_fragment_maps>',
              T.ShaderChunk.normal_fragment_maps.replace(
                'texture2D( normalMap, vNormalMapUv ).xyz',
                'mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(leafN,q*.34).xyz,edge*.81)',
              ),
            )
        } else {
          s.uniforms.depthScan = { value: height }
          s.fragmentShader =
            'uniform sampler2D depthScan;\n' +
            s.fragmentShader
              .replace(
                '#include <map_fragment>',
                `
      vec2 q=vMapUv*4.;
      float macro=patchNoise(q*.079),aggregate=texture2D(depthScan,vMapUv).r;
      float dust=smoothstep(4.85,6.51,abs(q.y)+.65*(macro-.5));
      float line=1.28*sin(q.x*.033-1.6)+.28*sin(q.x*.11);
      float tyre=abs(abs(q.y-line)-.813);
      float scrub=exp(-tyre*tyre*3.1)*(.35+.56*smoothstep(24.,73.,q.x));
      float braking=(1.-smoothstep(.077,.151,tyre))*(smoothstep(40.,61.,q.x)-smoothstep(75.,96.,q.x));
      float repair=(1.-smoothstep(.95,1.04,max(abs(q.x-94.)*.56,abs(q.y+2.7)*1.3)+patchNoise(q*5.)*.1));
      vec3 grain=mottled(map,vMapUv)*(.72+.37*macro+.39*aggregate);
      diffuseColor.rgb*=mix(grain*(1.-scrub*.19-braking*.29-repair*.23),vec3(.123,.112,.099),dust*.32);
     `,
              )
              .replace(
                '#include <roughnessmap_fragment>',
                '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(1.-scrub*.092),.57,.96);',
              )
        }
      }
    }
    if (name === 'mesh') m.roughness = 0.76
    let mesh = new T.Mesh(g, m)
    mesh.name = name
    mesh.receiveShadow = true
    mesh.castShadow = !['white', 'red', 'mesh', 'land', 'road', 'apron', 'edge', 'channel'].includes(name)
    root.add(mesh)
  }
}
export async function woodland(scene, streams, planting, time) {
  const packets = []
  const files = Object.groupBy(planting, (a) => a[0])
  const create = async ([key, arr]) => {
    const scan = /rock|dead_/.test(key),
      low = /grass|fern|shrub/.test(key)
    const source = await streams.load((scan ? '' : '../assets/r2-') + key + '.glb')
    source.updateMatrixWorld(true)
    source.children.forEach((root, index) => {
      const bounds = new T.Box3().setFromObject(root, true),
        foot = bounds.getCenter(new T.Vector3())
      foot.y = bounds.min.y
      if (['conifers', 'tree_small_02'].includes(key)) foot.x = foot.z = 0
      if (key === 'fir_sapling_medium') {
        foot.x = index * 5
        foot.z = 0
      }
      const size = bounds.max.y - foot.y
      const span = key === 'conifers' ? 100 : 58
      const groups = Object.groupBy(
        arr.filter((a) => a[1] === index),
        (a) => Math.floor(a[2] / span) + ':' + Math.floor(a[4] / span),
      )
      root.traverse((ob) => {
        if (!ob.isMesh) return
        const g = geometry(ob)
        g.translate(-foot.x, -foot.y, -foot.z)
        g.scale(1 / size, 1 / size, 1 / size)
        const cut = ob.material.alphaTest > 0
        const m = cut
          ? new T.MeshLambertMaterial({
              side: T.DoubleSide,
              map: ob.material.map,
              alphaTest: key.startsWith('grass') ? 0.071 : /fir|conifer/.test(key) ? 0.14 : 0.28,
            })
          : ob.material.clone()
        if (cut) {
          m.shadowSide = T.DoubleSide
          m.onBeforeCompile = (s) => {
            s.uniforms.tWind = time
            s.vertexShader =
              'uniform float tWind; varying float heightInCrown;\n' +
              s.vertexShader.replace(
                '#include <begin_vertex>',
                `
       #include <begin_vertex>
       heightInCrown=position.y;
       vec3 foot=instanceMatrix[3].xyz;
       transformed.x+=.0031*position.y*position.y*sin(tWind*1.63+foot.x*.53+foot.z*.38);
      `,
              )
            s.fragmentShader =
              'varying float heightInCrown;\n' +
              s.fragmentShader.replace(
                '#include <opaque_fragment>',
                `
       float soft=smoothstep(0.,1.,heightInCrown);
       outgoingLight=outgoingLight*(.49+.46*soft)+diffuseColor.rgb*(.106+.24*soft);
       #include <opaque_fragment>`,
              )
          }
        }
        for (const rows of Object.values(groups)) {
          const batch = new T.InstancedMesh(g, m, rows.length),
            o = new T.Object3D()
          const a = rows[0]
          batch.name = key
          const cellX = (Math.floor(a[2] / span) + 0.5) * span,
            cellZ = (Math.floor(a[4] / span) + 0.5) * span
          rows.sort((a, b) => a[2] - b[2])
          rows.forEach(([, i, x, y, z, h, yaw, v, tint], k) => {
            o.position.set(x, y, z)
            o.rotation.y = yaw
            o.scale.set(h * v, h, h * (key.startsWith('grass') ? 1.8 : 1))
            o.updateMatrix()
            batch.setMatrixAt(k, o.matrix)
            batch.setColorAt(
              k,
              scan ? new T.Color(tint, tint, tint) : new T.Color(tint * 0.89, tint * 1.08, tint * 0.81),
            )
          })
          batch.castShadow = !low
          batch.receiveShadow = true
          batch.computeBoundingSphere()
          packets.push({
            batch,
            cellX,
            cellZ,
            max: (key === 'conifers' ? 335 : low ? 62 : scan ? 110 : 142) + span * 0.71,
          })
          scene.add(batch)
        }
      })
    })
  }
  await Promise.all(Object.entries(files).map(create))
  return (p) => {
    for (const t of packets) t.batch.visible = Math.hypot(t.cellX - p.x, t.cellZ - p.z) < t.max
  }
}
