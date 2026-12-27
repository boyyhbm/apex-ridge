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
  const sun = new T.DirectionalLight(0xffeed9, 2.4)
  sun.position.set(3, 5, -2)
  scene.add(mesh, sun, new T.HemisphereLight(0xdce7ff, 0x443630, 0.7))
  const orbit = new OrbitControls(camera, canvas)
  camera.position.set(4.7, 1.9, -5.8)
  orbit.target.y = 0.66
  orbit.enablePan = false
  orbit.maxPolarAngle = 1.61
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
    camera.fov = (2 * Math.atan(Math.max(0.23, 0.395 / camera.aspect)) * 180) / Math.PI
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
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
