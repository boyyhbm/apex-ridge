import { sectorSun } from '../sector-sun.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { preload as common, assets } from '../resources.js'
import { assetURL } from '../asset-url.js'
import { terrain } from '../terrain.js'
import { frame } from '../race.js'
import { updateCamera } from '../camera.js'
import { driverView } from '../driver.js'
import { cockpit } from '../interior.js'
import { coupe } from './coupe.js'
import { daylight, probe } from './light.js'
import { diffuseSky, canopyMask, lightWoodland } from './ground.js'
import { installGallery } from './gallery.js'
import { bank } from './bank.js'
import { surface } from './surface.js'

const media = {}
let loading
export function preload() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const models = [
    'car',
    'gallery',
    'conifers',
    'fir_sapling_medium',
    'tree_small_02',
    'fern_02',
    'grass_medium_02',
    'shrub_02',
    'pine_sapling_small',
    'concrete_road_barrier',
  ]
  return (loading ??= Promise.all([
    common(),
    ...models.map(async (name) => {
      media[name] = (await loader.loadAsync(assetURL('r2-' + name + '.glb'))).scene
    }),
    new HDRLoader().loadAsync(assetURL('r2-day.hdr')).then((t) => {
      media.sky = t
    }),
    new T.TextureLoader().loadAsync(assetURL('r2-lamps.webp')).then((t) => {
      t.flipY = false
      t.colorSpace = T.SRGBColorSpace
      media.atlas = t
    }),
  ]))
}

// Read-only bridge. Dynamics, seat, optical axis and lens belong to the simulation.
export function world(canvas, viewport = window, observe, variant = 'local') {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.setSize(viewport.innerWidth, viewport.innerHeight, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, viewport.innerWidth / viewport.innerHeight, 0.1, 420)
  camera.layers.enable(1)
  camera.layers.enable(4)
  const roadGroup = new T.Group()
  scene.add(roadGroup)
  const light = daylight(scene, media.sky, viewport.innerWidth <= 640 ? 1024 : 3072)
  const skyLight = diffuseSky(media.sky, scene.environmentIntensity)
  const roots = canopyMask(frame(950).p)
  const track = terrain(roadGroup, {
    surface,
    grove: true,
    gallery: installGallery(roadGroup, media.gallery, assets),
    turf: roots.apply,
  })
  lightWoodland(roadGroup, skyLight)
  const updateBank = bank(roadGroup, media, roots, skyLight)
  const farSun = sectorSun(roadGroup)
  const hero = coupe(media.car, media.atlas)
  const cars = [hero]
  scene.add(hero)
  const reflect = variant === 'sky' ? null : probe(renderer, scene, hero)
  const head = driverView()
  let interior, lastCamera
  const draw = (race, cam, quality, dt) => {
    const c = race.me,
      f = frame(c.s),
      cos = Math.cos(c.heading),
      sin = Math.sin(c.heading)
    hero.position.copy(f.at(c.x, 0.008))
    hero.rotation.set(
      Math.asin(f.dir.y * cos + f.bank * sin),
      f.yaw - c.heading,
      Math.atan(f.bank * cos - f.dir.y * sin),
      'YXZ',
    )
    hero.pose(c)
    const shot = updateCamera(camera, cars, race, cam, dt, lastCamera, head)
    lastCamera = cam
    camera.near = cam === 3 ? 0.027 : 0.1
    camera.updateProjectionMatrix()
    light.follow(f)
    farSun.update(renderer, light.direction, f.p, 1)
    track.contacts(race.cars, false, cars, 0, false)
    track.foliage(c.s, race.time, 2, camera)
    track.pitUpdate(race)
    updateBank(c.s)
    if (cam === 3) interior ??= cockpit(scene, camera, assets, light.direction, 'B')
    if (cam !== 3) reflect?.(c.s, dt)
    hero.visible = cam !== 3
    interior?.(renderer, race, hero, shot.driver, 2, shot.cockpitStep)
    renderer.render(scene, camera)
  }
  observe?.({ renderer, camera, scene, cars, quality: () => 2 })
  return draw
}
