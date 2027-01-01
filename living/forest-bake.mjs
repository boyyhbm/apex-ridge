// Offline orthographic atlas baker. See forest.md for the invocation and CC0 sources.
// Each column has a matching grazing, oblique and overhead projection. The
// lighting in the atlas represents diffuse skylight, not a directional shadow.
import {spreadLeaves} from './leaf-clusters.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function bake() {
  const renderer = new T.WebGLRenderer({ antialias:true, alpha:true })
  const size=224
  renderer.setSize(2*size,2*size)
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
  canvas.width=4*size
  canvas.height=9*size
  const scene=new T.Scene()
  const light=new T.DirectionalLight(0xfff9f0,3.8)
  light.position.set(-4,15,6)
  scene.add(light,new T.HemisphereLight(0xfff8ef,0xb7d2ef,2.38))
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [fir,pine,tree]=await Promise.all(['fir_sapling_medium','conifers','tree_small_02'].map(async name=>{
    const nodes=(await loader.loadAsync('/assets/r2-'+name+'.glb')).scene.children
    for(const node of nodes)node.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      if(name==='tree_small_02'&&m.alphaTest)spreadLeaves(o.geometry,1.64)
      o.material=new T.MeshLambertMaterial({side:T.DoubleSide,map:m.map,alphaTest:m.alphaTest?.11:0})
    })
    return nodes
  }))
  const broadleaf=(count,twist)=>{
    const grove=new T.Group()
    for(let i=0;i<count;i++){
      const branch=new T.Group()
      branch.add(tree[0].clone())
      branch.rotation.y=twist+i*2.39
      branch.rotation.z=.074*Math.sin(2.4*i)
      branch.scale.setScalar(1-.038*i)
      grove.add(branch)
    }
    return grove
  }
  const styles=[
    fir[0],fir[1],fir[2],fir[0].clone().rotateY(2.35),
    pine[0],pine[2],pine[3],pine[4],
    broadleaf(3,.8),broadleaf(4,2.1),broadleaf(2,.31),broadleaf(4,.14)
  ]
  // The park's original Blender fir and Jacaranda plates carry more
  // needle detail at grazing incidence. Keep one of each in the mix.
  const plates={}
  for(const [k,name] of [[3,'fir'],[11,'oak']]){
    const image=new Image()
    image.src='/living/media/'+name+'.webp'
    await image.decode()
    plates[k]=image
  }
  styles.forEach((root,j)=>{
    scene.add(root)
    root.updateWorldMatrix(true,true)
    const bounds=new T.Box3().setFromObject(root,true)
    const center=bounds.getCenter(new T.Vector3())
    const dim=bounds.getSize(new T.Vector3())
    for(const [row,angle] of [5,44,84].entries()){
      if(row===0&&plates[j]){
        ctx.drawImage(plates[j],(j%4)*size,((j>>2)*3+row)*size+3,size,size-6)
        continue
      }
      const a=T.MathUtils.degToRad(angle)
      const width=dim.x*1.065
      const height=Math.hypot(dim.y*Math.cos(a),dim.z*Math.sin(a))*(row===1?1.18:1.074)
      const camera=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.01,200)
      camera.position.copy(center).add(new T.Vector3(0,Math.sin(a),Math.cos(a)).multiplyScalar(100))
      camera.lookAt(center)
      renderer.render(scene,camera)
      ctx.drawImage(renderer.domElement,(j%4)*size,((j>>2)*3+row)*size,size,size)
    }
    root.removeFromParent()
  })
  renderer.dispose()
  return canvas.toDataURL('image/webp',.94)
}
