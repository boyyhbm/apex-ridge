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
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    env = pmrem.fromScene(room, 0.03)
  room.dispose()
  pmrem.dispose()
  scene.environment = env.texture
  // Keep the car centred on a real ground plane. The mirrored model shares buffers.
  const mirror = mesh.clone()
  mirror.scale.y = -1
  const tiles = new T.Mesh(
    new T.PlaneGeometry(90, 90),
    new T.MeshStandardMaterial({
      color: 0xb8b4ad,
      roughness: 0.36,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  )
  tiles.rotation.x = -Math.PI / 2
  tiles.renderOrder = -10
  scene.add(tiles, mirror)
  scene.fog = new T.FogExp2(0xe4e1db, 0.021)
  scene.background = new T.Color(0xe4e1db)
  const rim = new T.DirectionalLight(0xd0e5ff, 2.1)
  rim.position.set(-5, 3, 4)
  scene.add(rim)
  const sun = new T.DirectionalLight(0xffeed9, 2.4)
  sun.position.set(3, 5, -2)
  scene.add(mesh, sun, new T.HemisphereLight(0xdce7ff, 0x443630, 0.7))
  const orbit = new OrbitControls(camera, canvas)
  camera.position.set(5.45, 1.59, -5.25)
  orbit.target.y = 0.66
  orbit.enablePan = false
  orbit.maxPolarAngle = 1.535
  orbit.minDistance = 2
  orbit.maxDistance = 19
  orbit.update()
  const paint = () => renderer.render(scene, camera)
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = (2 * Math.atan(Math.max(0.181, 0.401 / camera.aspect)) * 180) / Math.PI
    camera.updateProjectionMatrix()
    paint()
  })
  resize.observe(canvas)
  orbit.addEventListener('change', paint)
  canvas.rotateBy = (a) => {
    camera.position.applyAxisAngle(new T.Vector3(0, 1, 0), a)
    orbit.update()
  }
  canvas.parentElement.querySelector('small')?.remove()
  return () => {
    resize.disconnect()
    orbit.dispose()
    env.dispose()
    tiles.geometry.dispose()
    tiles.material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
