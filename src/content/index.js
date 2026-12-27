import p from './vehicles/ar-91.json' with { type: 'json' }
import a from './vehicles/ar-28.json' with { type: 'json' }
import b from './vehicles/ar-46.json' with { type: 'json' }
import spa from './tracks/spa.json' with { type: 'json' }
import monza from './tracks/monza.json' with { type: 'json' }
import ring from './tracks/spielberg.json' with { type: 'json' }
import alpine from './tracks/alpine.json' with { type: 'json' }
export const vehicles = [p, a, b],
  tracks = [spa, monza, ring, alpine]
export const manufacturers = [...new Set(vehicles.map((m) => m.manufacturer))]
export const modes = {
  solo: 'Одиночная гонка',
  practice: 'Свободная практика',
  race: 'Сетевая гонка',
  sprint: 'Спринт · 120 м',
}
export const events = tracks.flatMap((t) => Object.keys(modes).map((mode) => ({ track: t.id, mode })))
export const assets = new Set(vehicles.flatMap((v) => [v.cover, v.exterior, v.interior, v.lod]))
export function validate(cars, roads) {
  const ids = new Set()
  for (const v of [...cars, ...roads]) {
    if (
      !/^[a-z0-9-]+$/.test(v.id) ||
      ids.has(v.id) ||
      !(v.version > 0) ||
      !v.name ||
      !v.license ||
      v.network?.physics !== 1
    )
      throw Error('Manifest ' + v.id)
    ids.add(v.id)
  }
  for (const v of cars) {
    if (
      !v.manufacturer ||
      ![v.exterior, v.lod, v.interior].every((n) => /^[\w-]+\.glb$/.test(n)) ||
      !(v.physics?.ratios?.length > 1) ||
      !['maxLock', 'mass', 'maximumKW', 'wheelbase', 'torque', 'friction'].every(
        (n) => Number.isFinite(v.physics[n]) && v.physics[n] > 0,
      )
    )
      throw Error('Vehicle ' + v.id)
  }
  for (const t of roads)
    if (
      !t.layouts?.every((l) => l.meters > 0) ||
      !t.layouts.length ||
      !t.geometry ||
      t.checkpoints?.at(-1) !== 1 ||
      t.checkpoints.some((v, i) => v <= (t.checkpoints[i - 1] ?? 0)) ||
      !t.start?.step ||
      !t.weather?.length
    )
      throw Error('Route ' + t.id)
}
validate(vehicles, tracks)
export const protocol = 'grid-1'
export const version = [...vehicles, ...tracks].map((x) => x.id + '@' + x.version).join(',')
export const compatible = (m) => m.protocol === protocol && m.version === version
