import { rpm as engineRPM } from './dynamics.js'
let ctx, master, motor, noise, rush, skid, hit, filter, water, exhaust
function gain(to, value = 0) {
  const node = ctx.createGain()
  node.gain.value = value
  node.connect(to)
  return node
}
export function soundInit() {
  if (!window.AudioContext) return
  if (ctx) {
    ctx.resume()
    return
  }
  ctx = new AudioContext()
  master = gain(ctx.destination)
  filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 680
  motor = gain(filter, 0.1)
  filter.connect(master)
  motor.sources = [1, 1.008, 2.01, 0.5].map((ratio, i) => {
    const src = ctx.createOscillator()
    src.type = i === 3 ? 'triangle' : 'sawtooth'
    src.connect(gain(motor, i < 2 ? 0.53 : 0.23))
    src.start()
    return { src, ratio }
  })
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise = ctx.createBufferSource()
  noise.buffer = buf
  noise.loop = true
  noise.start()
  function band(hz, q) {
    const node = ctx.createBiquadFilter()
    node.type = 'bandpass'
    node.frequency.value = hz
    node.Q.value = q
    noise.connect(node)
    const g = gain(master)
    node.connect(g)
    return g
  }
  rush = band(530, 0.7)
  water = band(2370, 0.68)
  exhaust = band(171, 1.3)
  skid = band(1800, 6)
  hit = band(110, 0.85)
}
export function silence() {
  if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
}
export function updateSound(prefs, race, input) {
  if (!ctx) return
  const now = ctx.currentTime,
    m = race.me,
    rpm = engineRPM(m) / 8100,
    gas = (race.pit.active ? m.gas : input.gas) * (m.shift > 0 ? 0.14 : 1)
  const set = (p, v, t = 0.045) => p.setTargetAtTime(v, now, t)
  set(master.gain, prefs.sound ? prefs.volume : 0)
  // Four-stroke combustion pulses. The low bank harmonic sits below the firing order.
  const firing = (engineRPM(m) / 120) * (race.model === 1 ? 10 : 6)
  const cabin = prefs.cam === 3 ? 0.73 : 1
  const rasp = [1, 1.22, 0.84][race.model]
  motor.sources.forEach(({ src, ratio }, i) => {
    const harmonic = i === 2 && race.model === 2 ? 1.503 : ratio
    set(src.frequency, (firing * 0.5 + Math.sin(now * 29) * 0.59) * harmonic)
  })
  set(filter.frequency, (255 + rpm * 1320 + gas * 460) * cabin * rasp)
  set(motor.gain, 0.15 + 0.17 * gas + 0.08 * rpm)
  set(rush.gain, m.v * 0.0035 * cabin)
  set(water.gain, m.wet * m.v * 0.0028 * cabin)
  set(exhaust.gain, gas * (0.17 + 0.12 * rpm) + m.shift * 4)
  set(skid.gain, m.slip * 0.72)
  set(hit.gain, race.impact * 2 + m.off * m.v * 0.018, 0.012)
}
export function beep(f) {
  if (!ctx) return
  const osc = ctx.createOscillator(),
    node = gain(master, 0.21)
  osc.frequency.value = f
  osc.connect(node)
  osc.start()
  node.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.31)
  osc.stop(ctx.currentTime + 0.32)
}
