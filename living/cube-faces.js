import { Box3, Layers } from 'three'

// A WebGL cube's six 90 degree frusta in +X,-X,+Y,-Y,+Z,-Z order.
// Project an AABB relative to the probe. For a face to intersect, its
// largest forward coordinate has to reach the nearest point to the axis
// on BOTH other intervals. A small overlap preserves the cube seams.
export function faceBits(box,origin) {
  const x0=box.min.x-origin.x,x1=box.max.x-origin.x
  const y0=box.min.y-origin.y,y1=box.max.y-origin.y
  const z0=box.min.z-origin.z,z1=box.max.z-origin.z
  const x=Math.max(x0,-x1,0),y=Math.max(y0,-y1,0),z=Math.max(z0,-z1,0)
  const yz=Math.max(y,z)-.06, xz=Math.max(x,z)-.06, xy=Math.max(x,y)-.06
  return (x1>=yz?2:0)|(-x0>=yz?4:0)|(y1>=xz?8:0)|(-y0>=xz?16:0)|
         (z1>=xy?32:0)|(-z0>=xy?64:0)
}

// Layer zero stays available for lights, sky, animated foliage and large
// instance pools. Only the six capture lenses opt into the additional layers.
// Work on static geometry only; never carry a probe mask to the main pass.
export function captureFaces(scene,probe,renderer) {
  const cube=probe.camera
  for(let i=0;i<6;i++) {
    const face=cube.children[i]
    if(face.layers===cube.layers){
      face.layers=new Layers()
      face.layers.enable(i+1)
    }
  }
  const box=new Box3(),changed=[]
  scene.updateMatrixWorld()
  try {
    scene.traverseVisible(o=>{
      if(!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || o.morphTargetInfluences ||
         !o.frustumCulled || o.layers.mask!==1 || o.material.isShaderMaterial) return
      const g=o.isInstancedMesh?o:o.geometry
      if(o.isInstancedMesh) {
        // Refresh the bounds of small, currently active workstations and
        // vehicle groups. Large swaying vegetation uses the engine frustum.
        if(o.userData.vegetation || !o.count || o.count>32 || o.morphTexture) return
        o.computeBoundingBox()
      } else if(!g.boundingBox)g.computeBoundingBox()
      if(!g.boundingBox || g.boundingBox.isEmpty())return
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld)
      const bits=faceBits(box,cube.position)
      if(bits===126)return
      changed.push(o)
      o.layers.mask=bits
    })
    cube.update(renderer,scene)
  } finally {
    for(const o of changed)o.layers.mask=1
  }
}
