;async (view) => {
  const T = await import('three')
  const { preload, assets } = await import('/src/resources.js')
  const { setTrack, frame, Race } = await import('/src/race.js')
  const { models } = await import('/src/models.js')
  const { car } = await import('/src/car.js')
  const { terrain } = await import('/src/terrain.js')
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  setTrack('spa')
  await preload()
  const g = new T.Scene(),
    hero = car(models[0].color, true, 0)
  const c = new Race(3, 0, 1, 0).me
  Object.assign(c, { s: view.s, x: view.x, v: 0, heading: 0 })
  const f = frame(c.s)
  hero.position.copy(f.at(c.x, 0.008))
  hero.rotation.set(Math.asin(f.dir.y), f.yaw, Math.atan(f.bank), 'YXZ')
  hero.update(c, c, 0, 2)
  const cam = new T.PerspectiveCamera(view.fov, view.buffer[0] / view.buffer[1], view.near, view.far)
  cam.position.fromArray(view.eye)
  cam.quaternion.fromArray(view.quaternion)
  hero.selectPanels(cam, view.buffer[1], false)
  const origin = hero.position.clone()
  hero.position.sub(origin)
  cam.position.sub(origin)
  g.add(hero, cam)
  const course = new T.Group()
  terrain(course)
  const m = new T.Matrix4(),
    v = new T.Vector3()
  const offset = new T.Matrix4().makeTranslation(...origin.clone().negate().toArray())
  const shared = new Map()
  function convert(src) {
    if (shared.has(src)) return shared.get(src)
    const dst = src.isMeshLambertMaterial
      ? new T.MeshStandardMaterial({
          color: src.color,
          map: src.map,
          alphaTest: src.alphaTest,
          side: src.side,
          vertexColors: src.vertexColors,
          roughness: 0.89,
        })
      : src.clone()
    if (src.map === assets.asphalt_trackDiffuse) {
      dst.color.setRGB(0.86, 0.95, 1)
      dst.roughness = 0.81
      dst.roughnessMap = null
    }
    shared.set(src, dst)
    return dst
  }
  // Expand only nearby instances. This avoids any dependency on how an
  // importer interprets per-instance colours or EXT_mesh_gpu_instancing.
  course.traverseVisible((obj) => {
    if (
      !obj.isMesh ||
      (!obj.material.isMeshStandardMaterial &&
        !obj.material.isMeshLambertMaterial &&
        !Array.isArray(obj.material))
    )
      return
    const geom = obj.geometry
    if (!geom.attributes.normal) return
    if (!geom.boundingBox) geom.computeBoundingBox()
    if (!obj.isInstancedMesh && geom.boundingBox.distanceToPoint(origin) > 61) return
    if (obj.isInstancedMesh && obj.count > 1000) return
    const n = obj.isInstancedMesh ? obj.count : 1
    for (let i = 0; i < n; i++) {
      if (obj.isInstancedMesh) {
        obj.getMatrixAt(i, m)
        const radius = obj.name.startsWith('Ardennes ') ? 107 : 61
        if (v.setFromMatrixPosition(m).distanceToSquared(origin) > radius ** 2) continue
      } else m.copy(obj.matrix)
      const part = new T.Mesh(
        geom,
        Array.isArray(obj.material) ? obj.material.map(convert) : convert(obj.material),
      )
      part.applyMatrix4(m.premultiply(offset))
      g.add(part)
    }
  })
  g.updateMatrixWorld(true)
  const bytes = await new GLTFExporter().parseAsync(g, {
    binary: true,
    maxTextureSize: 1024,
    onlyVisible: true,
  })
  const r = await fetch('/scene', { method: 'POST', body: bytes })
  if (!r.ok) throw Error('Export failed')
  return { meshes: g.children.length, bytes: bytes.byteLength }
}
