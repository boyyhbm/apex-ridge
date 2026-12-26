import * as T from 'three'
import { frame, runoff } from '../race.js'
import { structures } from '../sector-map.js'

// Keep the window sill clear at the high end. The front is horizontal,
// the retaining wall behind the fence follows a ten metre change of grade.
export function galleryPlan() {
  const [s0, s1, x0, x1] = structures.raidillon
  const base = 9.88
  const a = frame(s0).at(-x0, base)
  const b = frame(s1).at(-x1)
  b.y = a.y
  const span = b.clone().sub(a)
  const yaw = Math.atan2(-span.x, -span.z)
  const width = span.length() / 18
  // Ease the far bank into a shallow apron beyond the barrier. No change to
  // road, kerbs, bank angle, run-off width or the collision spline.
  function bench(s, x, height) {
    if (s <= 1036 || s >= 1226 || x >= -9.42) return height
    const outside = -x - 9.53 - runoff(s, -1)
    if (outside < -0.001) return height
    const u = Math.min(1, (s - 1036) / 22, (1226 - s) / 26)
    const grade = -0.08 + 0.045 * Math.max(0, outside)
    return height + u * u * (3 - 2 * u) * (Math.min(height, grade) - height)
  }
  return { a, b, base, yaw, width, bench, portals: 6 }
}

export function installGallery(group, model, textures) {
  const plan = galleryPlan()
  const { a, b, yaw, width } = plan
  model.updateMatrixWorld(true)
  const blank = new T.Object3D()
  model.traverse((o) => {
    if (!o.isMesh) return
    const mat = o.material.clone()
    const wall = mat.name === 'Retaining'
    const foundation = mat.name === 'Precast'
    if (foundation || wall) {
      mat.map = textures.concrete_wall_008_Diffuse
      mat.normalMap = textures.concrete_wall_008_nor_gl
      mat.normalScale.setScalar(0.32)
    }
    // Both the SPW mesh and the bank clear six portals. The seventh intersects SPW.
    const first = wall ? plan.portals : 0
    const end = wall || foundation ? 18 : plan.portals
    const bays = new T.InstancedMesh(o.geometry, mat, end - first)
    bays.name = 'Raidillon / ' + mat.name
    for (let i = first; i < end; i++) {
      blank.position.lerpVectors(a, b, (i + 0.5) / 18)
      blank.rotation.y = yaw
      blank.scale.z = width / 7.2
      blank.updateMatrix()
      bays.setMatrixAt(i - first, blank.matrix.clone().multiply(o.matrixWorld))
      const weight = foundation ? 0.72 : wall ? 0.65 : 0.39
      const tone = weight * (0.88 + 0.12 * Math.sin(i * 19))
      bays.setColorAt(i - first, new T.Color(tone, tone, tone))
    }
    bays.userData.sector = bays.userData.landmark = true
    bays.castShadow = bays.receiveShadow = true
    group.add(bays)
  })
  return plan
}
