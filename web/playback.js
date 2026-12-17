import {$,all,icon,num,fixed,modal} from './shared.js'
import {jointUpdate} from './joint.js'

// Playback time is illustrative. The solver supplies powers in mW at each
// boundary, the axial trace in a taper, and one transfer at a crossing.
const samples=480, period=6500
let speed=1, markers=true
const sum=a=>a[0]+a[1]
const mix=(a,b,f)=>a+(b-a)*f
const clamp=x=>Math.max(0,Math.min(1,x))
const lossText=p=>p===0?'0 mW':p>=.1?num(p,4)+' mW':p>=.0001?num(p*1000,2)+' µW':num(p*1e6,2)+' nW'
const pause='<svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/></svg>'

export function transport(){
  return `<div class="transport">
    <button id="toggleLight"></button>
    <button id="replay" title="Replay from input" aria-label="Replay from input">${icon('reset',18)}</button>
    <select id="speed" aria-label="Playback speed">${[.25,.5,1,2].map(v=>`<option value="${v}">${v}×</option>`).join('')}</select>
    <input id="position" type="range" min="0" max="1000" value="0" aria-label="Light position">
    <div class="livePower" title="Guided power on fibers 1 and 2 at the bright pulse"><span id="location"></span><b id="guided"><span></span> / <span></span> mW</b></div>
    <button id="largest" title="Inspect losses by region"></button>
  </div>`
}

function regions(r){
  return ['input','joint','output'].map((key,index)=>{
    const entries=Object.entries(r.flow.losses[key]).sort((a,b)=>sum(b[1])-sum(a[1]))
    const totals=[0,1].map(i=>entries.reduce((acc,[,pair])=>acc+pair[i],0))
    return {key,entries,totals,amount:sum(totals),name:['Input leads','Joint','Output leads'][index]}
  })
}

function powers(r,t){
  const f=r.flow
  const interpolate=(a,b,u)=>a.map((v,i)=>mix(v,b[i],u))
  if(t<.32)return interpolate(f.launch,f.entry,t/.32)
  if(t>=.68)return interpolate(f.exit,r.outputs,(t-.68)/.32)
  if(!r.trace)return t<.5?f.entry:f.exit
  const at=(t-.32)/.36*(r.trace.length-1)
  const i=Math.floor(at),j=Math.min(i+1,r.trace.length-1)
  return [1,2].map(k=>mix(r.trace[i][k],r.trace[j][k],at-i))
}

// Follow the exact centerline of each glass channel. Map both channels to
// common stage times, even when their projected lengths differ after rotation.
function sampleGuide(el){
  if(!el.dataset.waist&&el.tagName==='path'){
    const first=el.getPointAtLength(0),last=el.getPointAtLength(el.getTotalLength())
    return t=>({x:mix(first.x,last.x,t),y:mix(first.y,last.y,t)})
  }
  if(el.tagName==='polyline'){
    const pts=Array.from(el.points)
    return t=>{
      const n=t*(pts.length-1),i=Math.floor(n),j=Math.min(i+1,pts.length-1)
      return {x:mix(pts[i].x,pts[j].x,n-i),y:mix(pts[i].y,pts[j].y,n-i)}
    }
  }
  const length=el.getTotalLength(),waist=Number(el.dataset.waist)
  const lead=(length-waist)/2
  return t=>el.getPointAtLength(t<.32?lead*t/.32:t>=.68?length-lead*(1-t)/.32:lead+waist*(t-.32)/.36)
}

function inspect(stages,r){
  modal('Loss by region',`<p>Values show power removed from the forward channels. Lead losses cover each entire lead. The joint combines all interface losses.</p>
    ${stages.map(s=>`<h3>${s.name} · ${lossText(s.amount)}</h3>
      ${s.amount?`<table><thead><tr><th>Source</th><th>Fiber 1</th><th>Fiber 2</th></tr></thead><tbody>
      ${s.entries.filter(([,p])=>sum(p)>0).map(([name,p])=>`<tr><td>${name}</td><td>${lossText(p[0])}</td><td>${lossText(p[1])}</td></tr>`).join('')}
      </tbody></table>`:'No loss in this region.'}`).join('')}
    <p>Total removed · ${lossText(stages.reduce((v,s)=>v+s.amount,0))} of ${num(r.input,5)} mW launched. Transfer between fibers is useful power. Pulse speed and marker locations are schematic.</p>`)
}

