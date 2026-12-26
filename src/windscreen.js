import { shadeShader } from './cabin-shadows.js'
import * as T from 'three'
import { texture } from './car.js'

// Cabin coordinates in metres. The forward pane is raked, with curved side
// edges. Lighting and the virtual eye use the same tangent plane at its centre.
const rake = 0.91
const reach = 0.946
export function mirrorEye(camera, glassFrame, mirror) {
  const centre = new T.Vector3(0, 0, -reach).applyMatrix4(glassFrame)
  const normal = new T.Vector3(0, -rake, 1).transformDirection(glassFrame)
  mirror.position.copy(camera.position).sub(centre).reflect(normal).add(centre)
  mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal)
  mirror.lookAt(camera.getWorldDirection(new T.Vector3()).reflect(normal).add(mirror.position))
  mirror.aspect = camera.aspect
  mirror.fov = camera.fov
  mirror.updateProjectionMatrix()
  mirror.updateMatrixWorld()
}

// Analytic window solid angles and reflected aperture visibility in the
// moving chassis frame. Approximate sky fill, not global illumination.
const windowLight = `
  vec3 leftRay=vec3(-.498,.061,-.375)-pCab;
  vec3 rightRay=vec3(1.09,.061,-.375)-pCab;
  vec3 frontRay=vec3(.245,.035,-.918)-pCab;
  float vl=clamp(dot(Ncab,normalize(leftRay)),0.,1.)/(1.+8.*dot(leftRay,leftRay));
  float vr=clamp(dot(Ncab,normalize(rightRay)),0.,1.)/(1.+8.*dot(rightRay,rightRay));
  float vf=clamp(dot(Ncab,normalize(frontRay)),0.,1.)/(1.+4.*dot(frontRay,frontRay));
  float windowFill=.84*(vl+vr)+.61*vf;
  float footwell=smoothstep(-.4,-.14,pCab.y);
  float occlusion=1.-.62*smoothstep(.15,.23,-pCab.y)*smoothstep(.41,.545,-pCab.z);
  fill=(.27+.65*fill+windowFill)*mix(.57,1.,footwell)*occlusion;
  float softness=.025+.42*roughnessFactor*roughnessFactor;
  float wall=Rcab.x<0.?-.51:1.115;
  vec3 edgeRay=pCab+Rcab*abs(wall-pCab.x)/max(.001,abs(Rcab.x));
  float sideEdge=min(min(.238-edgeRay.y,edgeRay.y+.12),min(.32-edgeRay.z,edgeRay.z+.84-.93*edgeRay.y));
  float screenDot=.91*Rcab.y-Rcab.z;
  vec3 paneRay=pCab+Rcab*(pCab.z+.946-.91*pCab.y)/max(.002,screenDot);
  float paneEdge=min(min(paneRay.y+.15,.25-paneRay.y),
                  min(paneRay.x+.468-.27*paneRay.y,.967-.5*paneRay.y-paneRay.x));
  float through=smoothstep(-softness,softness,max(sideEdge,paneEdge));
  float openingRadiance=.58+through*(1.55+1.24*max(0.,Rcab.y));
  reflectedLight.indirectSpecular*=mix(openingRadiance,.84,roughnessFactor*roughnessFactor)/(.29+1.94*visibleSky);
`
export function cabinLighting(shadows, treatment) {
  const local = { value: new T.Matrix4() },
    sun = { value: new T.Vector3() }
  const touring = { value: false }
  function shade(shader) {
    shader.uniforms.touring = touring
    Object.assign(shader.uniforms, shadows.uniforms)
    shader.uniforms.cabinInverse = local
    shader.uniforms.cabinSun = sun
    shader.vertexShader =
      'uniform mat4 cabinInverse; varying vec3 cabinPoint;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      cabinPoint = (cabinInverse * modelMatrix * vec4(transformed,1.)).xyz;`,
      )
    shader.fragmentShader =
      shadeShader +
      'uniform bool touring; uniform mat4 cabinInverse; varying vec3 cabinPoint; uniform vec3 cabinSun;\n' +
      shader.fragmentShader
        .replace(
          '#include <aomap_fragment>',
          `
      // Trace a ray to the sun through the windscreen and side windows.
      // The roof, scuttle and A-pillars cut separate penumbras in the cabin.
      vec3 pCab=cabinPoint;
      float incidence=${rake}*cabinSun.y-cabinSun.z;
      float rayDistance=(pCab.z+${reach}-${rake}*pCab.y)/max(.001,incidence);
      vec3 w=pCab+rayDistance*cabinSun;
      float lateral=min(w.x+.468-.27*w.y,.967-.5*w.y-w.x);
      float opening=min(lateral,min(w.y+.155,.235-w.y));
      float front=smoothstep(-.012,.02,opening)*smoothstep(.0,.08,incidence);
      float sideX=cabinSun.x<0.?-.51:1.115;
      vec3 s=pCab+cabinSun*abs((sideX-pCab.x)/max(.001,abs(cabinSun.x)));
      float border=min(min(.235-s.y,s.y+.11),min(.32-s.z,s.z+.841-.93*s.y));
      float side=smoothstep(-.014,.016,border)*smoothstep(.02,.13,abs(cabinSun.x));
      // Webbing shadow from the driver-side safety net.
      vec2 net=abs(fract(vec2((s.y+.017+.085*(s.z+.329))/.076,(-s.z-.12-.23*(s.y-.02))/.113)+.5)-.5);
      float woven=smoothstep(.076,.224,net.x)*smoothstep(.012,.14,net.y);
      float underNet=smoothstep(-.086,-.013,s.y)*(1.-smoothstep(.132,.195,s.y))*smoothstep(-.751,-.64,s.z);
      side*=!touring && cabinSun.x<0.?mix(1.,woven,underNet*.83):1.;
      float sunlight=max(front,side*.94)*sunVisibility(pCab);
      float canopy=smoothstep(-.27,-.06,pCab.y);
      float fill=(.35+.29*canopy+.18*smoothstep(.42,.93,-pCab.z))*(1.-.44*smoothstep(.12,.29,pCab.y));
      if(touring){
        // Estimate diffuse sky visibility from the three apertures in the
        // sprung cabin frame. A reflected ray looking into the roof cannot
        // see the full exterior environment. Soften the edges with roughness.
        mat3 toCab=mat3(cabinInverse)*transpose(mat3(viewMatrix));
        vec3 Ncab=toCab*normal;
        vec3 Rcab=toCab*reflect(-normalize(vViewPosition),normal);
        float sky=.26+.46*max(0.,Ncab.y)+.22*abs(Ncab.x)+.16*max(0.,-Ncab.z);
        fill*=.52+.74*sky;
        float aperture=max(abs(Rcab.x)*.84,-Rcab.z);
        float skyRay=smoothstep(.15,.83,aperture)*(1.-smoothstep(.38,.80,abs(Rcab.y-.12)));
        float visibleSky=mix(skyRay,.43,roughnessFactor*roughnessFactor);
        reflectedLight.indirectSpecular*=.29+1.94*visibleSky;
        // The dashboard top screens side light at the roots of the pillars.
        float sill=smoothstep(.30,.5,-pCab.x)*smoothstep(.47,.87,-pCab.z);
        fill*=1.-.40*sill;
        ${treatment === 'B' ? windowLight : ''}
      }
      reflectedLight.directDiffuse*=sunlight;
      reflectedLight.directSpecular*=sunlight;
      reflectedLight.indirectDiffuse*=vec3(.92,.983,1.055)*fill;
      reflectedLight.indirectSpecular*=fill*(.48+.44*canopy);
      #include <aomap_fragment>
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight+=diffuseColor.rgb*vec3(.072,.088,.104)*(.4+canopy*.6);
      if(pCab.z<-.6 && pCab.y>-.196 && pCab.y<-.105) {
        // Contact shadow where the demister slots and dash meet the glass.
        float base=smoothstep(.843,1.115,-pCab.z);
        vec2 opening=abs(vec2(min(abs(pCab.x+.324),min(abs(pCab.x-.394),abs(pCab.x-.722))),pCab.z+.854));
        float gap=length(max(opening-vec2(.1,.038),0.));
        outgoingLight*=(1.-.44*base)*(.52+.48*smoothstep(.0,.032,gap));
      }
      #include <opaque_fragment>`,
        )
  }
  return {
    shade,
    update(matrix, worldSun, renderer, q, dt, road) {
      touring.value = road
      local.value.copy(matrix).invert()
      sun.value.copy(worldSun).transformDirection(local.value)
      shadows.update(renderer, q, dt, sun.value, local.value)
    },
  }
}

