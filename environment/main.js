import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { streams, measure } from '../src/visual/stream.js'
import { materialLibrary } from '../src/visual/materials.js'
import { vehicleLOD } from '../src/visual/vehicle.js'
import { bay } from '../src/visual/bay.js'
import { landscape, woodland } from '../src/visual/outdoor.js'
import { daylight, probe } from '../src/r2/light.js'
import { linearComposite } from '../fidelity/composite.js'
import { devices } from '../src/input.js'
import { soundInit, silence, updateSound } from '../src/sound.js'
import { Driver, dt } from './drive.js'
import { placement, grade, clamp, sin, cos, ease, PI } from './site.js'
import { views } from './cameras.js'
import { civil } from './geometry.js'
import { stands } from './stands.js'
const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  params = new URLSearchParams(location.search)
const compact = params.get('mode') !== 'reference',
  capture = params.has('capture')
const now = () => performance.now(),
  startAt = now(),
  state = document.body.dataset
const vec = (x, y, z) => new T.Vector3(x, y, z)
const cams = views.map((v, i) => new Option(String(i + 1).padStart(2, '0') + ' · ' + v.label, i + 1))
$('view').replaceChildren(...cams)
$('mode').value = compact ? 'realtime' : 'reference'
function status(n, msg) {
  $('status').textContent = msg
  document.querySelector('progress').value = n
}
function fail(err) {
  state.error = String(err)
  $('loader').hidden = false
  status(0, 'Сцена недоступна. Проверьте WebGL 2 и подключение к сети.')
  const b = document.createElement('button')
  b.textContent = 'Повторить'
  b.onclick = () => location.reload()
  $('loader').append(b)
  console.error(err)
}
async function run() {
  const r = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    antialias: false,
    preserveDrawingBuffer: capture,
  })
  r.info.autoReset = false
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFShadowMap
  r.toneMapping = T.AgXToneMapping
  r.toneMappingExposure = 2 ** -0.25
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(52, 1, 0.059, 1600),
    orbit = new OrbitControls(eye, canvas)
  orbit.minDistance = 0.26
  orbit.maxDistance = 350
  orbit.maxPolarAngle = PI * 0.94
  orbit.enableDamping = false
  let dirty = true,
    gate = 0,
    opening = false,
    gear = false,
    mode = 'orbit',
    active = 1,
    clock = 0,
    acc = 0,
    locked = false
  const driver = new Driver(),
    held = new Set(),
    noCar = { value: false },
    wind = { value: 0 },
    tools = streams(r, compact)
  const lib = materialLibrary('day', noCar),
    hero = vehicleLOD(tools, lib, compact)
  const yard = new T.Group(),
    plants = new T.Group()
  scene.add(hero.root, yard, plants)
  const gl = r.getContext(),
    adapter = gl.getExtension('WEBGL_debug_renderer_info')
  const info = {
    mode: $('mode').value,
    adapter: adapter ? gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL) : 'WebGL2',
  }
  status(10, 'Porsche 911 · Подготовка модели')
  const roomLoad = tools.load('../fidelity/day.hdr')
  const houseLoad = roomLoad.then((room) => bay(scene, tools, lib, compact, room))
  const openWorld = Promise.all([
    landscape(yard, tools, compact, civil()),
    woodland(plants, tools, stands(), wind),
  ])
  const [room, sky, lutBytes] = await Promise.all([
    roomLoad,
    tools.load('../assets/r2-day.hdr'),
    fetch('../fidelity/display.rgba').then((q) => q.arrayBuffer()),
    hero.init(),
  ])
  room.mapping = T.EquirectangularReflectionMapping
  const lut = new T.Data3DTexture(new Uint8Array(lutBytes), 48, 48, 48)
  lut.minFilter = lut.magFilter = T.LinearFilter
  lut.needsUpdate = true
  const display = linearComposite(r, lut, -0.25, !compact)
  const light = daylight(scene, sky, compact ? 1536 : 3072),
    sun = scene.children.find((o) => o.isDirectionalLight)
  scene.fog.density = 0.00214
  status(48, 'Ворота и свет · Бокс 04')
  const house = await houseLoad
  status(63, 'Подъезд и лесной участок')
  const [, visibility] = await openWorld
  const marked = now()
  info.assetsMs = Math.round(marked - startAt)
  info.decodeMs = tools.decode
  const applyReflection = hero.root.reflect
  let outdoorProbe = null
  hero.root.reflect = (t) => {
    outdoorProbe = t
  }
  // Reuse the production cubemap but keep the fixed bay probe inside.
  // A real cube pass is needed only after entering the track.

  const outside = hero.root
  const captureEnv = probe(r, scene, outside)
  hero.root.reflect = applyReflection
  let probeAt = -1000,
    probePhase = 0,
    lastDraw = 0
  const pointShadow = new T.Mesh(
    new T.PlaneGeometry(5.15, 2.38),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;
  void main(){vec2 q=abs(v-.5)*vec2(5.15,2.38);vec2 d=max(vec2(0.),q-vec2(1.48,.5));
  float a=1.-smoothstep(.0,.63,length(d));float tread=1.-smoothstep(.07,.24,length(q-vec2(1.2,.77)));
  gl_FragColor=vec4(.001,.002,.003,.61*a+.65*tread);}`,
    }),
  )
  pointShadow.rotation.x = -PI / 2
  hero.root.add(pointShadow)
  pointShadow.position.y = 0.019
  function resize(w = innerWidth, h = innerHeight) {
    r.setSize(w, h, false)
    eye.aspect = w / h
    eye.updateProjectionMatrix()
    dirty = true
  }
  resize()
  function aim(a, b, mm) {
    eye.fov = (2 * Math.atan(18 / (mm * eye.aspect)) * 180) / PI
    eye.position.copy(a)
    orbit.target.copy(b)
    eye.lookAt(b)
    eye.updateProjectionMatrix()
    if (mode === 'orbit') orbit.update()
  }
  function pose(c) {
    const { p, a } = placement(c.s, c.x)
    const theta = a + c.heading
    const forward = vec(cos(theta), grade(c.s) * cos(c.heading), sin(theta)).normalize()
    const right = vec(-sin(theta), 0, cos(theta)),
      car = hero.root
    car.position.fromArray(p)
    car.position.y += 0.003
    car.rotation.set(grade(c.s) * sin(c.heading), PI - theta, -Math.atan(forward.y), 'YZX')
    if (mode !== 'orbit') {
      const at = (d, h, l = 0) =>
        car.position
          .clone()
          .addScaledVector(forward, d)
          .addScaledVector(right, l)
          .addScaledVector(vec(0, 1, 0), h)
      if (mode === 'seat') aim(at(0.052, 1.026, -0.36), at(13, 0.998, 0.24), 19)
      else if (mode === 'bonnet') aim(at(1.09, 1.18), at(14, 0.79), 22)
      else {
        const dist = clamp(c.s + 4.18, 3.8, 6.81)
        aim(at(-dist, 1.84 + 0.56 * ease(3, 14, c.s)), at(1.35, 0.8), c.s < 4 ? 23 : 28)
      }
    }
    noCar.value = Math.abs(c.s) + Math.abs(c.x) > 0.3
    pointShadow.visible = noCar.value
    house.door(ease(0, 1, gate))
    const centre = mode === 'orbit' ? orbit.target : car.position
    house.group.visible = centre.length() < 103 || eye.position.length() < 80
    visibility(centre)
    const garage = centre.length() < 8 && eye.position.length() < 11
    plants.visible = !garage || gate > 0 || eye.position.x > 2.9
    if (garage && gate === 0 && eye.position.x > orbit.target.x) plants.visible = false
    // Follow the measured track position, with a snapped orthographic shadow grid.
    light.follow({ p: centre, dir: forward })
    car.visible = eye.position.distanceTo(car.position) < 370
    hero.update(c, eye, canvas.height, capture && locked)
    return car.position
  }
  function render() {
    const t = now(),
      c = driver.c
    r.info.reset()
    const p = pose(c)
    const inside = c.s < 5
    // Separate the enclosed bay, the threshold and the open circuit. A probe
    // centred in the apron can see both sides of the workshop envelope.
    const roadProbe = c.s >= 18 && (!compact || params.has('probe'))
    if (!roadProbe) {
      probeAt = -1000
      probePhase = 0
    }
    if (roadProbe && hero.root.visible) {
      if (Math.abs(probeAt - c.s) > 7 || probePhase > 0) {
        const jump = Math.abs(probeAt - c.s) > 17 || !gear
        if (!probePhase) probeAt = c.s
        // Exclude fine understory and distant clusters from the reflection pass.
        const muted = []
        for (const o of plants.children)
          if (o.visible) {
            const b = o.boundingSphere
            if (!o.castShadow || b.center.distanceTo(p) > b.radius + 62) {
              o.visible = false
              muted.push(o)
            }
          }
        const shadows = r.shadowMap.enabled
        r.shadowMap.enabled = false
        captureEnv(c.s, jump ? 0 : dt)
        r.shadowMap.enabled = shadows
        for (const o of muted) o.visible = true
        probePhase = jump ? 0 : (probePhase + 1) % 3
      }
    }
    const env = inside ? room : roadProbe && outdoorProbe && probeAt > -999 ? outdoorProbe : sky
    hero.setEnv(env)
    const rot = inside ? PI / 2 : env === sky ? scene.environmentRotation.y : 0
    hero.root.traverse((m) => {
      if (m.isMesh && m.material.envMapRotation) {
        m.material.envMapRotation.y = rot
        m.material.envMapIntensity = inside ? 1.53 : env === sky ? 2.13 : 1
      }
    })
    if (display) display(scene, eye)
    else r.render(scene, eye)
    info.cpuSubmitMs = +(now() - t).toFixed(2)
    info.lod = hero.root.userData.lod
    info.frame = (info.frame || 0) + 1
    state.frame = info.frame
    state.station = c.s.toFixed(2)
    state.lateral = c.x.toFixed(2)
    state.mode = mode
    state.gate = gate
    state.speed = c.v.toFixed(2)
    state.view = active
    if (!$('stats').hidden || capture) {
      Object.assign(info, measure(scene, r, tools.images))
      $('stats').textContent = [
        info.lod + ' · ' + info.calls + ' calls',
        info.submitted.toLocaleString('ru') + ' треуг. за кадр',
        info.texturesMiB + ' МиБ текстур',
        info.cpuSubmitMs + ' мс · CPU',
        c.s.toFixed(1) + ' м · ' + (driver.controls.last.kind || 'keyboard'),
      ].join('\n')
    }
    $('meter').textContent = Math.round(c.s) + ' / 268 м'
    $('speed').textContent = Math.round(c.v * 3.6)
    $('gear').textContent = c.reverse ? 'R' : c.ratio
    if (gear)
      $('info').textContent =
        driver.contact ||
        (driver.controls.last.kind === 'gamepad'
          ? 'RT / LT · газ и тормоз   /   Y · камера   /   B · назад   /   Start · осмотр'
          : 'WASD · газ, тормоз, руль   /   B · назад   /   C · камера   /   Esc · осмотр')
    dirty = false
  }
  function refresh() {
    orbit.enabled = mode === 'orbit'
    $('free').textContent = mode === 'orbit' ? 'Камера C' : 'Осмотр'
    $('start').textContent = gear
      ? 'Остановиться'
      : gate < 1
        ? opening
          ? 'Ворота поднимаются'
          : 'Открыть ворота ↵'
        : 'Завести ↵'
    $('start').disabled = opening
    document.body.classList.toggle('running', gear)
    if (!gear)
      $('info').textContent =
        'Мышь · осмотр   /   WASD и Q E · полёт   /   C · камера   /   H · скрыть   /   I · данные'
    dirty = true
  }
  function select(n) {
    gear = false
    opening = false
    mode = 'orbit'
    silence()
    held.clear()
    acc = 0
    const v = views[(active = n) - 1]
    $('view').value = n
    gate = v.open ? 1 : 0
    const c = driver.reset(v.s)
    if (v.reverse) c.heading = PI
    orbit.enabled = true
    aim(vec(...v.eye), vec(...v.aim), v.mm)
    refresh()
  }
  select(clamp(Math.floor(+params.get('view') || 1), 1, 16))
  function action() {
    if (opening) return
    if (gate < 1) {
      if (mode === 'orbit' && active === 1) {
        const v = views[1]
        aim(vec(...v.eye), vec(...v.aim), v.mm)
      }
      opening = true
      refresh()
      return
    }
    if (!gear) {
      mode = driver.c.s < 11 ? 'seat' : 'chase'
      gear = true
      driver.controls.reset()
      soundInit()
    } else {
      gear = false
      mode = 'orbit'
      silence()
      driver.park()
    }
    held.clear()
    refresh()
    orbit.update()
  }
  function camera() {
    mode =
      mode === 'orbit'
        ? driver.c.s < 8
          ? 'seat'
          : 'chase'
        : mode === 'seat'
          ? 'bonnet'
          : mode === 'bonnet'
            ? 'chase'
            : 'seat'
    refresh()
  }
  function inspect() {
    if (gear) action()
    else if (mode === 'orbit') camera()
    else {
      mode = 'orbit'
      refresh()
      orbit.update()
    }
  }
  function hide() {
    document.body.classList.toggle('clean')
  }
  const fullscreen = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.().catch(() => {})
  $('start').onclick = action
  $('free').onclick = inspect
  $('clean').onclick = hide
  $('screen').onclick = fullscreen
  $('reset').onclick = () => select(1)
  $('view').onchange = (e) => {
    select(+e.target.value)
    canvas.focus()
  }
  $('mode').onchange = (e) => location.assign('./?mode=' + e.target.value + '&view=' + active)
  $('screen').hidden = !document.fullscreenEnabled
  const input = (key, down) => {
    if (down) held.add(key)
    else held.delete(key)
    if (gear) driver.controls.keyboard.enqueue(key, down, clock)
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.tagName === 'SELECT') return
    const k = e.code
    if (k === 'Enter' && ['A', 'BUTTON'].includes(e.target.tagName)) return
    if (k.startsWith('Arrow') || ['Enter', 'Space'].includes(k)) e.preventDefault()
    if (e.repeat) return
    if (k === 'Enter') action()
    else if (k === 'KeyR') select(1)
    else if (k === 'KeyC') camera()
    else if (k === 'KeyH') hide()
    else if (k === 'KeyF') fullscreen()
    else if (k === 'KeyI') $('stats').hidden = !$('stats').hidden
    else if (k === 'Escape' && (gear || mode !== 'orbit')) inspect()
    else input(k, true)
    dirty = true
  })
  document.addEventListener('keyup', (e) => input(e.code, false))
  document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => canvas.focus()))
  document.querySelectorAll('[data-key]').forEach((b) => {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      input(b.dataset.key, true)
    }
    b.onlostpointercapture = () => input(b.dataset.key, false)
  })
  window.onresize = () => resize()
  window.onblur = () => {
    held.clear()
    driver.controls.reset()
    if (gear) action()
  }
  orbit.addEventListener('change', () => (dirty = true))
  canvas.ondblclick = () => {
    if (document.body.classList.contains('clean')) hide()
  }
  let last = now(),
    buttons = []
  function tick(t) {
    const elapsed = clamp((t - last) / 1000, 0, 0.12)
    last = t
    const pads = devices(),
      pad = pads.find((p) => p.mapping === 'standard')
    if (pad && !gear && !opening)
      $('info').textContent =
        'Start · ворота и запуск   /   Стики · осмотр   /   LB / RB · высота   /   Y · камера'
    const hit = (i) => pad?.buttons[i]?.pressed && !buttons[i]
    if (hit(9)) action()
    else if (hit(3)) camera()
    else if (hit(8)) select(1)
    else if (!gear && hit(0)) action()
    buttons = pad?.buttons.map((k) => k.pressed) || []
    if (opening) {
      gate = Math.min(1, gate + elapsed * 0.56)
      if (gate >= 1) {
        opening = false
        refresh()
      }
      dirty = true
    }
    if (gear) {
      acc += elapsed
      while (acc >= dt) {
        driver.tick(pads, clock)
        clock += dt * 1000
        acc -= dt
      }
      updateSound(
        { sound: true, volume: 0.22, cam: mode === 'seat' ? 3 : 1 },
        { me: driver.c, model: 0, pit: { active: false }, impact: 0 },
        driver.controls.last,
      )
      dirty = true
    } else if (mode === 'orbit') {
      const key = (a, b) => +held.has(a) - +held.has(b)
      const axis = (i) => (Math.abs(pad?.axes[i] || 0) > 0.16 ? pad.axes[i] : 0)
      const walk = key('KeyW', 'KeyS') - axis(1),
        strafe = key('KeyD', 'KeyA') + axis(0),
        lift =
          key('KeyE', 'KeyQ') + Number(pad?.buttons[5]?.pressed || 0) - Number(pad?.buttons[4]?.pressed || 0)
      if (walk || strafe || lift) {
        const v = eye
          .getWorldDirection(vec())
          .multiplyScalar(walk)
          .addScaledVector(vec(1, 0, 0).applyQuaternion(eye.quaternion), strafe)
        v.y += lift
        v.multiplyScalar(elapsed * (held.has('ShiftLeft') ? 26 : 5))
        eye.position.add(v)
        orbit.target.add(v)
        orbit.update()
        dirty = true
      }
      if (axis(2) || axis(3)) {
        const v = new T.Spherical().setFromVector3(eye.position.clone().sub(orbit.target))
        v.theta -= axis(2) * elapsed * 1.6
        v.phi = clamp(v.phi + axis(3) * elapsed * 1.6, 0.04, 2.88)
        eye.position.setFromSpherical(v).add(orbit.target)
        orbit.update()
        dirty = true
      }
    }
    if (dirty || (!document.hidden && now() - lastDraw > 110 && eye.position.length() > 7)) {
      wind.value = t * 0.001
      render()
      lastDraw = now()
    }
    requestAnimationFrame(tick)
  }
  status(87, 'Подготовка материалов')
  pose(driver.c)
  await r.compileAsync(scene, eye)
  info.warmupMs = Math.round(now() - marked)
  render()
  info.toFirstMs = Math.round(now() - startAt)
  performance.mark('lab-ready')
  state.stage = 'ready'
  $('loader').hidden = true
  if (capture) {
    document.body.classList.add('clean')
    window.lab = {
      info,
      read() {
        return { ...info, ...measure(scene, r, tools.images) }
      },
      draw(n, w, h) {
        locked = true
        resize(w, h)
        select(n)
        wind.value = 0
        render()
      },
      start() {
        select(1)
        opening = false
        gear = true
        mode = 'seat'
        gate = 1
        refresh()
      },
      trace(samples, cam) {
        for (const [steer, gas, brake] of samples)
          driver.tick([
            {
              mapping: 'standard',
              id: 'Virtual test pad',
              axes: [steer, 0, 0, 0],
              buttons: Array.from({ length: 16 }, (_, i) => ({ value: i === 7 ? gas : i === 6 ? brake : 0 })),
            },
          ])
        mode = cam
        wind.value += samples.length / 120
        render()
        return [driver.c.s, driver.c.x, driver.c.v]
      },
      command: input,
      gate(f) {
        gate = f
        render()
      },
      resize,
    }
  } else {
    last = now()
    requestAnimationFrame(tick)
  }
}
run().catch(fail)
