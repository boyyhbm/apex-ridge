import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { SRGBColorSpace } from 'three'

// ETC1S requires a target that can sample the sRGB mip chain directly. On
// llvmpipe the BC7 path is substantially slower than its RGBA8 sampler.
export function supportsBlocks(ext, rendererName) {
  if (/llvmpipe|softpipe|swiftshader|basic render driver/i.test(rendererName)) return false
  return ext.has('WEBGL_compressed_texture_etc') ||
    ext.has('EXT_texture_compression_bptc') ||
    (ext.has('WEBGL_compressed_texture_s3tc') && ext.has('WEBGL_compressed_texture_s3tc_srgb'))
}

// Start the decoder only after the first successful fetch. It lives for one
// batch, including failure, early menu exits and late Worker responses.
export function surfaces(c, images) {
  const {renderer,level,eco,signal}=c
  const gl=renderer.getContext()
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  const active=level<2 && typeof WebAssembly!=='undefined' && !globalThis.apexAssets &&
    supportsBlocks(renderer.extensions,gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL || gl.RENDERER))
  const info=c.surfaceState={blocks:[],webp:[]}
  let loader,pending=0
  return async name=>{
    const atlas=name==='forest-multiview'
    if(active && (level===0 || atlas)){
      const key=atlas ? eco?'canopy-small':'canopy' : name
      pending++
      let timeout
      try{
        const res=await fetch('living/media/'+key+'.ktx2',{signal})
        if(!res.ok)throw Error('Missing compressed texture '+key)
        const data=await res.arrayBuffer()
        signal.throwIfAborted()
        loader??=new KTX2Loader().setTranscoderPath('fidelity/basis/')
          .setWorkerLimit(1).detectSupport(renderer)
        const texture=await new Promise((ok,fail)=>{
          let expired=false
          timeout=setTimeout(()=>{expired=true;fail(Error('Surface decode timeout'))},12000)
          loader.parse(data,t=>expired?t.dispose():ok(t),fail)
        })
        if(signal.aborted){texture.dispose();signal.throwIfAborted()}
        texture.colorSpace=SRGBColorSpace
        info.blocks.push([key,texture.image.width,texture.image.height,texture.format])
        return texture
      }catch(error){
        signal.throwIfAborted()
        console.warn('Using WebP for',key,error)
      }finally{
        clearTimeout(timeout)
        if(--pending===0){loader?.dispose();loader=null}
      }
    }
    info.webp.push(name)
    return images.loadAsync('living/media/'+name+'.webp')
  }
}
