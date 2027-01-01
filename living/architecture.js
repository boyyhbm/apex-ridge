import { Workshop, PI, polar, tau, sin, cos, v } from './fabric.js'

// Profiles, ribs and reveals follow the local frame of each building. Interior
// furniture is packed separately, so a panorama never submits a bay of tools.
export function detail(parent, a, range) {
  const inner = new Workshop(parent.group, parent.m)
  inner.group.name = 'Interior'
  inner.group.visible = false
  a.closeups.push({
    center: parent.group.position.clone(),
    group: inner.group,
    range: range * [0.55, 0.77, 1, 1.3, 1.62][a.level],
  })
  return inner
}

function louvre(w, x, y, z, width, count = 8) {
  w.box('steel', x, y, z, width + 0.07, count * 0.047 + 0.06, 0.095)
  w.box('thin', x, y, z + 0.051, width, count * 0.047, 0.019)
  for (let i = 0; i < count; i++) {
    const h = y + 0.047 * (i - (count - 1) / 2)
    w.face(
      'titanium',
      [x - width / 2, h, z + 0.095],
      [x + width / 2, h, z + 0.095],
      [x + width / 2, h + 0.03, z + 0.066],
      [x - width / 2, h + 0.03, z + 0.066],
    )
  }
}

// End faces for turned components in a vertical bulkhead.
function dial(w, k, x, y, z, r, count=24) {
  const centre=[x,y,z]
  const rim=t=>[x+cos(t*tau/count)*r,y+sin(t*tau/count)*r,z]
  for(let i=0;i<count;i++) w.face(k,centre,rim(i),rim(i+1),centre)
}
function garageFittings(w,c,index) {
  // The tenon, bezel and hands share the clock index marks on the Poly
  // Haven tool rail. Keep the same centre as scripts/art/fidelity/finish.py.
  if([2,3,5].includes(index)) {
    const x=c-2.16,y=3.001
    w.beam('thin',[x,y,-4.75],[x,y,-4.615],.207,24)
    dial(w,'truss',x,y,-4.614,.207)
    dial(w,'titanium',x,y,-4.612,.196)
    dial(w,'white',x,y,-4.609,.182)
    for (const [a,r] of [[1.13,.098],[2.81,.142]])
      w.beam('thin',[x,y,-4.595],[x+r*cos(a),y+r*sin(a),-4.595],.008,5)
    dial(w,'red',x,y,-4.586,.016,8)
    dial(w,'steel',c-1.5,2.41,-4.466,.129,16)
    dial(w,'truss',c-1.5,2.41,-4.461,.091,16)
    dial(w,'titanium',c-1.5,2.41,-4.453,.036,10)
  }
  // Folded shadow gap, rolled lip of worktop and anti-slip drawer tracks.
  w.box('truss',c,3.55,-4.725,2.245,.72,.027)
  w.box('titanium',c,1.051,-3.697,4.24,.037,.036)
  w.box('thin',c,.991,-3.697,4.17,.063,.029)
  w.box('steel',c,1.116,-4.626,4.187,.128,.077)
  w.box('truss',c,2.64,-4.65,3.935,.018,.024)
  for(const s of [-1,1]) {
    const x=c+s*2.15
    w.box('steel',x,1.971,-4.659,.045,2.001,.051)
    w.box('red',x,1.474,-4.448,.091,.073,.049)
    w.box('white',x,1.381,-4.45,.086,.034,.052)
    w.box('steel',c+s*2.09,.575,-3.72,.046,.83,.053)
    w.box('thin',c+s*2.407,1.249,.1,.041,.028,7.57)
    w.box('titanium',c+s*2.412,1.411,.1,.049,.023,7.57)
    w.box('steel',c+s*2.442,.308,-.22,.066,.029,8.48)
    for(const z of [-3.6,-1.8,0,1.8,3.6]) {
      w.box('steel',c+s*2.409,2.228,z,.058,.132,.107)
      w.box('titanium',c+s*2.387,2.223,z,.04,.051,.056)
    }
    if(index!==0 && index!==3)continue
    // Slotted column feet, anchor bolts and hydraulic stop on each post.
    const u=c+s*1.71
    w.spot(u,.94,1.23,1.41,.109)
    w.box('steel',u,.119,.94,.717,.042,.707)
    w.box('truss',u,.438,1.197,.203,.302,.073)
    w.box('titanium',u,.753,1.247,.157,.041,.071)
    dial(w,'titanium',u,.559,1.286,.052,12)
    dial(w,'red',u,.559,1.289,.039,12)
    for(const a of [-1,1])for(const z of [.672,1.208]) {
      const px=u+.311*a
      w.beam('titanium',[px,.139,z],[px,.171,z],.024,6)
      w.disc('steel',px,.172,z,.024,6)
    }
    w.box('steel',u,3.381,1.199,.178,.227,.029)
    for(let k=0;k<4;k++)w.box('thin',u,3.317+k*.033,1.217,.127,.013,.018)
  }
}
export function workstation(w, a, c, index) {
  const d = detail(w, a, 68)
  d.group.userData.bay = index
  garageFittings(d,c,index)
  const task = ['LIFT', 'TYRES', 'AIR', 'GT', 'SETUP', 'RACE'][index]
  // Bench worktop at h=0.975 above the 91 mm pit slab. Same datum as
  // service-lod.glb. Pulls run horizontally across inset drawer fronts.
  w.box('thin', c, 0.57, -4.24, 4.14, 0.91, 0.85)
  w.box('steel', c, 0.998, -4.22, 4.23, 0.135, 1.02)
  w.box('truss', c, 1.965, -4.73, 3.98, 1.54, 0.067)
  // Wrenches hang at z=-4.62. Provide a backing, suspension rail and
  // brackets under the individual steel heads at the back of each bench.
  if ([0, 3, 5].includes(index)) {
    // Match the metric peg coordinates from scripts/art/fidelity/finish.py.
    for (const dx of [-0.92, 0, 0.92]) d.box('thin', c + dx, 1.965, -4.693, 0.884, 0.658, 0.042)
    for (let i = 0; i < 13; i++) {
      if (i === 4 || i === 5) continue
      const x = c - 1.263 + i * 0.206
      d.beam('steel', [x, 2.144, -4.718], [x, 2.144, -4.56], 0.008, 6)
      d.beam('steel', [x, 2.144, -4.56], [x, 2.16, -4.56], 0.008, 6)
    }
  }
  if ([2, 3, 5].includes(index)) {
    d.box('steel', c - 1.5, 2.41, -4.644, 0.291, 0.363, 0.234)
    d.beam('truss', [c - 1.5, 2.41, -4.59], [c - 1.5, 2.41, -4.471], 0.081, 12)
  }
  for (const z of [-3.11, -0.17, 2.77]) {
    d.spot(c - 2.31, z, 0.946, 4.2, 0.11)
    d.spot(c + 2.31, z, 0.946, 4.2, 0.11)
  }
  w.box('titanium', c, 2.88, -4.47, 3.55, 0.17, 0.53)
  w.box('lamp', c, 2.79, -4.31, 3.31, 0.026, 0.148)
  w.sign('0' + (index + 1) + '   /   ' + task, c, 3.55, -4.71, 2.19, 0.67)
  for (const s of [-1, 1]) {
    louvre(d, c + s * 1.73, 3.57, -4.69, 0.99, 7)
    d.box('steel', c + 2.28 * s, 2.01, -4.668, 0.055, 3.82, 0.065)
    d.box('white', c + s * 2.15, 1.45, -4.58, 0.22, 0.35, 0.16)
    d.box('truss', c + s * 2.15, 1.45, -4.49, 0.14, 0.212, 0.04)
    // The jamb channels follow the radius where the door folds away.
    const x = c + s * 2.496
    d.beam('titanium', [x, 0.16, 4.24], [x, 3.715, 4.24], 0.042, 8)
    for (let i = 0; i < 8; i++) {
      const bend = (t) => [x, 3.715 + 0.585 * sin((t * PI) / 16), 3.655 + 0.585 * cos((t * PI) / 16)]
      d.beam('titanium', bend(i), bend(i + 1), 0.042, 8)
    }
    d.beam('titanium', [x, 4.3, 3.655], [x, 4.3, -1.28], 0.042)
    for (const z of [-3.6, -1.8, 0, 1.8, 3.6]) {
      d.box('steel', c + s * 2.465, 2.86, z, 0.094, 2.06, 0.062)
      d.box('thin', c + s * 2.428, 2.22, z, 0.08, 0.23, 0.18)
    }
    d.box('steel', c + s * 2.424, 1.34, 0.1, 0.047, 0.124, 7.57)
    for (const z of [-2.64, 0.42, 2.93]) {
      d.box('white', c + s * 2.389, 1.34, z, 0.07, 0.174, 0.268)
      d.box('thin', c + s * 2.345, 1.34, z, 0.028, 0.115, 0.193)
    }
    // Bright satin backing with narrow graphite skirting.
    w.box('lining', c + s * 2.53, 2.42, -0.22, 0.079, 4.56, 8.48)
    d.box('truss', c + s * 2.456, 0.194, -0.22, 0.078, 0.205, 8.48)
    for (let k = 0; k < 8; k++) d.box('truss', c + s * 2.487, 1.125, -3.86 + 1.06 * k, 0.021, 1.72, 0.016)
    w.box('truss', c + s * 2.19, 3.97, 4.125, 0.34, 0.39, 0.245)
  }
  for (let j = 0; j < 5; j++) {
    const x = c + (j - 2) * 0.807
    for (let k = 0; k < 4; k++) {
      const y = 0.272 + k * 0.209
      d.box(index % 3 === 0 ? 'tool' : index === 4 ? 'steel' : 'red', x, y, -3.797, 0.78, 0.197, 0.047)
      d.box('titanium', x, y + 0.064, -3.759, 0.713, 0.025, 0.048)
    }
  }
  // Alignment ramps in the setup lane, drain lines in service lanes.
  if (index === 4)
    for (const sign of [-1, 1]) {
      const x = c + sign * 0.789
      d.box('thin', x, 0.1, 0.24, 0.498, 0.017, 4.21)
      for (let j = -1; j < 2; j++) d.box('steel', x, 0.116, 0.24 + j * 1.36, 0.44, 0.014, 1.18)
    }
  if (index === 1 || index === 5) d.spot(c - 1.94, 2.45, 1.29, 1.25, 0.114)
  else d.spot(c - 1.92, index === 3 ? 2.77 : 2.16, 1.93, 1.66, 0.111)
  d.spot(c, -3.64, 5.25, 2.53, 0.102)
  for (let j = 0; j < 6; j++) {
    const z = -3.88 + j * 1.403
    d.box('truss', c, 0.0915, z, 4.88, 0.001, 0.012)
  }
  d.finish()
}

