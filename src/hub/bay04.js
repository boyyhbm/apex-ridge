import * as T from 'three'
import { linearComposite } from '../../fidelity/composite.js'
import { lamps, glazing } from '../../fidelity/optical.js'

// The reflected view is sampled only by the resin. Its floor receivers
// are removed during capture. Blur comes from the material roughness.
export function planar(renderer, scene) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null
  const rt = new T.WebGLRenderTarget(768, 432, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const mirror = new T.PerspectiveCamera(),
    matrix = new T.Matrix4(),
    flip = new T.Vector3(1, -1, 1),
    view = new T.Matrix4(), reflected = new T.Matrix4(),
    floor = new T.Box3(new T.Vector3(-5.4,-.01,-4.23),new T.Vector3(5.4,.02,7.65)),
    frustum = new T.Frustum(),
    clip = [new T.Plane(new T.Vector3(0, 1, 0), -.0001)]
  let last
  return {
    tex: rt.texture,
    dispose: () => rt.dispose(),
    matrix,
    draw(cam, aim, car) {
      // The garage is stationary and the resin is the only planar receiver.
      // Preserve the mirror on duplicate paints and when the floor is off-screen.
      if (car) {
        view.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
        if (!frustum.setFromProjectionMatrix(view).intersectsBox(floor)) return
        if (last===car && view.equals(reflected)) return
      }
      mirror.projectionMatrix.copy(cam.projectionMatrix)
      mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
      mirror.position.copy(cam.position).multiply(flip)
      mirror.up.set(0, -1, 0)
      mirror.lookAt(aim.clone().multiply(flip))
      mirror.layers.set(0)
      mirror.updateMatrixWorld()
      matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      const target = renderer.getRenderTarget(), planes = renderer.clippingPlanes
      try {
        renderer.clippingPlanes = clip
        renderer.setRenderTarget(rt)
        renderer.render(scene, mirror)
        reflected.copy(view)
        last=car
      } finally {
        renderer.setRenderTarget(target)
        renderer.clippingPlanes = planes
      }
    },
  }
}

