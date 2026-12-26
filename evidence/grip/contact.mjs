// Orthogonal elliptical radius, in the wheel frame after wrist skinning.
// Only the 992 at Spa. No collision samples are used to drive the vehicle.
import { readFileSync } from 'node:fs'
import { Vector3, Matrix4, MathUtils } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { decodePart } from '../../src/car.js'
import { fit992 } from '../../src/grip.js'
const experiment = process.argv.includes('--trial')
const { driverArms, gripStep } = experiment
  ? await import('./experimental/driver-arm.js')
  : await import('../../src/driver-arm.js')

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await gltf.parseAsync(Uint8Array.from(readFileSync('assets/cockpit.glb')).buffer, '')
scene.updateMatrixWorld(true)
const mesh = fit992(decodePart(scene.getObjectByName('gloves'), 'cockpit.glb'))
const pos = mesh.attributes.position
const arm = driverArms()
const p = new Vector3(),
  q = new Vector3(),
  inv = new Matrix4()
const rows = []
for (let deg = -270; deg <= 270; deg++) {
  const turn = MathUtils.degToRad(deg)
  arm.update(turn, true)
  inv.makeRotationZ(-turn)
  const row = { deg }
  for (const side of [-1, 1]) {
    const name = side > 0 ? 'right' : 'left'
    const grip = arm.uniforms[name + 'Palm'].value
    const forearm = arm.uniforms[name + 'Cuff'].value
    let inside = 0,
      deepest = 1,
      n = 0
    for (let i = 0; i < pos.count; i++) {
      if (side * pos.getX(i) <= 0 || pos.getZ(i) > 0.075) continue
      n++
      p.fromBufferAttribute(pos, i)
      const f = MathUtils.smoothstep(p.z, 0.052, 0.13)
      const smooth = MathUtils.smoothstep
      const tip = smooth(p.y, 0.047, 0.057) * (1 - smooth(Math.hypot(p.x, p.y), 0.164, 0.185))
      p.z +=
        (arm.uniforms.thumbLift?.value.getComponent(side > 0 ? 1 : 0) || 0) *
        tip *
        smooth(p.z, 0.001, 0.009) *
        (1 - smooth(p.z, 0.024, 0.058))
      q.copy(p).applyMatrix4(forearm)
      p.applyMatrix4(grip).lerp(q, f).applyMatrix4(inv)
      const r = Math.hypot(p.x, p.y)
      const swell = Math.exp(-((p.y / r - 0.28) ** 2) / 0.022)
      const radius = Math.hypot(
        (r - 0.166 + 0.004 * swell) / (0.0165 + 0.0045 * swell),
        p.z / (0.02 + 0.003 * swell),
      )
      if (radius < 1) inside++
      deepest = Math.min(deepest, radius)
    }
    row[name] = {
      sampled: n,
      inside,
      minRadius: +deepest.toFixed(5),
      releasing: gripStep(turn, side).release > 0,
    }
  }
  rows.push(row)
}
console.log(JSON.stringify(rows, null, 2))
