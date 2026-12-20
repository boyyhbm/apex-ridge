import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const V = T.Vector3
export function texture(draw, w = 512, h = 128) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function haze(x, y = 1) {
  return texture(
    (g, w, h) => {
      g.translate(w / 2, h / 2)
      g.scale(w / 2, h / 2)
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      grad.addColorStop(0, 'white')
      grad.addColorStop(x, 'rgba(255,255,255,' + y + ')')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grad
      g.fillRect(-1, -1, 2, 2)
    },
    128,
    128,
  )
}
export function car(color, hero) {
  const group = new T.Group(),
    body = new T.Group()
  group.add(body)
  const standard = (color, metalness = 0.1, roughness = 0.34) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const paint = standard(color, 0.62, 0.16)
  const glass = standard(0x161e29, 0.69, 0.1)
  const black = standard(0x0c0e12, 0.24, 0.31)
  const rubber = standard(0x09090b, 0, 0.79)
  const metal = standard(0x818589, 0.84, 0.21)
  const dark = standard(0x25272a, 0.61, 0.27)
  const red = standard(0x770304, 0.3, 0.22)
  const led = new T.MeshBasicMaterial({ color: 0xff2314, toneMapped: false })
  const lamp = new T.MeshBasicMaterial({ color: 0xfffaf3 })
  const pieces = new Map()
  function add(m, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (geo.index) geo = geo.toNonIndexed()
    if (!m.map) geo.deleteAttribute('uv')
    geo.rotateX(rx)
    geo.rotateY(ry)
    geo.rotateZ(rz)
    geo.translate(x, y, z)
    if (!pieces.has(m)) pieces.set(m, [])
    pieces.get(m).push(geo)
  }
  function box(m, x, y, z, w, h, d, r = 0, ...rot) {
    add(m, r ? new RoundedBoxGeometry(w, h, d, hero ? 2 : 1, r) : new T.BoxGeometry(w, h, d), x, y, z, ...rot)
  }
  function pipe(m, r, pts) {
    add(m, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new V(...p))), hero ? 24 : 12, r, 6))
  }
  // Longitudinal stations: bumper, shoulder, centre hood/deck, half width.
  const stations = [
    [-2.32, 0.42, 0.43, 0.71],
    [-2.27, 0.5, 0.48, 0.89],
    [-2.14, 0.62, 0.54, 0.974],
    [-1.88, 0.75, 0.615, 1.005],
    [-1.46, 0.858, 0.69, 1.028],
    [-1.22, 0.846, 0.725, 1.008],
    [-0.96, 0.795, 0.752, 0.976],
    [-0.64, 0.77, 0.764, 0.95],
    [0, 0.802, 0.79, 0.946],
    [0.58, 0.85, 0.82, 0.989],
    [0.98, 0.917, 0.867, 1.048],
    [1.36, 0.94, 0.892, 1.064],
    [1.71, 0.922, 0.88, 1.052],
    [2.04, 0.869, 0.883, 1.013],
    [2.19, 0.816, 0.857, 0.948],
    [2.23, 0.794, 0.835, 0.86],
  ]
  function surface(m, grid) {
    const pos = [],
      idx = [],
      n = grid[0].length
    grid.forEach((row, i) =>
      row.forEach((p, j) => {
        pos.push(...p)
        const a = i * n + j
        if (i && j) idx.push(a - n - 1, a - 1, a, a - n - 1, a, a - n)
      }),
    )
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    add(m, g)
  }
  const mirror = (row) => [
    ...row
      .slice(1)
      .reverse()
      .map(([x, y, z]) => [-x, y, z]),
    ...row,
  ]
  surface(
    paint,
    stations.map(([z, h, c, w]) =>
      mirror([
        [0, c, z],
        [w * 0.48, c - 0.007, z],
        [w * 0.68, c + 0.01, z],
        [w * 0.82, h - 0.021, z],
        [w * 0.914, h, z],
        [w * 0.976, h - 0.036, z],
        [w, h - 0.105, z],
        [w * 0.99, 0.47, z],
        [w * 0.966, 0.215, z],
        [w * 0.92, 0.17, z],
      ]),
    ),
  )
  // Curved roof and wraparound glazing
  const cabin = [
    [-1.1, 0.739, 0.76, 0.778],
    [-0.85, 0.88, 0.764, 0.761],
    [-0.49, 1.104, 0.777, 0.704],
    [-0.23, 1.233, 0.789, 0.68],
    [-0.12, 1.267, 0.793, 0.664],
    [0.18, 1.306, 0.81, 0.657],
    [0.48, 1.293, 0.83, 0.66],
    [0.67, 1.26, 0.842, 0.671],
    [0.9, 1.19, 0.865, 0.695],
    [1.23, 1.065, 0.889, 0.717],
    [1.56, 0.95, 0.894, 0.704],
    [1.83, 0.87, 0.875, 0.67],
  ]
  const roof = cabin.map(([z, h, b, w]) =>
    mirror([
      [0, h, z],
      [w * 0.62, h - 0.012, z],
      [w * 0.91, h - 0.041, z],
      [w, h - 0.075, z],
    ]),
  )
  surface(glass, roof.slice(0, 5))
  surface(paint, roof.slice(4, 8))
  surface(glass, roof.slice(7))
  for (const s of [-1, 1]) {
    const side = cabin.map(([z, h, b, w]) => [
      [s * w, h - 0.075, z],
      [s * (w + 0.034), h - 0.102, z],
      [s * 0.843, b - 0.02, z],
      [s * 0.844, b - 0.069, z],
    ])
    surface(glass, side.slice(0, 9))
    surface(paint, side.slice(8))
    pipe(
      paint,
      0.036,
      side.map((a) => a[0]),
    )
    pipe(
      black,
      0.019,
      side.slice(0, 9).map((a) => a[2]),
    )
    pipe(black, 0.031, side[6].slice(0, 3))
    pipe(paint, 0.024, [
      [0.83 * s, 0.75, -0.56],
      [0.994 * s, 0.855, -0.62],
      [1.08 * s, 0.884, -0.61],
    ])
    box(black, 1.083 * s, 0.892, -0.62, 0.24, 0.113, 0.156, 0.051, 0, -s * 0.2)
    box(metal, 1.09 * s, 0.899, -0.545, 0.19, 0.068, 0.018, 0.009, 0, -s * 0.2)
    box(black, s * 0.967, 0.142, 0, 0.144, 0.097, 3.54, 0.032)
    box(black, s * 0.94, 0.675, 0.314, 0.03, 0.044, 0.21, 0.012)
    for (const z of [-1.415, 1.399]) {
      const x = (z > 0 ? 1.06 : 1.021) * s
      add(rubber, new T.CylinderGeometry(0.376, 0.376, 0.28, 32), x - s * 0.122, 0.376, z, 0, 0, Math.PI / 2)
      add(black, new T.CylinderGeometry(0.298, 0.298, 0.035, 32), x + s * 0.018, 0.376, z, 0, 0, Math.PI / 2)
      add(dark, new T.CylinderGeometry(0.242, 0.242, 0.046, 28), x + s * 0.018, 0.376, z, 0, 0, Math.PI / 2)
      add(metal, new T.TorusGeometry(0.288, 0.012, 6, 36), x + s * 0.044, 0.376, z, 0, Math.PI / 2)
      box(red, x + s * 0.05, 0.37, z + 0.172, 0.027, 0.221, 0.08, 0.01)
      for (let j = 0; j < 12; j++) {
        const a = (2 * Math.PI * j) / 12
        box(
          black,
          x + s * 0.061,
          0.376 + 0.15 * Math.cos(a),
          z + 0.15 * Math.sin(a),
          0.04,
          0.273,
          0.024,
          0,
          a + 0.13,
        )
      }
      add(metal, new T.CylinderGeometry(0.057, 0.057, 0.044, 16), x + s * 0.08, 0.376, z, 0, 0, Math.PI / 2)
      pipe(
        paint,
        0.025,
        Array.from({ length: 15 }, (_, j) => {
          const a = (j / 14) * 3.75 - 0.3
          return [x, 0.376 + 0.405 * Math.sin(a), z + 0.408 * Math.cos(a)]
        }),
      )
    }
    box(glass, 0.722 * s, 0.571, -2.134, 0.364, 0.127, 0.225, 0.058, 0.24, 0.23 * s)
    box(lamp, 0.722 * s, 0.6, -2.214, 0.319, 0.033, 0.066, 0.015, 0.24, 0.23 * s)
    box(black, 0.721 * s, 0.31, -2.258, 0.337, 0.207, 0.128, 0.045, 0, s * 0.14)
    box(black, 0.832 * s, 0.448, 2.242, 0.119, 0.29, 0.097, 0.035, -0.1, s * 0.25, -s * 0.21)
    box(red, 0.646 * s, 0.365, 2.273, 0.322, 0.038, 0.045, 0.017, 0, s * 0.096)
    // Swan-neck wing mounts and end plates
    box(black, 0.581 * s, 1.044, 2.006, 0.052, 0.44, 0.173, 0.014, 0.29)
    box(dark, 0.581 * s, 1.05, 1.89, 0.033, 0.42, 0.053, 0, 0.75)
    box(black, 1.078 * s, 1.21, 2.08, 0.038, 0.224, 0.474, 0.018, 0.1)
    box(black, s * 0.134, 0.257, 2.293, 0.268, 0.256, 0.14, 0.07)
    for (const [m, r, z] of [
      [metal, 0.096, 2.323],
      [rubber, 0.082, 2.336],
    ])
      add(m, new T.CylinderGeometry(r, r, 0.152, 24), s * 0.114, 0.257, z, Math.PI / 2)
  }
  box(black, 0, 1.25, 2.079, 2.166, 0.054, 0.352, 0.024, -0.115)
  box(black, 0, 1.283, 2.251, 2.155, 0.044, 0.042, 0.015, -0.22)
  box(black, 0, 0.284, -2.29, 1.019, 0.233, 0.133, 0.05)
  box(black, 0, 0.132, -2.179, 1.966, 0.069, 0.439, 0.032)
  box(paint, 0, 0.478, 2.101, 1.925, 0.552, 0.33, 0.15)
  box(paint, 0, 0.791, 2.097, 1.903, 0.141, 0.294, 0.064)
  box(black, 0, 0.204, 2.123, 1.88, 0.278, 0.405, 0.076)
  for (let i = -5; i <= 5; i++)
    if (Math.abs(i) > 1) box(black, i * 0.177, 0.151, 2.238, 0.029, 0.194, 0.372, 0.008, -0.13)
  box(black, 0, 0.514, 2.264, 0.593, 0.158, 0.044, 0.021)
  const plate = new T.MeshBasicMaterial({
    map: texture((g, w, h) => {
      g.fillStyle = '#14161b'
      g.fillRect(0, 0, w, h)
      g.fillStyle = 'white'
      g.font = '800 italic 72px sans-serif'
      g.textAlign = 'center'
      g.fillText('APEX  GT', 256, 91)
    }),
  })
  add(plate, new T.PlaneGeometry(0.534, 0.134), 0, 0.511, 2.292)
  const strip = (y, z) => [
    [-0.967, y - 0.025, z - 0.118],
    [-0.914, y - 0.017, z - 0.029],
    [-0.71, y, z],
    [0, y + 0.013, z + 0.018],
    [0.71, y, z],
    [0.914, y - 0.017, z - 0.029],
    [0.967, y - 0.025, z - 0.118],
  ]
  pipe(black, 0.064, strip(0.733, 2.214))
  pipe(red, 0.046, strip(0.74, 2.24))
  pipe(led, 0.018, strip(0.745, 2.275))
  for (let i = 0; i < 5; i++) box(black, 0, 0.907 + i * 0.024, 1.682 - i * 0.063, 1.17, 0.029, 0.048, 0.01)
  for (const [m, g] of pieces) {
    const obj = new T.Mesh(mergeGeometries(g), m)
    obj.castShadow = true
    obj.receiveShadow = true
    body.add(obj)
    g.forEach((geo) => geo.dispose())
  }
  const glowMat = new T.SpriteMaterial({
    map: haze(0.16, 0.55),
    blending: T.AdditiveBlending,
    color: 0xff1605,
    depthWrite: false,
    opacity: 0.43,
  })
  for (const x of [-0.68, 0, 0.68]) {
    const glow = new T.Sprite(glowMat)
    glow.position.set(x, 0.748, 2.345)
    glow.scale.set(1.37, 0.28, 1)
    body.add(glow)
  }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.64, 6.81),
    new T.MeshBasicMaterial({
      map: haze(0.57, 0.96),
      color: 0x03010a,
      opacity: 0.97,
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.024
  group.add(shadow)
  group.update = (c) => {
    led.color.set(c.brake > 0.1 ? 0xffaf8a : 0xff2518)
    glowMat.opacity = c.brake > 0.1 ? 0.95 : 0.33
    body.rotation.z = -c.steer * Math.min(0.039, c.v * 0.002)
    body.rotation.x = -c.brake * 0.023
  }
  return group
}
