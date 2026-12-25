import * as T from 'three'
import { frame } from './race.js'

// A stationary light frustum covers the entire climb. Unlike the near shadow,
// this depth is recalculated only when the solar direction changes. The two
// passes share geometry, including the cutout masks of the foliage.
export function sectorSun(course) {
  const size = 2048
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType)
  const target = new T.WebGLRenderTarget(size, size, { depthTexture: depth })
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1200)
  camera.layers.set(8)
  const direction = new T.Vector3()
  const coverage = { value: 0 },
    lightSpace = { value: new T.Matrix4() },
    visibility = { value: null }
  const sunOrigin = { value: new T.Vector3() }
  const casters = [],
    passes = new Map(),
    receivers = new Set()
  course.traverse((mesh) => {
    if (!mesh.isMesh || (!mesh.userData.sector && !mesh.name.startsWith('Ardennes '))) return
    const mats = [mesh.material].flat()
    for (const m of mats) if (m.isMeshStandardMaterial && !m.transparent) receivers.add(m)
    if (!mesh.userData.landmark && !mesh.name.startsWith('Ardennes ')) return
    const m = mats[0]
    if (m.isMeshBasicMaterial) return
    const mask = m.alphaTest ? m.map : null
    if (!passes.has(mask))
      passes.set(
        mask,
        new T.MeshDepthMaterial({ side: T.DoubleSide, map: mask, alphaTest: m.alphaTest, colorWrite: false }),
      )
    mesh.layers.enable(8)
    casters.push([mesh, mesh.material, passes.get(mask)])
  })
  for (const mat of receivers) {
    const base = mat.onBeforeCompile,
      key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-sector-sun'
    mat.onBeforeCompile = (shader) => {
      base.call(mat, shader)
      Object.assign(shader.uniforms, {
        sectorCoverage: coverage,
        sectorVisibility: visibility,
        sectorSpace: lightSpace,
        sunOrigin,
      })
      shader.vertexShader =
        'varying vec3 sectorPoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        vec4 localCaster=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          localCaster=instanceMatrix*localCaster;
        #endif
        sectorPoint=(modelMatrix*localCaster).xyz;`,
        )
      shader.fragmentShader =
        `
        varying vec3 sectorPoint;
        uniform mat4 sectorSpace;
        uniform vec3 sunOrigin;
        uniform sampler2D sectorVisibility;
        uniform float sectorCoverage;
        float sectorLight(){
          float strength=sectorCoverage*smoothstep(24.,51.,distance(sectorPoint,sunOrigin));
          if(strength<.001)return 1.;
          vec3 clip=(sectorSpace*vec4(sectorPoint,1.)).xyz*.5+.5;
          if(any(lessThan(clip,vec3(.001)))||any(greaterThan(clip,vec3(.999))))return 1.;
          const float resolution=${size}.;
          vec2 offset=fract(clip.xy*resolution-.5);
          vec2 origin=clip.xy-offset/resolution;
          vec4 stored=vec4(
            texture2D(sectorVisibility,origin).x,
            texture2D(sectorVisibility,origin+vec2(1.,0.)/resolution).x,
            texture2D(sectorVisibility,origin+vec2(0.,1.)/resolution).x,
            texture2D(sectorVisibility,origin+vec2(1.)/resolution).x);
          vec4 blocked=1.-smoothstep(vec4(clip.z-.00073),vec4(clip.z-.00024),stored);
          vec2 horiz=mix(blocked.xz,blocked.yw,offset.x);
          return 1.-strength*mix(horiz.x,horiz.y,offset.y);
        }
      ` +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `
        #include <lights_fragment_end>
        float farSun=sectorLight();
        reflectedLight.directDiffuse*=farSun;
        reflectedLight.directSpecular*=farSun;`,
        )
    }
  }
  function update(renderer, sun, eye, weight) {
    coverage.value = weight
    sunOrigin.value.copy(eye)
    if (!weight || sun.equals(direction)) return
    const center = frame(960).p
    camera.position.copy(center).addScaledVector(sun, 600)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const bounds = new T.Box3()
    for (let s = 620; s <= 1300; s += 10)
      for (const x of [-105, 105])
        for (const h of [-18, 34]) {
          bounds.expandByPoint(frame(s).at(x, h).applyMatrix4(camera.matrixWorldInverse))
        }
    Object.assign(camera, {
      left: bounds.min.x,
      right: bounds.max.x,
      bottom: bounds.min.y,
      top: bounds.max.y,
    })
    camera.updateProjectionMatrix()
    lightSpace.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const previous = renderer.getRenderTarget(),
      auto = renderer.shadowMap.autoUpdate
    try {
      for (const [mesh, , pass] of casters) mesh.material = pass
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(course, camera)
      direction.copy(sun)
      visibility.value = depth
    } finally {
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate = auto
      for (const [mesh, mat] of casters) mesh.material = mat
    }
  }
  return {
    update,
    dispose() {
      target.dispose()
      for (const mat of passes.values()) mat.dispose()
    },
  }
}
