import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture, cockpitParts } from './car.js'
import { models } from './models.js'
import { rpm } from './dynamics.js'
const V = T.Vector3,
  pi = Math.PI

function dialFace(g, c, time, accent) {
  g.setTransform(1, 0, 0, 400 / 304, 0, 0)
  const speed = Math.round(c.v * 3.6),
    engine = Math.round(rpm(c))
  g.fillStyle = '#061219'
  g.fillRect(0, 0, 640, 304)
  g.fillStyle = '#112930'
  g.fillRect(204, 61, 176, 223)
  g.textAlign = 'center'
  g.fillStyle = '#142d39'
  g.fillRect(8, 8, 624, 46)
  for (let i = 0; i < 32; i++) {
    if (i < engine / 250) g.fillStyle = i < 21 ? accent : i < 27 ? '#ffcd32' : '#ff4126'
    else g.fillStyle = '#28404d'
    g.fillRect(13 + 19.3 * i, 14, 16, 34)
  }
  function text(str, x, y, size, color = '#e7ffff') {
    g.font = '800 ' + size + 'px Arial,sans-serif'
    g.fillStyle = color
    g.fillText(str, x, y)
  }
  text(c.reverse ? 'R' : c.ratio, 292, 248, 206)
  text(speed, 105, 154, 84)
  text('KM/H', 105, 185, 29, accent)
  text(engine, 503, 141, 63)
  text('RPM', 503, 178, 28, accent)
  text('LAP  ' + String(c.lap).padStart(2, '0'), 105, 262, 34)
  text(Math.floor(time / 60) + ':' + (time % 60).toFixed(1).padStart(4, '0'), 506, 262, 44)
  g.fillStyle = c.brake > 0.09 ? '#ff4a1f' : accent
  g.fillRect(8, 291, 624, 6)
}
// The driver rig is built at metre scale in camera coordinates. Interior meshes are
// excluded from the road reflection, cubemap and rear-view passes.
export function cockpit(scene, camera, assets) {
  const root = new T.Group(),
    hub = new T.Group()
  camera.add(root)
  scene.add(camera)
  camera.layers.enable(3)
  const matte = (color, metalness = 0, roughness = 0.69) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const black = matte(0x0b0c0e),
    rubber = matte(0x26282a, 0, 0.81),
    steel = matte(0x61646a, 0.8, 0.29)
  const anodized = matte(0x272b31, 0.64, 0.34),
    carbon = matte(0x52545a, 0.48, 0.41)
  const accent = matte(0x79eecc, 0.21, 0.38)
  const red = matte(0xd12011, 0.18, 0.4)
  const fleece = matte(0x46484c, 0, 0.98)
  const weave = texture(
    (g, w, h) => {
      for (let y = 0; y < h; y += 4)
        for (let x = 0; x < w; x += 4) {
          const tilt = (x + y) % 16 < 8
          const c = g.createLinearGradient(x, y, x + (tilt ? 0 : 4), y + (tilt ? 4 : 0))
          c.addColorStop(0, '#444')
          c.addColorStop(0.45, tilt ? '#ccc' : '#898989')
          c.addColorStop(1, '#555')
          g.fillStyle = c
          g.fillRect(x, y, 4, 4)
        }
    },
    128,
    128,
  )
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(3, 2)
  carbon.map = weave
  carbon.bumpMap = weave
  carbon.bumpScale = 0.0002
  const fabric = assets.scuba_suedeDiffuse
  fabric.repeat.set(6, 2)
  fleece.map = fabric
  fleece.normalMap = assets.scuba_suedenor_gl
  fleece.normalMap.repeat.copy(fabric.repeat)
  fleece.normalScale.set(0.36, 0.36)
  rubber.normalMap = assets.leather_whitenor_gl
  rubber.normalMap.repeat.set(3.2, 2)
  rubber.normalScale.set(0.58, 0.58)
  const parts = new Map()
  function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (geo.index) geo = geo.toNonIndexed()
    geo.rotateX(rx)
    geo.rotateY(ry)
    geo.rotateZ(rz)
    geo.translate(x, y, z)
    if (!parts.has(parent)) parts.set(parent, new Map())
    const group = parts.get(parent)
    if (!group.has(mat)) group.set(mat, [])
    group.get(mat).push(geo)
  }
  function box(parent, mat, x, y, z, w, h, d, r = 0.001, ...angles) {
    add(
      parent,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      mat,
      x,
      y,
      z,
      ...angles,
    )
  }
  function pipe(parent, mat, r, path, closed = false) {
    add(
      parent,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(
          path.map((a) => new V(...a)),
          closed,
        ),
        Math.max(14, path.length * 4),
        r,
        10,
        closed,
      ),
      mat,
    )
  }
  function knob(parent, mat, x, y, z, r, d) {
    add(parent, new T.CylinderGeometry(r, r, d, 24), mat, x, y, z, pi / 2)
  }
  function placard(parent, x, y, z, w, h, write, angle = 0) {
    const map = texture(write, 512, Math.max(64, Math.floor((512 * h) / w)))
    const mat = new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.84, depthWrite: false })
    add(parent, new T.PlaneGeometry(w, h), mat, x, y, z, 0, angle)
  }
  // Windshield surround, safety cage, padded dash, adjustable vents and wiper.
  box(root, fleece, 0.28, -0.27, -0.806, 1.76, 0.216, 0.56, 0.05, -0.055)
  box(root, carbon, 0.28, -0.332, -0.581, 1.697, 0.195, 0.16, 0.03, 0.19)
  box(root, black, 0.33, 0.475, -0.573, 1.76, 0.29, 0.27, 0.034, -0.09)
  box(root, carbon, 0.23, 0.362, -0.657, 1.64, 0.132, 0.102, 0.016)
  pipe(root, anodized, 0.032, [
    [-0.55, -0.18, -0.984],
    [-0.512, 0.007, -0.792],
    [-0.418, 0.251, -0.523],
    [-0.395, 0.334, -0.32],
  ])
  pipe(root, steel, 0.025, [
    [-0.48, -0.26, -0.98],
    [-0.426, 0.029, -0.737],
    [-0.376, 0.254, -0.492],
    [-0.35, 0.32, -0.324],
  ])
  pipe(root, rubber, 0.038, [
    [-0.492, -0.12, -0.962],
    [-0.46, 0.036, -0.791],
    [-0.398, 0.239, -0.527],
    [-0.39, 0.33, -0.33],
  ])
  pipe(root, black, 0.026, [
    [1.04, -0.22, -1.04],
    [0.904, 0.13, -0.86],
    [0.829, 0.284, -0.69],
  ])
  pipe(root, steel, 0.021, [
    [1, -0.215, -1.08],
    [0.871, 0.132, -0.875],
    [0.796, 0.29, -0.694],
  ])
  pipe(root, black, 0.027, [
    [-0.427, 0.267, -0.554],
    [0, 0.278, -0.59],
    [0.5, 0.289, -0.61],
    [0.87, 0.29, -0.635],
  ])
  box(root, black, -0.527, -0.268, -0.548, 0.118, 0.32, 1.24, 0.037)
  pipe(root, anodized, 0.036, [
    [-0.532, -0.38, -0.16],
    [-0.523, -0.247, -0.551],
    [-0.545, -0.156, -0.873],
  ])
  for (let j = 0; j < 3; j++)
    box(root, rubber, -0.521, -0.017 + j * 0.076, -0.329, 0.014, 0.025, 0.71, 0.003, 0.085)
  for (let j = 0; j < 6; j++)
    box(root, rubber, -0.521, 0.02, -0.12 - j * 0.113, 0.015, 0.279, 0.019, 0.002, -0.23)
  pipe(root, black, 0.01, [
    [-0.51, -0.153, -1.04],
    [0.03, -0.126, -1.142],
    [0.77, -0.155, -1.075],
  ])
  pipe(root, anodized, 0.006, [
    [0.54, -0.163, -1.083],
    [0.45, -0.098, -1.13],
    [0.191, -0.097, -1.149],
  ])
  pipe(root, black, 0.006, [
    [-0.165, -0.1, -1.117],
    [0.18, -0.096, -1.16],
    [0.475, -0.099, -1.116],
  ])
  box(root, black, 0.156, -0.097, -1.127, 0.075, 0.016, 0.027)
  for (const x of [-0.375, 0.235, 0.758]) {
    knob(root, anodized, x, -0.242, -0.505, 0.057, 0.037)
    knob(root, black, x, -0.242, -0.485, 0.05, 0.01)
    for (let i = -3; i <= 3; i++)
      box(root, steel, x, -0.242 + i * 0.012, -0.477, 0.092 - Math.abs(i) * 0.01, 0.003, 0.011, 0.0007, 0.36)
  }
  box(root, black, 0.04, -0.232, -0.65, 0.416, 0.204, 0.155, 0.037)
  box(root, fleece, 0.013, -0.167, -0.657, 0.378, 0.035, 0.231, 0.016)

  // Light scattered by small particles, faint wiper arcs and a reflected
  // demister grille at the bottom of the glass, in cabin coordinates.
  const windshield = texture(
    (g, w, h) => {
      let seed = 317
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      g.fillStyle = 'rgba(170,202,221,.022)'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 5000; i++) {
        const radius = 0.32 + random() ** 6 * 1.35
        const x = random() * w,
          y = random() * h
        const edge = Math.abs(x / w - 0.47) + Math.abs(y / h - 0.45)
        g.fillStyle = 'rgba(255,235,202,' + random() ** 2 * (0.04 + edge * 0.35) + ')'
        g.beginPath()
        g.arc(x, y, radius, 0, 2 * pi)
        g.fill()
      }
      for (let i = 0; i < 130; i++) {
        g.strokeStyle = 'rgba(255,223,191,' + (0.008 + 0.037 * random() ** 4) + ')'
        g.lineWidth = 0.6 + 2.6 * random()
        g.beginPath()
        g.arc(w * 0.68, h * 1.73, h * (0.78 + random() * 0.91), 3.7, 5.25)
        g.stroke()
      }
      const reflection = g.createLinearGradient(0, h * 0.72, 0, h)
      reflection.addColorStop(0, 'rgba(118,136,157,0)')
      reflection.addColorStop(1, 'rgba(159,174,197,.16)')
      g.fillStyle = reflection
      g.fillRect(0, h * 0.72, w, h * 0.28)
      for (const x of [w * 0.23, w * 0.56]) {
        g.fillStyle = 'rgba(30,34,40,.11)'
        for (let j = 0; j < 21; j++) g.fillRect(x + 10 * j, h * 0.93, 6, 32)
      }
    },
    2048,
    768,
  )
  const glass = new T.MeshBasicMaterial({
    map: windshield,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    side: T.DoubleSide,
  })
  add(root, new T.PlaneGeometry(1.81, 0.657), glass, 0.283, 0.073, -0.872, 0.715)
  // Carbon switch bank and guarded ignition.
  const consolePanel = new T.Group()
  consolePanel.position.set(0.416, -0.279, -0.472)
  consolePanel.rotation.set(-0.22, -0.44, 0)
  root.add(consolePanel)
  box(consolePanel, carbon, 0, 0, 0, 0.285, 0.23, 0.04, 0.015)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) knob(consolePanel, steel, 0.121 * i, 0.091 * j, 0.022, 0.005, 0.006)
  const ignition = new T.MeshBasicMaterial({ color: 0xf54414 })
  knob(consolePanel, black, -0.085, 0.052, 0.025, 0.032, 0.011)
  knob(consolePanel, red, -0.085, 0.052, 0.035, 0.024, 0.015)
  knob(consolePanel, ignition, -0.085, 0.052, 0.044, 0.017, 0.004)
  for (let i = 0; i < 3; i++) {
    const x = -0.013 + 0.049 * i
    box(consolePanel, black, x, 0.039, 0.028, 0.034, 0.057, 0.017, 0.005)
    box(consolePanel, i === 0 ? red : anodized, x, 0.044, 0.038, 0.028, 0.036, 0.014, 0.003, -0.22)
    box(
      consolePanel,
      new T.MeshBasicMaterial({ color: i === 2 ? 0x43f999 : 0xffbe28 }),
      x,
      0.005,
      0.038,
      0.016,
      0.004,
      0.006,
    )
    knob(consolePanel, anodized, x, -0.046, 0.03, 0.019, 0.021)
    box(consolePanel, steel, x, -0.044, 0.045, 0.009, 0.032, 0.009, 0.002, 0, 0, i - 0.5)
  }
  placard(consolePanel, 0.039, 0.085, 0.025, 0.154, 0.014, (g, w, h) => {
    g.font = 'bold 45px Arial'
    g.fillStyle = 'white'
    g.fillText('IGN      PUMP     FAN', 10, 49)
  })
  // Rear-facing video monitor, sampled from the track rather than a static image.
  const rearTarget = new T.WebGLRenderTarget(384, 112)
  const rear = new T.PerspectiveCamera(26, 384 / 112, 0.15, 158)
  rear.layers.enable(1)
  const display = new T.MeshBasicMaterial({ map: rearTarget.texture })
  rearTarget.texture.repeat.x = -1
  rearTarget.texture.offset.x = 1
  const monitor = new T.Group()
  root.add(monitor)
  box(monitor, black, 0.337, 0.223, -0.654, 0.281, 0.093, 0.028, 0.012)
  box(monitor, anodized, 0.337, 0.28, -0.666, 0.039, 0.045, 0.02)
  add(monitor, new T.PlaneGeometry(0.253, 0.074), display, 0.337, 0.223, -0.638)
  box(monitor, new T.MeshBasicMaterial({ color: 0x28d59a }), 0.47, 0.218, -0.637, 0.003, 0.006, 0.003)
  // Rigid steering shaft, paddles, grips, centre plate and multi-function buttons.
  knob(root, black, 0, -0.224, -0.653, 0.061, 0.17)
  const steering = new T.Group()
  steering.rotation.x = -0.158
  steering.add(hub)
  root.add(steering)
  // Vertex positions and normals from the compressed cockpit mesh are already
  // decoded at metre scale. The grip and fingers share one steering pivot.
  steering.position.set(0, -0.183, -0.501)
  const controls = {
    twill: carbon,
    grip: rubber,
    black,
    grey: anodized,
    alu: steel,
    rubber: fleece,
    orange: matte(0xff9f0c, 0.15, 0.28),
    red,
    blue: matte(0x0866db, 0.16, 0.28),
    white: matte(0xeeeeea, 0.22, 0.33),
    green: matte(0x45c839, 0.18, 0.3),
    turq: accent,
  }
  const gloveMap = texture(
    (g, w, h) => {
      g.scale(w / 512, h / 1024)
      g.fillStyle = '#b62317'
      g.fillRect(0, 0, 512, 1024)
      // Double-stitched reinforcement, piping, knuckle ribs and wrist straps.
      for (const [fill, stroke, width] of [
        ['#262833', '#0f1217', 14],
        ['#32363b', '#a1a1a3', 2],
      ]) {
        g.fillStyle = fill
        g.strokeStyle = stroke
        g.lineWidth = width
        g.setLineDash(width > 3 ? [] : [4, 3])
        g.beginPath()
        g.moveTo(20, 390)
        g.quadraticCurveTo(150, 314, 297, 355)
        g.bezierCurveTo(366, 384, 287, 535, 255, 620)
        g.lineTo(117, 618)
        g.closePath()
        g.fill()
        g.stroke()
      }
      g.setLineDash([])
      for (let i = 0; i < 5; i++) {
        g.fillStyle = '#1b1d22'
        g.fillRect(83, 380 + 19 * i, 205, 12)
        g.fillStyle = '#626268'
        g.fillRect(85, 381 + 19 * i, 201, 3)
      }
      g.fillStyle = '#d2d7df'
      g.beginPath()
      g.moveTo(30, 502)
      g.lineTo(252, 527)
      g.lineTo(313, 469)
      g.lineTo(274, 559)
      g.lineTo(30, 536)
      g.fill()
      g.fillStyle = '#b61e15'
      g.fillRect(0, 641, 512, 81)
      g.fillStyle = '#151719'
      g.fillRect(0, 654, 512, 370)
      g.fillStyle = '#e7e6db'
      g.fillRect(0, 737, 512, 12)
      for (let x = 0; x < 512; x += 4) {
        g.fillStyle = 'rgba(20,15,12,.14)'
        g.fillRect(x, 0, 1, 1024)
      }
      for (let y = 0; y < 1024; y += 4) {
        g.fillStyle = 'rgba(255,255,255,.042)'
        g.fillRect(0, y, 512, 1)
      }
      g.strokeStyle = '#e14222'
      g.lineWidth = 9
      g.beginPath()
      g.moveTo(270, 625)
      g.lineTo(338, 459)
      g.lineTo(460, 338)
      g.stroke()
      for (let i = 0; i < 4; i++) {
        g.fillStyle = '#dadce2'
        g.fillRect(32 + 83 * i, 244, 10, 82)
      }
    },
    512,
    1024,
  )
  controls.gloves = matte(0xe4e4e6, 0.015, 0.74)
  controls.gloves.map = gloveMap
  const cloth = assets.scuba_suedenor_gl.clone()
  cloth.needsUpdate = true
  cloth.repeat.set(1.65, 3.3)
  controls.gloves.normalMap = cloth
  controls.gloves.normalScale.set(0.42, 0.42)
  // Cuffs and sleeves flex away from the wheel towards the driver's elbows.
  // The sleeve extends inside the glove so the seam stays closed at full lock.
  const sleeves = matte(0x1d1f24, 0.03, 0.87)
  sleeves.normalMap = cloth
  sleeves.normalScale.set(0.58, 0.58)
  const angle = { value: 0 }
  const arms = new T.Group()
  steering.add(arms)
  for (const side of [-1, 1]) {
    const shape = new T.CylinderGeometry(0.075, 0.036, 0.272, 36, 32, false)
    shape.rotateX(pi / 2)
    const v = shape.attributes.position
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        y = v.getY(i),
        z = v.getZ(i) + 0.24
      const t = (z - 0.104) / 0.272,
        u = Math.atan2(y, x)
      const width = 1 + 0.075 * Math.sin(52 * t + 2 * Math.cos(u * 2)) + 0.042 * Math.sin(94 * t - 3 * u)
      v.setXYZ(i, side * (0.205 + 0.059 * t) + x * width, -0.036 - 0.139 * t + y * width, z)
    }
    shape.computeVertexNormals()
    arms.add(new T.Mesh(shape, sleeves))
  }
  for (const [key, geo] of cockpitParts()) {
    const material = controls[key]
    if (!material) continue
    const mount = key === 'gloves' ? arms : hub
    mount.add(new T.Mesh(geo, material))
  }
  for (const side of [-1, 1]) {
    box(hub, anodized, side * 0.104, -0.004, -0.043, 0.044, 0.138, 0.007, 0.003, 0, side * 0.16, -side * 0.1)
    knob(hub, black, side * 0.063, 0.07, 0.009, 0.005, 0.006)
    knob(hub, steel, side * 0.063, 0.07, 0.012, 0.0027, 0.002)
    placard(hub, 0.064 * side, 0.026, 0.0165, 0.021, 0.054, (g, w, h) => {
      g.fillStyle = 'white'
      g.font = '800 118px Arial'
      g.textAlign = 'center'
      const labels = side < 0 ? ['PIT', 'RAD', 'OK'] : ['FL', 'TC', 'WIP']
      labels.forEach((v, i) => g.fillText(v, w / 2, 167 + i * 463))
    })
  }
  const readout = texture(() => {}, 640, 400)
  readout.generateMipmaps = false
  readout.minFilter = T.LinearFilter
  readout.anisotropy = 1
  box(hub, black, 0, 0.022, 0.005, 0.107, 0.069, 0.004, 0.002)
  add(hub, new T.PlaneGeometry(0.099, 0.062), new T.MeshBasicMaterial({ map: readout }), 0, 0.022, 0.008)
  const lights = []
  for (let i = 0; i < 13; i++) {
    const mat = new T.MeshBasicMaterial({ color: 0 })
    lights.push(mat)
    knob(hub, black, (i - 6) * 0.0084, 0.068, 0.011, 0.0041, 0.003)
    knob(hub, mat, (i - 6) * 0.0084, 0.068, 0.0127, 0.0031, 0.002)
  }
  // Seam where the dash cap rolls towards the passenger side.
  pipe(root, rubber, 0.0023, [
    [-0.48, -0.159, -0.571],
    [-0.27, -0.157, -0.546],
    [0.2, -0.157, -0.545],
    [0.55, -0.155, -0.55],
    [1, -0.158, -0.579],
  ])
  for (let i = 0; i < 110; i++) box(root, steel, -0.435 + i * 0.012, -0.158, -0.544, 0.007, 0.0008, 0.001, 0)
  for (const s of [-1, 1]) {
    const x = s < 0 ? -0.275 : 0.367
    box(root, anodized, x, -0.147, -0.812, 0.204, 0.014, 0.078, 0.006)
    for (let k = 0; k < 22; k++)
      box(root, black, x - 0.093 + k * 0.0089, -0.139, -0.812, 0.005, 0.004, 0.069, 0.001)
  }
  for (const [parent, batch] of parts)
    for (const [mat, geos] of batch) {
      const obj = new T.Mesh(mergeGeometries(geos), mat)
      obj.receiveShadow = true
      parent.add(obj)
      geos.forEach((g) => g.dispose())
    }
  root.traverse((o) => {
    o.layers.set(3)
    if (!o.isMesh) return
    o.receiveShadow = true
    // Bounce off the ceiling and the two side windows inside the cabin.
    const mat = o.material
    if (mat.isMeshStandardMaterial) {
      mat.envMapIntensity = 0.74
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          outgoingLight += diffuseColor.rgb*vec3(.105,.122,.16);
          #include <opaque_fragment>
        `,
        )
      }
    }
  })
  for (const mat of [sleeves, controls.gloves]) {
    const light = mat.onBeforeCompile
    mat.customProgramCacheKey = () => 'driver-fabric'
    mat.onBeforeCompile = (shader) => {
      light(shader)
      shader.uniforms.turn = angle
      shader.vertexShader =
        'uniform float turn;\n' +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `
        #include <beginnormal_vertex>
        float release=smoothstep(.047,.332,position.z);
        float a=-turn*release;
        mat2 unwind=mat2(cos(a),sin(a),-sin(a),cos(a));
        objectNormal.xy=unwind*objectNormal.xy;
      `,
          )
          .replace(
            '#include <begin_vertex>',
            `
        #include <begin_vertex>
        transformed.xy=unwind*transformed.xy;
      `,
          )
    }
  }
  root.visible = false
  let rearAge = 1,
    displayAge = 1,
    previous = -1
  return (renderer, race, chassis, driver, q, dt) => {
    root.visible = !!driver
    if (!driver) {
      rearAge = displayAge = 1
      return
    }
    const c = race.me,
      id = race.model || 0,
      m = models[id]
    if (previous !== id) {
      accent.color.setHex(m.accent)
      rearAge = displayAge = 1
      previous = id
    }
    const screenH = Math.tan((camera.fov * pi) / 360)
    root.rotation.set(driver.nod, driver.look, driver.lean, 'YXZ')
    root.position.set(driver.lateral, 0.003 + (c.heave - driver.heave) * 0.65, -driver.longitudinal)
    hub.rotation.z = driver.steer
    arms.rotation.z = angle.value = driver.steer
    rearAge += dt
    displayAge += dt
    monitor.position.x = Math.min(0, 0.605 * screenH * camera.aspect - 0.475)
    if (camera.aspect < 0.87) {
      monitor.position.x = -0.337
      monitor.position.y = 0.019
    } else monitor.position.y = 0

    if (!dt || displayAge >= 1 / 40) {
      displayAge = 0
      const val = rpm(c)
      lights.forEach((light, i) => {
        if (i < (val - 3300) / 355)
          light.color.setRGB(...(i < 7 ? [0.06, 2, 0.22] : i < 11 ? [2, 1.3, 0.015] : [3, 0.03, 0.004]))
        else light.color.setHex(0x172327)
      })
      dialFace(
        readout.image.getContext('2d'),
        c,
        race.time - race.lapStart,
        '#' + m.accent.toString(16).padStart(6, '0'),
      )
      readout.needsUpdate = true
    }
    if (!dt || rearAge >= 1 / [12, 20, 30][q]) {
      rearAge = 0
      rear.position.copy(chassis.position).add(new V(0, 1.12, 2.38).applyQuaternion(chassis.quaternion))
      rear.quaternion.copy(chassis.quaternion)
      rear.rotateY(pi)
      rear.rotateX(-0.048)
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(rearTarget)
      renderer.render(scene, rear)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = true
    }
  }
}
