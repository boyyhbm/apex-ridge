import * as T from 'three'
import { glazing } from '../../fidelity/optical.js'
// All layers share a metric reference frame. Reuse empty-floor irradiance when
// the car departs and cap stale glossy contributions from the old static probe.
export async function bay(scene, streams, lib, compact, room) {
  const [building, tools, maps] = await Promise.all([
    streams.load('shell.glb'),
    streams.load('../fidelity/service' + (compact ? '-lod' : '') + '.glb'),
    streams.finish(),
  ])
  const pivot = new T.Group(),
    group = new T.Group(),
    leaf = new T.Group()
  const cache = new Map()
  for (const obj of [building, tools]) {
    const gates = []
    obj.traverse((mesh) => {
      if (!mesh.isMesh) return
      const m = mesh.material
      if (m.name.startsWith('gate/')) gates.push(mesh)
      if (cache.has(m)) {
        mesh.material = cache.get(m)
        return
      }
      const part = m.clone()
      if (lib.surfaces[part.name] && !mesh.geometry.attributes.uv) throw Error(part.name + ' has no UVs')
      part.name = m.name.replace('gate/', '')
      const n = part.name
      if (n === 'industrial_wall_lamp_glass') {
        part.transmission = 0
        part.transparent = true
        part.opacity = 0.39
        part.depthWrite = false
      }
      if (['Opal', 'Task opal'].includes(n)) {
        part.emissive.setRGB(0.96, 0.982, 1)
        part.emissiveIntensity = n === 'Opal' ? 17.75 : 21.76
      }
      if (glazing[n]) lib.vehicleMaterial(part)
      else if (lib.surfaces[n]) lib.mapped(part, maps, null)
      else if (obj === tools) lib.fittings(part, maps)
      else if (n === 'Bed joint') {
        part.onBeforeCompile = (s) => {
          lib.world(s)
          s.uniforms.emptyLux = { value: maps.empty }
          s.fragmentShader =
            'uniform sampler2D emptyLux;\n' +
            s.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
      vec2 uvG=vec2((bayP.x+5.4)/10.8,(7.65-bayP.z)/11.88);
      outgoingLight=diffuseColor.rgb*(exp2(9.*texture2D(emptyLux,uvG).rgb)-1.)/8.;
      #include <opaque_fragment>`,
            )
        }
        part.customProgramCacheKey = () => 'grout'
      }
      if (!glazing[n]) {
        part.envMap = room
        part.envMapIntensity = 1.38
        part.envMapRotation.y = Math.PI / 2
      }
      cache.set(m, part)
      mesh.material = part
    })
    obj.traverse((mesh) => {
      if (mesh.isMesh) {
        mesh.castShadow = !mesh.material.transparent
        mesh.receiveShadow = true
      }
    })
    gates.forEach((o) => leaf.add(o))
  }
  // Lift then hinge under the roof, with no change of scene or camera.
  leaf.position.set(-4.48, -4.14, 0)
  pivot.add(leaf)
  pivot.position.set(4.48, 4.14, 0)
  group.add(building, tools, pivot)
  scene.add(group)
  return {
    group,
    door(f) {
      pivot.rotation.z = -f * Math.PI * 0.5
      pivot.position.y = 4.14 - 0.236 * f
    },
  }
}
