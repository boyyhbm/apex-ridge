import { salons as hotelWings } from './salons.js'
import * as T from 'three'
import { pitCentre, structures, lookup } from './sector-map.js'
import { frame, runoff } from './race.js'
import { spaKerb, sectorApron, sectorPaving, outerBand } from './spa.js'

// The support lane is separated from gameplay by the outer rail. Its role
// on this stretch is visual. The existing active GP pits remain at start/finish.
const rail = (s, side) => 9.42 + runoff(s, side)
export function service(s) {
  // Smooth the actual constrained path. Interpolating the survey points
  // alone left a cusp wherever the lane met its minimum rail clearance.
  let weighted = 0,
    total = 0
  for (let dx = -28; dx <= 28; dx += 2) {
    const at = s + dx
    const weight = Math.exp(-0.5 * (dx / 10) ** 2)
    weighted += Math.max(rail(at, 1) + 3.1, lookup(pitCentre, at)) * weight
    total += weight
  }
  const fitted = weighted / total
  const limit = rail(s, 1) + 2.82
  const blend = Math.max(0, 0.68 - Math.abs(fitted - limit))
  return Math.max(fitted, limit) + (blend * blend) / (4 * 0.68)
}
export function sectorMaterials(a) {
  const mat = (color, map, roughness = 0.85) =>
    new T.MeshStandardMaterial({ color, map, roughness, side: T.DoubleSide })
  const asphalt = mat(0xffffff, a.asphalt_pit_laneDiffuse)
  asphalt.normalMap = a.asphalt_pit_lanenor_gl
  asphalt.normalScale.setScalar(0.32)
  asphalt.roughnessMap = a.asphalt_pit_laneRough
  asphalt.roughness = 1
  asphalt.color.setRGB(0.67, 0.81, 1.02)
  const concrete = mat(0xf4f3ef, a.concrete_wall_008_Diffuse)
  const verge = mat(0xffffff, a.aerial_grass_rockDiffuse)
  verge.color.setRGB(0.38, 0.78, 0.56)
  verge.normalMap = a.grass_groundnor_gl
  verge.normalScale.set(0.27, 0.27)
  verge.onBeforeCompile = (shader) => {
    shader.uniforms.leaves = { value: a.grass_groundDiffuse }
    shader.uniforms.trackSoil = { value: a.grass_path_2Diffuse }
    // Project in metres so the runoff shape cannot stretch the macro cover.
    // The scan's gravel shows through near the cut line, disappearing inland.
    shader.vertexShader =
      'varying vec2 grassPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n grassPoint=position.xz;',
      )
    shader.fragmentShader =
      'varying vec2 grassPoint; uniform sampler2D leaves, trackSoil;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec2 st=grassPoint;
        vec3 coarse=texture2D(map,st*.026).rgb;
        vec2 r=mat2(.8,-.6,.6,.8)*st;
        vec3 cover=texture2D(leaves,r*.102).rgb;
        vec3 leaf=texture2D(leaves,st*.38).rgb;
        vec3 sod=mix(leaf,cover,.62)*vec3(.335,.665,.37);
        float loam=smoothstep(.03,.135,coarse.b-.43*coarse.r+.33*cover.r);
        vec3 soil=texture2D(trackSoil,r*.26).rgb;
        float fringe=1.-smoothstep(.0,.11,abs(vMapUv.x-.032)+.12*coarse.b);
        float blade=.72+.48*smoothstep(.072,.18,coarse.g);
        diffuseColor.rgb=mix(sod*blade,soil*vec3(.56,.62,.48),.29*loam+fringe*.44);
        `,
      )
  }
  const plaster = mat(0xe4e1d8, a.plastered_wall_04Diffuse)
  plaster.normalMap = a.plastered_wall_04nor_gl
  plaster.normalScale.setScalar(0.37)
  plaster.roughnessMap = a.plastered_wall_04Rough
  plaster.roughness = 1
  const gravel = mat(0x8e876f, a.gravel_ground_01Diffuse)
  gravel.normalMap = a.gravel_ground_01nor_gl
  gravel.normalScale.setScalar(0.43)
  const brick = mat(0xab4240, a.concrete_wall_008_Diffuse)
  // Use world metres for wear, so the aggregate and scuff scale are
  // independent of the width of the variable runoff and the straight.
  brick.normalMap = a.painted_concretenor_gl
  brick.normalScale.set(0.27, 0.27)
  brick.onBeforeCompile = (shader) => {
    shader.uniforms.aggregate = { value: a.asphalt_02Diffuse }
    shader.uniforms.surfaceAgeMap = { value: a.aerial_asphalt_01_Diffuse }
    shader.vertexShader =
      'varying vec2 apronXZ;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      apronXZ=(modelMatrix*vec4(transformed,1.)).xz;
    `,
      )
    shader.fragmentShader =
      'varying vec2 apronXZ; uniform sampler2D aggregate,surfaceAgeMap;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       vec3 grain=texture2D(aggregate,apronXZ*.26).rgb;
       float aged=texture2D(surfaceAgeMap,apronXZ*.048).r;
       float foot=texture2D(aggregate,apronXZ*.073).g;
       float pores=smoothstep(.04,.18,grain.g);
       float wear=clamp(.24*(1.-pores)+.11*(1.-smoothstep(.064,.19,foot)),0.,.53);
       diffuseColor.rgb*=clamp(.54+2.35*aged+.94*grain.g,.5,1.52);
       diffuseColor.rgb=mix(diffuseColor.rgb,grain*.54,wear);
       `,
      )
  }
  const border = mat(0xdfded4, null)
  border.normalMap = a.painted_concretenor_gl
  border.normalScale.setScalar(0.23)
  const fence = mat(0x858889, a.mesh, 0.52)
  Object.assign(fence, {
    metalness: 0.27,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    forceSinglePass: true,
  })
  // At distance each pixel represents many wire diamonds. Filter using
  // coverage and avoid black premultiplied borders in successive mip levels.
  fence.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
  vec4 sampleWire=texture2D(map,vMapUv);
  diffuseColor.a*=sampleWire.a;
  diffuseColor.rgb*=mix(vec3(.39),sampleWire.rgb,smoothstep(.35,.8,sampleWire.a));`,
    )
  }
  return { asphalt, concrete, verge, border, brick, fence, plaster, gravel }
}
export function shoulders(strip, side, m, curb, profile, start) {
  const lane = (mat, a, b, h = 0, repeat = 5, across = 1) =>
    strip(
      mat,
      (s) => [
        [side * a(s), h],
        [side * b(s), h],
      ],
      repeat,
      across,
    )
  const edge = (s) => rail(s, side)
  strip(
    curb,
    (s) => [[6.18 * side, 0], ...profile.map(([x, h]) => [side * x, h * spaKerb(s, side)])],
    6.5,
    1,
    false,
    m.asphalt,
  )
  // Longitudinal bands have a physical width, independent of the radius of
  // the corner. Keep road paint away from grass and expansion joints.
  const apron = (s) => sectorApron(s, side)
  lane(m.asphalt, () => 7.28, apron, -0.002, 4)
  const escape = sectorPaving(start, side)
  if (escape) {
    const inner = (s) => apron(s) + 0.35 * (edge(s) - apron(s))
    const outer = (s) => outerBand(s, side, edge(s))
    lane(m.brick, apron, inner, -0.004, 4, 2)
    lane(m.asphalt, inner, outer, -0.004, 4, 2)
    if (start >= 960 && side < 0) lane(m.gravel, outer, edge, -0.004, 4, 1.8)
    else lane(m.brick, outer, edge, -0.004, 4, 1.8)
    lane(m.border, inner, (s) => inner(s) + 0.105, 0.004)
  } else lane(m.verge, apron, edge, -0.01, 6, side < 0 ? 2.3 : 1)
  if (side === 1) {
    const extent = (s) => Math.min(1, (s - 640) / 26, (1280 - s) / 30)
    const inside = (s) => service(s) - extent(s) * 2
    const outside = (s) => service(s) + extent(s) * 2
    lane(m.verge, (s) => edge(s) - 0.06, inside, -0.04, 5, 1.6)
    lane(m.asphalt, inside, outside, -0.04, 5)
    // The distant DTM can lie well below the edge of the service road.
    // Close the fill all the way to the foot of the embankment.
    strip(
      m.verge,
      (s) => [
        [outside(s), -0.05],
        [outside(s) + 2, -0.44],
        [outside(s) + 8, -3.22],
        [outside(s) + 19, -13.6],
      ],
      7,
      3,
    )
    strip(
      m.concrete,
      (s) => [
        [outside(s) + 0.19, -0.16],
        [outside(s) + 0.19, -3.3],
      ],
      4,
    )
    for (const k of [-1, 1])
      lane(
        m.border,
        (s) => service(s) + k * extent(s) * 1.75,
        (s) => service(s) + k * extent(s) * 1.86,
        -0.034,
      )
    strip(
      m.concrete,
      (s) => [
        [outside(s), -0.25],
        [outside(s), 0.52 * extent(s)],
        [outside(s) + 0.23, 0.52 * extent(s)],
        [outside(s) + 0.23, -0.25],
      ],
      3,
    )
  }
}
export function landmarks(item, emit, m, ad, audience, gallery) {
  const metal = (color, r = 0.56, met = 0.36) =>
    new T.MeshStandardMaterial({ color, roughness: r, metalness: met })
  const iron = metal(0x32383c),
    aluminium = metal(0x949692),
    porcelain = metal(0xdddcd4, 0.63, 0.1)
  const glazing = metal(0x344653, 0.145, 0.22),
    felt = metal(0x23272b, 0.78, 0),
    doors = metal(0x575958)
  const workLight = metal(0xece7d7, 0.43, 0.09)
  const lobby = metal(0x5d6260, 0.19, 0.3)
  const toolChest = metal(0x952315, 0.42, 0.29)
  const inner = metal(0x393834, 0.78, 0)
  const interiorWalls = metal(0x74746b, 0.83, 0)
  m.illuminate = (race) => {
    workLight.emissive.setRGB(1, 0.89, 0.73).multiplyScalar(race.sunset ? 3.7 : 1.55)
    lobby.emissive.setRGB(1, 0.62, 0.31).multiplyScalar(race.sunset ? 0.45 : 0.06)
    interiorWalls.emissive.setRGB(0.083, 0.068, 0.047)
  }
  const { endurance, raidillon, salons } = structures
  // Components in local plan coordinates. Endurance is on a stepped slab,
  // so only the foundations follow the grade, each garage bay stays level.
  function bay(s, base, yaw, level = 0) {
    const f = frame(s),
      p = f.at(base, level)
    const orientation = yaw ?? f.yaw
    const lateral = new T.Vector3(Math.cos(orientation), 0, -Math.sin(orientation))
    const forward = new T.Vector3(-Math.sin(orientation), 0, -Math.cos(orientation))
    return (key, material, x, y, z, w, h, d, shade = 1, tilt = 0, flat = false) => {
      const pt = p.clone().addScaledVector(lateral, x).addScaledVector(forward, z)
      pt.y += y
      item(
        'ea' + key,
        material,
        pt,
        [w, h, d],
        orientation + (flat ? (-Math.sign(base) * Math.PI) / 2 : 0),
        flat,
        shade,
        0,
        tilt,
      )
    }
  }
  for (let s = endurance[0] + 3; s < endurance[1]; s += 6) {
    const box = bay(s, endurance[2])
    const bayIndex = (s - endurance[0] - 3) / 6
    const opened = [1, 3, 4, 8].includes(bayIndex % 11)
    // An open bay has a continuous floor, recessed shutter, jambs and a
    // rear wall. Break up the interior with paired service cabinets.
    if (opened) {
      box('floor', m.concrete, 5, -0.4, 0, 10, 0.89, 6.12, 0.73)
      box('rearWall', inner, 9.78, 1.58, 0, 0.32, 3.24, 6.1)
      for (const side of [-1, 1]) {
        box('return', interiorWalls, 4.9, 1.58, side * 2.88, 9.87, 3.23, 0.19)
        box('bench', iron, 4.72, 0.51, side * 2.39, 4.1, 0.94, 0.78)
        box('counter', aluminium, 4.72, 0.994, side * 2.37, 4.16, 0.045, 0.87)
        box('chest', toolChest, 1.69, 0.55, side * 2.24, 1.1, 0.89, 0.71)
        for (let i = 0; i < 5; i++)
          box('drawer', iron, 1.13, 0.24 + 0.14 * i, side * 2.24, 0.037, 0.036, 0.65)
        for (let i = 0; i < 3; i++)
          box('tube', workLight, 1.45 + 3.1 * i, 3.14, side * 1.41, 2.38, 0.054, 0.106)
      }
      box('roller', doors, 0.09, 2.98, 0, 0.43, 0.48, 5.75)
    } else {
      box('pad', m.concrete, 5, 1.06, 0, 10, 3.98, 6.11, 0.84)
      box('door', doors, -0.055, 1.59, 0, 0.13, 3.18, 5.7, 0.36 + 0.19 * Math.sin(s * 0.37))
      for (let j = 0; j < 8; j++) box('joint', iron, -0.125, 0.36 + j * 0.36, 0, 0.04, 0.038, 5.63)
    }
    const offset = -0.49
    box('soffit', iron, offset, 3.12, 0, 0.32, 0.16, 3.42)
    box('tube', workLight, offset - 0.15, 3.052, 0, 0.125, 0.095, 3.3)
    const corner = bayIndex % 7
    if (corner === 1 || corner === 2 || corner === 5) {
      for (const z of [-2.35, -1.15, 0.05, 1.25, 2.45])
        box('lobby', lobby, -0.194, 5.37, z, 0.02, 1.14, 1.084)
    }
    box('column', m.plaster, -0.22, 1.76, -2.84, 0.5, 3.64, 0.36)
    box('roof', aluminium, 4, 3.41, 0, 12.6, 0.38, 6.09)
    box('deck', iron, 4, 5.16, 0, 8.11, 3.19, 6.08)
    box('glass', glazing, -0.09, 5.16, 0, 0.18, 2.52, 5.96, 0.79 + 0.2 * Math.cos(s))
    for (let j = 0; j < 5; j++) box('mullion', aluminium, -0.21, 5.12, -2.95 + j * 1.2, 0.09, 2.7, 0.069)
    box('eave', felt, 3.6, 6.69, 0, 11, 0.34, 6.17)
    box('facing', aluminium, -1.89, 6.71, 0, 0.15, 0.44, 6.14)
    for (let j = 0; j < 3; j++) box('bar', aluminium, -1.99, 3.83 + j * 0.4, 0, 0.058, 0.052, 6.09)
    box('column', m.plaster, -1.99, 5, 2.8, 0.12, 3, 0.12)
    box('channel', iron, -2.16, 3.54, 0, 0.19, 0.39, 6.1)
    box('coping', felt, -1.89, 6.98, 0, 0.21, 0.13, 6.16)
    box('band', aluminium, -0.236, 4.76, 0, 0.116, 0.11, 6)
    box('strut', iron, -1.79, 5.04, -2.91, 0.16, 3.45, 0.16, 0.71, 0.12)
    box('joint', iron, -0.29, 1.46, 2.38, 0.12, 2.93, 0.16)
    if (s % 24 === 19) {
      box('cabinet', doors, 2.56, 7.36, 0, 2.84, 0.93, 2.65)
      box('flue', iron, 1.13, 7.36, 0, 0.06, 0.75, 2.35)
      box('mast', iron, -0.14, 8.73, 2.55, 0.069, 4.53, 0.069)
    }
    if (s % 18 === 13) {
      box('mount', iron, -2.62, 3.54, 0, 0.68, 0.34, 4.6)
      box('backing', felt, -2.98, 3.54, 0, 0.09, 0.91, 5.34)
      box('ad', ad, -3.04, 3.54, 0, 5.28, 0.88, 1, 1, 0, true)
    }
  }
  emit()
  // Staggered gabled hotel and the lower hospitality gallery by the river.
  const g = bay(salons[0] + 9, salons[2], frame(851).yaw)
  const slate = metal(0x303437, 0.78, 0.13)
  const windows = metal(0x182529, 0.18, 0.04)
  hotelWings(g, m.plaster, iron, felt, aluminium, windows, slate, m.brick)
  emit()
  // One long straight sightline from the opposite bank, rather than a
  // sequence of stands following the curvature of the track.
  const [s0, s1, x0, x1] = raidillon
  const a = frame(s0).at(-x0),
    b = frame(s1).at(-x1),
    delta = b.clone().sub(a)
  const length = Math.hypot(delta.x, delta.z),
    yaw = Math.atan2(-delta.x, -delta.z)
  const box = bay(s0, -x0, yaw, gallery?.base ?? 5.9)
  const width = length / 18
  const panes = gallery ? glazing.clone() : glazing
  if (gallery) {
    // The recess shelters the upper glazing from the sky.
    panes.envMapIntensity = 0.36
    panes.color.setHex(0x283536)
  }
  // A continuous foundation below the terrace. Stagger the retaining
  // wall, precast joints and access portals against the grade.
  for (let j = 0; j < 9; j++) {
    box('returnPier', aluminium, -1 - 2 * j, -0.22, 0.01, 0.12, 8.5, 0.18, 0.58)
    box('slot', iron, -1 - 2 * j, 2.06, -0.11, 1.56, 1.11, 0.25)
    for (let k = 0; k < 4; k++) box('blade', felt, -1 - 2 * j, 1.67 + 0.26 * k, -0.255, 1.54, 0.12, 0.08)
  }
  for (let i = 0; i < 18; i++) {
    const z = (i + 0.5) * width
    box('plinth', m.concrete, -9, -1, z, 18, 10, width + 0.03, 0.8)
    box('foot', m.concrete, -9, -8.8, z, 17.92, 5.75, width + 0.04, 0.52)
    if (!gallery) {
      box('doorway', felt, 0.08, -1.69, z, 0.23, 4.24, width - 0.68)
      box('windowSill', iron, 0.37, 1.22, z, 0.42, 0.23, width)
      box('stud', aluminium, 0.28, -1.75, z - width * 0.5, 0.34, 5.1, 0.23)
    } else {
      if (i % 3 === 0) box('stanchion', aluminium, 0.14, 11, z - width * 0.5, 0.18, 13.5, 0.19, 0.56)
      box('lintel', porcelain, 0.44, 3.8, z, 0.85, 0.19, width)
      box('fin', aluminium, 0.52, 2.45, z, 0.52, 2.5, 0.1, 0.49)
      box('facadeSeal', iron, 0.35, 3.32, z, 0.095, 0.061, width)
    }
    if (gallery ? [1, 5, 9, 14].includes(i) : i % 4 !== 3)
      box('ad', ad, gallery ? 0.52 : 0.39, -0.06, z, width - 0.22, 1.7, 1, 0.95, 0, true)
    if (gallery) {
      for (let k = 0; k < 6; k++) {
        const d = z + width * ((k + 0.5) / 6 - 0.5)
        box(
          'windows',
          panes,
          0.13,
          2.53,
          d,
          0.28,
          2.36,
          width / 6 - 0.02,
          0.38 + 0.24 * Math.cos(k * 11 + i * 2),
        )
      }
    } else box('windows', glazing, 0.13, 2.53, z, 0.28, 2.36, width)
    for (let k = 0; k < 6; k++)
      box('frame', porcelain, 0.32, 2.53, z + width * (k / 6 - 0.5), 0.11, 2.6, 0.105)
    box('lip', porcelain, 0.24, 4, z, 0.91, 0.62, width + 0.1)
    for (let k = 0; k < 21; k++) {
      const occupied = Math.sin(i * 28 + k * 1.04) + Math.cos(k * 0.72 - i * 56) > -0.68
      if (occupied && audience)
        box(
          'audience',
          audience,
          -0.93 - 0.82 * k,
          4.94 + 0.432 * k,
          z,
          width - 1.04,
          1.08,
          1,
          0.53 - 0.012 * k,
          0,
          true,
        )
      if (k % 3 === 0)
        box('railpost', aluminium, -1 - 0.82 * k, 4.74 + 0.432 * k, z - width * 0.5, 0.055, 0.92, 0.055)
      box('steps', m.concrete, -1 - 0.82 * k, 4.15 + 0.216 * k, z, 0.84, 0.35 + 0.432 * k, width + 0.03, 0.29)
      box(
        'seat',
        porcelain,
        -1.1 - 0.82 * k,
        4.55 + 0.432 * k,
        z,
        0.46,
        0.44,
        width - 0.92,
        (gallery ? 0.205 - 0.007 * k : 0.36) + (gallery ? 0.028 : 0.08) * Math.sin(k * 21 + i * 14),
      )
    }
    box('back', felt, -18.62, 10.05, z, 0.42, 13.21, width + 0.13, 0.45)
    box('brow', iron, 0.64, 4.19, z, 0.39, 0.39, width + 0.08)
    box('piles', iron, 0.29, 1.04, z - width / 2, 0.6, 6, 0.41)
    box('vault', iron, -5, -3.49, z, 10.08, 4, width + 0.07)
    box('balustrade', iron, 0.35, 5.27, z, 0.081, 0.067, width + 0.03)
    for (let k = 0; k < 5; k++)
      box('baluster', iron, 0.35, 4.83, z - width * 0.5 + (width * k) / 5, 0.064, 0.89, 0.06)
    box('spine', iron, -17.9, 10, z, 0.72, 13.36, 0.63)
    box('ceiling', felt, -8, 17.51, z, 22, 0.58, width + 0.1, 1, 0.066)
    box('fascia', porcelain, 3, 18.2, z, 0.24, 0.84, width + 0.1)
    box('beam', aluminium, -7.43, 16.93, z, 20.54, 0.56, 0.25, 0.23, 0.07)
    box('brace', aluminium, -12.1, 15, z, 12, 0.33, 0.31, 0.26, 0.31)
    box('light', porcelain, 1, gallery ? 17.08 : 17.55, z, 1.41, 0.2, gallery ? 2.62 : 3.72)
    box('banister', aluminium, -8.9, 9.37, z - width * 0.5, 18.5, 0.085, 0.075, 0.85, -0.485)
  }
  emit()
}
