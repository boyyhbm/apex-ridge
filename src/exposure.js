import { Vector3, Vector4 } from 'three'

// Reconstruct a sample's camera-space position from the depth buffer. Only
// rotate samples within the wheel's swept cylinder. At oblique angles this
// keeps a foreground fender, the tyre shoulder and the brake separate.
export const wheelShader = `
  uniform vec4 centres[4],axles[4];
  uniform vec2 projection;
  uniform int rolling;
  vec3 rimExposure(float z,float seed,vec3 base){
    if(rolling==0||z>32.)return base;
    vec3 point=vec3((coord-.5)*projection,-1.)*z;
    for(int k=0;k<4;k++){
      vec3 axis=axles[k].xyz;
      vec3 rel=point-centres[k].xyz;
      float offset=dot(rel,axis);
      vec3 radius=rel-axis*offset;
      float r=length(radius);
      if(r>.259||offset<-.087||offset>.017)continue;
      float span=axles[k].w;
      float fade=smoothstep(.03,.13,abs(span))*(1.-smoothstep(.243,.259,r));
      if(fade<.01)return base;
      vec3 sum=base;
      float weight=1.;
      vec3 tangent=cross(axis,radius);
      for(int j=0;j<13;j++){
        float a=((float(j)+seed)/13.-.5)*span;
        vec3 p=point+radius*(cos(a)-1.)+tangent*sin(a);
        vec2 st=.5-p.xy/(p.z*projection);
        float dz=abs(metres(st)+p.z);
        float w=1.-smoothstep(.085,.163,dz);
        sum+=textureLod(source,st,0.).rgb*w;
        weight+=w;
      }
      return mix(base,sum/weight,fade);
    }
    return base;
  }
`

export function wheelExposure() {
  const vectors = () => Array.from({ length: 4 }, () => new Vector4())
  const centres = { value: vectors() },
    axles = { value: vectors() },
    rolling = { value: 0 }
  const v = new Vector3()
  function update(cam, hero, c, inside) {
    rolling.value = 0
    if (inside || !hero.visible) return
    hero.wheelFaces.forEach((face, i) => {
      const w = c.wheels[i]
      // Use the simulated angular speed, including locked brakes and spin.
      const angle = Math.max(-1.05, Math.min(1.05, w.rimSpeed / (0.362 * 144)))
      if (Math.abs(angle) > 0.03) rolling.value = 1
      v.setFromMatrixPosition(face.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
      centres.value[i].set(v.x, v.y, v.z, 1)
      v.set(0, 0, 1).transformDirection(face.matrixWorld).transformDirection(cam.matrixWorldInverse)
      axles.value[i].set(v.x, v.y, v.z, angle)
    })
  }
  return { uniforms: { centres, axles, rolling }, update }
}
