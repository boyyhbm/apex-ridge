import { ardennes } from './ardennes.js'
import { valley } from './valley.js'
import { woodland, bankRows, rootElevation } from './forest.js'
import { landmarks, service, shoulders, sectorMaterials } from './raidillon.js'
import { spaGround, spaPaved, spaKerb } from './spa.js'
import { spectators } from './spectators.js'
import { createLine } from './line.js'
import { kerbProfile } from './ride.js'
import { garages } from './garages.js'
import { apron as pitApron, station } from './pit.js'
import { verge } from './verge.js'
import { pavement } from './pavement.js'
import * as T from 'three'
import { length, frame, curvature, clamp, wrap, activeTrack, clearance, runoff } from './race.js'
import { texture } from './car.js'
const V = T.Vector3,
  PI = Math.PI
import { assets } from './resources.js'
export function terrain(scene, options = {}) {
  const real = activeTrack.id !== 'alpine',
    spa = activeTrack.id === 'spa',
    italy = activeTrack.id === 'monza',
    austria = activeTrack.id === 'spielberg'
  let seed = 105
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const basic = (color, props = {}) => new T.MeshBasicMaterial({ color, ...props, side: T.DoubleSide })
  const std = (color, props = {}) => new T.MeshStandardMaterial({ color, side: T.DoubleSide, ...props })
  const { road, capture, contacts } = (options.surface || pavement)(assets)
  const grass = std(0xbfc990, {
    map: assets.grass_groundDiffuse,
    normalMap: assets.grass_groundnor_gl,
    normalScale: new T.Vector2(0.56, 0.56),
    roughness: 0.98,
  })
  const gravel = std(0x958977, {
    map: assets.gravel_ground_01Diffuse,
    normalMap: assets.gravel_ground_01nor_gl,
    normalScale: new T.Vector2(0.86, 0.86),
    roughness: 0.92,
  })
  const rock = std(0x9cacc1, {
    map: assets.rock_face_04Diffuse,
    normalMap: assets.rock_face_04nor_gl,
    normalScale: new T.Vector2(1.15, 1.15),
    roughness: 0.94,
  })
  // World-space projections blend rock strata continuously across adjacent stones.
  rock.onBeforeCompile = (shader) => {
    shader.uniforms.moss = { value: assets.grass_groundDiffuse }
    shader.vertexShader =
      'varying vec3 ridgePos,ridgeNormal;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      vec4 stonePosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
       stonePosition=instanceMatrix*stonePosition;
      #endif
      ridgePos=(modelMatrix*stonePosition).xyz;
      ridgeNormal=inverseTransformDirection(transformedNormal,viewMatrix);
    `,
      )
    shader.fragmentShader =
      'varying vec3 ridgePos,ridgeNormal;uniform sampler2D moss;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 weights=pow(abs(normalize(ridgeNormal)),vec3(3.));
      weights/=max(dot(weights,vec3(1.)),.001);
      vec3 stone=ridgePos*vec3(.147,.219,.147);
      stone.y+=.047*sin(stone.x*3.+stone.z);
      vec3 granite=texture2D(map,stone.zy).rgb*weights.x
        +texture2D(map,stone.xz).rgb*weights.y+texture2D(map,stone.xy).rgb*weights.z;
      float fissure=texture2D(map,stone.xy*3.1+stone.z*.64).g;
      vec3 growth=texture2D(moss,ridgePos.xz*.163).rgb;
      float ledge=smoothstep(.19,.89,ridgeNormal.y+.5*(fissure-.27));
      diffuseColor.rgb*=mix(granite*(.74+1.23*fissure),growth*vec3(.9,1.,.57),ledge*.76);
    `,
      )
  }
  if (spa) {
    const far = valley(assets.grass_groundDiffuse)
    if (options.gallery) {
      options.turf(grass, assets, true)
      far.material = grass
    }
    scene.add(far)
  }
  const foliage = verge(scene, rock, options.grove)
  const turf = std(0x9dad55, {
    map: assets.grass_groundDiffuse,
    normalMap: assets.grass_groundnor_gl,
    normalScale: new T.Vector2(0.64, 0.64),
    roughness: 0.96,
  })
  turf.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
     #include <map_fragment>
     float detail=texture2D(map,vMapUv*3.87).g;
     diffuseColor.rgb*=mix(.62,1.14,smoothstep(.0,.13,vMapUv.x))*(1.-.73*smoothstep(.54,1.,vMapUv.x))*(.8+1.47*detail);
    `,
    )
  }
  const white = std(0xe9e6d9, {
      normalMap: assets.painted_concretenor_gl,
      normalScale: new T.Vector2(0.27, 0.27),
    }),
    red = std(0xde1714),
    barrier = std(0xc0c1c6, { metalness: 0.64, roughness: 0.38 }),
    black = std(0x13181d)
  barrier.onBeforeCompile = (shader) => {
    shader.uniforms.railWear = { value: assets.asphalt_02Diffuse }
    shader.vertexShader =
      'varying vec2 rail;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrail=uv;')
    shader.fragmentShader =
      'uniform sampler2D railWear; varying vec2 rail;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float rib=abs(fract(rail.x*3.)-.5);
    float bolt=length(vec2((fract(rail.y*1.5)-.5)*1.95,rib*.22));
    float seam=fract(rail.y*.75);
    float stripe=sin(rail.y*96.+rail.x*18.);
    float dirt=texture2D(railWear,vec2(rail.x*.28,rail.y*.23)).r;
    diffuseColor.rgb*=mix(vec3(.48,.39,.31),vec3(1.02),smoothstep(.06,.25,dirt))*(.97+.03*stripe);
    diffuseColor.rgb*=(.24+.64*smoothstep(0.,.26,rib))*(.21+.79*smoothstep(0.,.009,seam));
    diffuseColor.rgb*=mix(.24,1.,smoothstep(.009,.023,bolt));
   `,
      )
  }
  const meshTex = texture(
    (g, w, h) => {
      g.strokeStyle = '#393d40'
      g.lineWidth = 1.4
      for (let i = 0; i < 8; i++) {
        for (const d of [-1, 1])
          for (const offset of [0, -128]) {
            const x = i * 16 + offset
            g.moveTo(x, d === 1 ? 0 : 128)
            g.lineTo(x + 128, d === 1 ? 128 : 0)
          }
      }
      g.stroke()
    },
    128,
    128,
  )
  const fence = basic(0xffffff, { map: meshTex, transparent: true, opacity: 0.62, depthWrite: false })
  const pattern = texture(
    (g, w, h) => {
      g.fillStyle = spa ? '#f4bd12' : '#d8d1c5'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#b6251c'
      g.fillRect(0, 0, w, h / 2)
      for (let i = 0; i < 12000; i++) {
        g.fillStyle = 'rgba(20,21,24,' + random() * 0.36 + ')'
        g.fillRect(random() * w, random() * h, random() * 12, random() * 3)
      }
    },
    128,
    512,
  )
  pattern.wrapT = T.RepeatWrapping
  const curb = std(0xffffff, {
    map: pattern,
    normalMap: assets.painted_concretenor_gl,
    normalScale: new T.Vector2(0.68, 0.68),
    roughness: 0.42,
  })
  curb.onBeforeCompile = (shader) => {
    shader.uniforms.wear = { value: assets.asphalt_02Diffuse }
    shader.fragmentShader =
      'uniform sampler2D wear;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    float chips=texture2D(wear,vMapUv*vec2(.52,3.8)).r;
    float scuff=texture2D(wear,vMapUv*vec2(2.4,.84)).g;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.054,.048,.045),.6*(1.-smoothstep(.031,.119,scuff)));
    float ridges=fract(18.*vMapUv.y);
    float edgeWear=1.-smoothstep(.0,.11,min(vMapUv.x,1.-vMapUv.x));
    diffuseColor.rgb*=clamp(chips*6.,.12,1.3)*(.72+.28*smoothstep(.01,.21,ridges));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044),.69*edgeWear);
   `,
      )
  }
  const groove = createLine()
  const board = texture((g, w, h) => {
    g.fillStyle = '#13171e'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ff392d'
    for (let j = 0; j < 3; j++) {
      g.beginPath()
      const x = 76 + j * 46
      g.moveTo(x, 38)
      g.lineTo(x + 31, 38)
      g.lineTo(x - 3, 93)
      g.lineTo(x - 34, 93)
      g.fill()
    }
    g.fillStyle = 'white'
    g.font = '72px Race'
    g.fillText('APEX RIDGE', 211, 90, w - 235)
  })
  board.wrapS = T.RepeatWrapping
  const banner = basic(0xffffff, { map: board })
  const sign = (side) =>
    basic(0xffffff, {
      map: texture((g, w, h) => {
        g.fillStyle = '#11151c'
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#ff4b22'
        if (side < 0) {
          g.translate(w, 0)
          g.scale(-1, 1)
        }
        for (let i = 0; i < 4; i++) {
          const x = i * 128 + 16
          g.beginPath()
          g.moveTo(x, 8)
          g.lineTo(x + 43, 8)
          g.lineTo(x + 99, 64)
          g.lineTo(x + 43, 120)
          g.lineTo(x, 120)
          g.lineTo(x + 56, 64)
          g.fill()
        }
      }),
    })
  const signs = [sign(-1), sign(1)]
  const distanceBoards = [50, 100, 150].map((d) =>
    basic(0xffffff, {
      map: texture(
        (g, w, h) => {
          g.fillStyle = 'white'
          g.fillRect(0, 0, w, h)
          g.fillStyle = '#171822'
          g.font = '800 94px sans-serif'
          g.textAlign = 'center'
          g.fillText(d, w / 2, 100)
        },
        256,
        128,
      ),
    }),
  )
  const wind = { value: 0 }
  const stands = spectators(scene, wind)
  const forest = spa && woodland(scene, [assets.tree, assets.sapling, assets.canopy], wind)
  if (spa)
    ardennes(scene, assets.ardennes, wind, assets['ardennes-lod'], assets.canopy, assets.ardennes_nor_gl)
  const cloth = new T.PlaneGeometry(1, 1, 16, 24)
  const flag = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    map: texture(
      (g, w, h) => {
        g.fillStyle = '#e92118'
        g.fillRect(0, 0, w, h)
        g.fillStyle = 'white'
        if (real) {
          if (austria) g.fillRect(0, h / 3, w, h / 3)
          else {
            g.fillStyle = italy ? '#008149' : '#111317'
            g.fillRect(0, 0, w / 3, h)
            g.fillStyle = italy ? 'white' : '#ffd02c'
            g.fillRect(w / 3, 0, w / 3, h)
          }
          return
        }
        g.fillRect(45, 105, 38, 116)
        g.fillRect(6, 144, 116, 38)
        g.fillStyle = '#fff9'
        g.fillRect(0, 284, w, 6)
      },
      128,
      320,
    ),
  })
  // Vary the breeze between flagpoles. Fasten the leading vertical edge,
  // roll the fabric on the free end, and rotate its normal with the folds.
  flag.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      float freeEnd=1.-uv.x;
      float gust=wind*3.86+mod(instanceMatrix[3].x,8.);
      float phase=freeEnd*9.-gust+1.6*uv.y;
      float ripple=freeEnd*21.-gust*1.41+4.4*uv.y;
      float fold=.205*sin(phase)+.053*sin(ripple);
      objectNormal=normalize(vec3(fold+freeEnd*(1.845*cos(phase)+1.113*cos(ripple)),-.25*freeEnd*cos(phase),1.));
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      transformed.z+=freeEnd*fold;
      transformed.x+=.145*freeEnd*freeEnd;
      transformed.y+=freeEnd*(.016*sin(phase)-.022);
    `,
        )
  }
  const tree = new T.MeshLambertMaterial({
    map: assets.tree,
    side: T.DoubleSide,
    alphaTest: 0.413,
    emissive: 0x090d11,
  })
  tree.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind; varying float canopy;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      canopy=fract(sin(dot(mod(anchor.xz,131.),vec2(7.891,2.357)))*132.6);
      float crown=smoothstep(.08,.92,uv.y);
      transformed.x*=1.+.27*(canopy-.5)+.086*crown*sin(uv.y*17.+canopy*11.);
      float gust=sin(.91*wind+.047*anchor.x+.061*anchor.z);
      float sway=.013*gust+.007*sin(wind*1.76+canopy*11.+uv.y*2.);
      transformed.x+=crown*(sway+.006*sin(anchor.x+anchor.z+uv.y*4.));
    `,
      )
    shader.fragmentShader = 'varying float canopy;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    diffuseColor.rgb*=mix(vec3(.94,1.19,.99),vec3(1.68,1.46,.92),canopy);
    diffuseColor.rgb*=mix(vec3(.48,.5,.5),vec3(1.31,1.24,1.33),smoothstep(.06,.68,vMapUv.y));
   `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      // Back-lit leaves transmit some light even on a face pointing away from the sun.
      float leaf = smoothstep(.008,.066,diffuseColor.g);
      float rim = min(1.,abs(vMapUv.x-.5)*1.25+vMapUv.y*.67);
      outgoingLight+=diffuseColor.rgb*(.18+.45*rim)*(.55+.45*leaf)*vec3(1.14,1.,.72);
      #include <opaque_fragment>
    `,
      )
  }
  const species = [
    tree,
    ...[assets.sapling, assets.canopy].map((map) => {
      const mat = tree.clone()
      mat.map = map
      mat.alphaTest = 0.284
      mat.onBeforeCompile = tree.onBeforeCompile
      return mat
    }),
  ]
  const unit = new T.BoxGeometry(),
    crownShape = new T.PlaneGeometry(1, 1, 1, 4),
    trunkShape = new T.CylinderGeometry(0.13, 0.5, 1, 6),
    bark = std(0x655346, { map: assets.rock_face_04Diffuse, roughness: 1 }),
    plane = new T.PlaneGeometry()
  const transform = new T.Object3D()
  let batches = new Map()
  function item(key, mat, pos, scale, yaw, flat = false, light = 1, pitch = 0, roll = 0) {
    if (!batches.has(key)) batches.set(key, { mat, flat, items: [] })
    transform.position.copy(pos)
    transform.scale.set(...scale)
    transform.rotation.set(pitch, yaw, roll, 'YXZ')
    transform.updateMatrix()
    batches.get(key).items.push([transform.matrix.clone(), light])
  }
  function emit() {
    for (const [key, { mat, flat, items }] of batches) {
      if (key === 'crowd' || key === 'eaaudience') {
        stands.fill(items, plane, mat)
        continue
      }
      const mesh = new T.InstancedMesh(
        mat === bark
          ? trunkShape
          : species.includes(mat)
            ? crownShape
            : mat === flag
              ? cloth
              : flat
                ? plane
                : unit,
        mat,
        items.length,
      )
      items.forEach(([m, v], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, new T.Color(v, v, v))
      })
      if (key.startsWith('ea')) mesh.userData.landmark = mesh.userData.sector = true
      mesh.castShadow = !flat || species.includes(mat)
      mesh.receiveShadow = true
      scene.add(mesh)
    }
    batches.clear()
  }
  const sector = spa && sectorMaterials(assets)
  if (sector && options.turf) options.turf(sector.verge, assets)
  if (spa) {
    // Exit lane delineators, service gate and direction beacons. All feet
    // are on the far shoulder of the support road outside the player rail.
    const porcelain = std(0xe4ded3, { roughness: 0.72 })
    const strip = std(0xb72d19, { roughness: 0.39 })
    const sign = std(0x1a2929, { roughness: 0.67 })
    for (const s of [912, 931, 952, 970, 986, 1002, 1018, 1034, 1050, 1066, 1082]) {
      const f = frame(s)
      const x = service(s) + 2.09
      const mark = (key, m, h, w, d, l) => item('ea' + key, m, f.at(x, h), [w, d, l], f.yaw)
      mark('peg', porcelain, 0.86, 0.104, 1.43, 0.101)
      mark('pegStripe', strip, 1.4, 0.109, 0.147, 0.113)
      if (s === 931 || s === 1002) {
        mark('pole', barrier, 2.4, 0.083, 4.76, 0.083)
        mark('repeater', sign, 3.98, 0.92, 0.78, 0.176)
        mark('sunshade', black, 4.38, 0.999, 0.055, 0.52)
        mark('mounting', porcelain, 3.42, 0.24, 0.31, 0.14)
      }
    }
    emit()
  }
  for (const turn of activeTrack.turns) {
    if (spa && turn > 700 && turn < 1280) continue
    const side = curvature(turn) > 0 ? -1 : 1
    distanceBoards.forEach((mat, i) => {
      const d = turn - (i + 1) * 50
      const f = frame(d),
        x = 8.83 + runoff(d, side)
      if (side > 0 && pitApron(station(d, length))) return
      item('distance' + i, mat, f.at(side * x, 1.46), [1.46, 0.73, 1], f.yaw, true)
      item('post', barrier, f.at(side * x, 0.56), [0.068, 1.12, 0.068], f.yaw)
    })
  }
  for (const s of [-135, -116, -97, -78, -59, -40, -21, -2, 17, 36, 55, 74, 93, 112]) {
    const f = frame(s)
    item('post', barrier, f.at(-10.3, 3.8), [0.071, 7.6, 0.071], f.yaw)
    item('flag', flag, f.at(-10.94, 5.75), [1.36, 3.63, 1], f.yaw + 0.32, true)
  }
  emit()
  const blocks = spa
    ? [
        [0, -1, 18],
        [596, -1, 10],
        [6553, -1, 6],
      ]
    : italy
      ? [
          [0, -1, 26],
          [497, -1, 15],
          [1766, 1, 8],
          [3551, 1, 11],
          [4750, -1, 12],
        ]
      : [
          [0, -1, 24],
          [462, -1, 18],
          [1154, -1, 12],
          [1976, -1, 11],
          [3540, -1, 10],
        ]

  function nearStand(s, side) {
    return blocks.some(
      ([center, bank, count]) =>
        side === bank && Math.abs(wrap(s - center + length * 0.5, length) - length * 0.5) < count * 4 + 10,
    )
  }
  const n = Math.ceil(length / 2),
    step = length / n
  const apron = std(italy ? 0x227e52 : spa ? 0x216d63 : 0xad272a, {
    roughness: 0.7,
    normalMap: assets.asphalt_tracknor_gl,
    normalScale: new T.Vector2(0.29, 0.29),
  })
  const escape = std(0xffffff, {
    map: assets.asphalt_trackDiffuse,
    normalMap: assets.asphalt_tracknor_gl,
    normalScale: new T.Vector2(0.36, 0.36),
    roughness: 0.79,
  })
  escape.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      // Scuffed red perimeter over green and grey paved escape zones.
      vec2 st=vMapUv;
      float stone=texture2D(map,st*vec2(2.82,1.9)).r;
      float line=1.-smoothstep(.004,.012,abs(st.x-.29));
      float streak=.5+.5*sin(st.x*154.+st.y*.71+sin(st.y*.9));
      float rubbed=smoothstep(.15,.55,st.x)*(1.-smoothstep(.66,.93,st.x))*streak;
      vec3 paint=mix(vec3(.021,.11,.072),vec3(.113,.108,.103),smoothstep(.265,.272,st.x));
      paint=mix(paint,vec3(.47,.043,.023),smoothstep(.646,.65,st.x));
      diffuseColor.rgb=mix(paint,vec3(.55),line)*clamp(61.*stone,.42,1.5)*(1.-.33*rubbed);
    `,
    )
  }
  const impact = std(0xffffff, { map: assets.concrete_wall_008_Diffuse, roughness: 0.81 })
  impact.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec2 st=vMapUv;
      float seam=smoothstep(0.,.021,abs(fract(st.y*8.+.5)-.5));
      float grain=texture2D(map,st*vec2(.31,3.)).r;
      vec3 cover=mix(vec3(.43,.025,.013),vec3(.72,.375,.022),step(.5,fract(st.y)));
      float strap=1.-smoothstep(.004,.012,abs(fract(st.y*2.+.13)-.5));
      float joint=1.-smoothstep(.0,.017,abs(st.x-.4));
      float oxide=texture2D(map,st*vec2(.84,13.2)).g;
      cover*=mix(vec3(.29,.26,.23),vec3(1.),smoothstep(.0,.12,st.x+.09*oxide));
      cover*=1.-.39*joint-.44*strap;
      cover*=.83+.33*oxide;
      diffuseColor.rgb=cover*clamp(grain*2.04,.42,1.14)*(.31+.69*seam)*mix(.42,1.,smoothstep(.0,.32,st.x));
    `,
    )
  }
  const samples = Array.from({ length: n + 1 }, (_, i) => frame(i * step))
  // Cross sections follow the same arc length parametrization as vehicle physics.
  for (let start = 0; start < n; start += 80) {
    const end = Math.min(n, start + 80)
    const paved = spa && spaPaved((start + end) * step * 0.5)
    const slice = sector && start * step >= 640 && end * step <= 1280
    function ribbon(mat, profile, repeat = 5, across = 1, casts = false, flatKerb = null, raw = false) {
      const groups = []
      const wear = []
      const pos = [],
        uv = [],
        inds = []
      for (let j = start; j <= end; j++) {
        const f = samples[j],
          s = j * step
        const row = typeof profile === 'function' ? profile(s) : profile
        row.forEach(([x, h], i) => {
          if (!raw && real && mat !== escape && Math.abs(x) > 7.28) {
            const side = Math.sign(x),
              extra = runoff(s, side)
            const ground = Math.abs(x) > 10
            if (ground) {
              const cap = clearance(s, side)
              x = side * Math.min(cap, Math.abs(x) + extra)
              h = Math.min(h, 0.062 * (Math.abs(x) - 10))
            } else if (Math.abs(x) > 9) x += side * extra
          }
          if (spa && mat === grass) {
            h = spaGround(s, x, h)
            if (options.gallery) h = options.gallery.bench(s, x, h)
            if (slice && x > 0 && x <= service(s) + 11) h = Math.min(-0.24, h)
          }
          if (x > 9.51 && mat === grass && pitApron(station(s, length))) h = Math.min(h, -0.19)
          if (x > 12 && mat === rock && pitApron(station(s, length))) h = -3
          const p = f.at(x, h),
            a = pos.length / 3,
            m = row.length
          pos.push(p.x, p.y, p.z)
          uv.push((i / (m - 1)) * across, s / repeat)
          if (mat === road) {
            // Carry the lateral position of the driven line into the material,
            // with extra rubber on the approach to a tight corner.
            const k = Math.max(
              Math.abs(curvature(s)),
              Math.abs(curvature(s + 38)),
              Math.abs(curvature(s + 74)),
            )
            wear.push(groove.offset(s), Math.min(1, k * 39))
          }
          const inPit =
            x > 6.2 &&
            row[0][0] > 6.2 &&
            mat !== grass &&
            mat !== rock &&
            pitApron(station(s - step / 2, length))
          if (flatKerb && i === 1 && j > start) {
            const index = spaKerb(s - step * 0.5, Math.sign(x)) > 0 ? 0 : 1
            if (groups.at(-1)?.index !== index) groups.push({ index, start: inds.length, count: 0 })
            groups.at(-1).count += 6 * (m - 1)
          }
          if (j > start && i && !inPit) inds.push(a - m - 1, a - m, a, a - m - 1, a, a - 1)
        })
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      if (wear.length) geo.setAttribute('groove', new T.Float32BufferAttribute(wear, 2))
      geo.setIndex(inds)
      geo.computeVertexNormals()
      for (const g of groups) geo.addGroup(g.start, g.count, g.index)
      const mesh = new T.Mesh(geo, flatKerb ? [mat, flatKerb] : slice && mat === grass ? sector.verge : mat)
      mesh.receiveShadow = true
      if (mat === grass && options.gallery) mesh.userData.slope = true
      if (raw || [road, white, curb, grass, gravel, turf, escape, apron].includes(mat)) mesh.layers.set(1)
      if (slice) mesh.userData.sector = true
      mesh.castShadow = casts
      scene.add(mesh)
    }
    ribbon(
      road,
      [
        [-6.5, 0],
        [6.5, 0],
      ],
      6,
      2,
    )
    for (const side of [-1, 1]) {
      const edge = (mat, row, ...rest) =>
        ribbon(
          mat,
          row.map(([x, h]) => [x * side, h]),
          ...rest,
        )
      edge(white, [
        [6.02, 0.015],
        [6.18, 0.015],
      ])
      if (slice)
        shoulders(
          (m, p, r, a, c, k) => ribbon(m, p, r, a, c, k, true),
          side,
          sector,
          curb,
          kerbProfile,
          start * step,
        )
      else edge(curb, [[6.18, 0], ...kerbProfile], 6.5)
      const pads = paved && (!slice || side < 0 || start * step >= 1120)
      if (pads) {
        if (!slice)
          ribbon(
            escape,
            (s) => [
              [7.28 * side, 0.0],
              [(9.53 + runoff(s, side)) * side, 0.0],
            ],
            5,
          )
        edge(
          impact,
          [
            [9.33, -0.045],
            [9.31, 0.1],
            [9.31, 0.45],
            [9.315, 0.46],
            [9.315, 0.48],
            [9.31, 0.49],
            [9.31, 0.91],
            [9.33, 0.98],
            [9.28, 1.06],
            [9.91, 1.06],
            [9.96, -0.08],
          ],
          16,
          1,
          true,
        )
      } else if (!slice) {
        edge(
          gravel,
          [
            [6.46, -0.014],
            [9.72, -0.03],
          ],
          4,
        )
        edge(
          turf,
          [
            [7.27, -0.016],
            [7.54, -0.007],
            [9.6, 0.001],
          ],
          2.72,
        )
        if (real)
          edge(
            apron,
            [
              [7.25, 0.006],
              [italy ? 8.37 : 7.94, 0.008],
            ],
            3,
          )
      }
      edge(black, [
        [9.55, 0.02],
        [9.55, 0.63],
      ])
      edge(
        barrier,
        [
          [9.46, 0.17],
          [9.32, 0.26],
          [9.45, 0.39],
          [9.32, 0.51],
          [9.45, 0.64],
          [9.32, 0.76],
          [9.45, 0.83],
        ],
        3,
        1,
        true,
      )
      edge(grass, bankRows, 11, 4)
      const cliff = (s) => (real ? 0 : Math.max(0, Math.sin((8 * PI * s) / length + side) * 0.82 + 0.21))
      if (!real)
        ribbon(
          rock,
          (s) => [
            [15 * side, -0.45],
            [side * (18 + Math.sin((s * 52 * 2 * PI) / length)), cliff(s) * 6 - 1],
            [
              side * (21 + 2 * Math.cos((s * 43 * 2 * PI) / length)),
              cliff(s) * (14 + 1.45 * Math.sin((s * 171 * 2 * PI) / length)) - 1.6,
            ],
            [side * 35, cliff(s) * 17 - 2.6],
          ],
          11,
          2,
          true,
        )
      const fenced = slice
        ? side < 0 || start * step >= 1120
        : paved || italy || start === 0 || start + 80 >= n || start % 320 === 0
      if (fenced)
        edge(
          slice ? sector.fence : fence,
          [
            [9.75, 0.69],
            [9.75, 3.54],
            [9.15, 4.14],
          ],
          slice ? 2.45 : 1.37,
          slice ? 1.54 : 2.5,
        )
      for (let j = start; j < end; j++) {
        const f = samples[j],
          s = j * step
        const extra = runoff(s, side)
        if (side > 0 && pitApron(station(s, length))) continue
        if (j % 2 === 0) {
          const height = fenced ? 3.56 : 1
          item('post', barrier, f.at(side * (9.72 + extra), height / 2), [0.11, height, 0.112], f.yaw)
          if (!slice && j % 8 === 0)
            item('marker', red, f.at(side * (9.26 + extra), 0.66), [0.09, 0.24, 0.34], f.yaw)
        }
        if (slice) {
          // Downhill access is protected by a second, waist-high rail.
          if (side > 0 && s >= 904 && s <= 1080 && j % 2 === 0) {
            const x = service(s) + 2.08
            item('eaSupport', barrier, f.at(x, 0.68), [0.068, 0.92, 0.066], f.yaw)
            const a = f.at(x, 1.14),
              b = frame(s + 4).at(service(s + 4) + 2.08, 1.14)
            const run = b.clone().sub(a)
            item(
              'eaHandrail',
              barrier,
              a.lerp(b, 0.5),
              [0.072, 0.067, run.length() + 0.04],
              Math.atan2(-run.x, -run.z),
              false,
              1,
              Math.asin(run.y / run.length()),
            )
          }
          continue
        }
        const bend = curvature(s)
        if (!paved && Math.abs(bend) > 0.008 && side * bend < 0 && j % 9 === 0)
          item(
            'turn' + side,
            signs[side < 0 ? 1 : 0],
            f.at(side * (9.48 + extra), 1.58),
            [4, 1, 1],
            f.yaw - side * 0.82,
            true,
          )
        else if (!paved && j % 30 === 0)
          item('sponsor', banner, f.at(side * (9.66 + extra), 1.42), [4.8, 1.2, 1], f.yaw - side * 1.35, true)
        if (!paved && ((Math.abs(bend) > 0.008 && side * bend < 0 && j % 9 === 0) || j % 30 === 0))
          item('post', barrier, f.at(side * (9.58 + extra), 0.66), [0.12, 1.32, 0.12], f.yaw)
        const density = 0.44 + 0.47 * Math.sin(s * 0.031 + side)
        for (let k = 0; k < 3; k++) {
          if (random() > 0.19 + density * 0.77) continue
          const x = 12 + extra + random() * (austria ? 46 : 32)
          if (real) {
            if (
              (x < 35 + extra && nearStand(s, side)) ||
              x + 4 > clearance(s, side) ||
              (x < 30 && (s < 135 || s > length - 135))
            )
              continue
            if (austria && (x < 27 || Math.sin(s * 0.012 + side) > -0.05)) continue
          }
          if ((x < 22 && cliff(s) > 0.3) || (side < 0 && (s < 95 || s > length - 85) && x < 30)) continue
          const h = real ? (spa ? 9 : 6) + random() * (spa ? 18 : 12) : 4 + random() * 16,
            base = spa
              ? rootElevation(s, side, x, extra, clearance(s, side)) - 0.29
              : real
                ? -0.56
                : x > 22
                  ? Math.max(-0.55, cliff(s) * 11 - 4)
                  : -0.42
          const rot = f.yaw + random() * PI
          const brightness = 0.62 + random() * 0.63
          const variant = Math.abs(Math.sin(x * 223 + s * 7))
          const kind = variant < (italy ? 0.12 : spa ? 0.63 : 0.72) ? 0 : variant < 0.872 ? 1 : 2
          const height = h * (kind === 1 ? 0.71 : kind === 2 ? 0.85 : 1)
          // Leave the open infield, visible banks and grandstand sightlines clear.
          const byGallery = options.gallery && side < 0 && s > 1036 && s < 1226
          const keepClear = byGallery ? 56 : options.grove && s > 790 && s < 1140 ? 54 : side > 0 ? 36 : 31
          // The experimental planting strip replaces both legacy planes. Advance
          // the seeded stream just as if we had built the pair.
          const planted = options.grove && s >= 1140 && s < 1370 && x < extra + 37
          if (planted || (spa && s > 635 && s < 1240 && x < keepClear)) {
            random()
            random()
            continue
          }
          // Understory at the forest edge, below the mature tree canopy.
          if (spa && s < 1510 && x > 22 && !nearStand(s, side)) {
            const margin = Math.max(x - 3.8, 14 + extra)
            const shrub = 2.2 + 2.6 * (0.5 + 0.5 * Math.sin(37 * x + s))
            const foot = rootElevation(s, side, margin, extra, clearance(s, side)) - 0.48
            const crown = f.at(side * margin, foot + 0.42 * shrub)
            for (let a = 0; a < 2; a++)
              item(
                'tree2',
                species[2],
                crown,
                [shrub * 1.72, shrub, 1],
                rot + (a * PI) / 2,
                true,
                brightness * 1.27,
              )
          }
          const pos = f.at(side * x, base + 0.5 * height)
          if (forest) forest.plant(kind, f.at(side * x, base), height, rot, brightness)
          if (x < 34) {
            const d = height * (kind === 0 ? 0.025 : 0.032)
            item(
              'bark',
              bark,
              f.at(side * x, base + 0.225 * height),
              [d, 0.45 * height, d],
              rot,
              false,
              brightness * 2,
            )
          }
          for (let q = 0; q < 2; q++)
            item(
              'tree' + kind,
              species[kind],
              pos,
              [height * ([0.36, 0.55, 0.872][kind] + 0.22 * random()), height, 1],
              rot + (q * PI) / 2,
              true,
              brightness * (kind === 2 ? 1.64 : 1) * (options.grove && s >= 1370 && s < 1860 ? 0.53 : 1),
            )
        }
      }
    }
    emit()
  }

  // Cantilevered grandstands. Each bay follows the local grade and tangent.
  if (real) {
    // One long alpha-tested texture per seating row keeps the spectators
    // out of the per-frame animation and shadow passes.
    const audience = std(0xffffff, {
      map: texture(
        (g, w, h) => {
          for (let i = 0; i < 15; i++) {
            const x = i * 68 + 32 + random() * 11,
              y = 27 + random() * 17
            g.fillStyle = spa ? '#881919' : italy ? '#254768' : '#21365a'
            g.fillRect(x - 29, 81, 58, 47)
            if (random() < 0.18) continue
            g.fillStyle = ['#a62d21', '#303746', '#111922', '#e2c296', '#495c84', '#dad6ce', '#9f743e'][
              Math.floor(random() * 7)
            ]
            const shirt = g.fillStyle
            const stripe = g.createLinearGradient(x - 27, 0, x + 27, 0)
            stripe.addColorStop(0, '#1c1c23')
            stripe.addColorStop(0.24, shirt)
            stripe.addColorStop(0.8, shirt)
            stripe.addColorStop(1, '#13151a')
            g.fillStyle = stripe
            g.beginPath()
            g.roundRect(x - 25, y + 27, 50, 73, [15, 15, 4, 4])
            g.fill()
            g.fillStyle = '#0c101772'
            g.fillRect(x - 14, y + 64, 29, 25)
            for (const sign of [-1, 1]) {
              const elbow = x + sign * 24
              g.strokeStyle = shirt
              g.lineCap = 'round'
              g.lineWidth = 12
              g.beginPath()
              g.moveTo(x + sign * 16, y + 35)
              g.lineTo(elbow, y + 59)
              g.lineTo(x + sign * 11, y + 68)
              g.stroke()
            }
            g.fillStyle = 'hsl(21 39% ' + (29 + random() * 45) + '%)'
            g.beginPath()
            g.ellipse(x, y + 13, 11, 15, 0, 0, PI * 2)
            g.fill()
            g.fillStyle = random() > 0.28 ? '#231d18' : '#c42e1e'
            g.beginPath()
            g.ellipse(x, y + 4, 13, 9, 0, 0, PI * 2)
            g.fill()
            g.fillStyle = '#1f181a90'
            g.fillRect(x - 11, y + 11, 21, 5)
            g.fillStyle = '#10091469'
            g.fillRect(x - 25, y + 62, 51, 48)
          }
        },
        1024,
        128,
      ),
      alphaTest: 0.47,
      roughness: 0.93,
    })
    // Shift each seating row by a whole number of seats to avoid repeated
    // columns of spectators, retaining the silhouettes along the aisles.
    audience.map.wrapS = T.RepeatWrapping
    audience.onBeforeCompile = (shader) => {
      shader.uniforms.wind = wind
      shader.vertexShader = 'varying float block;\n' + shader.vertexShader
      shader.fragmentShader =
        'varying float block; uniform float wind;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        float seat=floor(vMapUv.x*15.)+31.*block;
        float mood=fract(sin(seat*16.23)*711.3);
        float response=smoothstep(.15,.83,vMapUv.y)*(.24+.76*mood);
        vec2 shift=vec2(.0029*sin(seat+wind*2.),.046*cos(seat*.43+wind*(1.9+mood)))*response;
        vec4 spectator=texture2D(map,vec2(vMapUv.x+shift.x,clamp(vMapUv.y+shift.y,0.,1.)));
        diffuseColor*=spectator;
        diffuseColor.rgb*=mix(vec3(1.,.86,.75),vec3(.75,.93,1.08),mood);
      `,
        )
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
       #include <uv_vertex>
       float section=fract(sin(dot(mod(instanceMatrix[3].xz,200.),vec2(23.18,49.12)))*1234.532);
       block=section;
       vMapUv.x+=floor(section*15.)*68./1024.;
       vMapUv.y*=.91+.14*section;
     `,
      )
    }
    if (spa) landmarks(item, emit, sector, banner, audience, options.gallery)
    const seats = std(spa ? 0x9b2327 : italy ? 0x295a89 : 0x1e365a)
    const concrete = std(0xf4f3f0, {
      map: assets.concrete_wall_008_Diffuse,
      normalMap: assets.concrete_wall_008_nor_gl,
      roughness: 0.89,
    })
    const siding = std(0xcfd1d7, { metalness: 0.4, roughness: 0.48 })
    for (const [center, side, total] of blocks) {
      for (let j = 0; j < total; j++) {
        const s = center + (j - (total - 1) / 2) * 8,
          f = frame(s)
        if (clearance(s, side) < 33) continue
        const base = spa && center === 596 ? 31 : 12.8 + runoff(s, side)
        const part = (key, mat, x, y, w, h, d = 8.15, shade = 1) =>
          item(key, mat, f.at(side * (base + x), y), [w, h, d], f.yaw, false, shade, Math.asin(f.dir.y))
        part('concrete', concrete, 4.2, 1.05, 9.3, 2.4)
        part('backwall', black, 9.4, 5.08, 0.24, 7.8)
        for (let row = 0; row < 12; row++) {
          const x = row * 0.76
          part('riser', concrete, x, 2.19 + 0.23 * row, 0.82, 0.46 * row + 0.24)
          part('seat', seats, x + 0.17, 2.49 + 0.46 * row, 0.46, 0.43, 7.27, 0.61 + random() * 0.38)
          item(
            'crowd',
            audience,
            f.at(side * (base + x - 0.13), 2.87 + 0.46 * row),
            [7.43, 1.14, 1],
            f.yaw - side * PI * 0.5,
            true,
            (0.82 + random() * 0.41) * (1 - 0.042 * row),
          )
        }
        part('pillar', siding, 9.1, 5.26, 0.36, 10.6, 0.33)
        part('support', siding, 1.6, 6, 0.13, 7.9, 0.18)
        // A truss spans each bay. The end gables and handrails remain
        // visible along the track's tangent as the car passes the stand.
        part('beam', black, 3.8, 9.52, 12.9, 0.091, 0.14)
        part('beam', black, 3.8, 10.17, 12.9, 0.12, 0.15)
        const brace = (x, y, w, h, angle, z = 0) =>
          item(
            'brace',
            siding,
            f.at(side * (base + x), y).addScaledVector(f.dir, z),
            [w, h, 0.075],
            f.yaw,
            false,
            0.73,
            Math.asin(f.dir.y),
            side * angle,
          )
        for (let i = 0; i < 16; i++) brace(-2.24 + i * 0.8, 9.84, 1.053, 0.066, i % 2 ? 0.675 : -0.675)
        for (const y of [2.67, 3.03, 3.39]) part('balcony', siding, -0.47, y, 0.058, 0.056)
        for (let k = -4; k <= 4; k += 2) brace(-0.47, 2.77, 0.066, 1.31, 0, k)
        for (const x of [-1.52, 1.72, 5.2, 8.48]) part('roofSpine', siding, x, 10.1, 0.145, 0.273)
        if (!j || j === total - 1) {
          const z = j ? 3.96 : -3.96
          brace(4.18, 5.956, 10.58, 0.075, 0.544, z)
          brace(4.18, 5.58, 10.58, 0.059, 0.544, z)
          for (let k = 0; k < 12; k++) brace(k * 0.76, 2.81 + k * 0.46, 0.062, 1.24, 0, z)
          brace(4.18, 2.96, 9.14, 0.28, 0.544, z)
          brace(4.18, 1.91, 9.14, 0.17, 0, z)
        }
        part('canopy', siding, 4.4, 10.32, 14.4, 0.16)
        part('fascia', red, -2.61, 10.16, 0.22, 0.46)
      }
      emit()
    }
    const bridges = spa ? [738, 2105, 4075, 6392] : italy ? [426, 1570, 3150, 4650] : [1077, 1813, 3440]
    for (const s of bridges) {
      const f = frame(s)
      for (const side of [-1, 1]) {
        item('bridgePier', concrete, f.at(side * 15, 3.5), [0.76, 8, 2], f.yaw)
        item('bridgeRail', siding, f.at(0, 7.62).addScaledVector(f.dir, 1.28 * side), [32, 0.12, 0.1], f.yaw)
      }
      item('bridge', black, f.at(0, 6.11), [33, 1.24, 2.73], f.yaw)
      for (let i = -16; i <= 16; i += 2)
        item('rail', siding, f.at(i, 7.18).addScaledVector(f.dir, -1.23), [0.07, 0.91, 0.08], f.yaw)
      for (let i = -2; i <= 2; i++)
        item(
          'bridgeMark',
          banner,
          f.at(i * 6, 6.16).addScaledVector(f.dir, -1.39),
          [5.1, 1.18, 1],
          f.yaw,
          true,
        )
      emit()
    }
  }
  // Timing gantry, pit building, start boxes
  const start = frame(0)
  for (const x of [-8.7, 8.7]) item('arch', black, start.at(x, 3.53), [0.58, 7.06, 0.7], start.yaw)
  item('arch', black, start.at(0, 6.23), [18, 1.92, 0.8], start.yaw)
  for (const x of [-6.4, 0, 6.4])
    item(
      'banner',
      banner,
      start.at(x, 6.23).addScaledVector(start.dir, -0.42),
      [5.6, 1.4, 1],
      start.yaw,
      true,
    )
  emit()
  const pitUpdate = garages(scene, assets, item, emit, std, white, black, red, banner)
  function paint(mat, s, x, w, d) {
    const f = frame(s),
      m = new T.Mesh(new T.PlaneGeometry(w, d), mat)
    m.position.copy(f.at(x, 0.026))
    m.rotation.order = 'YXZ'
    m.rotation.set(-PI / 2 + Math.asin(f.dir.y), f.yaw, 0)
    m.layers.set(1)
    m.receiveShadow = true
    scene.add(m)
  }
  const check = std(0xffffff, {
    map: texture((g) => {
      g.fillStyle = '#eee'
      g.fillRect(0, 0, 512, 128)
      g.fillStyle = '#1b1b1e'
      for (let i = 0; i < 32; i++) g.fillRect(i * 16, (i % 2) * 64, 16, 64)
    }),
  })
  paint(check, 0, 0, 12, 0.8)
  for (let i = 0; i <= 7; i++)
    for (const x of [-2, 2]) {
      paint(white, -2.36 - i * 7, x, 2.75, 0.14)
      for (const b of [-1, 1]) paint(white, -2.93 - i * 7, x + b * 1.31, 0.13, 1.2)
    }
  return {
    capture,
    foliage(s, time, q, camera) {
      if (forest) forest.update(camera.position, q, camera)
      wind.value = time
      stands.update(frame(s).p, q)
      foliage(s, time, q)
    },
    contacts,
    pitUpdate(race) {
      pitUpdate(race)
      if (spa) sector.illuminate(race)
    },
  }
}
