import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { diffuseSky, canopyMask, lightWoodland } from '../src/r2/ground.js'

test('uniform radiance integrates to itself and excludes the ground hemisphere', () => {
  const width = 32,
    height = 16
  const data = new Uint16Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const color = i < (width * height) / 2 ? [6, 6, 6, 1] : [1, 0.5, 0.25, 1]
    data.set(color.map(T.DataUtils.toHalfFloat), i * 4)
  }
  const sky = diffuseSky({ image: { data, width, height } }, 2)
  assert.ok(sky.distanceTo(new T.Vector3(2, 1, 0.5)) < 1e-6)
})

test('tree roots occlude a local part of the verge without changing Legacy textures', () => {
  const center = new T.Vector3(130, 0, 60)
  const roots = canopyMask(center)
  const scan = new T.Texture()
  const mat = new T.MeshStandardMaterial({ map: scan })
  roots.apply(mat, { grass_groundDiffuse: scan, grass_path_2Diffuse: scan })
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  mat.onBeforeCompile(shader)
  assert.notEqual(mat.map, scan)
  assert.equal(scan.anisotropy, 1)
  const { data, width } = shader.uniforms.buried.value.image
  const i = (width * width) / 2 + width / 2
  roots.add(center, 0.2)
  assert.equal(data[i], 0)
  roots.add(center, 12)
  const shade = data[i]
  assert.ok(shade > 0 && shade < 255)
  assert.equal(data[i + 20], 0)
  roots.add(center, 12)
  assert.ok(data[i] > shade)
})

test('near crowns that reuse a distant shader bind sky lighting once', () => {
  const make = () => new T.MeshLambertMaterial({ map: new T.Texture(), alphaTest: 0.2 })
  const far = make(),
    near = make()
  near.onBeforeCompile = (shader) => far.onBeforeCompile(shader)
  const plot = new T.Group()
  for (const mat of [near, far]) plot.add(new T.InstancedMesh(new T.BufferGeometry(), mat, 1))
  lightWoodland(plot, new T.Vector3(1, 1, 1))
  const shader = { uniforms: {}, fragmentShader: '#include <opaque_fragment>' }
  near.onBeforeCompile(shader)
  assert.equal(shader.fragmentShader.split('uniform vec3 forestLight').length, 2)
})
