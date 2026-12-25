import test from 'node:test'
import assert from 'node:assert/strict'
import { valley } from '../src/valley.js'
import { frame, length, setTrack } from '../src/race.js'
import { rows, step, x0, z0 } from '../src/valley-data.js'

test('The interpolated SPW mesh stays under both edges of the entire drivable Spa surface', () => {
  setTrack('spa')
  let inspected = 0
  for (let s = 0; s < length; s += 1) {
    const f = frame(s)
    for (const offset of [-9.5, -6.5, 0, 6.5, 9.5]) {
      const p = f.at(offset)
      const u = (p.x - x0) / step,
        v = (p.z - z0) / step
      const x = Math.floor(u),
        z = Math.floor(v)
      if (x < 0 || z < 0 || x >= rows[0].length - 1 || z >= rows.length - 1) continue
      const a = rows[z][x],
        b = rows[z][x + 1],
        c = rows[z + 1][x],
        d = rows[z + 1][x + 1]
      const du = u - x,
        dv = v - z
      const h = du + dv <= 1 ? a + (b - a) * du + (c - a) * dv : d + (c - d) * (1 - du) + (b - d) * (1 - dv)
      assert.ok(h * 0.1 < p.y - 1, 'Insufficient clearance at ' + s + ' m, ' + offset + ' m')
      inspected++
    }
  }
  assert.ok(inspected > 7000)
  const g = valley(null).geometry
  assert.ok(g.attributes.normal.array.every((n, i) => i % 3 !== 1 || n > 0))
  assert.equal(g.index.count, (rows.length - 1) * (rows[0].length - 1) * 6)
})
