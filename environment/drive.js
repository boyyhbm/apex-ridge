import { chassis, dynamics, along, velocity } from '../src/dynamics.js'
import { InputManager } from '../src/input.js'
import { start, end, finish, radius, width, grade, clamp } from './site.js'
export const dt = 1 / 120
export const prefs = {
  device: 'auto',
  assist: false,
  manual: false,
  autoClutch: true,
  tc: true,
  abs: true,
  stability: true,
  damage: false,
}
export function startCar(s = 0, d = 0) {
  return { ...chassis(), i: 0, model: 0, brake: 0, slip: 0, s, x: d, v: 0, dx: 0, travel: 0 }
}
export class Driver {
  controls = new InputManager()
  reset(s = 0, d = 0) {
    this.c = startCar(s, d)
    this.controls.reset()
    this.contact = ''
    return this.c
  }
  constructor() {
    this.reset()
  }
  park() {
    velocity(this.c, 0, 0)
    this.c.bodySpeed = this.c.omega = this.c.driveSpin = 0
    for (const w of this.c.wheels) w.rimSpeed = w.spin = 0
    this.controls.reset()
  }
  tick(pads, time = Infinity) {
    const c = this.c,
      u = this.controls.tick(prefs, c, dt, pads, time)
    const bend = c.s >= start && c.s < end ? 1 / radius : 0
    dynamics(c, dt, u, bend, grade(c.s), (grade(c.s + 2) - grade(c.s - 2)) * 0.25)
    const ds = (dt * along(c)) / clamp(1 - c.x * bend, 0.45, 1.75)
    c.s += ds
    c.x += dt * c.dx
    c.travel += ds
    c.off = clamp((Math.abs(c.x) - width(c.s)) * 0.8, 0, 1)
    this.contact = ''
    const margin = c.s < 7 ? 1.12 : c.s < 22 ? 3.9 : c.s < 66 ? width(c.s) - 0.2 : 8.42
    if (Math.abs(c.x) > margin || c.s < -2.6 || c.s > finish) {
      this.contact = c.s > finish ? 'Конец участка · R в бокс' : 'Граница · B назад или R в бокс'
      c.x = clamp(c.x, -margin, margin)
      c.s = clamp(c.s, -2.6, finish)
      velocity(c, 0, 0)
      c.omega = 0
      c.driveSpin = 0
    }
    return c
  }
}
