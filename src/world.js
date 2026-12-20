import { models } from './models.js'
import { cockpit } from './interior.js'
import { atmosphere, reflections } from './light.js'
import { verge } from './verge.js'
import { pavement } from './pavement.js'
import * as T from 'three'
import { length, frame, curvature, clamp, wrap } from './race.js'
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
        'tree.png',
        'sunset.jpg',
        'alps.png',
        'asphalt_trackDiffuse.jpg',
        'asphalt_tracknor_gl.jpg',
        'grass_groundDiffuse.jpg',
        'gravel_ground_01Diffuse.jpg',
        'rock_face_04Diffuse.jpg',
        'rock_face_04nor_gl.jpg',
        'asphalt_02Diffuse.jpg',
      ].map(async (file) => {
        const t = await load.loadAsync(window.apexAssets?.[file] || 'assets/' + file)
        t.colorSpace =
          file.startsWith('asphalt_track') || file.includes('nor_gl') ? T.NoColorSpace : T.SRGBColorSpace
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.anisotropy = file.startsWith('asphalt_track') || file.includes('nor_gl') ? 8 : 4
        assets[file.split('.')[0]] = t
      }),
    ),
  ])
}
function terrain(scene) {
  let seed = 105
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const basic = (color, props = {}) => new T.MeshBasicMaterial({ color, ...props, side: T.DoubleSide })
  const std = (color, props = {}) => new T.MeshStandardMaterial({ color, side: T.DoubleSide, ...props })
  const { road, capture, contacts } = pavement(assets)
  const grass = std(0xbfc990, { map: assets.grass_groundDiffuse })
  const gravel = std(0x958977, { map: assets.gravel_ground_01Diffuse })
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
  const turf = std(0x9dad55, { map: assets.grass_groundDiffuse, roughness: 0.96 })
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
  const white = std(0xe9e6d9),
    red = std(0xde1714),
    barrier = std(0xc0c1c6, { metalness: 0.64, roughness: 0.38 }),
    black = std(0x13181d)
  barrier.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 rail;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrail=uv;')
    shader.fragmentShader =
      'varying vec2 rail;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float rib=abs(fract(rail.x*3.)-.5);
    float bolt=length(vec2((fract(rail.y*1.5)-.5)*1.95,rib*.22));
    float seam=fract(rail.y*.75);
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
      g.fillStyle = '#d8d1c5'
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
  const curb = std(0xffffff, { map: pattern, roughness: 0.42 })
  curb.onBeforeCompile = (shader) => {
    shader.uniforms.wear = { value: assets.asphalt_02Diffuse }
    shader.fragmentShader =
      'uniform sampler2D wear;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    float chips=texture2D(wear,vMapUv*vec2(.52,3.8)).r;
    float ridges=fract(18.*vMapUv.y);
    float edgeWear=1.-smoothstep(.0,.11,min(vMapUv.x,1.-vMapUv.x));
    diffuseColor.rgb*=clamp(chips*6.,.12,1.3)*(.72+.28*smoothstep(.01,.21,ridges));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044),.69*edgeWear);
   `,
      )
  }
  const marks = texture((g, w, h) => {
    for (let i = 0; i < 900; i++) {
      const x = ((random() + random()) / 2) * 155
      g.fillStyle = 'rgba(18,15,14,' + random() * 0.033 + ')'
      g.fillRect(x, 0, 4, h)
      g.fillRect(x + 350, 0, 4, h)
    }
  })
  const rubber = basic(0x111823, { map: marks, opacity: 0.58, transparent: true, depthWrite: false })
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
  const flag = basic(0xffffff, {
    map: texture(
      (g, w, h) => {
        g.fillStyle = '#e92118'
        g.fillRect(0, 0, w, h)
        g.fillStyle = 'white'
        g.fillRect(45, 105, 38, 116)
        g.fillRect(6, 144, 116, 38)
        g.fillStyle = '#fff9'
        g.fillRect(0, 284, w, 6)
      },
      128,
      320,
    ),
  })
  const tree = new T.MeshLambertMaterial({
    map: assets.tree,
    side: T.DoubleSide,
    alphaTest: 0.49,
    emissive: 0x101419,
  })
  tree.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
    #include <map_fragment>
    diffuseColor.rgb*=mix(vec3(.33,.36,.38),vec3(1.03,1.,1.14),smoothstep(.06,.68,vMapUv.y));
   `,
    )
  }
  const unit = new T.BoxGeometry(),
    plane = new T.PlaneGeometry()
  const transform = new T.Object3D()
  let batches = new Map()
  function item(key, mat, pos, scale, yaw, flat = false, light = 1) {
    if (!batches.has(key)) batches.set(key, { mat, flat, items: [] })
    transform.position.copy(pos)
    transform.scale.set(...scale)
    transform.rotation.set(0, yaw, 0)
    transform.updateMatrix()
    batches.get(key).items.push([transform.matrix.clone(), light])
  }
  function emit() {
    for (const [key, { mat, flat, items }] of batches) {
      const mesh = new T.InstancedMesh(flat ? plane : unit, mat, items.length)
      items.forEach(([m, v], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, new T.Color(v, v, v))
      })
      mesh.castShadow = !flat || mat === tree
      mesh.receiveShadow = true
      scene.add(mesh)
    }
    batches.clear()
  }
  for (const turn of [350, 640, 880, 1050, 1225, 1575, 1845, 2115, 2345, 2710]) {
    const side = curvature(turn) > 0 ? -1 : 1
    distanceBoards.forEach((mat, i) => {
      const f = frame(turn - (i + 1) * 50)
      item('distance' + i, mat, f.at(side * 8.83, 1.46), [1.46, 0.73, 1], f.yaw, true)
      item('post', barrier, f.at(side * 8.83, 0.56), [0.068, 1.12, 0.068], f.yaw)
    })
  }
  for (const s of [-135, -116, -97, -78, -59, -40, -21, -2, 17, 36, 55, 74, 93, 112]) {
    const f = frame(s)
    item('post', barrier, f.at(10.3, 3.8), [0.071, 7.6, 0.071], f.yaw)
    item('swiss', flag, f.at(10.94, 5.75), [1.36, 3.63, 1], f.yaw + 0.32, true)
  }
  emit()
  const n = Math.ceil(length / 2),
    step = length / n
  const samples = Array.from({ length: n + 1 }, (_, i) => frame(i * step))
  // Cross sections follow the same arc length parametrization as vehicle physics.
  for (let start = 0; start < n; start += 80) {
    const end = Math.min(n, start + 80)
    function ribbon(mat, profile, repeat = 5, across = 1, casts = false) {
      const pos = [],
        uv = [],
        inds = []
      for (let j = start; j <= end; j++) {
        const f = samples[j],
          s = j * step
        const row = typeof profile === 'function' ? profile(s) : profile
        row.forEach(([x, h], i) => {
          const p = f.at(x, h),
            a = pos.length / 3,
            m = row.length
          pos.push(p.x, p.y, p.z)
          uv.push((i / (m - 1)) * across, s / repeat)
          if (j > start && i) inds.push(a - m - 1, a - m, a, a - m - 1, a, a - 1)
        })
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geo.setIndex(inds)
      geo.computeVertexNormals()
      const mesh = new T.Mesh(geo, mat)
      mesh.receiveShadow = true
      if ([road, rubber, white, curb, grass, gravel, turf].includes(mat)) mesh.layers.set(1)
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
    ribbon(rubber, (s) => {
      const x = clamp(154 * (curvature(s - 11) + curvature(s + 11)), -3.7, 3.7)
      return [
        [x - 1.24, 0.009],
        [x + 1.24, 0.009],
      ]
    })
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
      edge(
        curb,
        [
          [6.28, 0.018],
          [6.48, 0.065],
          [7.13, 0.09],
          [7.29, 0],
        ],
        6.5,
      )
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
      const cliff = (s) => Math.max(0, Math.sin((8 * PI * s) / length + side) * 0.82 + 0.21)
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
      if (start === 0 || start + 80 >= n || start % 320 === 0)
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
        if (j % 2 === 0) {
          const height = start === 0 || start + 80 >= n || start % 320 === 0 ? 3.56 : 1
          item('post', barrier, f.at(side * 9.72, height / 2), [0.11, height, 0.112], f.yaw)
          if (j % 8 === 0) item('marker', red, f.at(side * 9.26, 0.66), [0.09, 0.24, 0.34], f.yaw)
        }
        const bend = curvature(s)
        if (Math.abs(bend) > 0.008 && side * bend < 0 && j % 9 === 0)
          item(
            'turn' + side,
            signs[side < 0 ? 1 : 0],
            f.at(side * 9.48, 1.58),
            [4, 1, 1],
            f.yaw - side * 0.82,
            true,
          )
        else if (j % 30 === 0)
          item('sponsor', banner, f.at(side * 9.66, 1.42), [4.8, 1.2, 1], f.yaw - side * 1.35, true)
        if ((Math.abs(bend) > 0.008 && side * bend < 0 && j % 9 === 0) || j % 30 === 0)
          item('post', barrier, f.at(side * 9.58, 0.66), [0.12, 1.32, 0.12], f.yaw)
        const density = 0.44 + 0.47 * Math.sin(s * 0.031 + side)
        for (let k = 0; k < 3; k++) {
          if (random() > 0.19 + density * 0.77) continue
          const x = 12 + random() * 32
          if ((x < 22 && cliff(s) > 0.3) || (side < 0 && (s < 95 || s > length - 85) && x < 30)) continue
          const h = 4 + random() * 16,
            base = x > 22 ? Math.max(-0.55, cliff(s) * 11 - 4) : -0.42
          const pos = f.at(side * x, base + 0.5 * h)
          const rot = f.yaw + random() * PI
          const brightness = 0.51 + random() * 0.72
          for (let q = 0; q < 2; q++)
            item(
              'pine',
              tree,
              pos,
              [h * (0.36 + 0.23 * random()), h, 1],
              rot + (q * PI) / 2,
              true,
              brightness,
            )
        }
      }
    }
    emit()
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
  const windows = std(0x384759, { metalness: 0.66, roughness: 0.14 })
  for (let i = -6; i <= 6; i++) {
    const f = frame(i * 10)
    item('pit', white, f.at(-17, 3.7), [9, 8, 10.36], f.yaw)
    item('window', windows, f.at(-12.4, 5.63), [0.35, 2.75, 9.95], f.yaw)
    item('base', black, f.at(-12.45, 1.85), [0.41, 3.7, 9.45], f.yaw)
    item('roof', red, f.at(-14, 7.54), [6, 0.23, 10.21], f.yaw)
  }
  emit()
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
  return { capture, foliage, contacts }
}
export function world(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.18
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.1, 410)
  scene.fog = new T.FogExp2(0x8c8f99, 0.0055)
  assets.alps.mapping = T.EquirectangularReflectionMapping
  scene.environment = assets.alps
  scene.environmentIntensity = 1.04

  const sun = new T.DirectionalLight(0xffd3a0, 4.87)
  scene.add(sun, sun.target, new T.HemisphereLight(0xbcd6ff, 0x816e68, 0.84))
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -59, right: 59, bottom: -42, top: 42, near: 1, far: 260 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.000165
  sun.shadow.normalBias = 0.022
  const sunDir = new V(0.519, 0.253, -0.855).normalize()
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
  const { capture, foliage, contacts } = terrain(scene)
  camera.layers.enable(1)
  camera.layers.enable(4)
  const interior = cockpit(scene, camera)
  const heroes = new Map()
  const cars = [
    null,
    ...[0xdd2114, 0x005de6, 0xff9504, 0x343741, 0x1bb194, 0xe9ff00, 0x9322d6].map((c, i) =>
      car(c, false, (i + 1) % models.length),
    ),
  ]
  scene.add(...cars.slice(1))
  let coat
  function selectVehicle(id) {
    if (cars[0]) scene.remove(cars[0])
    if (!heroes.has(id)) {
      const hero = car(models[id].color, true, id)
      hero.model = id
      heroes.set(id, { hero, reflect: reflections(renderer, scene, hero) })
    }
    const selected = heroes.get(id)
    cars[0] = selected.hero
    coat = selected.reflect
    scene.add(cars[0])
  }
  const flares = []
  for (const [size, color, opacity] of [
    [85, 0xff8832, 0.22],
    [25, 0xffbd4a, 0.37],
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
  atmosphere(scene, assets.alps, sunPos, assets.rock_face_04Diffuse, assets.sunset)
  const smoke = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: haze(0.08, 0.63), transparent: true, opacity: 0.29, depthWrite: false }),
    40,
  )
  smoke.frustumCulled = false
  scene.add(smoke)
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
    scene.fog.density = q === 0 ? 0.009 : 0.0045
    const side = q === 2 ? 3072 : 1536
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
      ),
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
  let slowFrames = 0
  function draw(race, cam, q, dt) {
    // Decrease load after sustained frame misses only when automatic quality is selected.
    if (q === -1) {
      slowFrames = Math.max(0, slowFrames + (dt > 0.041 ? 1 : -2))
      if (slowFrames > 32 && auto > 0) {
        auto--
        slowFrames = 0
      }
      q = auto
    }
    if (q !== quality || width !== innerWidth || screenH !== innerHeight) resize(q)
    if (cars[0]?.model !== (race.model || 0)) selectVehicle(race.model || 0)
    const me = race.me,
      f = frame(me.s)
    cars.forEach((g, i) => {
      const c = race.cars[i]
      g.visible = !!c && Math.abs(wrap(c.s - me.s + length / 2, length) - length / 2) < (q ? 210 : 110)
      if (!g.visible) return
      const a = frame(c.s)
      g.position.copy(a.at(c.x, 0.008))
      g.rotation.order = 'YXZ'
      g.rotation.set(Math.asin(a.dir.y), a.yaw - c.heading, 0)
      g.update(c, me)
    })
    const behind = cam === 2 ? -0.74 : cam === 1 ? 10 : 6.89
    const height = cam === 2 ? 1.156 : cam === 1 ? 4.6 : 1.94
    const origin = f.at(me.x, height).addScaledVector(f.dir, -behind)
    const aim = frame(me.s + (cam === 2 ? 24 : 15)).at(me.x * 0.87, cam === 2 ? 0.62 : 1.04)
    if (cam !== 2) {
      const lane = frame(me.s - behind)
      const offset = origin.clone().sub(lane.p).dot(lane.right)
      origin.addScaledVector(lane.right, clamp(offset - me.dx * 0.107, -8.7, 8.7) - offset)
    }
    const shake = (Math.random() - 0.5) * (0.001 + race.impact * 0.24 + me.slip * 0.042)
    camera.position.copy(origin)
    camera.position.y += shake + me.heave * (cam === 2 ? 1 : 0.4)
    if (cam === 2) {
      const chassis = cars[0]
      const mount = new V(0, height + me.heave, -0.74)
      camera.position.copy(mount.applyQuaternion(chassis.quaternion).add(chassis.position))
      camera.position.y += shake
      aim.copy(camera.position).add(new V(0, -0.8 + me.pitch * 19, -24).applyQuaternion(chassis.quaternion))
    }
    if (cam === 3) {
      const car = cars[0]
      camera.position.copy(
        new V(-0.334, 1.083 + me.heave, 0.28).applyQuaternion(car.quaternion).add(car.position),
      )
      camera.position.y += shake * 0.58
      aim
        .copy(camera.position)
        .add(
          new V(Math.max(-0.25, Math.min(0.25, me.omega * 0.35)), -1.03 + me.pitch * 12, -20).applyQuaternion(
            car.quaternion,
          ),
        )
    }
    // Low tracking shot during the countdown. The fifth view keeps the camera
    // on a driver-controlled orbit around the car during the lap.
    const intro =
      cam === 0 && camera.aspect > 1.18 ? T.MathUtils.smoothstep(race.countdown || 0, 0.25, 2.75) : 0
    const cinema = cam === 4 ? 1 : intro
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
      from.addScaledVector(f.right, clamp(outside, -8.99, 8.99) - outside)
      // Rise over the barrier rather than passing inside the body at the edge of the road.
      const clearance = from.distanceTo(chassis.position)
      if (clearance < 4.2) from.y += 4.2 - clearance
      camera.position.lerp(from, cinema)
      const view = rig(0, 0.81, 0.192)
      const focus = aim.distanceTo(camera.position)
      view.sub(camera.position).setLength(focus).add(camera.position)
      aim.lerp(view, cinema)
    }
    camera.lookAt(aim)
    camera.rotateZ(me.roll * (cam === 2 ? 0.8 : -0.48) + shake * 0.21)
    camera.fov = (cam === 2 ? 61 : 51) + Math.min(me.v * 0.18, 13) + (camera.aspect < 1 ? 14 : 0)
    if (cam === 3) {
      camera.rotateZ(me.roll * 1.1)
      camera.fov = 61 + Math.min(me.v * 0.05, 3)
    }
    if (cinema) camera.fov = T.MathUtils.lerp(camera.fov, 35.6, cinema)
    camera.updateProjectionMatrix()
    lightAt(f)
    flares.forEach((o) => o.position.copy(camera.position).addScaledVector(sunPos, 350))
    const dust = Math.abs(me.x) > 6.5
    if (race.time < previous) particles.length = 0
    if ((dust || me.slip > 0.4 || me.brake > 0.88) && me.v > 7 && dt > 0) {
      const p = f.at(me.x + (Math.random() > 0.5 ? 0.87 : -0.87), 0.21).addScaledVector(f.dir, -2.2)
      particles.unshift({ p, age: 0, dust })
      if (particles.length > 40) particles.pop()
    }
    // Fine road spray from the wheel contact patches of the drivers ahead.
    if (q > 0 && dt > 0) {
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
    tracks(race)
    contacts(race.cars)
    if (cam === 3) cars[0].visible = false
    interior(renderer, race, cars[0], cam === 3, q)
    coat(cam === 3 ? 0 : q)
    capture(renderer, scene, camera, f, q)
    if (q > 0 && blur) blur(scene, camera, me.v * (1 - cinema * 0.68), q, sunPos, race.time, cam === 3)
    else renderer.render(scene, camera)
  }
  return draw
}
