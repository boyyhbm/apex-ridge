import { driverArms } from './driver-arm.js'
import { fit992 } from './grip.js'
import { steeringTrim, roadMirror } from './driver-trim.js'
import { instruments992 } from './instruments-992.js'
import { mountCabin } from './spa-seat.js'
import { roadCabin } from './road-cabin.js'
import { sectorOptics } from './spa.js'
import { flatSix } from './flat-six.js'
import { blade } from './rain.js'
import { cabinShadows } from './cabin-shadows.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cabinLighting, windscreen } from './windscreen.js'
import { fittings } from './fittings.js'
import { texture, cockpitParts, shadeVertices } from './car.js'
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
  if (c.model === 1) {
    g.fillStyle = '#0b0d12'
    g.fillRect(0, 0, 640, 304)
    g.lineWidth = 28
    for (let i = 0; i < 34; i++) {
      const a = pi * (0.91 + i * 0.034)
      g.strokeStyle = i > engine / 237 ? '#382d30' : i < 26 ? '#eee8df' : accent
      g.beginPath()
      g.ellipse(177, 178, 142, 146, 0, a, a + 0.089)
      g.stroke()
    }
    text(c.reverse ? 'R' : c.ratio, 175, 232, 174)
    text(speed, 474, 128, 112)
    text('KM/H', 475, 166, 35, accent)
    text(engine + ' RPM', 471, 241, 50)
    text('LAP ' + String(c.lap).padStart(2, '0'), 170, 285, 32, accent)
    return
  }
  if (c.model === 2) {
    g.fillStyle = '#04121e'
    g.fillRect(0, 59, 640, 245)
    g.fillStyle = '#c9e6f4'
    g.fillRect(12, 65, 191, 228)
    text(c.reverse ? 'R' : c.ratio, 109, 245, 199, '#0c1826')
    text(speed, 354, 183, 120)
    text('KM/H', 537, 170, 41, accent)
    text(engine + ' RPM', 359, 265, 50)
    text('L' + c.lap, 550, 264, 51, accent)
    return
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
export function cockpit(scene, camera, assets, sunDir, treatment) {
  const root = new T.Group(),
    hub = new T.Group()
  camera.add(root)
  scene.add(camera)
  camera.layers.enable(3)

  const matte = (color, metalness = 0, roughness = 0.69) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const black = matte(0x16181c),
    rubber = matte(0x383a39, 0, 0.81),
    steel = matte(0x61646a, 0.8, 0.29)
  const anodized = matte(0x272b31, 0.64, 0.34),
    carbon = new T.MeshPhysicalMaterial({
      color: 0x606369,
      metalness: 0.43,
      roughness: 0.36,
      clearcoat: 0.71,
      clearcoatRoughness: 0.23,
      side: T.DoubleSide,
    })
  const accent = matte(0x79eecc, 0.21, 0.38)
  const red = matte(0xd12011, 0.18, 0.4)
  const fleece = matte(0x818487, 0, 1)
  // Two-over-two carbon twill. The raised warp and weft run at right
  // angles and their brightness changes along the exposed tow.
  const weave = texture(
    (g, w, h) => {
      const data = g.createImageData(w, h)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const u = x / 16,
            v = y / 16
          const phase = (Math.floor(u) + Math.floor(v)) % 4
          const warp = phase < 2
          const across = (warp ? u : v) % 1
          const along = ((phase % 2) + ((warp ? v : u) % 1)) * 0.5
          const fibre = Math.cos(across * 19 * Math.PI + Math.sin(7 * along) * 0.32)
          const height = Math.pow(Math.sin(Math.PI * across) * Math.sin(Math.PI * along), 0.34)
          const val = 44 + (warp ? 148 : 84) * height + fibre * 15
          const i = 4 * (y * w + x)
          data.data.set([val, val, val, 255], i)
        }
      g.putImageData(data, 0, 0)
    },
    512,
    512,
  )
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(3.2, 1.8)
  weave.anisotropy = 8
  carbon.map = weave
  carbon.bumpMap = weave
  carbon.bumpScale = 0.00029
  const leather = matte(0x655e5b, 0.02, 0.94)
  leather.map = assets.fabric_leather_01_Diffuse
  leather.normalMap = assets.fabric_leather_01_nor_gl
  leather.roughnessMap = assets.fabric_leather_01_Rough
  for (const map of [leather.map, leather.normalMap, leather.roughnessMap]) {
    map.repeat.set(1.7, 0.66)
    map.anisotropy = 8
  }
  leather.normalScale.set(0.73, 0.73)
  const fabric = assets.scuba_suedeDiffuse
  fabric.repeat.set(1.65, 0.53)
  fleece.map = fabric
  fleece.normalMap = assets.scuba_suedenor_gl
  fleece.normalMap.repeat.copy(fabric.repeat)
  fleece.normalScale.set(1.36, 1.36)
  fleece.roughnessMap = assets.scuba_suede_Rough
  fleece.roughnessMap.repeat.copy(fabric.repeat)
  fleece.map.anisotropy = 8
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
  const competition = new T.Group()
  const road = new T.Group()
  root.add(competition, road)
  const detail = fittings({
    root,
    competition,
    box,
    pipe,
    add,
    knob,
    placard,
    matte,
    black,
    steel,
    rubber,
    anodized,
    carbon,
    fleece,
    red,
  })
  box(root, leather, 0.33, 0.475, -0.573, 1.76, 0.29, 0.27, 0.034, -0.09)
  box(root, carbon, 0.23, 0.362, -0.657, 1.64, 0.132, 0.102, 0.016)
  pipe(competition, anodized, 0.032, [
    [-0.55, -0.18, -0.984],
    [-0.512, 0.007, -0.792],
    [-0.418, 0.251, -0.523],
    [-0.395, 0.334, -0.32],
  ])
  pipe(competition, steel, 0.025, [
    [-0.48, -0.26, -0.98],
    [-0.426, 0.029, -0.737],
    [-0.376, 0.254, -0.492],
    [-0.35, 0.32, -0.324],
  ])
  pipe(competition, rubber, 0.038, [
    [-0.492, -0.12, -0.962],
    [-0.46, 0.036, -0.791],
    [-0.398, 0.239, -0.527],
    [-0.39, 0.33, -0.33],
  ])
  pipe(competition, black, 0.026, [
    [1.04, -0.22, -1.04],
    [0.904, 0.13, -0.86],
    [0.829, 0.284, -0.69],
  ])
  pipe(competition, steel, 0.021, [
    [1, -0.215, -1.08],
    [0.871, 0.132, -0.875],
    [0.796, 0.29, -0.694],
  ])
  pipe(competition, black, 0.027, [
    [-0.427, 0.267, -0.554],
    [0, 0.278, -0.59],
    [0.5, 0.289, -0.61],
    [0.87, 0.29, -0.635],
  ])
  box(root, leather, -0.527, -0.268, -0.548, 0.118, 0.32, 1.24, 0.037)
  pipe(competition, anodized, 0.036, [
    [-0.532, -0.38, -0.16],
    [-0.523, -0.247, -0.551],
    [-0.545, -0.156, -0.873],
  ])
  for (let j = 0; j < 3; j++)
    box(competition, rubber, -0.521, -0.017 + j * 0.076, -0.329, 0.014, 0.025, 0.71, 0.003, 0.085)
  for (let j = 0; j < 6; j++)
    box(competition, rubber, -0.521, 0.02, -0.12 - j * 0.113, 0.015, 0.279, 0.019, 0.002, -0.23)
  // Carbon switch bank and guarded ignition.
  const consolePanel = new T.Group()
  consolePanel.position.set(0.401, -0.27, -0.502)
  consolePanel.rotation.set(-0.18, -0.4, 0)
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
  placard(consolePanel, -0.085, 0.052, 0.048, 0.032, 0.019, (g, w, h) => {
    g.font = '900 128px Arial'
    g.fillStyle = 'white'
    g.textAlign = 'center'
    g.fillText('START', w * 0.5, h * 0.65)
  })
  for (const s of [-1, 1]) {
    box(consolePanel, red, -0.013 + s * 0.016, 0.049, 0.045, 0.004, 0.046, 0.026, 0.002, -0.22)
    knob(consolePanel, steel, -0.013 + s * 0.014, 0.067, 0.058, 0.002, 0.003)
    box(consolePanel, steel, 0.036 + s * 0.016, 0.042, 0.034, 0.002, 0.041, 0.018, 0.001)
  }
  box(consolePanel, red, -0.013, 0.071, 0.047, 0.034, 0.006, 0.02, 0.002, -0.22)
  for (const [i, x] of [-0.013, 0.036, 0.085].entries()) {
    box(consolePanel, black, x, 0.044, 0.047, 0.02, 0.008, 0.003, 0.001, -0.22)
    box(consolePanel, steel, x, 0.045, 0.049, 0.012, 0.0015, 0.001, 0.0004)
    for (let j = -4; j <= 4; j++) {
      const a = j * 0.54
      box(
        consolePanel,
        steel,
        x + Math.sin(a) * 0.024,
        -0.046 + Math.cos(a) * 0.024,
        0.024,
        0.001,
        0.004,
        0.002,
        0,
        0,
        0,
        -a,
      )
    }
  }
  // Mark the pit speed on a strip of matte tape beside the isolator.
  placard(consolePanel, -0.084, 0.093, 0.027, 0.063, 0.017, (g, w, h) => {
    g.fillStyle = '#e2b63b'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#14191b'
    g.font = '900 italic 113px Arial'
    g.textAlign = 'center'
    g.fillText('PIT  60', w * 0.49, h * 0.806)
  })
  // Rear-facing video monitor, sampled from the track rather than a static image.
  const rearTarget = new T.WebGLRenderTarget(512, 150)
  const rear = new T.PerspectiveCamera(26, 512 / 150, 0.15, 158)
  rear.layers.enable(1)
  rear.layers.enable(7)
  const display = new T.MeshBasicMaterial({ map: rearTarget.texture })
  rearTarget.texture.repeat.x = -1
  rearTarget.texture.offset.x = 1
  // Independent wide-angle left mirror at the door, looking past the
  // rear quarter panel. Reuse the monitor crop on the low preset.
  const sideTarget = new T.WebGLRenderTarget(296, 128)
  const sideEye = new T.PerspectiveCamera(22, 296 / 128, 0.12, 118)
  sideEye.layers.enable(1)
  sideEye.layers.enable(7)
  sideTarget.texture.repeat.x = -1
  sideTarget.texture.offset.x = 1
  const sideDisplay = new T.MeshBasicMaterial({ map: rearTarget.texture, color: 0xd9e4e9 })
  const mount = new V()
  let sideAge = 1
  const door = new T.Group()
  root.add(door)
  door.position.set(-0.771, -0.067, -0.926)
  door.rotation.set(0.013, 0.43, 0.018)
  pipe(root, anodized, 0.013, [
    [-0.55, -0.149, -0.883],
    [-0.655, -0.113, -0.92],
    [-0.752, -0.105, -0.942],
  ])
  pipe(root, black, 0.009, [
    [-0.572, -0.164, -0.892],
    [-0.631, -0.144, -0.909],
    [-0.724, -0.113, -0.948],
  ])
  box(door, detail.paint, 0, 0, -0.045, 0.24, 0.122, 0.091, 0.042)
  box(door, carbon, 0, 0, -0.006, 0.236, 0.117, 0.047, 0.021)
  box(door, black, 0, 0, 0.007, 0.224, 0.108, 0.028, 0.013)
  const mirrorFace = new T.Shape()
  mirrorFace.moveTo(-0.09, -0.045)
  mirrorFace.lineTo(0.091, -0.045)
  mirrorFace.quadraticCurveTo(0.104, -0.044, 0.104, -0.033)
  mirrorFace.lineTo(0.104, 0.032)
  mirrorFace.quadraticCurveTo(0.102, 0.045, 0.086, 0.045)
  mirrorFace.lineTo(-0.08, 0.045)
  mirrorFace.quadraticCurveTo(-0.104, 0.044, -0.104, 0.024)
  mirrorFace.lineTo(-0.104, -0.032)
  mirrorFace.quadraticCurveTo(-0.104, -0.045, -0.09, -0.045)
  const pane = new T.ShapeGeometry(mirrorFace)
  const uv = pane.attributes.uv
  const flat = uv.clone()
  function setMirror(wide) {
    for (let i = 0; i < uv.count; i++) {
      const x = flat.getX(i),
        y = flat.getY(i)
      uv.setXY(i, wide ? 0.5 + x / 0.208 : 0.281 + x * 2.65, wide ? 0.5 + y / 0.09 : 0.46 + y * 9.02)
    }
    uv.needsUpdate = true
    sideDisplay.map = wide ? sideTarget.texture : rearTarget.texture
  }
  setMirror(false)
  add(door, pane, sideDisplay, 0, 0, 0.0215)
  const monitor = new T.Group()
  root.add(monitor)
  box(monitor, black, 0.337, 0.223, -0.654, 0.281, 0.093, 0.028, 0.012)
  box(monitor, anodized, 0.337, 0.28, -0.666, 0.039, 0.045, 0.02)
  add(monitor, new T.PlaneGeometry(0.253, 0.074), display, 0.337, 0.223, -0.638)
  box(monitor, new T.MeshBasicMaterial({ color: 0x28d59a }), 0.47, 0.218, -0.637, 0.003, 0.006, 0.003)
  for (const x of [0.206, 0.468]) {
    for (const y of [0.189, 0.257]) {
      knob(monitor, steel, x, y, -0.639, 0.0033, 0.003)
      knob(monitor, black, x, y, -0.637, 0.0016, 0.002)
    }
  }
  pipe(monitor, rubber, 0.005, [
    [0.411, 0.251, -0.664],
    [0.435, 0.283, -0.659],
    [0.49, 0.304, -0.621],
  ])
  // Rigid steering shaft, paddles, grips, centre plate and multi-function buttons.
  knob(root, black, 0, -0.224, -0.653, 0.061, 0.17)
  const steering = new T.Group()
  steering.rotation.x = -0.158
  steering.add(hub)
  root.add(steering)
  // Vertex positions and normals from the compressed cockpit mesh are already
  // decoded at metre scale. The grip and fingers share one steering pivot.
  steering.position.set(0, -0.185, -0.517)
  const controls = {
    twill: carbon,
    grip: leather,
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
      g.fillStyle = '#cb2714'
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
      // Thumb gusset and double stitched aramid cuff.
      g.fillStyle = '#171d21'
      g.fillRect(0, 765, 512, 259)
      for (const y of [664, 683, 778, 795, 949, 966]) {
        g.fillStyle = y < 710 ? '#a42219' : '#5f6267'
        g.fillRect(0, y, 512, 4)
        g.fillStyle = '#b8b5aa'
        for (let x = 0; x < 512; x += 8) g.fillRect(x, y + 3, 4, 1.8)
      }
      for (let x = 0; x <= 512; x += 11) {
        g.fillStyle = '#30343a'
        g.fillRect(x, 805, 6, 137)
      }
      g.save()
      g.translate(428, 492)
      g.rotate(0.372)
      for (let j = 0; j < 3; j++) {
        g.fillStyle = j === 0 ? '#202025' : '#efefdf'
        g.fillRect(-94, -39 + j * 21, 202, j === 0 ? 19 : 11)
      }
      g.restore()
      for (const x of [435, 453, 486]) {
        g.strokeStyle = x === 453 ? '#d7c6ae' : '#621712'
        g.lineWidth = x === 453 ? 3 : 6
        g.setLineDash(x === 453 ? [6, 4] : [])
        g.beginPath()
        g.moveTo(x - 25, 193)
        g.bezierCurveTo(x - 10, 278, x + 23, 330, x - 9, 463)
        g.stroke()
      }
      g.setLineDash([])
      g.strokeStyle = '#eee5cc'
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
  controls.gloves = matte(0xf2f2f4, 0.015, 0.94)
  controls.gloves.map = gloveMap
  const cloth = assets.scuba_suedenor_gl.clone()
  cloth.needsUpdate = true
  cloth.repeat.set(0.84, 1.68)
  controls.gloves.normalMap = cloth
  controls.gloves.normalScale.set(0.85, 0.85)
  const clothRough = assets.scuba_suede_Rough.clone()
  clothRough.repeat.copy(cloth.repeat)
  clothRough.needsUpdate = true
  controls.gloves.roughnessMap = clothRough
  // Cuffs and sleeves flex away from the wheel towards the driver's elbows.
  // The sleeve extends inside the glove so the seam stays closed at full lock.
  const sleeves = matte(0x36383e, 0.03, 0.96)
  sleeves.roughnessMap = clothRough
  sleeves.normalMap = cloth
  sleeves.normalScale.set(0.58, 0.58)
  const rig = driverArms()
  let originalHands, fittedHands
  const arms = new T.Group()
  steering.add(arms)
  for (const side of [-1, 1]) {
    const shape = new T.CylinderGeometry(0.073, 0.032, 0.272, 48, 64, false)
    shape.rotateX(pi / 2)
    const v = shape.attributes.position
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        y = v.getY(i),
        z = v.getZ(i) + 0.24
      const t = (z - 0.104) / 0.272,
        u = Math.atan2(y, x)
      const fold = 1 - T.MathUtils.smoothstep(t, 0.37, 0.88)
      const width =
        1 +
        fold * (0.065 * Math.sin(52 * t + 2 * Math.cos(u * 2)) + 0.045 * Math.sin(94 * t - 3 * u)) +
        0.025 * Math.sin(5 * u + 7 * t)
      v.setXYZ(i, side * (0.203 + 0.046 * t) + x * width * 0.96, -0.028 - 0.126 * t + y * width * 1.14, z)
    }
    shape.computeVertexNormals()
    arms.add(new T.Mesh(shape, sleeves))
  }
  for (const [key, geo] of cockpitParts()) {
    const material = controls[key]
    if (!material) continue
    const mount = key === 'gloves' ? arms : hub
    const mesh = new T.Mesh(geo, material)
    mount.add(mesh)
    if (key === 'gloves') {
      originalHands = mesh
      fittedHands = new T.Mesh(fit992(geo), material)
      mount.add(fittedHands)
    }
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
  // Driver thumb rests, aluminium selector hardware, legends and index marks.
  for (const side of [-1, 1]) {
    pipe(hub, rubber, 0.0125, [
      [side * 0.145, 0.047, 0.015],
      [side * 0.132, 0.034, 0.015],
      [side * 0.121, 0.03, 0.013],
      [side * 0.117, 0.015, 0.008],
    ])
    for (let j = 0; j < 3; j++) {
      const x = side * (0.107 - 0.009 * j)
      const y = 0.058 - j * 0.023
      add(hub, new T.TorusGeometry(0.0065, 0.00088, 6, 24), steel, x, y, 0.0154)
    }
  }
  for (const [i, label] of ['TC', 'MAP', 'ABS', 'MIX'].entries()) {
    const x = (i - 1.5) * 0.043
    for (let k = -4; k <= 4; k++) {
      const a = k * 0.55
      box(
        hub,
        k === 0 ? red : steel,
        x + 0.017 * Math.sin(a),
        -0.046 + 0.017 * Math.cos(a),
        0.018,
        0.0012,
        0.0038,
        0.001,
        0,
        0,
        0,
        -a,
      )
    }
    placard(hub, x, -0.068, 0.011, 0.029, 0.008, (g, w, h) => {
      g.fillStyle = '#e2e4e1'
      g.font = '800 125px Arial'
      g.textAlign = 'center'
      g.fillText(label, w / 2, h * 0.85)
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
  const gauges = instruments992({ road, add, box, knob, black, steel, anodized })
  const syncCabin = roadCabin({ road, add, box, knob, pipe, steel, leather, black, fleece, anodized, carbon })
  const coupe = flatSix({
    steering,
    cluster: detail.binnacles[0],
    add,
    box,
    knob,
    pipe,
    black,
    steel,
    rubber,
    anodized,
  })
  if (treatment === 'B') {
    // Measured UVs, no scanned stitching wandering across the panel.
    // Use the scanned grain normal instead of a second seam-bearing swatch.
    syncCabin.mantle.normalMap = assets.leather_whitenor_gl.clone()
    syncCabin.mantle.normalMap.repeat.setScalar(4.2)
    syncCabin.mantle.normalScale.setScalar(0.43)
    syncCabin.mantle.color.setHex(0x9a9892)
    syncCabin.mantle.roughness = 0.91
  }
  const trim = steeringTrim(coupe.wheel, add, box, steel)
  const touringMirror = roadMirror(road, add, box, display, black, anodized)
  for (const [parent, batch] of parts)
    for (const [mat, geos] of batch) {
      const obj = new T.Mesh(mergeGeometries(geos), mat)
      obj.receiveShadow = true
      parent.add(obj)
      geos.forEach((g) => g.dispose())
    }
  // CPU bounds describe only the straight pose. Hands can sweep across the entire rim.
  for (const mesh of arms.children) mesh.frustumCulled = false
  const light = cabinLighting(cabinShadows(root, [sleeves, controls.gloves], rig), treatment)
  root.traverse((o) => {
    o.layers.set(3)
    if (!o.isMesh) return
    o.receiveShadow = true
    const mat = o.material
    if (mat.isMeshStandardMaterial) {
      shadeVertices(o.geometry, mat)
      mat.envMapIntensity = 0.77
      mat.onBeforeCompile = light.shade
      if (
        (o.parent === root ||
          o.parent === road ||
          o.parent === competition ||
          detail.binnacles.includes(o.parent)) &&
        (mat === syncCabin.mantle ||
          mat === fleece ||
          mat === rubber ||
          mat === carbon ||
          mat === anodized ||
          mat === black)
      )
        o.layers.enable(5)
    }
  })
  // The scanned hide maps use different repeats from the fine rubber normal.
  coupe.hide.customProgramCacheKey = () => 'driver-hide'
  coupe.hide.onBeforeCompile = (shader) => {
    light.shade(shader)
    shader.uniforms.hideGrain = { value: leather.map }
    shader.uniforms.hideFinish = { value: leather.roughnessMap }
    shader.fragmentShader =
      'uniform sampler2D hideGrain,hideFinish;\n' +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      if(touring){
        vec2 st=vNormalMapUv*vec2(.127,.18);
        float dye=texture2D(hideGrain,st).g;
        float polish=texture2D(hideFinish,st).g;
        diffuseColor.rgb*=vec3(1.05,1.,.92)*clamp(.86+3.3*(dye-.106),.44,1.44);
        roughnessFactor=clamp(.33+.36*polish,.39,.69);
      }`,
      )
  }
  for (const mat of [fleece, leather, syncCabin.mantle]) {
    mat.customProgramCacheKey = () =>
      mat === fleece ? 'dash-suede' : mat === leather ? 'trim-leather' : '992-skin'
    mat.onBeforeCompile = (shader) => {
      light.shade(shader)
      // Preserve the scanned grain when dyeing each panel charcoal.
      if (mat === fleece)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.133,.74,1.);
      `,
        )
      if (mat === syncCabin.mantle && treatment === 'B') {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          float grain=texture2D(map,abs(fract(.5*vMapUv)*2.-1.)*vec2(.31,.28)+vec2(.65,.46)).g;
          diffuseColor.rgb*=clamp(.142+.7*(grain-.10),.095,.185);`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(.44+.42*roughnessFactor,.54,.79);`,
          )
        return
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        mat === fleece
          ? `
        float nap=texture2D(map,vMapUv).g;
        float fiber=texture2D(map,vMapUv*3.1).g;
        diffuseColor.rgb*=clamp(.068+2.35*(nap-.067)+.85*(fiber-.067),.022,.19);
      `
          : `
        float skin=dot(texture2D(map,vMapUv).rgb,vec3(.24,.65,.11));
        diffuseColor.rgb*=clamp(.124+1.6*(skin-.106),.047,.29);
      `,
      )
    }
  }
  const wipe = blade(root)
  const reflectGlass = windscreen(scene, camera, root)
  for (const mat of [sleeves, controls.gloves]) {
    const light = mat.onBeforeCompile
    mat.customProgramCacheKey = () => 'driver-fabric'
    mat.onBeforeCompile = (shader) => {
      light(shader)
      shader.vertexShader =
        'varying vec3 handPoint;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n handPoint=position;',
        )
      shader.fragmentShader =
        'varying vec3 handPoint;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        // Dark suede on the palm and knuckles. Preserve light seams and cuffs.
        if(touring){
          float dyed=smoothstep(.04,.23,diffuseColor.r-diffuseColor.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.091,.088)*sqrt(diffuseColor.r),dyed*.97);
        }
        vec3 gloveP=vec3(abs(handPoint.x),handPoint.yz);
        float wrist=gloveP.z-.25*(gloveP.x-.2);
        // Rolled edges and woven ridges around the wrist.
        float cuff=smoothstep(.103,.116,wrist)*(1.-smoothstep(.172,.178,wrist));
        float tape=1.-smoothstep(.004,.006,abs(wrist-.134));
        float piping=1.-smoothstep(.0008,.0016,abs(abs(wrist-.134)-.009));
        float stitch=step(.51,fract((gloveP.y+gloveP.x)*194.));
        diffuseColor.rgb*=1.+cuff*.21*sin(3210.*wrist)*(1.-smoothstep(.0006,.002,fwidth(wrist)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.246,.013,.008),tape*.77);
        diffuseColor.rgb+=vec3(.34,.303,.256)*piping*(.33+.67*stitch);
        `,
        )

      rig.bind(shader)
    }
  }
  root.visible = false
  let rearAge = 1,
    displayAge = 1,
    previous = -1
  return (renderer, race, chassis, driver, q, dt) => {
    root.visible = !!driver
    if (!driver) {
      rearAge = sideAge = displayAge = 1
      return
    }
    const c = race.me,
      id = race.model || 0,
      m = models[id]
    // Keep a single interior for the entire session, including the pit lane.
    road.visible = id === 0 && !!c.spa
    competition.visible = consolePanel.visible = !road.visible
    if (previous !== id) {
      hub.visible = detail.shiftStrip.visible = id !== 0
      coupe.wheel.visible = id === 0
      steering.position.y = id === 0 ? -0.216 : -0.185
      detail.binnacles.forEach((g, i) => {
        g.visible = i === id
      })
      accent.color.setHex(m.accent)
      detail.paint.color.setHex(m.color)
      rearAge = sideAge = displayAge = 1
      previous = id
    }
    detail.binnacles[0].visible = id === 0 && !road.visible
    const screenH = Math.tan((camera.fov * pi) / 360)
    root.rotation.set(driver.nod, driver.look, driver.lean, 'YXZ')
    root.position.set(driver.lateral, 0.003 + (c.heave - driver.heave) * 0.65, -driver.longitudinal)
    if (road.visible) mountCabin(root, camera, chassis, c)
    coupe.wheel.rotation.z = hub.rotation.z = driver.steer
    originalHands.visible = !road.visible
    fittedHands.visible = road.visible
    rig.update(driver.steer)
    root.updateWorldMatrix(true, false)
    rearAge += dt
    displayAge += dt
    monitor.position.x = Math.min(0, 0.605 * screenH * camera.aspect - 0.475)
    if (camera.aspect < 0.87) {
      monitor.position.x = -0.337
      monitor.position.y = 0.019
    } else monitor.position.y = road.visible ? -0.035 : 0

    monitor.visible = !road.visible
    trim.visible = road.visible
    touringMirror.position.set(0.337 + monitor.position.x, 0.223 + monitor.position.y, -0.638)
    light.update(root.matrixWorld, sunDir, renderer, q, dt, road.visible)
    wipe(race.time, race.wet && !race.drying)
    const clean = sectorOptics(c, id)
    reflectGlass(renderer, q, dt, sunDir, 1 - 0.75 * clean)
    if (!dt || displayAge >= 1 / 40) {
      displayAge = 0
      const val = rpm(c)
      if (road.visible) {
        syncCabin(c, race.time - race.lapStart)
        gauges(c, val, race.time - race.lapStart)
      } else if (id === 0) coupe.update(c, val, race.time - race.lapStart)
      else {
        lights.forEach((light, i) => {
          if (c.absActive && i < 4) light.color.setRGB(1.95, 0.53, 0.03)
          else if (c.tcActive && i >= 9) light.color.setRGB(0.04, 0.44, 2.1)
          else if (i < (val - 3300) / 355)
            light.color.setRGB(...(i < 7 ? [0.06, 2, 0.22] : i < 11 ? [2, 1.3, 0.015] : [3, 0.03, 0.004]))
          else light.color.setHex(0x172327)
        })
        detail.leds.forEach((lamp, i) => {
          const revs = c.reverse ? 0 : val
          if (race.pit.active) lamp.color.setRGB(0.02, 0.38, 1.7)
          else if (revs > 4050 + 190 * i)
            lamp.color.setRGB(...(i < 7 ? [0.06, 1.47, 0.31] : i < 11 ? [2.1, 1.15, 0.04] : [3, 0.04, 0.01]))
          else lamp.color.setHex(0x151b20)
        })
        dialFace(
          readout.image.getContext('2d'),
          c,
          race.time - race.lapStart,
          '#' + m.accent.toString(16).padStart(6, '0'),
        )
        readout.needsUpdate = true
      }
    }
    if ((sideDisplay.map === sideTarget.texture) !== !!q) {
      setMirror(!!q)
      sideAge = 1
    }
    sideAge += dt
    if (q > 0 && (!dt || sideAge >= 1 / (q === 2 ? 24 : 15))) {
      sideAge = 0
      mount.set(-1.128, 0.998 + c.heave, -0.435)
      sideEye.position.copy(mount.applyQuaternion(chassis.quaternion).add(chassis.position))
      sideEye.quaternion.copy(chassis.quaternion)
      sideEye.rotateY(pi - 0.229)
      sideEye.rotateX(-0.078)
      renderer.shadowMap.autoUpdate = false
      chassis.visible = true
      renderer.setRenderTarget(sideTarget)
      renderer.render(scene, sideEye)
      renderer.setRenderTarget(null)
      chassis.visible = false
      renderer.shadowMap.autoUpdate = true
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
    return root.matrix
  }
}
