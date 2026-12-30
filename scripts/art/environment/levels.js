// Test fixture only. Measure hysteresis at an identical projected length on both sides.
// No camera transitions are submitted until an actual asynchronously loaded tier is ready.
import * as T from 'three'
import { streams } from '../../../src/visual/stream.js'
import { vehicleLOD } from '../../../src/visual/vehicle.js'
import { materialLibrary } from '../../../src/visual/materials.js'
import { daylight } from '../../../src/r2/light.js'
import { startCar } from '../../../environment/drive.js'

async function verify() {
  const screen = document.querySelector('canvas'),
    out = screen.getContext('2d')
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  r.setSize(716, 360)
  r.toneMapping = T.AgXToneMapping
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(23, 716 / 360, 0.059, 1500)
  const io = streams(r, false),
    c = startCar(91),
    hero = vehicleLOD(io, materialLibrary('day', { value: true }), false)
  const [sky] = await Promise.all([io.load('../assets/r2-day.hdr'), hero.init()])
  const light = daylight(scene, sky, 512)
  light.follow({ p: new T.Vector3(), dir: new T.Vector3(1, 0, 0) })
  scene.background = new T.Color(0.26, 0.26, 0.26)
  scene.add(hero.root)
  hero.setEnv(sky)
  const results = []
  function project(px) {
    const dist = (4.5 * 360 * eye.projectionMatrix.elements[5]) / (2 * px)
    eye.position.set(-0.65, 0.21, 1).setLength(dist)
    eye.position.y += 0.62
    eye.lookAt(0, 0.62, 0)
    hero.update(c, eye, 360)
  }
  const order = ['coupe', 'game', 'middle', 'far', 'traffic']
  const sizes = [585, 260, 125, 52]
  for (let j = 0; j < sizes.length; j++) {
    const n = sizes[j],
      y = [0, 370, 604, 758][j],
      h = [360, 224, 144, 88][j]
    for (let col = 0; col < 2; col++) {
      const name = order[j + col]
      project(n * (col ? 0.77 : 1.26))
      for (let i = 0; i < 1200 && hero.root.userData.lod !== name; i++)
        await new Promise((resolve) => setTimeout(resolve, 25))
      project(n)
      if (hero.root.userData.lod !== name) throw Error('tier ' + name)
      hero.root.traverseVisible((m) => {
        if (m.isMesh) m.material.envMapRotation.y = scene.environmentRotation.y
      })
      r.render(scene, eye)
      out.drawImage(r.domElement, 0, (360 - h) / 2, 716, h, col * 720, y, 716, h)
      out.fillStyle = 'white'
      out.font = '16px sans-serif'
      out.fillText(name + '  /  ' + n + ' px', col * 720 + 15, y + 25)
      results.push([n, name, r.info.render.triangles])
    }
  }
  window.finished = results
}
verify().catch((e) => {
  console.error(e)
  window.finished = false
})
