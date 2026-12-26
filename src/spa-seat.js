import { MathUtils as M, Quaternion, Vector3 } from 'three'

// Distances from the chassis origin, in metres. The existing dash was modelled
// in a pitched local frame. Preserve its mounting angle as the eye moves.
const anchor = new Vector3(-0.334, 1.109, 0.285)
const mounting = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.041)
const eye = new Vector3(-0.334, 1.127, 0.364)
const inverseView = new Quaternion()
const shell = new Quaternion()
const shift = new Vector3()

export function seatLens(speed, aspect) {
  // A small change in focal length at motorway speeds, zero slope at both
  // endpoints. One projection covers instruments, glass, hood and scenery.
  const openness = M.smootherstep(Math.abs(speed), 14, 63)
  const vertical = M.lerp(50.5, 53.25, openness)
  return vertical + M.clamp((1.45 - aspect) * 16, 0, 15)
}
export function placeEye(camera, chassis, driver, c) {
  const local = shift.copy(eye)
  local.x -= driver.lateral
  local.y += driver.heave
  local.z += driver.longitudinal
  camera.position.copy(local.applyQuaternion(chassis.quaternion)).add(chassis.position)
  camera.fov = seatLens(c.v, camera.aspect)
  camera.rotation.x -= 0.045
}

// A cockpit in the view hierarchy needs the *inverse* of all head motion.
// Subtracting the Euler angles separately fails on simultaneous pitch and yaw.
export function mountCabin(root, camera, chassis, c) {
  inverseView.copy(camera.quaternion).invert()
  shell.multiplyQuaternions(chassis.quaternion, chassis.shell.quaternion)
  root.quaternion.multiplyQuaternions(inverseView, shell).multiply(mounting)
  root.position.copy(anchor).applyQuaternion(shell)
  shift.set(0, c.heave, 0).applyQuaternion(chassis.quaternion)
  root.position.add(shift).add(chassis.position).sub(camera.position).applyQuaternion(inverseView)
}
