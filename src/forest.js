import * as T from 'three'
import { spaGround } from './spa.js'

// Cross-section shared with the grass ribbon. Interpolate the actual two mesh
// vertices bracketing each root, including the runoff and clearance clamps.
export const bankRows = [
  [9.53, -0.08],
  [18, 0.09],
  [23, 0.49],
  [31, 1],
  [52, 2],
]
export function rootElevation(s, side, distance, extra, limit) {
  let prevX = 0,
    prevH = 0
  for (const [x, y] of bankRows) {
    const edge = x > 10 ? Math.min(x + extra, limit) : x + extra
    const h = spaGround(s, side * edge, x > 10 ? Math.min(y, 0.062 * (edge - 10)) : y)
    if (distance <= edge && edge > prevX) return prevH + ((h - prevH) * (distance - prevX)) / (edge - prevX)
    prevH = h
    prevX = edge
  }
  return prevH
}

// Additional radial shoots on the near trees. Each shoot is a folded, bent
// patch of needles/leaves. Source UVs select the open edges of the existing
// spruce and two broadleaf scans. Units are fractions of mature tree height.
export function branchGeometry(kind) {
  let seed = 169 + kind * 127
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const p = [],
    n = [],
    uv = [],
    tint = [],
    indices = [],
    hinges = []
  const fir = kind === 0,
    tiers = fir ? 9 : 5
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1)
    const whorl = fir ? 5 : 6
    const azimuth = tier * 2.4 + rand()
    for (let j = 0; j < whorl; j++) {
      const angle = azimuth + ((j + rand() * 0.54) * Math.PI * 2) / whorl
      const x = Math.cos(angle),
        z = Math.sin(angle)
      const spread = fir ? 0.258 * (1 - 0.72 * t) : (kind === 1 ? 0.35 : 0.49) * (1 - 0.48 * t * t)
      const radius = spread * (0.68 + rand() * 0.43)
      const y = (fir ? 0.192 + 0.656 * t : 0.388 + 0.32 * t) + rand() * 0.047
      const rise = fir ? -0.044 + 0.038 * t : 0.088 + 0.073 * t
      const width = radius * (0.245 + rand() * 0.204)
      const twist = (rand() - 0.5) * 0.78
      const side = rand() > 0.5 ? 1 : -1
      const u1 = 0.497
      const v1 = fir ? 0.148 + 0.25 * rand() : 0.635 + 0.112 * rand()
      const light = (0.66 + 0.5 * t) * (0.72 + 0.49 * rand()) * [1.32, 1.39, 2.01][kind]
      const start = p.length / 3
      for (let i = 0; i < 3; i++) {
        const a = i * 0.5
        const reach = 0.017 + a * radius
        const h = rise * a - 0.04 * Math.sin(Math.PI * a) * (fir ? 0.74 : 1)
        for (const k of [-1, 0, 1]) {
          const across = k * width * (0.37 + a * 0.63)
          const b = h + twist * across - Math.abs(across) * (fir ? 0.67 : 0.46)
          p.push(x * reach - z * across, y + b, z * reach + x * across)
          const norm = new T.Vector3(x - z * k * 0.6, 0.49 + 0.39 * t, z + x * k * 0.6).normalize()
          n.push(...norm.toArray())
          uv.push(0.5 + side * (0.047 + a * (u1 - 0.047)), v1 + k * (fir ? 0.089 : 0.157))
          const shade = light * (0.48 + 0.56 * a)
          tint.push(shade, 1.09 * shade, 0.86 * shade)
          hinges.push(y, a, angle)
        }
      }
      for (const q of [0, 1, 3, 4]) {
        const b = start + q
        indices.push(b, b + 3, b + 1, b + 1, b + 3, b + 4)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  for (const [key, arr, size] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['uv', uv, 2],
    ['color', tint, 3],
    ['hinge', hinges, 3],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(arr, size))
  return geo
}

function shoots(texture, wind) {
  const mat = new T.MeshLambertMaterial({
    map: texture,
    side: T.DoubleSide,
    vertexColors: true,
    alphaTest: 0.37,
    emissive: 0x080c0e,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind; attribute vec3 hinge; varying vec2 blade;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        vec3 base=instanceMatrix[3].xyz;
        float phase=base.x*.047+base.z*.061;
        float gust=sin(.91*wind+phase);
        float h=hinge.x;
        float flex=hinge.y*hinge.y;
        float twist=.27*sin(h*9.+phase);
        mat2 spin=mat2(cos(twist),sin(twist),-sin(twist),cos(twist));
        vec3 transformed=position;
        transformed.xz=spin*position.xz*(1.+.117*sin(phase*8.+hinge.z*3.));
        transformed.y+=flex*(.007*gust+.004*sin(2.4*wind+phase+hinge.z));
        transformed.x+=.006*h*h*gust;
        // Only the extra shoots taper away. The full tree silhouette and
        // its corresponding shadow caster stay in the other render passes.
        float lod=1.-smoothstep(44.,83.,distance(cameraPosition,base));
        transformed=mix(vec3(0.,h,0.),transformed,lod);
        blade=vec2(hinge.y,mod(float(gl_VertexID),3.)-1.);
      `,
      )
    shader.fragmentShader =
      'varying vec2 blade;\n' +
      shader.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
        diffuseColor.a*=1.-smoothstep(.72,1.,abs(blade.y));
        diffuseColor.a*=1.-smoothstep(.92,1.,blade.x);
        #include <alphatest_fragment>
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Diffuse transmission at the soft edges of an outer shoot.
        #if NUM_DIR_LIGHTS > 0
          float back=pow(max(0.,-dot(normalize(vViewPosition),directionalLights[0].direction)),4.);
          outgoingLight+=diffuseColor.rgb*(.18+.21*blade.x+.13*back*directionalLights[0].color);
        #endif
        #include <opaque_fragment>
      `,
        )
  }
  return mat
}

// One batch per species. Compact the local tree list only when the camera
// advances a few metres. The margins exceed the vertex transition distance.
export function woodland(scene, maps, wind) {
  const batches = maps.map((map, kind) => {
    const mesh = new T.InstancedMesh(branchGeometry(kind), shoots(map, wind), 512)
    mesh.name = 'Spa branch whorls ' + kind
    mesh.layers.set(4)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    mesh.visible = false
    mesh.receiveShadow = true
    scene.add(mesh)
    return { mesh, cells: new Map() }
  })
  const matrix = new T.Matrix4(),
    old = new T.Vector3(1e6, 0, 0)
  function plant(kind, pos, height, yaw, brightness) {
    matrix
      .makeRotationY(yaw)
      .scale(new T.Vector3(height, height, height))
      .setPosition(pos)
    const key = Math.floor(pos.x / 96) * 65536 + Math.floor(pos.z / 96)
    const cells = batches[kind].cells
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push({
      bounds: new T.Sphere(new T.Vector3(pos.x, pos.y + 0.5 * height, pos.z), height * 0.74 + 8),
      pos,
      m: matrix.clone(),
      color: new T.Color(brightness, brightness, brightness),
    })
  }
  const facing = new T.Quaternion(),
    frustum = new T.Frustum(),
    vp = new T.Matrix4()
  let aspect, fov
  function update(eye, quality, camera) {
    if (quality < 2) {
      for (const { mesh } of batches) mesh.visible = false
      old.set(1e6, 0, 0)
      return
    }
    // Bound a combined camera translation and rotation before reculling.
    if (
      eye.distanceToSquared(old) < 16 &&
      (!camera ||
        (fov === camera.fov && aspect === camera.aspect && facing.angleTo(camera.quaternion) < 0.035))
    )
      return
    if (camera) {
      fov = camera.fov
      aspect = camera.aspect
      camera.updateWorldMatrix(true, false)
      facing.copy(camera.quaternion)
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    }
    old.copy(eye)
    const gx = Math.floor(eye.x / 96),
      gz = Math.floor(eye.z / 96)
    for (const { mesh, cells } of batches) {
      mesh.count = 0
      for (let x = gx - 1; x <= gx + 1; x++)
        for (let z = gz - 1; z <= gz + 1; z++) {
          const group = cells.get(x * 65536 + z)
          if (!group) continue
          for (const { pos, m, color, bounds } of group) {
            if (camera && !frustum.intersectsSphere(bounds)) continue
            if (pos.distanceToSquared(eye) > 90 * 90 || mesh.count === mesh.instanceMatrix.count) continue
            mesh.setMatrixAt(mesh.count, m)
            mesh.setColorAt(mesh.count++, color)
          }
        }
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius += 3
    }
  }
  return { plant, update }
}
