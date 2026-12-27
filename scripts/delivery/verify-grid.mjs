// The deployment address is data. Never forward a shell command, credentials or a third-party host.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { compatible } from '../../src/content/index.js'

export function workerName(url) {
  return /^https:\/\/(apex-ridge(?:-grid)?)\.[a-z0-9-]+\.workers\.dev$/.exec(url)?.[1]
}

export function target(output) {
  const receipt = output
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line))
    .findLast((row) => row.type === 'deploy')
  const url = receipt?.targets?.find((s) => workerName(s) && workerName(s) === receipt.worker_name)
  if (!url || !receipt.version_id)
    throw new Error('No matching workers.dev deployment in the Wrangler receipt')
  return { url, id: receipt.version_id }
}

export async function health(url, request = fetch) {
  const response = await request(url + '/health', {
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  const info = await response.json()
  if (info.ok !== true || !compatible(info)) throw new Error('Incompatible game or protocol')
  return info
}
async function verify() {
  const { url, id } =
    process.argv[2] === '--local'
      ? { url: 'http://127.0.0.1:3982', id: 'local' }
      : target(await readFile(process.env.WRANGLER_OUTPUT_FILE_PATH || '.wrangler/grid.ndjson', 'utf8'))
  console.log('APEX RIDGE Grid', url)
  let info
  for (let n = 0; n < 10; n++) {
    try {
      info = await health(url)
      break
    } catch (err) {
      if (n === 9) throw err
      console.warn('Waiting for /health', err.message)
      await sleep(3500)
    }
  }
  console.log('Checking two clients, rejoin, start, finish, lobby and host migration...')
  const socket = url.replace(/^http/, 'ws') + '/grid'
  const result = JSON.parse(
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL('../validation/grid.mjs', import.meta.url)), socket],
      { encoding: 'utf8', timeout: 65000, stdio: ['ignore', 'pipe', 'inherit'] },
    ),
  )
  if (result.results.length !== 2 || result.results.some((r) => !(r[1] > 0)) || !result.hz)
    throw new Error('No verified finish')
  const play = 'https://boyyhbm.github.io/apex-ridge/#host=' + encodeURIComponent(url)
  const report = {
    checkedAt: new Date().toISOString(),
    url,
    id,
    info,
    result,
    play: id === 'local' ? null : play,
  }
  await mkdir('.wrangler', { recursive: true })
  await writeFile('.wrangler/grid-check.json', JSON.stringify(report, null, 2))
  console.log('Grid verified on two sockets from this machine. Report in .wrangler/grid-check.json')
  console.table(result.results.map(([driver, seconds]) => ({ driver, seconds })))
  if (id !== 'local') {
    await writeFile('APEX-Multiplayer.url', '[InternetShortcut]\r\nURL=' + play + '\r\n')
    console.log(
      'Open APEX-Multiplayer.url then Multiplayer > Connect. Invite a second player on a different network.',
    )
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  verify().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