export function serviceRoof(w, a) {
  // Folding zinc coping, gutter straps, rainwater heads and downpipes.
  for (const side of [-1, 1]) {
    w.box('steel', 0, 5.94, side * 5.58, 33.7, 0.32, 0.11)
    w.box('titanium', 0, 6.11, side * 5.58, 33.86, 0.062, 0.27)
    w.box('steel', side * 16.65, 5.96, 0, 0.135, 0.32, 11.23)
    w.box('titanium', side * 16.65, 6.12, 0, 0.24, 0.059, 11.36)
    for (const x of [-15.91, 15.91]) {
      w.beam('titanium', [x, 0.09, side * 5.79], [x, 5.94, side * 5.79], 0.083, 12)
      for (const y of [0.44, 2.06, 4.61])
        w.beam('truss', [x, y, side * 5.79], [x, y + 0.085, side * 5.79], 0.102, 12)
      w.box('truss', x, 5.81, side * 5.72, 0.375, 0.385, 0.486)
    }
  }
  // Ribbed rain screen and clerestory on the workshop's otherwise blind rear.
  for (let j = -3; j < 3; j++) {
    const x = (j + 0.5) * 5.4
    w.box('smoked', x, 3.75, -5.032, 4.63, 1.13, 0.124)
    for (let p = -2; p <= 2; p++) w.box('steel', x + p * 1.12, 3.76, -5.118, 0.062, 1.22, 0.079)
    w.box('steel', x, 3.18, -5.123, 4.74, 0.083, 0.32)
    w.box('steel', x - 2.69, 2.7, -5.07, 0.119, 5.46, 0.161)
  }
  w.box('truss', 0, 0.32, -5.04, 33, 0.66, 0.28)
  for (let x = -9; x <= 9; x += 6) {
    w.box('roof', x, 5.96, -1.42, 0.9, 0.297, 1.34)
    for (let j = 0; j < 3; j++) w.box('truss', x, 5.96, -1.012 - j * 0.37, 0.934, 0.32, 0.058)
  }
  for (let j = 0; j < 6; j++) {
    const x = (j - 2.5) * 5.4
    w.box('roof', x, 5.94, 1.56, 2.45, 0.24, 3.44)
    w.box('skylight', x, 6.085, 1.56, 2.34, 0.078, 3.3)
    for (let k = -1; k <= 1; k++) w.box('titanium', x, 6.13, 1.56 + 0.86 * k, 2.41, 0.054, 0.072)
  }
}

