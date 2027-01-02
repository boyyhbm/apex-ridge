// Production entry shares a single Three runtime, the same native shell,
// profile, routing, races and socket as the game. Only the home view is replaced.
import '../src/main.js'
import shots from './shots.json'
import * as T from 'three'
import { graphics, profile, calibrate } from './adaptive.js'
import { parkScene } from './scene.js'
import { overview, park, times, period } from './registry.js'
import { checkGrid, prefs, load } from '../atelier/services.js'
import { acoustics } from './acoustics.js'
import { plate, passport, hints, padStyle, $ } from './ui.js'

const root = $('park'),
  menu = $('menu'),
  dialog = $('modal'),
  audio = acoustics()
const stored = load('apex.world')
// Review links are one-shot camera cues, never a saved quality override.
const viewIndex = Number(new URLSearchParams(location.search).get('view')) - 1
let inspection = shots[viewIndex]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const opt = {
  time: inspection?.[2] ?? (times[stored.time] ? stored.time : 1),
  ...graphics(stored),
  fast: stored.fast ?? (reduced || !!prefs().still),
}
const save = () => {
  try {
    localStorage.setItem('apex.world', JSON.stringify({...stored,...opt}))
  } catch {}
}
plate(root, opt, audio)
const byId = (id) => park.find((s) => s.id === id)
const pin = (id) => $('pin-' + id),
  panel = $('pk-panel'),
  veil = $('pk-veil'),
  world = $('pk-world')
const active = () => !root.hidden && !dialog.open
const state = (name) => {
  root.dataset.state = name
}
const current = () => root.dataset.state
const clamp = T.MathUtils.clamp
let id = 'drive',
  rig,
  controller,
  raf = 0,
  clock = 0,
  previous = 0,
  target = [...overview],
  pose = [...overview]
let input = matchMedia('(pointer:coarse)').matches ? 'touch' : 'key',
  idle = 0,
  close = false,
  detailView = false,
  flight,
  visited = false,
  lastScreen,
  gridStop,
  noticeTimer
let drag,
  hover,
  hoverStart,
  press = 0
let pendingRelease,
  away = false,
  failed = false,
  ready = false,
  focusPower = 0.24
