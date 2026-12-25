import { rpm } from './dynamics.js'
import { models } from './models.js'
import { activeTrack } from './race.js'

const inputFields = [
  'rawSteer',
  'rawGas',
  'rawBrake',
  'steer',
  'device',
  'dt',
  'frameMs',
  'inputCpuMs',
  'eventAgeMs',
  'torqueEstimateNm',
  'monitorNm',
]
const headers = [
  'time_s',
  'lap',
  'distance_m',
  'offset_m',
  'speed_kmh',
  'gear',
  'rpm',
  'power_kw',
  'throttle',
  'brake',
  'steering_deg',
  'longitudinal_g',
  'lateral_g',
  'yaw_deg_s',
  'water',
  'abs',
  'tc',
  'fuel_l',
  'coolant_c',
  ...['fl', 'fr', 'rl', 'rr'].flatMap((id) =>
    [
      'load_n',
      'slip_deg',
      'tyre_c',
      'wear_pct',
      'brake_c',
      'grip_used_pct',
      'rim_speed_kmh',
      'long_slip_pct',
    ].map((field) => id + '_' + field),
  ),
  'damage_front_pct',
  'damage_rear_pct',
  'damage_left_pct',
  'damage_right_pct',
  'damage_engine_pct',
  'damage_suspension_pct',
  'vertical_load_g',
  ...['fl', 'fr', 'rl', 'rr'].flatMap((id) =>
    ['travel_mm', 'damper_m_s', 'road_mm', 'fx_n', 'fy_n', 'abs_pressure_pct', 'tc_torque_pct'].map(
      (field) => id + '_' + field,
    ),
  ),
  ...inputFields,
  'road_angle_deg',
  'brake_force_n',
  'esc',
]
const deg = 180 / Math.PI
const pct = (n) => Math.round(n * 100)
const steering = (c) => c.delta * models[c.model].lock * deg
const zones = ['nose', 'tail', 'left', 'right', 'engine', 'suspension']
export function sample(race) {
  const c = race.me
  return [
    race.time,
    c.lap,
    c.s,
    c.x,
    c.v * 3.6,
    c.reverse ? -1 : c.ratio,
    rpm(c),
    c.power / 1000,
    c.gas,
    c.brake,
    steering(c),
    c.ax / 9.81,
    c.ay / 9.81,
    c.omega * deg,
    c.wet,
    +c.absActive,
    +c.tcActive,
    c.fuel,
    c.coolant,
    ...c.wheels.flatMap((w) => [
      w.load,
      w.slip * deg,
      w.temp,
      w.wear * 100,
      w.brakeTemp,
      w.utilization * 100,
      w.rimSpeed * 3.6,
      w.slipRatio * 100,
    ]),
    ...zones.map((k) => (c.damageEnabled ? 100 * c.damage[k] : 0)),
    c.verticalG,
    ...c.wheels.flatMap((w) => [
      1000 * w.compression,
      w.damper,
      1000 * w.road,
      w.fx,
      w.fy,
      w.absScale * 100,
      w.traction * 100,
    ]),
    ...inputFields.map((k) => race.inputs?.[k] ?? 0),
    c.delta * deg,
    c.wheels.reduce((f, w) => f + (w.brakeN || 0), 0),
    +!!c.escActive,
  ]
}
export function csv(rows) {
  return [headers.join(','), ...rows.map((row) => row.map((n) => +n.toFixed(4)).join(','))].join('\r\n')
}
export function logger() {
  const rows = []
  let next = 0
  return {
    rows,
    tick(race) {
      if (race.time + 1e-8 < next) return
      rows.push(sample(race))
      next = (Math.floor((race.time + 0.00001) * 10) + 1) / 10
    },
    download() {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' }))
      a.download = 'Apex-' + activeTrack.id + '-' + Date.now() + '.csv'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    },
  }
}

