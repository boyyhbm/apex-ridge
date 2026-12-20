import { models } from './models.js'
import { chassis, dynamics, suspension } from './dynamics.js'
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
    .lerp(path[(k + 4) % N], i - Math.floor(i))
    .sub(path[(k + N - 3) % N].clone().lerp(path[(k + N - 2) % N], i - Math.floor(i)))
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
export function limit(s, grip = 11.6) {
  let v = 82
  for (let d = 0; d < 190; d += 8)
    v = Math.min(v, Math.sqrt(grip / (0.00001 + Math.abs(curvature(s + d))) + d * 17))
  return v
}
export class Race {
  constructor(laps, rivals, level, model = 0) {
    this.model = model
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
        model: i ? i % 3 : model,
        circuit: length,
        ...chassis(),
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
    Object.assign(m, chassis())
  }
  step(dt, controls) {
    if (this.finished) return
    this.time += dt
    this.impact = Math.max(0, this.impact - dt * 3)
    for (const c of this.cars) {
      const bend = curvature(c.s),
        old = c.s
      if (c.i) {
        const target = limit(c.s, 11.35) * ([0.68, 0.8, 0.92][this.level] - 0.017 * (c.i - 1))
        c.brake = clamp((c.v - target) * 0.8, 0, 1)
        c.v +=
          dt * clamp((target - c.v) * 2, -12, ([7.4, 8.5, 9.3][this.level] - 0.15 * c.i) * (1 - c.v / 90))
        let lane = (c.i % 2 ? -2.25 : 2.25) + Math.sin(c.s * 0.019 + c.i) * 0.65
        for (const o of this.cars)
          if (o !== c && o.s > c.s && o.s - c.s < 18 && Math.abs(o.x - lane) < 2) lane = o.x > 0 ? -2 : 2
        c.dx = clamp((lane - c.x) * 1.6, -3.6, 3.6) * Math.min(1, c.v * 0.2)
      } else {
        dynamics(c, dt, controls, bend, frame(c.s).dir.y)
      }
      suspension(c, dt, bend)
      c.x += dt * c.dx
      if (Math.abs(c.x) > 8.45) {
        c.x = Math.sign(c.x) * 8.43
        if (!c.i && Math.abs(c.dx) > 1) this.impact = 1
        c.v *= 1 - Math.min(0.38, Math.abs(c.dx) * 0.06)
        c.dx *= -0.28
        c.heading *= 0.16
        c.omega *= 0.22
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
          // Low restitution, with spec-dependent impulse response even when lapping.
          const massBack = models[back.model].mass,
            massFront = models[front.model].mass
          const impulse = (1.11 * Math.max(0, back.v - front.v)) / (massBack + massFront)
          back.v -= impulse * massFront
          front.v += impulse * massBack
          back.omega += clamp(impulse * massFront * dx * 0.027, -0.4, 0.4)
          front.omega -= clamp(impulse * massBack * dx * 0.027, -0.4, 0.4)
          back.s -= 4.5 - Math.abs(dz)
        } else {
          const push = (2.05 - Math.abs(dx)) * (dx < 0 ? -1 : 1) * 0.5
          a.x -= push
          b.x += push
          const normal = dx < 0 ? -1 : 1
          const ma = models[a.model].mass,
            mb = models[b.model].mass
          const impulse = (normal * 1.16 * Math.max(0, normal * (a.dx - b.dx))) / (ma + mb)
          a.dx -= impulse * mb
          b.dx += impulse * ma
          a.omega += impulse * mb * dz * 0.028
          b.omega -= impulse * ma * dz * 0.028
          if (!a.i && Math.abs(push) > 0.025) this.impact = 0.5
        }
      }
  }
}
