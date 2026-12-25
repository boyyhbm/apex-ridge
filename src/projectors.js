import { Matrix4, Vector3, Quaternion } from 'three'

// Restrict the two low beams to the road receiver. Avoid compiling two extra
// lights on every tree and cockpit material. Dimensions follow the C4S GLB.
export function projectors() {
  const lampFrame = new Matrix4()
  const origin = new Vector3()
  const q = new Quaternion()
  const unit = new Vector3(1, 1, 1)
  const uniforms = { worldToLamp: { value: new Matrix4() }, beamGain: { value: 0 } }
  function update(car, group, sector, sunset, wet) {
    const gain = (wet || sunset) && group.model === 0 ? sector : 0
    uniforms.beamGain.value = gain * (sunset ? 245 : 82)
    if (gain === 0) return
    // Same sprung pose as car.js, including pitch and roll over the crest.
    origin.set(0, car.heave - 0.034, 0)
    q.setFromEuler(group.shell.rotation)
    lampFrame.compose(origin, q, unit)
    group.updateMatrix()
    uniforms.worldToLamp.value.multiplyMatrices(group.matrix, lampFrame).invert()
  }
  return { uniforms, update }
}
// Work in view space at the physical material's direct-light stage so
// Fresnel, surface normal, GGX and water-film roughness match the sun.
export const lowBeams = `
#include <lights_fragment_begin>
if(beamGain>0. && dist<70.){
 vec3 pos=(worldToLamp*vec4(pavementWorld,1.)).xyz;
 float run=-pos.z-1.769;
 if(run>.48 && run<43.){
  for(int j=0;j<2;j++){
   float side=float(j)*2.-1.;
   vec3 path=vec3(pos.x-side*.736,pos.y-.756,-run);
   vec2 slope=path.xy/run;
   float shoulder=slope.x-.044*side;
   float cutoff=1.-smoothstep(-.032,.006+.035*smoothstep(.03,.24,slope.x),slope.y);
   float horizontal=exp(-6.5*shoulder*shoulder);
   float vertical=exp(-60.*pow(abs(slope.y+.072),2.));
   float profile=horizontal*vertical*cutoff*smoothstep(.55,1.8,run)*(1.-smoothstep(27.,43.,run));
   IncidentLight head;
   head.direction=normalize(mat3(viewMatrix)*(-path*mat3(worldToLamp)));
   head.color=vec3(.87,.935,1.)*profile*beamGain/max(2.,dot(path,path));
   head.visible=true;
   RE_Direct(head,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  }
 }
}
`