function workstationDesk(w, x, y, z, t) {
  const loc = (u, h, v) => [x + u * cos(t) + v * sin(t), y + h, z + v * cos(t) - u * sin(t)]
  w.box('warm', ...loc(0, 0.76, 0), 1.81, 0.088, 0.72, t)
  for (const s of [-1, 1]) {
    w.box('steel', ...loc(s * 0.74, 0.36, 0.0), 0.095, 0.726, 0.59, t)
    w.box('thin', ...loc(s * 0.374, 1.174, 0.19), 0.694, 0.427, 0.081, t)
    w.box('steel', ...loc(s * 0.374, 0.87, 0.13), 0.04, 0.132, 0.075, t)
  }
  w.box('truss', ...loc(0, 0.483, -0.67), 0.557, 0.108, 0.501, t)
  w.box('truss', ...loc(0, 0.791, -0.88), 0.51, 0.606, 0.081, t)
  w.beam('steel', loc(0, 0, -0.67), loc(0, 0.451, -0.67), 0.046)
  w.box('thin', ...loc(0, 0.04, -0.67), 0.53, 0.048, 0.522, t)
}

export function controlRoom(w, a) {
  const near = detail(w, a, 126)
  // Workstations face the racing line through the raked curtain wall.
  for (let j = 0; j < 3; j++) {
    const r = 5.52 + 1.08 * j,
      y = 18.5 + 4.5 * j
    for (let i = 0; i < 32; i++) {
      const t = (i * tau) / 32,
        k = ((i + 1) * tau) / 32
      w.face(
        'thin',
        polar(r + 0.43, t, y + 3.32),
        polar(r + 0.43, k, y + 3.32),
        polar(r + 0.548, k, y + 4.11),
        polar(r + 0.548, t, y + 4.11),
      )
      if (i % 2 === 0) w.beam('lamp', polar(r - 0.37, t, y + 3.35), polar(r - 0.37, k, y + 3.35), 0.051, 4)
      if (j > 0 && i % 2 === 0 && i !== 8 && i !== 10 && i !== 6) {
        const [x, , z] = polar(r - 0.692, t)
        workstationDesk(near, x, y, z, t)
      }
    }
    // The slabs are hollow from below in the legacy mesh.
    for (let i = 0; i < 48; i++) {
      const k = (i * tau) / 48,
        t = ((i + 1) * tau) / 48
      w.face('truss', [0, y + 4.02, 0], polar(r + 1.749, t, y + 4.02), polar(r + 1.749, k, y + 4.02), [
        0,
        y + 4.02,
        0,
      ])
    }
  }
  // Tapered cast-in-place stair core, pressure-equalised panels, open
  // service grilles and a raking transfer bracket below the control deck.
  for(let i=0;i<24;i++) {
    const t=tau*i/24,u=tau*(i+1)/24
    w.beam('steel',polar(4.366,t,15.46),polar(5.934,t,17.963),.093,5,.134)
    if(i===5||i===6||i===7) continue
    for (let j=0;j<4;j++) {
      const h=4.75+2.56*j,r=4.692-h*.026
      w.face((i%3===0 && j!==0)?'smoked':'truss',
        polar(r,t+.011,h),polar(r,u-.011,h),
        polar(r-.064,u-.011,h+2.329),polar(r-.064,t+.011,h+2.329))
      w.beam('titanium',polar(r,t,h),polar(r,u,h),.046,4)
    }
    if(i%3===0)w.beam('gold',polar(4.579,t,5.25),polar(4.357,t,13.85),.031,4)
  }
  for(const s of [-1,1]) {
    w.box('steel',1.656*s,1.995,5.037,.108,3.83,.146)
    w.beam('titanium',[s*.317,1.13,5.163],[s*.317,1.938,5.163],.031,8)
    w.box('steel',1.2*s,4.485,5.61,.14,.132,3.87)
  }
  // On-site radio equipment, catwalk and anti-fall rails on the roof.
  for (let k = 0; k < 24; k++) {
    const t = (k * tau) / 24,
      b = ((k + 1) * tau) / 24
    w.beam('steel', polar(8.71, t, 32), polar(8.71, t, 33.03), 0.045)
    for (const h of [32.44, 33.03]) w.beam('steel', polar(8.71, t, h), polar(8.71, b, h), 0.045)
  }
  for (const x of [-2, -1, 1, 2]) {
    w.beam('titanium', [x, 34, -1], [x + Math.sign(x) * 0.68, 34, -1], 0.066)
    w.box('curb', x + Math.sign(x) * 0.68, 34.41, -1, 0.218, 1.93, 0.117)
  }
  w.box('thin', 0, 25.25, 7.792, 12.67, 2.071, 0.261)
  for (const x of [-4.6, 0, 4.6]) {
    w.beam('truss', [x, 22.991, 4.344], [x, 24.3, 7.791], 0.152)
    w.beam('steel', [x, 27.32, 5.311], [x, 26.103, 7.791], 0.108)
  }
  for (const x of [-2.21, 2.21]) {
    w.box('steel', x, 2.08, 7.18, 0.148, 4.15, 0.151)
    w.box('lamp', x, 4.045, 5.98, 0.16, 0.046, 2.6)
  }
  for (let n = 0; n < 3; n++) w.box('concrete', 0, 0.11 + 0.098 * n, 6.49 - 0.413 * n, 4.3, 0.192, 2.82)
  w.box('red', 0, 0.336, 6.7, 2.46, 0.027, 2.147)
  near.finish()
}

