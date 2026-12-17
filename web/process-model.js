// Dimensioned target geometry, with normalized, illustrative workshop motion.
// Time is in chapters. No dependence on optical power or furnace recipes.
import {sweepFiber} from './joint-mesh.js'

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
function ease(t,start,end){
  const u=clamp((t-start)/(end-start))
  return u*u*(3-2*u)
}
const samples=Array.from({length:33},(_,i)=>i/32)
const mix=(a,b,w)=>a+(b-a)*w
export const chapters={
  polish:['Mount','Polish 1','Polish 2','Rotate','Join','Inspect'],
  fusion:['Align','Heat','Fuse','Stretch','Cool','Inspect']
}

function polishing(c,t){
  const scale=76/Math.max(c.clad1,c.clad2)
  const mount=ease(t,0,.85), release=ease(t,2.93,3.19)
  const rotate=ease(t,3.16,3.93),join=ease(t,4,4.94)
  // Close most of the visible clearance first, then slow the final approach.
  const closure=1-(1-join)**5
  const angle=c.angle*rotate
  const halfCuts=[1,2].map(i=>Math.sqrt(c['depth'+i]*(2000*c['r'+i]-c['depth'+i])))
  const longest=Math.max(...halfCuts)
  const fibers=[1,2].map(id=>{
    const side=id===1?1:-1
    const glass=c['clad'+id],radius=glass*scale/2
    const depth=c['depth'+id],block=1000*c['r'+id]
    const progress=ease(t,id+.12,id+.85)
    const removed=depth*progress
    const phi=id===1?0:angle*Math.PI/180,cos=Math.cos(phi),sin=Math.sin(phi)
    const offset=-side*clamp(c.offset*scale/2,-65,65)*rotate
    const clearance=(c.gap+c.film)*scale/2
    const center=mix(104,clearance+radius-depth*scale,closure)
    const plane=side*(center-radius+removed*scale)
    const half=halfCuts[id-1]
    const cutHalfLength=Math.sqrt(removed*(2*block-removed))
    // Compress the axial span with one common scale. Beyond the visible
    // polished zone the display bends level, even for very unequal blocks.
    const span=260*half/longest
    const section=u=>{
      const x=(2*u-1)*330
      const s=Math.min(Math.abs(x)*longest/260,half*1.2,block)
      const sag=mount*s*s/(block+Math.sqrt(Math.max(0,block*block-s*s)))
      const h=radius+scale*(sag-removed)
      const origin=[x*cos,x*sin+offset,side*(center+sag*scale)]
      const alpha=Math.acos(clamp(h/radius))
      const core=Math.min(.98*h,Math.max(4,scale*c['core'+id]/2))
      const point=(a,r)=>{
        const w=r*Math.sin(a)
        return [origin[0]-w*sin,origin[1]+w*cos,origin[2]-side*r*Math.cos(a)]
      }
      return {center:origin,point,alpha,radius,core}
    }
    // Include both exact cut edges so small cuts survive mesh sampling.
    const du=cutHalfLength/longest*260/660
    const stations=[...new Set([...samples,.5-du,.5+du])].sort((a,b)=>a-b)
    return {...sweepFiber(section,stations,40,14),side,plane,span,removed,
      remaining:(glass-c['core'+id])/2-removed,faceLength:2*cutHalfLength/1000,
      tool:ease(t,id,id+.12)*(1-ease(t,id+.85,id+1))}
  })
  return {fibers,angle,join,rotate,mount,support:1-release,scale}
}

function fusion(c,t){
  const align=ease(t,.04,.89), heat=ease(t,1.05,1.92)*(1-ease(t,4,4.94))
  const fuse=ease(t,2,2.9),draw=ease(t,3,3.94)
  const heater=ease(t,.79,1.13)*(1-ease(t,4.03,4.55))
  const clampOpacity=1-ease(t,4.9,5.45)
  const grip=mix(260,392,draw)
  const halfWaist=mix(73,110+65*c.join/(c.join+5),draw)
  const fibers=[1,2].map(id=>{
    const side=id===1?1:-1
    const glass=c['clad'+id],radius0=37*glass/Math.max(c.clad1,c.clad2)
    const waist0=radius0*Math.sqrt(c.waist/glass)
    const section=u=>{
      const x=(2*u-1)*(grip+49)
      const active=1-ease(Math.abs(x),halfWaist,grip-25)
      const radius=mix(radius0,waist0,active*draw)
      const h=mix(78,radius*(1-fuse*(1-c.pitch/c.waist)),active*align)
      const alpha=Math.acos(clamp(h/radius))
      const core=Math.min(.98*h,Math.max(3.2,c['core'+id]/glass*radius))
      const point=(a,r)=>[x,r*Math.sin(a),side*(h-r*Math.cos(a))]
      return {center:[x,0,side*h],point,alpha,radius,core}
    }
    return {...sweepFiber(section,samples,40,14),side}
  })
  return {fibers,align,heat,heater,fuse,draw,grip,halfWaist,clampOpacity}
}

export function processFrame(c,time){
  const t=clamp(time,0,chapters[c.method].length)
  const step=Math.min(Math.floor(t),chapters[c.method].length-1)
  return {t,step,...(c.method==='fusion'?fusion(c,t):polishing(c,t))}
}
