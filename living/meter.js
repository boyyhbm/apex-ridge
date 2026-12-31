import * as T from 'three'

// Explicit, local-only diagnostic. No beacons, polling, or change to camera speed.
// Read EXT_disjoint_timer_query_webgl2 asynchronously once a frame fence retires.
export function monitor(c) {
  if (!new URLSearchParams(location.search).has('meter')) return
  const { renderer } = c,
    gl = renderer.getContext()
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  let pending = null,
    active = null,
    last = 0,
    start
  const info = {
    tier: c.q.label,
    renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    timer: !!ext,
    readyMs: performance.now(),
    frames: [],
  }
  // Decoded texture estimate for referenced maps only. This excludes private
  // PMREM targets, driver copies, shadow maps and frame buffers.
  const maps = new Map()
  function add(t) {
    if (!t?.isTexture || t.isRenderTargetTexture || !t.image?.width) return
    const bytes = t.type === T.HalfFloatType ? 8 : t.type === T.FloatType ? 16 : 4
    maps.set(t.source, t.image.width * t.image.height * bytes * (t.generateMipmaps ? 4 / 3 : 1))
  }
  c.scene.traverse((o) => {
    if (o.material) for (const t of Object.values(o.material)) add(t)
  })
  add(c.tex.bounce)
  add(c.scene.environment)
  info.mapBytesEstimate = Math.round(Array.from(maps.values()).reduce((a, b) => a + b, 0))
  const hud = document.createElement('button')
  hud.style.cssText =
    'position:fixed;left:2vw;top:15vh;border:0;background:#111e;color:#eee;font:14px/1.6 monospace;padding:.55em 1em;text-align:left;white-space:pre;z-index:5000'
  hud.textContent = 'Living World · ' + info.tier + '  /  …'
  hud.title = 'Скачать локальные измерения JSON'
  hud.onclick = () => {
    const loc = URL.createObjectURL(new Blob([JSON.stringify(info)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = loc
    a.download = 'APEX-RIDGE-2-RC.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(loc), 1000)
  }
  document.body.append(hud)
  function poll() {
    if (!pending) return
    if (!gl.getQueryParameter(pending.q, gl.QUERY_RESULT_AVAILABLE)) return
    if (!gl.getParameter(ext.GPU_DISJOINT_EXT))
      pending.sample.gpuMs = gl.getQueryParameter(pending.q, gl.QUERY_RESULT) / 1e6
    gl.deleteQuery(pending.q)
    pending = null
  }
  return {
    begin() {
      poll()
      start = performance.now()
      if (ext && !pending) {
        active = gl.createQuery()
        if (active) gl.beginQuery(ext.TIME_ELAPSED_EXT, active)
      }
    },
    end(period, pose) {
      const { render, memory } = renderer.info
      const sample = {
        t: start,
        dtMs: last ? start - last : null,
        cpuSubmitMs: performance.now() - start,
        gpuMs: null,
        calls: render.calls,
        triangles: render.triangles,
        textures: memory.textures,
        geometries: memory.geometries,
        period,
        pose: pose.slice(),
        volumes: c.probeState?.(), workshop:c.exhibit?.userData.lod, gallery:c.galleryCar?.userData.lod,
        fleet: c.modelsLoaded ? [...c.modelsLoaded] : [],
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
      }
      if (active) {
        gl.endQuery(ext.TIME_ELAPSED_EXT)
        pending = { q: active, sample }
        active = null
      }
      info.frames.push(sample)
      if (info.frames.length > 1800) info.frames.shift()
      last = start
    },
    retire() {
      poll()
      if (info.firstFenceMs == null) {
        info.firstFenceMs = performance.now()
        info.bytes = performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0)
      }
      const a = info.frames.slice(-90),
        count = a.length
      if (count === 0 || (count > 3 && count < 90 && count % 8 !== 0)) return
      if (count === 90 && info.frames.at(-1).t - (info.update || 0) < 350) return
      info.update = performance.now()
      const avg = (k) => {
        const v = a.map((f) => f[k]).filter(Number.isFinite)
        return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null
      }
      const val = (k) => avg(k)?.toFixed(1) ?? '—'
      const r = a.at(-1)
      hud.textContent =
        info.tier +
        ' · ' +
        r.width +
        ' × ' +
        r.height +
        '   ↓ JSON\n' +
        (avg('dtMs') ? (1000 / avg('dtMs')).toFixed(1) : '—') +
        ' fps · CPU ' +
        val('cpuSubmitMs') +
        ' ms · GPU ' +
        val('gpuMs') +
        ' ms\n' +
        r.calls +
        ' calls · ' +
        r.triangles +
        ' tris · ' +
        r.textures +
        ' tex'
    },
    release() {
      hud.remove()
      if (pending) gl.deleteQuery(pending.q)
    },
  }
}
