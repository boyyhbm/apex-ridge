import * as T from 'three'
import { rows, step, x0, z0 } from './valley-data.js'

// Low-frequency SPW terrain behind the near banks. Keep it separate from
// the collision ribbon, so no additional relief changes a tyre contact.
export function valley(map) {
  const pos = [],
    uv = [],
    colors = [],
    indices = []
  const width = rows[0].length
  rows.forEach((level, r) =>
    level.forEach((h, c) => {
      const x = x0 + step * c,
        z = z0 + step * r
      const a = pos.length / 3
      pos.push(x, h * 0.1, z)
      uv.push(x * 0.026, z * 0.026)
      const v = 0.65 + 0.12 * Math.sin(x * 0.063 + z * 0.007) + 0.15 * Math.sin(z * 0.041 - 0.02 * x)
      colors.push(0.61 * v, 0.74 * v, 0.44 * v)
      if (r && c) indices.push(a - width - 1, a - 1, a - width, a - width, a - 1, a)
    }),
  )
  const geometry = new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const ground = new T.Mesh(geometry, new T.MeshLambertMaterial({ map, vertexColors: true }))
  ground.name = 'Spa valley'
  ground.layers.set(1)
  ground.receiveShadow = true
  return ground
}
