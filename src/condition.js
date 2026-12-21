import { resetCorner } from './ride.js'
// Temperatures in °C, volumes in litres and damage / wear as fractions.
// Kept separate from pose so that recovering a car never repairs it.
const unit = (x) => Math.min(1, Math.max(0, x))
export function condition() {
  return {
    power: 0,
    fuel: 66,
    coolant: 83,
    distance: 0,
    wheels: Array.from({ length: 4 }, () =>
      resetCorner({
        temp: 74,
        wear: 0,
        brakeTemp: 175,
        fx: 0,
        fy: 0,
        slip: 0,
        angle: 0,
        rotation: 0,
        utilization: 0,
        rimSpeed: 0,
        slipRatio: 0,
      }),
    ),
    damage: { nose: 0, tail: 0, left: 0, right: 0, engine: 0, suspension: 0 },
    damageEnabled: true,
    grime: 0,
    absActive: false,
    tcActive: false,
  }
}
export function strike(c, zone, delta, enabled) {
  if (!enabled || delta < 1.6) return
  const d = c.damage
  // Normal change of velocity, not closing speed parallel to a barrier.
  const hit = unit(((delta - 1.6) / 17) ** 1.55)
  const side = zone === 'left' || zone === 'right'
  const engineEnd = c.model === 2 ? 'nose' : 'tail'
  d[zone] = unit(d[zone] + hit)
  d.suspension = unit(d.suspension + hit * (side ? 0.87 : 0.34))
  d.engine = unit(d.engine + hit * (zone === engineEnd ? 0.88 : side ? 0.23 : 0.39))
}
export function gripFactor(w) {
  const cold = unit((78 - w.temp) / 65),
    hot = unit((w.temp - 100) / 55)
  return (1 - 0.18 * cold ** 2 - 0.26 * hot ** 1.45) * (1 - 0.29 * w.wear ** 1.6)
}
export const brakeFactor = (w) => 1 - 0.44 * unit((w.brakeTemp - 665) / 330)
export function heatWheel(w, dt, v, braking, scrub, wet) {
  const air = 23
  const discLoss = (w.brakeTemp - air) * (0.011 + 0.00052 * v + 0.013 * wet)
  w.brakeTemp = Math.max(air, w.brakeTemp + dt * (braking / 4200 - discLoss))
  const conduction = (w.brakeTemp - w.temp) * 0.0019
  const cooling = (w.temp - air) * (0.002 + v * 0.00009 + wet * 0.0024)
  w.temp = Math.max(air, Math.min(190, w.temp + dt * (conduction + scrub / 10100 + v * 0.0031 - cooling)))
  w.wear = unit(w.wear + (dt * (scrub + v * 22) * (1 + unit((w.temp - 105) / 40) * 2)) / 1.35e7)
}
export function service(c, dt, power, off) {
  const damage = c.damageEnabled ? c.damage.nose : 0
  c.fuel = Math.max(0, c.fuel - dt * (0.00036 + Math.max(power, 0) * 1.02e-7))
  c.coolant += dt * ((85 + power * 0.000045 + damage * 39 - c.coolant) * 0.042 - 0.0013 * c.v)
  c.distance += c.v * dt
  c.grime = unit(c.grime + dt * c.v * (0.000012 + 0.0004 * off + 0.000024 * c.wet))
}
