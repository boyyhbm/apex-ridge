import * as T from 'three'
import { frame, runoff, activeTrack } from './race.js'
import { PIT, width, approach } from './pit.js'
import { texture } from './car.js'

// Service road follows the circuit elevation through the start/finish seam.
// Keep equipment and markings in batches. Only the stop board changes per frame.
export function garages(scene, assets, item, emit, standard, white, black, red, banner) {
  const asphalt = standard(0xe4e6eb, {
    map: assets.pitlane,
    normalMap: assets.pitlane_nor_gl,
    normalScale: new T.Vector2(0.47, 0.47),
    roughness: 0.89,
  })
  const concrete = standard(0xffffff, {
    map: assets.concrete_wall_008_Diffuse,
    normalMap: assets.concrete_wall_008_nor_gl,
    normalScale: new T.Vector2(2.1, 2.1),
    roughness: 0.86,
  })
  // Formwork seams, rust streaks, and road grime along the foot of the wall.
  const facing = standard(0xffffff, {
    map: assets.concrete_wall_008_Diffuse,
    normalMap: assets.concrete_wall_008_nor_gl,
    normalScale: new T.Vector2(2.1, 2.1),
    roughness: 0.82,
  })
  facing.onBeforeCompile = (shader) => {
    shader.uniforms.pitting = { value: assets.asphalt_02Diffuse }
    shader.fragmentShader =
      'uniform sampler2D pitting;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 wallUV=vNormalMapUv;
    float seam=abs(fract(wallUV.x)-.5);
    float stains=texture2D(pitting,wallUV*vec2(3.2,.23)).r;
    float pores=texture2D(pitting,wallUV*vec2(2.4,.74)).g;
    float bolts=length((fract(wallUV*vec2(2.,2.))-.5)*vec2(4.,1.));
    diffuseColor.rgb=max(vec3(.09),1.84*diffuseColor.rgb-vec3(.113,.091,.068));
    diffuseColor.rgb*=.65+.98*clamp(stains+pores,.02,.7);
    diffuseColor.rgb*=.41+.59*smoothstep(.002,.006,seam);
    diffuseColor.rgb*=.43+.57*smoothstep(.025,.056,bolts);
    diffuseColor.rgb*=.34+.66*smoothstep(.02,.38,wallUV.y+.16*stains);
  `,
      )
  }
  asphalt.onBeforeCompile = (shader) => {
    shader.uniforms.sand = { value: assets.asphalt_02Diffuse }
    shader.fragmentShader =
      'uniform sampler2D sand;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    vec2 p=vMapUv*4.;
    float aggregate=texture2D(sand,p*vec2(.5,.32)).r;
    float skid=abs(abs(p.x-5.22-.08*sin(p.y*.28))-.82);
    float scuff=texture2D(sand,p*vec2(.25,.054)).r;
    diffuseColor.rgb*=.84+.92*aggregate+scuff*.62;
    diffuseColor.rgb*=1.-.33*(1.-smoothstep(.085,.42,skid))*(.36+scuff);
    diffuseColor.rgb*=.56+.44*smoothstep(0.,1.2,abs(p.x-2.25));
  `,
      )
  }
  const blue = standard(0x235296, { roughness: 0.83 })
  const yellow = standard(0xffbf2c, { roughness: 0.64 })
  const trim = standard(0x646b73, { metalness: 0.6, roughness: 0.46 })
  const glass = standard(0x273342, { metalness: 0.69, roughness: 0.098 })
  const light = new T.MeshBasicMaterial({ color: new T.Color(1.7, 1.9, 2.1) })
  const outer = (s) => {
    const x = 9.42 + runoff(s, 1)
    return x + (18 - x) * width(s)
  }
  function strip(mat, start, end, path, tile = 4) {
    const pos = [],
      uv = [],
      index = []
    for (let s = start; s <= end; s++) {
      const f = frame(s),
        row = path(s)
      for (let j = 0; j < row.length; j++) {
        const [x, y] = row[j],
          p = f.at(x, y),
          a = pos.length / 3,
          m = row.length
        pos.push(p.x, p.y, p.z)
        if (mat === facing) uv.push(s / 3.7, y)
        else uv.push((x - 6.46) / tile, s / tile)
        if (s > start && j) index.push(a - m - 1, a - m, a, a - m - 1, a, a - 1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, mat)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  strip(asphalt, -226, 180, (s) => [
    [6.43, 0.006],
    [outer(s) + 0.6, 0.01],
  ])
  strip(white, -224, 178, (s) => [
    [outer(s) - 0.57, 0.026],
    [outer(s) - 0.43, 0.026],
  ])
  strip(facing, -224, 178, (s) => [
    [outer(s), 0.005],
    [outer(s), 0.88],
    [outer(s) + 0.32, 0.88],
    [outer(s) + 0.32, 0],
  ])
  strip(facing, PIT.fork, PIT.endWall, () => [
    [8.55, 0],
    [8.55, 1.04],
    [9, 1.04],
    [9, 0],
  ])
  strip(black, PIT.fork, PIT.endWall, () => [
    [8.53, 0.1],
    [8.53, 0.26],
  ])
  strip(blue, -140, 106, () => [
    [13.75, 0.019],
    [14.12, 0.019],
  ])
  strip(white, -140, 106, () => [
    [13.71, 0.026],
    [13.84, 0.026],
  ])
  strip(white, -132, 99, () => [
    [9.38, 0.021],
    [9.52, 0.021],
  ])
  for (const [a, b] of [
    [-216, -130],
    [90, 163],
  ]) {
    strip(white, a, b, (s) => {
      const x = approach(s, -216, 4.35) - 2.15
      return [
        [x, 0.023],
        [x + 0.145, 0.023],
      ]
    })
  }
  const part = (key, mat, s, x, y, w, h, d, angle = 0, flat = false) => {
    const f = frame(s)
    item('box' + key, mat, f.at(x, y), [w, h, d], f.yaw + angle, flat, 1, flat ? 0 : Math.asin(f.dir.y))
  }
  function board(text, color = '#13171b', accent = '#ffffff') {
    return standard(0xffffff, {
      map: texture((g, w, h) => {
        g.fillStyle = color
        g.fillRect(0, 0, w, h)
        g.fillStyle = accent
        g.textAlign = 'center'
        g.font = '100px Race'
        g.fillText(text, w / 2, 100, w - 20)
      }),
    })
  }
  const speed = standard(0xffffff, {
    map: texture(
      (g, w, h) => {
        g.fillStyle = '#eee'
        g.fillRect(0, 0, w, h)
        g.lineWidth = 21
        g.strokeStyle = '#c0100b'
        g.beginPath()
        g.arc(128, 128, 112, 0, Math.PI * 2)
        g.stroke()
        g.fillStyle = '#111'
        g.font = '144px Race'
        g.textAlign = 'center'
        g.fillText('60', 128, 180)
      },
      256,
      256,
    ),
  })
  for (let s = PIT.fork; s <= PIT.endWall; s += 4) {
    part('rail', trim, s, 8.85, 1.41, 0.054, 0.78, 0.054)
    part('handrail', trim, s, 8.85, 1.8, 0.079, 0.065, 4.05)
    if (s % 8 === -6 || s % 8 === 2) part('logo', banner, s, 8.52, 0.64, 3.55, 0.76, 1, -Math.PI / 2, true)
  }
  for (let s = -211; s <= 169; s += 5) {
    const x = outer(s)
    part('guardrail', trim, s, x + 0.15, 1.04, 0.105, 0.093, 5.15)
    if (s < -97 || s > 64) part('marker', red, s, x - 0.01, 0.67, 0.075, 0.25, 0.4)
  }
  for (const s of [-117, 80]) {
    part('line', white, s, 13.4, 0.03, 8.68, 0.012, 0.39)
    part('signpost', trim, s, 9.12, 1.53, 0.11, 3.06, 0.11)
    part('speed', speed, s - 0.09, 9.12, 2.65, 1.07, 1.07, 1, 0, true)
  }
  for (const [s, x, t] of [
    [-208, 8.95, 'PIT   ↗'],
    [-125, 15.2, 'PIT   LANE'],
    [76, 15, 'EXIT   ↖'],
  ]) {
    const sign = board(t)
    part('post', trim, s, outer(s) - 0.12, 1.76, 0.14, 3.52, 0.14)
    part('post', trim, s, (outer(s) + x) / 2, 3.5, outer(s) - x, 0.12, 0.13)
    part(t, sign, s - 0.1, x, 3.49, 3.65, 1.03, 1, 0, true)
  }
  // Clerestory, steel beams, translucent office fascia, numbered service bays.
  const fascia = board(activeTrack.name.toUpperCase(), '#e8e9ea', '#211f23')
  const shutter = standard(0x9ca3aa, {
    roughness: 0.42,
    metalness: 0.48,
    map: texture((g, w, h) => {
      for (let j = 0; j < h; j += 5) {
        g.fillStyle = '#ddd'
        g.fillRect(0, j, w, 4)
        g.fillStyle = '#64686d'
        g.fillRect(0, j + 4, w, 1)
      }
    }),
  })
  const rubber = standard(0x181818, { roughness: 0.86 })
  const tyre = new T.CylinderGeometry(0.325, 0.325, 0.28, 24)
  const tyrePos = []
  for (let i = 0; i < 19; i++) {
    const s = PIT.box + (i - 9) * 8
    const player = i === 9
    part('hall', concrete, s, 24, 4.7, 10.64, 10.4, 8.3)
    part('dark', black, s, 18.55, 1.93, 0.36, 3.99, 7.83)
    if (player || i % 3 === 1) {
      // Cabinets, a telemetry console and a steel framework inside the open bays.
      for (let n = -2; n <= 2; n++) {
        const b = s + n * 1.35
        part('cabinet', trim, b, 18.19, 0.74, 0.34, 1.42, 1.29)
        part('cabinetEdge', black, b, 17.99, 0.74, 0.08, 1.31, 1.16)
        part('top', red, b, 17.98, 1.42, 0.51, 0.08, 1.31)
        part('cabinetHandle', trim, b - 0.41, 17.92, 1.04, 0.034, 0.18, 0.041)
        part('window', glass, b, 18.19, 2.1, 0.23, 0.74, 1.22)
        for (let j = 0; j < 4; j++)
          part(
            'displayLight',
            j === 1 ? light : trim,
            b,
            18.013,
            1.92 + j * 0.106,
            0.03,
            0.021,
            j === 1 ? 0.37 : 0.89,
          )
        part('beam', trim, b - 0.69, 18.13, 2.62, 0.145, 2.4, 0.071)
        part('header', red, b, 18.1, 2.85, 0.247, 0.165, 1.42)
        part('light', light, b, 17.98, 3.15, 0.054, 0.1, 1.14)
      }
    }
    part('window', glass, s, 18.14, 6.11, 0.34, 3.56, 8.06)
    part('band', trim, s, 17.92, 4.29, 0.53, 0.49, 8.13)
    part('overhang', black, s, 17.94, 3.81, 2.78, 0.14, 8.12)
    part('fluorescent', light, s, 17.22, 3.67, 0.106, 0.08, 6.94)
    part('awning', concrete, s, 18.31, 8.22, 3.65, 0.43, 8.16)
    part('gable', red, s, 16.45, 8.3, 0.12, 0.43, 8.18)
    part('strut', concrete, s - 3.85, 18.11, 2.36, 0.98, 5.14, 0.42)
    part(player ? 'edgeYellow' : 'edge', player ? yellow : trim, s - 3.82, 17.5, 1.54, 0.18, 3.37, 0.28)
    for (let j = -4; j < 4; j += 1.315) part('mullion', black, s + j, 17.93, 6.24, 0.15, 3.62, 0.078)
    for (let j = 4.8; j < 8; j += 1.35) part('lintel', trim, s, 17.91, j, 0.133, 0.066, 8.08)
    if (i % 3 === 0) part('name', fascia, s, 17.88, 9.05, 7.35, 1.42, 1, -Math.PI / 2, true)
    if (!player && i % 3 !== 1) part('shutter', shutter, s, 18.23, 1.91, 0.16, 3.62, 7.25)
    const number = board(
      String(i + 1).padStart(2, '0') + '   /   ' + (player ? 'BOX' : 'GT'),
      player ? '#b8140d' : '#292e33',
    )
    part('bay' + i, number, s, 16.47, 3.88, 3.12, 0.78, 1, -Math.PI / 2, true)
    for (const zone of [-1, 1]) {
      part(
        player ? 'lineY' : 'boxline',
        player ? yellow : white,
        s + zone * 3.55,
        15.7,
        0.029,
        3.08,
        0.015,
        0.11,
      )
      part(
        player ? 'sideY' : 'boxside',
        player ? yellow : white,
        s + zone * 2.88,
        14.18,
        0.03,
        0.107,
        0.015,
        1.37,
      )
    }
    if (player || i % 3 === 1) {
      part('toolbox', red, s + 2.86, 17.06, 0.55, 0.69, 1.01, 1.11)
      for (let j = 0; j < 5; j++) part('drawers', trim, s + 2.86, 16.69, 0.32 + 0.14 * j, 0.041, 0.045, 0.93)
      part('worktop', black, s + 2.86, 17.06, 1.08, 0.72, 0.07, 1.17)
      for (const z of [-1, 1]) part('caster', black, s + 2.86 + z * 0.44, 17.06, 0.112, 0.54, 0.21, 0.157)
      part('handle', trim, s + 2.23, 17.06, 0.98, 0.44, 0.05, 0.11)
      part('canopy', black, s + 2.89, 16.42, 3.29, 3.4, 0.13, 0.16)
      part('reel', red, s + 2.89, 16.98, 2.44, 0.076, 1.72, 0.083)
      for (let j = 0; j < 4; j++) tyrePos.push(frame(s - 2.95).at(17.13, 0.16 + j * 0.317))
    }
  }
  const set = new T.InstancedMesh(tyre, rubber, tyrePos.length)
  tyrePos.forEach((v, i) => set.setMatrixAt(i, new T.Matrix4().makeTranslation(v)))
  set.castShadow = set.receiveShadow = true
  scene.add(set)
  part('line', white, PIT.box + 1.35, PIT.stall, 0.027, 2.34, 0.011, 0.13)
  const signal = new T.MeshBasicMaterial({ color: 0xffffff })
  part('signal', signal, PIT.box + 3.06, PIT.stall, 2.94, 1.32, 0.31, 0.16)
  emit()
  return (race) => {
    const pit = race.pit
    signal.color.setHex(pit.phase === 'service' ? 0xff2411 : pit.phase === 'exit' ? 0x22ff77 : 0xffae19)
    asphalt.roughness = race.wet ? 0.53 : 0.91
  }
}
