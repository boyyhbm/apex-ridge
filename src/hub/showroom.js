import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { car, vehicleAssets } from '../car.js'
import { models } from '../models.js'
import { Race } from '../race.js'

// Render on orbit/resize only. Never keep a second WebGL context during a race.
export async function inspect(canvas, id) {
  await vehicleAssets([id])
  if (!canvas.isConnected) return
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 1, 0.1, 80)
  const mesh = car(models[id].color, true, id),
    state = new Race(1, 0, 1, id).me
  mesh.update(state, state, 0, 2)
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = .82
  const pmrem = new T.PMREMGenerator(renderer), room = new RoomEnvironment()
  // Long reflected strips establish the shoulder and wheel arch contours.
  for (const sign of [-1,1]) {
    const strip = new T.Mesh(new T.PlaneGeometry(12,.52), new T.MeshBasicMaterial({ color: new T.Color(8.7,8.35,7.88), side:T.DoubleSide }))
    strip.position.set(sign*5.2,2.4,.4)
    strip.lookAt(0,0,0)
    room.add(strip)
  }
  const env = pmrem.fromScene(room, 0.015)
  room.dispose()
  pmrem.dispose()
  scene.environment = env.texture
  // Use the simulation footprint rather than the very broad on-track blob.
  // A softly polished cyclorama keeps the silhouette readable at every orbit.
  const blob = mesh.children.find(o=>o.isMesh && o.material.transparent && o.material.map)
  if (blob) blob.visible = false
  const [bodyPaint, glass] = mesh.coat
  bodyPaint.clearcoatRoughness = 0.118
  bodyPaint.envMapIntensity = 0.82
  glass.envMapIntensity = 0.58
  // A low-resolution, mip-filtered planar return from the actual car. The
  // mirrored pass uses the same scene and material instances, in linear light.
  const floorView = camera.clone()
  const screen = new T.Vector2()
  const returnLight = new T.WebGLRenderTarget(1,1,{
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true,
  })
  const footprint = mesh.footprint
  const tiles = new T.Mesh(
    new T.PlaneGeometry(90, 90),
    new T.MeshStandardMaterial({
      color: 0x8f8b86,
      roughness: 0.49,
      metalness: 0.06,
    }),
  )
  tiles.rotation.x = -Math.PI / 2
  tiles.material.onBeforeCompile = shader => {
    shader.uniforms.contact = { value: footprint }
    shader.uniforms.floorLight = { value:returnLight.texture }
    shader.uniforms.bufferSize = { value:screen }
    shader.fragmentShader = 'uniform vec4 contact; uniform sampler2D floorLight; uniform vec2 bufferSize;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        vec2 p = (cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz).xz;
        vec2 wheel = vec2(abs(p.x)-mix(contact.x,contact.z,step(0.,p.y)),
                          p.y+mix(contact.y,contact.w,step(0.,p.y)));
        float occlusion = 1.-.84*exp(-dot(wheel*vec2(4.,4.7),wheel*vec2(4.,4.7)));
        vec2 body = max(abs(p) - vec2(.62,1.52),0.);
        float shade = exp(-dot(body*vec2(2.4,1.65),body*vec2(2.4,1.65)));
        float pool = .3+.51*exp(-dot(p,p)*.044);
        vec2 uv = gl_FragCoord.xy / bufferSize;
        float slope = 1.-clamp(abs(cameraPosition.y)/length(vViewPosition),0.,1.);
        vec4 reflected = textureLod(floorLight, vec2(uv.x,1.-uv.y), 1.65 + roughnessFactor * 2.4);
        float fresnel = (.03+.17*pow(slope,4.)) * reflected.a;
        outgoingLight = mix(outgoingLight * pool, reflected.rgb, fresnel);
        outgoingLight *= occlusion * (1.-.9*shade);
        #include <opaque_fragment>
      `)
  }
  scene.add(tiles)
  // Only soften the far edge of the floor, beyond the maximum orbit.
  scene.fog = new T.Fog(0xb7b5af, 22, 38)
  scene.background = new T.Color(0xb7b5af)
  const rim = new T.DirectionalLight(0xcddfff, 2.45)
  rim.position.set(-5, 3, 4)
  scene.add(rim)
  const sun = new T.DirectionalLight(0xffeed9, 1.08)
  sun.position.set(3, 5, -2)
  scene.add(mesh, sun, new T.HemisphereLight(0xdce7ff, 0x443630, 0.43))
  const orbit = new OrbitControls(camera, canvas)
  camera.position.set(5.68, 1.38, -5.04)
  orbit.target.y = 0.66
  orbit.enablePan = false
  orbit.maxPolarAngle = 1.535
  orbit.minDistance = 2.65
  orbit.maxDistance = 19
  orbit.update()
  let frame = 0
  const paint = () => {
    frame = 0
    const background = scene.background
    floorView.copy(camera)
    floorView.position.y *= -1
    floorView.lookAt(0,-orbit.target.y,0)
    tiles.visible = false
    scene.background = null
    renderer.setRenderTarget(returnLight)
    renderer.render(scene,floorView)
    renderer.setRenderTarget(null)
    scene.background = background
    tiles.visible = true
    renderer.render(scene, camera)
  }
  // Pointer input often exceeds the refresh rate. Submit once per animation frame.
  const repaint = () => { if (!frame) frame = requestAnimationFrame(paint) }
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    renderer.getDrawingBufferSize(screen)
    const scale = Math.min(0.5, 720 / screen.x, 560 / screen.y)
    returnLight.setSize(Math.max(1, Math.round(screen.x*scale)),Math.max(1, Math.round(screen.y*scale)))
    camera.aspect = w / h
    camera.fov = (2 * Math.atan(Math.max(0.181, 0.372 / camera.aspect)) * 180) / Math.PI
    camera.updateProjectionMatrix()
    repaint()
  })
  resize.observe(canvas)
  orbit.addEventListener('change', repaint)
  canvas.rotateBy = (a) => {
    camera.position.applyAxisAngle(new T.Vector3(0, 1, 0), a)
    orbit.update()
  }
  canvas.parentElement.querySelector('small')?.remove()
  return () => {
    resize.disconnect()
    cancelAnimationFrame(frame)
    returnLight.dispose()
    delete canvas.rotateBy
    orbit.removeEventListener('change', repaint)
    orbit.dispose()
    env.dispose()
    tiles.geometry.dispose()
    tiles.material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
