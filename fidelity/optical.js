// Radiometric parameters at the point where the local probe was measured.
// The secondary rigs reuse day visibility. Only the energy ratios change.
export const lamps = {
  day: { ev: -0.25, sky: 1.36, tubes: 25, task: 64, window: 1, key: 1 },
  cloud: { ev: 0.03, sky: 0.64, tubes: 39, task: 45, window: 0.43, key: 0.88 },
  evening: { ev: -0.12, sky: 0.085, tubes: 64, task: 80, window: 0.055, key: 0.63 },
  studio: { ev: -0.32, sky: 0.21, tubes: 22, task: 26, window: 0.13, key: 7.61 },
}
export const glazing = {
  Laminated: [0.0048, [93, 64, 54], 0.036],
  Optic: [0.003, [11, 8, 7], 0.029],
  'Daylight diffuser': [0.004, [39, 28, 21], 0.056],
  Frit: [0.005, [96, 69, 46], 0.12],
}
// Parallel sheet, two incoherent air/glass interfaces. The straight-through
// ray uses mean RGB transmittance in the alpha channel. Specular stays HDR.
export function sheet([depth, k]) {
  const tau = depth * (0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2])
  return `
    float grazing = 1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
    float f = .0419+.9581*pow(grazing,5.);
    float r2 = 2.*f/(1.+f);
    float trans = exp(-${tau.toFixed(7)}*(1.+.321*grazing));
    diffuseColor.a = 1.-(1.-r2)*trans;
    outgoingLight *= r2 / max(diffuseColor.a, .001);
    #include <opaque_fragment>
  `
}
export const lacquer = `
  #include <clearcoat_normal_fragment_maps>
  #ifdef USE_CLEARCOAT
    // A soft millimetre-scale waviness in the clear layer, independent
    // of the much smaller pigment facets. Filter above the pixel footprint.
    vec3 u = bayP * 1620.;
    vec3 slope = sin(u.zxy + 1.7*cos(.63*u.yzx)) + .45*sin(1.76*u);
    float mask = 1.-smoothstep(.0007,.005,length(fwidth(bayP)));
    clearcoatNormal = normalize(clearcoatNormal + mat3(viewMatrix)*slope*.0042*mask);
  #endif
`
export function incident(l, mode) {
  return `
    vec3 irradiance = (exp2(9.*e)-1.)/8.;
    float east = smoothstep(-3.,4.5,bayP.x);
    float bank = .37+.33*east;
    float westKey = .105*(1.-east)*smoothstep(-2.,3.,bayP.z);
    vec3 lampTint = ${mode === 'evening' ? 'vec3(1.,.74,.51)' : 'vec3(1.)'};
    irradiance *= bank*${l.window.toFixed(4)} + (1.-bank-westKey)*${(l.tubes / 25).toFixed(4)}*lampTint + westKey*${l.key.toFixed(4)};
    reflectedLight.indirectDiffuse = irradiance * diffuseColor.rgb;
    reflectedLight.directDiffuse = vec3(0.);
  `
}