const positions = new Map()
function notice(s) {
  const node = $('pk-notice')
  node.hidden = false
  node.textContent = s
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (node.hidden = true), 3400)
}
function describe() {
  const s = byId(id)
  const exhibit = detailView && id==='studio'
  $('pk-zone').textContent=({drive:'Главный павильон',studio:'Сервисный центр',cars:'Автогалерея',circuits:'Гоночный паддок',online:'Центр соревнований',settings:'Инженерный центр'})[id]
  $('pk-title').textContent = exhibit ? 'Сервис · 04' : s.title
  $('pk-load-go').textContent = s.title
  $('pk-sub').textContent =
    (exhibit ? 'Экспонат · Porsche 911 GT3 RS 4.0 (997)' : s.hint) + (id === 'online' ? '  ·  ' + $('pk-grid').querySelector('small').textContent : '')
  for (const d of park) pin(d.id).setAttribute('aria-pressed', String(d.id === id))
  $('pk-time').querySelector('span').textContent =
    opt.time === 4 ? 'Авто · ' + times[period(opt.time)] : times[opt.time]
}
function refresh() {
  gridStop?.()
  if (!ready || !active() || document.hidden) return
  gridStop = checkGrid(({ text, color }) => {
    $('pk-grid').querySelector('i').style.background = color
    $('pk-grid').querySelector('small').textContent = text
    pin('online').dataset.available = String(text.includes('мс'))
    describe()
  })
}
setInterval(refresh, 60000)
addEventListener('online', refresh)
addEventListener('offline', refresh)
function mode(d) {
  if (input === d) return
  input = d
  root.toggleAttribute('data-pad', d === 'pad' || d === 'ps')
  hints(d, close, detailView)
}
function detailed(flag) {
  close = flag
  detailView = false
  root.toggleAttribute('data-close', flag)
  hints(input, close)
}
function focus(key, reason = 'Focus', follow = true) {
  wake()
  if (!byId(key) || flight || !active() || !panel.hidden) return
  const changed = key !== id
  id = key
  idle = clock
  if (changed) audio.cue(reason === 'Hover' ? 'hover' : 'focus')
  if (ready && !failed) state(reason)
  if (reason !== 'Hover') pin(id).focus({ preventScroll: true })
  describe()
  if (!follow || failed) return
  const s = byId(id)
  if (changed) {
    detailView = false
    hints(input,close)
    describe()
  }
  if (close) target = [...s.camera]
  else {
    target = overview.map((v, i) => T.MathUtils.lerp(v, s.camera[i], i === 3 ? 0.048 : 0.036))
  }
  focusPower = 0.78
}
const inspections = {studio:18,drive:20,cars:19,circuits:7,online:8,settings:17}
function zoom() {
  if (flight || failed || !ready) return
  if (close && !detailView) {
    detailView = true
    target = [...(id === 'online' || id === 'settings' ? byId(id).entry : shots[inspections[id]-1][1])]
    hints(input,close,detailView)
  } else {
    detailed(!close)
    target = close ? [...byId(id).camera] : [...overview]
  }
  describe()
  state(close ? 'Selected' : 'Returning')
  idle = clock
  focusPower = close ? 1 : 0.4
  audio.cue(close ? 'space' : 'back')
}
function reset() {
  if (pendingRelease) {
    clearInterval(pendingRelease)
    pendingRelease = null
  }
  if (flight) {
    flight = null
    veil.style.opacity = 0
  }
  if (!panel.hidden) {
    togglePanel()
    return
  }
  if (root.hasAttribute('data-clean')) {
    clean()
    return
  }
  detailed(false)
  describe()
  target = [...overview]
  state('Returning')
  idle = clock
  focusPower = 0.34
  pin(id).focus({ preventScroll: true })
  audio.cue('back')
}
function manual(dx, dy, zoom = 0) {
  if (flight || !panel.hidden || !ready || failed) return
  const bound = (value, lo, hi, delta) => clamp(value + delta, Math.min(value, lo), Math.max(value, hi))
  // Stay in the aisle on the inside of the curtain wall.
  if (detailView && id === 'cars') {
    target[4] = clamp(target[4] + dx, -.82, -.65)
    target[5] = clamp(target[5] + dy, 1, 21)
    target[3] = clamp(target[3] * Math.exp(zoom), 6.2, 8.7)
    idle = clock
    state('Selected')
    return
  }
  const bay = detailView && id==='studio'
  target[4] = bound(target[4], bay ? -.96 : -1.07, bay ? .03 : 1.07, dx)
  target[5] = bound(target[5], detailView ? 1 : close ? 8 : 9, bay ? 14 : 39, dy)
  target[3] = bound(target[3], bay ? 4.8 : detailView ? 13 : close ? 32 : 68, bay ? 13 : close ? 137 : 229, target[3] * Math.expm1(zoom))
  idle = clock
  state('Selected')
}
function clean() {
  root.toggleAttribute('data-clean')
  const hide = root.hasAttribute('data-clean')
  $('pk-reveal').hidden = !hide
  $('pk-reveal').classList.toggle('touch', input === 'touch')
  root.querySelector('.pk-overlay').inert = hide
  if (!hide) pin(id).focus({ preventScroll: true })
}
function togglePanel() {
  const show = panel.hidden
  panel.hidden = !show
  root.querySelector('.pk-overlay').inert = show
  if (show) $('pk-light').focus()
  else {
    pin(id).focus({ preventScroll: true })
    if (qualityChanged) enter(false)
  }
}
let qualityChanged = false
function periodChange(i) {
  opt.time = i
  $('pk-light').selectedIndex = i
  describe()
  save()
  audio.cue('space')
}
$('pk-light').onchange = (e) => periodChange(e.target.selectedIndex)
$('pk-level').onchange = (e) => {
  const i=e.target.selectedIndex
  opt.mode=['eco','auto','custom'][i-5]||'preset'
  opt.eco=opt.mode==='eco'
  if(opt.eco)opt.quality=0
  if(i<5)opt.quality=i
  if(i===7)opt.quality=$('pk-detail').selectedIndex
  $('pk-custom').hidden=i!==7
  forceCalibration=i===6
  updateQuality()
}
let forceCalibration=false
function legend(){
  const p=profile(opt)
  $('pk-result').textContent=(forceCalibration?'Калибровка при закрытии':(p.eco?'ECO':['Low','Medium','High','Ultra','Cinematic'][p.level])+' · '+(p.fps?p.fps+' FPS':'Без лимита')+(opt.battery?' · Экономия':''))
}
legend()
function updateQuality(){
  legend()
  qualityChanged=true
  save()
}
for(const name of ['detail','scale','shadows','dynamic','fps','battery']) $('pk-'+name).onchange=({target:n})=>{
  if(name==='detail')opt.quality=n.selectedIndex
  else opt[name]=n.type==='checkbox'?n.checked:n.value===''?null:Number(n.value)
  updateQuality()
}
$('pk-fast').onchange = (e) => {
  opt.fast = e.target.checked
  save()
}
$('pk-load-go').onclick=()=>confirm(id)
$('pk-load-grid').onclick=()=>confirm('online')
$('pk-close').onclick = togglePanel
$('pk-mix').onclick = togglePanel
$('pk-time').onclick = () => periodChange((opt.time + 1) % times.length)
$('pk-grid').onclick = () => confirm('online')
$('pk-pilot').onclick = () => handoff('pilot')
$('pk-controls').onclick = () => handoff('controls')
$('pk-setup').onclick = () => confirm('settings')
$('pk-reveal').onclick = clean
$('pk-full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notice('Для полного экрана нажмите F или коснитесь значка')
  }
}
$('pk-hints').onclick = (e) => {
  const fn = { enter: () => confirm(id), reset, move: () => cycle(1), zoom, look: clean }
  fn[e.target.closest('button')?.dataset.pk]?.()
}
for (const s of park) {
  const button = pin(s.id)
  button.onpointerenter = (e) => {
    if (!window.parkSurvey && e.pointerType === 'mouse' && !drag && !close && ready && !flight) focus(s.id, 'Hover')
  }
  button.onclick = () => confirm(s.id)
  button.onfocus = () => {
    if (!flight && id !== s.id) focus(s.id, 'Focus')
  }
}
function confirm(key) {
  if (flight) return handoff(flight.dest)
  if (!byId(key)) return
  focus(key, 'Confirmed', false)
  audio.cue('enter')
  const d = byId(key)
  if (opt.fast || !ready || failed) return handoff(d.destination)
  flight = {
    dest: d.destination,
    from: [...pose],
    start: performance.now(),
    duration: key === 'settings' ? 430 : close ? 670 : 1080,
    via: d.camera,
    end: d.entry,
  }
  state('Confirmed')
  focusPower = 1
}
function handoff(dest) {
  // Do not feed the same held A/Cross into the native game's Start button.
  if (root.hasAttribute('data-pad') && [...navigator.getGamepads()].some((p) => p?.buttons[0]?.pressed)) {
    flight = null
    if (!pendingRelease)
      pendingRelease = setInterval(() => {
        if ([...navigator.getGamepads()].some((p) => p?.buttons[0]?.pressed)) return
        clearInterval(pendingRelease)
        pendingRelease = null
        if (active()) handoff(dest)
      }, 35)
    return
  }
  const button = $(dest)
  if (!button) return notice('Раздел недоступен')
  flight = null
  if (dest === 'settings' || dest === 'controls') {
    state('Selected')
    veil.style.opacity = 0
    target = [...overview]
    detailed(false)
    button.click()
    return
  }
  away = true
  visited = true
  leave(dest!=='studio')
  menu.hidden = false
  button.click()
  if (menu.dataset.screen === 'home') {
    away = false
    enter(true)
  }
}
let reclaim
function discard() {
  clearTimeout(reclaim)
  controller?.abort()
  rig = null
  delete window.parkSurvey
  world.replaceChildren()
}
function leave(keep=false) {
  cancelAnimationFrame(raf)
  raf = 0
  ready = false
  root.hidden = true
  clearTimeout(hoverStart)
  hover = null
  gridStop?.()
  audio.pause()
  if (keep && rig && !failed) {
    // No park frames while a screen owns focus. Explicit hand-off before
    // opening the showroom or race, bounded retention on short round trips.
    reclaim=setTimeout(discard,30000)
  } else discard()
  document.body.classList.remove('park-boot')
}
async function enter(returning) {
  cancelAnimationFrame(raf)
  clearTimeout(reclaim)
  const cached=returning && rig && !controller.signal.aborted && !rig.renderer.getContext().isContextLost()
  if (!cached) discard()
  const token = cached ? controller : (controller = new AbortController())
  menu.hidden = true
  root.hidden = false
  ready = false
  failed = false
  qualityChanged = false
  root.removeAttribute('data-clean')
  root.querySelector('.pk-overlay').inert = false
  $('pk-reveal').hidden = true
  document.body.classList.remove('park-boot')
  state(cached ? 'Returning' : 'Loading')
  veil.style.opacity = 0
  const progress = $('pk-load').querySelector('progress')
  progress.value = 0
  const canvas = cached ? rig.renderer.domElement : document.createElement('canvas')
  canvas.id = 'parkView'
  canvas.setAttribute('aria-label', 'APEX Motorsport Park · 3D')
  if (!cached) world.replaceChildren(canvas)
  passport()
  gridStop?.()
  $('pk-grid').querySelector('small').textContent = 'Проверка…'
  $('pk-grid').querySelector('i').style.background = '#b8b8b8'
  delete pin('online').dataset.available
  describe()
  audio.resume()
  if (returning) {
    pose = [...byId(id).camera]
    target = opt.fast ? [...overview] : [...pose]
    detailed(!opt.fast)
    if (opt.fast) pose = [...target]
  } else if (!visited) {
    detailed(false)
    pose = [...overview]
    target = [...pose]
  }
  idle = clock
  previous = 0
  pin(id).focus({ preventScroll: true })
  try {
    const activity=$('pk-task')
    if(!cached&&opt.mode==='auto'){
      activity.textContent='Калибровка графики'
      const result=await calibrate(token.signal,forceCalibration)
      if(token.signal.aborted)return
      forceCalibration=false
      opt.quality=Math.max(0,result.grade)
      opt.eco=result.grade===-1
      $('pk-detail').selectedIndex=opt.quality
      legend()
      if(!inspection)save()
    }
    activity.textContent='Загрузка парка'
    const result = cached ? rig : await parkScene(
      canvas,
      opt.quality,
      (p) => {
        progress.value=Math.round(p*100)
        activity.textContent=p>=1?'Подготовка кадра':p>=.99?'Сборка комплекса':'Загрузка парка'
      },
      token.signal, profile(opt),
    )
    if (token.signal.aborted) return
    rig = result
    wake()
    rig.c.pacing.reset()
    if (inspection && !returning) {
      const [, camera, , space] = inspection
      id = space
      pose = camera.slice()
      target = camera.slice()
      detailed((viewIndex >= 2 && viewIndex < 9) || viewIndex>=16)
      detailView = viewIndex >= 17
      focusPower = close ? 1 : 0
      if (viewIndex > 0) clean()
      describe()
      inspection = null
    }
    if(!cached) canvas.addEventListener('webglcontextlost', () => {
      if (!token.signal.aborted) fallback()
    })
    ready = true
    if (new URLSearchParams(location.search).has('inspect')) {
      // Re-render the real application at the exact same surveyed poses used in beta.7.
      rig.c.frames = 0
      window.parkSurvey = {
        rig, shots,
        async shot(i, time) {
          const [, camera, light, space] = shots[i-1]
          while (rig.pending()) await new Promise(resolve => setTimeout(resolve,16))
          rig.c.frames = 0
          pose = [...camera]
          target = [...pose]
          id = space
          detailed((i>=3 && i<=9)||i>=17)
          focusPower = close ? 1 : 0
          if ((i!==1) !== root.hasAttribute('data-clean')) clean()
          idle = clock
          opt.time = time ?? light
          describe()
          resume()
        }
      }
    }
    state(returning ? 'Returning' : 'Idle')
    tick(performance.now())
    // Measure a real ping after initial scene construction and shader submission.
    // Including synchronous mesh generation can add seconds to the apparent RTT.
    refresh()
    if (returning) {
      audio.cue('back')
      closeUntil = clock + 1.35
    }
  } catch (e) {
    if (!token.signal.aborted) {
      console.error(e)
      fallback()
    }
  }
}
function fallback() {
  failed = true
  ready = true
  cancelAnimationFrame(raf)
  controller.abort()
  rig = null
  detailed(false)
  state('Unavailable')
  refresh()
  world.innerHTML = '<div class="pk-fail"><b>3D-парк недоступен</b><button>Повторить загрузку</button></div>'
  world.querySelector('button').onclick = () => enter(false)
  park.forEach((s, i) =>
    positions.set(s.id, [
      innerWidth * (0.23 + 0.27 * (i % 3)),
      innerHeight * (0.42 + 0.2 * Math.floor(i / 3)),
    ]),
  )
  markers()
}
let closeUntil = 0
// End every leader at the projected world position, even when a label
// needs to move sideways to avoid a neighbour or the safe areas.
function markers() {
  const W = innerWidth,
    H = innerHeight,
    portrait = W <= H
  const unit = clamp(Math.min(W / 1920, H / 1080), W < 950 || H < 540 ? 0.445 : 0.65, 2.3)
  const placed = []
  for (const [i, s] of park.entries()) {
    let [x, y] = positions.get(s.id)
    const n = pin(s.id)
    if (portrait) {
      if (!failed) y = clamp(y, H * 0.34, H * 0.77)
      x = clamp(x, 57, W - 57)
      if (!failed && s.id === 'settings') {
        y = H * 0.342
        x = W * 0.6
      }
      if (!failed && s.id === 'online') {
        y = H * 0.468
        x = W * 0.834
      }
      if (!failed && s.id === 'studio') {
        y = H * 0.657
        x = W * 0.202
      }
      if (!failed && s.id === 'cars') {
        y = H * 0.68
        x = W * 0.767
      }
      if (!failed && s.id === 'circuits') {
        y = H * 0.385
        x = W * 0.2
      }
    }
    const [ax, ay] = positions.get(s.id)
    const lead = $('lead-' + s.id)
    const gap = portrait
      ? 54
      : unit *
        (s.id==='drive'?194:s.id === 'circuits'
          ? 151
          : s.id === 'online'
            ? 157
            : s.id === 'settings'
              ? 104
              : s.id === id
                ? 143
                : 119)
    if (!portrait) {
      x = clamp(x, 85 * unit, W - 85 * unit)
      y = clamp(y, H * 0.135 + gap + 40 * unit, H * 0.803 + gap)
      for (const [px, py] of placed) {
        if (Math.abs(x - px) < 174 * unit && Math.abs(y - gap - py) < 144 * unit) {
          const left = px < W / 2 ? 1 : -1
          x = clamp(px + (px < x ? 1 : -1) * 184 * unit, 85 * unit, W - 85 * unit)
          if (Math.abs(x - px) < 155 * unit) x = px + left * 188 * unit
        }
      }
    }
    placed.push([x, y - gap])
    const tx = clamp(ax, 4, W - 4),
      ty = clamp(ay, 4, H - 4)
    const bend = portrait ? 24 : unit * 45
    lead.firstElementChild.setAttribute(
      'd',
      'M' + x + ' ' + (y - gap) + ' V' + (y - gap + bend) + ' L' + tx + ' ' + ty,
    )
    for (const node of lead.querySelectorAll('circle,ellipse'))
      node.setAttribute(
        'transform',
        'translate(' + tx + ' ' + ty + ') scale(' + Math.max(0.66, unit * 1.48) + ')',
      )
    n.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0) translateX(-50%)'
    lead.style.visibility = ax < 0 || ax > W || ay > H || ay < 0 ? 'hidden' : ''
  }
}
let interaction=performance.now()
function wake(){
  const now=performance.now()
  if(now-interaction>5500)rig?.c.pacing.reset()
  interaction=now
}
for(const type of ['pointerdown','pointermove','wheel','keydown','touchstart','resize'])
  window.addEventListener(type,wake,{passive:true,capture:true})
