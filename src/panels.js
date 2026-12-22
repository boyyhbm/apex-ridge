// Local coordinates avoid decal swimming at oblique angles. Smooth the dark
// shut line and each side of its chamfer over a pixel footprint.
const shapes = [
  // base of door, front/rear edge, shoulder, bonnet length and width
  [0.257, -0.694, 0.664, 0.92, -2.243, -0.951, 0.436, 0.612],
  [0.194, -0.99, 0.332, 0.782, -2.204, -1.408, 0.391, 0.579],
  [0.246, -0.81, 0.745, 0.904, -2.148, -0.896, 0.424, 0.69],
]
export function panels(shader, id) {
  const [sill, front, rear, shoulder, tip, screen, w0, w1] = shapes[id]
  shader.fragmentShader =
    `
    float hatch(float d, float halfWidth,float aa){
      return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(d));
    }
    float panelDistance(vec3 p){
      float x=abs(p.x),y=p.y,z=p.z;
      float joint=1.;
      // The leading and trailing door edges meet the sill on a radius.
      float v=clamp((y-${sill})/(${shoulder}-${sill}),0.,1.);
      float a=${front}+.087*(1.-v);
      float b=${rear}-.114*pow(1.-v,2.);
      vec2 s=vec2(max(a-z,z-b),${sill}-y)+.063;
      float door=min(max(s.x,s.y),0.)+length(max(s,vec2(0.)))-.063;
      joint=min(joint,abs(door)+max(.715-x,max(0.,y-${shoulder})));
      // Gap between rocker skin and sill.
      joint=min(joint,abs(y-${sill}+.031)+max(0.,max(.774-x,abs(z)-.946)));
      float run=clamp((z-(${tip}))/(${screen}-(${tip})),0.,1.);
      float width=mix(${w0},${w1},run);
      vec2 edge=vec2(x-width,${tip}+.04*x*x-z)+.043;
      float cover=min(max(edge.x,edge.y),.0)+length(max(edge,0.))-.043;
      joint=min(joint,abs(cover)+max(0.,max(.589-y,z-(${screen}))));
      float boot=abs(y-(${[0.734, 0.626, 0.79][id]})+.035*x*x);
      joint=min(joint,boot+max(0.,${[1.82, 1.874, 2.214][id]}-z));
      float fascia=abs(z-(${[1.75, 1.798, 1.872][id]})+.31*(y-.66));
      joint=min(joint,fascia+max(0.,max(.79-x,max(y-.752,.24-y))));
      ${
        id === 1
          ? ''
          : `
        float cap=length(p.yz-vec2(${id === 0 ? '.791,-1.085' : '.83,1.072'}));
        joint=min(joint,abs(cap-.071)+max(0.,.816-p.x));
      `
      }
      return joint;
    }
  ` +
    shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
    #include <roughnessmap_fragment>
    float joint=panelDistance(wearMask.xyz);
    // Do not take derivatives of the unsigned distance across the gap.
    float aa=clamp(.68*max(length(dFdx(wearMask.xyz)),length(dFdy(wearMask.xyz))),.0004,.024);
    float width=.00315;
    float coverage=min(1.,1.83*width/aa);
    float gap=hatch(joint,width,aa)*coverage;
    float edgeLight=hatch(joint-.0048,.00145,aa)*coverage;
    roughnessFactor+=.18*gap;
  `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
    outgoingLight=outgoingLight*(1.-gap*.93)+.041*edgeLight;
    ${
      id === 2
        ? `
      // The M4 front fairing and carbon lower lip share the last row
      // of triangles. Keep a continuous trim edge across the arch.
      float nose=1.-smoothstep(-1.68,-1.47,wearMask.z);
      float skirt=1.-smoothstep(.16,.17,wearMask.y);
      outgoingLight=mix(outgoingLight,outgoingLight*.032+vec3(.006,.007,.009),nose*skirt);
    `
        : ''
    }
    ${
      id === 0
        ? `
     // Recessed outlets at the rear wheel arches.
     vec2 vent=vec2(abs(wearMask.x)-.738,wearMask.y-.333);
     float cutout=max(abs(vent.x-.16*vent.y)-.102,abs(vent.y)-.056);
     float inlet=(1.-smoothstep(-.003,.003,cutout))*smoothstep(1.81,1.95,wearMask.z);
     float blade=smoothstep(.72,.93,fract(vent.y*29.));
     outgoingLight=mix(outgoingLight,vec3(.008+.035*blade),inlet);
     outgoingLight*=1.-.94*(1.-smoothstep(.325,.375,wearMask.y))*smoothstep(2.13,2.18,wearMask.z)*(1.-smoothstep(.3,.4,abs(wearMask.x)));
    `
        : ''
    }
    #include <opaque_fragment>
  `,
      )
}
