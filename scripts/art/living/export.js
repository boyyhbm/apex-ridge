// Dev capture of the actual buffers. Flatten in world metres and send chunks
// to the offline diagnostic renderer. Keep alpha cards out of the BVH.
async (rig) => {
  const { c } = rig
  rig.select('drive')
  c.scene.updateMatrixWorld(true)
  const find = (m) => Object.keys(c.m).find((key) => c.m[key] === m)
  const parts = []
  c.scene.traverseVisible((o) => {
    if (
      !o.isMesh ||
      !o.material.color ||
      o.material.isMeshBasicMaterial ||
      o.material.alphaTest ||
      o.material === c.m.bench ||
      o.material === c.m.seating
    )
      return
    const g = o.geometry,
      att = g.attributes.position
    const material = o.material,
      key = find(material) || 'other'
    const pos = o.position.clone(),
      world = o.matrixWorld.clone(),
      inst = world.clone()
    const p = [],
      indices = []
    let tint = material.color.clone()
    for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(n, inst)
        world.multiplyMatrices(o.matrixWorld, inst)
        if (!world.determinant()) continue
      }
      const first = p.length / 3
      for (let i = 0; i < att.count; i++) {
        pos.fromBufferAttribute(att, i).applyMatrix4(world)
        p.push(pos.x, -pos.z, pos.y)
      }
      for (let i = 0; i < g.index.count; i++) indices.push(first + g.index.getX(i))
    }
    if (!indices.length) return
    const raw = (a) => {
      const bytes = new Uint8Array(a.buffer)
      let str = ''
      for (let i = 0; i < bytes.length; i += 16000)
        str += String.fromCharCode(...bytes.subarray(i, i + 16000))
      return btoa(str)
    }
    if (material.map)
      tint.multiplyScalar(key === 'grass' ? 0.22 : key === 'road' || key === 'apron' ? 0.046 : 0.57)
    parts.push({
      key,
      metal: material.metalness || 0,
      rough: material.roughness ?? 0.8,
      color: tint.toArray(),
      p: raw(new Float32Array(p)),
      i: raw(new Uint32Array(indices)),
    })
  })
  for (const part of parts) await window.stash(part)
}
