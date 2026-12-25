// Rebuild derived data without a round trip to the public mapping service.
import { readFileSync, writeFileSync } from 'node:fs'
const rows = readFileSync('evidence/spw-samples.csv', 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => l.split(',').map(Number))
const centre = rows.filter((r) => !r[1])
const z = (s, x) => rows.find((r) => r[0] === s && r[1] === x)[4]
const metres = (n) => +n.toFixed(3)
const vertical = centre.map(([s, , , , h]) => [s, metres(h - z(0, 0))])
const offsets = [-50, -23, -4, 4, 23, 50]
const cross = Array.from({ length: 21 }, (_, i) =>
  offsets.map((x) => metres(z(600 + i * 40, x) - z(600 + i * 40, 0))),
)
writeFileSync(
  'src/spa-data.js',
  '// Derived from SPW MNT 2021–2022, CC BY 4.0. See licenses/circuits.txt and scripts/spa.mjs.\nexport const vertical = ' +
    JSON.stringify(vertical) +
    '\nexport const cross = ' +
    JSON.stringify(cross) +
    '\n',
)