export function gallery(w, a) {
  const near = detail(w, a, 89)
  // Drain channel, recessed plinth and glazing gaskets separate the front
  // wall from the entrance walk with a continuous ground shadow.
  w.box('truss', 0, 0.211, 5.576, 42, 0.108, 0.286)
  w.box('thin', 0, 0.097, 6.531, 42, 0.028, 0.168)
  for (const x of [-15, -5, 5, 15]) w.spot(x, 5.57, 16.9, 1.526, 0.173)
  w.spot(0.75, 6.235, 9.33, 4.821, 0.186)
  for (let j = 0; j < 7; j++) {
    const x = (j - 3) * 5.9
    for (let k = 0; k < 24; k++) {
      const t = (k * tau) / 24,
        b = ((k + 1) * tau) / 24
      const pt = (t, r, h) => [x + r * sin(t), h, 1 + r * cos(t)]
      w.face('lamp', pt(t, 2.59, 0.195), pt(b, 2.59, 0.195), pt(b, 2.56, 0.195), pt(t, 2.56, 0.195))
      if (j % 2 === 1) {
        w.beam('lamp', pt(t, 2.41, 4.35), pt(b, 2.41, 4.35), 0.057, 6)
        if (k % 6 === 0) w.beam('steel', pt(t, 2.41, 4.35), pt(t, 2.41, 5.55), 0.022)
      }
    }
    for (const d of [-1, 1]) {
      w.box('truss', x + d * 2.67, 2.71, -4.96, 0.14, 5.14, 0.34)
      w.box('gold', x + d * 2.42, 2.82, -4.97, 0.064, 3.89, 0.21)
    }
    // Rear bench recessed against a timber acoustic back wall.
    near.box('truss',x,.339,-3.548,3.57,.352,.455)
    near.box('warm',x,.491,-3.548,3.872,.128,.647)
    near.box('thin',x,.566,-3.548,3.701,.034,.561)
    for (let k=-1;k<=1;k++) {
      near.box('curb',x+k*1.296,.633,-3.548,1.28,.109,.672)
      near.box('warm',x+k*1.296,.526,-3.223,1.243,.038,.023)
    }
    for (const side of [-1,1]) {
      const u=x+side*1.74
      near.box('steel',u,.309,-3.323,.076,.294,.031)
      near.box('thin',u,.195,-3.322,.097,.046,.043)
    }
    near.spot(x, -3.524, 6, 2.29, 0.17)
    near.box('smoked', x + 2.35, 1.097, -2.9, 0.412, 0.018, 0.308)
    near.box('truss',x+2.35,.221,-2.9,.384,.097,.347)
    near.box('titanium',x+2.35,.962,-2.9,.225,.041,.252)
    near.spot(x+2.35,-2.9,.884,.687,.182)
    // The full-height Blender slats already fill the rear recess. Keep the
    // emergency raceway and sill, with no second set of hidden uprights.
    near.box('thin', x, .179, -4.679, 5.86, .076, .217)
    near.box('steel', x, .221, -4.573, 5.82, .027, .031)
  }
  // Shadow line and sill, continuous cross rail, canopy at the centre.
  for (const h of [0.265, 3.97, 5.214]) w.box('steel', 0, h, 5.6, 42, 0.081, 0.21)
  w.box('steel', 0.75, 3.531, 6.99, 5.73, 0.184, 3.44)
  w.box('lamp', 0.75, 3.428, 8.17, 5.31, 0.052, 0.134)
  for (const s of [-1, 1]) {
    w.beam('steel', [0.75 + 2.414 * s, 3.56, 8.311], [0.75 + 2.414 * s, 5.55, 5.811], 0.047)
    w.box('truss', 0.75 + s * 1.246, 1.895, 5.73, 0.136, 3.37, 0.166)
    w.beam('titanium', [0.75 + s * 0.22, 1.02, 5.811], [0.75 + s * 0.22, 1.787, 5.811], 0.045)
    w.box('steel', 0, 6.108, s * 6.491, 44, 0.238, 0.138)
    for (let k = -3; k <= 3; k++) w.box('titanium', s * 20.8, 2.8, k * 1.81, 0.22, 5.41, 0.091)
  }
  w.box('truss', 0.75, 1.913, 5.736, 0.083, 3.34, 0.182)
  w.box('concrete', 0.75, 0.113, 6.959, 4.831, 0.095, 2.256)
  near.finish()
}

