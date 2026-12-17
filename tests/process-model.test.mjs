import test from 'node:test'
import assert from 'node:assert/strict'
import {processFrame} from '../web/process-model.js'

const base={clad1:125,clad2:125,core1:8.2,core2:8.2,waist:20,pitch:16,join:5.2,
  method:'fusion',angle:90,gap:.3,film:.1,offset:0,r1:25,r2:19,depth1:57,depth2:53}
const polish=t=>processFrame({...base,method:'polish'},t)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)

test('two independent curved cuts finish before rotation and contact',()=>{
  const straight=polish(0).fibers[0]
  near(straight.section(.5).center[2],straight.section(0).center[2])
  const first=polish(1.5),second=polish(2.5)
  assert.ok(first.fibers[0].removed>0&&first.fibers[0].removed<base.depth1)
  assert.equal(first.fibers[1].removed,0)
  assert.equal(second.fibers[0].removed,base.depth1)
  assert.equal(second.angle,0)
  assert.ok(second.fibers[1].removed>0&&second.fibers[1].removed<base.depth2)
  const turning=polish(3.5)
  assert.ok(turning.angle>0&&turning.angle<90&&turning.join===0)
  const end=polish(6)
  const [a,b]=end.fibers
  near(a.plane-b.plane,(base.gap+base.film)*end.scale)
  near(b.section(1).center[0],0)
  near(a.section(1).center[1],0)
  near(a.faceLength,2*Math.sqrt(50000*57-57**2)/1000)
  near(b.faceLength,2*Math.sqrt(38000*53-53**2)/1000)
  near(b.remaining,5.4)
  for(const f of [a,b]){
    for(const p of f.shell.flat())assert.ok(f.side*(p[2]-f.plane)>-1e-8)
  }
})

test('heat precedes fusion, carriages pull apart and waist cools',()=>{
  const at=t=>processFrame(base,t)
  const start=at(0),hot=at(2),fused=at(3),draw=at(3.5),end=at(6)
  assert.equal(start.heat,0)
  assert.equal(hot.heat,1)
  assert.equal(hot.fuse,0)
  assert.equal(fused.fuse,1)
  assert.equal(fused.grip,start.grip)
  assert.ok(draw.grip>start.grip&&draw.grip<end.grip)
  assert.equal(end.heat+end.heater+end.clampOpacity,0)
  const waist=end.fibers[0].section(.5)
  assert.ok(waist.radius<fused.fibers[0].section(.5).radius)
  near(waist.center[2]/waist.radius,base.pitch/base.waist)
  assert.ok(processFrame({...base,join:9},5).halfWaist>end.halfWaist)
  assert.equal(end.step,5)
})
