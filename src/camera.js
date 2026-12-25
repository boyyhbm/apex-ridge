import { placeEye } from './spa-seat.js'
import { broadcast } from './broadcast.js'
import * as T from 'three'
import { frame, clamp, runoff } from './race.js'
const V = T.Vector3
export function updateCamera(camera, cars, race, cam, dt, lastCamera, head) {
  const me = race.me,
    f = frame(me.s)
  const behind = cam === 2 ? -0.74 : cam === 1 ? 10 : 6.32
  const height = cam === 2 ? 1.156 : cam === 1 ? 4.6 : 1.78
  const origin = f.at(me.x, height).addScaledVector(f.dir, -behind)
  const aim = frame(me.s + (cam === 2 ? 24 : 15)).at(me.x * 0.87, cam === 2 ? 0.62 : 1.04)
  if (cam !== 2 && cam !== 3) {
    const lane = frame(me.s - behind)
    const offset = origin.clone().sub(lane.p).dot(lane.right)
    const boundary =
      race.pit.active || (me.apron && me.x > 6) ? 17 : 8.7 + runoff(me.s - behind, Math.sign(offset))
    origin.addScaledVector(lane.right, clamp(offset - me.dx * 0.107, -boundary, boundary) - offset)
    const spin = T.MathUtils.smoothstep(1 - Math.cos(me.heading), 0.035, 0.85)
    if (spin > 0) {
      origin.lerp(
        f
          .at(me.x, height + 1.1)
          .addScaledVector(f.dir, -behind * Math.cos(me.heading))
          .addScaledVector(f.right, -behind * Math.sin(me.heading)),
        spin,
      )
      const outside = origin.clone().sub(f.p).dot(f.right)
      const edge = 8.7 + runoff(me.s - behind * Math.cos(me.heading), Math.sign(outside))
      origin.y += Math.min(4, Math.max(0, Math.abs(outside) - edge) * 1.25)
    }
    // During a slide keep the vehicle in view. Blend directions of equal
    // length so the distant vanishing point cannot pull it off screen.
    const focus = f.at(me.x, 0.81)
    const follow = Math.max(spin, race.pit.active ? 0 : T.MathUtils.smoothstep(Math.abs(me.x), 5.2, 9.3))
    aim.sub(origin).setLength(origin.distanceTo(focus)).add(origin).lerp(focus, follow)
  }
  const shake = Math.sin(race.time * 43) * (race.impact * 0.024 + me.slip * 0.0015)
  const cockpitStep = lastCamera === cam && cam === 3 ? dt : 0
  const driver = cam === 3 ? head(race, cockpitStep) : null

  camera.position.copy(origin)
  camera.position.y += shake + me.heave * (cam === 2 ? 1 : 0.4)
  if (cam === 2) {
    const chassis = cars[0]
    const mount = new V(0, height + me.heave, -0.74)
    camera.position.copy(mount.applyQuaternion(chassis.quaternion).add(chassis.position))
    camera.position.y += shake
    aim.copy(camera.position).add(new V(0, -0.8 + me.pitch * 19, -24).applyQuaternion(chassis.quaternion))
  }
  if (driver) {
    const car = cars[0]
    camera.position.copy(
      new V(
        -0.334 - driver.lateral,
        [1.106, 1.055, 1.105][me.model] + driver.heave,
        0.285 + driver.longitudinal,
      )
        .applyQuaternion(car.quaternion)
        .add(car.position),
    )
    camera.position.y += shake * 0.45
  }
  // Low tracking shot during the countdown. The fifth view keeps the camera
  // on a driver-controlled orbit around the car during the lap.
  const intro =
    cam === 0 && camera.aspect > 1.18 ? T.MathUtils.smoothstep(race.countdown || 0, 0.25, 2.75) : 0
  const cinema = cam === 4 ? 1 : intro
  let orbitFocus = 0
  if (cinema > 0) {
    const orbit = race.orbit
    const angle = cam === 4 ? (orbit?.angle ?? -0.578) : -0.613 * intro
    const range = cam === 4 ? (orbit?.range ?? 5.73) : T.MathUtils.lerp(behind, 5.485, intro)
    const elev = cam === 4 ? (orbit?.height ?? 0.615) : T.MathUtils.lerp(height, 0.61, intro)
    const chassis = cars[0]
    const rig = (x, y, z) => new V(x, y, z).applyQuaternion(chassis.quaternion).add(chassis.position)
    const distance = range * Math.max(1, 1.24 / camera.aspect)
    const from = rig(distance * Math.sin(angle), elev, distance * Math.cos(angle))
    const outside = from.clone().sub(f.p).dot(f.right)
    from.addScaledVector(f.right, clamp(outside, -8.99, race.pit.active ? 17.42 : 8.99) - outside)
    // Rise over the barrier rather than passing inside the body at the edge of the road.
    const clearance = from.distanceTo(chassis.position)
    if (clearance < 4.2) from.y += 4.2 - clearance
    camera.position.lerp(from, cinema)
    const view = rig(0, 0.81, 0.192)
    // Measure before normalizing the two aim directions for the opening shot.
    orbitFocus = camera.position.distanceTo(view)
    const focus = aim.distanceTo(camera.position)
    view.sub(camera.position).setLength(focus).add(camera.position)
    aim.lerp(view, cinema)
  }
  camera.lookAt(aim)
  camera.rotateZ(me.roll * (cam === 2 ? 0.8 : -0.48) + shake * 0.21)
  camera.fov = (cam === 2 ? 61 : 51) + Math.min(me.v * 0.18, 13) + (camera.aspect < 1 ? 14 : 0)
  if (cam === 0 && camera.aspect > 1.18) camera.fov = 44.8 + Math.min(me.v * 0.115, 8.5)
  if (driver) {
    camera.rotation.set(driver.pitch, driver.yaw, driver.roll + Math.atan(f.bank), 'YXZ')
    camera.fov = 60 + clamp((1.42 - camera.aspect) * 12, 0, 10)
    if (me.spa && me.model === 0) placeEye(camera, cars[0], driver, me)
  }
  if (cinema) camera.fov = T.MathUtils.lerp(camera.fov, 35.6, cinema)
  const lens = cam === 5 ? broadcast(camera, race) : null
  camera.updateProjectionMatrix()
  return { cinema, lens, orbitFocus, driver, cockpitStep }
}