// Particles sit on the glass. The main wiped area stays clear, with residual
// dust and fine concentric scratches at the limits of the blade's travel.
function dustMap() {
  const map = texture(
    (g, w, h) => {
      let seed = 812
      const random = () => (seed = (16807 * seed) % 2147483647) / 2147483647
      g.fillStyle = 'black'
      g.fillRect(0, 0, w, h)
      g.lineCap = 'round'
      for (let i = 0; i < 16500; i++) {
        const x = random() * w,
          y = random() * h
        const radius = 0.34 + random() ** 6 * 1.7
        const dist = Math.hypot(x - w * 0.65, (y - h * 1.21) * 0.93)
        const swept = dist < 1000 && dist > 195
        g.fillStyle = 'rgba(255,255,255,' + random() ** 2 * (swept ? 0.28 : 0.89) + ')'
        g.beginPath()
        g.arc(x, y, radius, 0, Math.PI * 2)
        g.fill()
      }
      for (let i = 0; i < 195; i++) {
        const radius = 216 + random() * 785
        g.lineWidth = 0.55 + random() ** 3 * 3.1
        g.strokeStyle = 'rgba(255,255,255,' + (0.008 + 0.059 * random() ** 4) + ')'
        g.beginPath()
        g.arc(w * 0.65, h * 1.21, radius, 3.32 + random() * 0.82, 5.51 + random() * 0.46)
        g.stroke()
      }
    },
    2048,
    896,
  )
  map.colorSpace = T.NoColorSpace
  return map
}
export function windscreen(scene, camera, root) {
  const mirror = new T.PerspectiveCamera(60, 1, 0.05, 2.4)
  const target = new T.WebGLRenderTarget(448, 252, {
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  })
  // Only the dash and vents are included. Never sample the glass itself.
  mirror.layers.set(5)
  for (const light of scene.children) if (light.isLight) light.layers.enable(5)
  const uniforms = {
    cabin: { value: target.texture },
    grit: { value: dustMap() },
    worn: { value: 1 },
    projection: { value: new T.Matrix4() },
    amount: { value: 0 },
    direction: { value: new T.Vector3() },
  }
  const geo = new T.PlaneGeometry(1.59, 0.48, 40, 8)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i) + 0.067
    pos.setXYZ(i, x + 0.28, y, -reach + rake * y + 0.078 * x * x)
  }
  const glass = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
    uniform mat4 projection;
    varying vec2 st;
    varying vec4 image;
    varying vec3 point;
    void main(){
      st=uv;
      point=position;
      image=projection*vec4(position,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec2 st;
    varying vec3 point;
    varying vec4 image;
    uniform sampler2D cabin,grit;
    uniform float amount,worn;
    uniform vec3 direction;
    void main(){
      vec2 uvMirror=image.xy/image.w*.5+.5;
      float dx=st.x-.48;
      // A curved laminate offsets the two softened images of the dash.
      uvMirror+=vec2(.085*dx*dx*dx,.083*dx*dx);
      vec3 reflected=textureLod(cabin,uvMirror,1.24).rgb*.74;
      reflected+=textureLod(cabin,uvMirror+vec2(.001,.007),2.15).rgb*.26;
      float dust=texture2D(grit,st).r;
      float forward=max(0.,dot(normalize(point),direction));
      float glint=pow(forward,13.);
      float gradient=smoothstep(.556,.916,st.y);
      float edge=min(min(st.x,1.-st.x)*2.29,min(st.y,.913-st.y));
      vec2 dots=vec2(st.x*301.,st.y*123.);
      dots.x+=.5*mod(floor(dots.y),2.);
      float dotSize=.535*(1.-smoothstep(.008,.058,edge));
      float frit=1.-smoothstep(dotSize-.16,dotSize+.16,length(fract(dots)-.5));
      float ink=max(frit*(1.-smoothstep(.02,.055,edge)),1.-smoothstep(.0,.01,edge));
      float scatter=dust*worn*(.082+glint*1.66+.23*gradient);
      float alpha=.015+.24*gradient+.68*ink;
      vec3 tint=mix(vec3(.073,.123,.14),vec3(.012,.065,.096),gradient);
      vec3 layer=mix(tint,vec3(.002,.003,.005),ink);
      vec3 glare=reflected*amount*(.68+.56*smoothstep(.18,.67,st.y));
      glare+=scatter*vec3(.97,.86,.72);
      gl_FragColor=vec4(layer+glare*(1.-ink)/alpha,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  glass.layers.set(3)
  glass.renderOrder = 20
  root.add(glass)
  let elapsed = 1
  return (renderer, q, dt, sun, worn = 1) => {
    uniforms.worn.value = worn
    uniforms.direction.value.copy(sun).transformDirection(new T.Matrix4().copy(root.matrixWorld).invert())
    uniforms.amount.value = q === 0 ? 0 : 0.26
    elapsed += dt
    if (!q || (dt > 0 && elapsed < 1 / (q === 2 ? 24 : 12))) return
    elapsed = 0
    mirrorEye(camera, root.matrixWorld, mirror)
    uniforms.projection.value
      .multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      .multiply(root.matrixWorld)
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
  }
}
