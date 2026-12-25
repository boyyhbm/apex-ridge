import { frame, clamp } from './race.js'
import { models } from './models.js'

const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const blend = (a, b, t) => a + (b - a) * t
const motion = ['s', 'x', 'v', 'heading', 'heave', 'pitch', 'roll', 'delta', 'omega', 'ax', 'ay', 'dx']
// Draw between the last two 120 Hz physics ticks. The simulation always retains
// its exact state for the next tick, even on a 144 Hz display.
export function interpolator(sim) {
  const old = sim.cars.map((c) => ({ ...c }))
  const view = Object.create(sim)
  const oldRims = sim.me.wheels.map((w) => ({ ...w }))
  const rims = oldRims.map((w) => ({ ...w }))
  view.cars = sim.cars.map((c) => ({ ...c }))
  view.me = view.cars[0]
  return {
    save() {
      sim.cars.forEach((c, i) => Object.assign(old[i], c))
      sim.me.wheels.forEach((wheel, i) => Object.assign(oldRims[i], wheel))
    },
    sample(fraction) {
      sim.cars.forEach((c, i) => {
        const dst = Object.assign(view.cars[i], c)
        for (const field of motion) dst[field] = blend(old[i][field], c[field], fraction)
        dst.wheelAngle = old[i].wheelAngle + angle(c.wheelAngle - old[i].wheelAngle) * fraction
      })
      sim.me.wheels.forEach((w, i) => {
        const dst = Object.assign(rims[i], w)
        dst.hub = blend(oldRims[i].hub, w.hub, fraction)
        dst.angle = blend(oldRims[i].angle, w.angle, fraction)
        dst.rotation = oldRims[i].rotation + angle(w.rotation - oldRims[i].rotation) * fraction
      })
      view.me.wheels = rims
      return view
    },
  }
}

// Driver looks through the bend. All damping is in seconds and all angles
// use the shortest arc, including crossings of the world yaw seam.
export function driverView() {
  let pose
  return (race, dt) => {
    const c = race.me,
      here = frame(c.s),
      ahead = frame(c.s + 6 + Math.min(25, c.v * 0.56))
    const chassis = here.yaw - c.heading
    const glance =
      clamp(angle(ahead.yaw - chassis) * 0.25, -0.162, 0.162) *
      clamp(c.v * 0.1, 0, 1) *
      clamp(Math.cos(c.heading) * 1.5, 0, 1)
    const grade = Math.asin(here.dir.y)
    const target = {
      yaw: chassis + glance - clamp(c.omega * 0.041, -0.052, 0.052),
      pitch: blend(grade, Math.asin(ahead.dir.y), 0.24) + c.pitch * 0.43 - 0.041,
      roll: c.roll * 0.38,
      heave: c.heave * 0.78,
      lateral: clamp(c.ay * 0.00165, -0.028, 0.028),
      longitudinal: clamp(c.ax * 0.00125, -0.021, 0.021),
      steer: -c.delta * models[c.model].lock,
    }
    if (!pose || dt <= 0 || race.time < pose.time) pose = target
    else {
      for (const key in target) {
        if (key === 'steer' && c.directRack) {
          pose.steer = target.steer
          continue
        }
        const rate = key === 'steer' ? 42 : key === 'yaw' ? 24 : key === 'pitch' ? 18 : 12
        const diff = target[key] - pose[key]
        pose[key] += (key === 'yaw' ? angle(diff) : diff) * -Math.expm1(-dt * rate)
      }
    }
    pose.time = race.time
    pose.look = clamp(angle(chassis - pose.yaw), -0.215, 0.215)
    pose.nod = grade + c.pitch - pose.pitch - 0.041
    pose.lean = c.roll - pose.roll
    return pose
  }
}
