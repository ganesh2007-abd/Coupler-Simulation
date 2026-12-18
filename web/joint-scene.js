import {jointMesh,projectMesh,transferSamples} from './joint-mesh.js'
import {num} from './shared.js'

const tau=Math.PI*2
const mix=(a,b,t)=>a+(b-a)*t
const between=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))

export function line(ctx,points,color,width=1,fill=null){
  ctx.beginPath()
  ctx.moveTo(points[0][0],points[0][1])
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1])
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  if(color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
}

export function dot(ctx,p,r,color){
  ctx.beginPath()
  ctx.arc(p[0],p[1],r,0,tau)
  ctx.fillStyle=color
  ctx.fill()
}

// Angular strips of the swept glass. Back and front faces both contribute
// to the inspection view. Cache the shaded surfaces until the camera changes.
export function surface(ctx,rows,tint,core,polished){
  const mid=rows[Math.floor(rows.length/2)]
  const axis=between(rows[0][0],rows[0][Math.floor(mid.length/2)],.5)
  const far=between(rows.at(-1)[0],rows.at(-1)[Math.floor(mid.length/2)],.5)
  const along=far.map((v,i)=>v-axis[i])
  const visibility=Math.hypot(along[0],along[1])/(Math.hypot(...along)||1)
  const strips=[]
  for(let j=0;j<mid.length-1;j++){
    const [x,y,z]=mid[j+1].map((v,i)=>v-mid[j][i])
    const a=along[1]*z-along[2]*y,b=along[2]*x-along[0]*z,d=along[0]*y-along[1]*x
    const length=Math.hypot(a,b,d)||1
    // Two soft studio reflections and a brighter rim at grazing incidence.
    const facing=Math.abs(d)/length
    const rim=visibility*(1-facing)**3
    const gleam=Math.abs((.18*a-.8*b+.57*d)/length)**34
    const soft=Math.abs((-.12*a+.5*b+.85*d)/length)**12
    const edge=rows.map(row=>row[j])
    const other=rows.map(row=>row[j+1]).reverse()
    strips.push({edge,polygon:edge.concat(other),depth:mid[j][2],rim,gleam,soft})
  }
  strips.sort((a,b)=>a.depth-b.depth)
  for(const {edge,polygon,rim,gleam,soft} of strips){
    ctx.globalAlpha=core ? .47 : .043+rim*.25+soft*.08
    line(ctx,polygon,null,0,tint)
    if(gleam+soft>.08){
      ctx.globalAlpha=core ? .12*soft : .15*gleam+.035*soft
      line(ctx,polygon,null,0,'#e7fbff')
    }
    if(rim>.48||gleam>.5){
      ctx.globalAlpha=core ? .45 : Math.min(.72,.48*rim+.2*gleam)
      line(ctx,edge,'#d5f1ff',.85)
    }
  }
  ctx.globalAlpha=1
  if(polished&&!core){
    const face=rows.map(row=>row[0]).concat(rows.map(row=>row.at(-1)).reverse())
    line(ctx,face,tint+'b5',1.1,tint+'2a')
  }
  for(const end of [rows[0],rows.at(-1)]){
    line(ctx,end,core?'#ecfaffb3':tint+'c7',core?1.1:1.6,core?tint+'ce':tint+'26')
    if(!core)line(ctx,end.slice(3,Math.floor(end.length*.38)),'#e1f6ff9c',1)
  }
}

function direction(ctx,a,b,t,weight,tint,scale){
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)
  if(len<2)return
  const start=between(a,b,.17),tip=between(a,b,.83)
  const size=Math.min(4.5*scale,len*.16)
  const ux=dx/len*size,uy=dy/len*size
  ctx.globalAlpha=.25+.65*weight
  line(ctx,[start,tip],tint,1.4*scale)
  line(ctx,[[tip[0]-ux-uy*.8,tip[1]-uy+ux*.8],tip,[tip[0]-ux+uy*.8,tip[1]-uy-ux*.8]],tint,1.6*scale)
  const moving=between(start,tip,t)
  dot(ctx,moving,(2+weight)*scale,tint)
  dot(ctx,moving,1.4*scale,'white')
  ctx.globalAlpha=1
}

function pin(ctx,label,anchor,x,y,color,right=false){
  ctx.font='600 13px "Segoe UI",sans-serif'
  const width=ctx.measureText(label).width+20
  const end=x+(right?-1:1)*width
  const elbow=end+(right?-1:1)*18
  line(ctx,[[end,y],[elbow,y],anchor],color+'9c',1.1)
  dot(ctx,anchor,3,color)
  ctx.beginPath()
  ctx.roundRect(Math.min(x,end),y-13,width,26,6)
  ctx.fillStyle='#0a1c32eb'
  ctx.fill()
  ctx.strokeStyle=color+'68'
  ctx.stroke()
  ctx.textAlign=right?'right':'left'
  ctx.textBaseline='middle'
  ctx.fillStyle=color
  ctx.fillText(label,x+(right?-10:10),y)
}

export function sceneControls(){
  return `<div id="layers" hidden>
    <div role="group" aria-label="3D joint layers">
      <button data-layer="shell" aria-pressed="true">Cladding</button>
      <button data-layer="core" aria-pressed="true">Cores</button>
      <button data-layer="flow" aria-pressed="true">Transfer</button>
      <button data-layer="spread" aria-pressed="false" title="Separate the two surfaces for inspection only">Spread apart</button>
      <button id="endView" aria-pressed="false" title="Look along fiber 1">End view</button>
    </div>
    <span id="sceneNote"></span>
  </div>`
}

