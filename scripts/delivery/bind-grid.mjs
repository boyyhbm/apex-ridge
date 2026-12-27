import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { health, workerName } from './verify-grid.mjs'
const address = (process.argv[2] || '').replace(/\/$/, '')
if (!workerName(address)) throw Error('Provide the public HTTPS workers.dev origin')
const info = await health(address)
if (info.grid !== 2) throw Error('Wait for deployment of the new Grid room protocol')
const socket = address.replace(/^https:/, 'wss:') + '/grid'
execFileSync(process.execPath, ['scripts/validation/grid.mjs', socket], { stdio: 'inherit', timeout: 85000 })
await writeFile(
  'src/hub/grid-endpoint.js',
  "// Validated public origin, no credentials.\nexport const publicGrid = '" + socket + "'\n",
)
