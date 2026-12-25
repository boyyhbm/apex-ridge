import * as T from 'three'

// Stitching follows the oval section and the thumb bulges of the 992 wheel.
// A single opaque batch. No alpha mask or line primitives that change width
// with screen resolution. Each stitch crosses the inner seam.
export function steeringTrim(wheel, add, box, metal) {
  const thread = new T.MeshStandardMaterial({ color: 0x958777, roughness: 0.87 })
  const trim = new T.Group()
  wheel.add(trim)
  const point = (a, b) => {
    const pad = Math.exp(-((Math.sin(a) - 0.28) ** 2) / 0.022)
    const r = 0.166 + (0.0165 + 0.0045 * pad) * Math.cos(b) - 0.004 * pad
    return new T.Vector3(r * Math.cos(a), r * Math.sin(a), (0.02 + 0.003 * pad) * Math.sin(b))
  }
  const up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < 176; i++) {
    const a = (2 * Math.PI * i) / 176
    if (Math.abs(Math.sin(a)) < 0.2 || Math.sin(a) < -0.955) continue
    const l = point(a, 2.14),
      r = point(a + 0.033, 2.31)
    const stitch = new T.CylinderGeometry(0.00061, 0.00056, l.distanceTo(r), 5, 1, true)
    stitch.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, r.clone().sub(l).normalize()))
    add(trim, stitch, thread, ...l.lerp(r, 0.5).toArray())
  }
  // Slim rolled rim round the horn boss, satin bevels on paddle tabs.
  add(trim, new T.TorusGeometry(0.0426, 0.0011, 8, 84), metal, 0, 0, 0.033)
  for (const s of [-1, 1]) {
    box(trim, metal, s * 0.108, 0.057, -0.047, 0.031, 0.002, 0.008, 0.0009, 0, 0.32 * s, -0.15 * s)
    // Raised +/- legends on the paddle, just inside the rim.
    box(trim, thread, s * 0.107, 0.045, -0.042, 0.012, 0.002, 0.001, 0, 0, 0.32 * s, -0.15 * s)
    if (s > 0) box(trim, thread, s * 0.107, 0.045, -0.042, 0.002, 0.012, 0.001, 0, 0, 0.32 * s, -0.15 * s)
  }
  return trim
}

export function roadMirror(road, add, box, display, black, alloy) {
  const housing = new T.Group()
  road.add(housing)
  const screen = new T.Shape()
  screen.moveTo(-0.122, 0.017)
  screen.quadraticCurveTo(-0.122, 0.036, -0.104, 0.036)
  screen.lineTo(0.104, 0.036)
  screen.quadraticCurveTo(0.122, 0.036, 0.122, 0.017)
  screen.lineTo(0.119, -0.017)
  screen.quadraticCurveTo(0.118, -0.035, 0.1, -0.035)
  screen.lineTo(-0.1, -0.035)
  screen.quadraticCurveTo(-0.118, -0.035, -0.119, -0.017)
  screen.closePath()
  const pane = new T.ShapeGeometry(screen)
  const uv = pane.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + uv.getX(i) / 0.244, 0.5 + uv.getY(i) / 0.072)
  add(housing, pane, display, 0, 0, 0.001)
  for (const [scale, z, mat] of [
    [1.035, -0.006, alloy],
    [1.067, -0.01, black],
  ]) {
    const border = new T.ExtrudeGeometry(screen, {
      depth: 0.003,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 3,
    })
    add(housing, border.scale(scale, scale, 1), mat, 0, 0, z)
  }
  box(housing, black, 0, 0.059, -0.035, 0.044, 0.104, 0.047, 0.012, 0.45)
  box(housing, black, 0, 0.006, -0.023, 0.246, 0.067, 0.032, 0.015)
  return housing
}
