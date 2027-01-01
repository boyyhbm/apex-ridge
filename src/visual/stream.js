import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
export function streams(renderer, compact, root = '../fidelity/', {signal, eco=false} = {}) {
  const textures = new T.TextureLoader(),
    hdr = new HDRLoader(),
    gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const files = new Map(),
    decode = {},
    images = new Set()
  const packed = globalThis.apexAssets
  const ktx = compact && !packed ? new KTX2Loader().setTranscoderPath(root + 'basis/').detectSupport(renderer) : null
  let decoderClosed=false
  function disposeDecoder(){
    if (decoderClosed) return
    decoderClosed=true
    ktx?.dispose()
  }
  async function load(path, request = signal) {
    request?.throwIfAborted()
    if (files.has(path)) return files.get(path)
    const uri = packed?.[path] || path
    const task = (async () => {
      if (path.endsWith('.glb')) {
        const res = await fetch(uri,{signal:request})
        if (!res.ok) throw Error(path)
        const b = await res.arrayBuffer(),
          t = performance.now(),
          g = await gltf.parseAsync(b, '')
        request?.throwIfAborted()
        decode[path] = Math.round(performance.now() - t)
        return g.scene
      }
      const loader=path.endsWith('.hdr') ? hdr : path.endsWith('.ktx2') ? ktx : textures
      let objectURL, tex
      try {
        // Fetch cancellably while keeping Three's original HDR orientation,
        // colour-space handling and KTX2 worker decode.
        if (request && !uri.startsWith('data:')) {
          const response=await fetch(uri,{signal:request})
          if (!response.ok) throw Error(path)
          objectURL=URL.createObjectURL(await response.blob())
          request.throwIfAborted()
        }
        tex=await loader.loadAsync(objectURL || uri)
      } finally {
        if (objectURL) URL.revokeObjectURL(objectURL)
      }
      if (request?.aborted) {
        tex.dispose()
        request.throwIfAborted()
      }
      if (eco && path.endsWith('.webp') && tex.image.width>512) {
        const small=document.createElement('canvas')
        small.width=512
        small.height=Math.round(512*tex.image.height/tex.image.width)
        small.getContext('2d').drawImage(tex.image,0,0,small.width,small.height)
        tex.image=small
      }
      images.add(tex)
      tex.anisotropy = Math.min(compact ? 4 : 8, renderer.capabilities.getMaxAnisotropy())
      return tex
    })()
    files.set(path, task)
    try {
      return await task
    } catch (error) {
      if (files.get(path)===task) files.delete(path)
      throw error
    }
  }
  async function finish() {
    const m = {}
    await Promise.all(
      [
        'ground',
        'empty',
        'plates',
        'rear',
        'west',
        'south',
        'vault',
        'garage_floor',
        'painted_concrete_02',
        'worn_concrete_floor',
      ].map(async (id) => {
        if (!id.includes('_')) m[id] = await load(root + id + '.png')
        else
          for (const key of ['Diffuse', 'nor_gl', 'Rough']) {
            const k = id + '_' + key,
              regular = () => load(root + k + '.webp')
            const t = (m[k] =
              ktx && id === 'garage_floor' ? await load(root + k + '.ktx2').catch(regular) : await regular())
            t.flipY = false
            t.wrapS = t.wrapT = T.RepeatWrapping
            if (key === 'Diffuse') t.colorSpace = T.SRGBColorSpace
          }
      }),
    )
    disposeDecoder()
    return m
  }
  async function texture(path, color = true) {
    const t = await load('../assets/' + path)
    if (color) t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    return t
  }
  function dispose(){
    files.clear()
    disposeDecoder()
    for (const t of images) t.dispose()
    images.clear()
  }
  return { load, texture, finish, decode, images, disposeDecoder, dispose, forget: (path) => files.delete(path) }
}
export function geometry(o) {
  const g = o.geometry,
    geo = new T.BufferGeometry()
  for (const key of ['position', 'normal', 'uv', 'color']) {
    const a = g.attributes[key]
    if (!a) continue
    const w = Math.min(a.itemSize, 3),
      v = new Float32Array(w * a.count)
    for (let i = 0; i < a.count; i++) {
      v[w * i] = a.getX(i)
      v[w * i + 1] = a.getY(i)
      if (w === 3) v[w * i + 2] = a.getZ(i)
    }
    geo.setAttribute(key, new T.BufferAttribute(v, w))
  }
  geo.setIndex(g.index)
  geo.applyMatrix4(o.matrixWorld)
  return geo
}
export function measure(scene, renderer, extra) {
  const data = new Set(),
    tex = new Set(extra),
    triangles = { vehicle: 0, environment: 0 }
  scene.traverseVisible((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    for (const a of [g.index, ...Object.values(g.attributes)]) if (a) data.add(a.array)
    triangles[o.userData.car ? 'vehicle' : 'environment'] +=
      ((g.index?.count || g.attributes.position.count) / 3) * (o.count ?? 1)
    for (const v of Object.values(o.material)) if (v?.isTexture) tex.add(v)
  })
  let bytes = 0
  for (const t of tex) {
    if (t.isCompressedTexture) {
      bytes += t.mipmaps.reduce((a, m) => a + m.data.byteLength, 0)
      continue
    }
    const i = t.image
    if (i?.width)
      bytes += i.width * i.height * (t.type === T.HalfFloatType ? 8 : 4) * (t.generateMipmaps ? 4 / 3 : 1)
  }
  const mib = (n) => +(n / 1048576).toFixed(2)
  return {
    triangles,
    texturesMiB: mib(bytes),
    buffersMiB: mib([...data].reduce((n, a) => n + a.byteLength, 0)),
    calls: renderer.info.render.calls,
    submitted: renderer.info.render.triangles,
  }
}