export function playback(r,colors,restart,scene){
  const panel=$('#geometry'),canvas=$('#light'),ctx=canvas.getContext('2d')
  const play=$('#toggleLight'),range=$('#position'),speedControl=$('#speed')
  const toggle=$('#markers'),largest=$('#largest'),location=$('#location'),guided=all('#guided span')
  if(!r.flow){
    $('.transport').hidden=toggle.hidden=true
    $('#caption').textContent='Restart the local server to enable playback.'
    return {layout(){},seek(){}}
  }
  const stages=regions(r), peak=Math.max(...stages.map(s=>s.amount))
  const highest=stages.filter(s=>s.amount===peak)
  const winner=highest[0]
  largest.innerHTML=peak?`<span>${icon('loss',15)} Largest loss · ${highest.length>1?'Tie':winner.name}</span><b>${lossText(peak)}${highest.length>1?' each':' · '+winner.entries[0][0]}</b>`:
    `<span>${icon('check',15)} Lossless</span><b>No power removed</b>`
  largest.classList.toggle('lossless',!peak)
  largest.onclick=()=>inspect(stages,r)
  const summary=largest.innerHTML, joint=stages[1]
  const jointSummary=`<span>${icon('loss',15)} Joint loss</span><b>${lossText(joint.amount)}${joint.amount?' · '+joint.entries[0][0]:''}</b>`
  const updateJoint=jointUpdate(panel,r)
  let detail=false,solid=false
  let t=0, playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
  let launching=restart&&playing, painted=0
  let view,zoom,dx,dy,tracks=[],scale=1,last=0,frame=0,guide
  // Stretch the join to the entire playback loop in the close-up. Its short
  // entrance and exit margins show boundary powers, without extra lead loss.
  function readPower(u){
    if(!detail)return powers(r,u)
    if(!r.trace)return u<.5?r.flow.entry:r.flow.exit
    if(u<1/14)return r.flow.entry
    if(u>=13/14)return r.flow.exit
    return powers(r,.29+.42*u)
  }
  const positions=Array.from({length:samples+1},(_,j)=>j/samples)
  let light
  const background=document.createElement('canvas')
  const bg=background.getContext('2d')
  const origin=()=>[canvas.width/2+scale*(dx-500*zoom),canvas.height/2+scale*(dy-144*zoom+1.5)]
  function transform(context){
    const [x,y]=origin()
    context.setTransform(scale*zoom,0,0,scale*zoom,x,y)
  }
  function resize(){
    // Bound the combined size of the two backing stores on large displays.
    const dpr=Math.min(2,window.devicePixelRatio||1,Math.sqrt(5000000/Math.max(1,canvas.clientWidth*canvas.clientHeight)))
    canvas.width=background.width=Math.round(canvas.clientWidth*dpr)
    canvas.height=background.height=Math.round(canvas.clientHeight*dpr)
    scale=Math.min(canvas.width/1000,canvas.height/285)
    rebuild()
    paint()
  }
  function rebuild(){
    bg.resetTransform()
    bg.clearRect(0,0,background.width,background.height)
    painted=0
    if(solid&&scale){
      transform(bg)
      const paths=scene.prepare(bg,canvas.height/(1000*scale),canvas.clientWidth)
      tracks=paths.map(point=>positions.map(point))
    }
  }
  function paintBase(end){
    if(end===painted)return
    if(end<painted)rebuild()
    transform(bg)
    // A cached envelope shows even the weak parts of a mode exchange.
    tracks.forEach((pts,i)=>{
      bg.lineCap='round'
      for(const [width,color,alpha] of [[16,colors[i],.055],[8,colors[i],.13],[3.6,colors[i],.8],[1.1,'white',.65]]){
        bg.strokeStyle=color
        bg.lineWidth=width
        for(let j=painted+1;j<=end;j++){
          const strength=light[j][i]
          if(!strength)continue
          bg.globalAlpha=alpha*strength
          bg.beginPath()
          bg.moveTo(pts[j-1].x,pts[j-1].y)
          bg.lineTo(pts[j].x,pts[j].y)
          bg.stroke()
        }
      }
    })
    painted=end
  }
  function glow(x,y,radius,color,strength){
    const g=ctx.createRadialGradient(x,y,0,x,y,radius)
    g.addColorStop(0,'#fff')
    g.addColorStop(.16,color)
    g.addColorStop(.45,color+'66')
    g.addColorStop(1,color+'00')
    ctx.fillStyle=g
    ctx.globalAlpha=strength
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  }
  function packet(pts,i,u,main){
    if(u<0||u>1)return
    const end=u*samples,tail=main?36:17
    const stop=Math.floor(end),start=Math.max(0,stop-tail)
    ctx.lineCap='round'
    for(let j=start+1;j<=stop;j++){
      const strength=light[j][i]*(1-(end-j)/tail)
      if(!strength)continue
      ctx.globalAlpha=strength*(main ? .95 : .7)
      ctx.strokeStyle=colors[i]
      ctx.lineWidth=(main?8:4)*strength+1
      ctx.beginPath()
      ctx.moveTo(pts[j-1].x,pts[j-1].y)
      ctx.lineTo(pts[j].x,pts[j].y)
      ctx.stroke()
    }
    const next=Math.min(samples,stop+1)
    const intensity=mix(light[stop][i],light[next][i],end-stop)
    if(!intensity)return
    const p={x:mix(pts[stop].x,pts[next].x,end-stop),y:mix(pts[stop].y,pts[next].y,end-stop)}
    glow(p.x,p.y,(main?34:13)*(.5+.5*intensity),colors[i],intensity)
    ctx.fillStyle='white'
    ctx.globalAlpha=intensity
    ctx.beginPath()
    ctx.arc(p.x,p.y,(main?5:2.6)*Math.sqrt(intensity),0,Math.PI*2)
    ctx.fill()
  }
  function mark(stage,index){
    if(!stage.amount)return
    const hot=stage.amount===peak
    const color=hot?'#ff756b':'#ffcb84'
    if(detail&&index!==1)return
    const time=detail?(r.trace?13/14:.5):[.125,r.trace ? .68 : .5,.875][index]
    if(launching&&t<time-.02)return
    const pulse=clamp(1-Math.abs(t-time)/.105)
    const fusion=!!r.trace
    const label=(fusion?[[213,144],[500,98],[787,144]]:[[228,93],[647,209],[772,93]])[index]
    const [x,y]=detail?(fusion?[500,39]:[782,50]):label
    const points=tracks.map(pts=>pts[Math.round(time*samples)])
    const compact=!detail&&view!=='Top'
    const anchors=stage.key==='joint'
      ? [{x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}]
      : points.filter((_,i)=>stage.totals[i]>0)
    if(detail&&fusion){
      ctx.globalAlpha=.8
      ctx.strokeStyle=color
      ctx.lineWidth=1.7
      ctx.setLineDash([5,4])
      ctx.beginPath()
      ctx.moveTo(860,66)
      ctx.lineTo(860,222)
      ctx.stroke()
      ctx.setLineDash([])
    }
    for(const {x:px,y:py} of anchors){
      ctx.globalAlpha=1
      ctx.strokeStyle=color
      ctx.lineWidth=1.3
      if(!compact&&(fusion||anchors.length===1||px===points[0].x)){
        ctx.setLineDash([3,3])
        ctx.beginPath()
        ctx.moveTo(px,py)
        if(detail&&fusion){ctx.lineTo(860,59);ctx.lineTo(600,59)}
        ctx.lineTo(x,y)
        ctx.stroke()
        ctx.setLineDash([])
      }
      ctx.beginPath()
      ctx.arc(px,py,hot?8:6,0,Math.PI*2)
      ctx.stroke()
      ctx.fillStyle=color
      ctx.beginPath()
      ctx.arc(px,py,3,0,Math.PI*2)
      ctx.fill()
      if(pulse>0){
        glow(px,py,35,color,pulse*.75)
        ctx.globalAlpha=pulse
        ctx.lineWidth=2
        ctx.beginPath()
        ctx.arc(px,py,10+17*(1-pulse),0,Math.PI*2)
        ctx.stroke()
      }
    }
    if(compact)return
    ctx.globalAlpha=1
    const labelText=`${['Input','Joint','Output'][index]}  −${lossText(stage.amount)}`
    // Cap the tag size independently of the zoomed glass and paths.
    ctx.save()
    ctx.translate(x,y)
    const tagScale=1/Math.max(1,zoom)
    ctx.scale(tagScale,tagScale)
    ctx.font='600 14px "Segoe UI",sans-serif'
    const w=ctx.measureText(labelText).width+23
    ctx.fillStyle=hot?'#431f30':'#202b3a'
    ctx.lineWidth=hot?1.6+pulse:1
    ctx.strokeStyle=hot?color:'#997453'
    ctx.beginPath()
    ctx.roundRect(-w/2,-14,w,28,8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle=hot?'#ffbbb0':'#ffdaab'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(labelText,0,0)
    ctx.restore()
  }
  function paint(){
    if(view==='Manufacturing'||!tracks.length||!canvas.width)return
    const showLight=!solid||scene.layers.flow
    if(showLight)paintBase(launching?Math.floor(t*samples):samples)
    ctx.resetTransform()
    ctx.globalAlpha=1
    ctx.globalCompositeOperation='source-over'
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(background,0,0)
    transform(ctx)
    ctx.globalCompositeOperation='lighter'
    if(showLight)tracks.forEach((pts,i)=>{
      const count=detail&&!r.trace?4:7
      for(let j=0;j<count;j++){
        const u=t-j/count
        packet(pts,i,!launching&&u<0?1+u:u,j===0)
      }
    })
    ctx.globalCompositeOperation='source-over'
    if(solid)scene.overlay(ctx,t,zoom,dx,dy,markers&&joint.amount?lossText(joint.amount):null,launching)
    else if(markers)stages.forEach(mark)
    const p=readPower(t)
    if(detail)updateJoint(t,p)
    const position=detail ? .29+.42*t : t
    const inJoin=position>=.32&&position<.68
    location.textContent=detail&&!r.trace?(t<.5?'Before contact':'After contact'):
      inJoin&&r.trace?`Join · ${((position-.32)/.36*r.trace.at(-1)[0]).toFixed(2)} mm`:
      position<.32?(detail?'Join entrance':'Input leads'):position>=.68?(detail?'After joint loss':'Output leads'):'Crossing'
    guided.forEach((el,i)=>el.textContent=p[i]<1e-14*r.input?'0.000':fixed(p[i]))
    range.value=Math.round(t*1000)
    range.style.setProperty('--travel',100*t+'%')
  }
  function tick(now){
    frame=0
    if(!panel.isConnected||!playing||view==='Section'||view==='Manufacturing'||panel.closest('.stale'))return
    if(last)t+=Math.min(80,now-last)*speed/period
    if(t>=1){launching=false;t%=1}
    last=now
    paint()
    frame=requestAnimationFrame(tick)
  }
  function sync(){
    cancelAnimationFrame(frame)
    last=0
    play.innerHTML=playing?pause:icon('play',17)
    play.title=playing?'Pause light':'Play light'
    play.setAttribute('aria-label',play.title)
    toggle.setAttribute('aria-pressed',markers)
    paint()
    if(playing&&view!=='Section'&&view!=='Manufacturing')frame=requestAnimationFrame(tick)
  }
  speedControl.value=speed
  speedControl.onchange=()=>{speed=Number(speedControl.value)}
  play.onclick=()=>{playing=!playing;sync()}
  $('#replay').onclick=()=>{t=0;launching=true;playing=true;sync()}
  function seek(fraction){
    playing=false;launching=false;t=clamp(fraction);sync()
  }
  range.oninput=()=>seek(Number(range.value)/1000)
  toggle.onclick=()=>{markers=!markers;sync()}
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  const cleanup=new MutationObserver(()=>{
    if(panel.isConnected)return
    cancelAnimationFrame(frame)
    observer.disconnect()
    cleanup.disconnect()
  })
  cleanup.observe($('#view'),{childList:true})
  return {seek,layout(next,z,x,y){
    const sameView=view===next
    solid=next==='Joint3D'
    const close=next==='Joint'||solid
    if(close!==detail){
      // Preserve a paused axial position on entry and exit when possible.
      const span=r.trace ? .42 : .28
      const offset=(1-span)/2
      t=close?(t>=offset&&t<=1-offset?(t-offset)/span:0):offset+t*span
      detail=close
      launching=false
      largest.innerHTML=detail?jointSummary:summary
      largest.classList.toggle('lossless',detail?!joint.amount:!peak)
      $('#replay').title=detail?'Replay joint':'Replay from input'
      $('#replay').setAttribute('aria-label',$('#replay').title)
      range.setAttribute('aria-label',detail?'Position in joining region':'Light position')
      light=null
    }
    if(!light)light=positions.map(u=>readPower(u).map(v=>v<=1e-14*r.input?0:Math.sqrt(v/r.input)))
    view=next;zoom=z;dx=x;dy=y
    panel.classList.toggle('section-view',view==='Section')
    if(guide!==$('#drawing .guide')){
      guide=$('#drawing .guide')
      tracks=all('#drawing .guide').map(el=>{
        const point=sampleGuide(el)
        return positions.map(point)
      })
    }
    rebuild()
    if(sameView)paint()
    else sync()
  }}
}