// Shared with the preserved Visual Fidelity Lab. Both use the same local
// probe, shell, baked flux, coated windows, floor return and display LUT.
export function lightBay({r,scene,mirror,library,light,noCar,realtime,hdr,sky,transfer,building,tools,maps,car}) {
  const { surfaces, vehicleMaterial, mapped, fittings, world } = library
  const rig = lamps[light]
  hdr.mapping = T.EquirectangularReflectionMapping
  scene.environment = hdr
  // The area emitters illuminate surfaces in Cycles but do not appear in
  // primary rays of the panorama. Calibrate only the probe-lit receivers.
  scene.environmentIntensity = 1.53
  scene.environmentRotation.y = Math.PI / 2
  sky.mapping = T.EquirectangularReflectionMapping
  scene.background = sky
  scene.backgroundRotation.y = Math.PI / 2
  scene.backgroundIntensity = rig.sky
  if (transfer.byteLength !== 48 ** 3 * 4) throw Error('Display transfer size')
  const lut = new T.Data3DTexture(new Uint8Array(transfer), 48, 48, 48)
  lut.minFilter = lut.magFilter = T.LinearFilter
  lut.needsUpdate = true
  r.toneMapping = T.AgXToneMapping
  r.toneMappingExposure = 2 ** rig.ev
  const blend = linearComposite(r, lut, rig.ev, !realtime)
  const cache = new Map()
  function applyBay(obj,car,tools) {

    obj.traverse((mesh) => {
      if (!mesh.isMesh) return
      const apply = (m) => {
        if (cache.has(m)) return cache.get(m)
        const source = m
        // The small industrial fixture uses a thin diffuser. Screen transmission
        // for its cover would redraw the entire room in both the direct and mirror views.
        if (m.name === 'industrial_wall_lamp_glass') {
          m.transmission = 0
          m.transparent = true
          m.opacity = 0.39
          m.depthWrite = false
          m.forceSinglePass = true
        }
        if (['Opal', 'Task opal'].includes(m.name)) {
          m.emissive.setRGB(...(light === 'evening' ? [1, 0.731, 0.48] : [0.96, 0.982, 1]))
          m.emissiveIntensity = m.name === 'Opal' ? rig.tubes * 0.71 : rig.task * 0.34
        }
        if (obj === car || glazing[m.name]) m = vehicleMaterial(m)
        else if (surfaces[m.name]) mapped(m, maps, mirror)
        else if (m.name === 'Bed joint') {
          m.customProgramCacheKey = () => 'grout'
          m.onBeforeCompile = (s) => {
            world(s)
            Object.assign(s.uniforms, {
              groundLight: { value: maps.ground },
              openLight: { value: maps.empty },
              noCar,
            })
            s.fragmentShader =
              'uniform sampler2D groundLight;uniform sampler2D openLight;uniform bool noCar;\n' +
              s.fragmentShader.replace(
                '#include <opaque_fragment>',
                `
              vec2 pos=vec2((bayP.x+5.4)/10.8,(7.65-bayP.z)/11.88);
              vec3 e=noCar?texture2D(openLight,pos).rgb:texture2D(groundLight,pos).rgb;
              outgoingLight=diffuseColor.rgb*(exp2(9.*e)-1.)/8.;
              #include <opaque_fragment>`,
              )
          }
        } else if (obj === tools) fittings(m, maps)
        else if (!m.emissiveIntensity || m.emissive.getHex() === 0) {
          m.customProgramCacheKey = () => 'structural'
          m.onBeforeCompile = (s) => {
            world(s)
            s.fragmentShader = s.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
              // Daylight from east, occlusion at plane junctions. No change to baked receivers.
              float windowSide=smoothstep(-4.,4.,bayP.x);
              float closeToWall=min(bayP.x+5.3,min(bayP.z+4.21,7.62-bayP.z));
              float distanceToJoint=min(min(bayP.y,4.2-bayP.y),closeToWall);
              float edge=mix(.43,1.,smoothstep(.0,.32,distanceToJoint));
              outgoingLight*=mix(mix(.59,1.08,windowSide)*edge,2.4,smoothstep(4.5,8.,bayP.x));
              #include <opaque_fragment>`,
            )
          }
        }
        if (blend) {
          cache.set(source, m)
          return m
        }
        const setup = m.onBeforeCompile
        m.onBeforeCompile = (shader, renderer) => {
          setup.call(m, shader, renderer)
          shader.uniforms.viewTransform = { value: lut }
          // Keep the reflection framebuffer linear. Apply the saved Blender
          // view once, for final display, at the same EV as the path tracer.
          shader.fragmentShader =
            'uniform highp sampler3D viewTransform;\n' +
            shader.fragmentShader.replace(
              '#include <tonemapping_fragment>',
              `
            #ifdef TONE_MAPPING
              vec3 rgb=max(gl_FragColor.rgb*toneMappingExposure,vec3(0.));
              vec3 code=clamp(log2(1.+rgb*4096.)/17.,0.,1.);
              gl_FragColor.rgb=sRGBTransferEOTF(texture(viewTransform,(code*47.+.5)/48.)).rgb;
            #endif
           `,
            )
        }
        cache.set(source, m)
        return m
      }
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(apply) : apply(mesh.material)
      if (mesh.material.name === 'Polyaspartic') mesh.layers.set(1)
    })
    scene.add(obj)
  }

  for (const obj of [car, building, tools]) if (obj) applyBay(obj, car, tools)
  return {
    lut, blend, cache,
    addExhibit(obj) { applyBay(obj, obj, null) },
    dispose() {
      cache.clear()
      lut.dispose()
      blend?.dispose()
      mirror?.dispose()
    }
  }
}

export function bayLens(controller,controls,eye,canvas,pose) {
  const box = new T.Box3(new T.Vector3(-4.84, 0.12, -2.945), new T.Vector3(4.32, 3.217, 7.35))
  return () => {
    const p = controller.position.clone(),
      t = controls.target
    t.clamp(new T.Vector3(-2.51, 0.1, -2.51), new T.Vector3(2.51, 2.4, 2.8))
    let f = 1
    for (const k of ['x', 'y', 'z']) {
      const d = p[k] - t[k]
      if (Math.abs(d) > 0.0001) f = Math.min(f, ((d > 0 ? box.max : box.min)[k] - t[k]) / d)
    }
    eye.position.lerpVectors(t, p, f)
    eye.aspect = canvas.width / canvas.height
    eye.fov = T.MathUtils.radToDeg(2 * Math.atan(18 / (pose.mm * Math.min(1.81, eye.aspect) * f)))
    eye.fov = Math.min(94, eye.fov)
    eye.lookAt(t)
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld()
  }
}
