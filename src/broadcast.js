import { Vector3, MathUtils } from 'three'
import { frame, length, activeTrack, curvature, runoff, wrap, clamp } from './race.js'
import { station } from './pit.js'

// Fixed tripods. Shorter shots around hairpins keep the subject on the
// visible side of the barriers. Camera centres never follow car translation.
const rigs = new WeakMap()
function build() {
  const setups = []
  let start = -76
  while (start < length - 76) {
    let span = 0,
      turn = 0
    while (span < 116 && turn < 0.56) {
      turn += Math.abs(curvature(start + span)) * 3
      span += 3
    }
    span = Math.max(32, span)
    if (start + span > length - 106) span = length - 76 - start
    const i = setups.length
    const at = start + span * (i % 3 === 2 ? 0.32 : 0.65)
    const f = frame(at)
    const s = station(at, length)
    const side = Math.abs(s) < 217 ? 1 : curvature(at) > 0 ? -1 : 1
    const height = turn > 0.33 ? 4.8 : [1.58, 2.32, 1.26, 3.8, 1.14][i % 5]
    const x = side * (8.1 + runoff(at, side) * 0.85)
    setups.push({ end: start + span, at, position: f.at(x, height), width: [8.9, 11.8, 8, 13.2, 9.3][i % 5] })
    start += span
  }
  return setups
}
export function cameraRig(race) {
  if (!rigs.has(activeTrack)) rigs.set(activeTrack, build())
  const s = wrap(race.me.s + 76, length) - 76
  const all = rigs.get(activeTrack)
  const shot = all.find((r) => s < r.end) || all[0]
  if (!race.pit.active) return shot
  const at = station(race.me.s, length)
  if (at < -138 || at > 119) return shot
  const bay = at < -48 ? -61 : at < 4 ? -11 : at < 66 ? 52 : 99
  return {
    at: bay,
    position: frame(bay).at(9.26, bay === -11 ? 2.54 : 3.47),
    width: bay === -11 ? 7.56 : 10.4,
  }
}
export function broadcast(cam, race) {
  const rig = cameraRig(race),
    c = race.me,
    here = frame(c.s)
  cam.position.copy(rig.position)
  const centre = here.at(c.x, 0.69 + c.heave * 0.48)
  const distance = cam.position.distanceTo(centre)
  const velocity = here.dir
    .clone()
    .multiplyScalar(Math.sqrt(Math.max(0, c.v * c.v - c.dx * c.dx)) * (c.backward ? -1 : 1))
    .addScaledVector(here.right, c.dx)
  // Keep room for the car to move into frame and prevent abrupt zooming at the pan.
  const width = rig.width + 0.093 * distance + Math.max(0, 12 - distance) * 0.34
  const height = width / Math.min(1.95, cam.aspect)
  const aim = centre.clone().addScaledVector(velocity, Math.min(0.027, (width * 0.081) / (c.v + 0.1)))
  aim.y += height * 0.042
  cam.lookAt(aim)
  cam.fov = clamp(2 * Math.atan(height / (2 * distance)) * MathUtils.RAD2DEG, 5.6, 88)
  const shutter = 1 / 155
  const across = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion)
  const up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
  return {
    focus: distance,
    panX: clamp((velocity.dot(across) * shutter) / (height * cam.aspect), -0.047, 0.047),
    panY: clamp((velocity.dot(up) * shutter) / height, -0.03, 0.03),
  }
}
