import { PI, grade, path, placement, gradeY, terrain, cos, sin } from './site.js'
// [name, car station, eye, aim, horizontal focal length, shutter open]
function local(s, forward, up, right) {
  const { a, p } = placement(s)
  return [p[0] + forward * cos(a) - right * sin(a), p[1] + up, p[2] + forward * sin(a) + right * cos(a)]
}
export const views = [
  ['Бокс 04', 0, [2.35, 1.12, 4.76], [0, 0.91, 0.1], 28, false],
  ['Из ворот', 0, [3.07, 1.6, -0.53], [24, 1.46, 0], 21, true],
  ['Выезд', 7, [13.8, 1.23, 5.4], [5.3, 1.17, 0.23], 32, true],
  ['Солнце', 63, local(63, 5.91, 1.01, 4.54), local(63, 0, 0.81, 0.07), 42, true],
  ['Тень у леса', 206, local(206, 6.15, 1.52, -4.23), local(206, 0, 0.72, 0), 41, true],
  ['Полотно', 67, path(71, -1.7, 0.26), path(72, -2, 0.013), 38, true],
  ['Поребрик', 130, path(122, 5.32, 0.68), path(128, 6.46, 0.11), 32, true],
  ['Стальной барьер', 104, path(113, -8.65, 1.37), path(122, -10.03, 0.86), 33, true],
  ['Подлесок', 93, path(158, -11.8, 2.1), path(163, -18, 5.35), 26, true],
  ['Склон', 152, path(135, 6, 3.8), path(135, -27, 8.64), 27, true],
  ['Долина', 105, [-35, 44, 38], [69, 10, 12], 23, true],
  ['50 м', 135, path(130, 26, 50), path(128, -10, 0), 26, true],
  ['Место водителя', 87, local(87, 0.052, 1.026, -0.36), local(87, 13, 1.1, 0.24), 19, true],
  ['Преследование', 81, local(81, -6.76, 2.38, 0), local(81, 1.72, 0.87, 0), 30, true],
  ['Поворот', 140, path(121, 8.28, 1.46), path(140, 0, 0.83), 64, true],
  ['Обратно к боксу', 13, [22, 3.27, -9.6], [7, 1.24, 1.22], 32, true],
].map(([label, s, eye, aim, mm, open], i) => ({
  label,
  s,
  eye,
  aim,
  mm,
  open,
  reverse: i === 15,
  origin: path(s),
  yaw: (i === 15 ? 0 : PI) - placement(s).a,
  slope: (i === 15 ? -1 : 1) * Math.atan(grade(s)),
}))
