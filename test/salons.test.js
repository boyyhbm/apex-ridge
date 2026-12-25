import test from 'node:test'
import assert from 'node:assert/strict'
import { salons } from '../src/salons.js'

test('Eau Rouge hotel glazing sits in openings, with positive dimensions and stable batches', () => {
  const batches = new Map(),
    panels = []
  const record = (key, mat, x, y, z, w, h, d, shade = 1) => {
    if (batches.has(key)) assert.equal(mat, batches.get(key))
    batches.set(key, mat)
    assert.ok([x, y, z, w, h, d, shade].every(Number.isFinite))
    assert.ok(Math.min(w, h, d, shade) > 0)
    panels.push({ key, x, y, z, w, h, d })
  }
  salons(record, ...Array.from({ length: 7 }, () => ({})))
  const glass = panels.filter((p) => p.key === 'window')
  assert.equal(glass.length, 2 * ((6 + 5) * 3 + (7 + 5) * 2 + (13 + 5) * 2))
  const walls = panels.filter((p) => p.key === 'wall')
  // An opaque slab across the panes would fill the reveals again.
  for (const window of glass) {
    for (const wall of walls) {
      const overlaps =
        Math.abs(window.x - wall.x) < (window.w + wall.w) / 2 &&
        Math.abs(window.y - wall.y) < (window.h + wall.h) / 2 &&
        Math.abs(window.z - wall.z) < (window.d + wall.d) / 2
      assert.equal(overlaps, false)
    }
  }
  assert.ok(batches.size < 16)
})
