import { spaHeight, spaBank, spaEscape, spaPaved } from './spa.js'
import { resetCorner } from './ride.js'
import { PitLane, PIT, station, apron, laneWall } from './pit.js'
import { createLine } from './line.js'
import { models } from './models.js'
import { layouts } from './layouts.js'
import { barrier, contact } from './contacts.js'
import { chassis, dynamics, suspension, along } from './dynamics.js'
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
export const circuits = [
  {
    id: 'spa',
    name: 'Spa-Francorchamps',
    country: 'Бельгия',
    turns: [242, 907, 2281, 2864, 3151, 3654, 4345, 4832, 6068, 6610],
    sectors: [
      [0, 'La Source'],
      [660, 'Eau Rouge'],
      [1030, 'Raidillon'],
      [1240, 'Kemmel'],
      [2140, 'Les Combes'],
      [2450, 'Malmedy'],
      [2690, 'Bruxelles'],
      [3010, 'Speaker’s Corner'],
      [3390, 'Pouhon'],
      [4100, 'Fagnes'],
      [4680, 'Stavelot'],
      [4960, 'Paul Frère'],
      [5600, 'Blanchimont'],
      [6360, 'Bus Stop'],
    ],
  },
  {
    id: 'monza',
    name: 'Monza',
    country: 'Италия',
    turns: [621, 1872, 2220, 2570, 3642, 4834],
    sectors: [
      [0, 'Rettifilo'],
      [785, 'Curva Grande'],
      [1580, 'Roggia'],
      [2090, 'Lesmo 1'],
      [2430, 'Lesmo 2'],
      [2870, 'Serraglio'],
      [3350, 'Ascari'],
      [4490, 'Parabolica'],
      [5110, 'Rettifilo'],
    ],
  },
  {
    id: 'spielberg',
    name: 'Red Bull Ring',
    country: 'Австрия',
    turns: [326, 1269, 2073, 2606, 2894, 3634, 3867],
    sectors: [
      [0, 'Niki Lauda'],
      [640, 'T2'],
      [1040, 'T3'],
      [1770, 'T4'],
      [2170, 'T5'],
      [2410, 'T6'],
      [2770, 'T7'],
      [3010, 'T8'],
      [3420, 'Jochen Rindt'],
      [3780, 'T10'],
    ],
  },
  {
    id: 'alpine',
    name: 'Alpine Ring',
    country: 'Швейцария',
    turns: [350, 640, 880, 1050, 1225, 1575, 1845, 2115, 2345, 2710],
    sectors: [],
  },
]
const alpine = new CatmullRomCurve3(
  points.map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
alpine.arcLengthDivisions = 4000
circuits.forEach((c) => {
  c.length = layouts[c.id]?.length ?? alpine.getLength()
  c.outline = layouts[c.id]?.points ?? alpine.getSpacedPoints(200).map((p) => p.toArray())
})
// Only one circuit is active. The renderer, tyre physics, timing and AI all use
// this same metre-spaced table, including negative start-grid distances.
const speedProfiles = new Map()
export let length, activeTrack
let path, N, bends
export function setTrack(id) {
  const track = circuits.find((c) => c.id === id) ?? circuits[0]
  if (track === activeTrack) return track
  speedProfiles.clear()
  activeTrack = track
  length = track.length
  N = Math.round(length)
  const real = layouts[track.id]
  const curve = real
    ? new CatmullRomCurve3(
        real.points.map((p, i) => {
          const point = new Vector3(...p)
          if (track.id === 'spa') point.y = spaHeight((i * length) / real.points.length)
          return point
        }),
        true,
      )
    : alpine
  if (real) curve.arcLengthDivisions = N * 2
  if (track.id === 'spa') {
    // Preserve the published lap distance after inserting the vertical profile.
    const ratio = length / curve.getLength()
    for (const v of curve.points) {
      v.x *= ratio
      v.z *= ratio
    }
    curve.updateArcLengths()
  }
  path = Array.from({ length: N }, (_, i) => {
    const t = i / N,
      p = curve.getPointAt(t),
      a = t * Math.PI * 2
    if (!real) p.y = 8 * Math.sin(a * 2) + 3 * Math.sin(a * 5) - 2 * Math.cos(a * 3)
    return p
  })
  bends = path.map((_, i) => {
    const a = frame((i * length) / N - 4),
      b = frame((i * length) / N + 4)
    return b.dir.dot(a.right) / 8
  })
  if (real) {
    margins = clearances()
    widths = [-1, 1].map((side) => {
      let profile = path.map((_, i) => widthAt(i, side))
      // Smooth both the approach and the exit to keep a continuous guard rail.
      for (let n = 0; n < 3; n++)
        profile = profile.map((w, i) => {
          let sum = 0
          for (let j = -13; j <= 13; j++) sum += profile[(i + j + N) % N]
          return Math.min(sum / 27, Math.max(0, clearance(i, side) - 10.6))
        })
      for (let i = 1; i < 2 * N; i++) profile[i % N] = Math.min(profile[i % N], profile[(i - 1) % N] + 0.18)
      for (let i = 2 * N - 1; i >= 0; i--)
        profile[i % N] = Math.min(profile[i % N], profile[(i + 1) % N] + 0.18)
      return profile
    })
  }
  return track
}
// Limit the space available to scenery by the nearest other section of
// the course. This keeps trees out of hairpins and the parallel straights.
let margins, widths
function clearances() {
  const both = []
  for (const side of [-1, 1]) {
    const values = []
    for (let i = 0; i < N; i += 4) {
      const f = frame((i * length) / N)
      let available = 60
      for (let j = 0; j < N; j += 4) {
        const delta = Math.abs(i - j)
        if (delta < 22 || N - delta < 22) continue
        const x = path[j].x - f.p.x,
          z = path[j].z - f.p.z
        const span = x * x + z * z
        if (span > 14400) continue
        const across = (x * f.right.x + z * f.right.z) * side
        if (across > 0.01) available = Math.min(available, span / (2 * across))
      }
      values.push(available)
    }
    both.push(values)
  }
  return both
}
export function clearance(s, side) {
  const v = margins[side < 0 ? 0 : 1],
    i = (wrap(s, length) * v.length) / length
  return Math.min(v[Math.floor(i) % v.length], v[Math.ceil(i) % v.length])
}
export function runoff(s, side) {
  if (activeTrack.id === 'alpine') return 0
  const v = widths[side < 0 ? 0 : 1],
    i = wrap(s, length),
    k = Math.floor(i) % N
  return v[k] + (v[(k + 1) % N] - v[k]) * (i - Math.floor(i))
}
function widthAt(s, side) {
  const distance = Math.min(wrap(s, length), wrap(-s, length))
  const outside = -side * (curvature(s - 16) + curvature(s) + curvature(s + 16))
  const width = clamp(2 + outside * 170, 0, 9) * clamp((distance - 135) / 68, 0, 1)
  return Math.min(
    Math.max(width, activeTrack.id === 'spa' ? spaEscape(s, side) : 0),
    Math.max(0, clearance(s, side) - 10.6),
  )
}
setTrack('alpine')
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
  const bank = activeTrack.id === 'spa' ? spaBank(wrap(s, length)) : 0
  return {
    p,
    dir,
    right,
    bank,
    yaw: Math.atan2(-dir.x, -dir.z),
    at: (x = 0, h = 0) =>
      p
        .clone()
        .addScaledVector(right, x)
        .add(new Vector3(0, h + clamp(x, -10, 10) * bank, 0)),
  }
}
export function curvature(s) {
  const i = (wrap(s, length) * N) / length,
    k = Math.floor(i) % N
  return bends[k] + (bends[(k + 1) % N] - bends[k]) * (i - Math.floor(i))
}
// A backwards braking pass carries the constraint of each bend into the
// preceding straight. Two laps cover the start/finish seam. Reuse this table
// for the opponents and HUD instead of searching ahead on every physics tick.
export function limit(s, grip = 11.6) {
  let speed = speedProfiles.get(grip)
  if (!speed) {
    const real = activeTrack.id !== 'alpine'
    const lateral = grip * (real ? 0.79 : 1)
    const twiceBraking = ((real ? 13 : 17) * length) / N
    speed = new Float32Array(N)
    let squared = 82 ** 2
    for (let j = 2 * N - 1; j >= 0; j--) {
      const i = j % N
      squared = Math.min(82 ** 2, squared + twiceBraking, lateral / (0.00001 + Math.abs(bends[i])))
      if (j < N) speed[i] = Math.sqrt(squared)
    }
    speedProfiles.set(grip, speed)
  }
  const t = (wrap(s, length) * N) / length,
    i = Math.floor(t) % N
  return speed[i] + (speed[(i + 1) % N] - speed[i]) * (t - Math.floor(t))
}
export class Race {
  constructor(laps, rivals, level, model = 0) {
    this.pit = new PitLane()
    this.ideal = createLine()
    this.model = model
    this.laps = laps
    this.level = level
    this.cars = Array.from({ length: rivals + 1 }, (_, i) => {
      const row = i ? rivals - i + 1 : 0
      return {
        i,
        s: -(rivals - row) * 7 - 5,
        x: row % 2 ? -2 : 2,
        grid: row % 2 ? -2 : 2,
        v: 0,
        dx: 0,
        slip: 0,
        steer: 0,
        brake: 0,
        lap: 1,
        model: i ? i % 3 : model,
        circuit: length,
        spa: activeTrack.id === 'spa',
        ...chassis(),
      }
    })
    this.me = this.cars[0]
    // Grid boxes face along the straight, which can differ slightly from
    // the interpolated centreline tangent at the timing seam.
    if (activeTrack.id !== 'alpine') {
      const here = frame(this.me.s),
        to = frame(125).p.sub(here.p)
      this.me.heading = here.yaw - Math.atan2(-to.x, -to.z)
    }
    this.setSurface(false)
    this.time = 0
    this.lapStart = 0
    this.splits = []
    this.impact = 0
  }
  get position() {
    return 1 + this.cars.slice(1).filter((c) => c.s > this.me.s).length
  }
  setSurface(wet, drying = false) {
    if (drying && !this.drying) this.dryStart = this.time || 0
    this.drying = !!wet && drying
    this.wet = !!wet
    for (const c of this.cars) {
      c.surfaceWet = this.wet
      if (!this.drying) c.dryTime = 0
      if (!wet) c.wet = 0
    }
    this.line?.update(this.me, this.time, true)
  }
  reset() {
    if (this.pit.active) return
    const m = this.me
    m.v = m.bodySpeed = m.brake = m.dx = m.steer = m.slip = 0
    m.x = 0
    const { wheels, damage, fuel, grime, coolant, distance, damageEnabled, dryTime, groove } = m
    Object.assign(m, chassis(), {
      wheels,
      damage,
      fuel,
      grime,
      coolant,
      distance,
      damageEnabled,
      dryTime,
      groove,
    })
    for (const w of wheels) {
      resetCorner(w)
      w.angle = w.rotation = w.slip = w.slipRatio = w.rimSpeed = w.spin = w.fx = w.fy = w.utilization = 0
    }
    this.impact = 0
  }
  traffic(c, dt, bend) {
    const skill = [0.81, 0.897, 0.978][this.level] - 0.009 * (c.i - 1)
    const damage = c.damageEnabled ? c.damage : null
    const engine = 1 - 0.68 * (damage?.engine || 0)
    const stability = 1 - 0.17 * (damage?.suspension || 0)
    let target =
      limit(c.s, 11.35) * skill * stability * (this.wet ? 1 - 0.09 * Math.exp(-c.dryTime / 105) : 1)
    // Keep the grid order on launch, then move toward the racing line when
    // the adjacent lane is clear. Leave space for cars alongside and lapped cars.
    const blend = clamp((this.time - 3) / 4, 0, 1)
    let lane = c.grid * (1 - blend) + this.ideal.offset(c.s + 6) * blend * 0.8
    for (const o of this.cars) {
      if (o === c) continue
      const gap = wrap(o.s - c.s + length * 0.5, length) - length * 0.5
      if (gap < -7 || gap > 42) continue
      const lateral = c.x - o.x
      if (gap < 15 && Math.abs(o.x - lane) < 2.65) {
        const direction = Math.abs(lateral) > 0.42 ? Math.sign(lateral) : o.x > 0 ? -1 : 1
        const pass = o.x + direction * 2.83
        if (Math.abs(pass) < 4.95) lane = pass
        else if (gap > 6) lane = o.x - direction * 2.83
        else lane = c.x
      }
      if (gap > 0 && Math.abs(lateral) < 2.25) {
        const free = Math.max(0, gap - 5.8)
        target = Math.min(target, Math.sqrt(Math.max(0, along(o)) ** 2 + free * 15))
      }
    }
    const spec = models[c.model]
    const acceleration =
      Math.min(10.3, (253 * spec.power) / Math.max(1, c.v)) - (spec.drag * c.v * c.v) / spec.mass
    const request = clamp(
      (target - c.v) * 3,
      -12,
      Math.max(0, acceleration) * engine * (0.915 + 0.05 * this.level),
    )
    c.brake = clamp(-request / 12, 0, 1)
    c.v = Math.max(0, c.v + request * dt)
    const lateral = clamp((lane - c.x) * 1.32, -3.9, 3.9) * Math.min(1, c.v * 0.2)
    c.dx += clamp(lateral - c.dx, -6.8 * dt, 6.8 * dt)
    c.dx = clamp(c.dx, -c.v * 0.5, c.v * 0.5)
    c.backward = false
    c.omega += (bend * c.v - c.omega) * -Math.expm1(-dt * 7)
  }
  step(dt, controls) {
    if (this.finished) return
    const damage = controls.damage !== false
    this.time += dt
    this.impact = Math.max(0, this.impact - dt * 3)
    for (const c of this.cars) {
      if (this.drying) {
        c.dryTime = this.time - this.dryStart
        c.groove = this.ideal.offset(c.s)
      }
      const bend = curvature(c.s),
        old = c.s
      const at = station(c.s, length)
      c.bank = activeTrack.id === 'spa' ? spaBank(wrap(c.s, length)) : 0
      c.paved = activeTrack.id === 'spa' && spaPaved(wrap(c.s, length))
      c.apron = apron(at)
      c.damageEnabled = damage
      if (c.i) {
        this.traffic(c, dt, bend)
      } else {
        const grade = frame(c.s).dir.y
        const pedals = this.pit.controls(c, at, bend, grade, dt, controls)
        const verticalCurve = (frame(c.s + 9).dir.y - frame(c.s - 9).dir.y) / 18
        if (c.spa && c.s >= 955 && c.s < 1285) c.leftWall = 9.42 + runoff(c.s, -1)
        dynamics(c, dt, pedals, bend, grade, verticalCurve)
      }
      suspension(c, dt, bend)
      c.x += dt * c.dx
      if (Math.abs(c.x) > 6.7) {
        const side = Math.sign(c.x)
        const extra = runoff(c.s, side)
        const slope = runoff(c.s + 0.5, side) - runoff(c.s - 0.5, side)
        const protectedLane = !c.i && this.pit.active && c.x > 9 && at >= PIT.fork && at <= PIT.endWall
        const rail = (s) => laneWall(s, 9.42 + runoff(s, 1))
        let delta
        if (c.apron && side > 0) {
          if (protectedLane) {
            delta = Math.max(barrier(c, 18, 0, damage), barrier(c, -9, 0, damage, -1))
          } else {
            const incline = at >= PIT.fork - 1 && at <= PIT.endWall + 1 ? 0 : rail(at + 0.5) - rail(at - 0.5)
            delta = barrier(c, rail(at), incline, damage)
          }
        } else delta = barrier(c, 9.42 + extra, slope, damage)
        if (!c.i) this.impact = Math.max(this.impact, clamp(delta / 8, 0, 1))
      }
      c.s += (dt * along(c)) / clamp(1 - c.x * bend, 0.45, 1.75)
      if (
        !c.i &&
        this.pit.active &&
        this.pit.phase !== 'exit' &&
        at >= PIT.box - 1 &&
        c.s > old + PIT.box - at
      ) {
        c.s = old + PIT.box - at
        c.v = c.dx = c.bodySpeed = 0
      }
      if (c.s >= length * c.lap && c.s > old) {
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
        const delta = contact(a, b, dz, dx, damage)
        if (!a.i) this.impact = Math.max(this.impact, clamp(delta / 8, 0, 1))
      }
  }
}