export function offices(w, a) {
  const near = detail(w, a, 97)
  for (let j = 0; j < 2; j++) {
    const y = 4.41 * j + 0.238,
      x = j * 4
    w.box('floor', x, y - 0.068, 0, 26, 0.136, 10)
    w.box('concrete', x, 2.22 + y, -2.62, 25, 4.264, 0.232)
    for (let i = -3; i <= 3; i++) {
      const u = x + i * 3.09
      if (j === 0 && i < -2) continue
      w.box('lamp', u, 4.048 + y, 1.343, 2.06, 0.063, 0.17)
      w.box('steel', u + 1.478, 2.013 + y, 4.968, 0.067, 4.048, 0.199)
      workstationDesk(near, u, y, 2.948, 0)
      workstationDesk(near, u, y, -0.151, 0)
    }
  }
  w.box('steel', -10, 2.51, 5.315, 3.33, 4.994, 0.239)
  w.box('smoked', -10, 1.87, 5.45, 2.861, 3.273, 0.064)
  w.box('roof', -10, 3.396, 6.461, 5.1, 0.2, 2.916)
  for (const s of [-1, 1]) {
    w.box('titanium', -10 + s * 0.043, 1.826, 5.514, 0.067, 3.205, 0.102)
    w.box('red', -10 + s * 2.467, 1.72, 7.253, 0.134, 3.427, 0.126)
  }
  for (let i = 0; i < 3; i++) {
    const x = -2 + 5.623 * i
    w.box('steel', x, 9.21, -0.5, 4.177, 0.703, 2.216)
    louvre(w, x, 9.235, 0.642, 3.944, 10)
    for (const s of [-1, 1]) w.box('truss', x + s * 1.67, 9.584, -0.446, 0.136, 0.054, 2.13)
  }
  near.finish()
}

