import { groves } from './canopy.js'
import { fleet } from './fleet.js'
import { understory } from './exhibits.js'
import * as T from 'three'
import {sequence, sin, cos} from './fabric.js'

export function logistics(c) {
  const trees = [],
    vehicles = [],
    rand = sequence(1144)
  c.car = (w, x, z, a, y, role) => {
    vehicles.push({ role, p: w.world(x, z, y), a: w.angle + a })
    if (role !== 'heritage') w.spot(x, z, 4.9, 5.8, y + 0.018)
  }
  c.plant = (w, x, z, h, type, y = 0) => {
    const p = w.world(x, z, y)
    trees.push({ p, h, type, rotation: rand() * 6.28, shade: rand() })
    if (Math.hypot(x, z) < 130) w.spot(x, z, h * 1.12, h * 0.96, 0.116)
  }
  c.populate = () => {
    c.shadeStand(trees)
    const wind = { value: 0 }
    const actual = new Set()
    const beds = understory(c, trees, actual)
    const updateGroves = groves(c, trees, actual, wind)
    const sprites = [], batches = new Map()
    for (const tree of trees) {
      if(actual.has(tree))continue
      const [x,,z]=tree.p, local=Math.hypot(x,z)<355
      const key=[tree.type,local,Math.floor(x/192),Math.floor(z/192)].join()
      if(!batches.has(key))batches.set(key,{type:tree.type,local,items:[]})
      batches.get(key).items.push(tree)
    }
    const leaves = (type, local) => {
      const m = new T.MeshLambertMaterial({
        map: c.tex[type],
        alphaTest: .216,
        side: T.DoubleSide,
        alphaToCoverage: false,
      })
      m.onBeforeCompile = (s) => {
        s.uniforms.breeze = wind
        s.vertexShader =
          'uniform float breeze;varying float seedVar;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `
     #include <begin_vertex>
     seedVar=fract(sin(dot(instanceMatrix[3].xz,vec2(2.33,9.24)))*713.);
     transformed.x+=.009*uv.y*uv.y*sin(breeze*1.91+instanceMatrix[3].x*.24+uv.y);
     transformed.x+=(seedVar-.5)*.24*uv.y;
     transformed.x*=1.+.27*(seedVar-.5)*sin(uv.y*5.7);
     vec2 right=normalize(vec2(viewMatrix[0].x,viewMatrix[2].x));
     transformed.xz=right*transformed.x;
     float tilt=smoothstep(.57,.98,viewMatrix[1].z);
     transformed.xz+=vec2(right.y,-right.x)*(uv.y-.27)*tilt*.83;
    `,
          )
        s.fragmentShader = 'varying float seedVar;\n'+s.fragmentShader.replace(
          '#include <alphatest_fragment>',`
          // A crooked lower bough is more natural than a horizontal cut at grade.
          float lowEdge=smoothstep(.018,.19,vMapUv.y);
          diffuseColor.a*=mix(clamp(1.13-abs(vMapUv.x-.5)*4.7,0.,1.),1.,lowEdge);
          #include <alphatest_fragment>
          `
        ).replace(
          '#include <opaque_fragment>',
          `
     float light = max(dot(outgoingLight,vec3(.26,.64,.1)),0.);
     vec3 tone=vec3(1.,1.,1.);
     ${type === 'oak' ? `tone=vec3(.93,1.02,.66)*pow(max(vec3(.002),diffuseColor.rgb),vec3(.622));` : `tone=vec3(.61,.79,.69)*pow(max(vec3(.001),diffuseColor.rgb),vec3(.86));`}
     float rel=clamp(light/(.001+dot(diffuseColor.rgb,vec3(.26,.64,.1))),.02,2.);
     float radial=1.-abs(vMapUv.x-.5)*1.85;
     float crown=mix(.36,1.25,vMapUv.y)*(.72+.33*radial);
     vec3 skylight=vec3(.89,.99,1.12);
     #if NUM_DIR_LIGHTS > 0
       float diffuseSun=dot(directionalLights[0].color,vec3(.2126,.7152,.0722));
       float flank=(.5-vMapUv.x)*directionalLights[0].direction.x;
       float rake=.52+vMapUv.y*.48-.56*flank;
       tone*=mix(vec3(.72,.86,1.16),vec3(1.06,1.02,.81),seedVar);
       outgoingLight=tone*crown*(
         skylight*(.035+.31*min(rel,1.))+
         directionalLights[0].color*.146*rake*(.48+.52*min(rel,1.)) );
     #else
       outgoingLight=tone*crown*rel;
     #endif

     #include <opaque_fragment>
    `,
        )
      }
      m.customProgramCacheKey = () => type + local
      return m
    }
    const mats = {}, plane = new T.PlaneGeometry(1,1,1,4).translate(0,.5,0)
    for (const {items,local,type} of batches.values()) {
      const mat=mats[type]??=leaves(type,local)
      const obj=new T.InstancedMesh(plane,mat,items.length)
      obj.name='Forest / '+(local?'fringe':'skyline')+' / '+type
      const mount=new T.Object3D()
      items.forEach(({p,h,rotation,shade},j)=>{
        mount.position.set(...p)
        const shape=(type==='fir'?.54:.889)*(.66+rotation*.097)
        mount.scale.set(h*shape,h,h*shape)
        mount.updateMatrix()
        obj.setMatrixAt(j,mount.matrix)
        obj.setColorAt(j,new T.Color(.58+.84*shade,.67+.53*shade,.57+.31*shade))
      })
      obj.receiveShadow=local
      obj.computeBoundingSphere()
      c.scene.add(obj)
      sprites.push({obj,items,base:local?obj.instanceMatrix.array.slice():null})
    }
    const cars = fleet(c, vehicles)
    c.life = (t, camera, night) => {
      wind.value = t
      beds(camera, t)
      const p = c.flags.attributes.position
      for (let i = 0; i < p.count; i++)
        p.setZ(
          i,
          p.getX(i) *
            0.146 *
            (sin(4.5 * t - p.getX(i) * 2.65 + p.getY(i) * 0.41) + 0.3 * cos(6 * t - p.getX(i))),
        )
      p.needsUpdate = true
      updateGroves(camera)
      for(const {obj,items,base}of sprites){
        obj.visible=obj.boundingSphere.center.distanceTo(camera.position)-obj.boundingSphere.radius < 400*c.q.density+670
        if(!obj.visible||!base)continue
        const packed=obj.instanceMatrix.array
        let changed=false
        for(let i=0;i<items.length;i++){
          const cover=items[i].geometry||0, k=i*16, width=base[k]*(1-cover)
          if(Math.abs(packed[k]-width)<.0001)continue
          packed[k]=packed[k+10]=width
          packed[k+5]=base[k+5]*(1-cover*.39)
          changed=true
        }
        if(changed)obj.instanceMatrix.needsUpdate=true
      }
      cars(t, night)
    }
  }
}
