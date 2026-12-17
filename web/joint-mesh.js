// Model coordinates are orthographic drawing units. Longitudinal distances
// are compressed independently of the cross section to expose the interface.
const tau=2*Math.PI
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const smooth=x=>x*x*(3-2*x)

export function camera(yaw,tilt){
  const cy=Math.cos(yaw), sy=Math.sin(yaw), ct=Math.cos(tilt), st=Math.sin(tilt)
  return ([x,y,z])=>{
    const along=x*sy+y*cy
    return [x*cy-y*sy,along*st-z*ct,along*ct+z*st]
  }
}

// The two guides are swept along their actual azimuths. A partial arc is
// bounded by a chord on the polishing plane or fused symmetry plane.
export function jointMesh(c,spread=false){
  const fused=c.method==='fusion'
  const transverse=108/Math.max(c.clad1,c.clad2)
  const separate=spread?62:0
  return [1,2].map(id=>{
    const side=id===1?1:-1
    const angle=fused||id===1?0:c.angle*Math.PI/180
    const cos=Math.cos(angle),sin=Math.sin(angle)
    const glass=c['clad'+id],coreRatio=c['core'+id]/glass
    const depth=c['depth'+id],block=1000*c['r'+id]
    const halfCut=Math.sqrt(Math.max(0,depth*(2*block-depth)))
    const offset=fused?0:-side*clamp(c.offset*transverse/2,-65,65)
    const plane=separate+(fused?0:(c.gap+c.film)*transverse/2)
    function section(u){
      const t=2*u-1
      let x,radius,h
      if(fused){
        // The first and last 1/14 of the loop are schematic shoulders.
        const shoulder=smooth(clamp((Math.abs(t)-6/7)*7,0,1))
        x=t*350
        radius=44*(1+.28*shoulder)
        h=44*c.pitch/c.waist+shoulder*(radius+19-44*c.pitch/c.waist)
      }else{
        x=t*310
        const s=t*halfCut*1.08
        const sag=s*s/(block+Math.sqrt(Math.max(0,block*block-s*s)))
        radius=transverse*glass/2
        h=radius+(sag-depth)*transverse
      }
      const alpha=Math.acos(clamp(h/radius,0,1))
      // Keep a fine core visible where possible. Never protrude beyond a
      // polished surface. In the fused model the core is only a guide.
      const core=Math.min(h*.98,Math.max(5.5,coreRatio*radius))
      const center=[x*cos,x*sin+offset,side*(plane+h)]
      function point(theta,size){
        const w=size*Math.sin(theta)
        return [center[0]-w*sin,center[1]+w*cos,center[2]-side*size*Math.cos(theta)]
      }
      return {center,radius,core,alpha,point}
    }
    const stations=fused?[0,.012,.025,.04,.055,1/14,13/14,.945,.96,.975,.988,1]:
      Array.from({length:41},(_,j)=>j/40)
    return {...sweepFiber(section,stations),plane:side*plane,side}
  })
}

export function sweepFiber(section,stations,glassSegments=64,coreSegments=24){
  const rings=stations.map(section)
  function sweep(layer,segments){
    return rings.map(ring=>{
      const a=layer==='core'?0:ring.alpha
      return Array.from({length:segments+1},(_,j)=>
        ring.point(a+(tau-2*a)*j/segments,layer==='core'?ring.core:ring.radius))
    })
  }
  return {section,shell:sweep('shell',glassSegments),rod:sweep('core',coreSegments)}
}

export function projectMesh(mesh,yaw,tilt,aspect){
  const rotate=camera(yaw,tilt)
  let width=1,height=1
  for(const f of mesh)for(const ring of f.shell)for(const p of ring){
    const [x,y]=rotate(p)
    width=Math.max(width,Math.abs(x))
    height=Math.max(height,Math.abs(y))
  }
  const fit=Math.min(1.55,422/width,(aspect*500-36)/height)
  function project(p){
    const [x,y,z]=rotate(p)
    return [500+x*fit,144+y*fit,z*fit]
  }
  return mesh.map(f=>({
    shell:f.shell.map(row=>row.map(project)),
    rod:f.rod.map(row=>row.map(project)),
    point:u=>project(f.section(u).center),
    surface:(u,a)=>{const s=f.section(u);return project(s.point(a,s.radius))},
    fit
  }))
}

// One arrow per sampled axial bin. Its sign and strength come from modal
// power differences. No longitudinal derivative is inferred for a crossing.
export function transferSamples(r){
  const rows=r.trace
  if(!rows){
    const amount=r.flow.mixed[1]-r.flow.entry[1]
    return Math.abs(amount)<1e-12*r.input?[]:[{u:.5,sign:Math.sign(amount),strength:Math.abs(amount)/r.input}]
  }
  if(r.warnings.some(w=>w.includes('Axial sampling')))return []
  const slopes=rows.map((_,i)=>{
    const a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+1)]
    return b[0]===a[0]?0:(b[2]-a[2])/(b[0]-a[0])
  })
  const peak=Math.max(...slopes.map(Math.abs))
  if(peak<1e-10*r.input)return []
  const arrows=[]
  for(let i=0;i<36;i++){
    const fraction=(i+.5)/36
    const rate=slopes[Math.round(fraction*(rows.length-1))]
    const strength=Math.abs(rate)/peak
    if(strength>=.07)arrows.push({u:1/14+fraction*6/7,sign:Math.sign(rate),strength})
  }
  return arrows
}
