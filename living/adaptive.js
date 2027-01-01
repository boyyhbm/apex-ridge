// The park owns this clock. Driving and remote input use their own fixed-step schedulers.
export const rates = [30,60,90,120,0]
export function graphics(stored={}) {
  const valid = [0,1,2,3,4].includes(stored.quality)
  const mode = ['auto','custom','eco','preset'].includes(stored.mode) ? stored.mode : valid ? 'preset' : 'auto'
  const eco = mode==='eco'||(mode==='auto'&&!!stored.eco)
  const quality = eco ? 0 : valid ? stored.quality : 1
  return { mode, quality, eco, battery:stored.battery===true, dynamic:stored.dynamic!==false,
    fps:rates.includes(stored.fps)?stored.fps:null,
    scale:[.6,.75,.9,1].includes(stored.scale)?stored.scale:1,
    shadows:[512,1024,2048,4096].includes(stored.shadows)?stored.shadows:2048 }
}
export function profile(opt) {
  const fps=opt.fps??(opt.quality===0?30:60)
  return {level:opt.quality,eco:opt.eco,battery:opt.battery,fps:opt.battery?30:fps,
    dynamic:opt.mode==='custom'?opt.dynamic:opt.quality!==4,
    ceiling:opt.mode==='custom'?opt.scale:1,
    shadows:opt.mode==='custom'?opt.shadows:opt.eco?768:0}
}
export function menuProfile() {
  let prefs
  try {prefs=JSON.parse(localStorage.getItem('apex.world'))} catch {}
  return profile(graphics(prefs||{}))
}
export function distribution(values) {
  const v=values.filter(x=>x>0&&Number.isFinite(x)).sort((a,b)=>a-b)
  if (!v.length) return null
  const p=q=>v[Math.ceil(q*v.length)-1]
  const worst=v.slice(-Math.ceil(v.length/100))
  return {samples:v.length, medianMs:p(.5), p95Ms:p(.95), p99Ms:p(.99),
    low1Fps:1000*worst.length/worst.reduce((a,b)=>a+b,0), longFrames:v.filter(t=>t>50).length}
}
export function grade({medianMs,p95Ms,pixels,memory,texture,float,units}) {
  const cost=(.7*medianMs+.3*p95Ms)*Math.max(.7,Math.min(1.7,Math.sqrt(pixels/2073600)))
  if (cost>14||memory<=2||texture<4096) return -1
  if (cost>6.8||memory<4||!float||units<16) return 0
  if (cost>3.7||memory<=4) return 1
  return cost<1.6&&memory>=8&&texture>=8192 ? 3 : 2
}
// Short offscreen WebGL workload. Measure actual completion (one pixel readback),
// discard link/warmup and cache separately from the player's manual selection.
export async function calibrate(signal,force=false) {
  const pixels=innerWidth*innerHeight*Math.min(2,devicePixelRatio)**2
  const key='apex.calibration.v2'
  if(!force)try{
    const v=JSON.parse(localStorage.getItem(key))
    if(v&&Date.now()-v.time<7*86400000&&Math.abs(Math.log(v.pixels/pixels))<.55&&[-1,0,1,2,3].includes(v.grade))return v
  }catch{}
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=320
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
  if(!gl)return {grade:-1}
  try {
    const program=gl.createProgram()
    for(const [kind,source] of [[gl.VERTEX_SHADER,`
    out vec2 uv;
    void main(){ vec2 p=vec2(gl_VertexID%3==1?2.:0.,gl_VertexID%3==2?2.:0.);
    uv=p;gl_Position=vec4(p*2.-1.,0.,1.); }`],
    [gl.FRAGMENT_SHADER,`
    precision highp float; in vec2 uv; out vec4 color;uniform float turn;
    void main(){vec3 n=normalize(vec3(uv*2.-1.,1.));vec3 l=vec3(turn,.45,.2);
    for(int i=1;i<=9;i++){n=normalize(n.yzx+l*dot(n,l));l+=n*.037;}
    color=vec4(n*.42+.5,.25);}`]]){
      const s=gl.createShader(kind)
      gl.shaderSource(s,'#version 300 es\n'+source)
      gl.compileShader(s);gl.attachShader(program,s);gl.deleteShader(s)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return {grade:0}
    gl.useProgram(program)
    const u=gl.getUniformLocation(program,'turn'),out=new Uint8Array(4),samples=[]
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    for(let i=0;i<6;i++) {
      await new Promise(r=>setTimeout(r,0))
      if(signal.aborted||gl.isContextLost())return {grade:0}
      const start=performance.now()
      gl.uniform1f(u,.23+i*.02)
      gl.drawArraysInstanced(gl.TRIANGLES,0,3,5)
      gl.readPixels(251,170,1,1,gl.RGBA,gl.UNSIGNED_BYTE,out)
      if(i) samples.push(Math.max(.05,performance.now()-start))
      if(samples.length>=2&&Math.min(...samples)>22)break
    }
    const test={time:Date.now(),pixels,memory:navigator.deviceMemory||6,
      texture:gl.getParameter(gl.MAX_TEXTURE_SIZE),float:!!gl.getExtension('EXT_color_buffer_float'),
      units:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),...distribution(samples)}
    test.grade=grade(test)
    try{localStorage.setItem(key,JSON.stringify(test))}catch{}
    return test
  }finally{gl.getExtension('WEBGL_lose_context')?.loseContext()}
}

export function governor(p) {
  const floor=Math.min(p.ceiling,p.eco?.5:p.level===0?.58:.67)
  let scale=p.ceiling, last=0, due=0, wait=0, history=[],good=0,over=0
  return {
    reset(){last=due=0;history=[];good=over=0},
    get scale(){return scale},
    permit(t,idle) {
      const rate=idle?(p.battery?5:12):p.fps
      if(!rate){due=0;return true}
      const period=1000/rate
      if(t<due-1.1)return false
      due=Math.max(due+period,t+period*.51)
      return true
    },
    sample(t,idle) {
      const dt=t-last
      last=t
      if(!p.dynamic||idle||dt>900||dt<=0||!p.fps){history=[];good=over=0;return scale}
      if(t<wait)return scale
      history.push(dt)
      if(history.length<14)return scale
      const {medianMs,p95Ms}=distribution(history),budget=1000/p.fps
      history=[]
      over=medianMs>budget*1.21||p95Ms>budget*1.94?over+1:0
      good=medianMs<budget*1.06&&p95Ms<budget*1.18?good+1:0
      if(over>=2||good>=6) {
        const next=Math.max(floor,Math.min(p.ceiling,scale+(over?-.09:.04)))
        if(next!==scale)wait=t+(over?1500:4000)
        scale=next
        good=over=0
      }
      return scale
    }
  }
}
