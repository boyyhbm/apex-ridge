import * as T from 'three'

export function separateSky(sky) {
  const data = sky.image.data
  // Pure Sky mirrors the upper hemisphere. Substitute a ground radiance
  // estimate below the horizon to avoid lighting the underbody from the sky.
  for (let i = data.length / 2; i < data.length; i += 4) {
    for (let k = 0; k < 3; k++) data[i + k] = T.DataUtils.toHalfFloat([0.057, 0.059, 0.046][k])
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.min(data[i], T.DataUtils.toHalfFloat(5))
  sky.mapping = T.EquirectangularReflectionMapping
  sky.needsUpdate = true
}
