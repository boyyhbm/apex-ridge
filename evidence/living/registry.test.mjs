import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { park, period, quality, overview } from '../../living/registry.js'
import { place } from '../../living/scene.js'
import * as T from 'three'
import { padStyle } from '../../living/ui.js'

test('Wireless controller names distinguish Xbox, PlayStation and third-party layouts', () => {
  for (const id of [
    'Xbox Wireless Controller',
    'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
    '8BitDo Ultimate Wireless Controller',
    'Generic gamepad',
  ]) {
    assert.equal(padStyle(id), 'pad', id)
  }
  for (const id of [
    'DualSense Wireless Controller',
    'Sony Interactive Entertainment',
    'Wireless Controller (Vendor: 054c Product: 09cc)',
    'DUALSHOCK 4',
    'Wireless Controller',
  ]) {
    assert.equal(padStyle(id), 'ps', id)
  }
})

test('Each park venue has a live route, camera pair and volume', () => {
  assert.equal(park.length, new Set(park.map((x) => x.id)).size)
  assert.deepEqual(
    new Set(park.map((x) => x.destination)),
    new Set(['drive', 'studio', 'online', 'cars', 'circuits', 'settings']),
  )
  assert.equal(new Set(park.map((x) => x.animation)).size, park.length)
  for (const s of park) {
    assert.ok(s.bounds.every((n) => n > 0))
    assert.ok(s.materials.length && s.geometry && s.sound && s.availability)
    assert.ok(s.lod[0] < s.lod[1])
    for (const camera of [s.camera, s.entry]) {
      assert.equal(camera.length, 6)
      assert.ok(camera.every(Number.isFinite) && camera[3] > 0)
    }
  }
})
test('Overview marker anchors remain in front of camera at desktop and landscape TV aspect ratios', () => {
  const cam = new T.PerspectiveCamera(32, 1, 0.45, 2350)
  for (const [w, h] of [
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [3440, 1440],
    [1194, 834],
  ]) {
    place(cam, overview, w, h)
    for (const s of park) {
      const xy = new T.Vector3(...s.anchor).project(cam)
      assert.ok(Math.max(Math.abs(xy.x), Math.abs(xy.y)) < 1 && xy.z < 1, s.id)
    }
  }
})
test('Saved quality indices stay stable and Cinematic raises the ceiling', () => {
  assert.deepEqual(quality.map(q=>q.label), ['Low','Medium','High','Ultra','Cinematic'])
  for (const k of ['height','shadow','trees','density'])
    for (let i=1;i<quality.length;i++) assert.ok(quality[i][k] > quality[i-1][k], k)
})
test('Local time boundaries and manual light presets', () => {
  for (let i = 0; i < 4; i++) assert.equal(period(i, 1), i)
  assert.deepEqual(
    [0, 5, 6, 9, 10, 16, 17, 20, 21, 23].map((h) => period(4, h)),
    [3, 3, 0, 0, 1, 1, 2, 2, 3, 3],
  )
})
test('Baked fleet has three indexed surfaces and no truncated streams', () => {
  const data = readFileSync(new URL('../../living/media/fleet.bin', import.meta.url))
  let off = 0
  for (let car = 0; car < 3; car++) {
    const n = data.readUInt32LE(off),
      count = data.readUInt32LE(off + 4)
    assert.ok(n > 0 && n < 65536 && count % 3 === 0)
    off += 8 + n * 8
    for (let i = 0; i < count; i++) assert.ok(data.readUInt16LE(off + i * 2) < n)
    off += count * 2
  }
  assert.equal(off, data.length)
})
