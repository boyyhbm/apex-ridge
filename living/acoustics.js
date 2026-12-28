import { prefs, load } from '../atelier/services.js'
export function acoustics() {
  let ctx, samples, amb, eng, work, master
  const bed = new Audio(),
    music = new Audio()
  const mix = { environment: 45, effects: 53, music: 18, ...load('apex.world.mix') }
  const bus = () => (prefs().sound === false ? 0 : (prefs().volume ?? 0.55))
  for (const a of [bed, music]) {
    a.loop = true
    a.preload = 'none'
  }
  bed.src = 'living/media/grove.mp3'
  music.src = 'assets/grid.mp3'
  let running = false,
    played = 0
  function volume() {
    bed.volume = mix.environment * 0.007 * bus()
    music.volume = mix.music * 0.007 * bus()
    for (const a of [bed, music]) {
      if (running && a.volume && !document.hidden) a.play().catch(() => {})
      else a.pause()
    }
    if (master) {
      master.gain.setTargetAtTime(running && !document.hidden ? bus() : 0, ctx.currentTime, 0.045)
      amb.gain.setTargetAtTime(mix.environment / 100, ctx.currentTime, 0.08)
    }
  }
  function motor(hz, tones) {
    const sum = ctx.createGain(),
      pan = ctx.createStereoPanner()
    sum.gain.value = 0
    sum.connect(pan).connect(amb)
    const bank = tones.map(([ratio, amount]) => {
      const unit = ctx.createOscillator(),
        gain = ctx.createGain()
      unit.frequency.value = hz * ratio
      gain.gain.value = amount
      unit.connect(gain).connect(sum)
      unit.start()
      return { unit, ratio }
    })
    return (speed, strength, x) => {
      sum.gain.setTargetAtTime(strength, ctx.currentTime, 0.15)
      pan.pan.setTargetAtTime(Math.max(-1, Math.min(x, 1)), ctx.currentTime, 0.22)
      for (const { unit, ratio } of bank)
        unit.frequency.setTargetAtTime(hz * speed * ratio, ctx.currentTime, 0.19)
    }
  }
  function unlock() {
    if (!navigator.userActivation?.hasBeenActive) return
    if (!ctx && window.AudioContext) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.connect(ctx.destination)
      amb = ctx.createGain()
      amb.connect(master)
      eng = motor(87, [
        [1, 0.46],
        [1.5, 0.39],
        [2, 0.62],
        [3, 0.25],
        [4.02, 0.16],
        [6, 0.08],
        [9, 0.06],
      ])
      work = motor(51, [
        [1, 0.5],
        [1.01, 0.31],
        [2, 0.16],
        [4, 0.084],
        [9, 0.046],
      ])
      samples = fetch('atelier/art/switch.wav')
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null)
    }
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {})
    if (!running) {
      running = true
      volume()
    }
  }
  function cue(type) {
    if (!running || !samples || !mix.effects) return
    const n = ++played
    samples.then((b) => {
      if (!b || played !== n) return
      const node = ctx.createBufferSource(),
        g = ctx.createGain()
      g.gain.value = mix.effects * 0.008
      node.buffer = b
      node.connect(g).connect(master)
      node.start(
        0,
        ...{
          hover: [0.399, 0.092],
          enter: [0.39, 0.26],
          back: [2.839, 0.1],
          focus: [2.69, 0.28],
          space: [4.64, 0.25],
        }[type],
      )
    })
  }
  return {
    unlock,
    mix,
    cue,
    volume,
    set(k, value) {
      mix[k] = value
      try {
        localStorage.setItem('apex.world.mix', JSON.stringify(mix))
      } catch {}
      volume()
    },
    pause() {
      running = false
      volume()
      ctx?.suspend().catch(() => {})
    },
    resume() {
      if (ctx) unlock()
    },
    locate(scene, t, zone) {
      if (!running || !ctx) return
      const { leader, camera } = scene.c,
        pt = leader.clone().project(camera),
        d = camera.position.distanceTo(leader)
      eng(
        1.11 + 0.19 * Math.sin(t * 0.86) + 0.13 * Math.sin(2.1 * t),
        (0.021 * (zone === 'track' ? 1.34 : 1) * 137) / Math.max(33, d),
        pt.x,
      )
      const source = leader.clone().set(-43, 2, 27),
        dist = source.distanceTo(camera.position)
      work(
        1 + 0.016 * Math.sin(t * 5),
        0.041 * (zone === 'garage' ? 1.4 : 1) * Math.min(1, 28 / dist) ** 1.4,
        source.project(camera).x,
      )
    },
  }
}
