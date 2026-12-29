import { linearComposite } from './composite.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { lamps, glazing, lacquer, sheet, incident } from './optical.js'
const params = new URLSearchParams(location.search)
const light = Object.hasOwn(lamps, params.get('light')) ? params.get('light') : 'day'
const rig = lamps[light]
const realtime = params.get('mode') === 'realtime'
const capture = params.has('capture')
let view = Number(params.get('view'))
if (!Number.isInteger(view) || view < 1 || view > 12) view = 1
const noCar = { value: view === 11 }
const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  progress = document.querySelector('progress')
const state = document.body.dataset
const xyz = ([x, y, z]) => new T.Vector3(x, z, -y)
function fail(reason) {
  console.error(reason)
  state.stage = 'unavailable'
  $('message').textContent = 'Не удалось открыть мастерскую. Проверьте подключение и поддержку WebGL 2.'
  $('retry').hidden = false
  progress.hidden = true
  $('loader').hidden = false
}
$('retry').onclick = () => location.reload()
canvas.addEventListener('webglcontextlost', () => fail('WebGL context lost'))
// The reflected view is sampled only by the resin. Its floor receivers
// are removed during capture. Blur comes from the material roughness.
function planar(renderer, scene) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null
  const rt = new T.WebGLRenderTarget(768, 432, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const mirror = new T.PerspectiveCamera(),
    matrix = new T.Matrix4(),
    flip = new T.Vector3(1, -1, 1)
  return {
    tex: rt.texture,
    matrix,
    draw(cam, aim) {
      mirror.projectionMatrix.copy(cam.projectionMatrix)
      mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
      mirror.position.copy(cam.position).multiply(flip)
      mirror.up.set(0, -1, 0)
      mirror.lookAt(aim.clone().multiply(flip))
      mirror.layers.set(0)
      mirror.updateMatrixWorld()
      matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      renderer.clippingPlanes = [new T.Plane(new T.Vector3(0, 1, 0), -0.0001)]
      renderer.setRenderTarget(rt)
      renderer.render(scene, mirror)
      renderer.setRenderTarget(null)
      renderer.clippingPlanes = []
    },
  }
}
function vehicleMaterial(m) {
  const name = m.name
  if (name === 'Riviera | 2K coat') {
    // The glTF clearcoat extension already creates a Physical material.
    if (!m.isMeshPhysicalMaterial) throw Error('Missing clearcoat layer')
    m.color.setRGB(0.0012, 0.136, 0.609)
    m.roughness = 0.232
    m.metalness = 0.4
    m.clearcoat = 1
    m.clearcoatRoughness = 0.043
  }
  // The glTF sheen colour doesn't include Blender's mixing factor.
  if (name === 'Seat microsuede') {
    m.sheen = 0.32
    m.envMapIntensity = 0.32
  }
  const pane = glazing[name]
  if (pane) {
    m.transparent = true
    m.depthWrite = false
    m.metalness = 1
    m.emissive.set(0)
    m.color.setRGB(0.96, 0.98, 1)
    m.side = T.DoubleSide
    m.forceSinglePass = true
    m.roughness = pane[2]
  }
  m.customProgramCacheKey = () =>
    'bay.' +
    (pane || name === 'Riviera | 2K coat' || name === 'Caliper' || name === 'Carbon ceramic' ? name : 'base')
  m.onBeforeCompile = (s) => {
    const code = T.ShaderChunk.envmap_physical_pars_fragment.replace(
      'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
      `vec3 plane = mix(vec3(-5.3,0.,-4.21),vec3(4.44,3.55,7.58),step(vec3(0.),reflectVec));
   vec3 t=(plane-bayP)/(sign(reflectVec)*max(abs(reflectVec),vec3(.00001))+vec3(1e-8));
   float dist=max(.0,min(min(t.x,t.y),t.z));
   vec3 corrected=normalize(bayP+reflectVec*dist-vec3(0.,.92,0.));
   vec4 envMapColor = textureCubeUV(envMap,envMapRotation*normalize(mix(corrected,reflectVec,smoothstep(.22,.82,roughness))),roughness);`,
    )
    world(s)
    s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', code)
    if (name === 'Riviera | 2K coat')
      s.fragmentShader = s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
   #include <roughnessmap_fragment>
   vec3 flakeCoord=fract(floor(bayP*1740.)*vec3(.1151,.1323,.0827));
   float flake=fract(dot(flakeCoord,flakeCoord.yzx+32.79)*7.)-.5;
   float coverage=1.-smoothstep(.00017,.0014,length(fwidth(bayP)));
   diffuseColor.rgb*=1.+coverage*flake*.17;
   roughnessFactor+=flake*.055*coverage;
  `,
      )
    if (name === 'Riviera | 2K coat')
      s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', lacquer)
    if (!pane)
      // Incident is a visibility field, not base colour. Apply it only once
      // to shaded radiance, after diffuse and specular have been evaluated.
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace(
        '#include <opaque_fragment>',
        `
   #ifdef USE_COLOR
     // Occlusion in wheel wells and the cabin also limits incident glossy light.
     outgoingLight *= clamp(vColor.r, .12, 1.);
   #endif
   // The centre probe is in open air. Reject light arriving through the
   // vehicle itself inside the sealed wheel barrels, below the sill and in the cabin.
   vec2 hub=vec2(bayP.x<0.?-1.1998:1.21,.353);
   float barrel=(1.-smoothstep(.26,.281,length(bayP.xy-hub)))*(1.-smoothstep(.815,.914,abs(bayP.z)));
   float cabin=(1.-smoothstep(.56,.73,abs(bayP.z)))*smoothstep(.68,.95,bayP.y)
                *smoothstep(-.77,-.38,bayP.x)*(1.-smoothstep(1.05,1.56,bayP.x))*(1.-smoothstep(1.16,1.236,bayP.y));
   outgoingLight*=mix(.19,1.,smoothstep(.0,.18,bayP.y))*(1.-${name === 'Caliper' || name === 'Carbon ceramic' ? '.52' : '.83'}*barrel)*(1.-.70*cabin);
   #include <opaque_fragment>
  `,
      )
    if (pane) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', sheet(pane))
  }
  return m
}
function world(s) {
  s.vertexShader =
    'varying vec3 bayP;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nbayP=(modelMatrix*vec4(transformed,1.)).xyz;',
    )
  s.fragmentShader = 'varying vec3 bayP;\n' + s.fragmentShader
}
const surfaces = {
  Polyaspartic: ['garage_floor', 0.51, 0.28, 0.292],
  Cast: ['painted_concrete_02', 0.26, 0.54, 0.67],
  Soffit: ['worn_concrete_floor', 0.35, 0.6, 0.72],
}
function fittings(m, maps) {
  m.customProgramCacheKey = () => 'equipment'
  m.onBeforeCompile = (s) => {
    world(s)
    s.uniforms.plates = { value: maps.plates }
    s.uniforms.noCar = noCar
    s.fragmentShader =
      'uniform sampler2D plates;uniform bool noCar;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   // Radiant strip under the tool rail. Integrate over its actual 2.98 x .161 m face.
   if(bayP.z < -3.1 && bayP.y<2.72 && bayP.y>.76){
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    float incident=0.;
    for(int i=0;i<8;i++){
     vec3 L=vec3(-1.49+(float(i)+.5)*.3725,2.72,-3.757)-bayP;
     float rr=max(dot(L,L),.025);
     incident+=max(dot(n,L),0.)*L.y/(rr*rr);
    }
    outgoingLight+=incident*(.3725*.161/PI)*${(rig.task * 0.34).toFixed(4)}*(diffuseColor.rgb*(1.-metalnessFactor)+.068);
   }
   if(!noCar && bayP.y<.017 && abs(bayP.x)<1.04 && abs(bayP.z)<1.16){
    vec3 e=texture2D(plates,vec2(.5+bayP.x/2.08,.5-bayP.z/2.32)).rgb;
    // A downward-facing chassis shields the reflective inserts. Intersect
    // the reflected eye ray with the sill plane in metres, not a screen mask.
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=reflect(normalize(bayP-cameraPosition),n);
    vec2 hit=abs(bayP.xz+ray.xz*(.162-bayP.y)/max(ray.y,.001));
    float chassis=(1.-smoothstep(.72,1.08,hit.y))*(1.-smoothstep(1.35,1.98,hit.x));
    outgoingLight=(totalDiffuse+totalSpecular*(1.-.94*chassis))*clamp((exp2(e*9.)-1.)*.0475,vec3(.018),vec3(1.06));
   }
   #include <opaque_fragment>
  `,
      )
  }
}
function mapped(m, maps, mirror) {
  const [id, fade, strength, rough] = surfaces[m.name]
  const ground = m.name === 'Polyaspartic',
    rear = m.name === 'Cast'
  m.map = maps[id + '_Diffuse']
  m.normalMap = maps[id + '_nor_gl']
  m.roughnessMap = maps[id + '_Rough']
  m.normalScale.setScalar(strength)
  m.customProgramCacheKey = () => 'surface.' + m.name
  m.onBeforeCompile = (s) => {
    world(s)
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,vMapUv).rgb,${fade});`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
    float roughnessFactor=mix(${rough},texture2D(roughnessMap,vRoughnessMapUv).g,${ground ? '.35' : '.18'});`,
      )
    const atlas = ground ? 'ground' : rear ? 'rear' : 'vault'
    s.uniforms.incident = { value: maps[atlas] }
    s.fragmentShader = 'uniform sampler2D incident;\n' + s.fragmentShader
    if (ground) {
      s.uniforms.noCar = noCar
      s.uniforms.emptyFloor = { value: maps.empty }
      s.fragmentShader = 'uniform bool noCar;uniform sampler2D emptyFloor;\n' + s.fragmentShader
    }
    if (rear) {
      s.uniforms.west = { value: maps.west }
      s.uniforms.south = { value: maps.south }
      s.fragmentShader = 'uniform sampler2D west;uniform sampler2D south;\n' + s.fragmentShader
    }
    const projections = {
      ground: 'vec2((bayP.x+5.4)/10.8,(7.65-bayP.z)/11.88)',
      rear: 'vec2((bayP.x+5.36)/10.72,bayP.y/4.2)',
      vault: 'vec2((bayP.x+5.30)/9.74,(4.21+bayP.z)/11.83)',
    }
    let addition = `
   vec3 e=texture2D(incident,${projections[atlas]}).rgb;
   ${ground ? 'if(noCar)e=texture2D(emptyFloor,' + projections.ground + ').rgb;' : ''}
   bool baked=${ground || rear ? 'true' : 'bayP.y>4.18'};
   ${
     rear
       ? `
    baked=bayP.z<-4.20;
    if(bayP.x< -5.295){
     e=texture2D(west,vec2((7.62-bayP.z)/11.83,bayP.y/4.2)).rgb;
     baked=true;
    }
    if(bayP.z>7.61){
     e=texture2D(south,vec2((4.44-bayP.x)/9.74,bayP.y/4.2)).rgb;
     baked=true;
    }`
       : ''
   }
   if(baked){
    ${incident(rig, light)}
   }
  `
    if (ground && !mirror) {
      // The centre probe was captured without a car. Attenuate its glossy
      // return by the light that actually reaches each floor texel.
      addition += `
        vec3 localIrradiance = max(vec3(0.),(exp2(9.*e)-1.)/8.);
        vec3 glossy = reflectedLight.indirectSpecular;
        float g = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
        reflectedLight.indirectSpecular=min(glossy*.31, localIrradiance*(.022+.068*g));
      `
    }
    if (ground && mirror) {
      s.uniforms.polished = { value: mirror.tex }
      s.uniforms.planarVP = { value: mirror.matrix }
      s.fragmentShader = 'uniform sampler2D polished;uniform mat4 planarVP;\n' + s.fragmentShader
      addition += `
   vec4 q=planarVP*vec4(bayP,1.);
   vec2 p=q.xy/q.w*.5+.5;
   float reflectance=.04+.63*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),5.);
   float level=clamp(roughnessFactor*13.4,1.4,6.);
   vec3 ref=textureLod(polished,p,level).rgb;
   reflectedLight.indirectSpecular=ref*reflectance*.68*clamp(e.r*2.7,0.,1.);
   `
    }
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n' + addition,
    )
  }
}
async function start() {
  const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(36, 1, 0.04, 52)
  const mirror = realtime ? null : planar(r, scene)
  eye.layers.enable(1)
  const manager = new T.LoadingManager()
  manager.onProgress = (_, loaded, total) => {
    progress.max = total
    progress.value = loaded
    $('message').textContent = 'Ресурсы · ' + loaded + ' / ' + total
  }
  const model = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)
  const bitmap = new T.TextureLoader(manager),
    maps = {}
  const ktx =
    realtime && new KTX2Loader(manager).setTranscoderPath('basis/').setWorkerLimit(2).detectSupport(r)
  const keys = Object.values(surfaces).flatMap(([k]) =>
    ['Diffuse', 'Rough', 'nor_gl'].map((s) => k + '_' + s),
  )
  const timing = performance.now(),
    decode = {}
  const [poses, hdr, car, building, tools, transfer, sky] = await Promise.all([
    fetch('cameras.json').then((r) => r.json()),
    new HDRLoader(manager).loadAsync(light + '.hdr'),
    ...[realtime ? 'compact' : 'coupe', 'shell', realtime ? 'service-lod' : 'service'].map(async (k) => {
      const response = await fetch(k + '.glb')
      if (!response.ok) throw Error(k + ' missing')
      const data = await response.arrayBuffer()
      const start = performance.now()
      const gltf = await model.parseAsync(data, '')
      decode[k] = Math.round(performance.now() - start)
      return gltf.scene
    }),
    fetch('display.rgba').then((r) => r.arrayBuffer()),
    new HDRLoader(manager).loadAsync('sky.hdr'),
    ...[...keys, 'empty', 'ground', 'rear', 'plates', 'west', 'south', 'vault'].map(async (k) => {
      const fallback = () => bitmap.loadAsync(k + (keys.includes(k) ? '.webp' : '.png'))
      const t =
        ktx && k.startsWith('garage_floor_')
          ? await ktx.loadAsync(k + '.ktx2').catch(fallback)
          : await fallback()
      if (keys.includes(k)) {
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.flipY = false
      }
      t.anisotropy = Math.min(realtime ? 2 : 4, r.capabilities.getMaxAnisotropy())
      if (k.endsWith('_Diffuse')) t.colorSpace = T.SRGBColorSpace
      maps[k] = t
    }),
  ])
  if (ktx) ktx.dispose()
  const pose = { mm: poses[view - 1][3], aim: poses[view - 1][2], eye: poses[view - 1][1] }
  state.decodeMs = JSON.stringify(decode)
  state.assetsMs = Math.round(performance.now() - timing)
  state.quality = realtime ? 'realtime' : 'reference'
  state.light = light
  $('message').textContent = 'Подготовка отражений'
  hdr.mapping = T.EquirectangularReflectionMapping
  scene.environment = hdr
  // The area emitters illuminate surfaces in Cycles but do not appear in
  // primary rays of the panorama. Calibrate only the probe-lit receivers.
  scene.environmentIntensity = 1.53
  scene.environmentRotation.y = Math.PI / 2
  sky.mapping = T.EquirectangularReflectionMapping
  scene.background = sky
  scene.backgroundRotation.y = Math.PI / 2
  scene.backgroundIntensity = rig.sky
  if (transfer.byteLength !== 48 ** 3 * 4) throw Error('Display transfer size')
  const lut = new T.Data3DTexture(new Uint8Array(transfer), 48, 48, 48)
  lut.minFilter = lut.magFilter = T.LinearFilter
  lut.needsUpdate = true
  r.toneMapping = T.AgXToneMapping
  r.toneMappingExposure = 2 ** rig.ev
  const blend = linearComposite(r, lut, rig.ev, !realtime)
  state.pipeline = blend ? 'linear' : 'display'
  const cache = new Map()
  for (const obj of [car, building, tools]) {
    obj.traverse((mesh) => {
      if (!mesh.isMesh) return
      const apply = (m) => {
        if (cache.has(m)) return cache.get(m)
        const source = m
        // The small industrial fixture uses a thin diffuser. Screen transmission
        // for its cover would redraw the entire room in both the direct and mirror views.
        if (m.name === 'industrial_wall_lamp_glass') {
          m.transmission = 0
          m.transparent = true
          m.opacity = 0.39
          m.depthWrite = false
          m.forceSinglePass = true
        }
        if (['Opal', 'Task opal'].includes(m.name)) {
          m.emissive.setRGB(...(light === 'evening' ? [1, 0.731, 0.48] : [0.96, 0.982, 1]))
          m.emissiveIntensity = m.name === 'Opal' ? rig.tubes * 0.71 : rig.task * 0.34
        }
        if (obj === car || glazing[m.name]) m = vehicleMaterial(m)
        else if (surfaces[m.name]) mapped(m, maps, mirror)
        else if (m.name === 'Bed joint') {
          m.customProgramCacheKey = () => 'grout'
          m.onBeforeCompile = (s) => {
            world(s)
            Object.assign(s.uniforms, {
              groundLight: { value: maps.ground },
              openLight: { value: maps.empty },
              noCar,
            })
            s.fragmentShader =
              'uniform sampler2D groundLight;uniform sampler2D openLight;uniform bool noCar;\n' +
              s.fragmentShader.replace(
                '#include <opaque_fragment>',
                `
              vec2 pos=vec2((bayP.x+5.4)/10.8,(7.65-bayP.z)/11.88);
              vec3 e=noCar?texture2D(openLight,pos).rgb:texture2D(groundLight,pos).rgb;
              outgoingLight=diffuseColor.rgb*(exp2(9.*e)-1.)/8.;
              #include <opaque_fragment>`,
              )
          }
        } else if (obj === tools) fittings(m, maps)
        else if (!m.emissiveIntensity || m.emissive.getHex() === 0) {
          m.customProgramCacheKey = () => 'structural'
          m.onBeforeCompile = (s) => {
            world(s)
            s.fragmentShader = s.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
              // Daylight from east, occlusion at plane junctions. No change to baked receivers.
              float windowSide=smoothstep(-4.,4.,bayP.x);
              float closeToWall=min(bayP.x+5.3,min(bayP.z+4.21,7.62-bayP.z));
              float distanceToJoint=min(min(bayP.y,4.2-bayP.y),closeToWall);
              float edge=mix(.43,1.,smoothstep(.0,.32,distanceToJoint));
              outgoingLight*=mix(mix(.59,1.08,windowSide)*edge,2.4,smoothstep(4.5,8.,bayP.x));
              #include <opaque_fragment>`,
            )
          }
        }
        if (blend) {
          cache.set(source, m)
          return m
        }
        const setup = m.onBeforeCompile
        m.onBeforeCompile = (shader, renderer) => {
          setup.call(m, shader, renderer)
          shader.uniforms.viewTransform = { value: lut }
          // Keep the reflection framebuffer linear. Apply the saved Blender
          // view once, for final display, at the same EV as the path tracer.
          shader.fragmentShader =
            'uniform highp sampler3D viewTransform;\n' +
            shader.fragmentShader.replace(
              '#include <tonemapping_fragment>',
              `
            #ifdef TONE_MAPPING
              vec3 rgb=max(gl_FragColor.rgb*toneMappingExposure,vec3(0.));
              vec3 code=clamp(log2(1.+rgb*4096.)/17.,0.,1.);
              gl_FragColor.rgb=sRGBTransferEOTF(texture(viewTransform,(code*47.+.5)/48.)).rgb;
            #endif
           `,
            )
        }
        cache.set(source, m)
        return m
      }
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(apply) : apply(mesh.material)
      if (mesh.material.name === 'Polyaspartic') mesh.layers.set(1)
    })
    scene.add(obj)
  }
  const controller = new T.PerspectiveCamera(),
    controls = new OrbitControls(controller, canvas)
  controls.minDistance = 0.36
  controls.maxDistance = 8.5
  controls.minPolarAngle = 0.14
  controls.maxPolarAngle = Math.PI * 0.64
  controls.enableDamping = false
  controls.screenSpacePanning = true
  controls.zoomSpeed = 0.8
  controls.rotateSpeed = 0.64
  controls.target.copy(xyz(pose.aim))
  controller.position.copy(xyz(pose.eye))
  controls.update()
  let recorded = null
  car.visible = !noCar.value
  const gl = r.getContext()
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let query
  const tex = new Set([...Object.values(maps), hdr, sky, lut])
  for (const mat of cache.values()) for (const val of Object.values(mat)) if (val?.isTexture) tex.add(val)
  state.approxTexMiB = (
    Array.from(tex).reduce(
      (s, t) =>
        s +
        (t.isCompressedTexture
          ? t.mipmaps.reduce((n, m) => n + m.data.byteLength, 0)
          : (t.image?.width || 0) *
            (t.image?.height || 0) *
            (t.image?.depth || 1) *
            (t.type === T.HalfFloatType ? 8 : 4) *
            (t.generateMipmaps ? 4 / 3 : 1)),
      0,
    ) / 1048576
  ).toFixed(2)
  const before = performance.now()
  await r.compileAsync(scene, eye)
  state.warmupMs = Math.round(performance.now() - before)
  const box = new T.Box3(new T.Vector3(-4.84, 0.12, -2.945), new T.Vector3(4.32, 3.217, 7.35))
  const frame = () => {
    const p = controller.position.clone(),
      t = controls.target
    t.clamp(new T.Vector3(-2.51, 0.1, -2.51), new T.Vector3(2.51, 2.4, 2.8))
    let f = 1
    for (const k of ['x', 'y', 'z']) {
      const d = p[k] - t[k]
      if (Math.abs(d) > 0.0001) f = Math.min(f, ((d > 0 ? box.max : box.min)[k] - t[k]) / d)
    }
    eye.position.lerpVectors(t, p, f)
    eye.aspect = canvas.width / canvas.height
    eye.fov = T.MathUtils.radToDeg(2 * Math.atan(18 / (pose.mm * Math.min(1.81, eye.aspect) * f)))
    eye.fov = Math.min(94, eye.fov)
    eye.lookAt(t)
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld()
    state.view = view
    const start = performance.now()
    const sample = timer && !query
    if (sample) {
      query = gl.createQuery()
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    }
    r.info.reset()
    if (mirror) mirror.draw(eye, t)
    if (blend) blend(scene, eye)
    else r.render(scene, eye)
    state.cpuMs = (performance.now() - start).toFixed(2)
    if (sample) {
      gl.endQuery(timer.TIME_ELAPSED_EXT)
      const poll = () => {
        if (gl.isContextLost()) return
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return setTimeout(poll, 120)
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT))
          state.gpuMs = (gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6).toFixed(2)
        gl.deleteQuery(query)
        query = null
      }
      setTimeout(poll, 120)
    }
    state.stage = 'ready'
    state.frame = String(1 + Number(state.frame || 0))
    state.resolution = canvas.width + '×' + canvas.height
    state.draws = r.info.render.calls
    state.triangles = r.info.render.triangles
  }
  r.info.autoReset = false
  let pending = 0
  function invalidate() {
    if (!recorded && !pending)
      pending = requestAnimationFrame(() => {
        pending = 0
        frame()
      })
  }
  const resize = () => {
    r.setPixelRatio(Math.min(window.devicePixelRatio, Math.sqrt(10000000 / (innerWidth * innerHeight))))
    const gate = view === 2 && innerWidth / innerHeight > 1.3
    const w = gate ? Math.min(innerWidth, innerHeight * 1.5) : innerWidth
    const h = gate ? w / 1.5 : innerHeight
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    r.setSize(w, h, false)
    invalidate()
  }
  window.addEventListener('resize', resize)
  controls.addEventListener('change', invalidate)
  const reset = () => {
    const [, eye, aim, mm] = poses[view - 1]
    pose.mm = mm
    controls.target.copy(xyz(aim))
    controller.position.copy(xyz(eye))
    noCar.value = view === 11
    car.visible = !noCar.value
    controls.update()
    invalidate()
  }
  const pick = (key, value) => {
    const u = new URL(location.href)
    u.searchParams.set(key, value)
    return u
  }
  $('view').value = view
  $('light').value = light
  $('mode').value = state.quality
  $('view').onchange = () => {
    view = Number($('view').value)
    history.replaceState(null, '', pick('view', view))
    reset()
    resize()
    canvas.focus()
  }
  for (const id of ['light', 'mode']) $(id).onchange = () => location.assign(pick(id, $(id).value))
  if (capture)
    window.captureBay = ({ n, w, h, path }) => {
      if (pending) cancelAnimationFrame(pending)
      pending = 0
      recorded = true
      view = n
      reset()
      if (path) {
        const [x, y, z, tx, ty, tz, mm] = path
        controller.position.copy(xyz([x, y, z]))
        controls.target.copy(xyz([tx, ty, tz]))
        pose.mm = mm
        controls.update()
      }
      if (w !== canvas.width || h !== canvas.height) {
        r.setPixelRatio(1)
        r.setSize(w, h, false)
      }
      frame()
      recorded = null
      return canvas.toDataURL()
    }
  $('reset').onclick = reset
  function hide(touch = false) {
    $('lab').classList.toggle('clean')
    $('lab').classList.toggle('touch', touch)
  }
  $('restore').onclick = () => hide()
  $('hide').onclick = () => hide(matchMedia('(pointer:coarse)').matches)
  canvas.ondblclick = () => {
    if ($('lab').classList.contains('clean')) hide()
  }
  if (!document.fullscreenEnabled) $('full').hidden = true
  function fullscreen() {
    ;(document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    ).catch(() => {})
  }
  $('full').onclick = fullscreen
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || e.altKey || e.ctrlKey || e.metaKey) return
    const k = e.code
    if (k === 'KeyR') return reset()
    if (k === 'KeyH' && !e.repeat) return hide()
    if (k === 'KeyF' && !e.repeat && !$('full').hidden) return fullscreen()
    const offset = controller.position.clone().sub(controls.target)
    const spherical = new T.Spherical().setFromVector3(offset)
    if (k === 'ArrowLeft' || k === 'ArrowRight') spherical.theta += 0.055 * (k === 'ArrowLeft' ? -1 : 1)
    else if (k === 'ArrowDown' || k === 'ArrowUp') spherical.phi += 0.043 * (k === 'ArrowDown' ? 1 : -1)
    else if (k === 'Minus' || k === 'Equal') spherical.radius *= k === 'Minus' ? 1.09 : 1 / 1.09
    else if (['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(k)) {
      const lateral = k === 'KeyA' || k === 'KeyD'
      controller.updateMatrixWorld()
      const step = new T.Vector3().setFromMatrixColumn(controller.matrix, lateral ? 0 : 1)
      controls.target.addScaledVector(step, k === 'KeyA' || k === 'KeyS' ? -0.1 : 0.1)
    } else return
    e.preventDefault()
    controller.position.copy(controls.target).add(offset.setFromSpherical(spherical))
    controls.update()
    invalidate()
  })
  resize()

  requestAnimationFrame(() => {
    if (state.stage === 'ready') $('loader').hidden = true
  })
}
start().catch(fail)
