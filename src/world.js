import { bodyShadows } from './body-shadows.js'
import { createLine } from './line.js'
import { kerbProfile } from './ride.js'
import { broadcast } from './broadcast.js'
import { garages } from './garages.js'
import { apron as pitApron, station } from './pit.js'
import { guide } from './guide.js'
import { driverView } from './driver.js'
import { models } from './models.js'
import { cockpit } from './interior.js'
import { atmosphere, reflections } from './light.js'
import { verge } from './verge.js'
import { pavement } from './pavement.js'
import * as T from 'three'
import { length, frame, curvature, clamp, wrap, activeTrack, clearance, runoff } from './race.js'
import { speedPass, skidMarks } from './effects.js'
import { car, texture, haze, vehicleAssets } from './car.js'
const V = T.Vector3,
  PI = Math.PI
const load = new T.TextureLoader()
const assets = {}
export async function preload() {
  await Promise.all([
    vehicleAssets(),
    Promise.all(
      [
        'aerial_asphalt_01_Diffuse.jpg',
        'aerial_asphalt_01_Rough.jpg',
        'concrete_wall_008_Diffuse.jpg',
        'concrete_wall_008_nor_gl.jpg',
        'fabric_leather_01_Diffuse.jpg',
        'fabric_leather_01_Rough.jpg',
        'fabric_leather_01_nor_gl.jpg',
        'scuba_suede_Rough.jpg',
        'tree.png',
        'canopy.png',
        'sapling.png',
        'daylight.jpg',
        'sunset.jpg',
        'pitlane.jpg',
        'pitlane_nor_gl.jpg',
        'hills.jpg',
        'scuba_suedeDiffuse.jpg',
        'scuba_suedenor_gl.jpg',
        'leather_whitenor_gl.jpg',
        'alps.png',
        'grass_groundnor_gl.jpg',
        'gravel_ground_01nor_gl.jpg',
        'asphalt_trackRough.jpg',
        'painted_concretenor_gl.jpg',
        'asphalt_trackDiffuse.jpg',
        'asphalt_tracknor_gl.jpg',
        'grass_groundDiffuse.jpg',
        'gravel_ground_01Diffuse.jpg',
        'rock_face_04Diffuse.jpg',
        'rock_face_04nor_gl.jpg',
        'asphalt_02Diffuse.jpg',
      ].map(async (file) => {
        const t = await load.loadAsync(
          window.apexAssets?.[file] || 'assets/' + file + (file.startsWith('asphalt_track') ? '?v=6' : ''),
        )
        t.colorSpace =
          file.startsWith('asphalt_track') || file.includes('_Rough') || file.includes('nor_gl')
            ? T.NoColorSpace
            : T.SRGBColorSpace
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.anisotropy = file.includes('asphalt')
          ? 16
          : file.includes('_Rough') || file.includes('nor_gl')
            ? 8
            : 4
        assets[file.split('.')[0]] = t
      }),
    ),
  ])
}
function terrain(scene) {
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
  const { road, capture, contacts } = pavement(assets)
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
  const foliage = verge(scene, rock)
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
    g.fillText('APEX RIDGE', 211, 90)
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
    shader.vertexShader =
      'varying float canopy;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      canopy=fract(sin(dot(mod(anchor.xz,131.),vec2(7.891,2.357)))*132.6);
      float crown=smoothstep(.08,.92,uv.y);
      transformed.x*=1.+.27*(canopy-.5)+.086*crown*sin(uv.y*17.+canopy*11.);
      transformed.x+=.006*crown*sin(anchor.x+anchor.z+uv.y*4.);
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
      const mesh = new T.InstancedMesh(mat === flag ? cloth : flat ? plane : unit, mat, items.length)
      items.forEach(([m, v], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, new T.Color(v, v, v))
      })
      mesh.castShadow = !flat || species.includes(mat)
      mesh.receiveShadow = true
      scene.add(mesh)
    }
    batches.clear()
  }
  for (const turn of activeTrack.turns) {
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
        [779, -1, 12],
        [1135, -1, 8],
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
  const samples = Array.from({ length: n + 1 }, (_, i) => frame(i * step))
  // Cross sections follow the same arc length parametrization as vehicle physics.
  for (let start = 0; start < n; start += 80) {
    const end = Math.min(n, start + 80)
    function ribbon(mat, profile, repeat = 5, across = 1, casts = false) {
      const wear = []
      const pos = [],
        uv = [],
        inds = []
      for (let j = start; j <= end; j++) {
        const f = samples[j],
          s = j * step
        const row = typeof profile === 'function' ? profile(s) : profile
        row.forEach(([x, h], i) => {
          if (real && Math.abs(x) > 7.28) {
            const side = Math.sign(x),
              extra = runoff(s, side)
            const ground = Math.abs(x) > 10
            if (ground) {
              const cap = clearance(s, side)
              x = side * Math.min(cap, Math.abs(x) + extra)
              h = Math.min(h, 0.062 * (Math.abs(x) - 10))
            } else if (Math.abs(x) > 9) x += side * extra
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
          if (j > start && i && !inPit) inds.push(a - m - 1, a - m, a, a - m - 1, a, a - 1)
        })
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      if (wear.length) geo.setAttribute('groove', new T.Float32BufferAttribute(wear, 2))
      geo.setIndex(inds)
      geo.computeVertexNormals()
      const mesh = new T.Mesh(geo, mat)
      mesh.receiveShadow = true
      if ([road, white, curb, grass, gravel, turf].includes(mat)) mesh.layers.set(1)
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
      edge(curb, kerbProfile, 6.5)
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
      edge(
        grass,
        [
          [9.53, -0.08],
          [18, 0.09],
          [31, 1],
          [52, 2],
        ],
        11,
        4,
      )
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
      if (italy || start === 0 || start + 80 >= n || start % 320 === 0)
        edge(
          fence,
          [
            [9.75, 0.69],
            [9.75, 3.54],
            [9.15, 4.14],
          ],
          1.37,
          2.5,
        )
      for (let j = start; j < end; j++) {
        const f = samples[j],
          s = j * step
        const extra = runoff(s, side)
        if (side > 0 && pitApron(station(s, length))) continue
        if (j % 2 === 0) {
          const height = italy || start === 0 || start + 80 >= n || start % 320 === 0 ? 3.56 : 1
          item('post', barrier, f.at(side * (9.72 + extra), height / 2), [0.11, height, 0.112], f.yaw)
          if (j % 8 === 0) item('marker', red, f.at(side * (9.26 + extra), 0.66), [0.09, 0.24, 0.34], f.yaw)
        }
        const bend = curvature(s)
        if (Math.abs(bend) > 0.008 && side * bend < 0 && j % 9 === 0)
          item(
            'turn' + side,
            signs[side < 0 ? 1 : 0],
            f.at(side * (9.48 + extra), 1.58),
            [4, 1, 1],
            f.yaw - side * 0.82,
            true,
          )
        else if (j % 30 === 0)
          item('sponsor', banner, f.at(side * (9.66 + extra), 1.42), [4.8, 1.2, 1], f.yaw - side * 1.35, true)
        if ((Math.abs(bend) > 0.008 && side * bend < 0 && j % 9 === 0) || j % 30 === 0)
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
            base = real ? -0.56 : x > 22 ? Math.max(-0.55, cliff(s) * 11 - 4) : -0.42
          const rot = f.yaw + random() * PI
          const brightness = 0.62 + random() * 0.63
          const variant = Math.abs(Math.sin(x * 223 + s * 7))
          const kind = variant < (italy ? 0.12 : spa ? 0.63 : 0.72) ? 0 : variant < 0.872 ? 1 : 2
          const height = h * (kind === 1 ? 0.71 : kind === 2 ? 0.85 : 1)
          const pos = f.at(side * x, base + 0.5 * height)
          for (let q = 0; q < 2; q++)
            item(
              'tree' + kind,
              species[kind],
              pos,
              [height * ([0.36, 0.55, 0.872][kind] + 0.22 * random()), height, 1],
              rot + (q * PI) / 2,
              true,
              brightness * (kind === 2 ? 1.64 : 1),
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
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
       #include <uv_vertex>
       float section=fract(sin(dot(mod(instanceMatrix[3].xz,200.),vec2(23.18,49.12)))*1234.532);
       vMapUv.x+=floor(section*15.)*68./1024.;
       vMapUv.y*=.91+.14*section;
     `,
      )
    }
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
        const base = 12.8 + runoff(s, side)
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
    foliage(s, time, q) {
      wind.value = time
      foliage(s, time, q)
    },
    contacts,
    pitUpdate,
  }
}
export function world(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.1, 410)
  scene.fog = new T.FogExp2(0xabbccb, 0.0055)
  assets.alps.mapping = T.EquirectangularReflectionMapping
  scene.environment = assets.alps
  scene.environmentIntensity = 1.04

  const sun = new T.DirectionalLight(0xffedd6, 4.95)
  const ambient = new T.HemisphereLight(0xb7d2ff, 0xa6977f, 1.16)
  scene.add(sun, sun.target, ambient)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -59, right: 59, bottom: -42, top: 42, near: 1, far: 260 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.000165
  sun.shadow.normalBias = 0.022
  const sunDir = new V(0.526, 0.496, -0.692).normalize()
  const shadowRight = new V().crossVectors(new V(0, 1, 0), sunDir).normalize()
  const shadowUp = new V().crossVectors(sunDir, shadowRight)
  function lightAt(f) {
    const focus = sun.target.position.copy(f.p).addScaledVector(f.dir, 32)
    // Keep shadow texels fixed in world space while following the driver.
    for (const axis of [shadowRight, shadowUp]) {
      const cell = (axis === shadowRight ? 118 : 84) / sun.shadow.mapSize.x
      const d = axis.dot(focus)
      focus.addScaledVector(axis, Math.round(d / cell) * cell - d)
    }
    sun.position.copy(focus).addScaledVector(sunDir, 128)
  }
  let course, currentTrack, capture, foliage, contacts, pitUpdate
  const shared = new Set(Object.values(assets))
  function buildTrack() {
    if (course) {
      scene.remove(course)
      const owned = new Set()
      course.traverse((obj) => {
        if (obj.isInstancedMesh) obj.dispose()
        if (!obj.geometry) return
        owned.add(obj.geometry)
        owned.add(obj.material)
        for (const v of Object.values(obj.material)) if (v?.isTexture && !shared.has(v)) owned.add(v)
      })
      for (const item of owned) item.dispose()
      capture.dispose()
    }
    course = new T.Group()
    scene.add(course)
    ;({ capture, foliage, contacts, pitUpdate } = terrain(course))
    lastCamera = undefined
    currentTrack = activeTrack
    const alpine = activeTrack.id === 'alpine'
    sky.hills.value = alpine
      ? -1
      : activeTrack.id === 'monza'
        ? 0.018
        : activeTrack.id === 'spa'
          ? 0.093
          : 0.132
    sky.dusk.value = -1
  }
  camera.layers.enable(1)
  camera.layers.enable(4)
  const interior = cockpit(scene, camera, assets, sunDir)
  const head = driverView()
  const heroes = new Map()
  const cars = [
    null,
    ...[0xdd2114, 0x005de6, 0xff9504, 0x343741, 0x1bb194, 0xe9ff00, 0x9322d6].map((c, i) =>
      car(c, false, (i + 1) % models.length, [9, 17, 29, 32, 55, 77, 83][i]),
    ),
  ]
  scene.add(...cars.slice(1))
  const coat = reflections(renderer, scene, cars)
  const detailShadows = bodyShadows(renderer, scene, sunDir)
  function selectVehicle(id) {
    if (cars[0]) scene.remove(cars[0], cars[0].driverSkin)
    if (!heroes.has(id)) {
      const hero = car(models[id].color, true, id)
      detailShadows.fit(hero)
      heroes.set(id, hero)
    }
    const selected = heroes.get(id)
    cars[0] = selected
    scene.add(cars[0], cars[0].driverSkin)
  }
  const flares = []
  for (const [size, color, opacity] of [
    [56, 0xffcb93, 0.07],
    [15, 0xffdfbf, 0.17],
    [7, 0xfff7ce, 0.86],
  ]) {
    const obj = new T.Sprite(
      new T.SpriteMaterial({
        map: haze(0.02, 0.62),
        color,
        opacity,
        fog: false,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    obj.scale.set(size, size, 1)
    scene.add(obj)
    flares.push(obj)
  }
  const sunPos = sunDir
  // Separate low-resolution lighting from the full-size sky visible to the driver.
  const reflectedSky = texture((g) => g.drawImage(assets.daylight.image, 0, 0, 1024, 512), 1024, 512)
  reflectedSky.mapping = T.EquirectangularReflectionMapping
  const twilight = texture((g) => g.drawImage(assets.sunset.image, 0, 0, 1024, 512), 1024, 512)
  twilight.mapping = T.EquirectangularReflectionMapping
  const sky = atmosphere(
    scene,
    assets.alps,
    sunPos,
    assets.rock_face_04Diffuse,
    assets.daylight,
    assets.hills,
  )
  function setLighting(dusk) {
    if (sky.dusk.value === +dusk) return
    sky.dusk.value = +dusk
    sky.clouds.value = dusk ? assets.sunset : assets.daylight
    scene.environment = dusk ? twilight : reflectedSky
    scene.environmentIntensity = dusk ? 1.06 : 1.34
    scene.environmentRotation.y = dusk ? Math.PI * 0.627 : Math.PI / 2
    ambient.color.setHex(dusk ? 0xa9bcf6 : 0xb7d2ff)
    ambient.groundColor.setHex(dusk ? 0xb58d76 : 0xa6977f)
    ambient.intensity = dusk ? 0.87 : 1.16
    scene.fog.color.setHex(dusk ? 0xb8a499 : 0xabbccb)
    sun.color.setHex(dusk ? 0xffbe83 : 0xffedd6)
    sun.intensity = dusk ? 6.21 : 4.95
    if (dusk) sunDir.set(0.233, 0.218, -0.952)
    else sunDir.set(0.526, 0.496, -0.692)
    sunDir.normalize()
    shadowRight.set(0, 1, 0).cross(sunDir).normalize()
    shadowUp.crossVectors(sunDir, shadowRight)
    coat.reset()
  }
  const smoke = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: haze(0.08, 0.63), transparent: true, opacity: 0.29, depthWrite: false }),
    40,
  )
  smoke.frustumCulled = false
  scene.add(smoke)
  const renderGuide = guide(scene)
  const tracks = skidMarks(scene),
    blur = renderer.extensions.has('EXT_color_buffer_float') ? speedPass(renderer) : null
  const particles = [],
    dummy = new T.Object3D()
  let quality = -1,
    previous = 0,
    width,
    screenH
  function resize(q) {
    quality = q
    width = innerWidth
    screenH = innerHeight
    renderer.shadowMap.enabled = q > 0
    camera.far = q === 0 ? 184 : 420
    scene.fog.density = q === 0 ? 0.008 : 0.0039
    const side = q === 2 ? 4096 : 2048
    if (sun.shadow.mapSize.x !== side) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(side, side)
    }
    renderer.setPixelRatio(
      Math.min(
        software && q === 0 ? 0.65 : 2,
        window.devicePixelRatio,
        [0.8, 1.2, 2][q],
        Math.sqrt([1152000, 2359296, 4147200][q] / (width * screenH)),
      ) * scale,
    )
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    debug && /SwiftShader|llvmpipe|Software Renderer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  let auto = software ? 0 : matchMedia('(pointer:coarse)').matches ? 1 : 2
  let lastCamera,
    slowFrames = 0,
    scale = 1
  function draw(race, cam, q, dt) {
    if (currentTrack !== activeTrack) buildTrack()
    if (!dt || sky.dusk.value !== +!!race.sunset) coat.reset()
    setLighting(!!race.sunset)
    // Decrease load after sustained frame misses only when automatic quality is selected.
    if (q === -1) {
      slowFrames = Math.max(0, slowFrames + (dt > 0.026 ? 1 : -2))
      if (slowFrames > 35 && auto > 0) {
        if (scale > 0.9) scale = 0.84
        else {
          auto--
          scale = 1
        }
        quality = -1
        slowFrames = 0
      }
      q = auto
    } else if (scale !== 1) {
      scale = 1
      quality = -1
    }
    if (q !== quality || width !== innerWidth || screenH !== innerHeight) resize(q)
    if (cars[0]?.model !== (race.model || 0)) selectVehicle(race.model || 0)
    const me = race.me,
      f = frame(me.s)
    const serviceLift =
      race.pit.phase === 'service' && race.pit.plan.tyres
        ? 0.098 * Math.min(1, race.pit.remaining * 2, (race.pit.duration - race.pit.remaining) * 2)
        : 0
    cars.forEach((g, i) => {
      const c = race.cars[i]
      g.visible = !!c && Math.abs(wrap(c.s - me.s + length / 2, length) - length / 2) < (q ? 210 : 110)
      if (!g.visible) return
      const a = frame(c.s)
      const lift = i === 0 ? serviceLift : 0
      g.position.copy(a.at(c.x, 0.008 + lift))
      g.rotation.order = 'YXZ'
      g.rotation.set(Math.asin(a.dir.y), a.yaw - c.heading, 0)
      g.update(c, me, lift, q)
    })
    const behind = cam === 2 ? -0.74 : cam === 1 ? 10 : 6.32
    const height = cam === 2 ? 1.156 : cam === 1 ? 4.6 : 1.78
    const origin = f.at(me.x, height).addScaledVector(f.dir, -behind)
    const aim = frame(me.s + (cam === 2 ? 24 : 15)).at(me.x * 0.87, cam === 2 ? 0.62 : 1.04)
    if (cam !== 2 && cam !== 3) {
      const lane = frame(me.s - behind)
      const offset = origin.clone().sub(lane.p).dot(lane.right)
      const boundary =
        race.pit.active || (me.apron && me.x > 6) ? 17 : 8.7 + runoff(me.s - behind, Math.sign(offset))
      origin.addScaledVector(lane.right, clamp(offset - me.dx * 0.107, -boundary, boundary) - offset)
      const spin = T.MathUtils.smoothstep(1 - Math.cos(me.heading), 0.035, 0.85)
      if (spin > 0) {
        origin.lerp(
          f
            .at(me.x, height + 1.1)
            .addScaledVector(f.dir, -behind * Math.cos(me.heading))
            .addScaledVector(f.right, -behind * Math.sin(me.heading)),
          spin,
        )
        const outside = origin.clone().sub(f.p).dot(f.right)
        const edge = 8.7 + runoff(me.s - behind * Math.cos(me.heading), Math.sign(outside))
        origin.y += Math.min(4, Math.max(0, Math.abs(outside) - edge) * 1.25)
      }
      // During a slide keep the vehicle in view. Blend directions of equal
      // length so the distant vanishing point cannot pull it off screen.
      const focus = f.at(me.x, 0.81)
      const follow = Math.max(spin, race.pit.active ? 0 : T.MathUtils.smoothstep(Math.abs(me.x), 5.2, 9.3))
      aim.sub(origin).setLength(origin.distanceTo(focus)).add(origin).lerp(focus, follow)
    }
    const shake = Math.sin(race.time * 43) * (race.impact * 0.024 + me.slip * 0.0015)
    const cockpitStep = lastCamera === cam && cam === 3 ? dt : 0
    const driver = cam === 3 ? head(race, cockpitStep) : null
    lastCamera = cam
    camera.position.copy(origin)
    camera.position.y += shake + me.heave * (cam === 2 ? 1 : 0.4)
    if (cam === 2) {
      const chassis = cars[0]
      const mount = new V(0, height + me.heave, -0.74)
      camera.position.copy(mount.applyQuaternion(chassis.quaternion).add(chassis.position))
      camera.position.y += shake
      aim.copy(camera.position).add(new V(0, -0.8 + me.pitch * 19, -24).applyQuaternion(chassis.quaternion))
    }
    if (driver) {
      const car = cars[0]
      camera.position.copy(
        new V(
          -0.334 - driver.lateral,
          [1.106, 1.055, 1.105][me.model] + driver.heave,
          0.285 + driver.longitudinal,
        )
          .applyQuaternion(car.quaternion)
          .add(car.position),
      )
      camera.position.y += shake * 0.45
    }
    // Low tracking shot during the countdown. The fifth view keeps the camera
    // on a driver-controlled orbit around the car during the lap.
    const intro =
      cam === 0 && camera.aspect > 1.18 ? T.MathUtils.smoothstep(race.countdown || 0, 0.25, 2.75) : 0
    const cinema = cam === 4 ? 1 : intro
    let orbitFocus = 0
    if (cinema > 0) {
      const orbit = race.orbit
      const angle = cam === 4 ? (orbit?.angle ?? -0.578) : -0.613 * intro
      const range = cam === 4 ? (orbit?.range ?? 5.73) : T.MathUtils.lerp(behind, 5.485, intro)
      const elev = cam === 4 ? (orbit?.height ?? 0.615) : T.MathUtils.lerp(height, 0.61, intro)
      const chassis = cars[0]
      const rig = (x, y, z) => new V(x, y, z).applyQuaternion(chassis.quaternion).add(chassis.position)
      const distance = range * Math.max(1, 1.24 / camera.aspect)
      const from = rig(distance * Math.sin(angle), elev, distance * Math.cos(angle))
      const outside = from.clone().sub(f.p).dot(f.right)
      from.addScaledVector(f.right, clamp(outside, -8.99, race.pit.active ? 17.42 : 8.99) - outside)
      // Rise over the barrier rather than passing inside the body at the edge of the road.
      const clearance = from.distanceTo(chassis.position)
      if (clearance < 4.2) from.y += 4.2 - clearance
      camera.position.lerp(from, cinema)
      const view = rig(0, 0.81, 0.192)
      // Measure before normalizing the two aim directions for the opening shot.
      orbitFocus = camera.position.distanceTo(view)
      const focus = aim.distanceTo(camera.position)
      view.sub(camera.position).setLength(focus).add(camera.position)
      aim.lerp(view, cinema)
    }
    camera.lookAt(aim)
    camera.rotateZ(me.roll * (cam === 2 ? 0.8 : -0.48) + shake * 0.21)
    camera.fov = (cam === 2 ? 61 : 51) + Math.min(me.v * 0.18, 13) + (camera.aspect < 1 ? 14 : 0)
    if (cam === 0 && camera.aspect > 1.18) camera.fov = 44.8 + Math.min(me.v * 0.115, 8.5)
    if (driver) {
      camera.rotation.set(driver.pitch, driver.yaw, driver.roll, 'YXZ')
      camera.fov = 60 + clamp((1.42 - camera.aspect) * 12, 0, 10)
    }
    if (cinema) camera.fov = T.MathUtils.lerp(camera.fov, 35.6, cinema)
    const lens = cam === 5 ? broadcast(camera, race) : null
    camera.updateProjectionMatrix()
    lightAt(f)
    flares.forEach((o) => o.position.copy(camera.position).addScaledVector(sunPos, 350))
    const dust = me.off > 0.2
    if (race.time < previous) particles.length = 0
    if ((dust || me.slip > 0.46) && me.v > 7 && dt > 0) {
      const p = f.at(me.x + (Math.random() > 0.5 ? 0.87 : -0.87), 0.21).addScaledVector(f.dir, -2.2)
      particles.unshift({ p, age: 0, dust })
      if (particles.length > 40) particles.pop()
    }
    // Fine road spray from the wheel contact patches of the drivers ahead.
    if (race.wet && q > 0 && dt > 0) {
      for (const c of race.cars) {
        if (
          !c.i ||
          c.v < 18 ||
          Math.abs(wrap(c.s - me.s + length / 2, length) - length / 2) > 48 ||
          Math.random() > c.wet * 0.65
        )
          continue
        const a = frame(c.s - 2.28)
        const p = a.at(c.x + (Math.random() > 0.5 ? 0.88 : -0.88), 0.12)
        particles.unshift({ p, age: 0, spray: true })
      }
      particles.length = Math.min(40, particles.length)
    }
    previous = race.time
    smoke.count = 0
    for (const a of particles) {
      a.age += dt
      if (a.age > 0.68) continue
      dummy.position.copy(a.p)
      dummy.position.y += a.age * (a.spray ? 0.55 : 1)
      dummy.quaternion.copy(camera.quaternion)
      dummy.scale.setScalar(0.3 + Math.sin((a.age / 0.68) * PI) * (a.spray ? 1.12 : 2.1))
      if (a.spray) {
        dummy.scale.x *= 1.6
        dummy.scale.y *= 0.54
      }
      dummy.updateMatrix()
      smoke.setMatrixAt(smoke.count, dummy.matrix)
      smoke.setColorAt(smoke.count++, new T.Color(a.dust ? 0xb3976d : a.spray ? 0x898581 : 0xced3db))
    }
    smoke.instanceMatrix.needsUpdate = true
    if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true
    foliage(me.s, race.time, q)
    if (!race.replay) tracks(race)
    renderGuide(race, cam)
    pitUpdate(race)
    contacts(race.cars, race.wet, cars, serviceLift)
    detailShadows.update(cars[0], q, cam)
    coat(q)
    cars[0].showNose(cam === 3)
    interior(renderer, race, cars[0], driver, q, dt)
    capture(renderer, scene, camera, f, q, cockpitStep)
    if (q > 0 && blur)
      blur(
        scene,
        camera,
        me.v * (1 - cinema * 0.68),
        q,
        sunPos,
        race.time,
        cam === 3,
        lens,
        race,
        cars,
        cockpitStep,
        orbitFocus,
      )
    else renderer.render(scene, camera)
  }
  return draw
}
