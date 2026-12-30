import test from 'node:test'
import assert from 'node:assert/strict'
import {processOptics,interaction} from '../web/process-optics.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`)
const base={method:'fusion',join:4,cross:80,other:0,absorption:0,reflection:0,
  radiation:1,phase:90,launch:'A',length1:2,length2:2,bend1:0,bend2:0,
  atten1:0,atten2:0,connector1:0,connector2:0}
const gain=10**(-.1)
const result={input:1,flow:{launch:[1,0],entry:[1,0],mixed:[1,0],exit:[gain,0],leadGain:[1,1]},
  geometry:{one:{span:3},two:{span:3}},outputs:[gain,0],split:100,excess:1,
  trace:[[0,1,0],[2,0,1],[4,1,0]],warnings:[]}

test('draw follows the beat trace through a full exchange and back',()=>{
  const optics=processOptics(base,result)
  const mid=optics.frame({fuse:1,draw:.375,halfWaist:100,grip:351})
  near(mid.f,.5)
  near(mid.cross,100)
  near(mid.excess,.5)
  near(mid.power(.5)[0],.5)
  near(mid.power(.8)[1],Math.sqrt(gain))
  near(mid.outputs[1]+mid.jointLoss,1)
  assert.deepEqual(optics.at(0).outputs,[1,0])
  assert.deepEqual(optics.at(1).outputs,result.outputs)
  near(optics.at(1).cross,0)
})

test('manufacturing meters include simulated bend loss before the final frame',()=>{
  const r={...result,flow:{...result.flow,leadGain:[1,.75]}}
  for(const method of ['fusion','polish']){
    const mid=processOptics({...base,method,bendRadius2:15,bendTurns2:2},r).at(.5)
    assert.ok(mid.exit[1]>0)
    near(mid.outputs[1],.75*mid.exit[1])
    near(mid.outputs[0],mid.exit[0])
    near(mid.excess,-10*Math.log10(mid.exit[0]+.75*mid.exit[1]))
  }
})

test('automatic joint dB is included at intermediate manufacturing positions',()=>{
  const r={...result,geometry:{...result.geometry,automatic:{joint:{scattering:.3,absorption:.1}}}}
  for(const method of ['fusion','polish']){
    const mid=processOptics({...base,method},r).at(.5)
    near(mid.excess,.7)
    near(mid.outputs[0]+mid.outputs[1]+mid.jointLoss,1)
  }
})

test('polished approach uses calibrated endpoint and keeps transfer separate from loss',()=>{
  const c={...base,method:'polish',radiation:0,connector2:2}
  const r={...result,flow:{...result.flow,leadGain:[1,gain]},geometry:{...result.geometry,cross:40,other:1}}
  const optics=processOptics(c,r)
  const m=optics.frame({join:.75})
  near(m.cross,10)
  near(m.power(.499)[1],0)
  near(m.power(.5)[1],.1*10**(-.1/4))
  near(m.outputs[1],m.exit[1]*gain)
  near(m.exit[0]+m.exit[1]+m.jointLoss,1)
  near(interaction(c,.5),0)
})

test('accounts for phase, incoherent inputs, reverse launch and total reflection',()=>{
  const c={...base,method:'polish',radiation:0,cross:100}
  const r={...result,flow:{...result.flow,entry:[.5,.5],launch:[.5,.5]}}
  const at=launch=>processOptics({...c,launch},r).at(.5)
  near(at('Coherent').outputs[1],1)
  near(at('Incoherent').outputs[1],.5)
  assert.equal(at('Coherent').cross,null)
  const reverse={...result,flow:{...result.flow,entry:[0,1],launch:[0,1]}}
  near(processOptics({...c,launch:'B'},reverse).at(.2).cross,20)
  const dark={...result,flow:{...result.flow,exit:[0,0]},outputs:[0,0],excess:null,split:null}
  const end=processOptics({...base,reflection:100},dark).at(1)
  assert.equal(end.split,null)
  assert.equal(end.excess,null)
  near(end.jointLoss,1)
})

test('suppresses misleading intermediate readings on unresolved traces',()=>{
  const optics=processOptics(base,{...result,warnings:['Axial sampling is coarse']})
  assert.equal(optics.at(.5),null)
  assert.equal(optics.at(1).split,100)
})

test('mode overlap preserves the phase sign and ramps surface loss',()=>{
  const c={...base,method:'polish',launch:'Coherent',radiation:0}
  const r={...result,geometry:{...result.geometry,phaseRad:Math.PI,processDb:.2},
    flow:{...result.flow,entry:[.5,.5],launch:[.5,.5]}}
  const optics=processOptics(c,r)
  near(optics.at(.25).mixed[1],1)
  near(optics.at(.75).mixed[1],0)
  near(optics.at(.75).excess,.15)
})
