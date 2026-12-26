import * as T from 'three'

// glTF node transforms include decompression. Bake once before moving the pivot
// from the configurator origin to the measured hub of each independent wheel.
export function coupe(source, atlas) {
  const car = new T.Group(),
    skin = new T.Group()
  car.add(skin)
  car.shell = skin
  const std = (color, metalness, roughness, extras = {}) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, ...extras })
  const paint = new T.MeshPhysicalMaterial({
    color: 0x424447,
    metalness: 0.43,
    roughness: 0.363,
    clearcoat: 1,
    clearcoatRoughness: 0.106,
    ior: 1.51,
  })
  // Use the reverse of the actual roof, pillars and door sheet metal.
  // A separate solid headliner at roof height protrudes through the crown.
  paint.side = T.DoubleSide
  // The roof lining is drawn from both sides. Use the far shell in the
  // sun depth pass so the lit door cannot shade its own filtered footprint.
  paint.shadowSide = T.BackSide
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if(!gl_FrontFacing)outgoingLight=vec3(.008,.009,.011);
      #include <opaque_fragment>
    `,
    )
  }
  const glass = new T.MeshPhysicalMaterial({
    color: 0x0b1215,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    opacity: 0.49,
    roughness: 0.055,
    ior: 1.52,
    specularIntensity: 0.72,
  })
  // Straight alpha. Preserve the reflected term when mixing with the
  // transmitted image, and close down the view through grazing glass.
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float mu=abs(dot(normalize(vViewPosition),normal));
      diffuseColor.a=mix(opacity,.98,pow(1.-mu,4.0));
      outgoingLight*=.94/diffuseColor.a;
      #include <opaque_fragment>
    `,
    )
  }
  const lens = new T.MeshPhysicalMaterial({
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    roughness: 0.05,
    color: 0xbbcee0,
    ior: 1.54,
  })
  const tail = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    specularIntensity: 0.14,
    roughness: 0.36,
    map: atlas,
    emissiveMap: atlas,
    emissive: 0xffe6cc,
  })
  const materials = {
    paint,
    window: glass,
    glass: lens,
    Tail: tail,
    upholstery: std(0x211f20, 0, 0.83),
    full_black: std(0x080808, 0.05, 0.79),
    plastic: std(0x202126, 0.12, 0.43),
    Marker: std(0xefebe0, 0.25, 0.23),
    license: std(0x121314, 0.12, 0.51),
    lights: std(0xf0f6ff, 0.34, 0.15, { emissive: 0xf0f5ff, emissiveIntensity: 1.45 }),
    silver: std(0xb3b4b6, 0.93, 0.23),
    tyre: std(0x242425, 0, 0.78),
    barrel: std(0x484645, 0.72, 0.44),
    caliper: std(0xc22817, 0.31, 0.32),
    rim: std(0xb6b8bf, 0.9, 0.245),
  }
  const parts = new Map()
  source.updateMatrixWorld(true)
  source.traverse((o) => {
    if (!o.isMesh) return
    const name = o.material.name.replace(/^r2_/, '')
    const mat = materials[name.replace(/[FR][LR]$/, '')]
    if (!mat) throw Error('Missing finish ' + name)
    const g = o.geometry.clone()
    // GLTFLoader can expose normalized int16 positions and int8 normals.
    for (const key of ['position', 'normal']) {
      const a = g.getAttribute(key)
      const b = new T.BufferAttribute(new Float32Array(a.count * 3), 3)
      for (let i = 0; i < a.count; i++) b.setXYZ(i, a.getX(i), a.getY(i), a.getZ(i))
      g.setAttribute(key, b)
    }
    g.applyMatrix4(o.matrixWorld)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mat)
    mesh.name = name
    mesh.castShadow = mat !== lens && mat !== glass
    mesh.receiveShadow = true
    if (/[FR][LR]$/.test(name)) parts.set(name, mesh)
    else skin.add(mesh)
  })
  const hubs = ['FL', 'FR', 'RL', 'RR'].map((key) => {
    const yaw = new T.Group(),
      spin = new T.Group()
    const box = parts.get('tyre' + key).geometry.boundingBox
    box.getCenter(yaw.position)
    const rest = yaw.position.y
    car.add(yaw)
    yaw.add(spin)
    for (const role of ['tyre', 'barrel', 'rim', 'caliper']) {
      const mesh = parts.get(role + key)
      mesh.position.copy(yaw.position).negate()
      ;(role === 'caliper' ? yaw : spin).add(mesh)
    }
    return { yaw, spin, rest }
  })
  const f = hubs[0].yaw.position,
    r = hubs[2].yaw.position
  car.footprint = new T.Vector4(-f.x, -f.z, -r.x, -r.z)
  car.reflect = (texture) => {
    for (const mat of [paint, glass, lens, tail, materials.silver, materials.rim]) {
      mat.envMap = texture
      mat.needsUpdate = true
    }
  }
  car.pose = (c) => {
    skin.rotation.set(c.pitch, 0, c.roll)
    skin.position.y = c.heave - 0.008
    tail.emissiveIntensity = c.brake > 0.09 ? 2.45 : 0.21
    hubs.forEach(({ yaw, spin, rest }, i) => {
      const w = c.wheels[i]
      yaw.position.y = rest + w.hub - 0.008
      yaw.rotation.y = -w.angle
      spin.rotation.x = w.rotation
    })
  }
  return car
}
