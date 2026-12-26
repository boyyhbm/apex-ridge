import * as T from 'three'

// Integrated over the 2048 x 1024 Radiance map. Split at scene-linear 5 to
// avoid counting the solar disc both in the PMREM and in the shadow key.
export function daylight(scene, sky, shadowSize = 3072) {
  const scale = 2.13
  const data = sky.image.data
  // Pure Sky mirrors the upper hemisphere. Substitute a ground radiance
  // estimate below the horizon to avoid lighting the underbody from the sky.
  for (let i = data.length / 2; i < data.length; i += 4) {
    for (let k = 0; k < 3; k++) data[i + k] = T.DataUtils.toHalfFloat([0.057, 0.059, 0.046][k])
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.min(data[i], T.DataUtils.toHalfFloat(5))
  sky.mapping = T.EquirectangularReflectionMapping
  sky.needsUpdate = true
  scene.background = scene.environment = sky
  scene.backgroundIntensity = scene.environmentIntensity = scale
  const azimuth = -0.43
  const turn = 2 * Math.PI * (1228.5 / 2048 - 0.5) - azimuth
  scene.environmentRotation.y = scene.backgroundRotation.y = turn
  scene.fog = new T.FogExp2(0xc5d5e0, 0.00149)
  const elevation = Math.PI * (727.5 / 1024 - 0.5)
  const direction = new T.Vector3(Math.cos(azimuth), Math.tan(elevation), Math.sin(azimuth)).normalize()
  const sun = new T.DirectionalLight(0xfff0de, 2.746 * scale)
  scene.add(sun, sun.target)
  sun.castShadow = true
  const radius = 50
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: 1,
    far: 212,
  })
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.bias = -0.000065
  sun.shadow.normalBias = 0.018
  const xAxis = new T.Vector3(0, 1, 0).cross(direction).normalize()
  const yAxis = direction.clone().cross(xAxis)
  return {
    direction,
    follow(f) {
      const target = sun.target.position.copy(f.p).addScaledVector(f.dir, 19)
      const cell = (2 * radius) / sun.shadow.mapSize.x
      for (const axis of [xAxis, yAxis]) {
        const d = target.dot(axis)
        target.addScaledVector(axis, Math.round(d / cell) * cell - d)
      }
      sun.position.copy(target).addScaledVector(direction, 104)
    },
  }
}
export function probe(renderer, scene, hero) {
  const rt = new T.WebGLCubeRenderTarget(256, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  })
  const eye = new T.CubeCamera(0.15, 125, rt)
  eye.layers.enable(1)
  hero.reflect(rt.texture)
  // The standard materials use the cached, convolved PMREM. Publish
  // only after the last face. All six faces share one stationary origin.
  let station = -Infinity,
    face = 0
  return (s, dt) => {
    if (!face && Math.abs(s - station) < 0.01) return
    const reset = !dt || Math.abs(s - station) > 12
    if (!reset && !face && Math.abs(s - station) < 0.55) return
    hero.visible = false
    if (!face || reset) {
      station = s
      eye.position.copy(hero.position)
      eye.position.y += 1.04
      eye.updateMatrixWorld()
    }
    const old = renderer.getRenderTarget()
    const auto = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    try {
      if (reset) {
        face = 0
        eye.update(renderer, scene)
      } else {
        for (let i = 0; i < 2; i++, face++) {
          rt.texture.generateMipmaps = face === 5
          renderer.setRenderTarget(rt, face)
          renderer.render(scene, eye.children[face])
        }
        if (face === 6) {
          rt.texture.needsPMREMUpdate = true
          face = 0
        }
      }
    } finally {
      rt.texture.generateMipmaps = true
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate = auto
      hero.visible = true
    }
  }
}
