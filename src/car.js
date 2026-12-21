import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
let perforation
function grille() {
  if (perforation) return perforation
  perforation = texture(
    (g, w, h) => {
      g.fillStyle = '#484a51'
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
const V = T.Vector3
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
const label = (id, full) => ['ar-91', 'ar-28', 'ar-46'][id] + (full ? '' : '-lod') + '.glb'
export const cockpitParts = () => fleet.get('cockpit.glb')
export async function vehicleAssets() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  await Promise.all(
    ['cockpit.glb', ...[0, 1, 2].flatMap((id) => [label(id, true), label(id, false)])].map(async (file) => {
      const { scene } = await loader.loadAsync(window.apexAssets?.[file] || 'assets/' + file + '?v=8')
      scene.updateMatrixWorld(true)
      const parts = new Map()
      scene.traverse((m) => {
        if (!m.isMesh) return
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
        parts.set(m.name, decoded)
      })
      fleet.set(file, parts)
    }),
  )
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
export function car(color, hero, id = 0, number = [91, 28, 46][id]) {
  const group = new T.Group(),
    body = new T.Group()
  group.add(body)
  const standard = (color, metalness = 0.1, roughness = 0.34) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const paint = new T.MeshPhysicalMaterial({
    color,
    metalness: 0.61,
    roughness: 0.201,
    clearcoat: 0.87,
    clearcoatRoughness: 0.078,
    side: T.DoubleSide,
  })
  const glass = standard(0x080e19, 0.94, 0.085),
    carbon = standard(0x202126, 0.53, 0.264),
    black = standard(0x090b0e, 0.17, 0.46),
    rubber = standard(0x17181c, 0.04, 0.62),
    metal = standard(0x7e8184, 0.88, 0.255),
    dark = standard(0x4b4d51, 0.57, 0.33),
    inset = standard(0x030304, 0.045, 0.93)
  const led = new T.MeshBasicMaterial({ color: new T.Color(5.7, 0.045, 0.009) })
  const brakeLED = new T.MeshBasicMaterial({ color: new T.Color(1.55, 0.006, 0.003) })
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(3.2, 3.54, 4) })
  const red = standard(0x5c0104, 0.36, 0.19)
  red.emissive.setHex(0x520000)
  const lens = standard(0x526576, 0.72, 0.07)
  lens.transparent = true
  lens.depthWrite = false
  lens.opacity = 0.315
  const mats = {
    paint,
    glass,
    carbon,
    black,
    tyre: rubber,
    steel: metal,
    rim: dark,
    red,
    lens,
    brake: brakeLED,
    caliper: standard(0xed2411, 0.47, 0.29),
    chrome: standard(0xb8babf, 0.947, 0.135),
    lamp,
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
  const crush = { value: new T.Vector4() },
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
  for (const mat of [paint, glass, carbon, black, led, brakeLED, red, lamp, lens]) {
    const before = mat.onBeforeCompile
    const painted = mat === paint || mat === carbon
    mat.customProgramCacheKey = () => (mat === glass ? 'glass' : painted ? 'damaged-paint' : 'damaged-trim')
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
      if (mat === glass) {
        // Laminated rear glass. Heater wires run across the car in local
        // coordinates. Integrate their coverage once they get subpixel.
        shader.fragmentShader =
          'varying vec4 wearMask;\n' +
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
          outgoingLight*=.92-.55*transmission;
          outgoingLight+=vec3(.066,.041,.013)*wire*span;
          #include <opaque_fragment>
        `,
          )
      }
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
  const parts = fleet.get(label(id, hero))
  const wheels = []
  const detail = []
  const full = fleet.get(label(id, true))
  function exterior(parent, name, mat) {
    const base = parts.get(name)
    const mesh = add(parent, base, mat)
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
    mesh.castShadow = mat !== lens && mat !== led && mat !== brakeLED && mat !== lamp
    parent.add(mesh)
    return mesh
  }
  for (const name of parts.keys()) if (!/[FR][LR]$/.test(name)) exterior(body, name, mats[name])
  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    const tyre = parts.get('tyre' + key)
    tyre.computeBoundingBox()
    const pivot = new T.Group(),
      rotor = new T.Group()
    tyre.boundingBox.getCenter(pivot.position)
    const { x, y, z } = pivot.position
    group.add(pivot)
    pivot.add(rotor)
    const trim = []
    for (const name of ['tyre', 'rim', 'steel']) {
      const geo = parts.get(name + key)
      if (!geo) continue
      const obj = exterior(rotor, name + key, mats[name])
      obj.position.copy(pivot.position).negate()
      if (name !== 'tyre') trim.push(obj)
    }
    pivot.position.x += Math.sign(x) * [0.033, 0, 0.005][id]
    wheels.push({ pivot, rotor, trim, x, y, z })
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
  function tube(mat, r, pts) {
    part(mat, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new V(...p))), hero ? 26 : 12, r, 6))
  }
  function outlet(x, y, z, r) {
    const g = new T.TorusGeometry(r, 0.006, 6, 24)
    part(metal, g.translate(x, y, z))
    const pipe = new T.CylinderGeometry(r + 0.002, r + 0.009, 0.135, 24, 1, true)
    part(dark, pipe.rotateX(Math.PI * 0.5).translate(x, y, z - 0.067))
    part(inset, new T.CircleGeometry(r, 24).translate(x, y, z - 0.001))
  }
  const mesh = standard(0xb7b9bf, 0.45, 0.61)
  mesh.map = grille()
  function side(s) {
    const line = (m, r, p) =>
      tube(
        m,
        r,
        p.map(([x, y, z]) => [x * s, y, z]),
      )
    if (id === 0) {
      const optics = [
        [0, 0.812, 2.14],
        [0.195, 0.81, 2.135],
        [0.402, 0.81, 2.103],
        [0.517, 0.81, 2.068],
        [0.611, 0.806, 2.021],
        [0.717, 0.801, 1.936],
        [0.779, 0.796, 1.862],
        [0.836, 0.791, 1.798],
      ]
      line(led, 0.008, optics)
      line(brakeLED, 0.006, [
        [0.492, 0.773, 2.13],
        [0.58, 0.77, 2.089],
        [0.674, 0.771, 2.033],
        [0.753, 0.775, 1.962],
        [0.804, 0.778, 1.888],
      ])
      box(black, 0.692 * s, 0.317, 1.97, 0.242, 0.125, 0.095, 0.085, s * 0.49)
      box(carbon, 0.849 * s, 0.166, 0.014, 0.145, 0.066, 1.999, 0, 0, 0.08 * s)
      box(carbon, 0.852 * s, 0.144, 0.011, 0.169, 0.02, 1.91)
      box(mesh, s * 0.626, 0.392, -2.163, 0.28, 0.192, 0.019, 0, -s * 0.44)
      for (let j = 0; j < 3; j++)
        box(black, s * 0.628, 0.329 + j * 0.061, -2.178, 0.282, 0.012, 0.03, -0.163, -s * 0.44)
      outlet(0.509 * s, 0.366, 2.197, 0.06)
      for (const dx of [-1, 1])
        for (const dy of [-1, 1])
          part(
            lamp,
            new T.SphereGeometry(0.017, 8, 6).translate(
              (0.714 + dx * 0.045) * s,
              0.742 + 0.041 * dy,
              -1.935 + 0.043 * dy + 0.025 * dx,
            ),
          )
    } else if (id === 1) {
      line(led, 0.012, [
        [0.412, 0.708, 2.013],
        [0.47, 0.727, 1.979],
        [0.632, 0.728, 1.91],
        [0.762, 0.729, 1.859],
        [0.822, 0.723, 1.84],
        [0.845, 0.693, 1.83],
        [0.827, 0.667, 1.854],
        [0.734, 0.662, 1.896],
        [0.563, 0.66, 1.957],
        [0.501, 0.663, 1.985],
      ])
      line(brakeLED, 0.008, [
        [0.48, 0.697, 1.983],
        [0.606, 0.695, 1.935],
        [0.78, 0.698, 1.87],
      ])
      box(mesh, s * 0.612, 0.517, 1.852, 0.435, 0.249, 0.019, 0, 0.289 * s)
      box(carbon, s * 0.615, 0.237, 1.896, 0.388, 0.133, 0.178, 0.13, 0.243 * s)
      box(inset, s * 0.539, 0.362, -2.08, 0.56, 0.27, 0.12, 0, -0.483 * s)
      line(lamp, 0.009, [
        [0.433, 0.448, -2.312],
        [0.721, 0.46, -2.21],
        [0.815, 0.49, -2.097],
        [0.844, 0.536, -1.976],
      ])
      outlet(0.043 * s + 0.01, 0.503, 2.129, 0.036)
    } else {
      // Staggered L-shaped light guides follow the two-piece tail lenses.
      line(led, 0.012, [
        [0.39, 0.739, 2.37],
        [0.458, 0.722, 2.369],
        [0.567, 0.719, 2.353],
        [0.657, 0.718, 2.32],
        [0.738, 0.727, 2.278],
        [0.775, 0.76, 2.246],
        [0.793, 0.809, 2.218],
        [0.832, 0.818, 2.151],
      ])
      line(brakeLED, 0.008, [
        [0.455, 0.754, 2.36],
        [0.57, 0.749, 2.341],
        [0.698, 0.753, 2.31],
        [0.744, 0.771, 2.278],
      ])
      box(mesh, s * 0.742, 0.353, 2.428, 0.184, 0.314, 0.031, 0, 0.072 * s)
      for (let j = 0; j < 4; j++) box(carbon, 0.743 * s, 0.249 + 0.064 * j, 2.447, 0.163, 0.015, 0.059, 0.175)
      box(black, s * 0.571, 0.225, 2.388, 0.418, 0.133, 0.149, 0.13, 0.156 * s)
      box(carbon, s * 0.594, 0.127, 2.312, 0.42, 0.071, 0.294, -0.067, 0.151 * s)
      outlet(s * 0.333, 0.203, 2.594, 0.057)
      box(inset, s * 0.322, 0.474, -1.958, 0.632, 0.325, 0.159)
      box(inset, s * 0.595, 0.268, -1.881, 0.327, 0.258, 0.33)
      for (const x of [0.527, 0.677]) {
        const z = x < 0.6 ? -2.077 : -1.977
        line(lamp, 0.011, [
          [x - 0.067, 0.574, z - 0.025],
          [x - 0.048, 0.51, z - 0.061],
          [x + 0.013, 0.489, z - 0.029],
          [x + 0.062, 0.514, z + 0.021],
          [x + 0.067, 0.561, z + 0.051],
        ])
      }
      line(lamp, 0.007, [
        [0.462, 0.578, -2.056],
        [0.561, 0.595, -2.019],
        [0.682, 0.626, -1.93],
        [0.773, 0.654, -1.853],
      ])
    }
  }
  side(-1)
  side(1)
  if (id === 0) {
    box(mesh, 0, 0.36, -2.239, 0.92, 0.19, 0.02)
    box(carbon, 0, 0.167, -2.141, 1.624, 0.038, 0.337)
    // Undertray follows the rear corners of the widebody.
    const contour = [
      [0, 0.147, 2.264],
      [0.32, 0.153, 2.236],
      [0.523, 0.146, 2.201],
      [0.734, 0.148, 2.116],
      [0.848, 0.163, 2.002],
      [0.885, 0.174, 1.73],
    ]
    for (const s of [-1, 1]) {
      let vertices = []
      for (const [x, y, z] of contour) {
        vertices.push(
          s * x,
          y - 0.038,
          z - 0.264,
          s * x,
          y - 0.035,
          z + 0.016,
          s * x,
          y,
          z + 0.016,
          s * x,
          y + 0.013,
          z - 0.024,
          s * x,
          y + 0.136,
          z - 0.038,
          s * x,
          y + 0.224,
          z - 0.122,
        )
      }
      const idx = []
      for (let i = 1; i < contour.length; i++)
        for (let j = 1; j < 6; j++) {
          const n = i * 6 + j
          idx.push(n - 7, n - 6, n, n - 7, n, n - 1)
        }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((vertices.length / 3) * 2), 2))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      part(carbon, geo)
    }
    box(mesh, 0, 0.357, 2.163, 0.759, 0.104, 0.051)
    box(black, 0, 0.103, 2.17, 1.01, 0.026, 0.188, -0.08)
    for (const s of [-1, 1]) box(carbon, s * 0.958, 1.218, 2.104, 0.022, 0.189, 0.457, 0.167)
  } else if (id === 1) {
    box(inset, 0, 0.353, -2.303, 0.646, 0.396, 0.014)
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
  if (!id || id === 2)
    for (let k = -3; k <= 3; k++) box(black, k * 0.135, 0.157, id ? 2.425 : 2.145, 0.012, 0.157, 0.307, -0.15)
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
  let near = false
  group.update = (c, me, lift = 0, q = 0) => {
    shadow.position.y = 0.024 - lift
    for (const jack of jacks) {
      jack.visible = lift > 0.001
      jack.scale.y = 0.21 + lift
      jack.position.y = 0.105 - lift * 0.5
    }
    const damage = c.damage
    if (c.damageEnabled) crush.value.set(damage.nose, damage.tail, damage.left, damage.right)
    else crush.value.set(0, 0, 0, 0)
    dirt.value = c.grime
    led.color.setRGB(c.brake > 0.1 ? 10 : 4.77, 0.045, 0.009)
    brakeLED.color.setRGB(c.brake > 0.1 ? 10 : 1.55, 0.006, 0.003)
    const gap = Math.abs(c.s - me.s) % c.circuit
    const distance = Math.min(gap, c.circuit - gap)
    // Hysteresis keeps paint, vents and wheel spokes stable near the transition.
    const close = q > 0 && distance < (q === 2 ? 26 : 14) + (near ? 4 : 0)
    if (near !== close) {
      near = close
      for (const { mesh, base, high } of detail) mesh.geometry = near ? high : base
    }
    tag.visible = hero || distance < 48
    wheels.forEach(({ pivot, rotor, x, y, z, trim }, i) => {
      // Retain tyre silhouettes in the distance without drawing subpixel brake hardware.
      pivot.visible = hero || distance < 115
      const detailed = hero || distance < 32
      for (const part of trim) part.visible = detailed
      pivot.rotation.y = hero ? -c.wheels[i].angle : z < 0 ? -c.delta : 0
      rotor.rotation.x = hero ? c.wheels[i].rotation : c.wheelAngle
      pivot.rotation.z = hero && c.damageEnabled ? Math.sign(x) * damage.suspension * 0.057 : 0
      pivot.position.y =
        y +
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
  if (hero) {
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
  group.coat = [paint, glass, carbon]
  return group
}
