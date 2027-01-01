import { groves } from './canopy.js'
import { fleet } from './fleet.js'
import {sequence, sin, cos} from './fabric.js'

export function logistics(c) {
  const trees = [],
    vehicles = [],
    rand = sequence(1144)
  c.car = (w, x, z, a, y, role) => {
    vehicles.push({ role, p: w.world(x, z, y), a: w.angle + a })
    if (role !== 'heritage') w.spot(x, z, 4.9, 5.8, y + 0.018)
  }
  c.plant = (w, x, z, h, type, y = 0) => {
    const p = w.world(x, z, y)
    trees.push({ p, h, type, rotation: rand() * 6.28, shade: rand() })
    if (h === 6.6) w.spot(x, z, 2.8, 2.9, .189)
  }
  c.populate = () => {
    c.shadeStand(trees)
    const wind = { value: 0 }
    const updateGroves = groves(c, trees, wind)
    const cars = fleet(c, vehicles)
    c.life = (t, camera, night) => {
      wind.value = t
      const p = c.flags.attributes.position
      for (let i = 0; i < p.count; i++)
        p.setZ(
          i,
          p.getX(i) *
            0.146 *
            (sin(4.5 * t - p.getX(i) * 2.65 + p.getY(i) * 0.41) + 0.3 * cos(6 * t - p.getX(i))),
        )
      p.needsUpdate = true
      c.terrainTick(c.view)
      updateGroves(camera)
      cars(t, night)
    }
  }
}
