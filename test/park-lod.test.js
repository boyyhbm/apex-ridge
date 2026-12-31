import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera } from 'three'
import { vehicleLOD } from '../src/visual/vehicle.js'

function setup({ compact = false, missing = false, signal } = {}) {
  const requests = []
  const camera = new PerspectiveCamera(35, 16 / 9, 0.1, 2000)
  camera.position.z = 5
  const stream = {
    async load(file) {
      requests.push(file)
      if (missing && file === 'coupe.glb') throw new Error('unavailable')
      return new Group()
    },
    forget() {},
  }
  const car = vehicleLOD(stream, {}, compact, { progressive: true, signal })
  return { requests, camera, car }
}

test('direct entry into an exhibit selects the close mesh before the first fetch', async () => {
  for (const compact of [false, true]) {
    const { car, camera, requests } = setup({ compact })
    await car.init(camera, 1080, true)
    assert.deepEqual(requests, [compact ? 'game.glb' : 'coupe.glb'])
    assert.equal(car.root.userData.lod, compact ? 'game' : 'coupe')
    assert.equal(car.root.children.filter(x => x.visible).length, 1)
  }
})

test('the initial streaming budget follows projected size outside the buildings', async () => {
  const { car, camera, requests } = setup()
  camera.position.z = 85
  await car.init(camera, 1080)
  assert.deepEqual(requests, ['far.glb'])
  assert.equal(car.root.userData.lod, 'far')
})

test('an unavailable coupe falls back once and a cancelled park does not mount late geometry', async () => {
  const { car, camera, requests } = setup({ missing: true })
  await car.init(camera, 1080, true)
  assert.deepEqual(requests, ['coupe.glb', 'game.glb'])
  assert.equal(car.root.userData.lod, 'game')
  const controller = new AbortController()
  const pending = setup({ signal: controller.signal })
  const load = pending.car.init(camera, 1080, true)
  controller.abort()
  await load
  assert.equal(pending.car.root.children.length, 0)
})

test('a jump from the valley to the salon can recover if the hero mesh fails', async () => {
  const { car, camera, requests } = setup({ missing: true })
  camera.position.z = 85
  await car.init(camera, 1080)
  const rest = {
    heave: 0, pitch: 0, roll: 0, brake: 0,
    wheels: Array.from({ length: 4 }, () => ({ hub: 0, angle: 0, rotation: 0 })),
  }
  camera.position.z = 4
  car.update(rest, camera, 1080, true)
  await new Promise(resolve => setImmediate(resolve))
  car.update(rest, camera, 1080, true)
  assert.deepEqual(requests, ['far.glb', 'coupe.glb', 'game.glb'])
  assert.equal(car.root.userData.lod, 'game')
})
