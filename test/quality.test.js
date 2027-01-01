import test from 'node:test'
import assert from 'node:assert/strict'
import { distribution, grade, graphics, governor, profile } from '../living/adaptive.js'
import { intervals } from '../src/hub/lights-out.js'
test('Existing quality remains manual, corrupt values cannot request unbounded allocations',()=>{
  assert.equal(graphics({quality:4}).mode,'preset')
  assert.equal(graphics().mode,'auto')
  const s=graphics({mode:'custom',quality:0,battery:true,scale:28,shadows:32768,fps:120})
  const p=profile(s)
  assert.equal(p.fps,30)
  assert.equal(s.fps,120)
  assert.equal(p.shadows,2048)
  assert.equal(p.ceiling,1)
  assert.equal(profile(graphics({mode:'eco',quality:2})).level,0)
})
test('Real timing sample, output resolution, memory pressure and outliers influence calibration',()=>{
  const base={medianMs:1,p95Ms:1.5,pixels:1920*1080,memory:8,texture:8192,units:16,float:true}
  assert.equal(grade(base),3)
  assert.equal(grade({...base,p95Ms:70}),-1)
  assert.equal(grade({...base,memory:2}),-1)
  assert.equal(grade({...base,float:false}),0)
  assert.deepEqual(distribution([1,2,null,5,50,100]),{samples:5,medianMs:5,p95Ms:100,p99Ms:100,low1Fps:10,longFrames:1})
})
test('Frame cadence and idle budget are independent from 3D resolution, with hysteresis',()=>{
  for (const fps of [30,60,90,120,0]){
    const g=governor(profile(graphics({quality:1,fps})))
    const count=idle=>Array.from({length:240},(_,i)=>g.permit(1000*i/240,idle)).filter(Boolean).length
    assert.ok(Math.abs(count(false)-(fps||240))<=1)
    g.reset()
    assert.ok(count(true)<=13)
  }
  let t=10
  const g=governor(profile(graphics({quality:2})))
  for(let n=0;n<16;n++)g.sample(t+=35,false)
  assert.equal(g.scale,1)
  for(let n=0;n<15;n++)g.sample(t+=35,false)
  assert.equal(g.scale,.91)
  for(let n=0;n<80;n++)g.sample(t+=91,true)
  assert.equal(g.scale,.91)
  for(let n=0;n<100;n++)g.sample(t+=16.666,false)
  assert.ok(g.scale>.91)
})
test('Join in progress and delayed room messages never replay lights after the server start',()=>{
  assert.deepEqual(intervals(3500).map(x=>[x.label,x.from]),[[4,0],[3,500],[2,1500],[1,2500],['СТАРТ',3500]])
  assert.deepEqual(intervals(810),[{label:1,from:0,to:810},{label:'СТАРТ',from:810,to:1580}])
  assert.deepEqual(intervals(-200),[{label:'СТАРТ',from:0,to:570}])
  assert.deepEqual(intervals(-4000),[])
})

import { gridPresent, gridFrame } from '../src/hub/lights-out.js'
test('A slow GL queue cannot consume the countdown or hold the live view',async()=>{
  let t=0,released=0
  const gl={fenceSync:()=>1,flush(){},TIMEOUT_EXPIRED:9,clientWaitSync:()=>t<220?9:0,deleteSync(){released++}}
  const wait=async()=>{t+=20}
  assert.equal(await gridPresent(gl,()=>true,()=>t,wait),true)
  assert.equal(t,220)
  assert.equal(await gridPresent(gl,()=>true,()=>t,wait),false)
  assert.equal(released,2)
  assert.equal(gridFrame(true,'countdown',2,'1','1'),false)
  assert.equal(gridFrame(true,'countdown',1,'1','2'),true)
  assert.equal(gridFrame(true,'live',2,'1','1'),true)
  assert.equal(gridFrame(true,'countdown',0,'1','1'),true)
  assert.equal(gridFrame(false,'countdown',2,'1','1'),true)
  t=0
  assert.equal(await gridPresent(gl,()=>t<40,()=>t,wait),false)
  assert.equal(t,40)
})

import { gridInput } from '../src/hub/lights-out.js'
import { KeyboardInput } from '../src/input.js'
test('A held accelerator survives a pending start-grid fence and releases before green',()=>{
  const keys=new KeyboardInput()
  const send=(state,hidden,active,down,time)=>{
    if(gridInput(state,hidden,active)) keys.enqueue('KeyW',down,time)
  }
  send('loading',true,true,true,1)
  send('loading',false,false,true,2)
  send('menu',false,true,true,3)
  assert.equal(keys.sample(4).gas,0)
  send('loading',false,true,true,5)
  assert.equal(keys.sample(250).gas,1)
  send('loading',false,true,false,280)
  assert.equal(keys.sample(320).gas,0)
  send('loading',false,true,true,350)
  assert.equal(keys.sample(1200).gas,1)
  send('race',false,true,false,1300)
  assert.equal(keys.sample(1350).gas,0)
})
