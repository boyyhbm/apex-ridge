import test from 'node:test'
import assert from 'node:assert/strict'
import { setTrack, runoff, frame, Race } from '../src/race.js'
import { spaKerb, sectorDirt, sectorApron, outerBand } from '../src/spa.js'
import { kerb, roadHeight } from '../src/ride.js'
import { service } from '../src/raidillon.js'
import { crown } from '../src/ardennes.js'
import { pilot } from '../scripts/visual/pilot.mjs'
import * as sim from '../src/race.js'
test('Raidillon service lane stays outside collision rail and racing line', () => {
  setTrack('spa')
  for (let s = 640; s <= 1280; s++) {
    assert.ok(service(s) - 2 > runoff(s, 1) + 9.42)
    assert.ok(frame(s).at(service(s)).length() > 0)
  }
  assert.ok(runoff(990, -1) > 18)
})
test('Eau Rouge kerbs taper without leaving the suspension on an invisible ledge', () => {
  setTrack('spa')
  for (const [s, x] of [
    [755, 6.83],
    [755, -6.83],
    [918, 6.83],
    [998, -6.83],
  ]) {
    assert.equal(roadHeight(s, x, false, 0, 7004, true), 0)
  }
  for (const [s, x] of [
    [916, -6.83],
    [1024, 6.83],
    [1140, -6.83],
  ])
    assert.ok(Math.abs(roadHeight(s, x, false, 0, 7004, true) - kerb(x)) <= 0.052 * kerb(x))
  for (let s = 642; s <= 1278; s += 2)
    for (const side of [-1, 1]) {
      const mid = (spaKerb(s - 2, side) + spaKerb(s, side)) / 2
      assert.ok(Math.abs(mid - spaKerb(s - 1, side)) < 1e-8)
    }
  setTrack('monza')
  assert.ok(!new Race(1, 0, 1, 0).me.spa)
})
test('Forest layers remain within their own atlas cell and have finite unit normals', () => {
  for (const merged of [false, true])
    for (const i of [0, 1, 2, 3, 4]) {
      const g = crown(i, merged)
      assert.equal(g.index.count, merged ? 12 : 36)
      const { uv, normal } = g.attributes
      for (const value of uv.array) assert.ok(value > 0 && value < 1)
      for (let j = 0; j < normal.count; j++)
        assert.ok(Math.abs(1 - Math.hypot(normal.getX(j), normal.getY(j), normal.getZ(j))) < 1e-5)
    }
})
test('Hardware pilot reaches Raidillon from Endurance without wall contact', () => {
  setTrack('spa')
  const race = new Race(3, 0, 1, 0)
  const c = race.me
  Object.assign(c, { s: 690, x: -0.48, v: 53, ratio: 4, heading: 0 })
  for (const w of c.wheels) w.rimSpeed = c.v
  race.time = 5
  race.countdown = 0
  for (let i = 0; i < 1800 && c.s < 1210; i++) {
    race.step(1 / 120, pilot(sim, c))
    assert.equal(race.impact, 0)
  }
  assert.ok(c.s >= 1210)
})
test('The service side is grass while the opposite shoulder grades into gravel', () => {
  setTrack('spa')
  for (let s = 640; s < 1280; s++) {
    for (const side of [-1, 1]) assert.ok(sectorApron(s, side) < 9.42 + runoff(s, side))
  }
  assert.ok(sectorDirt(999, 8.35, 31) > 0.99)
  assert.ok(sectorDirt(999, -8.35, 31) < 0.13)
  const edge = outerBand(999, -1, 31)
  assert.equal(sectorDirt(999, -edge - 1, 31), 1)
  assert.equal(sectorDirt(999, -edge + 1, 31), 0.12)
})
test('The Endurance service lane has no hard lateral kink across two-metre samples', () => {
  setTrack('spa')
  for (let s = 642; s <= 1278; s += 2) {
    const second = service(s - 2) - 2 * service(s) + service(s + 2)
    assert.ok(Math.abs(second) < 0.05, 'Offending station ' + s)
    assert.ok(service(s) - 2 - (9.42 + runoff(s, 1)) >= 0.82 - 1e-8)
  }
})
