import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Mesh, Vector3 } from 'three'

// From the entrance overlook most of the campus lies inside the lens. On
// integrated GPUs, submit the fixed, opaque finishes once per material. Do
// not change the local geometry or visibility used by doors, probes or the
// tighter cameras. Small batches retain identical normals, UVs and shadows.
export function panorama(c) {
  if (c.level > 1) return null
  const centre=new Vector3(1,4,0)
  const byMaterial = new Map(), bundles = []
  const {scene, m} = c
  const staticGroups = [
    ...Object.values(c.spaces).map(s => s.group),
    ...scene.children.filter(g => /^(Ground \/|Pit wall and roof plant)/.test(g.name)),
  ]
  const allowed = new Set(['lamp','white','apron','road','roof','concrete','tiles','gold','warm','grass',
    'zinc','skylight','hedge','steel','thin','alloys','titanium'].map(k => m[k]).filter(Boolean))
  for (const group of staticGroups) {
    group.updateWorldMatrix(true, true)
    for (const o of group.children) {
      if (!o.userData.staticPacket || !allowed.has(o.material) || o.material.transparent ||
          !o.visible || o.isInstancedMesh || o.geometry.index.count>18000) continue
      const key = o.material.uuid + ':' + Number(o.castShadow)
      if (!byMaterial.has(key)) byMaterial.set(key, [])
      byMaterial.get(key).push(o)
    }
  }
  for(const parts of byMaterial.values()) {
    if (parts.length<2) continue
    const g = mergeGeometries(parts.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld)))
    if (!g) continue
    const first = parts[0]
    const merged = new Mesh(g, first.material)
    merged.name = 'Park / distant finish'
    merged.visible = false
    merged.castShadow = first.castShadow
    merged.receiveShadow = first.receiveShadow
    scene.add(merged)
    bundles.push({merged,parts})
  }
  return (hide, restore) => {
    if (c.camera.position.y<23 || c.view.interior || c.view.frustum?.containsPoint(centre)===false) return
    for (const {merged,parts} of bundles) {
      if (!parts.every(o=>o.visible && o.parent.visible)) continue
      merged.visible=true
      restore.push(merged)
      for (const part of parts) hide(part)
    }
  }
}
