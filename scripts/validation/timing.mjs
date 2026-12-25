import { fixture } from './driving.mjs'
import { performance } from 'node:perf_hooks'
import { cpus } from 'node:os'
import { execFileSync } from 'node:child_process'
const metrics = {}
for (const kind of ['keyboard', 'gamepad', 'wheel']) {
  const { pad, manager, prefs, feed } = fixture(kind)
  const c = { model: 0, v: 24 }
  const values = []
  const pads = kind === 'keyboard' ? [] : [pad]
  for (let n = -30; n < 200; n++) {
    feed(Math.sin(n * 0.31), 0.25, 0)
    const start = performance.now()
    for (let i = 0; i < 120; i++) manager.tick(prefs, c, 1 / 120, pads)
    if (n >= 0) values.push(((performance.now() - start) * 1000) / 120)
  }
  values.sort((a, b) => a - b)
  metrics[kind] = [values[99], values[189], values[197]]
}
console.log(
  JSON.stringify(
    {
      revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      node: process.version,
      cpu: cpus()[0].model,
      metric:
        'p50 p95 p99 microseconds per processed input, 200 blocks of 120 ticks, synthetic. Excludes USB, browser event queue and presentation.',
      metrics,
    },
    null,
    2,
  ),
)
