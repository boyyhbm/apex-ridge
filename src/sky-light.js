import { DataTexture, LinearFilter } from 'three'

// Single scattering in two exponential layers on a spherical planet, distances
// in km. Tabulate the phase-independent part once for both solar elevations.
// RGB stores Rayleigh radiance and A stores forward-scattered aerosol light.
const size = 192
const elevation = [0.496, 0.218]
const rayleigh = [0.0058, 0.0135, 0.0331]
function path(mu, h = 0) {
  const r = 6360 + h
  return Math.sqrt((6440 - r) * (6440 + r) + (r * mu) ** 2) - r * mu
}
function altitude(mu, s, h = 0) {
  const r = 6360 + h
  return Math.sqrt(r * r + s * s + 2 * r * s * mu) - 6360
}
export function skyTable(steps = 32, sunSteps = 8) {
  const bytes = new Uint8Array(2 * size * 4)
  for (const [row, sun] of elevation.entries())
    for (let x = 0; x < size; x++) {
      const mu = (x / (size - 1)) ** 2,
        segment = path(mu) / steps
      const light = [0, 0, 0, 0]
      let r = 0,
        m = 0
      for (let i = 0; i < steps; i++) {
        const h = altitude(mu, (i + 0.5) * segment)
        const dr = Math.exp(-h / 8) * segment,
          dm = Math.exp(-h / 1.2) * segment
        let sr = r + 0.5 * dr,
          sm = m + 0.5 * dm
        const length = path(sun, h)
        for (let j = 0; j < sunSteps; j++) {
          const ds = (length * (2 * j + 1)) / (sunSteps * sunSteps)
          const y = altitude(sun, length * ((j + 0.5) / sunSteps) ** 2, h)
          sr += Math.exp(-y / 8) * ds
          sm += Math.exp(-y / 1.2) * ds
        }
        for (let c = 0; c < 3; c++) {
          const beta = rayleigh[c],
            trans = Math.exp(-beta * sr - 0.005 * sm)
          light[c] += trans * dr * beta
          if (c === 1) light[3] += trans * 0.005 * dm
        }
        r += dr
        m += dm
      }
      for (let c = 0; c < 4; c++)
        bytes[4 * (row * size + x) + c] = Math.round(255 * Math.min(1, light[c] * (c === 3 ? 5 : 1.55)))
    }
  return bytes
}

// The high resolution integral is independent of the WebGL renderer. Mapping
// happens once, before the compute device is released, never on a frame tick.
const wgsl = `
@group(0) @binding(0) var<storage, read_write> sky:array<u32>;
fn path(mu:f32,h:f32)->f32{
  let r=6360.+h;
  return sqrt((6440.-r)*(6440.+r)+r*r*mu*mu)-r*mu;
}
fn altitude(mu:f32,s:f32,h:f32)->f32{
  let r=6360.+h;
  return sqrt(r*r+s*s+2.*r*s*mu)-6360.;
}
@compute @workgroup_size(32)
fn main(@builtin(global_invocation_id) id:vec3<u32>){
  let x=f32(id.x)/${size - 1}.;
  let mu=x*x;
  let sun=select(${elevation[0]},${elevation[1]},id.y==1u);
  let beta=vec3f(${rayleigh.join(',')});
  let segment=path(mu,0.)/256.;
  var result=vec4f(0.);
  var accumulated=vec2f(0.);
  let scale=vec2f(-.125,-1./1.2);
  for(var i=0;i<256;i++){
    let h=altitude(mu,(f32(i)+.5)*segment,0.);
    let layer=exp(scale*h)*segment;
    var od=accumulated+.5*layer;
    let dist=path(sun,h);
    for(var j=0;j<32;j++){
      let u=(f32(j)+.5)/32.;
      let y=altitude(sun,dist*u*u,h);
      od+=exp(scale*y)*(dist*u/16.);
    }
    let trans=exp(-beta*od.x-.005*od.y);
    result+=vec4f(trans*layer.x*beta,trans.y*.005*layer.y);
    accumulated+=layer;
  }
  sky[id.x+${size}u*id.y]=pack4x8unorm(result*vec4f(1.55,1.55,1.55,5.));
}`
export async function integrateSky(gpu) {
  const adapter = await gpu?.requestAdapter({ powerPreference: 'low-power' })
  if (!adapter) return null
  const device = await adapter.requestDevice()
  try {
    const length = size * 8
    const output = device.createBuffer({
      size: length,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    })
    const staging = device.createBuffer({
      size: length,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })
    const module = device.createShaderModule({ code: wgsl })
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'main' },
    })
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: output } }],
    })
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.dispatchWorkgroups(size / 32, 2)
    pass.end()
    encoder.copyBufferToBuffer(output, 0, staging, 0, length)
    device.queue.submit([encoder.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    const data = new Uint8Array(staging.getMappedRange()).slice()
    staging.unmap()
    return data
  } finally {
    device.destroy()
  }
}
export function skyLight() {
  const tex = new DataTexture(skyTable(), size, 2)
  tex.magFilter = tex.minFilter = LinearFilter
  tex.needsUpdate = true
  if (globalThis.navigator?.gpu)
    integrateSky(navigator.gpu)
      .then((data) => {
        if (data?.some(Boolean)) {
          tex.image.data = data
          tex.needsUpdate = true
        }
      })
      .catch(() => {
        /* WebGPU may be disabled by the driver. Keep the CPU integral. */
      })
  return tex
}
