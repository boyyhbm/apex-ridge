// Adapted offsets, © OpenStreetMap contributors, ODbL 1.0. See licenses/circuits.txt.
// Station and absolute distance to the left barrier in metres. The positions
// near each end blend into the unchanged circuit and include safety clearance.
export const leftEdge = [
  [640, 11.4],
  [712, 24.5],
  [916, 19],
  [928, 16.4],
  [965, 31.2],
  [994, 31.7],
  [1040, 30.7],
  [1061, 29.6],
  [1090, 35.6],
  [1206, 28.4],
  [1235, 21.7],
  [1264, 17.2],
  [1300, 13.6],
]
// Support pit exit, approximately 4 m wide. Keep behind the active wall.
export const pitCentre = [
  [640, 9],
  [859, 7.5],
  [900, 8.1],
  [944, 16.8],
  [988, 23],
  [1038, 16.9],
  [1081, 11.1],
  [1107, 10.7],
  [1139, 16.8],
  [1171, 23.8],
  [1276, 23.4],
]
export const structures = {
  endurance: [640, 844, 18.5],
  raidillon: [1058, 1200, 41.3, 34.8],
  salons: [884, 918, 29],
}
export function lookup(pts, s) {
  let [a, x] = pts[0]
  if (s <= a) return x
  for (let j = 1; j < pts.length; j++) {
    const [b, y] = pts[j]
    if (s <= b) return x + ((y - x) * (s - a)) / (b - a)
    a = b
    x = y
  }
  return x
}
