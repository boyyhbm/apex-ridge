import { CatmullRomCurve3, Vector3 } from 'three'
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi))
export const wrap = (n, len) => ((n % len) + len) % len
const points = [
  [0, 0],
  [0, -215],
  [55, -340],
  [190, -395],
  [300, -330],
  [319, -211],
  [420, -162],
  [600, -195],
  [728, -94],
  [677, 56],
  [524, 165],
  [493, 270],
  [590, 390],
  [539, 465],
  [376, 454],
  [260, 356],
  [185, 336],
  [63, 375],
  [-53, 348],
  [-110, 254],
  [-29, 148],
]
const curve = new CatmullRomCurve3(
  points.map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
curve.arcLengthDivisions = 4000
export const length = curve.getLength()
const N = Math.round(length)
const path = Array.from({ length: N }, (_, i) => {
  const t = i / N,
    p = curve.getPointAt(t),
    a = t * Math.PI * 2
  p.y = 8 * Math.sin(a * 2) + 3 * Math.sin(a * 5) - 2 * Math.cos(a * 3)
  return p
})
export function frame(s) {
  const i = (wrap(s, length) * N) / length,
    k = Math.floor(i) % N
  const p = path[k].clone().lerp(path[(k + 1) % N], i - Math.floor(i))
  const dir = path[(k + 3) % N]
    .clone()
    .sub(path[(k + N - 3) % N])
    .normalize()
  const right = new Vector3(-dir.z, 0, dir.x).normalize()
  return {
    p,
    dir,
    right,
    yaw: Math.atan2(-dir.x, -dir.z),
    at: (x = 0, h = 0) =>
      p
        .clone()
        .addScaledVector(right, x)
        .add(new Vector3(0, h, 0)),
  }
}
const bends = path.map((_, i) => {
  const a = frame((i * length) / N - 4),
    b = frame((i * length) / N + 4)
  return b.dir.dot(a.right) / 8
})
export const curvature = (s) => bends[Math.floor((wrap(s, length) * N) / length) % N]
export function limit(s, grip = 14) {
  let v = 82
  for (let d = 0; d < 190; d += 8)
    v = Math.min(v, Math.sqrt(grip / (0.00001 + Math.abs(curvature(s + d))) + d * 19))
  return v
}
export const gear = (v) => 1 + [18, 29, 41, 54, 67].filter((i) => v > i).length
export const revs = (v) =>
  clamp((v - [0, 0, 10, 19, 29, 40, 52][gear(v)]) / [1, 18, 19, 22, 25, 27, 30][gear(v)], 0.13, 1)
export class Race {
  constructor(laps, rivals, level) {
    this.laps = laps
    this.level = level
    this.cars = Array.from({ length: rivals + 1 }, (_, i) => {
      const row = i ? rivals - i + 1 : 0
      return {
        i,
        s: -(rivals - row) * 7 - 5,
        x: row % 2 ? -2 : 2,
        v: 0,
        dx: 0,
        slip: 0,
        steer: 0,
        brake: 0,
        lap: 1,
      }
    })
    this.me = this.cars[0]
    this.time = 0
    this.lapStart = 0
    this.splits = []
    this.impact = 0
  }
  get position() {
    return 1 + this.cars.slice(1).filter((c) => c.s > this.me.s).length
  }
  reset() {
    const m = this.me
    m.v = m.dx = m.steer = m.slip = 0
    m.x = 0
  }
  step(dt, { gas, brake, steer, hand, analog, assist }) {
    if (this.finished) return
    this.time += dt
    this.impact = Math.max(0, this.impact - dt * 3)
    for (const c of this.cars) {
      const bend = curvature(c.s),
        old = c.s,
        off = Math.abs(c.x) > 6.35
      const grip = off ? 6 : 15.8
      if (c.i) {
        const target = limit(c.s, 13.7) * ([0.68, 0.83, 0.96][this.level] - 0.017 * (c.i - 1))
        c.brake = clamp((c.v - target) * 0.8, 0, 1)
        c.v +=
          dt * clamp((target - c.v) * 2, -12, ([7.4, 8.5, 9.3][this.level] - 0.15 * c.i) * (1 - c.v / 90))
        let lane = (c.i % 2 ? -2.25 : 2.25) + Math.sin(c.s * 0.019 + c.i) * 0.65
        for (const o of this.cars)
          if (o !== c && o.s > c.s && o.s - c.s < 18 && Math.abs(o.x - lane) < 2) lane = o.x > 0 ? -2 : 2
        c.dx = clamp((lane - c.x) * 1.6, -3.6, 3.6) * Math.min(1, c.v * 0.2)
      } else {
        c.steer += (steer - c.steer) * (1 - Math.exp(-dt * (analog ? 14 : steer ? 5 : 10)))
        c.brake = brake || +hand
        const drag = 0.0022 * c.v * c.v + 0.48 + (off ? c.v * 1.1 : 0)
        c.v = clamp(c.v + dt * (gas * (10.7 - 0.048 * c.v) - brake * 15 - drag - (hand ? 8 : 0)), 0, 82)
        // Motion in track coordinates. Remaining tyre grip limits lateral acceleration.
        const required = bend * c.v * c.v
        const available = grip * (hand ? 0.48 : 1) * (1 - 0.19 * brake)
        const input = c.steer * (analog ? 25 : 20) * Math.min(1, c.v / 8)
        const correction = assist
          ? required * 0.63 - clamp(c.x * 0.46, -2.3, 2.3) * (1 - Math.abs(c.steer))
          : 0
        const force = clamp(correction + input, -available, available)
        c.dx += (force - required - c.dx * (hand ? 0.88 : 2.45)) * dt
        c.dx = clamp(c.dx, -c.v * 0.65, c.v * 0.65)
        c.slip =
          clamp((Math.abs(correction + input) - available) / 12 + (hand ? 0.9 : 0), 0, 1) *
          Math.min(1, c.v * 0.06)
        c.v *= 1 - dt * c.slip * 0.14
      }
      c.x += dt * c.dx
      if (Math.abs(c.x) > 8.45) {
        c.x = Math.sign(c.x) * 8.43
        if (!c.i && Math.abs(c.dx) > 1) this.impact = 1
        c.v *= 1 - Math.min(0.38, Math.abs(c.dx) * 0.06)
        c.dx *= -0.36
      }
      c.s += (dt * Math.sqrt(Math.max(0, c.v * c.v - c.dx * c.dx))) / clamp(1 - c.x * bend, 0.78, 1.22)
      if (c.s >= length * c.lap) {
        if (!c.i) {
          const split = this.time - (dt * (c.s - length * c.lap)) / (c.s - old)
          this.splits.push(split - this.lapStart)
          this.lapStart = split
          if (c.lap === this.laps) this.finished = true
        }
        if (c.lap < this.laps || c.i) c.lap++
      }
    }
    for (const a of this.cars)
      for (const b of this.cars) {
        if (a.i >= b.i) continue
        const dz = wrap(b.s - a.s + length / 2, length) - length / 2,
          dx = b.x - a.x
        if (Math.abs(dz) >= 4.5 || Math.abs(dx) >= 2.05) continue
        if (Math.abs(dz) > 3.45 && Math.abs(dx) < 1.9) {
          const back = dz > 0 ? a : b,
            front = dz > 0 ? b : a
          if (!a.i && back.v - front.v > 1) this.impact = 0.85
          back.v = Math.min(back.v, Math.max(0, front.v - 0.8))
          back.s -= 4.5 - Math.abs(dz)
        } else {
          const push = (2.05 - Math.abs(dx)) * (dx < 0 ? -1 : 1) * 0.5
          a.x -= push
          b.x += push
          a.dx -= push * 5
          b.dx += push * 5
          if (!a.i && Math.abs(push) > 0.025) this.impact = 0.5
        }
      }
  }
}
