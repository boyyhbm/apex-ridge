import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {supportsBlocks} from '../living/surfaces.js'

test('Require a hardware block target and its sRGB variant',()=>{
  const etc=new Set(['WEBGL_compressed_texture_etc'])
  const bc=new Set(['WEBGL_compressed_texture_s3tc'])
  assert.ok(supportsBlocks(etc,'Mobile'))
  assert.ok(!supportsBlocks(bc,'Intel'))
  bc.add('WEBGL_compressed_texture_s3tc_srgb')
  assert.ok(supportsBlocks(bc,'Intel'))
  for (const sw of ['ANGLE (Mesa llvmpipe)','SwiftShader','Microsoft Basic Render Driver'])
    assert.ok(!supportsBlocks(etc,sw))
  assert.ok(!supportsBlocks(new Set(),'unknown'))
})

test('All park KTX2 images have sRGB ETC1S transfer, expected dimensions and complete mips',()=>{
  for(const name of ['asphalt','turf','alpine','stone','canopy','canopy-small']){
    const b=readFileSync(new URL('../living/media/'+name+'.ktx2',import.meta.url))
    assert.equal(b.subarray(0,12).toString('hex'),'ab4b5458203230bb0d0a1a0a')
    const width=name==='canopy'?1024:512, height=name.startsWith('canopy')?width*2:width
    assert.equal(b.readUInt32LE(20),width)
    assert.equal(b.readUInt32LE(24),height)
    assert.equal(b.readUInt32LE(44),1)
    assert.equal(b[b.readUInt32LE(48)+14],2)
    const levels=b.readUInt32LE(40)
    assert.equal(levels,1+Math.log2(height))
    for (let i=0;i<levels;i++){
      const offset=80+i*24
      const length=b.readBigUInt64LE(offset+8)
      assert.ok(length>0n && b.readBigUInt64LE(offset)+length<=b.length)
    }
  }
})
