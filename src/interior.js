import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from './car.js'
import { models } from './models.js'
import { rpm } from './dynamics.js'
const V = T.Vector3,
  pi = Math.PI

function dialFace(g, c, time, accent) {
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
  text(c.ratio, 292, 248, 206)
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
export function cockpit(scene, camera) {
  const root = new T.Group(),
    hub = new T.Group()
  camera.add(root)
  scene.add(camera)
  camera.layers.enable(3)
  const matte = (color, metalness = 0, roughness = 0.69) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const black = matte(0x0b0c0e),
    rubber = matte(0x19191c, 0, 0.81),
    steel = matte(0x61646a, 0.8, 0.29)
  const anodized = matte(0x272b31, 0.64, 0.34),
    carbon = matte(0x25282b, 0.48, 0.41)
  const accent = matte(0x79eecc, 0.21, 0.38)
  const red = matte(0xd12011, 0.18, 0.4)
  const fleece = matte(0x28282d, 0, 0.98)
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
  const fabric = texture(
    (g, w, h) => {
      for (let i = 0; i < w * h; i++) {
        g.fillStyle = 'hsl(0 0% ' + (31 + Math.random() * 65) + '%)'
        g.fillRect(i % w, Math.floor(i / w), 1, 1)
      }
    },
    128,
    128,
  )
  fabric.wrapS = fabric.wrapT = T.RepeatWrapping
  fabric.repeat.set(8, 3)
  fleece.map = fabric
  fleece.bumpMap = fabric
  fleece.bumpScale = 0.0004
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
  box(root, fleece, 0.28, -0.262, -0.806, 1.76, 0.216, 0.56, 0.05, -0.055)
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
  box(root, fleece, 0.013, -0.156, -0.657, 0.378, 0.035, 0.231, 0.016)
  for (let i = 0; i < 15; i++) box(root, black, 0.23 + i * 0.016, -0.143, -0.857, 0.011, 0.004, 0.094, 0.001)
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
  steering.position.set(0, -0.197, -0.515)
  for (const s of [-1, 1]) {
    box(hub, anodized, s * 0.116, 0.016, -0.04, 0.046, 0.169, 0.01, 0.004, 0, 0.25 * s, -0.145 * s)
    box(hub, carbon, s * 0.094, 0.005, 0, 0.084, 0.162, 0.024, 0.011, 0, 0, -s * 0.13)
    pipe(hub, fleece, 0.022, [
      [0.089 * s, 0.083, 0],
      [0.13 * s, 0.087, 0],
      [0.155 * s, 0.053, 0],
      [0.155 * s, 0.008, 0.003],
      [0.15 * s, -0.048, 0],
      [0.135 * s, -0.083, 0],
      [0.092 * s, -0.102, 0],
    ])
    pipe(hub, anodized, 0.008, [
      [s * 0.127, 0.088, -0.005],
      [s * 0.076, 0.092, -0.005],
      [s * 0.046, 0.085, -0.001],
    ])
    box(hub, carbon, s * 0.065, -0.076, 0.001, 0.108, 0.042, 0.024, 0.005, 0, 0, -s * 0.46)
    for (let i = 0; i < 3; i++) {
      const x = (0.098 + i * 0.004) * s,
        y = 0.062 - i * 0.032
      knob(hub, black, x, y, 0.016, 0.014, 0.009)
      knob(
        hub,
        matte((s === 1 ? [0xffcd14, 0x2da8ff, 0xd73121] : [0x1af86c, 0xf23621, 0xffcf11])[i], 0.2, 0.36),
        x,
        y,
        0.022,
        0.0104,
        0.01,
      )
    }
    for (const x of [0.064, 0.088])
      for (const y of [0.044, -0.039]) knob(hub, steel, s * x, y, 0.023, 0.0029, 0.003)
    const x = 0.097 * s
    knob(hub, black, x, -0.047, 0.017, 0.022, 0.012)
    knob(hub, s < 0 ? red : accent, x, -0.047, 0.025, 0.018, 0.012)
    box(hub, black, x, -0.047, 0.034, 0.009, 0.029, 0.009, 0.002, 0, 0, 0.46 * s)
  }
  box(hub, carbon, 0, 0.001, 0, 0.184, 0.174, 0.035, 0.014)
  box(hub, black, 0, 0.008, 0.019, 0.152, 0.084, 0.009, 0.004)
  const readout = texture(() => {}, 640, 304)
  readout.generateMipmaps = false
  readout.minFilter = T.LinearFilter
  readout.anisotropy = 1
  add(hub, new T.PlaneGeometry(0.143, 0.069), new T.MeshBasicMaterial({ map: readout }), 0, 0.008, 0.024)
  const lights = []
  for (let i = 0; i < 15; i++) {
    const mat = new T.MeshBasicMaterial({ color: 0 })
    lights.push(mat)
    knob(hub, mat, (i - 7) * 0.009, 0.063, 0.021, 0.0034, 0.005)
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.049
    knob(hub, black, x, -0.059, 0.02, 0.019, 0.01)
    knob(hub, i ? anodized : accent, x, -0.059, 0.029, 0.015, 0.011)
    box(hub, steel, x, -0.059, 0.036, 0.006, 0.024, 0.007, 0.002, 0, 0, i * 0.7)
  }
  for (const s of [-1, 1]) {
    placard(hub, 0.078 * s, 0.042, 0.025, 0.022, 0.055, (g, w, h) => {
      g.fillStyle = '#ddd'
      g.font = '800 180px Arial'
      g.textAlign = 'center'
      const l = s < 0 ? ['PIT', 'RAD', 'OK'] : ['FL', 'TC', 'WIP']
      l.forEach((v, i) => g.fillText(v, w / 2, 233 + i * 486))
    })
  }
  const rims = []
  for (let i = 0; i < 3; i++) {
    const rim = new T.Group()
    rims.push(rim)
    hub.add(rim)
    const high = [0.109, 0.141, 0.096][i]
    pipe(rim, i === 1 ? fleece : carbon, i === 1 ? 0.018 : 0.012, [
      [-0.131, 0.075, 0],
      [-0.086, high, 0],
      [0, high + 0.006, 0],
      [0.086, high, 0],
      [0.131, 0.075, 0],
    ])
    box(rim, accent, 0, high + 0.006, 0, 0.02, i === 1 ? 0.039 : 0.028, i === 1 ? 0.039 : 0.028, 0.006)
    pipe(rim, fleece, 0.014, [
      [-0.125, -0.086, 0],
      [0, i === 1 ? -0.118 : -0.104, 0],
      [0.125, -0.086, 0],
    ])
  }
  for (const [parent, batch] of parts)
    for (const [mat, geos] of batch) {
      const obj = new T.Mesh(mergeGeometries(geos), mat)
      obj.receiveShadow = true
      parent.add(obj)
      geos.forEach((g) => g.dispose())
    }
  root.traverse((o) => o.layers.set(3))
  root.visible = false
  let ticks = 0,
    previous = -1
  return (renderer, race, chassis, on, q) => {
    root.visible = on
    if (!on) {
      ticks = 0
      return
    }
    const c = race.me,
      id = race.model || 0,
      m = models[id]
    if (previous !== id) {
      accent.color.setHex(m.accent)
      rims.forEach((r, i) => (r.visible = id === i))
      previous = id
    }
    const screenH = Math.tan((camera.fov * pi) / 360)
    root.position.set(c.ay * 0.00064, 0.006 + c.ax * 0.00071, 0)
    monitor.position.x = Math.min(0, 0.605 * screenH * camera.aspect - 0.475)
    if (camera.aspect < 0.87) {
      monitor.position.x = -0.337
      monitor.position.y = 0.019
    } else monitor.position.y = 0

    hub.rotation.z = -c.delta * m.lock
    const val = rpm(c)
    lights.forEach((light, i) => {
      if (i < (val - 3300) / 305)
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
    if (ticks++ % (q === 2 ? 1 : 3) === 0) {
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
