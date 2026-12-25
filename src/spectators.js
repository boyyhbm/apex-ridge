import * as T from 'three'

// One seated figure instanced across each short block. The third attribute
// distinguishes shirt, trousers, bare skin, hair, cap, glasses and forearms.
function seated() {
  const pos = [],
    region = [],
    index = []
  function sections(material, rows, segments = 7) {
    const from = pos.length / 3
    rows.forEach(([y, x, z, w, d], row) => {
      for (let j = 0; j < segments; j++) {
        const a = (j * 2 * Math.PI) / segments
        pos.push(x + w * Math.sin(a), y, z + d * Math.cos(a))
        region.push(material)
        if (row) {
          const p = from + (row - 1) * segments + j,
            q = from + (row - 1) * segments + ((j + 1) % segments)
          index.push(p, q, p + segments, q, q + segments, p + segments)
        }
      }
    })
  }
  sections(
    0,
    [
      [0.02, 0, 0, 0.165, 0.118],
      [0.21, 0, 0.049, 0.18, 0.114],
      [0.486, 0, 0.065, 0.201, 0.133],
      [0.554, 0, 0.074, 0.164, 0.081],
      [0.57, 0, 0.085, 0.056, 0.076],
    ],
    9,
  )
  sections(
    2,
    [
      [0.51, 0, 0.088, 0.058, 0.056],
      [0.59, 0, 0.107, 0.064, 0.073],
      [0.64, 0, 0.111, 0.084, 0.093],
      [0.725, 0, 0.094, 0.093, 0.108],
      [0.785, 0, 0.085, 0.065, 0.079],
      [0.799, 0, 0.085, 0.01, 0.022],
    ],
    8,
  )
  sections(
    3,
    [
      [0.695, 0, 0.067, 0.094, 0.094],
      [0.757, 0, 0.093, 0.099, 0.108],
      [0.797, 0, 0.091, 0.081, 0.084],
      [0.812, 0, 0.091, 0, 0],
    ],
    8,
  )
  sections(
    4,
    [
      [0.724, 0, 0.127, 0.106, 0.152],
      [0.741, 0, 0.116, 0.104, 0.163],
      [0.75, 0, 0.11, 0.08, 0.08],
    ],
    7,
  )
  sections(
    5,
    [
      [0.65, 0, 0.18, 0.084, 0.027],
      [0.683, 0, 0.18, 0.093, 0.032],
      [0.69, 0, 0.18, 0.028, 0.022],
    ],
    7,
  )
  for (const s of [-1, 1]) {
    sections(
      1,
      [
        [-0.38, s * 0.116, 0.326, 0.04, 0.05],
        [-0.005, s * 0.114, 0.349, 0.067, 0.071],
        [0.092, s * 0.09, 0.207, 0.082, 0.211],
        [0.125, s * 0.081, 0.112, 0.081, 0.129],
      ],
      6,
    )
    sections(
      0,
      [
        [0.33, s * 0.203, 0.132, 0.066, 0.071],
        [0.484, s * 0.187, 0.085, 0.063, 0.078],
        [0.537, s * 0.147, 0.062, 0.047, 0.05],
      ],
      6,
    )
    sections(
      6,
      [
        [0.312, s * 0.201, 0.136, 0.057, 0.061],
        [0.345, s * 0.204, 0.123, 0.064, 0.062],
      ],
      6,
    )
    sections(
      7,
      [
        [0.31, s * 0.201, 0.134, 0.05, 0.058],
        [0.349, s * 0.183, 0.231, 0.046, 0.062],
        [0.39, s * 0.101, 0.327, 0.036, 0.055],
        [0.41, s * 0.086, 0.356, 0.025, 0.02],
      ],
      6,
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('region', new T.Float32BufferAttribute(region, 1))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

export function spectators(scene, wind) {
  const blocks = [],
    figure = seated(),
    dummy = new T.Object3D()
  let seed = 3412
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const fabric = new T.MeshLambertMaterial({ side: T.DoubleSide })
  fabric.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind;attribute float region;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      float f=fract(sin(dot(mod(anchor.xz,31.),vec2(12.13,71.73)))*234.2);
      float mood=sin(f*53.+wind*(.84+f));
      float skin=fract(f*9.823);
      vec3 shirt=vColor.rgb;
      if(region>1.5)vColor.rgb=mix(vec3(.124,.052,.025),vec3(.69,.391,.219),skin);
      if(region==1.)vColor.rgb=mix(vec3(.014,.019,.027),vec3(.11,.157,.21),f);
      if(region==3.)vColor.rgb=mix(vec3(.012,.008,.005),vec3(.32,.204,.111),pow(fract(f*12.),3.));
      if(region==4.){
        vColor.rgb=shirt;
        if(f>.37)transformed=vec3(0.,.733,.1);
      }
      if(region==5.){
        vColor.rgb=vec3(.012,.015,.022);
        if(skin<.42)transformed=vec3(0.,.65,.115);
      }
      if(region==7.){
        float cheer=smoothstep(.6,.9,mood+f*.42);
        vec2 d=transformed.yz-vec2(.314,.132);
        float a=1.38*cheer;
        transformed.yz=vec2(.314,.132)+mat2(cos(a),-sin(a),sin(a),cos(a))*d;
      }
      float head=step(2.,region)*(1.-step(5.5,region));
      if(head>.5){
        float turn=.65*sin(17.*f+.84*wind)+.172;
        transformed.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*(transformed.xz-vec2(0.,.079))+vec2(0.,.079);
      }
      transformed.z+=mood*.039*smoothstep(.075,.59,position.y);
      transformed.y+=.015*mood*head;
      vColor.rgb*=mix(.47,1.,smoothstep(.07,.55,position.y));
    `,
      )
  }
  const palette = [
    0x941b14, 0xbf201c, 0x263850, 0xe4ded3, 0x1e2025, 0xa5825f, 0x46474c, 0xf2eee6, 0x162338, 0xd18d32,
    0x384132, 0x456bab, 0x088782,
  ]
  function fill(rows, plane, audience) {
    for (let start = 0; start < rows.length; start += 36) {
      const group = rows.slice(start, start + 36)
      const far = new T.InstancedMesh(plane, audience, group.length)
      const people = new T.InstancedMesh(figure, fabric, group.length * 15)
      const dir = new T.Quaternion(),
        origin = new T.Vector3(),
        scale = new T.Vector3()
      let count = 0
      group.forEach(([matrix, shade], i) => {
        far.setMatrixAt(i, matrix)
        far.setColorAt(i, new T.Color(shade, shade, shade))
        matrix.decompose(origin, dir, scale)
        for (let j = 0; j < 15; j++) {
          if (rnd() < 0.18) continue
          dummy.position
            .set((j - 7) * 0.486, -0.22, -0.155 + 0.068 * rnd())
            .applyQuaternion(dir)
            .add(origin)
          dummy.quaternion.copy(dir)
          dummy.rotateY((rnd() - 0.5) * 0.49)
          const width = 0.83 + 0.24 * rnd()
          dummy.scale.set(width, 0.89 + 0.22 * rnd(), width)
          dummy.updateMatrix()
          people.setMatrixAt(count, dummy.matrix)
          people.setColorAt(
            count++,
            new T.Color(palette[Math.floor(rnd() * palette.length)]).multiplyScalar(
              shade * (0.73 + rnd() * 0.41),
            ),
          )
        }
      })
      people.layers.set(4)
      people.count = count
      people.receiveShadow = far.receiveShadow = true
      people.computeBoundingSphere()
      blocks.push({ people, far })
      scene.add(people, far)
    }
  }
  function update(position, quality) {
    for (const { people, far } of blocks) {
      const near =
        quality >= 2 &&
        people.boundingSphere.center.distanceToSquared(position) < (people.visible ? 48 : 40) ** 2
      people.visible = near
      far.layers.set(near ? 7 : 0)
    }
  }
  return { fill, update }
}
