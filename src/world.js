import { sectorSun } from './sector-sun.js'
import { bodyShadows } from './body-shadows.js'
import { guide } from './guide.js'
import { driverView } from './driver.js'
import { models } from './models.js'
import { cockpit } from './interior.js'
import { atmosphere, reflections } from './light.js'
import * as T from 'three'
import { length, frame, wrap, activeTrack } from './race.js'
import { speedPass, skidMarks } from './effects.js'
import { car, texture, haze } from './car.js'
const V = T.Vector3,
  PI = Math.PI
import { createRenderer, graphicsQuality, density, renderGraph } from './render-core.js'
import { updateCamera } from './camera.js'
import { terrain } from './terrain.js'
import { assets, filmScans } from './resources.js'
export { preload, filmScans } from './resources.js'
export function world(canvas, viewport = window, observe, treatment = 'B') {
  const { renderer, software } = createRenderer(canvas)
  const choose = graphicsQuality(software, matchMedia('(pointer:coarse)').matches)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.1, 410)
  scene.fog = new T.FogExp2(0xabbccb, 0.0055)
  assets.alps.mapping = T.EquirectangularReflectionMapping
  scene.environment = assets.alps
  scene.environmentIntensity = 1.04

  const sun = new T.DirectionalLight(0xffedd6, 4.95)
  const ambient = new T.HemisphereLight(0xb7d2ff, 0xa6977f, 1.16)
  scene.add(sun, sun.target, ambient)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -59, right: 59, bottom: -42, top: 42, near: 1, far: 260 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.000165
  sun.shadow.normalBias = 0.022
  const sunDir = new V(0.526, 0.496, -0.692).normalize()
  const shadowRight = new V().crossVectors(new V(0, 1, 0), sunDir).normalize()
  const shadowUp = new V().crossVectors(sunDir, shadowRight)
  function lightAt(f) {
    const focus = sun.target.position.copy(f.p).addScaledVector(f.dir, 32)
    // Keep shadow texels fixed in world space while following the driver.
    for (const axis of [shadowRight, shadowUp]) {
      const cell = (axis === shadowRight ? 118 : 84) / sun.shadow.mapSize.x
      const d = axis.dot(focus)
      focus.addScaledVector(axis, Math.round(d / cell) * cell - d)
    }
    sun.position.copy(focus).addScaledVector(sunDir, 128)
  }
  let course, farSun, currentTrack, capture, foliage, contacts, pitUpdate
  const shared = new Set(Object.values(assets))
  function buildTrack() {
    if (course) {
      farSun?.dispose()
      scene.remove(course)
      const owned = new Set()
      course.traverse((obj) => {
        if (obj.isInstancedMesh) obj.dispose()
        if (!obj.geometry) return
        owned.add(obj.geometry)
        for (const mat of [obj.material].flat()) owned.add(mat)
        for (const v of Object.values(obj.material)) if (v?.isTexture && !shared.has(v)) owned.add(v)
      })
      for (const item of owned) item.dispose()
      capture.dispose()
    }
    course = new T.Group()
    scene.add(course)
    ;({ capture, foliage, contacts, pitUpdate } = terrain(course))
    lastCamera = undefined
    currentTrack = activeTrack
    farSun = activeTrack.id === 'spa' && renderer.capabilities.maxTextures >= 16 ? sectorSun(course) : null
    const alpine = activeTrack.id === 'alpine'
    sky.hills.value = alpine
      ? -1
      : activeTrack.id === 'monza'
        ? 0.018
        : activeTrack.id === 'spa'
          ? 0.093
          : 0.132
    sky.dusk.value = -1
  }
  camera.layers.enable(1)
  camera.layers.enable(4)
  const interior = cockpit(scene, camera, assets, sunDir, treatment)
  const head = driverView()
  const heroes = new Map()
  const cars = [
    null,
    ...[0xdd2114, 0x005de6, 0xff9504, 0x343741, 0x1bb194, 0xe9ff00, 0x9322d6].map((c, i) =>
      car(c, false, (i + 1) % models.length, [9, 17, 29, 32, 55, 77, 83][i]),
    ),
  ]
  scene.add(...cars.slice(1))
  const pool = new Map()
  const defaults = cars.slice()
  const coat = reflections(renderer, scene, cars)
  const detailShadows = bodyShadows(renderer, scene, sunDir)
  function selectVehicle(id) {
    if (cars[0]) scene.remove(cars[0], cars[0].driverSkin)
    if (!heroes.has(id)) {
      const hero = car(models[id].color, true, id)
      detailShadows.fit(hero)
      heroes.set(id, hero)
    }
    const selected = heroes.get(id)
    cars[0] = selected
    scene.add(cars[0], cars[0].driverSkin)
  }
  const flares = []
  for (const [size, color, opacity] of [
    [56, 0xffcb93, 0.07],
    [15, 0xffdfbf, 0.17],
    [7, 0xfff7ce, 0.86],
  ]) {
    const obj = new T.Sprite(
      new T.SpriteMaterial({
        map: haze(0.02, 0.62),
        color,
        opacity,
        fog: false,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    obj.scale.set(size, size, 1)
    scene.add(obj)
    flares.push(obj)
  }
  const sunPos = sunDir
  // Separate low-resolution lighting from the full-size sky visible to the driver.
  const reflectedSky = texture((g) => g.drawImage(assets.daylight.image, 0, 0, 1024, 512), 1024, 512)
  reflectedSky.mapping = T.EquirectangularReflectionMapping
  const twilight = texture((g) => g.drawImage(assets.sunset.image, 0, 0, 1024, 512), 1024, 512)
  twilight.mapping = T.EquirectangularReflectionMapping
  const sky = atmosphere(
    scene,
    assets.alps,
    sunPos,
    assets.rock_face_04Diffuse,
    assets.daylight,
    assets.hills,
  )
  function setLighting(dusk, cloud) {
    if (sky.dusk.value === +dusk && sky.overcast.value === +cloud) return
    const midday = treatment === 'B' && activeTrack.id === 'spa' && !cloud && !dusk
    sky.overcast.value = +cloud
    sky.dusk.value = +dusk
    sky.clouds.value = dusk ? assets.sunset : assets.daylight
    scene.environment = dusk ? twilight : reflectedSky
    scene.environmentIntensity = dusk ? 1.06 : 1.34
    scene.environmentRotation.y = dusk ? Math.PI * 0.627 : Math.PI / 2
    ambient.color.setHex(dusk ? 0xa9bcf6 : 0xb7d2ff)
    ambient.groundColor.setHex(dusk ? 0xb58d76 : 0xa6977f)
    ambient.intensity = dusk ? 0.87 : 1.16
    scene.fog.color.setHex(dusk ? 0xb8a499 : 0xabbccb)
    sun.color.setHex(dusk ? 0xffbe83 : 0xffedd6)
    sun.intensity = dusk ? 6.21 : 4.95
    if (cloud) {
      sky.clouds.value = scene.environment = assets.overcast
      scene.environmentRotation.y = Math.PI / 2
      ambient.color.setHex(0xb6cbf2)
      ambient.groundColor.setHex(0x9b9791)
      scene.fog.color.setHex(dusk ? 0x8895a4 : 0xaebccd)
      sun.color.setHex(dusk ? 0xbdd2f3 : 0xfff4e3)
      sun.intensity = dusk ? 0.46 : 1.04
    }
    if (dusk) sunDir.set(0.233, 0.218, -0.952)
    else if (midday) {
      // The new key enters the cabin from the driver’s side. Rotate
      // the cloud layer and the specular panorama through the same azimuth.
      sunDir.set(0.863, 0.55, -0.258)
      sun.color.setHex(0xfff5e7)
      sun.intensity = 4.94
    } else sunDir.set(0.526, 0.496, -0.692)
    sky.cloudOffset.value = midday
      ? (Math.atan2(-0.692, 0.526) - Math.atan2(-0.258, 0.863)) / (2 * Math.PI)
      : 0
    scene.environmentRotation.y += 2 * Math.PI * sky.cloudOffset.value
    sunDir.normalize()
    shadowRight.set(0, 1, 0).cross(sunDir).normalize()
    shadowUp.crossVectors(sunDir, shadowRight)
    coat.reset()
  }
  const smoke = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: haze(0.08, 0.63), transparent: true, opacity: 0.29, depthWrite: false }),
    40,
  )
  smoke.frustumCulled = false
  scene.add(smoke)
  const renderGuide = guide(scene)
  const tracks = skidMarks(scene),
    blur = renderer.extensions.has('EXT_color_buffer_float') ? speedPass(renderer) : null
  const particles = [],
    dummy = new T.Object3D()
  let quality = -1,
    previous = 0,
    width,
    screenH
  function resize(q, mode, profile, scale) {
    lastScale = scale
    quality = mode
    filmScans(profile.scans && renderer.capabilities.maxTextureSize >= 4096)
    width = viewport.innerWidth
    screenH = viewport.innerHeight
    renderer.shadowMap.enabled = q > 0
    camera.far = q === 0 ? 184 : 420
    scene.fog.density = q === 0 ? 0.008 : 0.00235
    const side = profile.shadow || 1024
    if (sun.shadow.mapSize.x !== side) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(side, side)
    }
    renderer.setPixelRatio(density(profile, width, screenH, viewport.devicePixelRatio, scale, software))
    renderer.setSize(viewport.innerWidth, viewport.innerHeight, false)
    camera.aspect = viewport.innerWidth / viewport.innerHeight
    camera.updateProjectionMatrix()
  }
  let lastCamera, lastScale
  const graph = renderGraph({
    contacts: { execute: ({ race, lift }) => contacts(race.cars, race.wet, cars, lift, race.sunset) },
    shadows: { execute: ({ q, cam }) => detailShadows.update(cars[0], q, cam) },
    reflections: {
      after: ['contacts', 'shadows'],
      execute: ({ profile, race }) => coat(profile, race.wet ? Math.exp(-race.me.dryTime / 50) : 0),
    },
    cockpit: {
      after: ['reflections'],
      execute: (ctx) => {
        cars[0].showNose(ctx.cam === 3)
        ctx.cabin = interior(renderer, ctx.race, cars[0], ctx.shot.driver, ctx.q, ctx.dt)
      },
    },
    wetMirror: {
      after: ['cockpit'],
      execute: ({ f, q, shot }) => capture(renderer, scene, camera, f, q, shot.cockpitStep),
    },
    display: {
      after: ['wetMirror'],
      execute: ({ race, q, cam, mode, cut, dt, cabin, shot }) => {
        if (!q || !blur) return renderer.render(scene, camera)
        blur(
          scene,
          camera,
          race.me.v * (1 - shot.cinema * 0.68),
          q,
          sunPos,
          race.time,
          cam === 3,
          shot.lens,
          race,
          cars,
          shot.orbitFocus,
          mode === 5 ? 1 : mode,
          cut ? 0 : dt,
          cabin,
        )
      },
    },
  })
  function draw(race, cam, q, dt) {
    const cloud = activeTrack.id === 'spa' && race.wet && !race.drying
    const reset =
      sky.overcast.value !== +cloud ||
      currentTrack !== activeTrack ||
      lastCamera !== cam ||
      sky.dusk.value !== +!!race.sunset ||
      cars[0]?.model !== (race.model || 0)
    if (currentTrack !== activeTrack) buildTrack()
    if (!dt || sky.dusk.value !== +!!race.sunset) coat.reset()
    setLighting(!!race.sunset, cloud)
    const { mode, profile, scale } = choose(q, dt)
    q = profile.tier
    const resized =
      lastScale !== scale ||
      mode !== quality ||
      width !== viewport.innerWidth ||
      screenH !== viewport.innerHeight
    if (resized) resize(q, mode, profile, scale)
    if (cars[0]?.model !== (race.model || 0)) selectVehicle(race.model || 0)
    const me = race.me,
      f = frame(me.s)
    const sectorLight =
      activeTrack.id === 'spa'
        ? T.MathUtils.smoothstep(me.s, 510, 710) * (1 - T.MathUtils.smoothstep(me.s, 1190, 1360))
        : 0
    scene.fog.density = !q ? 0.008 : 0.00235 - 0.00094 * sectorLight
    farSun?.update(renderer, sunDir, f.p, q === 2 ? sectorLight : 0)
    // Keep the solar key and IBL, reduce the duplicate diffuse sky term
    // under the woodland canopy and the covered terraces.
    ambient.intensity = (race.sunset ? 0.87 : 1.16) * (1 - 0.31 * sectorLight)
    scene.environmentIntensity = (race.sunset ? 1.06 : 1.34) * (1 - 0.14 * sectorLight)
    if (cloud) {
      ambient.intensity = race.sunset ? 0.43 : 0.78
      scene.environmentIntensity = race.sunset ? 0.37 : 0.86
    }
    const serviceLift =
      race.pit.phase === 'service' && race.pit.plan.tyres
        ? 0.098 * Math.min(1, race.pit.remaining * 2, (race.pit.duration - race.pit.remaining) * 2)
        : 0
    cars.forEach((g, i) => {
      const c = race.cars[i]
      if (i && c) {
        const id = race.online ? c.model : defaults[i].model
        const key = i + ':' + id
        if (g.model !== id || !!g.remote !== !!race.online) {
          scene.remove(g)
          if (race.online && !pool.has(key)) {
            const guest = car(models[id].color, false, id)
            guest.remote = true
            pool.set(key, guest)
          }
          g = cars[i] = race.online ? pool.get(key) : defaults[i]
          scene.add(g)
        }
      }
      g.visible = !!c && Math.abs(wrap(c.s - me.s + length / 2, length) - length / 2) < (q ? 210 : 110)
      if (!g.visible) return
      const a = frame(c.s)
      const lift = i === 0 ? serviceLift : 0
      g.position.copy(a.at(c.x, 0.008 + lift))
      g.rotation.order = 'YXZ'
      // Transform forward and lateral grades into the actual vehicle axes.
      const grade = a.dir.y,
        cos = Math.cos(c.heading),
        sin = Math.sin(c.heading)
      g.rotation.set(
        Math.asin(grade * cos + a.bank * sin),
        a.yaw - c.heading,
        Math.atan(a.bank * cos - grade * sin),
      )
      g.update(c, me, lift, q)
    })
    cars[0].dipped?.(race.wet || race.sunset ? sectorLight : 0)
    const shot = updateCamera(camera, cars, race, cam, dt, lastCamera, head)
    cars[0].selectPanels?.(camera, renderer.domElement.height, cam === 3)
    lastCamera = cam
    lightAt(f)
    flares.forEach((o) => {
      o.visible = !race.plain && !cloud
      o.position.copy(camera.position).addScaledVector(sunPos, 350)
    })
    const dust = me.off > 0.2
    if (race.time < previous) particles.length = 0
    if ((dust || me.slip > 0.46) && me.v > 7 && dt > 0) {
      const p = f.at(me.x + (Math.random() > 0.5 ? 0.87 : -0.87), 0.21).addScaledVector(f.dir, -2.2)
      particles.unshift({ p, age: 0, dust })
      if (particles.length > 40) particles.pop()
    }
    // Fine road spray from the wheel contact patches of the drivers ahead.
    if (race.wet && q > 0 && dt > 0) {
      for (const c of race.cars) {
        if (
          !c.i ||
          c.v < 18 ||
          Math.abs(wrap(c.s - me.s + length / 2, length) - length / 2) > 48 ||
          Math.random() > c.wet * 0.65
        )
          continue
        const a = frame(c.s - 2.28)
        const p = a.at(c.x + (Math.random() > 0.5 ? 0.88 : -0.88), 0.12)
        particles.unshift({ p, age: 0, spray: true })
      }
      particles.length = Math.min(40, particles.length)
    }
    previous = race.time
    smoke.count = 0
    for (const a of particles) {
      a.age += dt
      if (a.age > 0.68) continue
      dummy.position.copy(a.p)
      dummy.position.y += a.age * (a.spray ? 0.55 : 1)
      dummy.quaternion.copy(camera.quaternion)
      dummy.scale.setScalar(0.3 + Math.sin((a.age / 0.68) * PI) * (a.spray ? 1.12 : 2.1))
      if (a.spray) {
        dummy.scale.x *= 1.6
        dummy.scale.y *= 0.54
      }
      dummy.updateMatrix()
      smoke.setMatrixAt(smoke.count, dummy.matrix)
      smoke.setColorAt(smoke.count++, new T.Color(a.dust ? 0xb3976d : a.spray ? 0x898581 : 0xced3db))
    }
    smoke.instanceMatrix.needsUpdate = true
    if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true
    foliage(me.s, race.time, q, camera)
    if (!race.replay) tracks(race)
    renderGuide(race, cam)
    pitUpdate(race)
    graph({ race, q, cam, mode, profile, cut: reset || resized, dt, f, shot, lift: serviceLift })
  }
  observe?.({ renderer, camera, scene, cars, quality: () => quality })
  return draw
}
