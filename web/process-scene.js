import {camera} from './joint-mesh.js'
import {dot,line,surface} from './joint-scene.js'
import {num} from './shared.js'
import {processLight,lossAnchor} from './process-light.js'

const tau=Math.PI*2
const steel=['#283c54','#7698b7','#1c3048','#466381','#344e69','#6485a6']
const sides=[-1,1]
function box(ctx,p,x,y,z,w,d,h){
  const corners=[]
  for(const k of sides)for(const j of sides)for(const i of sides)
    corners.push(p([x+i*w/2,y+j*d/2,z+k*h/2]))
  const faces=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]]
  faces.map((ids,i)=>({points:ids.map(j=>corners[j]),color:steel[i],
    depth:ids.reduce((s,j)=>s+corners[j][2],0)}))
    .sort((a,b)=>a.depth-b.depth).slice(3)
    .forEach(f=>line(ctx,f.points,'#abc9df9c',1,f.color))
}

function clamps(ctx,p,m,front,fit){
  ctx.save()
  ctx.globalAlpha=m.clampOpacity
  for(const sign of sides){
    const x=m.grip*sign
    for(const side of sides){
      const near=p([x,side*51,0])[2]>=p([x,0,0])[2]
      if(near!==front)continue
      box(ctx,p,x,side*51,0,53,30,238)
      box(ctx,p,x,side*68,0,29,6,202)
      for(const z of [-89,0,89]){
        const a=p([x,side*74,z])
        dot(ctx,a,8*fit,'#293e57')
        dot(ctx,a,6*fit,'#a0b8cd')
        dot(ctx,a,3*fit,'#20354e')
      }
    }
    if(front&&m.step===3){
      const tip=x-sign*(54-12*Math.sin(m.t*tau*3))
      const arrow=[[tip-sign*52,0,0],[tip,0,0],[tip-sign*13,0,12],[tip,0,0],[tip-sign*13,0,-12]]
      line(ctx,arrow.map(p),'#70f3df',4)
    }
  }
  ctx.restore()
}

// Subdivide the helix at the camera-facing half of the cylinder, so that
// the back turns remain visible through the transparent glass.
function heater(ctx,p,m,front,fit){
  if(!m.heater)return
  ctx.save()
  ctx.globalAlpha=m.heater
  const heat=m.heat, radius=103+25*(1-m.heater)
  const copper=`rgb(${156+heat*99} ${109+heat*40} ${89-heat*34})`
  const [x,y]=p([0,0,0])
  const glow=ctx.createRadialGradient(x,y,0,x,y,fit*230)
  glow.addColorStop(0,'#ffb452')
  glow.addColorStop(.5,'#ff621e96')
  glow.addColorStop(1,'#ff380000')
  ctx.globalAlpha=(front?.33:.72)*heat*(.94+.06*Math.sin(m.t*37))
  dot(ctx,[x,y],fit*230,glow)
  ctx.globalAlpha=m.heater*(front?.94:.65)
  function coil(start,end,turns,r,rim){
    let path=[]
    function stroke(){
      if(path.length<2)return
      if(!rim&&heat)line(ctx,path,`rgba(255,80,16,${heat*.22})`,18*fit)
      line(ctx,path,rim?'#253d54':'#743f31',(rim?18:8)*fit)
      line(ctx,path,rim?'#87a5bf':copper,(rim?14:6)*fit)
      line(ctx,path,rim?'#bfd6e9':'#ffe6ad',(rim?2:1.4)*fit)
    }
    for(let i=0;i<=48*turns;i++){
      const u=i/(48*turns),a=tau*turns*u
      const x=start+(end-start)*u,pt=p([x,r*Math.cos(a),r*Math.sin(a)])
      if((pt[2]>=p([x,0,0])[2])===front)path.push(pt)
      else if(path.length){path.push(pt);stroke();path=[]}
    }
    stroke()
  }
  for(const side of sides)coil(side*130,side*130,1,radius,true)
  coil(-125,125,7,radius,false)
  ctx.restore()
}