export function grandstandDeck(w, a) {
  // Nine press boxes double as the frame for the cantilevered roof. Each roof
  // chord sits over a column centreline. No truss intersects the upper aisle.
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 10.2
    w.box('concrete', x, 4.52, -9.352, 10.19, 9.047, 2.964)
    w.box('truss', x, 9.014, -8.963, 10.12, 0.315, 2.836)
    w.box('thin', x, 10.53, -9.816, 10.081, 2.74, 0.19)
    w.box('glazing', x, 10.644, -7.654, 10.061, 2.883, 0.069)
    w.box('roof', x, 12.178, -8.855, 10.229, 0.229, 3.519)
    w.box('lamp', x, 11.811, -8.576, 6, 0.1, 0.152)
    for (let n = 0; n < 6; n++) w.box('steel', x - 4.989 + n * 1.996, 10.551, -7.605, 0.102, 2.896, 0.19)
    w.box('steel', x, 9.852, -7.582, 10.18, 0.134, 0.127)
    if (i === 1 || i === 4 || i === 7) w.sign('MEDIA  /  0' + (1 + (i - 1) / 3), x, 12.548, -7.071, 5, 0.59)
    for (let k = 0; k < 3; k++) {
      const u = x + (k - 1) * 3.015
      w.box('smoked', u, 10.03, -8.338, 2.721, 0.46, 0.452)
      w.box('warm', u, 10.274, -8.339, 2.856, 0.078, 0.494)
    }
    for (const s of [-1, 1]) {
      const u = x + s * 4.932
      w.box('concrete', u, 2, -9.692, 0.342, 4.127, 3.778)
      w.box('truss', u, 1, -10.851, 0.18, 2.176, 0.176)
    }
    w.box('thin', x, 1.767, -10.866, 7.15, 3.524, 0.13)
    for (let j = 1; j <= 7; j++) w.box('steel', x, j * 0.46, -10.941, 7.094, 0.023, 0.024)
  }
  for (let j = 0; j <= 16; j++) {
    const x = j * 5.82 - 46.56
    w.beam('truss', [x, 12.877, -6.8], [x, 13.114, 9.411], 0.121)
    for (let k = 0; k < 10; k++) {
      const y1 = 13.991 - k * 0.018,
        y2 = 12.877 + k * 0.023,
        z = -6.805 + 1.62 * k
      w.beam('steel', [x, y1, z], [x, y2, z + 0.8], 0.088, 4)
      w.beam('steel', [x, y2, z + 0.8], [x, y1 - 0.018, z + 1.62], 0.088, 4)
    }
    w.box('steel', x, 0.53, 7.8, 0.26, 1.04, 0.26)
    w.box('truss', x, 0.48, 10.05, 0.184, 0.917, 0.109)
  }
  w.box('truss', 0, 13.044, 9.446, 93.62, 0.12, 0.061)
  w.box('steel', 0, 13.678, 9.461, 94, 0.082, 0.142)
  w.box('concrete', 0, 0.151, 9.478, 93.6, 0.33, 3.756)
  w.box('truss', 0, 0.204, 11.286, 93.6, 0.47, 0.145)
  for (const z of [7.757, 11.23]) {
    for (let i = -23; i <= 23; i++) w.box('steel', 2 * i, 0.865, z, 0.054, 1.082, 0.069)
    for (const y of [0.689, 1.37]) w.box('steel', 0, y, z, 92.89, 0.063, 0.071)
  }
  // Close the visible triangular ends with surveyed precast shear walls.
  // Winding changes on the west end so both concrete faces cast outward.
  for (const s of [-1, 1]) {
    const x = s * 46.412
    const points = [
      [x, 0, 7.285],
      [x, 0.631, 7.285],
      [x, 8.739, -7.43],
      [x, 0, -7.43],
    ]
    if (s === 1) points.reverse()
    w.face('concrete', ...points, [0, 0, 0, 0.62, 14.7, 8.74, 14.7, 0])
    w.beam('steel', [x, 0.72, 7.376], [x, 8.922, -7.483], 0.146)
    w.beam('steel', [x, 1.56, 7.376], [x, 9.762, -7.483], 0.053)
    for (let i = 0; i < 9; i++) {
      const z = 7.1 - i * 1.779,
        h = 0.59 + i * 0.99
      w.beam('steel', [x, h, z], [x, h + 1.195, z], 0.05)
      w.beam('truss', [x + 0.04 * s, 0, z], [x + 0.04 * s, h, z], 0.03)
    }
    w.box('steel', s * 47.83, 14.51, 0.1, 0.148, 0.688, 20.23)
  }
  for (const z of [-9.982, 9.953]) w.box('titanium', 0, 14.618, z, 96, 0.417, 0.146)
  // Timing bridge anchors, flag stand and pit-light bulkheads.
  for (const z of [27.8, 49]) {
    w.box('concrete', -6, 0.41, z, 1.441, 0.823, 1.694)
    for (const s of [-1, 1]) w.beam('steel', [-6, 6.21, z], [-6, 8.303, z + s * 1.65], 0.139)
  }
  w.box('truss', -5.8, 7.393, 38.491, 0.88, 0.346, 6.34)
  for (let k = 0; k < 5; k++)
    w.beam('red', [-5.459, 7.35, 36.371 + k * 1.06], [-5.27, 7.35, 36.371 + k * 1.06], 0.138, 12)
}

