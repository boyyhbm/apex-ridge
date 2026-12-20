import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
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
  const paint = new T.MeshPhysicalMaterial({
    color,
    metalness: hero ? 0.69 : 0.53,
    roughness: 0.245,
    clearcoat: 1,
    clearcoatRoughness: 0.082,
    side: T.DoubleSide,
  })
  const glass = standard(0x101822, 0.82, 0.062)
  const black = standard(0x0c0e12, 0.24, 0.31)
  const rubber = standard(0x09090b, 0, 0.79)
  const metal = standard(0x818589, 0.84, 0.21)
  const dark = standard(0x25272a, 0.61, 0.27)
  const red = standard(0x770304, 0.3, 0.22)
  const led = new T.MeshBasicMaterial({ color: 0xff2314, toneMapped: false })
  const lamp = new T.MeshBasicMaterial({ color: 0xfffaf3 })
  const pieces = new Map()
  const wheels = []
  const carbon = standard(0x17181c, 0.43, 0.33)
  const inset = standard(0x060609, 0.14, 0.7)
  const brakeLED = new T.MeshBasicMaterial({ color: 0x660407 })
  const grille = standard(0x36363d, 0.43, 0.46)
  grille.map = texture((ctx, w, h) => {
    ctx.fillStyle = '#48484d'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#030305'
    for (let j = 0; j < 20; j++)
      for (let i = -1; i < 45; i++) {
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3
          ctx.lineTo(i * 12 + Math.cos(a) * 5.5 + (j % 2) * 6, j * 10 + Math.sin(a) * 5.5)
        }
        ctx.fill()
      }
  })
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
  // Tensor-product spline patches keep the painted highlights continuous between stations.
  function surface(m, grid) {
    const smooth = (line, n) =>
      new T.CatmullRomCurve3(
        line.map((p) => new V(...p)),
        false,
        'catmullrom',
        0.4,
      )
        .getPoints((line.length - 1) * n)
        .map((p) => p.toArray())
    const across = grid.map((row) => smooth(row, hero ? 4 : 2))
    const columns = across[0].map((_, i) =>
      smooth(
        across.map((row) => row[i]),
        hero ? 3 : 2,
      ),
    )
    grid = columns[0].map((_, i) => columns.map((col) => col[i]))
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
        [w * 0.997, 0.553, z],
        [w * 0.972, 0.477, z],
        [w * 0.958, 0.235, z],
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
      const pivot = new T.Group(),
        rotor = new T.Group()
      pivot.position.set(x + s * 0.018, 0.376, z)
      pivot.add(rotor)
      group.add(pivot)
      wheels.push({ pivot, rotor, z, s })
      // Tread, wheel rim and spokes spin around the hub. Calipers stay with the carrier.
      const tyre = new T.Mesh(new T.CylinderGeometry(0.376, 0.376, 0.3, hero ? 48 : 26), rubber)
      tyre.rotation.z = Math.PI / 2
      tyre.position.x = -s * 0.136
      rotor.add(tyre)
      const spokes = []
      const ring = (r, t, offset) => {
        const geo = new T.TorusGeometry(r, t, 6, hero ? 48 : 24)
        geo.rotateY(Math.PI / 2)
        geo.translate(offset * s, 0, 0)
        spokes.push(geo.toNonIndexed())
      }
      ring(0.284, 0.018, 0.02)
      ring(0.062, 0.014, 0.028)
      for (let j = 0; j < 10; j++)
        for (const branch of [-1, 1]) {
          const a = (2 * Math.PI * j) / 10 + branch * 0.085
          const part = new T.BoxGeometry(0.035, 0.236, 0.014)
          part.rotateX(a + branch * 0.11)
          part.translate(0.028 * s, 0.164 * Math.cos(a), 0.164 * Math.sin(a))
          spokes.push(part.toNonIndexed())
        }
      const rim = new T.Mesh(mergeGeometries(spokes), dark)
      rotor.add(rim)
      function hub(radius, depth, offset, mat) {
        const obj = new T.Mesh(new T.CylinderGeometry(radius, radius, depth, 32), mat)
        obj.rotation.z = Math.PI / 2
        obj.position.x = s * offset
        rotor.add(obj)
      }
      hub(0.24, 0.018, 0.019, metal)
      hub(0.044, 0.018, 0.054, red)
      const caliper = new T.Mesh(new T.BoxGeometry(0.034, 0.174, 0.071), red)
      caliper.position.set(s * 0.025, 0, 0.172)
      pivot.add(caliper)
      for (const obj of rotor.children) obj.receiveShadow = true
      pipe(
        black,
        0.031,
        Array.from({ length: 19 }, (_, j) => {
          const a = (j / 18) * 4.06 - 0.46
          return [x, 0.376 + 0.389 * Math.sin(a), z + 0.393 * Math.cos(a)]
        }),
      )
      pipe(
        paint,
        0.019,
        Array.from({ length: 15 }, (_, j) => {
          const a = (j / 14) * 3.75 - 0.3
          return [x, 0.376 + 0.405 * Math.sin(a), z + 0.408 * Math.cos(a)]
        }),
      )
    }
    for (let i = 0; i < 5; i++) {
      const z = -1.42 - 0.048 * i
      box(black, 0.419 * s, 0.696 - 0.009 * i, z, 0.3, 0.016, 0.038, 0.006, 0, 0.035 * s)
      box(black, 0.883 * s, 0.864 - 0.006 * i, z, 0.126, 0.017, 0.024, 0.004)
    }
    box(glass, 0.722 * s, 0.565, -2.093, 0.34, 0.088, 0.174, 0.058, 0.24, 0.23 * s)
    box(lamp, 0.722 * s, 0.573, -2.178, 0.319, 0.033, 0.066, 0.015, 0.24, 0.23 * s)
    box(black, 0.721 * s, 0.31, -2.258, 0.337, 0.207, 0.128, 0.045, 0, s * 0.14)
    box(inset, s * 0.845, 0.46, 2.211, 0.113, 0.296, 0.073, 0.035, -0.09, 0.38 * s, -s * 0.235)
    for (let j = 0; j < 4; j++)
      box(
        carbon,
        (0.821 + j * 0.012) * s,
        0.395 + 0.046 * j,
        2.244 - 0.004 * j,
        0.092,
        0.012,
        0.042,
        0.005,
        -0.32,
        0.37 * s,
        -s * 0.06,
      )
    box(black, 0.655 * s, 0.352, 2.279, 0.305, 0.066, 0.059, 0.025, 0, s * 0.175)
    box(grille, 0.629 * s, 0.257, 2.299, 0.368, 0.109, 0.024, 0.01, 0, s * 0.157)
    pipe(black, 0.005, [
      [0.942 * s, 0.649, 2.152],
      [0.978 * s, 0.686, 2.071],
      [1.025 * s, 0.712, 1.825],
      [1.06 * s, 0.79, 1.41],
    ])
    for (let j = 0; j < 5; j++)
      box(black, 0.914 * s, 0.855 + j * 0.012, 1.82 - 0.066 * j, 0.145, 0.022, 0.035, 0.01, 0, s * 0.15)
    // Door shut line and shaped side intake.
    pipe(black, 0.004, [
      [0.952 * s, 0.742, -0.79],
      [0.962 * s, 0.558, -0.76],
      [0.931 * s, 0.245, -0.71],
      [0.927 * s, 0.224, 0.461],
      [0.976 * s, 0.511, 0.686],
      [0.995 * s, 0.815, 0.784],
    ])
    box(black, 0.982 * s, 0.441, 0.755, 0.041, 0.309, 0.164, 0.02, -0.26, 0.1 * s)

    box(red, 0.646 * s, 0.365, 2.301, 0.277, 0.022, 0.025, 0.017, 0, s * 0.096)
    // Swan-neck wing mounts and end plates
    box(black, 0.581 * s, 1.044, 2.006, 0.045, 0.44, 0.135, 0.014, 0.29)
    box(dark, 0.581 * s, 1.05, 1.89, 0.033, 0.42, 0.053, 0, 0.75)
    box(black, 1.078 * s, 1.21, 2.08, 0.038, 0.224, 0.474, 0.018, 0.1)
    box(inset, s * 0.122, 0.237, 2.29, 0.251, 0.223, 0.118, 0.049)
    for (let j = 0; j < 3; j++)
      add(
        metal,
        new T.CylinderGeometry(0.011, 0.011, 0.023, 8),
        s * 0.598,
        1.175 - j * 0.127,
        2.056 - j * 0.035,
        0,
        0,
        Math.PI / 2,
      )
    for (const [m, r, z] of [
      [dark, 0.089, 2.315],
      [metal, 0.085, 2.323],
      [inset, 0.077, 2.324],
    ])
      add(m, new T.CylinderGeometry(r, r, 0.152, 24), s * 0.098, 0.237, z, Math.PI / 2)
  }
  surface(carbon, [
    [
      [-1.08, 1.254, 1.88],
      [-0.6, 1.249, 1.88],
      [0, 1.235, 1.89],
      [0.6, 1.249, 1.88],
      [1.08, 1.254, 1.88],
    ],
    [
      [-1.08, 1.273, 1.924],
      [-0.6, 1.263, 1.934],
      [0, 1.248, 1.96],
      [0.6, 1.263, 1.934],
      [1.08, 1.273, 1.924],
    ],
    [
      [-1.08, 1.253, 2.126],
      [-0.6, 1.24, 2.131],
      [0, 1.216, 2.15],
      [0.6, 1.24, 2.131],
      [1.08, 1.253, 2.126],
    ],
    [
      [-1.08, 1.286, 2.266],
      [-0.6, 1.273, 2.261],
      [0, 1.252, 2.27],
      [0.6, 1.273, 2.261],
      [1.08, 1.286, 2.266],
    ],
  ])
  pipe(black, 0.014, [
    [-1.08, 1.286, 2.266],
    [-0.6, 1.273, 2.261],
    [0, 1.252, 2.27],
    [0.6, 1.273, 2.261],
    [1.08, 1.286, 2.266],
  ])
  pipe(black, 0.013, [
    [-1.08, 1.254, 1.88],
    [0, 1.235, 1.89],
    [1.08, 1.254, 1.88],
  ])
  box(black, 0, 0.284, -2.29, 1.019, 0.233, 0.133, 0.05)
  box(black, 0, 0.132, -2.179, 1.966, 0.069, 0.439, 0.032)
  // Tapered haunches, recessed registration panel and diffuser.
  surface(
    paint,
    [
      [0.87, 2.188, 0, 0.91],
      [0.84, 2.237, 0, 0.965],
      [0.782, 2.231, 0.012, 0.982],
      [0.69, 2.223, 0.012, 0.985],
      [0.661, 2.251, 0.006, 0.996],
      [0.633, 2.284, 0.003, 1.003],
      [0.581, 2.298, 0.066, 1.005],
      [0.466, 2.301, 0.072, 0.999],
      [0.436, 2.306, 0.016, 0.995],
      [0.388, 2.306, 0.004, 0.985],
      [0.338, 2.274, 0, 0.967],
      [0.296, 2.227, 0.012, 0.94],
    ].map(([h, z, depth, w]) =>
      mirror([
        [0, h + 0.012, z - depth],
        [0.25, h + 0.012, z - depth],
        [0.306, h + 0.008, z - depth * 0.74],
        [0.356, h + 0.006, z - depth * 0.09],
        [0.46, h + 0.003, z - 0.003],
        [0.72, h - 0.008, z - 0.028],
        [0.815, h - 0.019, z - 0.071],
        [w * 0.935, h - 0.034, z - 0.112],
        [w * 0.987, h - 0.05, z - 0.19],
        [w, h - 0.057, 2.015],
      ]),
    ),
  )
  surface(
    carbon,
    [
      [0.341, 2.27],
      [0.31, 2.314],
      [0.147, 2.306],
      [0.096, 2.354],
    ].map(([h, z]) =>
      mirror([
        [0, h + 0.045, z],
        [0.225, h + 0.037, z],
        [0.36, h - 0.006, z],
        [0.743, h - 0.012, z - 0.046],
        [0.921, h - 0.013, z - 0.121],
        [0.96, h + 0.015, 2.016],
      ]),
    ),
  )
  for (let i = -5; i <= 5; i++)
    if (Math.abs(i) > 1) box(black, i * 0.171, 0.15, 2.212, 0.016, 0.154, 0.37, 0.006, -0.19)
  box(black, 0, 0.518, 2.223, 0.546, 0.156, 0.036, 0.014)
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
  add(plate, new T.PlaneGeometry(0.506, 0.124), 0, 0.518, 2.245)
  const strip = (y, z) => [
    [-0.967, y - 0.025, z - 0.118],
    [-0.914, y - 0.017, z - 0.029],
    [-0.71, y, z],
    [0, y + 0.013, z + 0.018],
    [0.71, y, z],
    [0.914, y - 0.017, z - 0.029],
    [0.967, y - 0.025, z - 0.118],
  ]
  pipe(black, 0.06, strip(0.741, 2.215))
  pipe(black, 0.004, strip(0.662, 2.253))
  for (const s of [-1, 1]) {
    pipe(red, 0.028, [
      [s * 0.612, 0.721, 2.262],
      [s * 0.827, 0.702, 2.244],
      [s * 0.957, 0.71, 2.16],
    ])
    for (let i = 0; i < 11; i++)
      box(
        brakeLED,
        s * (0.634 + i * 0.024),
        0.713 - i * 0.001,
        2.287 - i * i * 0.000236,
        0.012,
        0.024,
        0.012,
        0,
        0,
        s * 0.18,
        -s * 0.48,
      )
  }
  pipe(red, 0.046, strip(0.74, 2.24))
  pipe(led, 0.011, strip(0.751, 2.281))
  for (let i = 0; i < 5; i++) box(black, 0, 0.907 + i * 0.024, 1.682 - i * 0.063, 1.17, 0.029, 0.048, 0.01)
  for (const [m, g] of pieces) {
    const obj = new T.Mesh(mergeVertices(mergeGeometries(g)), m)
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
  group.update = (c, me) => {
    led.color.setRGB(c.brake > 0.1 ? 14 : 5.7, 0.045, 0.009)
    brakeLED.color.setRGB(c.brake > 0.1 ? 10 : 1.55, 0.006, 0.003)
    wheels.forEach(({ pivot, rotor, z, s }) => {
      pivot.visible = hero || Math.abs(c.s - me.s) < 48
      pivot.rotation.y = z < 0 ? -c.delta : 0
      rotor.rotation.x = c.wheelAngle
      pivot.position.y =
        0.376 + (Math.abs(c.x + s * 0.88) > 6.26 && Math.abs(c.x + s * 0.88) < 7.27 ? 0.049 : 0)
    })
    glowMat.opacity = c.brake > 0.1 ? 0.95 : 0.33
    body.rotation.z = c.roll
    body.rotation.x = c.pitch
    body.position.y = c.heave
  }
  group.coat = [paint, glass, carbon]
  return group
}
