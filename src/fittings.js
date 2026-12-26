import * as T from 'three'

// Sweep a padded brow across the tub. UVs follow the length of the profile,
// including the radiused passenger-side return and the raised instrument hood.
export function dashCap() {
  const profile = new T.CatmullRomCurve3(
    [
      [-1.144, -0.205],
      [-1.058, -0.16],
      [-0.96, -0.149],
      [-0.835, -0.146],
      [-0.68, -0.149],
      [-0.59, -0.154],
      [-0.554, -0.16],
      [-0.541, -0.171],
      [-0.54, -0.185],
      [-0.548, -0.193],
      [-0.605, -0.197],
    ].map(([z, y]) => new T.Vector3(0, y, z)),
  )
  const mesh = new T.PlaneGeometry(1, 1, 112, 40)
  const { position, uv } = mesh.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const p = profile.getPointAt(1 - v)
    const x = -0.592 + 1.771 * u
    const f = T.MathUtils.smoothstep(p.z, -1.032, -0.703)
    const hood = Math.exp(-((x / 0.208) ** 4))
    const corner = (x - 0.223) ** 2
    p.y += f * hood * 0.036 - 0.025 * corner
    p.z += f * (corner * 0.045 - 0.084 * hood - 0.01)
    position.setXYZ(i, x, p.y, p.z)
    uv.setXY(i, u * 1.35, v * 1.52)
  }
  mesh.computeVertexNormals()
  return mesh
}
export function fittings({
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
}) {
  const paint = matte(0xd0d5d9, 0.61, 0.255)
  const nickel = matte(0x98989b, 0.74, 0.34)
  const belt = matte(0x991718, 0.05, 0.79)
  const thread = matte(0x948677, 0.08, 0.72)
  const charcoal = matte(0x16191e, 0.12, 0.58)
  const pi = Math.PI
  function collar(parent, mat, r, t, x, y, z, rx = 0, ry = 0) {
    add(parent, new T.TorusGeometry(r, t, 8, 42), mat, x, y, z, rx, ry)
  }
  function screw(x, y, z, parent = root) {
    knob(parent, black, x, y, z, 0.005, 0.002)
    knob(parent, nickel, x, y, z + 0.001, 0.0035, 0.002)
    add(parent, new T.CylinderGeometry(0.0019, 0.0019, 0.0015, 6), black, x, y, z + 0.0016, pi / 2)
  }
  add(competition, dashCap(), fleece)
  box(root, carbon, 0.28, -0.298, -0.652, 1.71, 0.224, 0.17, 0.028, 0.132)
  // Recessed defroster louvers and the perimeter lip above each duct.
  for (const x of [-0.324, 0.394, 0.722]) {
    const y = -0.149 - 0.025 * (x - 0.223) ** 2
    box(competition, black, x, y, -0.854, 0.207, 0.008, 0.075, 0.004)
    box(competition, anodized, x, y + 0.002, -0.854, 0.199, 0.008, 0.07, 0.004)
    box(competition, black, x, y + 0.006, -0.854, 0.188, 0.003, 0.055, 0.001)
    for (let i = -9; i <= 9; i++)
      box(
        competition,
        charcoal,
        x + i * 0.0094,
        y + 0.008,
        -0.854,
        0.0027,
        0.005,
        0.057,
        0.0008,
        0,
        0.088,
        0.24,
      )
    box(competition, anodized, x, y + 0.009, -0.854, 0.192, 0.005, 0.003, 0.001)
  }
  // The seam follows the change of height and radius at the edges of the binnacle.
  const path = []
  for (let i = 0; i <= 124; i++) {
    const x = i * 0.012 - 0.507
    const rise = Math.exp(-((x / 0.208) ** 4)),
      d = (x - 0.223) ** 2
    const y = -0.174 + 0.036 * rise - 0.025 * d,
      z = -0.539 + 0.045 * d - 0.084 * rise - 0.01
    path.push([x, y, z])
    const slope = -(0.144 / 0.208) * (x / 0.208) ** 3 * rise - 0.05 * (x - 0.223)
    for (const dy of [-0.004, 0.003])
      box(competition, thread, x, y + dy, z + 0.00028, 0.0074, 0.00076, 0.0014, 0, 0, 0, slope)
  }
  pipe(competition, charcoal, 0.0016, path)
  for (const x of [-0.322, 0.638]) {
    const y = -0.246,
      z = -0.491
    knob(competition, carbon, x, y, z - 0.032, 0.058, 0.062)
    knob(competition, black, x, y, z, 0.048, 0.01)
    collar(competition, anodized, 0.048, 0.006, x, y, z + 0.003)
    collar(competition, nickel, 0.051, 0.0011, x, y, z + 0.006)
    for (let j = -3; j <= 3; j++) {
      const len = Math.sqrt(0.042 ** 2 - (0.011 * j) ** 2) * 2
      box(competition, charcoal, x, y + 0.011 * j, z + 0.008, len, 0.0028, 0.008, 0.00085, -0.423)
    }
    collar(competition, charcoal, 0.031, 0.0014, x, y, z + 0.012)
    box(competition, anodized, x, y, z + 0.014, 0.008, 0.079, 0.006, 0.001)
    box(competition, nickel, x, y, z + 0.018, 0.014, 0.006, 0.004, 0.001)
    for (let i = 0; i < 6; i++)
      screw(x + 0.056 * Math.cos((i * pi) / 3), y + 0.056 * Math.sin((i * pi) / 3), z - 0.0025, competition)
  }
  // Windscreen seal. The articulated blade follows the curved pane.
  pipe(root, black, 0.009, [
    [-0.538, -0.174, -0.99],
    [-0.31, -0.149, -1.071],
    [0.24, -0.143, -1.102],
    [0.75, -0.153, -1.088],
    [1.035, -0.173, -1.018],
  ])
  // Painted cage, harness attachment, wrapped signal cable, ties and fittings.
  pipe(competition, paint, 0.022, [
    [-0.47, -0.219, -0.962],
    [-0.445, -0.097, -0.892],
    [-0.402, 0.066, -0.713],
    [-0.36, 0.259, -0.474],
  ])
  pipe(competition, black, 0.0054, [
    [-0.446, -0.169, -0.941],
    [-0.418, -0.088, -0.858],
    [-0.383, 0.074, -0.689],
    [-0.34, 0.234, -0.483],
  ])
  for (let i = 0; i < 4; i++) {
    const t = i * 0.255
    const x = -0.455 + 0.101 * t,
      y = -0.133 + 0.402 * t,
      z = -0.932 + 0.47 * t
    for (const offset of [0, 0.013])
      collar(competition, black, 0.0264, 0.0037, x + 0.004, y + offset, z + offset, -0.718, 0.206)
    box(competition, anodized, x + 0.022, y, z, 0.011, 0.025, 0.009, 0.002, 0.81, -0.19)
  }
  // Release pull on the window net, with a webbing loop and stitched borders.
  box(competition, belt, -0.507, 0.046, -0.562, 0.016, 0.152, 0.036, 0.004, -0.284, 0)
  collar(competition, nickel, 0.018, 0.003, -0.508, 0.121, -0.578, 0, 1.24)
  for (const dz of [-0.013, 0.013])
    for (let j = 0; j < 15; j++)
      box(
        competition,
        thread,
        -0.4989,
        -0.024 + j * 0.0095,
        -0.542 - j * 0.00263 + dz,
        0.001,
        0.005,
        0.001,
        0,
        -0.284,
      )
  // Removable instrument hoods and vent mouldings on the common tub.
  const binnacles = Array.from({ length: 3 }, () => new T.Group())
  root.add(...binnacles)
  const [, touring, square] = binnacles
  for (const sign of [-1, 1]) {
    box(touring, carbon, sign * 0.109, -0.121, -0.69, 0.019, 0.084, 0.173, 0.006, 0.02, 0, sign * 0.29)
    box(touring, nickel, sign * 0.111, -0.108, -0.602, 0.005, 0.041, 0.002, 0.001, 0.02, 0, sign * 0.29)
    box(square, charcoal, sign * 0.109, -0.119, -0.729, 0.017, 0.065, 0.132, 0.007)
    box(square, carbon, 0.315 + sign * 0.044, -0.147, -0.687, 0.083, 0.01, 0.063, 0.003)
    for (let k = -2; k <= 2; k++)
      box(square, black, 0.315 + sign * 0.044, -0.14, -0.687 + k * 0.009, 0.076, 0.008, 0.004, 0.001, 0.33)
  }
  box(touring, carbon, 0, -0.081, -0.692, 0.207, 0.008, 0.165, 0.003, -0.04)
  box(square, fleece, 0, -0.089, -0.723, 0.235, 0.014, 0.135, 0.006, 0.13)
  box(square, black, 0, -0.09, -0.655, 0.215, 0.008, 0.004, 0.001)
  const shiftStrip = new T.Group()
  root.add(shiftStrip)
  // Shielded shift lamp strip.
  box(shiftStrip, black, 0, -0.112, -0.741, 0.191, 0.031, 0.052, 0.009, -0.16)
  box(shiftStrip, carbon, 0, -0.111, -0.716, 0.177, 0.024, 0.012, 0.005, -0.15)
  for (const s of [-1, 1]) screw(s * 0.079, -0.111, -0.709, shiftStrip)
  const leds = []
  for (let j = -7; j <= 7; j++) {
    const lamp = new T.MeshBasicMaterial({ color: 0x141b1d })
    leds.push(lamp)
    const x = j * 0.0097
    knob(shiftStrip, black, x, -0.111, -0.709, 0.0046, 0.003)
    knob(shiftStrip, lamp, x, -0.111, -0.706, 0.00335, 0.003)
  }
  // Radio lead from the electronics stack.
  const lead = []
  for (let i = 0; i <= 112; i++) {
    const t = i / 112,
      a = t * 24 * pi
    lead.push([
      0.236 + 0.038 * t + 0.008 * Math.sin(a),
      -0.19 - 0.195 * t,
      -0.486 + 0.115 * t + 0.009 * Math.cos(a),
    ])
  }
  pipe(competition, black, 0.0024, lead)
  knob(competition, nickel, 0.236, -0.188, -0.497, 0.011, 0.037)
  knob(competition, black, 0.236, -0.188, -0.478, 0.009, 0.013)
  // A fabric tag bolted beside the extinguisher isolator.
  box(competition, belt, -0.222, -0.221, -0.534, 0.032, 0.087, 0.006, 0.002, 0, 0.15, -0.13)
  screw(-0.219, -0.183, -0.529, competition)
  placard(competition, -0.222, -0.222, -0.53, 0.025, 0.058, (g, w, h) => {
    g.translate(w / 2, h / 2)
    g.rotate(-pi / 2 + 0.13)
    g.font = '900 263px Arial'
    g.fillStyle = '#ffedd2'
    g.textAlign = 'center'
    g.fillText('PULL', 0, 90)
  })
  return { paint, leds, binnacles, shiftStrip }
}
