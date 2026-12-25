import { Matrix4, Vector3, Vector4 } from 'three'

// Map the current clip space back to where the same point would have been at
// shutter open. Use the actual camera motion, including pitch and head rotation.
// On cuts and seeks, integrate the car's instantaneous velocity for one exposure.
export function shutter() {
  const prior = new Matrix4(),
    motion = new Matrix4(),
    back = new Matrix4()
  let previous = -Infinity
  return (cam, time, speed, yawRate, cut = false) => {
    const dt = time - previous
    const exposure = 1 / 120
    let scale = 1
    motion.multiplyMatrices(prior, cam.matrixWorld)
    const travel = Math.hypot(...motion.elements.slice(12, 15))
    const turn = motion.elements[0] + motion.elements[5] + motion.elements[10]
    if (!cut && dt > 0 && dt <= 0.125 && travel <= Math.abs(speed) * dt + 1 && turn > 2.91) {
      scale = exposure / dt
    } else {
      motion.makeRotationY(-yawRate * exposure)
      motion.setPosition(0, 0, -speed * exposure)
    }
    prior.copy(cam.matrixWorldInverse)
    previous = time
    back.multiplyMatrices(cam.projectionMatrix, motion).multiply(cam.projectionMatrixInverse)
    return { matrix: back, scale }
  }
}

export function driverOptics() {
  const capture = shutter()
  const position = new Vector3()
  const last = Array.from({ length: 7 }, () => new Matrix4())
  const present = Array(7).fill(false)
  const pv = new Matrix4()
  let previous = -Infinity
  const uniforms = {
    previousClip: { value: new Matrix4() },
    toVehicle: { value: new Matrix4() },
    trafficClip: { value: Array.from({ length: 7 }, () => new Matrix4()) },
    objectTime: { value: 0 },
    exposureTime: { value: 0 },
    projectionScale: { value: new Vector4() },
    traffic: { value: Array.from({ length: 7 }, () => new Vector4()) },
    visibleCars: { value: 0 },
  }
  function update(cam, time, race, cars, cut) {
    const c = race.me
    const frame = capture(cam, time, c.reverse ? -c.v : c.v, c.omega, cut)
    uniforms.previousClip.value.copy(frame.matrix)
    uniforms.exposureTime.value = frame.scale
    const scale = cam.projectionMatrix.elements
    uniforms.projectionScale.value.set(2 / scale[0], 2 / scale[5], 0, 0)
    uniforms.toVehicle.value.copy(cars[0].matrixWorld).invert().multiply(cam.matrixWorld)
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const dt = time - previous
    previous = time
    uniforms.objectTime.value = !cut && dt > 0 && dt < 0.125 ? 1 / (120 * dt) : 0
    let count = 0
    for (let i = 1; i < cars.length; i++) {
      const seen = present[i - 1]
      present[i - 1] = false
      if (!cars[i].visible) continue
      position.copy(cars[i].position)
      position.y += 0.65
      position.applyMatrix4(cam.matrixWorldInverse)
      if (position.z > 1 || position.z < -48) continue
      const car = race.cars[i]
      const current = cars[i].matrixWorld
      const transform = uniforms.trafficClip.value[count]
      if (seen) {
        transform
          .copy(current)
          .invert()
          .multiply(cam.matrixWorld)
          .premultiply(last[i - 1])
      } else transform.copy(cam.projectionMatrix)
      last[i - 1].multiplyMatrices(pv, current)
      present[i - 1] = true
      uniforms.traffic.value[count++].set(
        position.x,
        position.y,
        position.z,
        (car.v * Math.cos(car.heading - c.heading)) / Math.max(c.v, 4),
      )
    }
    uniforms.visibleCars.value = count
  }
  return { uniforms, update }
}

export const shutterShader = `
  uniform mat4 previousClip,toVehicle,trafficClip[7];
  uniform float objectTime;
  uniform vec4 projectionScale;
  uniform vec4 traffic[7];
  uniform int visibleCars;
  uniform float exposureTime;
  vec3 expose(float z,float seed){
    vec3 base=textureLod(source,coord,0.).rgb;
    float radial=dot(coord-.5,coord-.5);
    // Focus is down the road. Keep fine instrument legends and LEDs legible.
    if(z<1.38 && inside>.5){
      float defocus=clamp(.042+.28*radial+.39*(1.-smoothstep(.31,.57,z)),0.,.49);
      return mix(base,textureLod(source,coord,1.15).rgb,defocus);
    }
    vec4 ndc=vec4(coord*2.-1.,textureLod(depthMap,coord,0.).x*2.-1.,1.);
    vec4 old=previousClip*ndc;
    vec2 shift=(ndc.xy-old.xy/max(.05,old.w))*.5*exposureTime;
    // The paintwork of a car travelling alongside has little relative motion.
    if(z<51.){
      vec3 at=vec3((coord-.5)*projectionScale.xy,-1.)*z;
      vec3 local=(toVehicle*vec4(at,1.)).xyz;
      if(all(lessThan(abs(local-vec3(0.,.77,0.)),vec3(1.09,.748,2.52))))return base;
      for(int i=0;i<7;i++){
        if(i>=visibleCars)break;
        vec3 delta=(at-traffic[i].xyz)/vec3(1.38,.83,2.77);
        float body=1.-smoothstep(.91,1.39,length(delta));
        if(body>.0){
          if(objectTime>0.){
            vec4 then=trafficClip[i]*vec4(at,1.);
            vec2 relative=(ndc.xy-then.xy/max(.05,then.w))*.5*objectTime;
            shift=mix(shift,relative,body);
          }else shift*=1.-body*clamp(traffic[i].w,0.,1.5);
        }
      }
    }
    float travel=length(shift/pixel);
    if(travel<.58)return base;
    shift*=min(1.,.026/(travel*pixel.y));
    vec3 result=base;
    float total=1.;
    for(int i=0;i<10;i++){
      vec2 uv=coord+shift*((float(i)+seed)/10.-.5);
      float other=metres(uv);
      float weight=smoothstep(1.41,2.,other)*(1.-smoothstep(.23,.64,abs(z-other)/z));
      result+=textureLod(source,uv,0.).rgb*weight;
      total+=weight;
    }
    return result/total;
  }
`
