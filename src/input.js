import { clamp } from './race.js'
export function devices() {
  try {
    return Array.from(navigator.getGamepads?.() || []).filter(Boolean)
  } catch {
    return []
  }
}
// Capture both physical axes and analog buttons. Pedals may appear as another USB device.
export function snapshot(pads) {
  const result = {}
  pads.forEach((pad, i) => {
    const prefix = JSON.stringify([pad.id, pads.slice(0, i).filter((p) => p.id === pad.id).length])
    pad.axes.forEach((v, j) => (result[prefix + 'a' + j] = v))
    pad.buttons.forEach((v, j) => (result[prefix + 'b' + j] = v.value))
  })
  return result
}
export function identify(rest, current, ignore = []) {
  const key = Object.keys(rest)
    .filter((k) => current[k] != null && !ignore.includes(k))
    .sort((a, b) => Math.abs(current[b] - rest[b]) - Math.abs(current[a] - rest[a]))[0]
  if (!key || Math.abs(current[key] - rest[key]) < 0.24) return null
  return { key, rest: rest[key], max: current[key] }
}
function normalized(binding, v) {
  if (v == null) return 0
  return clamp((v - binding.rest) / (binding.max - binding.rest), 0, 1)
}
export function wheel(mapping, values) {
  const { left, right, gas, brake } = mapping
  const read = (b) => normalized(b, values[b.key])
  const x = read(right) - read(left)
  return {
    steer: (Math.sign(x) * Math.max(0, Math.abs(x) - 0.006)) / 0.994,
    gas: read(gas),
    brake: read(brake),
  }
}
export const keys = new Set()
export function input(prefs) {
  const pads = devices()
  let gas = 0,
    brake = 0,
    steer = 0,
    hand = false,
    up = false,
    downShift = false,
    reverse = false,
    direct = false
  if (prefs.wheel) {
    const values = snapshot(pads)
    direct = values[prefs.wheel.left.key] != null
    ;({ gas, brake, steer } = wheel(prefs.wheel, values))
  } else {
    const pad = pads.find((p) => p.mapping === 'standard')
    if (pad) {
      const x = pad.axes[0]
      steer = (Math.sign(x) * Math.max(Math.abs(x) - 0.09, 0)) / 0.91
      gas = pad.buttons[7]?.value || 0
      brake = pad.buttons[6]?.value || 0
      hand = pad.buttons[0]?.pressed || false
      up = !!pad.buttons[5]?.pressed
      downShift = !!pad.buttons[4]?.pressed
      reverse = !!pad.buttons[1]?.pressed
    }
  }
  const down = (...codes) => codes.some((k) => keys.has(k))
  const dir = +down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA')
  return {
    steer: dir || steer,
    analog: !dir,
    gas: down('KeyW', 'ArrowUp') ? 1 : gas,
    brake: down('KeyS', 'ArrowDown') ? 1 : brake,
    hand: down('Space') || hand,
    abs: prefs.abs,
    tc: prefs.tc,
    damage: prefs.damage,
    reverse: down('KeyB') || reverse,
    manual: prefs.manual,
    up,
    down: downShift,
    assist: prefs.assist,
    direct: direct && !dir && !prefs.assist,
  }
}
