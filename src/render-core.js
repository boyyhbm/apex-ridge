import * as T from 'three'

// Keep the old persisted setting IDs. 5 was added between Low and High.
export const profiles = [
  { name: 'Low', tier: 0, dpr: 0.8, pixels: 1152000, shadow: 0, probe: 0, faces: 0 },
  { name: 'High', tier: 1, dpr: 1.2, pixels: 2359296, shadow: 2048, probe: 256, faces: 1 },
  { name: 'Ultra', tier: 2, dpr: 2, pixels: 4147200, shadow: 4096, probe: 384, faces: 1 },
  {
    name: 'Cinematic',
    tier: 2,
    dpr: 2,
    pixels: 6220800,
    shadow: 4096,
    probe: 512,
    faces: 2,
    ss: 1.32,
    scans: true,
  },
  {
    name: 'Reference',
    tier: 2,
    dpr: 2,
    pixels: 8294400,
    shadow: 4096,
    probe: 768,
    faces: 6,
    ss: 1.68,
    scans: true,
  },
  { name: 'Medium', tier: 1, dpr: 1, pixels: 1600000, shadow: 1024, probe: 128, faces: 1 },
]
export function graphicsQuality(software, touch) {
  let auto = software ? 0 : touch ? 5 : 2,
    slow = 0,
    scale = 1
  return (requested, dt) => {
    if (requested === -1) {
      slow = Math.max(0, slow + (dt > 0.026 ? 1 : -2))
      if (slow > 35 && auto !== 0) {
        if (scale === 1) scale = 0.84
        else {
          auto = { 2: 1, 1: 5, 5: 0 }[auto]
          scale = 1
        }
        slow = 0
      }
    } else {
      scale = 1
      slow = 0
    }
    const mode = profiles[requested] ? requested : auto
    return { mode, scale, profile: profiles[mode] }
  }
}
export function density(profile, width, height, dpr, scale, software) {
  return (
    Math.min(
      software && profile.tier === 0 ? 0.65 : 2,
      dpr * (profile.ss || 1),
      profile.dpr,
      Math.sqrt(profile.pixels / (width * height)),
    ) * scale
  )
}

export function createRenderer(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    !!debug && /SwiftShader|llvmpipe|Software Renderer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  return { renderer, software }
}

// Build once. Enforce ordering of shared targets and avoid accidental
// recursion between the environment probe, cabin and wet-road mirror.
export function renderGraph(nodes) {
  const ordered = [],
    seen = new Set(),
    pending = new Set()
  function visit(id) {
    if (seen.has(id)) return
    if (!nodes[id] || pending.has(id)) throw new Error('Invalid render dependency ' + id)
    pending.add(id)
    for (const input of nodes[id].after || []) visit(input)
    ordered.push(nodes[id].execute)
    pending.delete(id)
    seen.add(id)
  }
  for (const id of Object.keys(nodes)) visit(id)
  return (context) => {
    for (const run of ordered) run(context)
  }
}