export function paddock(c) {
  // The pit lane in grounds.js sets the pitch, elevations and garage reveals.
  const w = new Workshop(c.scene, c.m)
  for (let i = -6; i <= 6; i++) {
    const x = i * 8,
      z = -84 + x * 0.125
    for (const s of [-1, 1]) {
      w.box('steel', x + 3.664 * s, 1.796, z + 4.197, 0.113, 3.591, 0.135)
      w.box('truss', x + 3.824 * s, 1.84, z + 4.102, 0.121, 3.689, 0.146)
      w.box('red', x + 3.732 * s, 0.624, z + 4.22, 0.252, 1.263, 0.188)
      w.box('truss', x + 3.859 * s, 4.589, z, 0.084, 0.144, 9.496)
    }
    for (let k = 0; k < 10; k++) w.box('truss', x, 0.197 + k * 0.347, z + 4.18, 7.19, 0.086, 0.061)
    w.box('smoked', x, 2.079, z + 4.192, 7.156, 0.602, 0.026)
    for (let j = -3; j <= 3; j++) w.box('titanium', x + j * 1.072, 2.076, z + 4.214, 0.073, 0.622, 0.033)
    w.box('steel', x, 4.763, z + 2.037, 4.078, 0.257, 0.813)
    w.box('thin', x, 4.908, z + 2.037, 3.996, 0.072, 0.781)
    w.box('thin', x, 5.183, z - 3.68, 7.814, 0.948, 0.096)
    w.box('red', x, 5.713, z - 3.68, 7.856, 0.102, 0.164)
    for (let k = -2; k <= 2; k++) w.box('steel', x + k * 1.572, 5.217, z - 3.61, 0.062, 0.987, 0.081)
    for (let k = -3; k <= 3; k++) w.box('titanium', x + 1.02 * k, 4.687, z - 1.026, 0.041, 0.086, 6.391)
  }
  w.finish().name = 'Pit wall and roof plant'
}

// Recessed planting bed with a cast curb, open drainage reveal and six
// hardwood seat segments. Keep the 0.13 m planting datum used by the trees.
export function treeWell(w,x,z) {
  const N=36
  const p=(j,r,y)=>[x+r*sin(tau*j/N),y,z+r*cos(tau*j/N)]
  w.disc('grass',x,.138,z,2.24,N)
  w.disc('dark',x,.152,z,.62,20)
  for(let i=0;i<N;i++) {
    const j=i+1
    w.face('truss',p(i,2.49,.051),p(j,2.49,.051),p(j,2.49,.335),p(i,2.49,.335))
    w.face('curb',p(i,2.49,.335),p(j,2.49,.335),p(j,2.213,.335),p(i,2.213,.335))
    w.face('steel',p(i,2.213,.335),p(j,2.213,.335),p(j,2.213,.128),p(i,2.213,.128))
    w.face('thin',p(i,2.59,.066),p(j,2.59,.066),p(j,2.484,.066),p(i,2.484,.066))
    if(i%6===5)continue
    for(const [r,h] of [[2.55,.427],[2.379,.427]]) {
      const t=i+.06,u=j-.06
      w.face('warm',p(t,r,h),p(u,r,h),p(u,r-.157,h),p(t,r-.157,h))
      w.face('warm',p(t,r,.361),p(u,r,.361),p(u,r,h),p(t,r,h))
    }
    if(i%6===2)w.beam('steel',p(i+.5,2.382,.326),p(i+.5,2.382,.42),.059,4)
  }
  w.spot(x,z,6.69,6.69,.062)
}

