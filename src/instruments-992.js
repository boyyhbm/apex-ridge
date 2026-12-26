import * as T from 'three'
import { texture } from './car.js'

// 992: one recessed analogue instrument between two black display panels.
// All dimensions are estimates in metres. Only the small overlays change per tick.
const tau = Math.PI * 2
const sweep = (t) => Math.PI * (0.735 + 1.53 * t)
// Leave a 77-degree arc under the needle for the speed and gear readout.
// Both the indication and the printed scale use this angular calibration.
export const dialAngle = (t) => Math.PI * (0.787 + 1.426 * T.MathUtils.clamp(t, 0, 1))
export const dialLabelRadius = (mark) => (mark === 0 || mark === 9 ? 181 : 164)
const roadSpeed = (c) => Math.abs(Math.round(c.v * 3.6))
function face() {
  return texture(
    (g, w) => {
      const radius = w / 2
      g.translate(radius, radius)
      const ink = g.createRadialGradient(0, -95, 6, 0, 0, radius)
      ink.addColorStop(0, '#383d42')
      ink.addColorStop(0.79, '#15191c')
      ink.addColorStop(0.97, '#0c1016')
      ink.addColorStop(1, '#040509')
      g.fillStyle = ink
      g.fillRect(-radius, -radius, w, w)
      g.lineCap = 'round'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (let i = 0; i <= 90; i++) {
        const a = dialAngle(i / 90),
          x = Math.cos(a),
          y = Math.sin(a)
        const major = i % 10 === 0,
          mid = i % 5 === 0
        const inner = major ? 199 : mid ? 214 : 224
        g.strokeStyle = i >= 75 ? '#ff3e1a' : '#d7d1c5'
        g.lineWidth = major ? 6 : mid ? 3.5 : 1.75
        g.beginPath()
        g.moveTo(x * 235, y * 235)
        g.lineTo(x * inner, y * inner)
        g.stroke()
        if (major) {
          g.font = 'italic bold 46px Arial'
          g.fillStyle = i >= 80 ? '#ff683d' : '#fffdf3'
          g.fillText(String(i / 10), dialLabelRadius(i / 10) * x, dialLabelRadius(i / 10) * y)
        }
      }
      g.strokeStyle = '#ed3819'
      g.lineWidth = 10
      g.beginPath()
      g.arc(0, 0, 241, dialAngle(75 / 90), dialAngle(1))
      g.stroke()
      g.font = '17px Arial'
      g.fillStyle = '#cac6bf'
      g.fillText('1/min × 1000', 0, -86)
      g.font = 'italic bold 28px Arial'
      g.fillText('4S', 0, -49)
    },
    512,
    512,
  )
}
function screens() {
  return texture(
    (g, w, h) => {
      const gradient = g.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, '#070a0d')
      gradient.addColorStop(0.54, '#181c22')
      gradient.addColorStop(1, '#090d10')
      g.fillStyle = gradient
      g.fillRect(0, 0, w, h)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (const side of [-1, 1]) {
        for (const outer of [true, false]) {
          const r = outer ? 138 : 192
          const x = 1024 + side * (outer ? 853 : 484),
            y = outer ? 285 : 249
          const title = outer ? (side < 0 ? 'BRAKE' : 'LAP TIME') : side < 0 ? 'km/h' : 'FUEL'
          for (const [color, width, size] of [
            ['#020408', 12, r + 3],
            ['#959a9e', 5, r],
            ['#383f42', 3, r - 4],
          ]) {
            g.strokeStyle = color
            g.lineWidth = width
            g.beginPath()
            g.arc(x, y, size, 0, tau)
            g.stroke()
          }
          g.fillStyle = '#a5b1b8'
          g.font = '23px Arial'
          g.fillText(title, x, y - r * 0.41)
          if (outer) continue
          for (let i = 0; i <= 32; i++) {
            const a = sweep(i / 32),
              c = Math.cos(a),
              s = Math.sin(a)
            g.strokeStyle = '#e7e8e4'
            g.lineWidth = i % 4 ? 2 : 4
            g.beginPath()
            g.moveTo(x + c * (r - 8), y + s * (r - 8))
            g.lineTo(x + c * (r - (i % 4 ? 15 : 24)), y + s * (r - (i % 4 ? 15 : 24)))
            g.stroke()
            if (i % 4 === 0) {
              g.fillStyle = '#dadcd8'
              g.font = '21px Arial'
              const str = side < 0 ? i * 10 : i % 16 ? '' : ['0', '½', '1'][i / 16]
              g.fillText(str, x + c * (r - 47), y + s * (r - 47))
            }
          }
        }
      }
    },
    2048,
    512,
  )
}
// Two contoured outlines follow the falling shoulders of the gauge hood.
// Preserve atlas scale across the aperture. A rectangular housing protruded
// through the rolled cover at both ends when the driver looked downhill.
export function gaugeOutline() {
  const profile = new T.Shape()
  profile.moveTo(0, 0.069)
  profile.bezierCurveTo(0.074, 0.069, 0.175, 0.057, 0.206, 0.025)
  profile.bezierCurveTo(0.227, 0.005, 0.23, -0.032, 0.22, -0.052)
  profile.quadraticCurveTo(0.216, -0.059, 0.198, -0.059)
  profile.lineTo(-0.198, -0.059)
  profile.quadraticCurveTo(-0.216, -0.059, -0.22, -0.052)
  profile.bezierCurveTo(-0.23, -0.032, -0.227, 0.005, -0.206, 0.025)
  profile.bezierCurveTo(-0.175, 0.057, -0.074, 0.069, 0, 0.069)
  return profile
}
export function clusterPane() {
  const face = new T.ShapeGeometry(gaugeOutline(), 24)
  const { position: p, uv } = face.attributes
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.448, 0.5 + p.getY(i) / 0.112)
  return face
}
export function instruments992({ road, add, box, knob, black, steel, anodized }) {
  const y = -0.133,
    z = -0.575
  const bezel = steel.clone()
  bezel.roughness = 0.28
  bezel.color.setHex(0x9a9b97)
  // Mount the displays inside a continuous reveal behind the rim.
  const surround = new T.ExtrudeGeometry(gaugeOutline(), {
    depth: 0.043,
    bevelSegments: 4,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    curveSegments: 24,
  })
  add(road, surround, black, 0, y - 0.004, z - 0.061)
  const glass = clusterPane()
  const display = new T.MeshStandardMaterial({
    color: 0x23262b,
    emissive: 0xffffff,
    emissiveMap: screens(),
    emissiveIntensity: 0.64,
    roughness: 0.22,
  })
  display.emissiveMap.wrapS = display.emissiveMap.wrapT = T.ClampToEdgeWrapping
  add(road, glass, display, 0, y - 0.004, z - 0.012)
  const dial = new T.MeshStandardMaterial({
    color: 0x171719,
    emissive: 0xffffff,
    emissiveMap: face(),
    emissiveIntensity: 0.89,
    roughness: 0.43,
  })
  knob(road, black, 0, y, z - 0.009, 0.062, 0.015)
  for (const [r, t, offset, mat] of [
    [0.06, 0.0026, 0, anodized],
    [0.0578, 0.0016, 0.001, bezel],
    [0.055, 0.0018, 0.001, black],
  ]) {
    add(road, new T.TorusGeometry(r, t, 10, 80), mat, 0, y, z + offset)
  }
  add(road, new T.CircleGeometry(0.055, 80), dial, 0, y, z)
  const barrel = new T.CylinderGeometry(0.055, 0.055, 0.0068, 80, 1, true)
  add(road, barrel, anodized, 0, y, z + 0.0034, Math.PI / 2)
  add(road, new T.TorusGeometry(0.0558, 0.00088, 8, 80), bezel, 0, y, z + 0.0067)
  const lens = new T.MeshPhysicalMaterial({
    roughness: 0.125,
    color: 0x10161b,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.11,
  })
  add(road, new T.CircleGeometry(0.0549, 80), lens, 0, y, z + 0.007)
  const hand = new T.Group()
  hand.position.set(0, y, z + 0.003)
  road.add(hand)
  const red = new T.MeshBasicMaterial({ color: 0xff360f })
  const point = new T.Shape()
  point.moveTo(-0.012, -0.002)
  point.lineTo(0.051, -0.00075)
  point.lineTo(0.051, 0.00075)
  point.lineTo(-0.012, 0.002)
  point.closePath()
  add(hand, new T.ShapeGeometry(point), red)
  knob(road, anodized, 0, y, z + 0.004, 0.007, 0.002)
  knob(road, black, 0, y, z + 0.005, 0.0046, 0.002)
  // The speed and fuel scales are printed into the two LCDs. A short
  // radial cursor in front of each scale follows the continuous signal,
  // even when a rounded number in the central atlas has not changed.
  const markers = [-1, 1].map((side) => {
    const pivot = new T.Group()
    pivot.position.set(side * (484 / 2048) * 0.448, y - 0.004 + (7 / 512) * 0.112, z - 0.0105)
    road.add(pivot)
    add(pivot, new T.PlaneGeometry(0.0105, 0.0026), red, 0.0357)
    return pivot
  })
  const readout = texture(() => {}, 1024, 176)
  const selfLit = new T.MeshBasicMaterial({
    map: readout,
    color: 0xdfdfdf,
    transparent: true,
    depthWrite: false,
  })
  // Share one dynamic atlas and one draw across the four numeric displays.
  for (const index of [-2, 0, 1, 2]) {
    const x = index === 0 ? 0 : Math.sign(index) * (Math.abs(index) === 1 ? 0.106 : 0.187)
    const panel = new T.PlaneGeometry(index === 0 ? 0.05 : 0.045, index === 0 ? 0.026 : 0.025)
    const uv = panel.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setX(j, (index + 2 + uv.getX(j)) / 5)
    add(
      road,
      panel,
      selfLit,
      x,
      y + (index === 0 ? -0.021 : Math.abs(index) === 1 ? -0.004 : -0.011),
      z + (index === 0 ? 0.001 : -0.011),
    )
  }
  let last
  return (car, rpm, elapsed) => {
    hand.rotation.z = -dialAngle(rpm / 9000)
    markers[0].rotation.z = -sweep(T.MathUtils.clamp((Math.abs(car.v) * 3.6) / 320, 0, 1))
    markers[1].rotation.z = -sweep(T.MathUtils.clamp(car.fuel / 66, 0, 1))
    const speed = roadSpeed(car),
      gear = car.reverse ? 'R' : car.ratio
    const values = [
      Math.round(car.brake * 100) + '%',
      '',
      speed,
      Math.round(car.fuel) + ' L',
      Math.floor(elapsed / 60) + ':' + String(Math.floor(elapsed % 60)).padStart(2, '0'),
    ]
    const key = values.join('|') + gear
    if (last === key) return
    last = key
    const g = readout.image.getContext('2d')
    g.clearRect(0, 0, 1024, 176)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let i = 0; i < 5; i++) {
      const x = ((i + 0.5) * 1024) / 5
      g.fillStyle = '#e4e6e5'
      if (i !== 2) {
        g.font = '55px Arial'
        g.fillText(values[i], x, 86, 184)
        continue
      }
      g.font = 'bold 92px Arial'
      g.fillText(speed, x - 27, 74, 128)
      g.fillStyle = '#c9d0d5'
      g.font = '32px Arial'
      g.fillText('km/h', x - 27, 136)
      g.fillStyle = '#ff7940'
      g.font = 'bold 82px Arial'
      g.fillText(gear, x + 70, 79, 48)
    }
    readout.needsUpdate = true
  }
}
