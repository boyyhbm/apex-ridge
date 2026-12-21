import * as T from 'three'
import { frame, wrap, length } from './race.js'

// Road-aligned chevrons. Keep the markings out of the rear display, paint
// reflections and shadow passes. The strip stays fixed in track coordinates.
export function guide(scene) {
  const count = 140,
    geom = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(count * 6 * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(count * 6 * 4), 4).setUsage(T.DynamicDrawUsage)
  geom.setAttribute('position', positions)
  geom.setAttribute('color', colors)
  const indices = []
  for (let i = 0; i < count * 6; i += 6)
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4, i + 3, i + 5, i + 4)
  geom.setIndex(indices)
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geom, material)
  mesh.layers.set(4)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  scene.add(mesh)
  const palette = { go: new T.Color(0x20ec93), lift: new T.Color(0xffbf22), brake: new T.Color(0xff2818) }
  return (race, cam) => {
    const { line, me } = race
    mesh.visible = !!line && !race.hideLine && !race.pit.active && cam !== 5
    if (!mesh.visible) return
    const spacing = length / Math.round(length / 1.53)
    const first = me.s - wrap(me.s, spacing) - spacing * 4
    for (let i = 0; i < count; i++) {
      const s = first + i * spacing,
        d = s - me.s
      const color = palette[line.cue(s, me.v, d)]
      const alpha = 0.72 * (1 - T.MathUtils.smoothstep(d, 117, 193))
      for (let k = 0; k < 6; k++) {
        const side = Math.floor(k / 2) - 1
        const at = s + (k % 2) * 1.12 + (side ? 0 : 0.32)
        const point = frame(at).at(line.offset(at) + side * 0.43, 0.031)
        const j = i * 6 + k
        positions.setXYZ(j, point.x, point.y, point.z)
        colors.setXYZW(j, color.r, color.g, color.b, alpha)
      }
    }
    positions.needsUpdate = colors.needsUpdate = true
  }
}
