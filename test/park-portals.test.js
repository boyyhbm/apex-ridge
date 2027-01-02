import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group, PerspectiveCamera} from 'three'
import {visibility} from '../living/cells.js'
import {place} from '../living/scene.js'
import {park} from '../living/registry.js'

const shots=JSON.parse(readFileSync(new URL('../living/shots.json',import.meta.url)))
function parkView() {
  const c={camera:new PerspectiveCamera(35,16/9,.06,3350),spaces:{}}
  for(const z of park){
    const group=new Group()
    group.position.fromArray(z.position)
    group.rotation.y=z.rotation
    c.spaces[z.id]={group}
  }
  const cells=visibility(c)
  return (i,w=1920,h=1080,angle=0)=>{
    const pose=shots[i-1][1].slice()
    pose[4]+=angle
    place(c.camera,pose,w,h)
    cells.update(pose)
    return {...c.view}
  }
}

test('the apron occludes exterior receivers without clipping a second open garage door',()=>{
  const view=parkView()
  const workshop=view(5)
  assert.equal(workshop.cell,'bay4')
  assert.equal(workshop.singleBay,false)
  assert.equal(view(18).singleBay,true)
  assert.equal(view(5,1920,1080,.92).cell,'bay5')
  assert.equal(view(5,1920,1080,1.24).cell,'outdoor')
  assert.equal(view(4).cell,'outdoor')
  assert.equal(view(19).cell,'salon')
  assert.equal(view(2).cell,'outdoor')
})
test('conservative portal mask releases the exterior on wide and upright views',()=>{
  const view=parkView()
  for (const [w,h] of [[640,360],[1920,1080],[390,844],[3440,1440]]) {
    assert.equal(view(4,w,h).interior,null)
    assert.equal(view(18,w,h,Math.PI).singleBay,false)
    assert.equal(view(1,w,h).interior,null)
  }
  // With the top edge of the frame above the lintel the mountains remain in view.
  assert.equal(view(5,390,844).interior,null)
})