export function atrium(w, a, theta, P, N) {
  const inner = detail(w, a, 129)
  for (let i = 0; i < N; i++) {
    const t = theta(i)
    // Tapered reveals at upper-floor glazing. On the original shell the
    // reverse of the floating deck disappeared completely from ground level.
    w.face('curb', P(i, 22, 4.65), P(i + 1, 22, 4.65), P(i + 1, 36, 4.65), P(i, 36, 4.65))
    for (const r of [22.12, 35.86]) {
      w.beam('steel', P(i, r, 4.516), P(i + 1, r, 4.516), 0.068, 4)
      if (i % 2 === 0) w.beam('truss', P(i, r, 4.316), P(i, r, 4.695), 0.087)
    }
    if (i % 4 === 0) {
      const h = 10.4 + 1.6 * cos(2 * t)
      w.beam('truss', P(i, 33.67, 4.64), P(i, 33.67, h - 0.612), 0.082, 8)
      w.beam('steel', P(i, 25.58, 4.64), P(i, 25.58, 8.926), 0.091, 8)
      w.beam('titanium', P(i, 24.618, 4.647), P(i, 25.58, 3.38), 0.074, 8)
      w.beam('titanium', P(i, 26.546, 4.647), P(i, 25.58, 3.38), 0.074, 8)
      w.beam('steel', P(i, 25.58, 0.075), P(i, 25.58, 4.647), 0.119, 8)
    }
    if (i % 8 === 0) {
      // Solid sill and continuous upper-floor handrail.
      for (let j = i; j < Math.min(i + 8, N); j++) {
        w.beam('warm', P(j, 23.398, 5.977), P(j + 1, 23.398, 5.977), 0.054)
        w.beam('steel', P(j, 23.398, 4.923), P(j, 23.398, 5.976), 0.03)
      }
    }
    if (i % 12 === 6) {
      const [x, , z] = P(i, 24.96, 0)
      const station = new Workshop(inner.group, w.m, x, z, t)
      // Display cases behind the inner curtain wall. Freestanding dark plinth,
      // glass hood and illuminated shelf sit outside the circulation lane.
      station.box('thin', 0, 0.426, 0, 2.43, 0.706, 0.852)
      station.box('warm', 0, 0.799, 0, 2.481, 0.062, 0.911)
      station.box('glazing', 0, 1.118, 0, 2.392, 0.557, 0.853)
      station.box('lamp', 0, 0.858, -0.376, 2.213, 0.027, 0.039)
      for (const sign of [-1, 1]) {
        station.beam('steel', [sign * 0.679, 0.862, 0.015], [sign * 0.679, 1.167, 0.015], 0.069, 8)
        station.box('titanium', sign * 0.679, 1.176, 0.012, 0.717, 0.076, 0.294)
      }
      station.join(inner)
    }
    // Radial baffles break up the rooflight into identifiable glazing bays.
    for (const r of [28.14, 31.887])
      w.beam('truss', P(i, r, r < 29 ? 10.44 : 10.73), P(i + 1, r, r < 29 ? 10.44 : 10.73), 0.052)
    if (i % 3 === 0) {
      w.beam('steel', P(i, 29.91, 10.527), P(i + 1, 29.91, 10.527), 0.037)
      w.beam('thin', P(i, 33.43, 8.82), P(i, 28.299, 8.647), 0.087, 4)
    }
  }
  // Two stair flights visible from the entrance through the curtain wall.
  for (const i of [3, N - 3]) {
    const [x, , z] = P(i, 26.76, 0)
    const stair = new Workshop(w.group, w.m, x, z, theta(i) + (i === 3 ? 0 : PI))
    for (let step = 0; step < 28; step++) {
      const h = 0.075 + (step + 1) * (4.845 / 28),
        x = -4.275 + 0.287 * step
      stair.box('warm', x, h - 0.058, 0, 0.304, 0.116, 1.91)
      stair.box('thin', x, h - 0.144, 0, 0.092, 0.102, 1.763)
      for (const side of [-1, 1])
        if (step % 3 === 0) stair.box('steel', x, h + 0.483, 0.936 * side, 0.043, 1.065, 0.044)
    }
    for (const side of [-1, 1]) {
      stair.beam('truss', [-4.431, 0.01, 0.724 * side], [3.772, 4.779, 0.724 * side], 0.146, 4)
      stair.beam('steel', [-4.431, 1.145, 0.936 * side], [3.772, 5.916, 0.936 * side], 0.045, 8)
    }
    stair.join(w)
  }
  // Service bridge opening and lettering supported by wall brackets.
  w.box('thin', 0, 5.81, -20.655, 14.173, 2.241, 0.433)
  for (const side of [-1, 1]) {
    w.box('steel', side * 6.79, 2.32, -19.548, 0.261, 4.633, 0.271)
    w.beam('titanium', [side * 6.79, 3.27, -19.548], [side * 5.49, 4.64, -19.548], 0.088)
  }
  inner.finish()
}
