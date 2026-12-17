import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jointMesh,projectMesh,camera,transferSamples} from '../web/joint-mesh.js'

const base={clad1:125,clad2:125,core1:8.2,core2:8.2,waist:20,pitch:16,
  method:'fusion',angle:90,gap:0,film:0,offset:0,r1:25,r2:25,depth1:57,depth2:57}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}))

test('fused lobe spacing, common seam and shoulders',()=>{
  const [a,b]=jointMesh(base)
  const ring=a.section(.5)
  near((ring.center[2]-b.section(.5).center[2])/(2*ring.radius),base.pitch/base.waist)
  near(ring.point(ring.alpha,ring.radius)[2],0)
  assert.ok(a.section(0).radius>ring.radius)
  assert.ok(a.section(1).center[2]>a.section(1).radius)
})

test('opposed cuts preserve the gap and do not cut the displayed cores',()=>{
  const c={...base,method:'polish',gap:1,film:2,depth2:55}
  const [a,b]=jointMesh(c)
  near(a.plane-b.plane,3*108/125)
  for(const f of [a,b]){
    for(const row of f.shell.concat(f.rod)){
      for(const [,,z] of row)assert.ok(f.side*(z-f.plane)>-1e-8)
    }
    near(f.shell[20][0][2],f.plane)
  }
  near(a.section(1).center[1],0)
  near(b.section(1).center[0],0)
  assert.ok(jointMesh(c,true)[0].plane>a.plane)
})

test('rotation preserves distances and projected core points stay registered',()=>{
  for(const angle of [0,.7,Math.PI/2,Math.PI]){
    const rotate=camera(angle,angle/2)
    near(Math.hypot(...rotate([3,4,12])),13)
    const [first]=projectMesh(jointMesh(base),angle,angle/2,.42)
    const a=first.rod[0][0],b=first.rod[0][12]
    first.point(0).forEach((x,i)=>near(x,(a[i]+b[i])/2))
  }
})

test('show signed power exchange only for resolved, nonzero transfer',()=>{
  const r={trace:[[0,1,0],[1,0,1],[2,1,0]],input:1,warnings:[]}
  assert.deepEqual([...new Set(transferSamples(r).map(a=>a.sign))],[1,-1])
  assert.deepEqual(transferSamples({...r,warnings:['Axial sampling is coarse']}),[])
  assert.deepEqual(transferSamples({...r,trace:[[0,1,0],[1,1,0]]}),[])
  assert.deepEqual(transferSamples({input:1,flow:{entry:[1,0],mixed:[.8,.2]}}),[{u:.5,sign:1,strength:.2}])
})
