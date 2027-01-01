import * as T from 'three'

// Queue a complete camera's demand before dispatching. Cache hits never promote a
// car to a more expensive tier. Only the screen-space decision can do that.
export function residency(limit, parallel = 2) {
  const cache = new Map(), pending = new Map(), failures = new Map()
  let requests = new Map(), frame = 0, bytes = 0, stopped = false
  let downloaded = 0, cancelled = 0, evicted = 0, started = 0, peak = 0
  const decode = {}
  function remove(key, item) {
    cache.delete(key)
    bytes -= item.bytes
    item.dispose()
    evicted++
  }
  function trim(extra = 0) {
    for (const [key, item] of cache) {
      if (requests.has(key)) continue
      if (bytes + extra > limit || frame - item.touch > 270) remove(key, item)
    }
  }
  function cancel(key, controller) {
    controller.abort()
    pending.delete(key)
    cancelled++
  }
  function pump() {
    if (stopped) return
    const queue = [...requests.values()].sort((a,b) => b.priority - a.priority)
    for (const job of queue) {
      if (pending.size >= parallel) break
      const {key} = job
      if (cache.has(key) || pending.has(key) || failures.has(key)) continue
      const controller = new AbortController()
      pending.set(key, controller)
      started++
      run(job, controller)
    }
  }
  async function run({key, build}, controller) {
    const {signal} = controller
    try {
      const item = await build(signal, (size, ms) => {
        downloaded += size
        decode[key] = Math.round(ms)
      })
      // A Meshopt decode or an ImageBitmap can finish after fetch was aborted.
      if (signal.aborted || stopped) {
        item?.dispose()
        return
      }
      trim(item.bytes)
      if (bytes + item.bytes > limit) {
        item.dispose()
        throw Error('Transport cache limit')
      }
      item.touch = frame
      cache.set(key, item)
      bytes += item.bytes
      peak = Math.max(bytes, peak)
      requests.get(key)?.ready?.(item)
    } catch (error) {
      if (!signal.aborted) {
        failures.set(key, frame + 300)
        console.warn('Park asset', key, error)
      }
    } finally {
      if (pending.get(key) === controller) pending.delete(key)
      pump()
    }
  }
  return {
    begin() {
      frame++
      requests = new Map()
      for (const [key, retry] of failures) if (frame > retry) failures.delete(key)
    },
    demand(key, priority, build, ready) {
      if (stopped) return
      const previous = requests.get(key)
      if (!previous || priority > previous.priority) requests.set(key, {key,priority,build,ready})
      const item = cache.get(key)
      if (!item) return
      cache.delete(key)
      cache.set(key, item)
      item.touch = frame
      return item
    },
    failed: key => failures.has(key),
    peek: key => cache.get(key),
    commit() {
      for (const [key, controller] of pending) if (!requests.has(key)) cancel(key, controller)
      trim()
      pump()
    },
    dispose() {
      stopped = true
      for (const [key, controller] of pending) cancel(key, controller)
      for (const [key, item] of cache) remove(key, item)
      requests.clear()
      failures.clear()
    },
    state: () => ({
      bytes, limit, peak, downloaded, decode: {...decode}, started, cancelled, evicted,
      resident: [...cache.keys()], requested: [...requests.keys()], pending: [...pending.keys()],
      failures: [...failures.keys()]
    })
  }
}

// Quantised/interleaved attributes can have many views into the same allocation.
// Count backing buffers once. Texture bytes include the mip chain, not file size.
export function storage(geometries, textures = []) {
  const buffers = new Set()
  for (const g of geometries) {
    for (const a of [g.index, ...Object.values(g.attributes)]) if (a) buffers.add(a.array.buffer)
  }
  let bytes = 0
  for (const buffer of buffers) bytes += buffer.byteLength
  for (const t of textures) {
    if (t.isCompressedTexture) {
      for (const level of t.mipmaps) bytes += level.data.byteLength
    } else if (t.image?.width) {
      bytes += Math.ceil(t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4/3 : 1))
    }
  }
  return bytes
}

export function resources(root) {
  const geometry = new Set(), materials = new Set(), textures = new Set()
  root.traverse(obj => {
    if (!obj.isMesh) return
    geometry.add(obj.geometry)
    for (const m of [obj.material].flat()) {
      materials.add(m)
      for (const t of Object.values(m)) if (t?.isTexture && !t.isRenderTargetTexture) textures.add(t)
    }
  })
  return {
    bytes: storage(geometry, textures),
    dispose() {
      for (const obj of geometry) obj.dispose()
      for (const m of materials) m.dispose()
      for (const t of textures) {
        t.dispose()
        t.image?.close?.()
      }
    }
  }
}

