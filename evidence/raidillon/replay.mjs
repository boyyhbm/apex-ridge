import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const run = async (root) => {
  const { Race, setTrack } = await import(resolve(root, 'src/race.js'))
  const { InputManager } = await import(resolve(root, 'src/input.js'))
  const { models } = await import(resolve(root, 'src/models.js'))
  const { scene: d } = JSON.parse(readFileSync(process.argv[3]))
  setTrack('spa')
  const r = new Race(3, 0, 1, 0),
    input = new InputManager()
  const c = r.me
  c.s += d.s - c.s
  c.v = d.speed
  c.x = d.x
  c.heading = 0
  c.ratio = 3
  for (const w of c.wheels) w.rimSpeed = c.v
  for (const [ms, key, h] of d.keys) input.keyboard.enqueue(key, h, ms)
  r.time = 5
  r.countdown = 0
  r.setSurface(false)
  r.sunset = false
  r.plain = true
  const track = []
  for (let tick = 0; tick <= 168; tick++) {
    if (tick > 0)
      r.step(
        1 / 120,
        input.tick({ device: 'keyboard', abs: true, tc: true }, c, 1 / 120, [], (tick * 1000) / 120),
      )
    track.push({
      tick,
      s: c.s,
      v: c.v,
      lateralM: c.x,
      key: input.telemetry.sample?.rawSteer ?? 0,
      command: input.last.steer,
      wheelDegrees: (-c.delta * models[c.model].lock * 180) / Math.PI,
      impact: r.impact,
    })
  }
  return track
}
const original = await run(process.argv[2]),
  current = await run('.')
assert.deepEqual(original, current)
console.log(
  JSON.stringify({ reference: '42534dc', candidate: '7b39c01', timestep: 1 / 120, states: current }, null, 2),
)