function supports(ctx,p,m){
  if(!m.support)return
  ctx.save()
  ctx.globalAlpha=m.support
  for(const f of m.fibers){
    const border=(y,h)=>Array.from({length:33},(_,i)=>{
      const s=f.section(i/32),[x,,z]=s.center
      return p([x,y,z+f.side*(s.radius+h)])
    })
    for(const side of sides){
      const arc=border(side*39,1)
      line(ctx,arc.concat(border(side*39,17).reverse()),'#91b8d98c',1,'#375571')
      line(ctx,arc,'#b3d6f5',1.8)
    }
    for(const u of [.05,.95]){
      const [x,,z]=f.section(u).center
      box(ctx,p,x,0,z+f.side*(f.section(u).radius+14),28,90,17)
    }
  }
  ctx.restore()
}

function polisher(ctx,p,f,m){
  if(!f.tool)return
  ctx.save()
  ctx.globalAlpha=f.tool
  const z=f.plane-f.side*38*(1-f.tool),x=19*Math.sin(tau*3*m.t)
  const w=f.span+32
  box(ctx,p,x,0,z-f.side*10,w*2,100,20)
  const face=[[-w,-51],[w,-51],[w,51],[-w,51]].map(([u,v])=>p([x+u,v,z]))
  line(ctx,face,'#bcfbed',2,'#508d99')
  for(let i=-w+10;i<w;i+=14)
    line(ctx,[p([x+i,-49,z]),p([x+i,49,z])],'#a1e4e6',1)
  line(ctx,[p([x-w,51,z]),p([x+w,51,z])],'#84ffdb',3)
  ctx.restore()
}

function alignment(ctx,p,m){
  const [a,b]=m.fibers
  const from=p([0,0,a.plane]),to=p([0,0,b.plane])
  ctx.save()
  ctx.globalAlpha=(1-m.join)**5
  ctx.setLineDash([5,5])
  line(ctx,[from,to],'#99f9dc',2)
  for(const point of [from,to])dot(ctx,point,4,'#94ffe0')
  ctx.restore()
}

function label(ctx,anchor,x,y,color,title,right){
  const w=ctx.measureText(title).width+18
  const left=right?x-w:x,edge=right?left:left+w
  line(ctx,[[edge,y],[(edge+anchor[0])/2,y],anchor],color+'aa',1)
  dot(ctx,anchor,3,color)
  ctx.beginPath()
  ctx.roundRect(left,y-12,w,24,5)
  ctx.fillStyle='#0c1b30e8'
  ctx.fill()
  ctx.fillStyle=color
  ctx.fillText(title,left+9,y+4)
}