const white = '#fbfcff',
  muted = '#b9c5d3',
  red = '#ff5a47',
  amber = '#ffbd48',
  green = '#46ecaf',
  cold = '#7dc6ff'
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(2)
function painter(canvas) {
  const g = canvas.getContext('2d')
  g.scale(2, 2)
  const rect = (x, y, w, h, color) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  const label = (x, y, v, color = white, size = 12, right = false) => {
    g.fillStyle = color
    g.font = '800 ' + size + 'px Inter, Arial'
    g.textAlign = right ? 'right' : 'left'
    g.fillText(v, x, y)
  }
  const stroke = (color, width = 1) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  const rule = (y) => rect(0, y, 240, 1, '#ffffff25')
  function arc(x, y, r, color, fill = false) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    if (fill) {
      g.fillStyle = color
      g.fill()
    } else stroke(color)
  }
  function title(name, value) {
    g.clearRect(0, 0, 240, canvas.height / 2)
    rect(0, 4, 3, 11, red)
    label(10, 14, name, white, 11)
    label(240, 14, value, muted, 10, true)
    rule(24)
  }
  return { g, label, rect, stroke, arc, title, rule }
}
function signals(p, c, rows, prefs) {
  const { g, label, rect, arc, title, stroke, rule } = p
  title('ТЕЛЕМЕТРИЯ', Math.round(rpm(c)) + ' об/мин')
  label(0, 44, Math.round(c.v * 3.6) + ' км/ч', white, 14)
  label(142, 44, Math.round(c.power / 1000) + ' кВт', muted, 11, true)
  label(240, 44, 'Руль  ' + Math.round(steering(c)) + '°', white, 11, true)
  const left = 0,
    top = 58,
    width = 143,
    height = 50
  rect(left, top, width, height, '#0006')
  for (let j = 0; j <= 5; j++) rect((width * j) / 5, top, 1, height, '#ffffff29')
  rect(0, top + height / 2, width, 1, '#ffffff23')
  for (const [field, color] of [
    [8, green],
    [9, red],
  ]) {
    g.beginPath()
    for (let j = Math.max(0, rows.length - 51); j < rows.length; j++) {
      const row = rows[j]
      const x = width * (1 - (rows.at(-1)[0] - row[0]) / 5)
      if (x >= 0) g.lineTo(x, top + height - 2 - row[field] * (height - 4))
    }
    stroke(color, 2)
  }
  label(0, 127, 'Газ ' + pct(c.gas) + '%', green, 11)
  label(143, 127, 'Тормоз ' + pct(c.brake) + '%', red, 11, true)
  const x = 201,
    y = 89
  arc(x, y, 34, '#c7ccd885')
  arc(x, y, 17, '#c7ccd853')
  rect(x - 34, y, 68, 1, '#ffffff47')
  rect(x, y - 34, 1, 68, '#ffffff47')
  const scale = 33 / Math.max(19.62, Math.hypot(c.ax, c.ay))
  arc(x + c.ay * scale, y - c.ax * scale, 4, amber, true)
  label(x + 12, y + 27, '2g', muted, 9)
  rule(139)
  label(0, 158, 'Прод. ' + signed(c.ax / 9.81) + ' g', white, 11)
  label(240, 158, 'Бок. ' + signed(c.ay / 9.81) + ' g', white, 11, true)
  label(0, 178, 'ABS', prefs.abs ? (c.absActive ? amber : green) : muted, 10)
  label(36, 178, 'TC', prefs.tc ? (c.tcActive ? amber : green) : muted, 10)
  label(240, 178, 'Рыскание  ' + Math.round(c.omega * deg) + '°/с', muted, 10, true)
}
function status(p, c) {
  const { label, rect, rule, title } = p
  title('СОСТОЯНИЕ', c.fuel.toFixed(1) + ' л  /  ' + Math.round(c.coolant) + ' °C')
  label(0, 43, 'КОЛЕСО', muted, 9)
  label(100, 43, 'ШИНА', muted, 9, true)
  label(165, 43, 'ИЗНОС', muted, 9, true)
  label(240, 43, 'ТОРМОЗ', muted, 9, true)
  c.wheels.forEach((w, i) => {
    const y = 65 + 22 * i
    const color = w.temp < 68 ? cold : w.temp > 114 ? red : w.temp > 100 ? amber : green
    rect(0, y - 10, 4, 11, color)
    label(12, y, ['ПЛ', 'ПП', 'ЗЛ', 'ЗП'][i], white, 11)
    label(100, y, Math.round(w.temp) + ' °C', color, 12, true)
    label(165, y, (100 * w.wear).toFixed(1) + '%', w.wear > 0.7 ? red : white, 12, true)
    label(
      240,
      y,
      Math.round(w.brakeTemp) + ' °C',
      w.brakeTemp > 665 ? red : w.brakeTemp > 540 ? amber : white,
      12,
      true,
    )
  })
  rule(143)
  label(0, 162, 'Топливо', muted, 11)
  label(240, 162, 'Охлаждение', muted, 11, true)
  rect(0, 170, 109, 4, '#ffffff30')
  rect(0, 170, (109 * c.fuel) / 66, 4, c.fuel < 8 ? red : green)
  rect(130, 170, 110, 4, '#ffffff30')
  rect(130, 170, 110 * Math.min(1, c.coolant / 130), 4, c.coolant > 106 ? red : cold)
}
function damage(p, c) {
  const { label, rect, title } = p
  const max = Math.max(...zones.map((k) => c.damage[k]))
  title('ПОВРЕЖДЕНИЯ', max > 0.004 ? 'Макс. ' + pct(max) + '%' : 'Без повреждений')
  const names = ['Перед', 'Зад', 'Левый борт', 'Правый борт', 'Двигатель', 'Подвеска']
  zones.forEach((k, i) => {
    const n = c.damage[k],
      x = (i % 2) * 126,
      y = 43 + 26 * Math.floor(i / 2)
    label(x, y, names[i], muted, 10)
    label(x + 114, y, pct(n) + '%', n > 0.38 ? red : n > 0.004 ? amber : white, 11, true)
    rect(x, y + 5, 114, 3, '#ffffff24')
    rect(x, y + 5, n * 114, 3, n > 0.38 ? red : amber)
  })
}
export function instruments() {
  const get = (id) => document.getElementById(id)
  const graphs = ['telemetryView', 'statusView', 'damageView'].map((id) => painter(get(id)))
  let last = -1
  return (race, prefs, history) => {
    const c = race.me
    const showDamage = prefs.damage && (prefs.condition || zones.some((k) => c.damage[k] > 0.004))
    get('telemetryView').hidden = !prefs.telemetry
    get('statusView').hidden = !prefs.condition
    get('damageView').hidden = !showDamage
    if (race.time >= last && race.time - last < 0.049 && race.time !== 0) return
    last = race.time
    if (prefs.telemetry) signals(graphs[0], c, history.rows, prefs)
    if (prefs.condition) status(graphs[1], c)
    if (showDamage) damage(graphs[2], c)
  }
}
