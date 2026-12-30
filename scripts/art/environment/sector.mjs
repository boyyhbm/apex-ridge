// Map and input invariants. Does not launch a server or modify game files.
import assert from 'node:assert/strict'
import { Driver, dt } from '../../../environment/drive.js'
import { views } from '../../../environment/cameras.js'
import { project, path, terrain, width, finish } from '../../../environment/site.js'
import { civil } from '../../../environment/geometry.js'
import { stands } from '../../../environment/stands.js'

assert.equal(views.length, 16)
for (const v of views) {
  assert.ok(v.s >= 0 && v.s <= finish && v.mm > 0)
  assert.ok([...v.aim, ...v.eye].every(Number.isFinite))
}
let max = -Infinity
for (let s = 0; s < finish; s += 0.2) {
  for (let f of [-1, -0.78, 0, 0.78, 1]) {
    const d = f * width(s)
    const [x, y, z] = path(s, d),
      [u, l] = project(x, z)
    assert.ok(Math.abs(s - u) < 1e-8 && Math.abs(d - l) < 1e-8)
    max = Math.max(max, terrain(x, z) - y)
  }
}
console.log('Maximum base height relative to pavement (m)', max)
assert.ok(max < 0)
const sets = civil()
for (const [mat, g] of Object.entries(sets)) {
  assert.ok(g.indices.length % 3 === 0 && g.indices.every((i) => i >= 0 && i * 3 < g.positions.length), mat)
  assert.ok(g.positions.every(Number.isFinite) && g.uv.every(Number.isFinite), mat)
}
const wood = stands()
for (const [name, i, x, y, z, h] of wood) {
  assert.ok(Number.isInteger(i) && h > 0 && [x, y, z, h].every(Number.isFinite))
  const [s, d] = project(x, z)
  if (s > 0 && s < finish) assert.ok(Math.abs(d) > width(s), name)
}
console.log('Route sections, planting and control poses checked')
for (const [station, heading, key, delta] of [
  [0, 0, 'KeyW', 1],
  [13, Math.PI, 'KeyW', -1],
  [20, 0, 'KeyB', -1],
  [267.5, 0, 'KeyW', 1],
]) {
  const a = new Driver(),
    c = a.reset(station)
  c.heading = heading
  a.controls.keyboard.enqueue(key, true, 0)
  for (let t = 0; t < 120; t++) {
    a.tick([], t * dt * 1000)
    assert.ok(
      [c.s, c.v, c.x, c.heave, c.pitch, c.roll, c.driveSpin, ...c.wheels.map((w) => w.rotation)].every(
        Number.isFinite,
      ),
    )
  }
  console.log(key, station, '=>', c.s, 'velocity', c.v, 'contact', a.contact)
  assert.ok((c.s - station) * delta > 0.25)
  if (station > 267) assert.ok(c.s === finish && c.v === 0 && a.contact)
  a.park()
  assert.ok(c.v === 0 && c.wheels.every((w) => !w.rimSpeed))
}