export function jointScene(c,r,colors){
  const fused=c.method==='fusion'
  const arrows=transferSamples(r)
  const layers={shell:true,core:true,flow:true,spread:false}
  let yaw,tilt,mesh,fibers,aspect,textScale
  function reset(end=false){
    yaw=end ? Math.PI/2 : (fused ? .43 : -.65)
    tilt=end ? 0 : (fused ? .38 : .6)
  }
  reset()
  function prepare(ctx,ratio,width){
    aspect=ratio
    textScale=clampLabelSize(width)
    if(!mesh)mesh=jointMesh(c,layers.spread)
    fibers=projectMesh(mesh,yaw,tilt,ratio)
    const order=[0,1].sort((a,b)=>fibers[a].point(.5)[2]-fibers[b].point(.5)[2])
    ctx.save()
    ctx.lineJoin='round'
    for(const i of order){
      const f=fibers[i]
      if(layers.shell)surface(ctx,f.shell,colors[i],false,!fused)
      if(layers.core)surface(ctx,f.rod,colors[i],true,false)
    }
    ctx.restore()
    return fibers.map(f=>u=>{
      const [x,y]=f.point(u)
      return {x,y}
    })
  }

  function overlay(ctx,t,zoom,dx,dy,loss,launching){
    const [a,b]=fibers
    const size=1/Math.sqrt(zoom)
    if(layers.flow){
      for(const {u,sign,strength} of arrows){
        if(launching&&t<u)continue
        const from=sign>0?a:b,to=sign>0?b:a
        // At contact show a single turn from the incident arm to the
        // receiving arm. This graphic indicates net exchange only.
        if(!fused){
          const p=from.point(.35),q=from.point(.5),s=to.point(.5),v=to.point(.65)
          const color=colors[sign>0?1:0]
          ctx.save()
          ctx.setLineDash([4*size,4*size])
          ctx.lineDashOffset=-t*64*size
          line(ctx,[p,q,s],color,2.5*size)
          ctx.restore()
          const phase=t*6%1
          const packet=phase<.3?between(p,q,phase/.3):phase<.7?between(q,s,(phase-.3)/.4):between(s,v,(phase-.7)/.3)
          dot(ctx,packet,7*size,'#081425a0')
          dot(ctx,packet,5*size,phase<.5?colors[sign>0?0:1]:color)
          dot(ctx,packet,2.5*size,'#ffffff')
          direction(ctx,s,v,phase,1,color,1.4*size)
        }else{
          direction(ctx,from.point(u),to.point(u),t*7%1,strength,colors[sign>0?1:0],size)
        }
      }
    }
    if(fused&&t>=1/14&&t<=13/14){
      ctx.setLineDash([3*size,4*size])
      line(ctx,[a.point(t),b.point(t)],'#ffffffbf',1.5*size)
      ctx.setLineDash([])
    }
    // Revert the model transform for labels so that text stays readable.
    ctx.save()
    ctx.translate(500-(500+dx)/zoom,144-(144+dy)/zoom)
    ctx.scale(textScale/zoom,textScale/zoom)
    const screen=([x,y])=>[(500+dx+(x-500)*zoom)/textScale,(144+dy+(y-144)*zoom)/textScale]
    const top=(144-500*aspect)/textScale+25,bottom=(144+500*aspect)/textScale-25
    const left=22,right=1000/textScale-22
    const coreLabel=fused?'Core path':'Core 1 · Ø '+num(c.core1)+' µm'
    const shellLabel=fused?'Cladding · Ø '+num(c.waist)+' µm':'Cladding 2 · Ø '+num(c.clad2)+' µm'
    if(layers.core)pin(ctx,coreLabel,screen(a.point(.22)),left,top,'#67deff')
    if(layers.shell)pin(ctx,shellLabel,screen(b.surface(.2,Math.PI)),left,bottom,'#ffce82')
    const locus=fused?13/14:.5
    const contact=screen(between(a.point(locus),b.point(locus),.5))
    if(loss&&(!launching||t>=locus)){
      const color='#ff9a8d'
      const pulse=Math.max(0,1-Math.abs(t-locus)*7)
      ctx.beginPath()
      ctx.arc(...contact,8+pulse*6,0,tau)
      ctx.strokeStyle=color
      ctx.lineWidth=1.6
      ctx.stroke()
      pin(ctx,'Joint −'+loss,contact,right,top,color,true)
    }
    const mid=screen(between(a.point(.5),b.point(.5),.5))
    if(fused)pin(ctx,'Join · '+num(c.join)+' mm',mid,right,bottom,'#c1daf6',true)
    else if(layers.shell)pin(ctx,'Polished face · '+num(c.angle)+'°',screen(a.shell[20][0]),right,bottom,'#c1daf6',true)
    ctx.restore()
  }
  return {
    prepare,overlay,reset,layers,
    rotate(x,y){yaw+=x*.009;tilt+=y*.009},
    toggle(key){
      layers[key]=!layers[key]
      if(key==='spread')mesh=null
    },
    note(){
      return (layers.spread?'Exploded view · ':'')+(fused?'Illustrative cores · Cladding-guided waist':
        (c.curve?'Calibrated transfer':c.polishModel)+' · '+num(r.geometry.normal)+' µm normal spacing')
    }
  }
}

function clampLabelSize(width){
  return Math.max(.72,Math.min(2.55,920/Math.max(width,1)))
}
