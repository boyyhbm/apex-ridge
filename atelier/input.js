// The campus follows the landmark positions. The index and the selector rail use reading order.
// World neighbours: up, right, down, left. The top toolbar can also be reached by Tab.
const world = [
  [3, 1, 4, 2],
  ['bar', 1, 4, 0],
  [3, 0, 2, 2],
  ['bar', 0, 2, 3],
  [1, 4, 4, 0],
]
export function nextSection(look, index, direction) {
  if (look === 'world') return world[index][direction]
  if (direction === 0 && index === 0) return 'bar'
  return (index + ([1, 2].includes(direction) ? 1 : 4)) % 5
}
export const legends = {
  key: undefined,
  pad: { ok: 'A', back: 'B', move: 'D-Pad', prev: 'LB / RB' },
  ps: { ok: '×', back: '○', move: 'D-Pad', prev: 'L1 / R1' },
}
const dirs = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']
export const direction = (k) => dirs.indexOf(k)
export function listen(handler, locked) {
  addEventListener('keydown', (e) => {
    if (locked() || e.altKey || e.ctrlKey || e.metaKey || (e.repeat && direction(e.key) < 0)) return
    const key = { KeyE: 'next', KeyQ: 'prev', KeyF: 'full', Space: 'Enter' }[e.code] || e.key
    if (handler(key, 'key')) e.preventDefault()
  })
  const held = new Map()
  const codes = {
    0: 'Enter',
    1: 'Escape',
    4: 'prev',
    5: 'next',
    12: 'ArrowUp',
    13: 'ArrowDown',
    14: 'ArrowLeft',
    15: 'ArrowRight',
  }
  setInterval(() => {
    if (document.hidden) return
    for (const device of navigator.getGamepads?.() || []) {
      if (!device) continue
      const b = Object.keys(codes).find((i) => device.buttons[i]?.pressed)
      const [x, y] = device.axes
      const key =
        codes[b] ||
        (device.mapping === 'standard' && Math.max(Math.abs(x), Math.abs(y)) > 0.64
          ? dirs[Math.abs(y) > Math.abs(x) ? (y > 0 ? 2 : 0) : x > 0 ? 1 : 3]
          : '')
      if (!locked() && key && held.get(device.index) !== key)
        handler(key, /sony|duals|054c|wireless controller/i.test(device.id) ? 'ps' : 'pad')
      held.set(device.index, key)
    }
  }, 45)
  addEventListener('gamepaddisconnected', (e) => held.delete(e.gamepad.index))
}
