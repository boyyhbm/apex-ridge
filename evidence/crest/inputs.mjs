import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const run = async (root, d) => {
  const { Race, setTrack } = await import(resolve(root, 'src/race.js'))
  const { InputManager } = await import(resolve(root, 'src/input.js'))
  const { models } = await import(resolve(root, 'src/models.js'))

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
      contact: c.wheels.map((w) => w.roadX ?? null),
    })
  }
  return track
}

const sample = (name) => JSON.parse(readFileSync('evidence/raidillon/' + name + '/run.json')).scene
const reference = process.argv[2]
assert.ok(reference, 'Pass a checkout of 42534dc as argument')
const rows = []
for (const speed of [27, 36])
  for (const x of [-0.8, 1.6]) {
    for (const mode of ['motion', 'turn', 120, 350, 620, 890]) {
      const d = { ...sample(mode === 'motion' ? 'motion' : 'turn'), speed, x }
      if (typeof mode === 'number') {
        d.keys.find((k) => k[1] === 'KeyD' && !k[2])[0] = mode
        d.keys.sort((a, b) => a[0] - b[0])
      }
      const a = await run(reference, d),
        b = await run('.', d)
      assert.deepEqual(a, b)
      const tires = b.slice(1).flatMap((t) => t.contact)
      assert.ok(tires.every(Number.isFinite))
      const row = {
        ...d,
        mode,
        ticks: b.length - 1,
        finalX: b.at(-1).lateralM,
        finalS: b.at(-1).s,
        peakCenter: Math.max(...b.map((t) => Math.abs(t.lateralM))),
        peakWheel: Math.max(...tires.map(Math.abs)),
        impact: b.some((t) => t.impact),
      }
      rows.push(row)
    }
  }
console.log(JSON.stringify(rows, null, 2))
