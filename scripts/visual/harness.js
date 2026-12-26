;async (options) => {
  let seed = 7123
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const game = await import('/src/world.js')
  const sim = await import('/src/race.js')
  const { Race, setTrack } = sim
  const { models } = await import('/src/models.js')
  const control = options.paced && (await import('/lab-pilot.mjs')).pacedRun
  const interpolate = options.paced && (await import('/src/driver.js')).interpolator
  const T = await import('three')
  await game.preload()
  setTrack('spa')
  if (options.quality >= 3 && options.quality !== 5) await game.filmScans?.(true)
  const draw = game.world(document.querySelector('canvas'), options.viewport, (info) => { globalThis.lab = info })
  const { renderer, camera, scene, quality } = lab
  renderer.info.autoReset = false
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const sleep = () => new Promise((r) => setTimeout(r, 5))
  const { InputManager } = await import('/src/input.js')
  const prefs = { device: 'keyboard', abs: true, tc: true }
  let r, d, input, tick
  window.setup = (desc) => {
    seed = 17141
    d = desc
    r = new Race(3, d.cars ?? 0, 1, 0)
    const shift = d.s - r.me.s
    for (const c of r.cars) {
      c.s += shift
      c.v = d.speed || 0
      c.heading = 0
      for (const w of c.wheels) w.rimSpeed = c.v
      c.ratio = c.v >= 62 ? 6 : c.v >= 45 ? 4 : c.v > 20 ? 3 : 1
    }
    r.me.x = d.x ?? -0.48
    r.me.brake = d.brake ?? 0
    if (Number.isFinite(d.wheelDegrees)) {
      // Static rig checks only. The driver view still receives the actual rack angle.
      if (options.drive || options.paced) throw new Error('Use a static capture to set wheelDegrees')
      const car = models[r.me.model]
      r.me.delta = -d.wheelDegrees * Math.PI / (180 * car.lock)
      if (Math.abs(r.me.delta) > car.maxLock) throw new RangeError('Outside the steering rack')
    }
    input = null
    if (d.keys) {
      if (!options.playbackHz || options.paced) throw new Error('Keys require offline --drive')
      tick = 0
      input = new InputManager()
      for (const [ms, key, state] of d.keys) input.keyboard.enqueue(key, state, ms)
    }
    r.time = 5
    r.countdown = 0
    r.setSurface(!!d.wet)
    r.sunset = !!d.sunset
    r.orbit = { angle: d.angle, height: d.height, range: d.range }
    r.plain = options.plain
  }
  window.meta = () => ({
    eye: camera.position.toArray(),
    quaternion: camera.quaternion.toArray(),
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
    focalMM: camera.getFocalLength(),
    camera: d.cam,
    time: r.time,
    model: r.model,
    s: r.me.s,
    x: r.me.x,
    v: r.me.v,
    gear: r.me.ratio,
    wheelDegrees: -r.me.delta * models[r.me.model].lock * 180 / Math.PI,
    wet: r.wet,
    sunset: r.sunset,
    quality: quality(),
    hdr: !!gl.getExtension('EXT_color_buffer_float'),
    buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    exposure: renderer.toneMappingExposure,
    shadows: renderer.shadowMap.enabled,
    sun: scene.children.find((o) => o.isDirectionalLight)?.intensity,
    sunDirection: scene.children
      .find((o) => o.isDirectionalLight)
      ?.position.clone()
      .sub(scene.children.find((o) => o.isDirectionalLight).target.position)
      .normalize()
      .toArray(),
    plain: !!r.plain,
    damage: r.me.damage,
    traffic: r.cars.map((c) => ({ s: c.s, x: c.x, v: c.v, model: c.model })),
    shadowResolution: scene.children.find((o) => o.isDirectionalLight)?.shadow.map?.width || 0,
    loadedWebP: [
      ...new Set(
        performance
          .getEntriesByType('resource')
          .filter((r) => r.name.endsWith('webp'))
          .map((r) => r.name.split('/').pop()),
      ),
    ],
  })
  const playbackHz = options.playbackHz || 60
  window.renderFrame = async ([i, first]) => {
    const query = timer && gl.createQuery()
    renderer.info.reset()
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    const a = performance.now()
    if (options.drive && !first)
      for (let k = 0; k < 120 / playbackHz; k++) {
        const command = input
          ? input.tick(prefs, r.me, 1 / 120, [], (++tick * 1000) / 120)
          : { gas: 0.74, brake: 0, steer: 0, assist: true, tc: true, abs: true }
        r.step(1 / 120, command)
      }
    draw(r, d.cam, options.quality, first ? 0 : 1 / playbackHz)
    const submitted = performance.now()
    if (query) gl.endQuery(timer.TIME_ELAPSED_EXT)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    const end = performance.now()
    if (i===0) options.snapshot?.()
    let gpuMs = null
    if (query) {
      for (let j = 0; j < 120 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE); j++) await sleep()
      if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(timer.GPU_DISJOINT_EXT))
        gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(query)
    }
    if (gl.isContextLost() || gl.getError()) throw new Error('WebGL failure')
    return {
      i,
      s: r.me.s,
      v: r.me.v,
      ...(input && {
        tick,
        key: input.telemetry.sample?.rawSteer ?? 0,
        command: input.last.steer,
        wheelDegrees: -r.me.delta * models[r.me.model].lock * 180 / Math.PI,
        lateralM: r.me.x,
        impact: r.impact,
      }),
      submitMs: submitted - a,
      syncMs: end - a,
      gpuMs,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      ...renderer.info.memory,
      heap: performance.memory?.usedJSHeapSize,
    }
  }
  // Continuous profile: let the browser schedule presentation and gather
  // completed queries without synchronizing the CPU with the GL pipeline.
  window.profileFrames = async ([warmup, count]) => {
    const frames = [],
      pending = []
    const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
    const drain = () => {
      if (!pending.length) return
      const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT)
      while (pending.length) {
        const { query, row } = pending[0]
        if (!disjoint && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break
        if (!disjoint) row.gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
        gl.deleteQuery(query)
        pending.shift()
      }
    }
    const pace = control && control(sim, r, interpolate(r))
    let now = await next(),
      prior = now
    for (let i = -warmup; i < count; i++) {
      drain()
      const query = timer && pending.length < 20 ? gl.createQuery() : null
      renderer.info.reset()
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
      const start = performance.now()
      if (options.drive && i !== -warmup)
        for (let j = 0; j < 2; j++)
          r.step(1 / 120, { gas: 0.74, brake: 0, steer: 0, assist: true, tc: true, abs: true })
      const motion = pace && pace((now - prior) * 0.001)
      if (motion) r.line?.update(r.me, r.time)
      draw(motion ? motion.view : r, d.cam, options.quality, motion ? motion.dt : i === -warmup ? 0 : 1 / 60)
      const submitMs = performance.now() - start
      if (query) gl.endQuery(timer.TIME_ELAPSED_EXT)
      const row = {
        i,
        s: r.me.s,
        v: r.me.v,
        submitMs,
        gpuMs: null,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        ...renderer.info.memory,
        heap: performance.memory?.usedJSHeapSize,
      }
      if (motion)
        Object.assign(row, {
          ticks: motion.tick,
          clampedSeconds: motion.lost,
          lateralM: r.me.x,
          impact: r.impact,
        })
      if (query) pending.push({ query, row })
      frames.push(row)
      prior = now
      now = await next()
      row.intervalMs = now - prior
      if (gl.isContextLost()) throw new Error('Context lost')
    }
    for (let i = 0; i < 60 && pending.length; i++) {
      drain()
      if (pending.length) await sleep()
    }
    for (const entry of pending) gl.deleteQuery(entry.query)
    return frames
  }
  await document.fonts.ready
  return {
    gpu,
    software: /swiftshader|llvmpipe|software renderer/i.test(gpu),
    version: gl.getParameter(gl.VERSION),
    three: T.REVISION,
    timer: !!timer,
  }
}
