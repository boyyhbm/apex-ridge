import { civil } from '../../../environment/geometry.js'
import { stands } from '../../../environment/stands.js'
import { views } from '../../../environment/cameras.js'
import { writeFileSync as save } from 'node:fs'
const root = process.env.T + '/'
let info = {}
for (const [name, v] of Object.entries(civil())) {
  for (const [type, raw] of Object.entries(v)) {
    const Typed = type === 'indices' ? Uint32Array : Float32Array
    save(root + name + '.' + type, new Typed(raw))
  }
  info[name] = v.indices.length / 3
}
const trees = stands()
console.log(Object.entries(Object.groupBy(trees, (t) => t[0])).map(([k, a]) => [k, a.length]))
save(root + 'geometry.json', JSON.stringify({ info, trees, views }))
