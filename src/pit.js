// Signed station in metres from the timing line, including the grid before lap one.
// The road mesh, tyres, barriers and pit assistant all use this same cross section.
export const PIT = {
  start: -224,
  fork: -118,
  box: -20,
  endWall: 82,
  end: 178,
  lane: 11.75,
  stall: 15.4,
  wall: 8.55,
  limit: 60 / 3.6,
}
export function station(s, length) {
  return s - length * Math.floor(s / length + 0.5)
}
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
export function ease(x, a, b) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const apron = (s) => s > PIT.start && s < PIT.end
export const width = (s) => ease(s, PIT.start, -152) * (1 - ease(s, 117, PIT.end))
export function laneWall(s, outside) {
  return s >= PIT.fork && s <= PIT.endWall ? PIT.wall : outside + (18 - outside) * width(s)
}
export function approach(s, start = -230, x = 3) {
  if (s < PIT.fork) return x + (PIT.lane - x) * ease(s, start, -120)
  const stop = ease(s, -62, -27) * (1 - ease(s, -14, 21))
  return PIT.lane + (PIT.stall - PIT.lane) * stop - (PIT.lane - 3.1) * ease(s, 86, 157)
}

export function estimate(car, plan) {
  const repair = plan.repair ? Object.values(car.damage).reduce((a, b) => a + b, 0) * 5 : 0
  const refuel = plan.fuel ? Math.max(0, 66 - car.fuel) / 3.2 : 0
  return Math.round((1.2 + Math.max(plan.tyres ? 5.4 : 0, refuel) + repair) * 10) / 10
}
export class PitLane {
  constructor() {
    this.plan = { tyres: true, fuel: true, repair: true }
    this.queued = false
    this.phase = 'track'
    this.stops = 0
    this.remaining = 0
    this.penalty = 0
  }
  get active() {
    return this.phase !== 'track'
  }
  request(plan) {
    if (this.active) return false
    this.plan = { ...plan }
    this.queued = true
    return true
  }
  enter(c, s) {
    this.start = Math.min(s, -125)
    this.offset = c.x
    this.queued = false
    this.phase = 'entry'
    this.penalty = 0
    c.reverse = false
  }
  startInside(c) {
    c.s = -110
    c.x = PIT.lane
    c.heading = 0
    this.enter(c, c.s)
    this.phase = 'lane'
  }
  finishService(c) {
    if (this.plan.tyres)
      for (const w of c.wheels) {
        w.temp = 78
        w.wear = 0
      }
    if (this.plan.fuel) c.fuel = 66
    if (this.plan.repair) {
      for (const key in c.damage) c.damage[key] = 0
      c.coolant = Math.min(88, c.coolant)
      c.grime = 0
    }
    this.stops++
    this.phase = 'exit'
  }
  // Feed steering and pedals through the normal drivetrain and tyre model.
  // Intervention starts only on a requested approach or a deliberate manual entry.
  controls(c, s, bend, grade, dt, input) {
    if (!this.active) {
      const manual = s >= -194 && s < PIT.fork && c.x >= 10.3
      const auto = this.queued && s >= -226 && s <= -205 && c.v <= 33.34
      if ((!auto && !manual) || c.backward || Math.cos(c.heading) < 0.85) return input
      this.enter(c, s)
    }
    // A spun car or a missed fork must never remain under pit control.
    if (
      (this.phase === 'entry' &&
        (s < PIT.start - 6 || Math.cos(c.heading) < 0.45 || (s >= PIT.fork && c.x < 9.5))) ||
      s >= 158
    ) {
      this.phase = 'track'
      return input
    }
    if (s >= PIT.fork && this.phase === 'entry') {
      this.phase = 'lane'
      if (c.v > PIT.limit + 0.3) this.penalty = 5
    }
    if (this.phase === 'lane' && s >= PIT.box - 0.26 && c.v < 0.65) {
      this.phase = 'service'
      this.duration = this.remaining = estimate(c, this.plan) + this.penalty
    }
    if (this.phase === 'service') {
      this.remaining = Math.max(0, this.remaining - dt)
      if (!this.remaining) this.finishService(c)
    }
    const v = c.v
    const target = (z) => approach(z, this.start, this.offset)
    const look = 3.4 + 0.415 * v
    const slope = target(s + 0.5) - target(s - 0.5)
    const tangent = Math.atan2(c.dx, Math.sqrt(Math.max(0, v * v - c.dx * c.dx)))
    const course = Math.atan2(target(s + look) - c.x, look)
    const error = Math.atan2(Math.sin(course - c.heading), Math.cos(course - c.heading))
    const k = bend + (2 * Math.sin(error)) / look
    const slip = Math.atan2(Math.sin(tangent - c.heading), Math.cos(tangent - c.heading))
    const correction = c.damageEnabled ? (c.damage.left - c.damage.right) * 0.013 : 0
    const rack =
      Math.atan(k * 2.6) +
      k * v * v * 0.00083 +
      slip * 0.18 -
      correction +
      clamp(slope - tangent, -0.2, 0.2) * 0.024
    let goal = PIT.limit - 0.32
    if (this.phase === 'entry')
      goal = Math.min(32, Math.sqrt(goal ** 2 + 2 * 4.25 * Math.max(0, PIT.fork - s - 9)))
    if (this.phase === 'lane') {
      const left = Math.max(0, PIT.box - s)
      goal = Math.min(goal, Math.sqrt(9.2 * left), left * 1.65 + 0.08)
    }
    if (this.phase === 'service') goal = 0
    if (s > 87) goal += Math.min(4, (s - 87) * 0.12)
    const demand = (goal - v) * 3.1 + grade * 9.81 + 0.45
    return {
      assist: false,
      direct: true,
      analog: true,
      steer: clamp(rack / 0.535, -1, 1),
      hand: false,
      manual: false,
      abs: true,
      tc: true,
      damage: input.damage,
      gas: goal ? clamp(demand / 7.9, 0, 1) : 0,
      brake: goal ? clamp(-demand / 12.3, 0, 1) : 1,
    }
  }
}
