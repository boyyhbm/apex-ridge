import { Matrix4, Vector2, Vector3, Quaternion, MathUtils } from 'three'

const radians = Math.PI / 180
// Push-pull steering. Each transfer has a distinct interval with a planted
// opposite hand. Driven entirely by the displayed wheel, even while unwinding.
export function gripStep(angle, side) {
  const magnitude = Math.abs(angle) / radians
  const raised = side * angle > 0
  const start = raised ? 94 : 49
  const travel = 110
  const cycle = Math.max(0, (magnitude - start) / travel)
  const fraction = MathUtils.smoothstep((cycle % 1) * travel, 0, 43)
  return {
    angle: angle - Math.sign(angle) * travel * radians * (Math.floor(cycle) + fraction),
    release: 4 * fraction * (1 - fraction),
  }
}

export function driverArms() {
  const uniform = () => ({ value: new Matrix4() })
  const thumbLift = new Vector2()
  const uniforms = {
    thumbLift: { value: thumbLift },
    leftPalm: uniform(),
    rightPalm: uniform(),
    leftCuff: uniform(),
    rightCuff: uniform(),
  }
  const pivot = new Vector3(),
    wrist = new Vector3(),
    shaft = new Vector3(),
    elbow = new Vector3()
  const swing = new Quaternion()
  function pose(side, wheel, hand, sleeve) {
    const { angle, release } = gripStep(wheel, side)
    // Use wheel-local proximity to the thumb swell. The base pose clears
    // the rest but it passes underneath the thumb during a hand change.
    const delta = side * (angle - wheel)
    const gap = Math.abs(Math.sin(0.42 + delta) - 0.28)
    thumbLift.setComponent(
      side > 0 ? 1 : 0,
      0.008 * Math.max(MathUtils.smoothstep(release, 0, 0.2), 1 - MathUtils.smoothstep(gap, 0.07, 0.127)),
    )
    hand.makeRotationZ(angle)
    hand.setPosition(
      side * 0.009 * release * Math.cos(angle),
      side * 0.009 * release * Math.sin(angle),
      0.007 * release,
    )
    pivot.set(0.2 * side, -0.016, 0.081)
    wrist.copy(pivot).applyMatrix4(hand)
    // Solve the elbow direction in column space. A rigid lower arm preserves
    // both cross-section and length through tight bends and avoids a spiral.
    elbow.set(side * 0.249, -0.154, 0.376)
    shaft.subVectors(elbow, pivot).transformDirection(hand)
    elbow.y += 0.24 * (wrist.y - pivot.y)
    elbow.x += 0.25 * (wrist.x - pivot.x)
    elbow.sub(wrist).normalize()
    swing.setFromUnitVectors(shaft, elbow)
    sleeve.makeRotationFromQuaternion(swing).multiply(hand).setPosition(0, 0, 0)
    sleeve.setPosition(wrist.sub(pivot.applyMatrix4(sleeve)))
  }
  function update(wheel, touring) {
    pose(-1, wheel, uniforms.leftPalm.value, uniforms.leftCuff.value)
    pose(1, wheel, uniforms.rightPalm.value, uniforms.rightCuff.value)
    if (!touring) thumbLift.set(0, 0)
  }
  // Beauty and shadow passes use the same deformation. In the depth pass
  // normals may be compiled out, so derive the matrix outside those chunks.
  function bind(shader) {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'uniform vec2 thumbLift; uniform mat4 leftPalm, rightPalm, leftCuff, rightCuff;\n' +
      shader.vertexShader
        .replace(
          'void main() {',
          `void main() {
        mat4 palm = position.x < 0.0 ? leftPalm : rightPalm;
        mat4 cuff = position.x < 0.0 ? leftCuff : rightCuff;
        float flex = smoothstep(.052, .130, position.z);
        mat4 pose = palm + flex * (cuff - palm);
      `,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
        objectNormal = mat3(pose) * objectNormal;
      `,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        float lift = position.x < 0.0 ? thumbLift.x : thumbLift.y;
        float tip = smoothstep(.047,.057,position.y)*(1.-smoothstep(.164,.185,length(position.xy)));
        transformed.z += lift*tip*smoothstep(.001,.009,position.z)*(1.-smoothstep(.024,.058,position.z));
        transformed = (pose * vec4(transformed, 1.)).xyz;
      `,
        )
  }
  return { uniforms, update, bind }
}
