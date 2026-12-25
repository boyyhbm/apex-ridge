// Fixed controls per simulation tick. Only the frequency of interpolation
// changes between runs. No camera, GL context or GPU clock participates.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
const cwd = resolve(process.argv[2] || '.')
const load = (name) => import(pathToFileURL(resolve(cwd, 'src', name + '.js')))
const { Race, setTrack, frame, curvature, limit, clamp } = await load('race')
const { interpolator } = await load('driver')
setTrack('spa')
const { length } = await load('race')
assert.equal(length, 7004)
let low = Infinity,
  high = -Infinity,
  bank = 0,
  grade = 0,
  travel = 0
for (let s = 0; s < length; s++) {
  const f = frame(s)
  travel += f.p.distanceTo(frame(s + 1).p)
  high = Math.max(high, f.p.y)
  low = Math.min(low, f.p.y)
  grade = Math.max(grade, Math.abs(f.dir.y / Math.hypot(f.dir.x, f.dir.z)))
  bank = Math.max(bank, Math.abs(f.bank || 0))
}
function run(hz) {
  const r = new Race(1, 0, 1, 0),
    c = r.me
  const view = interpolator(r)
  let tick = 0,
    index = 0,
    peakLoad = 0,
    minLoad = Infinity,
    maxX = 0
  const trace = []
  while (!r.finished && r.time < 310) {
    const next = (++index * 120) / hz
    while (!r.finished && tick + 1 <= next) {
      const throttle = limit(c.s, 9.5) > c.v
      const steer = clamp((curvature(c.s + 6) * c.v ** 2 * 0.37 - c.x * 1.2 - c.dx * 0.4) / 20, -1, 1)
      view.save()
      r.step(1 / 120, { gas: +throttle, brake: +!throttle, steer, hand: false, assist: true })
      tick++
      assert.equal(r.impact, 0)
      maxX = Math.max(maxX, Math.abs(c.x))
      if (c.s >= 800 && c.s < 1280) {
        const load = c.wheels.reduce((sum, w) => sum + w.load, 0)
        peakLoad = Math.max(peakLoad, load)
        minLoad = Math.min(minLoad, load)
      }
      if (tick % 120 === 0)
        trace.push([c.s, c.x, c.v, c.heading, c.pitch, c.roll, ...c.wheels.map((w) => w.rotation)])
    }
    const visible = view.sample(next - Math.floor(next))
    assert.ok(Number.isFinite(visible.me.s))
  }
  assert.ok(r.finished && c.s >= length && maxX < 6.5)
  return { hz, tick, lapSeconds: r.time, maxX, peakLoadN: peakLoad, minLoadN: minLoad, trace }
}
const results = [30, 60, 144].map(run)
for (const result of results.slice(1)) assert.deepEqual(result.trace, results[0].trace)
console.log(
  JSON.stringify(
    {
      revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim(),
      track: 'spa',
      travel,
      height: high - low,
      maximumGrade: grade,
      maximumBank: bank,
      sectionRise: frame(1040).p.y - frame(1000).p.y,
      identicalSampledStates: true,
      statesComparedPerRun: results[0].trace.length,
      results: results.map(({ trace, ...metrics }) => metrics),
    },
    null,
    2,
  ),
)
