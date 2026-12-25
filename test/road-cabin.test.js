import test from 'node:test'
import assert from 'node:assert/strict'
import { tub } from '../src/tub.js'
import { Group, Vector3, Raycaster, Mesh, MeshBasicMaterial, DoubleSide } from 'three'
import { sideTrim, binnacleCover } from '../src/road-cabin.js'

test('C4S trim has finite unit normals and leaves the road and instruments visible', () => {
  const shells = [sideTrim(-1), sideTrim(1), binnacleCover()]
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const surfaces = shells.map((geo) => new Mesh(geo, mat))
  const n = new Vector3()
  for (const {
    attributes: { normal, position },
  } of shells) {
    for (let i = 0; i < normal.count; i++) {
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
      assert.ok(n.fromBufferAttribute(position, i).z < -0.1)
    }
  }
  const eye = new Vector3()
  for (const [x, y, z] of [
    [0, 0, -1],
    [-0.34, 0.04, -1],
    [0.34, 0.04, -1],
    [0, -0.151, -0.575],
    [0, -0.128, -0.579],
    [-0.187, -0.14, -0.587],
    [0.187, -0.14, -0.587],
  ]) {
    const ray = new Vector3(x, y, z)
    const limit = ray.length()
    const hits = new Raycaster(eye, ray.normalize(), 0, limit).intersectObjects(surfaces)
    assert.equal(hits.length, 0, 'Cabin blocks sightline to ' + [x, y, z])
  }
})

test('The Spa C4S uses the unbraced rear window, other sessions restore their own tub', () => {
  const body = new Group()
  const apply = tub(0, body)
  const [shell] = body.children
  const raceShell = shell.geometry
  const ray = new Raycaster(new Vector3(0, 0.932, 1.21), new Vector3(0, 0, -1), 0, 0.73)
  const c = { spa: false, roll: 0, delta: 0 }
  apply(c, 12)
  assert.ok(ray.intersectObject(shell).length > 0)
  apply({ ...c, spa: true }, 12)
  assert.notEqual(shell.geometry, raceShell)
  assert.equal(ray.intersectObject(shell).length, 0)
  apply(c, 12)
  assert.equal(shell.geometry, raceShell)
})
