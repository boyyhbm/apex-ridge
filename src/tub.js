import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { models } from './models.js'

// External views need parallax through both panes. Keep the cage, the
// driver and the steering shaft in vehicle space, independent of the eye.
const kits = new Map()
const pi = Math.PI
function make(id, road = false) {
  const hard = [],
    moving = [],
    head = []
  function part(geo, color, list = hard) {
    const g = geo.index ? geo.toNonIndexed() : geo
    const rgb = new T.Color(color)
    const data = new Float32Array(3 * g.attributes.position.count)
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    list.push(g)
  }
  function line(color, r, ...points) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    part(new T.TubeGeometry(path, points.length === 2 ? 1 : 14, r, 8), color)
  }
  function pad(c, x, y, z, w, h, d, angle = 0, group = hard) {
    part(new RoundedBoxGeometry(w, h, d, 1, 0.022).rotateX(angle).translate(x, y, z), c, group)
  }
  const [front, roof, tail, z, base, top] = [
    [-0.86, -0.13, 0.83, 0.284, 0.813, 1.203],
    [-1.22, -0.57, 0.428, -0.09, 0.748, 1.132],
    [-0.86, -0.145, 1.05, 0.286, 0.863, 1.21],
  ][id]
  const cage = [0x868885, 0x732723, 0xafa99a][id],
    trim = 0x141619,
    shell = 0x090b0e
  const shoulder = base + 0.052
  const hx = -0.337,
    hy = top - 0.165
  pad(shell, 0, base - 0.077, front + 0.16, 1.351, 0.145, 0.482)
  pad(trim, hx, base - 0.021, front + 0.301, 0.36, 0.145, 0.246)
  pad(shell, 0, 0.416, z + 0.386, 1.319, 0.65, 0.171)
  pad(trim, 0, 0.702, tail + 0.191, 1.27, 0.214, 0.74)
  pad(shell, 0, top - 0.012, (tail + roof) / 2, 0.88, 0.036, (tail - roof) * 0.73)
  for (const s of [-1, 1]) {
    if (road) {
      // Upholstered pillars and the head restraint on the unoccupied seat.
      line(
        trim,
        0.038,
        [0.608 * s, base - 0.024, front + 0.18],
        [0.47 * s, top - 0.063, roof + 0.1],
        [0.51 * s, top - 0.061, z + 0.18],
      )
      line(trim, 0.044, [0.496 * s, top - 0.069, z + 0.166], [0.577 * s, base, tail + 0.105])
      pad(0x242327, s * 0.344, base - 0.067, z + 0.132, 0.392, 0.489, 0.137, 0.16)
      pad(0x211f20, s * 0.344, top - 0.17, z + 0.174, 0.21, 0.211, 0.116, 0.14)
    } else {
      line(cage, 0.023, [0.591 * s, 0.49, front + 0.176], [0.566 * s, base - 0.027, front + 0.168])
      line(cage, 0.023, [0.566 * s, base - 0.027, front + 0.168], [0.48 * s, top - 0.062, roof + 0.137])
      line(cage, 0.023, [0.48 * s, top - 0.062, roof + 0.137], [0.497 * s, top - 0.052, z + 0.195])
      line(
        cage,
        0.025,
        [0.646 * s, 0.395, z + 0.255],
        [0.561 * s, shoulder, z + 0.241],
        [0.49 * s, top - 0.048, z + 0.219],
      )
      line(cage, 0.023, [0.516 * s, top - 0.021, z + 0.217], [0.619 * s, 0.656, tail + 0.419])
    }
    line(0x17181c, 0.035, [0.652 * s, base - 0.025, front], [0.637 * s, base - 0.004, z + 0.193])
    if (!road) line(cage, 0.023, [0.52 * s, top - 0.032, z + 0.233], [-0.52 * s, 0.693, z + 0.299])
    pad(trim, 0.684 * s, base - 0.19, z - 0.174, 0.085, 0.273, 1.298)
  }
  if (!road) line(cage, 0.026, [-0.54, top - 0.032, z + 0.222], [0.54, top - 0.032, z + 0.222])
  if (!road) line(cage, 0.021, [-0.48, top - 0.062, roof + 0.137], [0.48, top - 0.062, roof + 0.137])
  if (road) {
    // Driver eye version is more detailed. Keep the shelf, passenger-facing
    // display and instrument arch visible through the windshield.
    part(
      new T.SphereGeometry(1, 32, 12).scale(0.232, 0.105, 0.148).translate(hx, base + 0.009, front + 0.288),
      trim,
    )
    part(new T.SphereGeometry(0.044, 24, 16).translate(0.007, base + 0.015, front + 0.164), shell)
    pad(0x202226, 0.02, base - 0.073, front + 0.376, 0.252, 0.106, 0.017, -0.09)
    pad(0x535252, 0, base - 0.14, front + 0.383, 1.28, 0.012, 0.021)
  }
  // Bucket, side head restraints and belts.
  pad(shell, hx, hy - 0.186, z + 0.104, 0.445, 0.545, 0.096, 0.167)
  pad(0x202126, hx, hy + 0.014, z + 0.135, 0.302, 0.232, 0.085)
  pad(0x22252c, hx, hy - 0.276, z, 0.433, 0.34, 0.244, 0.208)
  for (const s of [-1, 1]) {
    pad(trim, hx + s * 0.175, hy - 0.025, z + 0.054, 0.062, 0.141, 0.196)
    line(
      0xa41f0b,
      0.026,
      [hx + 0.09 * s, hy - 0.123, z + 0.12],
      [hx + 0.117 * s, hy - 0.136, z - 0.053],
      [hx + 0.075 * s, hy - 0.35, z - 0.182],
    )
    line(
      0x252730,
      0.061,
      [hx + 0.186 * s, hy - 0.186, z + 0.006],
      [hx + 0.211 * s, hy - 0.296, z - 0.194],
      [hx + 0.144 * s, hy - 0.156, z - 0.413],
    )
  }
  if (road) return mergeGeometries(hard)
  // Helmet with a recessed visor band, seal and side pivots.
  const sphere = (color, sx, sy, sz, y, z) =>
    part(new T.SphereGeometry(1, 28, 20).scale(sx, sy, sz).translate(0, y, z), color, head)
  sphere(0xbdbdb6, 0.133, 0.141, 0.148, 0, 0)
  sphere(0x183249, 0.129, 0.072, 0.149, -0.001, -0.022)
  sphere(0xa7a8aa, 0.113, 0.048, 0.118, -0.076, -0.049)
  for (const s of [-1, 1])
    part(
      new T.CylinderGeometry(0.019, 0.019, 0.012, 12).rotateZ(pi / 2).translate(s * 0.133, 0.001, 0),
      0x26272c,
      head,
    )
  const column = new T.Vector3(hx, hy - 0.153, z - 0.422)
  part(new T.TorusGeometry(0.144, 0.017, 8, 36), 0x111215, moving)
  pad(0x2b2e33, 0, 0, 0, 0.232, 0.086, 0.041, 0, moving)
  for (const s of [-1, 1]) pad(0x9d1c13, 0.144 * s, 0.015, 0.006, 0.064, 0.097, 0.083, 0, moving)
  const mesh = (list, roughness) => {
    const material = new T.MeshStandardMaterial({
      roughness,
      vertexColors: true,
      envMapIntensity: 0.22,
      side: T.DoubleSide,
    })
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        outgoingLight*=vec3(.242,.251,.259);
        #include <opaque_fragment>
      `,
      )
    }
    const o = new T.Mesh(mergeGeometries(list), material)
    o.receiveShadow = true
    return o
  }
  const fixed = mesh(hard, 0.74),
    helmet = mesh(head, 0.35),
    hub = mesh(moving, 0.61)
  helmet.position.set(hx, hy, z)
  hub.position.copy(column)
  hub.rotation.x = -0.19
  return { fixed, helmet, hub }
}
export function tub(id, body) {
  if (!kits.has(id)) kits.set(id, make(id))
  const kit = kits.get(id)
  if (id === 0 && !kit.road) kit.road = make(id, true)
  const shell = kit.fixed.clone(),
    helmet = kit.helmet.clone(),
    hub = kit.hub.clone()
  body.add(shell, helmet, hub)
  return (c, distance) => {
    shell.geometry = kit.road && c.spa ? kit.road : kit.fixed.geometry
    shell.visible = helmet.visible = hub.visible = distance < 52
    helmet.rotation.y = -T.MathUtils.clamp(c.delta * 1.52, -0.41, 0.41)
    helmet.rotation.z = c.roll * 0.45
    hub.rotation.z = -c.delta * models[id].lock
  }
}
