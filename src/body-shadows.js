import * as T from 'three'
import { shadeShader } from './cabin-shadows.js'

// A small, sun-aligned second map keeps sub-centimetre shadows stable while
// the larger map continues to cover stands, trees and approaching traffic.
export function bodyShadows(renderer, scene, sun) {
  const view = new T.OrthographicCamera(-3, 3, 3, -3, 0.05, 7)
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  view.layers.set(6)
  const focus = new T.Vector3()
  const uniforms = {
    shadeDepth: { value: null },
    shadeView: { value: new T.Matrix4() },
    texel: { value: 0 },
  }
  const fitted = new WeakSet()
  function fit(car) {
    car.traverse((o) => {
      if (!o.isMesh || o.material.transparent || !o.material.isMeshStandardMaterial) return
      o.layers.enable(6)
      const mat = o.material
      // Clones of the same wheel share a material. Keep them on the scene
      // map when they lie outside the player vehicle's light volume.
      if (fitted.has(mat)) return
      fitted.add(mat)
      const before = mat.onBeforeCompile,
        key = mat.customProgramCacheKey()
      mat.customProgramCacheKey = () => key + '-near'
      mat.onBeforeCompile = (shader) => {
        before.call(mat, shader)
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader =
          'varying vec3 shellPoint;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\n shellPoint=(modelMatrix*vec4(transformed,1.)).xyz;',
          )
        shader.fragmentShader =
          'varying vec3 shellPoint;\n' +
          shadeShader +
          shader.fragmentShader.replace(
            '#include <lights_fragment_end>',
            `
          #include <lights_fragment_end>
          float sunlight=sunVisibility(shellPoint);
          reflectedLight.directDiffuse*=sunlight;
          reflectedLight.directSpecular*=sunlight;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularDirect*=sunlight;
          #endif
          `,
          )
      }
      mat.needsUpdate = true
    })
  }
  function update(car, q, cam) {
    uniforms.texel.value = 0
    // The cockpit has its own shadow pass.
    if (!q || cam === 3) return
    const n = q === 2 ? 1536 : 768
    target.setSize(n, n)
    focus.copy(car.position)
    focus.y += 0.72
    view.position.copy(focus).addScaledVector(sun, 3.55)
    view.lookAt(focus)
    view.updateMatrixWorld()
    uniforms.shadeView.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)
    const previous = renderer.getRenderTarget(),
      prior = scene.overrideMaterial
    const shadows = renderer.shadowMap.autoUpdate
    try {
      scene.overrideMaterial = car.sunDepth
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, view)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate = shadows
      scene.overrideMaterial = prior
    }
    uniforms.shadeDepth.value = target.depthTexture
    uniforms.texel.value = 1 / n
  }
  return { fit, update }
}
