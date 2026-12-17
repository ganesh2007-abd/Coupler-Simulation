import {dot,line} from './joint-scene.js'

const between=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
const phase=x=>x-Math.floor(x)
const mint='#83ffe0',red='#ff786e'

function flare(ctx,point,r,color){
  const [x,y]=point
  const soft=ctx.createRadialGradient(x,y,0,x,y,r)
  soft.addColorStop(0,'#ffffff')
  soft.addColorStop(.2,color)
  soft.addColorStop(1,color+'00')
  dot(ctx,point,r,soft)
}

// Work in the same projected core coordinates as the moving glass. The
// two optical reference planes are immediately before and after the joint.
export function processLight(ctx,project,m,state,colors,fit){
  const center=(i,u)=>project(m.fibers[i].section(u).center)
  const size=Math.max(.7,fit)
  const t=m.t*2.6
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  const n=128
  const samples=Array.from({length:n+1},(_,j)=>state?.power(j/n))
  for(let i=0;i<2;i++){
    const color=colors[i]
    const points=samples.map((_,j)=>center(i,j/n))
    // Superimpose a steady guided beam and short, synchronized wave packets.
    for(let j=1;j<=n;j++){
      const power=samples[j-1]?.[i]
      if(!power)continue
      const brightness=Math.sqrt(power/state.input)
      const segment=[points[j-1],points[j]]
      ctx.globalAlpha=Math.min(1,brightness*.46)
      line(ctx,segment,color,9*size)
      ctx.globalAlpha=Math.min(1,brightness*.88)
      line(ctx,segment,'#dfffff',2.3*size)
    }
    for(let k=0;k<6;k++){
      const u=(k+phase(t*6))/6
      const power=state?.power(u)?.[i]
      if(!power)continue
      const strength=Math.sqrt(power/state.input)
      const head=center(i,u)
      for(let j=0;j<7;j++){
        const v=u-j/145
        if(v<=0||!state.power(v)?.[i])break
        ctx.globalAlpha=Math.min(1,strength*(1-j/7))
        line(ctx,[center(i,Math.max(0,v-1/145)),center(i,v)],color,(7-j*.65)*size)
      }
      ctx.globalAlpha=Math.min(1,1.45*strength)
      flare(ctx,head,17*size,color)
      dot(ctx,head,3.5*size,'white')
    }
  }
  ctx.restore()
  if(!state||!state.f)return

  // Arrows indicate the local direction of power exchange. At a crossing
  // only net transfer is known, so draw a single handoff.
  const {start,stop}=state
  const crossing=start===stop
  const bins=crossing?1:9
  ctx.save()
  for(let j=0;j<bins;j++){
    const a=start+(stop-start)*j/bins,b=start+(stop-start)*(j+1)/bins
    const first=state.power(a),last=j===bins-1?state.mixed:state.power(b)
    if(!first||!last)continue
    const delta=(crossing?state.net:last[1]-first[1])/state.input
    if(Math.abs(delta)<1e-8)continue
    const u=(a+b)/2
    const from=center(delta>0?0:1,u),to=center(delta>0?1:0,u)
    const d=Math.hypot(to[0]-from[0],to[1]-from[1])
    const tip=between(from,to,.87)
    ctx.globalAlpha=Math.min(1,3*Math.sqrt(Math.abs(delta)))
    if(d>10){
      const x=(to[0]-from[0])/d*4,y=(to[1]-from[1])/d*4
      line(ctx,[from,tip],mint,1.5)
      line(ctx,[[tip[0]-x-y,tip[1]-y+x],tip,[tip[0]-x+y,tip[1]-y-x]],mint,1.7)
    }
    flare(ctx,between(from,to,phase(t*3)),crossing?13:6,mint)
  }
  ctx.restore()
}

// The red halo represents the total joint debit. Its location marks the
// accounting boundary, not a resolved scattering site or a ray direction.
export function lossAnchor(ctx,project,m,state,fit){
  if(!state||state.jointLoss<=1e-12*state.input)return null
  const parts=m.fibers.map(f=>project(f.section(state.stop).center))
  const point=between(...parts,.5)
  const pulse=phase(m.t*5)
  const radius=Math.max(.8,fit)*(8+16*pulse)
  ctx.save()
  ctx.globalAlpha=.9*(1-pulse)
  ctx.beginPath()
  ctx.arc(...point.slice(0,2),radius,0,2*Math.PI)
  ctx.strokeStyle=red
  ctx.lineWidth=2
  ctx.stroke()
  ctx.globalAlpha=.9
  dot(ctx,point,4,red)
  dot(ctx,point,1.7,'#fff')
  ctx.restore()
  return point
}
