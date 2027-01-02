import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
// QA-only build: read the same floating-point cube before and after face
// selection without advancing time, updating objects or releasing the target.
const compare=`
if (!window.compareProof) window.compareProof=[]
const target=cube.renderTarget
function read(){
  return cube.children.map((_,face)=>{
    const data=new (target.texture.type===1016?Uint16Array:Uint8Array)(4*target.width*target.height)
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,data,face)
    return data
  })
}
const start=()=>[renderer.info.render.calls,renderer.info.render.triangles]
const delta=(a)=>start().map((n,i)=>n-a[i])
const zero=start()
cube.update(renderer,scene)
const before=delta(zero),original=read(),counts=start()
`
const finish=`
const after=delta(counts),current=read()
const different=original.map((face,i)=>face.reduce((n,v,j)=>n+(v!==current[i][j]),0))
const nonempty=original.every(a=>a.some(v=>!!v)&&a.some(v=>v!==a[0]))
window.compareProof.push({name:probe.id,width:target.width,before,after,nonempty,different})
`
await build({entryPoints:['living/main.js'],bundle:true,format:'iife',minify:true,supported:{'template-literal':false},outfile:process.argv[2],plugins:[{name:'read-faces',setup(api){api.onLoad({filter:/cube-faces\.js$/},args=>({contents:readFileSync(args.path,'utf8').replace('  scene.updateMatrixWorld()',compare+'\n  scene.updateMatrixWorld()').replace('  } finally {',finish+'\n  } finally {'),loader:'js'}))}}]})
