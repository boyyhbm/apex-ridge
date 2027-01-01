import { assetURL } from '../asset-url.js'
// Only decoded meshes persist in the fleet. Drop transport buffers on resolve or failure.
const requests = new Map()
export function geometry(loader, file, signal) {
  async function read() {
    const url = assetURL(file)
    const verify = globalThis.crypto?.subtle && window.apexDigests?.[file] && !url.startsWith('data:')
    if (!signal && !verify) return loader.loadAsync(url)
    const response = await fetch(url, { signal })
    if (!response.ok) throw Error('Missing model ' + file)
    const buffer = await response.arrayBuffer()
    if (verify) {
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
      const actual = Array.from(hash.subarray(0, 6), (n) => n.toString(16).padStart(2, '0')).join('')
      if (actual !== window.apexDigests[file]) throw Error('Model version mismatch ' + file)
    }
    signal?.throwIfAborted()
    return loader.parseAsync(buffer, '')
  }
  // A showroom cancellation must not cancel a concurrent start of the race.
  if (signal) return read()
  if (!requests.has(file)) requests.set(file, read().finally(() => requests.delete(file)))
  return requests.get(file)
}
