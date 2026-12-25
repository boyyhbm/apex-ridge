import * as T from 'three'

// A 2.4 m light frustum works in cabin space, independently of the shadow
// cascade that follows the road. Only the opaque interior casts into it.
export function cabinShadows(root, flexible, turn) {
  const scene = new T.Scene()
  const view = new T.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, 0.1, 3.5)
  const focus = new T.Vector3(0.215, -0.04, -0.632)
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  const fabric = depth.clone()
  fabric.onBeforeCompile = (shader) => {
    shader.uniforms.turn = turn
    shader.vertexShader =
      'uniform float turn;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       float a=-turn*smoothstep(.047,.332,position.z);
       transformed.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*transformed.xy;
    `,
      )
  }
  root.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshStandardMaterial) return
    const proxy = new T.Mesh(o.geometry, flexible.includes(o.material) ? fabric : depth)
    proxy.matrixAutoUpdate = false
    proxy.userData.source = o
    scene.add(proxy)
  })
  const uniforms = {
    shadeDepth: { value: null },
    shadeView: { value: new T.Matrix4() },
    texel: { value: 0 },
  }
  let elapsed = 1
  function update(renderer, q, dt, sun, inverse) {
    if (!q) {
      uniforms.texel.value = 0
      elapsed = 1
      return
    }
    elapsed += dt
    const n = q === 2 ? 1024 : 512
    if (dt > 0 && elapsed < 1 / (q === 2 ? 60 : 30) && target.width === n) return
    elapsed = 0
    target.setSize(n, n)
    view.position.copy(focus).addScaledVector(sun, 1.8)
    view.lookAt(focus)
    view.updateMatrixWorld()
    uniforms.shadeView.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)
    root.updateWorldMatrix(false, true)
    for (const obj of scene.children) {
      const o = obj.userData.source
      // Hidden trim can be several groups down inside another model.
      obj.visible = o.visible
      for (let parent = o.parent; parent && obj.visible; parent = parent.parent) {
        obj.visible = parent.visible
        if (parent === root) break
      }
      if (!obj.visible) continue
      obj.matrix.multiplyMatrices(inverse, o.matrixWorld)
      obj.matrixWorldNeedsUpdate = true
    }
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene, view)
    renderer.setRenderTarget(previous)
    uniforms.shadeDepth.value = target.depthTexture
    uniforms.texel.value = 1 / n
  }
  return { uniforms, update }
}

export const shadeShader = `
  uniform sampler2D shadeDepth;
  uniform mat4 shadeView;
  uniform float texel;
  float sunVisibility(vec3 p){
    if(texel==0.)return 1.;
    vec3 uvw=(shadeView*vec4(p,1.)).xyz*.5+.5;
    if(any(lessThan(uvw,vec3(0.)))||any(greaterThan(uvw,vec3(1.))))return 1.;
    // Compare each depth against the local receiver plane to prevent stripes
    // under grazing light. Bound the slope across silhouette discontinuities.
    vec3 n=cross(dFdx(uvw),dFdy(uvw));
    vec2 gradient=clamp(-n.xy*sign(n.z)/max(1.e-12,abs(n.z)),vec2(-4.),vec2(4.));
    vec2 centre=floor(uvw.xy/texel)+.5;
    float sum=0.;
    float total=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 uv=(centre+vec2(float(i),float(j)))*texel;
      vec2 diff=uv-uvw.xy;
      float w=max(0.,2.15-dot(diff,diff)/(texel*texel));
      float blocker=texture2D(shadeDepth,uv).r;
      float z=uvw.z+dot(diff,gradient);
      float bias=.00021+texel*(.36+.38*length(gradient));
      sum+=w*smoothstep(z-1.6*bias,z-bias,blocker);
      total+=w;
    }
    return sum/total;
  }
`
