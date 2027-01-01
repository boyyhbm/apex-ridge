import { geometry as loadGeometry } from './content/loader.js'
import { pressJoints, aerokit, panelDetail } from './coachwork.js'
import { finishSurface } from './surface.js'
import { panels } from './panels.js'
import { lamps } from './lamps.js'
import { tub } from './tub.js'
import { models } from './models.js'
import { tyreStiffness } from './ride.js'
import { flexibleTyre, runningGear, thermalRotor } from './wheels.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
let perforation
function grille() {
  if (perforation) return perforation
  perforation = texture(
    (g, w, h) => {
      g.fillStyle = '#66696c'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#08090a'
      for (let y = -1; y < 24; y++)
        for (let x = -1; x < 49; x++) {
          g.beginPath()
          for (let i = 0; i < 6; i++)
            g.lineTo(
              (x + (y % 2) * 0.5) * 12 + 6.01 * Math.sin((i * Math.PI) / 3),
              y * 10.4 + 6.01 * Math.cos((i * Math.PI) / 3),
            )
          g.fill()
        }
    },
    576,
    249,
  )
  return perforation
}
export function texture(draw, w = 512, h = 128) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function haze(x, y = 1) {
  return texture(
    (g, w, h) => {
      g.translate(w / 2, h / 2)
      g.scale(w / 2, h / 2)
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      grad.addColorStop(0, 'white')
      grad.addColorStop(x, 'rgba(255,255,255,' + y + ')')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grad
      g.fillRect(-1, -1, 2, 2)
    },
    128,
    128,
  )
}
const fleet = new Map()
const stampedShell = new WeakMap()
const label = (id, full) => models[id][full ? 'exterior' : 'lod']
export const dashParts = () => fleet.get('parcel.glb')
export const cockpitParts = () => fleet.get('cockpit.glb')
export function decodePart(m, file) {
  const g = m.geometry
  // Decode the glTF quantization transform once, sharing geometry across all entrants.
  const decoded = new T.BufferGeometry()
  for (const k of ['position', 'normal']) {
    const a = g.getAttribute(k)
    const values = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) {
      values[i * 3] = a.getX(i)
      values[i * 3 + 1] = a.getY(i)
      values[i * 3 + 2] = a.getZ(i)
    }
    decoded.setAttribute(k, new T.BufferAttribute(values, 3))
  }
  // High-detail meshes store cosine-weighted visibility from an offline
  // hemisphere ray cast. Keep the low-resolution fallback neutral.
  const visibility = g.attributes.color
  if (visibility) {
    const rgb = new Uint8Array(visibility.count * 3)
    const strength = file === 'cockpit.glb' ? 0.88 : 0.73
    for (let i = 0; i < visibility.count; i++) {
      const light = Math.round(255 * (1 - strength * (1 - visibility.getX(i))))
      rgb.fill(light, 3 * i, 3 * i + 3)
    }
    decoded.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
  }
  if (g.attributes.uv) decoded.setAttribute('uv', g.attributes.uv)
  decoded.setIndex(g.index)
  decoded.applyMatrix4(m.matrixWorld)
  if (visibility && file.startsWith('ar-') && ['paint', 'glass', 'red', 'lens'].includes(m.name))
    finishSurface(decoded)
  if (file.startsWith('ar-91') && m.name === 'carbon') aerokit(decoded)
  // Keep the original continuous surface for subpixel projected gaps.
  if (file === 'ar-91.glb' && m.name === 'paint') stampedShell.set(decoded, pressJoints(decoded.clone()))
  return decoded
}
export async function vehicleAssets(ids = models.map((_, i) => i), progress = () => {}, {display = false, signal} = {}) {
  // A visit to the workshop owns only the chosen exterior. Never pin showroom
  // meshes in the driving registry or download cockpit parts for a parked car.
  const destination = display ? new Map() : fleet
  const files = display ? ids.map(id => label(id, true)) :
    ['cockpit.glb', 'parcel.glb', ...ids.flatMap(id => [label(id, true), label(id, false)])]
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  await Promise.all(
    files.map(
      async (file) => {
        if (destination.has(file)) return progress(file)
        const { scene } = await loadGeometry(loader, file, signal)
        signal?.throwIfAborted()
        scene.updateMatrixWorld(true)
        const parts = new Map()
        scene.traverse((m) => {
          if (!m.isMesh) return
          parts.set(m.name, decodePart(m, file))
        })
        destination.set(file, parts)
        progress(file)
      },
    ),
  )
  if (display) return destination
}
// Some procedural trim shares the same materials as vertex-shaded meshes.
export function shadeVertices(geo, mat) {
  if (!mat.isMeshStandardMaterial) return
  mat.vertexColors = true
  if (!geo.attributes.color)
    geo.setAttribute(
      'color',
      new T.BufferAttribute(new Uint8Array(geo.attributes.position.count * 3).fill(255), 3, true),
    )
}
export function car(color, hero, id = 0, number = [91, 28, 46][id], assets = fleet) {
  const group = new T.Group(),
    body = new T.Group()
  group.add(body)
  group.model = id
  group.shell = body
  const standard = (color, metalness = 0.1, roughness = 0.34) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const paint = new T.MeshPhysicalMaterial({
    color,
    metalness: [0.255, 0.41, 0.368][id],
    roughness: 0.247,
    clearcoat: 1,
    clearcoatRoughness: 0.083,
    side: T.DoubleSide,
  })
  paint.color.multiplyScalar([0.739, 0.9, 0.918][id])
  paint.envMapIntensity = 0.58
  const glass = standard(0x12171a, 0.09, 0.125),
    carbon = standard(0x202126, 0.53, 0.264),
    black = standard(0x090b0e, 0.17, 0.46),
    metal = standard(0x7e8184, 0.88, 0.255),
    dark = standard(0x4b4d51, 0.57, 0.33),
    inset = standard(0x030304, 0.045, 0.93)
  Object.assign(glass, { transparent: true, opacity: 0.57, depthWrite: false, envMapIntensity: 0.15 })
  const cabin = tub(id, body)
  const helmet = assets === fleet ? null : body.children[1]
  const braking = { value: 0 }
  const brakeLED = new T.MeshBasicMaterial({ color: new T.Color(1.55, 0.006, 0.003) })
  const red = standard(0x490105, 0.46, 0.149)
  if (id === 0) red.side = T.FrontSide
  red.emissive.setHex(0x290000)
  const lens = standard(0x12171b, 0.16, 0.127)
  // Original projector and four LED islands sit inside the moulded covers.
  const emitter = new T.MeshStandardMaterial({
    color: 0xc2c5c6,
    metalness: 0.4,
    roughness: 0.19,
    emissive: 0xcbdfff,
    emissiveIntensity: 0.76,
  })
  if (id === 0) {
    Object.assign(lens, {
      transparent: true,
      opacity: 0.21,
      metalness: 0.04,
      roughness: 0.068,
      depthWrite: false,
      side: T.FrontSide,
    })
    Object.assign(glass, { metalness: 0, roughness: 0.057, side: T.FrontSide })
    glass.color.setHex(0x0d1210)
  }
  const mats = {
    lamp: emitter,
    paint,
    glass,
    carbon,
    black,
    steel: metal,
    red,
    lens,
    brake: brakeLED,
    chrome: standard(0xb8babf, 0.947, 0.135),
    hook: standard(0xde2411, 0.36, 0.24),
  }
  for (const material of [paint, glass, carbon, metal, dark]) {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        outgoingLight/=1.+.204*max(0.,peak-1.6);
        #include <opaque_fragment>
      `,
      )
    }
  }
  // Damage masks live in vehicle space and are private to each car.
  // Never edit the shared GLB, even when two entrants use the same car.
  const crush = { value: new T.Vector4(0, 0, 0, 0) },
    dirt = { value: 0 }
  const deformation = `
   #include <begin_vertex>
   float endHit=smoothstep(1.47,2.24,abs(position.z))*(position.z<0.?crush.x:crush.y);
   float sideHit=smoothstep(.57,1.02,abs(position.x))*(position.x<0.?crush.z:crush.w);
   float zone=(1.-smoothstep(.73,1.18,position.y));
   float buckling=sin(position.y*38.+position.z*7.)*sin(position.x*19.+position.y*14.);
   transformed.z-=sign(position.z)*zone*endHit*(.208+.05*buckling);
   transformed.x-=sign(position.x)*zone*sideHit*(.084+.032*buckling);
   transformed.y+=zone*endHit*(.035+.034*buckling);
  `
  for (const mat of [paint, glass, carbon, black, brakeLED, red, lens, emitter]) {
    const before = mat.onBeforeCompile
    const painted = mat === paint || mat === carbon
    mat.customProgramCacheKey = () =>
      mat === paint
        ? 'paint' + id
        : mat === red
          ? 'rear' + id
          : mat === lens
            ? 'front' + id
            : mat === glass
              ? 'glass' + id
              : painted
                ? 'damaged-paint'
                : 'damaged-trim'
    mat.onBeforeCompile = (shader) => {
      before.call(mat, shader)
      shader.uniforms.crush = crush
      shader.uniforms.dirtLevel = dirt
      shader.vertexShader =
        'uniform vec4 crush; varying vec4 wearMask;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          deformation + '\nwearMask=vec4(position,zone*max(endHit,sideHit));',
        )
      if (mat === red || (mat === lens && id !== 0)) lamps(shader, id, mat === red, braking)
      if (mat === glass) {
        // Laminated rear glass. Heater wires run across the car in local
        // coordinates. Integrate their coverage once they get subpixel.
        shader.fragmentShader =
          'varying vec4 wearMask; uniform float dirtLevel;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          vec3 pane=wearMask.xyz;
          float span=smoothstep(.72,1.19,pane.z)*(1.-smoothstep(.495,.613,abs(pane.x)));
          float row=(pane.y-.26*pane.z)*42.;
          float pitch=max(fwidth(row),.007);
          float wire=(1.-smoothstep(.01,.017+.54*pitch,abs(fract(row)-.5)))*min(1.,.04/pitch);
          float facingGlass=clamp(dot(normalize(vViewPosition),normal),0.,1.);
          float transmission=span*smoothstep(.05,.65,facingGlass);
          // Two coated glass surfaces absorb the cabin light. Reflectance
          // grows at grazing angles, retaining a view through the side pane.
          float glancing=pow(1.-facingGlass,3.);
          diffuseColor.a=clamp(${id === 0 ? '.66' : '.57'}+.36*glancing+.09*span+.105*dirtLevel,.49,.97);
          outgoingLight*=(.53-.31*transmission)*vec3(.76,.91,.92);
          outgoingLight+=vec3(.066,.041,.013)*wire*span;
          #include <opaque_fragment>
        `,
          )
      }
      if (mat === paint) panels(shader, id)
      if (!painted) return
      shader.fragmentShader =
        'varying vec4 wearMask; uniform float dirtLevel;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
       #include <color_fragment>
       vec3 bodyP=wearMask.xyz;
       float u=bodyP.z+bodyP.x*.81;
       float v=bodyP.y+.014*sin(u*7.)+.023*u;
       vec2 cell=floor(vec2(u*45.,v*143.));
       float speck=fract(sin(dot(mod(cell,133.),vec2(13.13,77.13)))*3453.11);
       float scratch=abs(sin(v*286. + .4*sin(u*41.)));
       float grazing=1.-smoothstep(.02,.23,scratch);
       float scar=smoothstep(.09,.65,wearMask.w*(.41+speck*.63+grazing*1.1));
       float soil=dirtLevel*(.3+.64*speck)*(1.-smoothstep(.16,.76,bodyP.y));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.113,.087,.063),soil);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041+grazing*.33),scar);
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
       #include <roughnessmap_fragment>
       roughnessFactor=mix(roughnessFactor,.88,clamp(scar+soil,0.,1.));
      `,
          )
    }
  }
  const parts = assets.get(label(id, hero))
  const wheels = []
  const detail = []
  const full = assets.get(label(id, true))
  function exterior(parent, name, mat) {
    const base = parts.get(name)
    const mesh = add(parent, base, mat)
    if (hero && stampedShell.has(base)) {
      const formed = stampedShell.get(base)
      if (assets !== fleet) group.panelGeometries = [base, formed]
      group.selectPanels = (camera, height, inside) => {
        const distance = camera.position.distanceTo(group.position)
        const pixels = (0.0062 * height * camera.projectionMatrix.elements[5]) / (2 * Math.max(distance, 1))
        mesh.geometry = !inside && panelDetail(pixels, mesh.geometry === formed) ? formed : base
      }
    }
    if (!hero && full.has(name)) {
      const high = full.get(name)
      shadeVertices(high, mat)
      detail.push({ mesh, base, high })
    }
    return mesh
  }
  function add(parent, geo, mat) {
    shadeVertices(geo, mat)
    const mesh = new T.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.castShadow = mat !== glass && mat !== lens && mat !== brakeLED
    parent.add(mesh)
    return mesh
  }
  for (const name of parts.keys())
    if (name !== 'caliper' && (id === 0 || name !== 'lamp') && !/[FR][LR]$/.test(name))
      exterior(body, name, mats[name])
  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    const tyre = full.get('tyre' + key)
    tyre.computeBoundingBox()
    const pivot = new T.Group(),
      rotor = new T.Group()
    tyre.boundingBox.getCenter(pivot.position)
    const { x, y, z } = pivot.position
    group.add(pivot)
    pivot.add(rotor)
    const width = [0.307, 0.319, 0.286][id] + (z > 0 ? 0.019 : 0)
    const { wheel, brake, far } = runningGear(id, z > 0, Math.sign(x), y, width)
    const spec = models[id]
    const resting = (spec.mass * 9.81 * (z > 0 ? 1 - spec.frontLoad : spec.frontLoad)) / 2
    const flex = hero ? flexibleTyre(wheel, Math.sign(x), y, width, resting / tyreStiffness) : null
    pivot.add(brake)
    rotor.add(wheel, far)
    pivot.position.x += Math.sign(x) * [0.033, 0, 0.005][id]
    wheels.push({ heat: hero ? thermalRotor(wheel) : null, pivot, rotor, far, x, y, z, wheel, brake, flex })
  }
  // Thin optical guides and trim are separate from the body so the stop lights can bloom on braking.
  const partsByMaterial = new Map()
  function part(mat, g) {
    if (g.index) g = g.toNonIndexed()
    if (!partsByMaterial.has(mat)) partsByMaterial.set(mat, [])
    partsByMaterial.get(mat).push(g)
  }
  function box(mat, x, y, z, w, h, d, ax = 0, ay = 0, az = 0) {
    const g = new T.BoxGeometry(w, h, d)
    part(mat, g.rotateX(ax).rotateY(ay).rotateZ(az).translate(x, y, z))
  }
  function outlet(x, y, z, r) {
    if (id === 0) {
      // Rolled lip, tapering inner wall, recessed soot and a shadowed baffle.
      const shell = (material, profile) =>
        part(
          material,
          new T.LatheGeometry(
            profile.map(([a, b]) => new T.Vector2(a, b)),
            48,
          )
            .rotateX(Math.PI / 2)
            .scale(1.055, 1, 1)
            .translate(x, y, z),
        )
      shell(metal, [
        [r + 0.004, -0.053],
        [r + 0.003, 0],
        [r + 0.001, 0.002],
        [r - 0.003, 0.002],
        [r - 0.005, 0],
        [r - 0.006, -0.007],
      ])
      shell(inset, [
        [r - 0.006, -0.007],
        [r - 0.01, -0.015],
      ])
      shell(inset, [
        [r - 0.01, -0.015],
        [r - 0.014, -0.018],
        [0, -0.019],
      ])
      return
    }
    const g = new T.TorusGeometry(r, 0.006, 6, 24)
    part(metal, g.translate(x, y, z))
    const pipe = new T.CylinderGeometry(r + 0.002, r + 0.009, 0.135, 24, 1, true)
    part(dark, pipe.rotateX(Math.PI * 0.5).translate(x, y, z - 0.067))
    part(inset, new T.CircleGeometry(r, 24).translate(x, y, z - 0.001))
  }
  const mesh = standard(0xfafafa, 0.39, 0.49)
  mesh.map = grille()
  if (id === 0) {
    mesh.onBeforeCompile = (shader) => {
      shader.uniforms.crush = crush
      shader.vertexShader =
        'uniform vec4 crush;\n' + shader.vertexShader.replace('#include <begin_vertex>', deformation)
    }
  }
  // Separate the deep lamp bucket, bright ring and convex projector.
  // Local positions are taken from the centres of the two decoded emitters.
  const optical = id === 0 ? standard(0x263344, 0.47, 0.091) : null
  function side(s) {
    if (id === 0) {
      const x = s > 0 ? 0.735 : -0.737
      const centre = 0.756
      const projector = new T.SphereGeometry(0.037, 28, 15)
      part(optical, projector.scale(1, 1, 0.48).translate(x, centre, -1.769))
      for (const [r, t, z, material] of [
        [0.038, 0.0025, -1.779, metal],
        [0.045, 0.004, -1.765, dark],
        [0.048, 0.001, -1.765, metal],
      ]) {
        part(material, new T.TorusGeometry(r, t, 8, 48).translate(x, centre, z))
      }
      // Curved insert set inside the lower lip. This replaces the fins
      // that projected behind the bumper and cast an oversized shadow.
      const sweep = new T.PlaneGeometry(1, 1, 44, 12)
      const attr = sweep.attributes.position
      for (let j = 0; j < attr.count; j++) {
        const a = attr.getX(j) + 0.5,
          b = attr.getY(j) + 0.5
        const u = 0.675 * a
        const lower = 0.205 + 0.013 * a * a
        const upper = 0.463 - 0.042 * Math.pow(a, 4)
        const z = 2.242 - 0.194 * u * u - 0.24 * Math.pow(u, 4) - 0.035 * (1 - b) * (1 - b)
        attr.setXYZ(j, s * u, lower + (upper - lower) * b, z)
      }
      // Leave both exhaust tunnels open.
      const cells = [],
        ind = sweep.index.array
      for (let i = 0; i < ind.length; i += 3) {
        const tri = ind.slice(i, i + 3)
        const dist = Math.min(
          ...Array.from(tri, (k) => Math.hypot(Math.abs(attr.getX(k)) - 0.509, attr.getY(k) - 0.366)),
        )
        if (dist > 0.059) cells.push(...tri)
      }
      sweep.setIndex(cells)
      sweep.computeVertexNormals()
      part(black, sweep)
      // Slats sit behind the curved bumper skin.
      box(black, 0.752 * s, 0.324, 1.947, 0.235, 0.114, 0.05, 0.085, s * 0.73)
      box(carbon, 0.849 * s, 0.166, 0.014, 0.145, 0.066, 1.999, 0, 0, 0.08 * s)
      box(carbon, 0.852 * s, 0.144, 0.011, 0.169, 0.02, 1.91)
      box(inset, s * 0.656, 0.401, -2.09, 0.27, 0.188, 0.039, 0, -s * 0.52)
      for (let j = 0; j < 3; j++)
        box(black, s * 0.642, 0.338 + j * 0.061, -2.135, 0.238, 0.012, 0.03, -0.163, -s * 0.44)
      outlet(0.509 * s, 0.366, 2.21, 0.064)
    } else if (id === 1) {
      box(mesh, s * 0.612, 0.517, 1.852, 0.435, 0.249, 0.019, 0, 0.289 * s)
      box(carbon, s * 0.615, 0.237, 1.896, 0.388, 0.133, 0.178, 0.13, 0.243 * s)
      box(inset, s * 0.539, 0.362, -2.08, 0.56, 0.27, 0.12, 0, -0.483 * s)
      outlet(0.043 * s + 0.01, 0.503, 2.129, 0.036)
    } else {
      box(mesh, s * 0.742, 0.353, 2.428, 0.184, 0.314, 0.031, 0, 0.072 * s)
      for (let j = 0; j < 4; j++) box(carbon, 0.743 * s, 0.249 + 0.064 * j, 2.447, 0.163, 0.015, 0.059, 0.175)
      box(black, s * 0.571, 0.225, 2.388, 0.418, 0.133, 0.149, 0.13, 0.156 * s)
      box(carbon, s * 0.594, 0.127, 2.312, 0.42, 0.071, 0.294, -0.067, 0.151 * s)
      outlet(s * 0.333, 0.203, 2.594, 0.057)
      box(inset, s * 0.197, 0.463, -1.985, 0.373, 0.187, 0.115)
      box(inset, s * 0.583, 0.204, -1.899, 0.301, 0.124, 0.194)
      box(mesh, s * 0.576, 0.208, -2.015, 0.266, 0.12, 0.021, 0, -s * 0.145)
    }
  }
  side(-1)
  side(1)
  if (id === 0) {
    box(mesh, 0, 0.36, -2.239, 0.92, 0.19, 0.02)
    // A flanged splitter curves smoothly back to the wheel arches.
    const edge = new T.Shape()
    edge.moveTo(-0.955, 1.71)
    edge.bezierCurveTo(-0.864, 2.202, -0.532, 2.409, 0, 2.414)
    edge.bezierCurveTo(0.532, 2.409, 0.864, 2.202, 0.955, 1.71)
    edge.lineTo(-0.955, 1.71)
    function lip(material, scale, h, y) {
      const shape = new T.ExtrudeGeometry(edge, {
        depth: h,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.003,
        bevelThickness: 0.003,
        curveSegments: 26,
      })
      shape
        .scale(scale, scale, 1)
        .rotateX(-Math.PI / 2)
        .translate(0, y, -1.71 * (1 - scale))
      part(material, shape)
    }
    lip(black, 0.919, 0.024, 0.169)
    lip(carbon, 0.914, 0.026, 0.192)
    // The previous straight insert was buried 62 mm inside the curved
    // bumper. Follow its horizontal sweep through the return into each tip.
    const insetDepth = (x, y) => 2.242 - 0.194 * x * x - 0.24 * x ** 4 - 0.035 * ((0.463 - y) / 0.258) ** 2
    function trim(y0, y1, half, depth, mat) {
      const shape = new T.PlaneGeometry(1, 1, 48, 6)
      const { position: p, uv } = shape.attributes
      for (let j = 0; j < p.count; j++) {
        const s = uv.getX(j) * 2 - 1,
          t = uv.getY(j)
        const x = s * half * (1 - 0.07 * (1 - t))
        const y = y0 + (y1 - y0) * t + 0.009 * s * s
        const rise = mat === mesh ? 0 : 0.008 * Math.sin(Math.PI * t)
        p.setXYZ(j, x, y, insetDepth(x, y) + depth + rise)
        uv.setY(j, t * 0.36)
      }
      shape.computeVertexNormals()
      part(mat, shape)
    }
    trim(0.318, 0.425, 0.367, 0.004, mesh)
    trim(0.422, 0.431, 0.378, 0.007, carbon)
    trim(0.301, 0.319, 0.379, 0.007, dark)
    trim(0.22, 0.25, 0.585, 0.008, carbon)
  } else if (id === 1) {
    box(mesh, 0, 0.353, -2.328, 0.657, 0.355, 0.013)
    for (let k = -3; k <= 3; k++) box(black, k * 0.093, 0.353, -2.344, 0.007, 0.356, 0.023)
    for (const s of [-1, 1]) box(mesh, s * 0.62, 0.32, -2.036, 0.375, 0.182, 0.014, 0, -s * 0.753)
    box(inset, 0, 0.262, 1.883, 1.225, 0.25, 0.165)
    box(mesh, 0, 0.291, 2.011, 0.777, 0.103, 0.015)
    box(brakeLED, 0, 0.208, 2.088, 0.079, 0.049, 0.008)
  } else {
    box(carbon, 0, 0.214, 2.302, 1.126, 0.174, 0.339, -0.12)
    box(mesh, 0, 0.246, 2.473, 0.519, 0.071, 0.027)
    box(black, 0, 0.637, 2.364, 0.422, 0.106, 0.017)
    box(brakeLED, 0, 0.193, 2.559, 0.081, 0.072, 0.014)
    box(mesh, 0, 0.284, -2.036, 0.692, 0.149, 0.033)
  }
  if (id === 2) for (let k = -3; k <= 3; k++) box(black, k * 0.135, 0.157, 2.425, 0.012, 0.157, 0.307, -0.15)
  for (const [mat, geometries] of partsByMaterial) add(body, mergeGeometries(geometries), mat)
  // Scrutineering plate, fixed to the rear recess. The backing and numbers
  // use the same deformation as the bumper when the rear is damaged.
  const plate = standard(0xffffff, 0.16, 0.46)
  plate.onBeforeCompile = (shader) => {
    shader.uniforms.crush = crush
    shader.vertexShader =
      'uniform vec4 crush;\n' + shader.vertexShader.replace('#include <begin_vertex>', deformation)
  }
  plate.map = texture(
    (g, w, h) => {
      g.fillStyle = '#111318'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#e9e9df'
      g.fillRect(8, 8, 105, h - 16)
      g.fillStyle = '#d63214'
      g.fillRect(8, 8, 105, 22)
      g.fillStyle = '#15171d'
      g.font = 'italic 900 68px sans-serif'
      g.fillText('GT', 11, 103, 92)
      g.fillStyle = '#e4e6df'
      g.font = 'italic 900 118px sans-serif'
      g.textAlign = 'center'
      g.fillText(String(number).padStart(2, '0'), w * 0.61, 107)
      for (const x of [133, w - 18])
        for (const y of [17, h - 17]) {
          g.fillStyle = '#878582'
          g.beginPath()
          g.arc(x, y, 5, 0, Math.PI * 2)
          g.fill()
        }
    },
    384,
    128,
  )
  const [width, height, y, z, tilt] = [
    [0.36, 0.129, 0.604, 2.205, 0],
    [0.314, 0.094, 0.613, 2.065, 0.243],
    [0.392, 0.099, 0.637, 2.379, 0],
  ][id]
  const tag = add(body, new T.PlaneGeometry(width, height).rotateX(-tilt).translate(0, y, z), plate)
  tag.castShadow = false
  const glowMat = new T.SpriteMaterial({
    map: haze(0.16, 0.55),
    blending: T.AdditiveBlending,
    color: 0xff1605,
    depthWrite: false,
    opacity: 0.43,
  })
  for (const x of id ? [-0.68, 0.68] : [-0.68, 0, 0.68]) {
    const glow = new T.Sprite(glowMat)
    glow.position.set(x, [0.806, 0.695, 0.742][id], x === 0 ? 2.155 : [2.035, 1.973, 2.367][id])
    glow.scale.set(id ? 0.65 : 0.755, 0.16, 1)
    body.add(glow)
  }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.64, 6.81),
    new T.MeshBasicMaterial({
      map: haze(0.57, 0.96),
      color: 0x03010a,
      opacity: 0.97,
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.024
  group.add(shadow)
  const jacks = []
  if (hero) {
    const ram = new T.CylinderGeometry(0.053, 0.07, 1, 16)
    for (const x of [-0.69, 0.69])
      for (const z of [-0.84, 0.84]) {
        const jack = add(group, ram, metal)
        jack.position.set(x, 0, z)
        jacks.push(jack)
      }
  }
  if (id === 0) {
    // True GLB LED islands, behind a clear cover. The centre projector
    // remains dark in daylight, with a bright core for low beams.
    group.dipped = (gain) => {
      emitter.emissiveIntensity = 2.35 + gain * 0.9
      optical.emissive.setRGB(1.35 * gain, 1.55 * gain, 1.86 * gain)
    }
  }
  let near = false
  group.update = (c, me, lift = 0, q = 0) => {
    shadow.position.y = 0.024 - lift
    shadow.material.opacity = 0.97 - 2.8 * lift
    for (const jack of jacks) {
      jack.visible = lift > 0.001
      jack.scale.y = 0.21 + lift
      jack.position.y = 0.105 - lift * 0.5
    }
    const damage = c.damage
    if (c.damageEnabled) crush.value.set(damage.nose, damage.tail, damage.left, damage.right)
    else crush.value.set(0, 0, 0, 0)
    dirt.value = c.grime
    braking.value = T.MathUtils.smoothstep(c.brake, 0.035, 0.28)
    brakeLED.color.setRGB(0.37 + braking.value * 5.4, 0.005, 0.002)
    const gap = Math.abs(c.s - me.s) % c.circuit
    const distance = Math.min(gap, c.circuit - gap)
    // Hysteresis keeps paint, vents and wheel spokes stable near the transition.
    const close = q > 0 && distance < (q === 2 ? 26 : 14) + (near ? 4 : 0)
    if (near !== close) {
      near = close
      for (const { mesh, base, high } of detail) mesh.geometry = near ? high : base
    }
    cabin(c, distance)
    if (helmet) helmet.visible = false
    tag.visible = hero || distance < 48
    wheels.forEach(({ heat, pivot, rotor, x, y, z, far, wheel, brake, flex }, i) => {
      // Retain tyre silhouettes in the distance without drawing subpixel brake hardware.
      const detailed = hero || distance < (q === 2 ? 28 : 17) + (wheel.visible ? 3 : 0)
      wheel.visible = brake.visible = detailed
      far.visible = !detailed
      pivot.rotation.y = hero ? -c.wheels[i].angle : z < 0 ? -c.delta : 0
      rotor.rotation.x = hero ? c.wheels[i].rotation : c.wheelAngle
      pivot.rotation.z = hero && c.damageEnabled ? Math.sign(x) * damage.suspension * 0.057 : 0
      if (heat) heat(c.wheels[i].brakeTemp)
      if (flex) flex(rotor.rotation.x, c.wheels[i].hub, c.wheels[i].road, lift)
      // The chassis origin in world.js is 8 mm above the spline.
      pivot.position.y =
        y -
        0.008 +
        (hero
          ? c.wheels[i].hub
          : c.apron && c.x + x > 0
            ? 0
            : Math.abs(c.x + x) > 6.26 && Math.abs(c.x + x) < 7.27
              ? 0.049
              : 0)
    })
    glowMat.opacity = c.brake > 0.1 ? 0.78 : 0.187
    body.rotation.z = c.roll
    body.rotation.x = c.pitch
    body.position.y = c.heave - [0.034, 0.009, 0.012][id]
  }
  if (hero && assets === fleet) {
    // Cast the same damaged silhouette that is visible in the colour pass.
    group.sunDepth = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
    group.sunDepth.onBeforeCompile = plate.onBeforeCompile
    // Reuse the actual front sheet metal, scuttle and vents from this car.
    // The cockpit pass must exclude the exterior glass and roof. Share the
    // vertex buffers, paint, crush uniforms and reflection probe.
    const nose = new T.Group()
    const cut = [-0.89, -1.055, -0.85][id]
    for (const key of ['paint', 'carbon', 'black', 'steel']) {
      const orig = full.get(key)
      if (!orig) continue
      const { position: p } = orig.attributes
      const ids = []
      const index = orig.index?.array
      for (let j = 0; j < (index?.length ?? p.count); j += 3) {
        const a = index ? index[j] : j,
          b = index ? index[j + 1] : j + 1,
          c = index ? index[j + 2] : j + 2
        // The R8's exterior wiper is part of its carbon mesh. The cabin
        // already includes the arm and blade at the base of its own pane.
        if (id === 1 && key === 'carbon' && Math.max(p.getY(a), p.getY(b), p.getY(c)) > 0.788) continue
        if (
          Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) < cut &&
          Math.max(p.getY(a), p.getY(b), p.getY(c)) > 0.59
        )
          ids.push(a, b, c)
      }
      if (!ids.length) continue
      const geo = new T.BufferGeometry()
      for (const [name, attr] of Object.entries(orig.attributes)) geo.setAttribute(name, attr)
      geo.setIndex(ids)
      const mesh = new T.Mesh(geo, mats[key])
      mesh.layers.set(3)
      mesh.receiveShadow = true
      nose.add(mesh)
    }
    const driverSkin = new T.Group()
    driverSkin.add(nose)
    driverSkin.visible = false
    group.driverSkin = driverSkin
    group.showNose = (inside) => {
      driverSkin.visible = inside
      group.visible = !inside
      if (!inside) return
      driverSkin.position.copy(group.position)
      driverSkin.quaternion.copy(group.quaternion)
      nose.position.copy(body.position)
      nose.quaternion.copy(body.quaternion)
    }
  }
  // Mirror the right hub positions into the road's lateral/forward axes.
  // Body meshes point down local -Z.
  const front = wheels[1].pivot.position,
    rear = wheels[3].pivot.position
  group.footprint = new T.Vector4(Math.abs(front.x), -front.z, Math.abs(rear.x), -rear.z)
  group.wheelFaces = wheels.map((o) => o.wheel)
  group.coat = [paint, glass, carbon, lens, red]
  return group
}