function tick(now) {
  if (!rig || !active() || document.hidden) return
  const dt = Math.max(0.001, Math.min(0.1, (now - (previous || now - 16)) * 0.001))
  previous = now
  clock += dt
  if (flight) {
    const u = clamp((now - flight.start) / flight.duration, 0, 1)
    if (u >= 1) {
      handoff(flight.dest)
      return
    }
    if (u > 0.1) state('Entering')
    const s = u * u * (3 - 2 * u)
    pose = flight.from.map(
      (f, i) => f * (1 - s) ** 2 + 2 * s * (1 - s) * flight.via[i] + s * s * flight.end[i],
    )
    veil.style.opacity = clamp((u - 0.62) * 2.65, 0, 1)
  } else {
    if (close && closeUntil && clock > closeUntil && current() === 'Returning') {
      closeUntil = 0
      detailed(false)
      target = [...overview]
    }
    if (!failed && !close && clock - idle > 2.65 && current() !== 'Idle') {
      state('Idle')
      focusPower = 0.32
    }
    const motion = opt.fast || window.parkSurvey ? 0 : clamp((clock - idle - 3) * 0.28, 0, 1)
    const k = 1 - Math.exp(-dt * (opt.fast ? 24 : 4.7))
    pose = pose.map((x, i) =>
      T.MathUtils.lerp(
        x,
        target[i] +
          motion * (i === 4 ? 0.022 * Math.sin(clock * 0.19) : i === 5 ? 0.23 * Math.sin(clock * 0.25) : 0),
        k,
      ),
    )
  }
  const quiet=!flight && now-interaction>5500 && clock-idle>4
  if (rig.pending()||(!window.parkSurvey&&!rig.c.pacing.permit(now,quiet))) {
    raf = requestAnimationFrame(tick)
    return
  }
  rig.c.idle=quiet&&!window.parkSurvey
  rig.paint(pose, clock, period(opt.time), id, focusPower, !window.parkSurvey)
  audio.locate(rig, clock, byId(id).sound)
  for (const s of park) {
    const p = new T.Vector3(...s.anchor).project(rig.camera)
    positions.set(s.id, [(0.5 + p.x * 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight])
  }
  markers()
  if (window.parkSurvey && ++rig.c.frames >= 3) return
  raf = requestAnimationFrame(tick)
}
function resume() {
  if (active() && !document.hidden && rig) {
    cancelAnimationFrame(raf)
    previous = 0
    wake()
    rig.c.pacing.reset()
    raf = requestAnimationFrame(tick)
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(raf)
    gridStop?.()
  } else {
    resume()
    if (active()) refresh()
  }
  audio.volume()
})
dialog.addEventListener('close', () => {
  if (active()) {
    passport()
    audio.volume()
    pin(id).focus()
    resume()
  }
})
menu.addEventListener('apex:track-load', () => {
  if (root.hidden) discard()
  else {
    away = true
    leave()
  }
})
new MutationObserver(() => {
  const screen = menu.dataset.screen
  if (root.hidden && rig && screen==='studio') discard()
  if (screen === lastScreen) return
  lastScreen = screen
  if (screen === 'home' && away) {
    away = false
    enter(true)
  } else if (screen !== 'home' && !root.hidden) {
    away = true
    leave()
    menu.hidden = false
  }
}).observe(menu, { attributes: true, attributeFilter: ['data-screen'] })
lastScreen = menu.dataset.screen
if (lastScreen === 'home') enter(false)
else {
  away = true
  id = 'online'
  leave()
}
const ray = new T.Raycaster()
function pick(e) {
  if (!rig || close || flight || !active() || !panel.hidden || root.hasAttribute('data-clean')) return
  ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, rig.camera)
  const hit = v3(),
    local = ray.ray.clone()
  let best = Infinity,
    match
  for (const s of park) {
    const b = rig.c.spaces[s.id].group
    const size = v3(...s.bounds)
    local.copy(ray.ray).applyMatrix4(b.matrixWorld.clone().invert())
    if (local.intersectBox(new T.Box3().setFromCenterAndSize(v3(0, size.y / 2, 0), size), hit)) {
      const d = local.origin.distanceTo(hit)
      if (d < best) {
        best = d
        match = s.id
      }
    }
  }
  if (!match) {
    const pt = ray.ray.intersectPlane(new T.Plane(v3(0, 1, 0), 0), hit)
    if (pt && pt.x < -45 && rig.c.track.curve.getSpacedPoints(140).some((p) => p.distanceTo(pt) < 7.8))
      return 'circuits'
  }
  return match
}
function v3(...args) {
  return new T.Vector3(...args)
}
root.addEventListener('pointerdown', (e) => {
  mode(e.pointerType === 'touch' ? 'touch' : 'key')
  audio.unlock()
  if (!panel.hidden && !panel.contains(e.target)) {
    togglePanel()
    e.preventDefault()
    return
  }
  if (flight) {
    handoff(flight.dest)
    return
  }
  if (e.target.id !== 'parkView') return
  drag = { x: e.clientX, y: e.clientY, moved: false }
  e.target.setPointerCapture(e.pointerId)
})
world.addEventListener('pointermove', (e) => {
  if (!drag) {
    if (window.parkSurvey || e.pointerType !== 'mouse') return
    const key = pick(e)
    if (key !== hover) {
      hover = key
      clearTimeout(hoverStart)
      e.target.style.cursor = hover ? 'pointer' : 'grab'
      if (hover)
        hoverStart = setTimeout(() => {
          if (!drag && hover) focus(hover, 'Hover')
        }, 125)
    }
    return
  }
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (Math.hypot(dx, dy) > 3 || drag.moved) {
    manual(-dx * 0.004, dy * 0.063)
    drag = { x: e.clientX, y: e.clientY, moved: true }
  }
})
world.addEventListener('pointerup', (e) => {
  if (drag && !drag.moved) {
    const dest = pick(e)
    if (dest) confirm(dest)
    else if (close) reset()
  }
  drag = null
})
world.addEventListener('pointercancel', () => (drag = null))
world.addEventListener('pointerleave', () => {
  clearTimeout(hoverStart)
  hover = null
})
world.addEventListener(
  'wheel',
  (e) => {
    manual(0, 0, clamp(e.deltaY * 0.001, -0.15, 0.15))
    e.preventDefault()
  },
  { passive: false },
)
function cycle(dir) {
  focus(park[(park.indexOf(byId(id)) + dir + park.length) % park.length].id)
}
function move(x, y) {
  if (close || !positions.size) {
    cycle(x || y)
    return
  }
  const [cx, cy] = positions.get(id)
  let best = Infinity,
    next
  for (const [k, [u, v]] of positions) {
    const d = x * (u - cx) + y * (v - cy),
      cost = d + Math.abs(x * (v - cy) - y * (u - cx)) * 1.78
    if (d > 22 && cost < best) {
      best = cost
      next = k
    }
  }
  if (next) focus(next)
  else if (y < 0) $('pk-grid').focus()
  else cycle(x || y)
}
function navigate(key, d) {
  mode(d)
  audio.unlock()
  if (flight) {
    if (key === 'Escape') reset()
    else if (key === 'Enter') handoff(flight.dest)
    return
  }
  const curr = document.activeElement,
    pan = !panel.hidden
  if (key === 'Escape') return reset()
  if (key === 'KeyF') return $('pk-full').click()
  if (key === 'KeyH' && panel.hidden) return clean()
  if (
    root.hasAttribute('data-clean') &&
    !['KeyA', 'KeyS', 'KeyD', 'KeyW', 'Equal', 'Minus', 'Space', 'KeyQ', 'KeyE'].includes(key)
  )
    return
  if (key === 'Tab' || pan) {
    const list = [
      ...(pan ? panel : root.querySelector('.pk-overlay')).querySelectorAll('button,input,select,a'),
    ].filter((o) => o.getClientRects().length && getComputedStyle(o).visibility !== 'hidden')
    if (key === 'Enter') {
      if (curr.matches('select')) {
        curr.selectedIndex = (curr.selectedIndex + 1) % curr.options.length
        curr.dispatchEvent(new Event('change'))
      } else curr.click()
      return
    }
    if (pan && ['ArrowLeft', 'ArrowRight'].includes(key)) {
      const x = key === 'ArrowLeft' ? -1 : 1
      if (curr.matches('select'))
        curr.selectedIndex = clamp(curr.selectedIndex + x, 0, curr.options.length - 1)
      if (curr.type === 'range') x > 0 ? curr.stepUp() : curr.stepDown()
      curr.dispatchEvent(new Event('input'))
      curr.dispatchEvent(new Event('change'))
      return
    }
    const dir = key === 'ArrowUp' || (key === 'Tab' && press) ? -1 : 1
    list[(list.indexOf(curr) + list.length + dir) % list.length]?.focus()
    return
  }
  if (key === 'KeyQ' || key === 'KeyE') return cycle(key === 'KeyQ' ? -1 : 1)
  if (key === 'KeyT') return $('pk-time').click()
  if (key === 'KeyM') return togglePanel()
  if (key === 'Space') return zoom()
  if (key === 'Enter') {
    if (curr.closest('.pk-top,.pk-line')) curr.click()
    else confirm(id)
    return
  }
  const x = +(key === 'ArrowRight') - +(key === 'ArrowLeft'),
    y = +(key === 'ArrowDown') - +(key === 'ArrowUp')
  if (x || y) {
    if (curr.closest('.pk-top,.pk-line')) {
      if (y) return pin(id).focus()
      const all = [...curr.parentElement.querySelectorAll('button')].filter((n) => n.getClientRects().length)
      all[(all.indexOf(curr) + all.length + x) % all.length].focus()
      return
    }
    move(x, y)
    return
  }
  const cam = {
    KeyA: [-0.12, 0],
    KeyD: [0.12, 0],
    KeyW: [0, -2],
    KeyS: [0, 2],
    Equal: [0, 0, -0.12],
    Minus: [0, 0, 0.12],
  }[key]
  if (cam) manual(...cam)
}
window.addEventListener(
  'keydown',
  (e) => {
    if (
      !active() ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      ![
        'Tab',
        'Escape',
        'KeyF',
        'KeyT',
        'KeyM',
        'KeyQ',
        'KeyE',
        'KeyH',
        'Space',
        'Enter',
        'ArrowLeft',
        'ArrowRight',
        'ArrowDown',
        'ArrowUp',
        'KeyA',
        'KeyS',
        'KeyD',
        'KeyW',
        'Equal',
        'Minus',
      ].includes(e.code)
    )
      return
    e.preventDefault()
    e.stopImmediatePropagation()
    press = e.shiftKey
    if (!e.repeat || !/Enter|Space|Escape|Key[FTMH]/.test(e.code)) navigate(e.code, 'key')
  },
  true,
)
const held = new Map()
setInterval(() => {
  if (document.hidden) return
  for (const pad of navigator.getGamepads?.() || []) {
    if (!pad) continue
    const p = pad.buttons,
      dev = padStyle(pad.id)
    const k = [0, 1, 2, 3, 4, 5, 8, 9, 10, 12, 13, 14, 15].find((i) => p[i]?.pressed)
    const [x, y, a, b] = pad.mapping === 'standard' ? pad.axes : []
    const key =
      {
        0: 'Enter',
        1: 'Escape',
        2: 'Space',
        3: 'KeyT',
        4: 'KeyQ',
        5: 'KeyE',
        8: 'KeyH',
        9: 'KeyM',
        10: 'KeyF',
        12: 'ArrowUp',
        13: 'ArrowDown',
        14: 'ArrowLeft',
        15: 'ArrowRight',
      }[k] ||
      (Math.abs(x) > 0.61
        ? x > 0
          ? 'ArrowRight'
          : 'ArrowLeft'
        : Math.abs(y) > 0.61
          ? y > 0
            ? 'ArrowDown'
            : 'ArrowUp'
          : '')
    if (active()) {
      if (key && held.get(pad.index) !== key) navigate(key, dev)
      const dx = Math.abs(a) > 0.14 ? a : 0,
        dy = Math.abs(b) > 0.14 ? b : 0,
        dz = (p[6]?.value || 0) - (p[7]?.value || 0)
      if (pad.mapping === 'standard' && (dx || dy || Math.abs(dz) > 0.08)) {
        mode(dev)
        manual(dx * 0.044, dy * 0.84, dz * 0.04)
      }
    }
    held.set(pad.index, key)
  }
}, 34)
addEventListener('gamepaddisconnected', (e) => held.delete(e.gamepad.index))
