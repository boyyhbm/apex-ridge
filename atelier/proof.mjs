// node atelier/proof.mjs <artwork directory> <proof directory>
// Use the uncompressed original PNGs (world, model, pits) or the distributed WebP masters.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { plate, directions } from './draw.js'
import { vehicles, tracks } from '../src/content/index.js'
const [, , src = 'atelier/art', out = '.', ext = 'webp'] = process.argv
for (const name in directions) {
  const path = resolve(out, name)
  const data = readFileSync(resolve(src, name + '.' + ext)).toString('base64')
  writeFileSync(
    path + '.svg',
    plate(name, { src: `data:image/${ext};base64,${data}`, track: tracks[0], car: vehicles[0] }),
  )
  execFileSync('inkscape', [
    path + '.svg',
    '--export-filename=' + path + '.png',
    '--export-width=1920',
    '--export-height=1080',
  ])
}