export function transport(c) {
  if (c.transport) return c.transport
  const eco = c.eco && c.level === 0
  const pool = residency((eco ? 24 : [44,60,80,96,112][c.level]) * 1048576, eco ? 1 : 2)
  const matrix = new T.Matrix4(), frustum = new T.Frustum(), sphere = new T.Sphere()
  const bay = new T.Vector3(), gallery = new T.Vector3()
  let opened = false, visible = 0, tiers = {}
  function begin() {
    if (opened) return
    opened = true
    pool.begin()
    visible = 0
    tiers = {}
    matrix.multiplyMatrices(c.camera.projectionMatrix, c.camera.matrixWorldInverse)
    if (!c.view?.frustum) frustum.setFromProjectionMatrix(matrix)
    c.spaces.studio.group.worldToLocal(bay.copy(c.camera.position))
    c.spaces.cars.group.worldToLocal(gallery.copy(c.camera.position))
  }
  function record(tier, count = 1) {
    tiers[tier] = (tiers[tier] || 0) + count
    visible += count
  }
  // Body bounds, with the origin on the road. Clip both projected axes to
  // the viewport so a wheel at one corner cannot trigger a full body download.
  function coverage(pose, width = 1.12, length = 2.5, height = 1.6) {
    sphere.center.setFromMatrixPosition(pose)
    sphere.center.y += height/2
    sphere.radius = Math.sqrt(width*width + length*length + height*height/4)
    if (!(c.view?.frustum || frustum).intersectsSphere(sphere)) return 0
    const p = pose.elements, m = matrix.elements
    let x0=1, x1=-1, y0=1, y1=-1
    for (let i=0; i<8; i++) {
      const side = i&1 ? width : -width, end = i&2 ? length : -length
      const x = p[12] + side*p[0] + end*p[8], z = p[14] + side*p[2] + end*p[10]
      const y = p[13] + (i&4 ? height : 0)
      const w = Math.max(.001, m[3]*x + m[7]*y + m[11]*z + m[15])
      const u = (m[0]*x + m[4]*y + m[8]*z + m[12])/w
      const v = (m[1]*x + m[5]*y + m[9]*z + m[13])/w
      x0 = Math.min(x0,u)
      x1 = Math.max(x1,u)
      y0 = Math.min(y0,v)
      y1 = Math.max(y1,v)
    }
    const {width:w, height:h} = c.renderer.domElement
    return Math.sqrt(Math.max(0,x1-x0)*w * Math.max(0,y1-y0)*h)*.5
  }
  const pos = new T.Vector3()
  function throughDoor(room, location, radius = 1.2) {
    if (c.view?.interior === 'studio' && !room?.id.startsWith('bay')) return false
    if (c.view?.singleBay && room?.id !== c.view.cell) return false
    if (c.view?.interior === 'cars') {
      if (room?.id.startsWith('bay')) return false
      if (room?.id !== 'salon') {
        // Rear wall opaque, end walls glazed. Project a conservative
        // footprint onto the wall so a visible bumper isn't cut at a corner.
        c.spaces.cars.group.worldToLocal(pos.copy(location))
        if (pos.z < -8.1) {
          const u=(-5.35-gallery.z)/(pos.z-gallery.z)
          const crossing=gallery.x+u*(pos.x-gallery.x)
          const margin=2.8*u*(1+Math.abs((pos.x-gallery.x)/(pos.z-gallery.z)))
          if(Math.abs(crossing)+margin<20.8)return false
        }
      }
    }
    if (!room) return true
    if (room.id === 'salon') return gallery.z > -5.48 || Math.abs(gallery.x) > 20.8
    if (!room.id.startsWith('bay')) return true
    c.spaces.studio.group.worldToLocal(pos.copy(location))
    const x = (+room.id.slice(3) - 3.5) * 5.4
    if (bay.z <= 4.5) return Math.abs(bay.x-x) < 2.76 && bay.z > -5 && bay.y < 5
    // Include a car crossing the doorway and a margin for its near bumper.
    const f = (4.5 - pos.z)/(bay.z - pos.z)
    return Math.abs(pos.x + f*(bay.x - pos.x) - x) <= 2.67 + radius &&
      pos.y + f*(bay.y - pos.y) < 5.45
  }
  async function load(url, signal, report) {
    const response = await fetch(url, {signal})
    if (!response.ok) throw Error(url+' '+response.status)
    const b = await response.arrayBuffer()
    signal.throwIfAborted()
    const before = performance.now()
    const {scene} = await c.loader.parseAsync(b, '')
    report(b.byteLength, performance.now() - before)
    if (signal.aborted) {
      resources(scene).dispose()
      signal.throwIfAborted()
    }
    return scene
  }
  c.modelsLoaded = new Set()
  c.transportState = () => ({...pool.state(), visible, tiers: {...tiers}})
  c.releaseTransport = () => {
    pool.dispose()
    c.modelsLoaded.clear()
    tiers = {}
    visible = 0
  }
  c.signal.addEventListener('abort', c.releaseTransport, {once:true})
  return c.transport = {
    begin, pool, record, coverage, throughDoor, load, eco,
    end() {
      opened = false
      pool.commit()
    }
  }
}