export function drawProcess(canvas,c,m,colors,{yaw,tilt,zoom,dx,dy},optical){
  const ctx=canvas.getContext('2d')
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const fusion=c.method==='fusion'
  const scale=Math.min(w/1000,h/285)
  // Show the space between the faces through contact, then look down
  // their common normal so the selected crossing angle is unambiguous.
  const u=Math.max(0,Math.min(1,(m.t-4.68)/.74))
  const top=u*u*(3-2*u)
  const azimuth=fusion ? .19 : (-.12-.47*m.rotate)*(1-top)
  const elevation=fusion ? .32 : .34+(Math.PI/2-.34)*top
  const rotate=camera(yaw+azimuth,tilt+elevation)
  const rows=m.fibers.map(f=>f.shell.map(row=>row.map(rotate)))
  // Keep a fixed field of view throughout the pull. Fit the moving curved
  // blocks separately so the approach and final crossing stay in frame.
  let rx=1,ry=1
  function include([x,y]){rx=Math.max(rx,Math.abs(x));ry=Math.max(ry,Math.abs(y))}
  if(fusion){
    for(const x of sides)for(const y of sides)for(const z of sides)
      include(rotate([447*x,74*y,120*z]))
  }else{
    for(const rings of rows)for(const ring of rings)for(const point of ring)include(point)
    ry+=28*m.support
  }
  const fit=Math.min(1.35,(w/scale/2-42)/rx,(h/scale/2-18)/ry)
  const screen=([x,y,z])=>[x*fit,y*fit,z*fit]
  const p=q=>screen(rotate(q))
  const ox=w/2+dx*scale,oy=h/2+(dy+1.5)*scale
  ctx.resetTransform()
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.scale(canvas.width/w,canvas.height/h)
  ctx.save()
  ctx.translate(ox,oy)
  ctx.scale(scale*zoom,scale*zoom)
  ctx.lineCap='round'
  ctx.lineJoin='round'
  if(fusion){
    clamps(ctx,p,m,false,fit)
    heater(ctx,p,m,false,fit)
  }else supports(ctx,p,m)
  const order=m.fibers.map((f,i)=>({f,i,z:p(f.section(.5).center)[2]}))
  order.sort((a,b)=>a.z-b.z)
  for(const {f,i} of order){
    const glass=rows[i].map(row=>row.map(screen))
    surface(ctx,glass,colors[i],false,f.removed>0)
    if(fusion&&i===0&&m.fuse>0){
      // Open rings have distinct chord endpoints. Closed rings are outside the seam.
      const contact=glass.filter(row=>Math.hypot(...row[0].map((v,j)=>v-row.at(-1)[j]))>1e-6)
      if(contact.length>1){
        const seam=contact.map(row=>row[0]).concat(contact.map(row=>row.at(-1)).reverse())
        line(ctx,seam,'#c1f5fa61',1,'#81e9f74d')
      }
    }
    surface(ctx,f.rod.map(row=>row.map(p)),optical?'#48607b':colors[i],true,false)
  }
  if(optical)processLight(ctx,p,m,optical,colors,fit)
  if(fusion){
    heater(ctx,p,m,true,fit)
    clamps(ctx,p,m,true,fit)
  }else{
    for(const f of m.fibers)polisher(ctx,p,f,m)
    if(m.step===4)alignment(ctx,p,m)
  }
  const loss=lossAnchor(ctx,p,m,optical,fit)
  ctx.restore()
  if(zoom>1.6)return
  ctx.font=`600 ${w<530?11:13}px system-ui`
  if(loss){
    const amount=optical.jointLoss
    const text=amount>=.1?num(amount,3)+' mW':num(amount*1000,2)+' µW'
    label(ctx,[ox+loss[0]*scale*zoom,oy+loss[1]*scale*zoom],14,h-21,'#ff998b',`Joint loss · ${text}`,false)
  }
  function tag(point,title,color,right=false){
    const [x,y]=p(point)
    label(ctx,[ox+x*scale*zoom,oy+y*scale*zoom],right?w-14:14,right?h-21:21,color,title,right)
  }
  const [a,b]=m.fibers
  if(fusion){
    if(m.heater>.35)tag([-54,0,103],m.heat>.3?'Hot zone':'Heater','#ffbe8a')
    else tag(a.section(.28).center,m.draw?'Taper':'Fiber 1',colors[0])
    if(m.t<3)tag(b.section(.75).center,'Fiber 2',colors[1],true)
    else if(m.step===3)tag([m.grip,66,0],'Moving grip','#82f1da',true)
    else tag([0,0,0],`Waist · ${num(c.waist)} µm`,'#82f1da',true)
  }else{
    for(const [i,f] of m.fibers.entries()){
      const radius=i?c.r2:c.r1
      const name=`r${i?'₂':'₁'} · ${num(radius)} mm`
      const active=m.step===i+1
      tag(active?[0,0,f.plane]:f.section(i?.78:.22).center,
        active?`Cut ${num(f.removed,1)} µm`:name,active?'#85ffde':colors[i],!!i)
    }
  }
}
