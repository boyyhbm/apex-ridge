import * as T from 'three'
import { length, frame, curvature, clamp, wrap } from './race.js'
import { speedPass, skidMarks } from './effects.js'
import { car, texture, haze } from './car.js'
const V = T.Vector3,
  PI = Math.PI
const load = new T.TextureLoader()
const assets = {}
export async function preload() {
  await Promise.all(
    [
      'tree.png',
      'alps.png',
      'asphalt_trackDiffuse.jpg',
      'asphalt_tracknor_gl.jpg',
      'grass_groundDiffuse.jpg',
      'gravel_ground_01Diffuse.jpg',
      'rock_face_03Diffuse.jpg',
    ].map(async (file) => {
      const t = await load.loadAsync(window.apexAssets?.[file] || 'assets/' + file)
      t.colorSpace = file.startsWith('asphalt') ? T.NoColorSpace : T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = file.startsWith('asphalt') ? 8 : 4
      assets[file.split('.')[0]] = t
    }),
  )
}
function terrain(scene) {
  let seed = 105
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const basic = (color, props = {}) => new T.MeshBasicMaterial({ color, ...props, side: T.DoubleSide })
  const std = (color, props = {}) => new T.MeshStandardMaterial({ color, side: T.DoubleSide, ...props })
  const road = std(0x888d99, {
    map: assets.asphalt_trackDiffuse,
    normalMap: assets.asphalt_tracknor_gl,
    normalScale: new T.Vector2(0.27, 0.27),
    roughness: 0.41,
    metalness: 0.14,
  })
  // A second scale of grit breaks up tiling and modulates the sunset reflection.
  road.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   vec3 grains = texture2D(map, vMapUv * 3.91).rgb;
   float fleck = clamp(5.5 * (grains.g-.13),-.45,.65);
   float roadTone = texture2D(map, vMapUv * vec2(.43,.23)).r;
   diffuseColor.rgb *= 1.0+fleck+clamp(3.0*(roadTone-.13),-.28,.4);
  `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
   #include <roughnessmap_fragment>
   roughnessFactor = clamp(roughnessFactor + fleck*.6+(roadTone-.13)*1.5,.19,.82);
  `,
      )
  }
  const grass = std(0xbfc990, { map: assets.grass_groundDiffuse })
  const gravel = std(0x958977, { map: assets.gravel_ground_01Diffuse })
  const rock = std(0xadb4bf, { map: assets.rock_face_03Diffuse })
  const white = std(0xe9e6d9),
    red = std(0xde1714),
    barrier = std(0xc0c1c6, { metalness: 0.64, roughness: 0.38 }),
    black = std(0x181a1d)
  const meshTex = texture(
    (g, w, h) => {
      g.strokeStyle = '#393d40'
      g.lineWidth = 2
      for (let i = 0; i < 8; i++) {
        g.moveTo(i * 16, 0)
        g.lineTo(i * 16, 128)
        g.moveTo(0, i * 16)
        g.lineTo(128, i * 16)
      }
      g.stroke()
    },
    128,
    128,
  )
  const fence = basic(0xffffff, { map: meshTex, transparent: true, opacity: 0.48, depthWrite: false })
  const pattern = texture(
    (g, w, h) => {
      g.fillStyle = '#efece5'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#cc1711'
      g.fillRect(0, 0, w, h / 2)
      for (let i = 0; i < 8000; i++) {
        g.fillStyle = 'rgba(20,21,24,' + random() * 0.23 + ')'
        g.fillRect(random() * w, random() * h, random() * 12, random() * 3)
      }
    },
    128,
    512,
  )
  pattern.wrapT = T.RepeatWrapping
  const curb = std(0xffffff, { map: pattern })
  const marks = texture((g, w, h) => {
    for (let i = 0; i < 900; i++) {
      const x = ((random() + random()) / 2) * 155
      g.fillStyle = 'rgba(18,15,14,' + random() * 0.033 + ')'
      g.fillRect(x, 0, 4, h)
      g.fillRect(x + 350, 0, 4, h)
    }
  })
  const rubber = basic(0x111823, { map: marks, transparent: true, depthWrite: false })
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
      const x = clamp(310 * curvature(s), -3.7, 3.7)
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
        const density = 0.53 + 0.47 * Math.sin(s * 0.031 + side)
        for (let k = 0; k < 3; k++) {
          if (random() > 0.19 + density * 0.77) continue
          const x = 12 + random() * 32
          if ((x < 22 && cliff(s) > 0.3) || (side < 0 && (s < 95 || s > length - 85) && x < 30)) continue
          const h = 6 + random() * 14,
            base = x > 22 ? Math.max(-0.55, cliff(s) * 11 - 4) : -0.42
          const pos = f.at(side * x, base + 0.5 * h)
          const rot = f.yaw + random() * PI
          const brightness = 0.34 + random() * 0.55
          for (let q = 0; q < 2; q++)
            item(
              'pine',
              tree,
              pos,
              [h * (0.43 + 0.13 * random()), h, 1],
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
}
export function world(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.18
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.1, 410)
  scene.fog = new T.FogExp2(0x918989, 0.0055)
  assets.alps.mapping = T.EquirectangularReflectionMapping
  scene.environment = scene.background = assets.alps
  scene.environmentIntensity = 1.45
  scene.backgroundIntensity = 1.25
  const sun = new T.DirectionalLight(0xffd5a1, 3.65)
  scene.add(sun, sun.target, new T.HemisphereLight(0xe1eaff, 0x6a6270, 1.14))
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -48, right: 48, bottom: -48, top: 48, near: 1, far: 240 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00038
  sun.shadow.normalBias = 0.027
  const sunDir = new V(0.48, 0.43, -0.86).normalize()
  terrain(scene)
  const cars = [0xf3f3f1, 0xd80916, 0x005de6, 0xff9504, 0x292a31, 0x1bb194, 0xe9ff00, 0x9322d6].map((c, i) =>
    car(c, i === 0),
  )
  scene.add(...cars)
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
  const sunPos = new V(0.519, 0.22, -0.855).normalize()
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
    camera.far = q === 0 ? 255 : 420
    scene.fog.density = q === 0 ? 0.008 : 0.0055
    const side = q === 2 ? 3072 : 1536
    if (sun.shadow.mapSize.x !== side) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(side, side)
    }
    renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio,
        [0.8, 1.2, 2][q],
        Math.sqrt([1152000, 2359296, 4147200][q] / (width * screenH)),
      ),
    )
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  function draw(race, cam, q, dt) {
    if (q !== quality || width !== innerWidth || screenH !== innerHeight) resize(q)
    const me = race.me,
      f = frame(me.s)
    cars.forEach((g, i) => {
      const c = race.cars[i]
      g.visible =
        !!c &&
        !(i === 0 && cam === 2) &&
        Math.abs(wrap(c.s - me.s + length / 2, length) - length / 2) < (q ? 210 : 110)
      if (!g.visible) return
      const a = frame(c.s)
      g.position.copy(a.at(c.x, 0.026))
      g.rotation.order = 'YXZ'
      g.rotation.set(Math.asin(a.dir.y), a.yaw - Math.atan2(c.dx, Math.max(c.v, 4)) * 0.8, 0)
      g.update(c)
    })
    const behind = cam === 2 ? -1.83 : cam === 1 ? 10 : 8.12
    const height = cam === 2 ? 1.045 : cam === 1 ? 4.6 : 2.89
    const origin = f.at(me.x, height).addScaledVector(f.dir, -behind)
    const aim = frame(me.s + (cam === 2 ? 24 : 15)).at(me.x * 0.87, cam === 2 ? 0.62 : 0.87)
    if (cam !== 2) {
      const lane = frame(me.s - behind)
      const offset = origin.clone().sub(lane.p).dot(lane.right)
      origin.addScaledVector(lane.right, clamp(offset - me.dx * 0.107, -8.7, 8.7) - offset)
    }
    const shake = (Math.random() - 0.5) * (0.005 + race.impact * 0.24 + me.slip * 0.067)
    camera.position.copy(origin)
    camera.position.y += shake
    camera.lookAt(aim)
    camera.rotateZ(-me.steer * 0.021 + shake * 0.21)
    camera.fov = (cam === 2 ? 67 : 55) + Math.min(me.v * 0.18, 13) + (camera.aspect < 1 ? 14 : 0)
    camera.updateProjectionMatrix()
    sun.target.position.copy(f.p).addScaledVector(f.dir, 25)
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 110)
    flares.forEach((o) => o.position.copy(origin).addScaledVector(sunPos, 350))
    const dust = Math.abs(me.x) > 6.5
    if (race.time < previous) particles.length = 0
    if ((dust || me.slip > 0.4 || me.brake > 0.88) && me.v > 7 && dt > 0) {
      const p = f.at(me.x + (Math.random() > 0.5 ? 0.87 : -0.87), 0.21).addScaledVector(f.dir, -2.2)
      particles.unshift({ p, age: 0, dust })
      if (particles.length > 40) particles.pop()
    }
    previous = race.time
    smoke.count = 0
    for (const a of particles) {
      a.age += dt
      if (a.age > 0.68) continue
      dummy.position.copy(a.p)
      dummy.position.y += a.age
      dummy.quaternion.copy(camera.quaternion)
      dummy.scale.setScalar(0.3 + Math.sin((a.age / 0.68) * PI) * 2.1)
      dummy.updateMatrix()
      smoke.setMatrixAt(smoke.count, dummy.matrix)
      smoke.setColorAt(smoke.count++, new T.Color(a.dust ? 0xb3976d : 0xced3db))
    }
    smoke.instanceMatrix.needsUpdate = true
    if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true
    tracks(race)
    if (q === 2 && blur) blur(scene, camera, me.v)
    else renderer.render(scene, camera)
  }
  return draw
}
