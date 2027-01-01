import { visibility } from './cells.js'
import { governor, menuProfile } from './adaptive.js'
import { studio } from './studio.js'
import { equipment } from './equipment.js'
import { separateSky } from '../src/visual/sky.js'
import { monitor } from './meter.js'
import { daylight } from './daylight.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { assetURL } from '../src/asset-url.js'
import { quality, park } from './registry.js'
import { routes } from '../atelier/art/circuits.js'
import { tracks } from '../src/content/index.js'
import { prefs } from '../atelier/services.js'
import { palette, PI, v, cos, sin, mesh } from './fabric.js'
import { logistics } from './life.js'
import { campus } from './campus.js'
import { fittingShop } from './exhibits.js'
import { grounds } from './grounds.js'

const skies = [
  // Sun, horizontal displacement, skylight, ambient floor, sky extinction and exposure.
  [0xffdeba, 4.44, [113, 44, -15], 0xc6deff, 0.78, 0.61, 0xe9d2be, 1.01, 0.12],
  [0xffedcf, 5.82, [-112, 80, -39], 0xc1dbff, 0.76, 1.04, 0xa0bdd7, 1.015, 0],
  [0xffbb88, 4.85, [-116, 28, -73], 0xb0cbff, 0.64, 0.44, 0xf5b99d, 1.06, 0.53],
  [0xb3ceff, 0.76, [63, 78, 40], 0x92beff, 0.46, 0.147, 0x384e67, 0.91, 1],
]
const pv = (pose) => {
  const [x, y, z, dist, theta, angle] = pose,
    f = (angle * PI) / 180
  return v(x + sin(theta) * dist * cos(f), y + dist * sin(f), z + cos(theta) * dist * cos(f))
}
export function place(cam, pose, w, h) {
  cam.aspect = w / h
  cam.near = T.MathUtils.clamp(pose[3]*.018,.06,1.3)
  cam.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.283, Math.min(0.78, 0.496 / cam.aspect))))
  cam.position.copy(pv(pose))
  cam.lookAt(...pose.slice(0, 3))
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
export async function parkScene(canvas, level, progress, signal, settings = menuProfile()) {
  const eco=settings.eco
  const q={...quality[level],...(eco?{label:'ECO',height:590,density:.27,trees:8}:{}),...(settings.shadows?{shadow:settings.shadows}:{})},
    renderer = new T.WebGLRenderer({
      canvas,
      antialias: level >= 1,
      powerPreference: eco||settings.battery?'low-power':'high-performance',
      alpha: false,
    })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.25, 3350)
  const c = { signal, eco, settings, pacing:governor(settings), fins: [], level, scene, camera, renderer, q, gates: [], spaces: {}, tex: {} }
  const textures = new Set()
  let disposed = false
  const cleanup = () => {
    if (disposed) return
    disposed = true
    c.releaseTransport?.()
    c.releaseArch?.()
    c.releaseGround?.()
    c.releaseHeritage?.()
    scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      o.geometry?.dispose()
      o.shadow?.dispose()
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats)
        if (m) {
          for (const x of Object.values(m)) if (x?.isTexture) textures.add(x)
          m.dispose()
        }
    })
    for (const t of textures) t.dispose()
    c.meter?.release()
    c.releaseLight?.()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  signal.addEventListener('abort', cleanup, { once: true })
  const tex = new T.TextureLoader()
  c.library = {}
  c.reflect = []
  const models = ['fittings',level<2?'deciduous':'tree_small_02']
  if (level > 0) models.push('shrub_02', 'pine_sapling_small')
  if (level > 1) models.push('fir_sapling_medium','grass_medium_02')
  const maps = level > 0 ? ['aggregate', 'wear', 'formwork', 'mesh', 'bounce'] : []
  let n = 0
  const load = async (job, done, optional = false) => {
    try {
      const x = await job
      if (disposed) {
        x.dispose?.()
        return
      }
      if (x.isTexture) textures.add(x)
      done(x)
    } catch (e) {
      if (!optional) throw e
      console.warn('Park asset', e)
    }
    if (!disposed) progress(++n / (8 + models.length + maps.length))
  }
  try {
    const loader = c.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    await Promise.all([
      ...models.map((name) =>
        load(
          loader.loadAsync(
            name === 'fittings'
              ? 'living/media/fittings.glb'
              : name==='deciduous'?'living/media/forest-deciduous.glb':assetURL('r2-' + name + '.glb'),
          ),
          (g) => {
            c.library[name] = g.scene
          },
          true,
        ),
      ),
      ...maps.map((name) =>
        load(
          tex.loadAsync(
            name === 'mesh'
              ? assetURL('mesh.webp')
              : 'living/media/' + name + (name === 'bounce' ? '.png' : '.webp'),
          ),
          (t) => {
            c.tex[name] = t
          },
          true,
        ),
      ),
      load(tex.loadAsync('living/media/forest-multiview.webp').then(t=>{
        t.colorSpace=T.SRGBColorSpace
        c.tex.forestAtlas=t
        return t
      }).catch(async()=>{
        for(const k of ['oak','fir']){
          const t=await tex.loadAsync('living/media/'+k+'.webp')
          t.colorSpace=T.SRGBColorSpace
          c.tex[k]=t
          textures.add(t)
        }
        return c.tex.oak
      }),()=>{}),
      ...['asphalt', 'alpine', 'turf', 'stone'].map((k) =>
        load(tex.loadAsync('living/media/' + k + '.webp'), (t) => {
          t.colorSpace = T.SRGBColorSpace
          c.tex[k] = t
        }),
      ),
      load(
        fetch('living/media/fleet.bin', { signal }).then((r) => {
          if (!r.ok) throw Error('fleet')
          return r.arrayBuffer()
        }),
        (b) => (c.binary = b),
      ),
      load(
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(assetURL('r2-conifers.glb')),
        (g) => (c.forest = g.scene),
        true,
      ),
      load(
        new HDRLoader().loadAsync(assetURL(level >= 2 ? 'r2-day.hdr' : 'overcast.hdr')),
        (t) => {
          t.mapping = T.EquirectangularReflectionMapping
          if (level >= 2) {
            // Solar disc and lower hemisphere split as in the racing HDR rig.
            separateSky(t)
          }
          scene.environment = t
        },
        true,
      ),
    ])
    if (disposed) return
    renderer.info.autoReset = false
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = level === 0 ? T.BasicShadowMap : T.PCFSoftShadowMap
    const sun = new T.DirectionalLight(),
      hemi = new T.HemisphereLight(0xdbedff, 0xa38d73)
    scene.add(sun, sun.target, hemi)
    renderer.shadowMap.autoUpdate = false
    c.sun=sun
    sun.castShadow = true
    Object.assign(sun.shadow.camera, { top: 108, bottom: -108, left: -108, right: 108, near: 0.5, far: 300 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.074
    sun.shadow.bias = -0.00015
    sun.shadow.mapSize.setScalar(Math.min(q.shadow,renderer.capabilities.maxTextureSize))
    scene.fog = new T.FogExp2(0xd0dfef, 0.00154)
    const sky = skyDome(scene,level>=2 && scene.environment)
    const fill = new T.PointLight(0xffcb83, 0, 26, 2)
    scene.add(fill)
    c.m = palette(c.tex)
    c.m.road.color.multiplyScalar(2.42)
    c.m.apron.color.multiplyScalar(2.89)
    c.m.glazing.color.setHex(0x9caead)
    c.m.glazing.opacity=.32
    c.m.glazing.metalness=.66
    c.m.glazing.roughness=.069
    c.m.glazing.forceSinglePass=true
    c.m.concrete.color.multiplyScalar(0.82)
    if (level === 0) {
      renderer.shadowMap.autoUpdate = false
      for (const name of ['road', 'apron', 'grass', 'concrete', 'tiles', 'hedge', 'warm', 'white', 'curb']) {
        const m = c.m[name]
        if (m.map) m.map.anisotropy = 1
        c.m[name] = new T.MeshLambertMaterial({ color: m.color, map: m.map, side: m.side })
        m.dispose()
      }
    }
    c.pitLight = c.m.lamp.clone()
    fittingShop(c)
    logistics(c)
    grounds(c)
    campus(c)
    await studio(c)
    if (disposed) return
    const serviceKit=equipment(c)
    c.install()
    c.populate()
    // The corner board shows the current registry route, not a fictional Spa layout.
    const path = routes[prefs().track] || routes[tracks[0].id]
    const board = document.createElement('canvas')
    board.width = 512
    board.height = 384
    const pen = board.getContext('2d')
    pen.fillStyle = '#18232b'
    pen.fillRect(0, 0, 512, 384)
    pen.strokeStyle = '#ff623c'
    pen.lineWidth = 8
    pen.lineJoin = 'round'
    pen.translate(63, 40)
    pen.stroke(new Path2D(path.d))
    const texture = new T.CanvasTexture(board)
    texture.colorSpace = T.SRGBColorSpace
    const boardMat = new T.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff })
    const display = mesh(scene, new T.PlaneGeometry(10, 7.5), boardMat)
    display.position.set(-47, 6.6, -40)
    display.rotation.y = -0.51
    const frame = mesh(scene, new T.BoxGeometry(10.3, 7.9, 0.45), c.m.thin)
    frame.position.copy(display.position)
    frame.rotation.y = -0.51
    frame.translateZ(-0.25)
    for (const x of [-3.6, 3.6]) {
      const support = mesh(scene, new T.BoxGeometry(0.37, 5, 0.37), c.m.steel)
      support.position.copy(frame.position)
      support.position.y = 2
      support.rotation.y = -0.51
      support.translateX(x)
    }
    const applyLight = daylight(c)
    const selected = {}
    for (const [id, d] of Object.entries(c.spaces)) {
      selected[id] = 0
    }
    const lights = (period) => {
      const [col, intensity, dir, blue, ambient, env, fog, exp, night] = skies[period]
      sun.color.setHex(col)
      sun.intensity = intensity
      sun.position.set(...dir)
      hemi.color.setHex(blue)
      hemi.intensity = ambient
      scene.environmentIntensity = env * (level < 2 ? .59 : 1)
      if (level>=2) {
        const yaw=2*Math.PI*(1228.5/2048-.5) - Math.atan2(dir[2],dir[0])
        scene.environmentRotation.y=yaw
        sky.yaw.value=yaw
        sky.strength.value=[.58,1,.26,0][period]
      }
      renderer.toneMappingExposure = exp
      scene.fog.color.setHex(fog)
      scene.fog.density = period === 1 ? 0.00116 : 0.00131
      sky.horizon.value.copy(scene.fog.color)
      sky.zenith.value.setHex([0x4a85b4, 0x3780c9, 0x595c91, 0x06102a][period])
      sky.sunDir.value.copy(sun.position).normalize()
      sky.skySun.value.copy(sun.color).multiplyScalar(intensity)
      c.m.lamp.emissiveIntensity = 0.48 + night * 3
      c.m.gold.emissiveIntensity = 0.045 + night * 1.52
      c.m.tail.emissiveIntensity = 0.2 + night * 2.7
      c.m.pool.opacity = night * 0.71
      c.m.glazing.emissive.setHex(0xfda760).multiplyScalar(night * 0.148)
      c.m.smoked.emissive.setHex(0xffae6c).multiplyScalar(night * 0.084)
      c.m.roof.emissive.setHex(0x9ca5c3).multiplyScalar(night * 0.056)
      c.night = night
      c.studioLight?.(period)
    }
    const cells=visibility(c)
    c.meter = monitor(c)
    const gl = renderer.getContext()
    let fence
    function pending() {
      if (!fence) return false
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true
      c.meter?.retire()
      gl.deleteSync(fence)
      fence = null
      return false
    }
    let lastSize = '',
      prevTime
    function paint(pose, t, period, id, emphasis, adaptive = true) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      const dt = prevTime ? Math.min(0.12, Math.max(0, t - prevTime)) : 0.016
      if (!w || !h || disposed) return
      c.meter?.begin()
      prevTime = t
      const scale=adaptive?c.pacing.sample(performance.now(),c.idle):1
      const ratio = Math.min(window.devicePixelRatio || 1, q.height / h, 4096 / w) * scale
      const size = [w, h, ratio].join()
      if (lastSize !== size) {
        renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
        lastSize = size
      }
      place(camera, pose, w, h)
      cells.update(pose)
      lights(period)
      sky.time.value = t
      c.groundTick?.(t, camera)
      c.archTick?.(t, camera)
      serviceKit(camera)
      c.life(t, camera, c.night)
      if(c.updateRows)c.updateRows(camera)
      else if (c.rows) {
        const near = c.spaces.circuits.group.position.distanceTo(camera.position) < (level ? 140 : 70)
        c.rows.visible = near
        for (const row of c.spaces.circuits.group.children)
          if (row.material === c.m.bench) row.visible = !near
      }
      for (const z of park) {
        const b = c.spaces[z.id]
        const amount=id===z.id?emphasis:0
        const s=(selected[z.id]=adaptive ? T.MathUtils.damp(selected[z.id],amount,6,dt) : amount)
        b.strip.emissive.setHex(0xffcf88).lerp(new T.Color(0xff4216), s)
        b.strip.emissiveIntensity = 0.13 + c.night * 1.27 + s * 2.2
        if (z.id === id) {
          fill.position.set(...z.anchor)
          fill.position.y += 3
          fill.position.z += 4
          if (z.id==='studio') {
            fill.position.set(-45.4,3.38,28.8)
            fill.intensity = 22*s + 9*c.night
            fill.color.setHex(0xfff6eb)
          } else {
            fill.color.setHex(0xffe6c6)
            fill.intensity = s * (z.id==='cars'?49:62)
          }
        }
        if (z.animation === 'shutters')
          c.gates.forEach(
            (g, i) => (g.scale.y = Math.max(0.04, (i % 3 === 0 ? 0.37 : 1) - s * (0.96 - 0.08 * (i % 2)))),
          )
        if (z.animation === 'apex') {
          c.apex.emissiveIntensity = s * (1.85 + sin(t * 3) * 0.65)
          boardMat.emissiveIntensity = 0.08 + 1.6 * s + c.night
        }
        if(z.animation==='fins'&&c.updateFins)c.updateFins(s,t)
        else if (z.animation === 'fins')
          c.fins.forEach((slat, i) => (slat.rotation.y = -0.42 + s * (0.94 + 0.23 * sin(i * 0.27 + t))))
        if (z.animation === 'pitLane') c.pitLight.emissiveIntensity = 0.15 + s * 2.7
        for (const node of b.group.children) {
          if (!node.isMesh || !node.userData.cutoff) continue
          node.visible = b.group.position.distanceTo(camera.position) < z.lod[node.userData.cutoff - 1]
        }
        if (z.animation === 'beacon') c.m.tail.emissiveIntensity += s * (1 + sin(t * 5))
        if (z.animation === 'showcase') c.m.gold.emissiveIntensity += s * 0.58
      }
      renderer.info.reset()
      applyLight(period)
      c.prevPeriod = period
      c.meter?.primary()
      cells.draw(t,period)
      c.meter?.end(period, pose)
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
    }
    progress(1)
    return { paint, camera, renderer, c, cleanup, pending }
  } catch (e) {
    cleanup()
    throw e
  }
}
function skyDome(scene, hdr) {
  const uniforms = {
    horizon: { value: new T.Color() },
    radiance:{value:hdr||null}, yaw:{value:0}, strength:{value:0},
    zenith: { value: new T.Color() },
    skySun: { value: new T.Color() },
    sunDir: { value: v() },
    time: { value: 0 },
  }
  const m = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}',
    defines:hdr?{PARK_HDR:1}:{},
    fragmentShader: `
 uniform sampler2D radiance;
 uniform float yaw,strength;
 varying vec3 dir;uniform vec3 horizon,zenith,skySun,sunDir;uniform float time;
 float random(vec2 p){return fract(sin(dot(p,vec2(17.31,97.91)))*4231.5);}
 float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(random(i),random(i+vec2(1,0)),u.x),mix(random(i+vec2(0,1)),random(i+vec2(1)),u.x),u.y);}
 void main(){vec3 d=normalize(dir);float h=max(.0,d.y),s=max(0.,dot(d,sunDir));vec2 p=d.xz/(h+.08)*1.5+time*.008;
 float clouds=smoothstep(.86,1.35,noise(p)+.52*noise(p*2.5)+.22*noise(p*5.)+.16*noise(p*10.));
 vec3 c=mix(horizon,zenith,sqrt(h));c+=skySun*(.075*pow(s,14.)+pow(s,260.)*.55+smoothstep(.99996,.999995,s)*4.);
 c=mix(c,horizon*1.67,clouds*smoothstep(.01,.21,h)*.81);
 #ifdef PARK_HDR
   vec2 uv=vec2(fract(.5+(atan(d.z,d.x)+yaw)/6.2831853),.5+asin(h)/3.14159265);
   vec3 scan=texture2D(radiance,uv).rgb;
   c=mix(c,scan*1.85+skySun*smoothstep(.99995,.999992,s)*3.,strength*smoothstep(.0,.13,h));
 #endif
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const o = mesh(scene, new T.SphereGeometry(3020, 38, 19), m, false, false)
  o.renderOrder = -2
  o.frustumCulled = false
  return uniforms
}
