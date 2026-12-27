import { assetURL } from '../asset-url.js'
// Only decoded meshes persist in the fleet. Drop transport buffers on resolve or failure.
const requests = new Map()
export function geometry(loader, file) {
  if (!requests.has(file)) {
    const task = (async () => {
      const url = assetURL(file)
      if (!globalThis.crypto?.subtle || !window.apexDigests?.[file] || url.startsWith('data:'))
        return loader.loadAsync(url)
      const response = await fetch(url)
      if (!response.ok) throw Error('Missing model ' + file)
      const buffer = await response.arrayBuffer()
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
      const actual = Array.from(hash.subarray(0, 6), (n) => n.toString(16).padStart(2, '0')).join('')
      if (actual !== window.apexDigests[file]) throw Error('Model version mismatch ' + file)
      return loader.parseAsync(buffer, '')
    })()
    requests.set(
      file,
      task.finally(() => requests.delete(file)),
    )
  }
  return requests.get(file)
}
