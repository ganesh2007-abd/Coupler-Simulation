import {icon,$,all,num,fixed} from './shared.js'
import {transport,playback} from './playback.js'
import {jointDiagram,jointReadout} from './joint.js'
import {jointScene,sceneControls} from './joint-scene.js'
import {manufacturing,processControls,processTransport} from './manufacturing.js'
let returnView='Top'
let view='Top', zoom=1, dx=0, dy=0, yaw=.16, tilt=.63
const colors=['#31ccff','#ffb748']
const path=(d,col,width=1,extra='')=>`<path d="${d}" fill="none" stroke="${col}" stroke-width="${width}" ${extra}/>`
const text=(x,y,t,col='#bfcee5',size=14,anchor='middle')=>`<text x="${x}" y="${y}" fill="${col}" font-size="${size}" text-anchor="${anchor}" font-weight="500">${t}</text>`
const ellipse=(x,y,a,b,color,fill)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}" stroke="${color}"/>`
const defs=`<defs>
<linearGradient id="housing" x2="0" y2="1"><stop stop-color="#acd3f9" stop-opacity=".85"/><stop offset=".21" stop-color="#739dc5" stop-opacity=".48"/><stop offset=".5" stop-color="#47739c" stop-opacity=".2"/><stop offset=".88" stop-color="#759dc8" stop-opacity=".5"/><stop offset="1" stop-color="#d4f0ff" stop-opacity=".8"/></linearGradient>
</defs>`
function port(x,y,label,power,color){
  return `<g>${text(x,y-3,label,color,15)}${text(x,y+18,power==null?'Off':fixed(power,3)+' mW','#d4e2f4',13)}</g>`
}
function dimension(a,b,y,value){
  return path(`M${a} ${y-8}v16m0 -8H${b}m0 -8v16M${a+6} ${y-3}l-6 3 6 3M${b-6} ${y-3}l6 3-6 3`,'#9bb6d5')+text(500,y-14,value,'#d9e7fa',14)
}
function fused(c,r){
  const edge=80+Math.min(85,c.join*7)
  let s=dimension(500-edge,500+edge,65,'Fusion length  ·  '+num(c.join)+' mm')
  for(let sign of [-1,1]){
    const i=sign<0?0:1, color=colors[i], y=144+sign*64
    const half=Math.min(9,Math.max(2,c.pitch*.25))
    const radius=Math.min(11,Math.max(4,c.waist*.3))
    const curve=(offset,rad)=> {
      let l=500-edge, t=144+sign*half+rad*radius, p=y+offset
      return `M116 ${p} H190 C${l-95} ${p} ${l-95} ${t} ${l} ${t} H${1000-l} C${1095-l} ${t} ${1095-l} ${p} 810 ${p} H884`
    }
    const outline=curve(-15,-1)+`v30 H810 C${595+edge} ${y+15} ${595+edge} ${144+sign*half+radius} ${500+edge} ${144+sign*half+radius} H${500-edge} C${405-edge} ${144+sign*half+radius} ${405-edge} ${y+15} 190 ${y+15} H116Z`
    s+=`<path d="${outline}" fill="${color}" fill-opacity=".1" stroke="${color}" stroke-opacity=".68"/>`
    for(let j of [-1,1])s+=path(curve(j*12,j*.85),'#bde5ff',2,'opacity=".42"')+path(curve(j*9,j*.68),color,4,'opacity=".17"')
    const active=i?c.ports==='2×2' && c.launch!=='A':c.launch!=='B'
    const left=active?color:'#7690ac'
    s+=path(curve(0,0),color,3,`class="guide" data-waist="${2*edge}" opacity=".32"`)
    for(let side of [-1,1]){
      const x=side<0?116:884, col=side<0?left:color
      s+=`<rect x="${side<0?x:x-22}" y="${y-16}" width="22" height="32" rx="3" fill="url(#housing)" stroke="#a7c4de"/>`
      s+=ellipse(x,y,5,16,'#a2c4e2','#1f3b58')+ellipse(x,y,3,8,col,col)
      if(side<0?active&&c['power'+(i+1)]>0:r.outputs[i]>1e-14*r.input)s+=ellipse(x,y,2,3,'white','white')
    }
    s+=port(58,y,active?'Input '+(i?'B':'A'):i&&c.ports==='1×2'?'Terminated':'Input '+(i?'B':'A'),active?c['power'+(i+1)]:null,left)
    s+=port(943,y,'Output '+(i+1),r.outputs[i],color)
  }
  return s+path('M500 162v31','#97afce',1,'stroke-dasharray="4 3"')+text(500,215,`Waist Ø  ${num(c.waist)} µm`)
}
function section(c,r){
  const g=r.geometry
  let s=''
  for(let i of [0,1]){
    const j=i+1, z=i?1:-1, color=colors[i]
    if(c.method==='fusion'){
      const x=500+z*86*c.pitch/c.waist
      s+=ellipse(x,140,86,86,color,color+'33')+ellipse(x,140,3,3,color,color)
    }else{
      const a=85*(1-2*c['depth'+j]/c['clad'+j]), b=Math.sqrt(85**2-a*a)
      const x=500+z*(a+Math.min(40,(c.gap+c.film)*1.5))
      s+=`<path d="M${x-z*a} ${140-b} A85 85 0 1 ${i} ${x-z*a} ${140+b}Z" fill="${color}33" stroke="${color}"/>`
      const core=85*c['core'+j]/c['clad'+j]
      s+=ellipse(x,140,core,core,color,color)
      s+=text(500+z*289,152,`Residual  ${num((i?g.two:g.one).residual)} µm`)
    }
    s+=text(500+z*289,124,(c.method==='fusion'?'Lobe ':'Fiber ')+j,color,17)
  }
  return s+text(500,258,c.method==='fusion'?`Center spacing ${c.pitch} µm`:`Opposed cut profiles  ·  Normal spacing ${num(g.normal)} µm`)
}
function projected(c,r){
  const fusion=c.method==='fusion', top=view==='Top',side=view==='Side'
  const a=top||side?0:yaw, b=side?Math.PI/2:top?0:tilt
  function project(x,y,z){
    const v=x*Math.sin(a)+y*Math.cos(a)
    return [500+x*Math.cos(a)-y*Math.sin(a),144+v*Math.cos(b)-z*Math.sin(b),v*Math.sin(b)+z*Math.cos(b)]
  }
  const segments=[], names=[], guides=[],channels=[]
  for(let i of [0,1]){
    const sign=i?1:-1, angle=i?c.angle*Math.PI/180:0
    const point=t=>{
      if(fusion){
        let f=Math.min(1,Math.max(0,(Math.abs(t)-.29)*2.1))
        f=f*f*(3-2*f)
        return project(t*334,sign*(c.pitch*.35+64*f),0)
      }
      const f=i?Math.min(319,88/Math.max(.001,Math.sin(angle))):328
      return project(t*f*Math.cos(angle),t*f*Math.sin(angle)+(i?Math.max(-52,Math.min(52,c.offset*.25)):0),
                     sign*(r.geometry.normal*.45+Math.min(66,t*t*1400/c['r'+(i+1)])))
    }
    channels.push(Array.from({length:121},(_,j)=>point((j-60)/60)))
  }
  // Reserve room for end labels when a rotated channel points vertically.
  const extent=Math.max(...channels.flat().map(p=>Math.abs(p[1]-144)))
  const fit=Math.min(1,88/extent)
  for(const [i,channel] of channels.entries()){
    const points=channel.map(([x,y])=>[500+(x-500)*fit,144+(y-144)*fit])
    for(let j=0;j<120;j++){
      const p=points[j],q=points[j+1]
      segments.push({d:`M${p[0]} ${p[1]}L${q[0]} ${q[1]}`,i,depth:channel[j][2],w:fusion?Math.min(24,10+Math.max(0,Math.abs(j-60)-16)):23})
    }
    guides.push(`<polyline class="guide" points="${points.join(' ')}" fill="none" stroke="none"/>`)
    for(let t of [-1,1]){
      const [x,y]=points[t===1?120:0]
      names.push(text(x+(Math.abs(x-500)>120?Math.sign(x-500)*60:0),y+(Math.abs(x-500)>120?4:Math.sign(y-144)*28),t===1?'Out '+(i+1):i?c.ports==='1×2'?'Off':'In B':'In A',colors[i]))
    }
  }
  const ordered=segments.sort((p,q)=>p.depth-q.depth)
  let s=''
  for(const plane of [ordered.filter(p=>p.depth<0),ordered.filter(p=>p.depth>=0)])
    for(const layer of [0,1,2])for(const p of plane)
      s+=path(p.d,[colors[p.i],'#1b324c',p.i?'#735a38':'#225574'][layer],[p.w,p.w-2,3][layer],'stroke-linecap="round"')
  return s+guides.join('')+names.join('')+text(175,252,fusion?`Join  ${c.join} mm`:`${c.angle}°  ·  r₁ / r₂  ${c.r1} / ${c.r2} mm`)
}
export function geometry(){
  return `<section id="geometry"><div class="geohead"><h2>${icon('sim',19)}Light propagation</h2>
  <button id="processLight" aria-pressed="true" title="Show estimated light and power during assembly">${icon('sim',16)}Light estimate</button>
  <button id="manufacture"></button>
  <button id="markers" aria-label="Loss markers" aria-pressed="true">${icon('loss',15)}Loss markers</button><div class="views">${['Top','Side','Section','3D'].map(v=>`<button data-view="${v}">${v}</button>`).join('')}</div><button id="fullscreen"></button></div>
  ${processControls()}${jointReadout()}${sceneControls()}
  <div class="stage"><svg id="drawing" viewBox="0 0 1000 285" xmlns="http://www.w3.org/2000/svg" aria-label="Coupler schematic"></svg>
  <canvas id="light" aria-hidden="true"></canvas><canvas id="processCanvas" aria-hidden="true"></canvas></div>
  <div class="caption">${icon('info',14)} <span id="caption"></span></div>
  <div class="zoom"><button id="focusJoint" aria-pressed="false">${icon('focus')}<span>Zoom to joint</span></button><button id="zoomOut" title="Zoom out" aria-label="Zoom out">${icon('minus')}</button><span id="zoomLevel"></span><button id="zoomIn" title="Zoom in" aria-label="Zoom in">${icon('plus')}</button><button id="resetView" title="Reset view" aria-label="Reset view">${icon('fit')}</button></div>
  ${transport()}${processTransport()}</section>`
}

function wireFullscreen(panel){
  const button=$('#fullscreen')
  function update(active){
    panel.classList.toggle('expanded',active)
    button.setAttribute('aria-label',active?'Exit full screen':'Full screen')
    button.title=active?'Exit full screen (Esc)':'Full screen'
    button.innerHTML=icon(active?'collapse':'expand',17)+`<span>${active?'Exit':'Full screen'}</span>`
  }
  update(false)
  panel.onfullscreenchange=()=>update(document.fullscreenElement===panel)
  button.onclick=async()=>{
    if(document.fullscreenElement===panel){
      await document.exitFullscreen()
    }else if(panel.classList.contains('expanded')){
      update(false)
    }else{
      // Use the whole browser viewport if the host disallows native fullscreen.
      try{await panel.requestFullscreen()}catch{update(true)}
    }
  }
  function escape(e){
    if(e.key==='Escape'&&!document.fullscreenElement&&!$('dialog').open&&panel.classList.contains('expanded')){
      update(false)
      button.focus()
    }
  }
  document.addEventListener('keydown',escape)
  const cleanup=new MutationObserver(()=>{
    if(panel.isConnected)return
    document.removeEventListener('keydown',escape)
    cleanup.disconnect()
  })
  cleanup.observe($('#view'),{childList:true})
}
export function wireGeometry(c,r,restart,initialView){
  const svg=$('#drawing')
  const panel=$('#geometry')
  wireFullscreen(panel)
  if(restart){if(view!=='Manufacturing')view='Top';zoom=1;dx=dy=0}
  if(initialView){
    view=initialView
    returnView='Joint3D'
    zoom=1;dx=dy=0
  }
  const workshop=manufacturing(c,r,colors)
  const scene=jointScene(c,r,colors)
  const endView=$('#endView')
  const player=playback(r,colors,restart,scene)
  const focus=$('#focusJoint')
  let previous='Top'
  const detailView=()=>view==='Joint'||view==='Joint3D'
  const tabs=all('[data-view]')
  function transform(){
    svg.querySelector('g').setAttribute('transform',`translate(${dx+500} ${dy+144}) scale(${zoom}) translate(-500 -144)`)
    $('#zoomLevel').textContent=Math.round(zoom*100)+'%'
    $('#zoomOut').disabled=zoom<=.5
    $('#zoomIn').disabled=zoom>=10
    player.layout(view,zoom,dx,dy)
    workshop.layout(view==='Manufacturing',zoom,dx,dy)
  }
  function draw(){
    const detail=detailView(),solid=view==='Joint3D'
    const building=view==='Manufacturing'
    panel.classList.toggle('process-view',building)
    $('#manufacture').innerHTML=building?icon('sim',16)+'Back to light':icon('geo',16)+'Manufacturing 3D'
    $('#manufacture').title=building?'Back to light':'Watch manufacturing in 3D'
    svg.setAttribute('aria-label',building?'Manufacturing model. Drag to rotate.':'Coupler schematic')
    $('#jointData').hidden=!detail
    $('#layers').hidden=!solid
    $('#sceneNote').textContent=scene.note()
    panel.classList.toggle('solid-view',solid)
    panel.classList.toggle('joint-view',detail)
    focus.setAttribute('aria-pressed',detail)
    focus.querySelector('span').textContent=detail?'Overview':'Zoom to joint'
    focus.title=detail?'Return to overview':'Zoom to joining region'
    $('.geohead h2').lastChild.textContent=building?(c.method==='fusion'?'Fused taper · 3D':'Side polishing · 3D'):detail?'Joining region':'Light propagation'
    for(const tab of tabs){
      const key=tab.dataset.view
      tab.hidden=detail&&['Side','Section'].includes(key)
      tab.textContent=detail?(key==='Top'?'2D joint':key==='3D'?'3D joint':key):key
      const active=detail?key===(solid?'3D':'Top'):key===view
      tab.classList.toggle('active',active)
      tab.setAttribute('aria-pressed',active)
    }
    $('#caption').textContent=building?'Estimated optics · Drag to rotate · Shift + drag to pan':solid?'Drag to rotate · Shift + drag to pan · Not to scale':
      detail?(r.trace?'Click along the join to inspect · Loss applied at exit':'Contact schematic · Transfer applied at crossing'):
      view==='3D'?'Drag to rotate · Shift + drag to pan · Schematic':view==='Section'?'Cross section · Not to scale':'Slowed schematic · Losses by region'
    svg.innerHTML=defs+`<g>${solid||building?'':detail?jointDiagram(c,r,colors):view==='Section'?section(c,r):view==='Top'&&c.method==='fusion'?fused(c,r):projected(c,r)}</g>`
    transform()
  }
  function reset(end=false){
    zoom=1;dx=dy=0;yaw=.16;tilt=.63
    scene.reset(end)
    workshop.reset()
    endView.setAttribute('aria-pressed',end)
    draw()
  }
  endView.onclick=()=>reset(endView.getAttribute('aria-pressed')!=='true')
  focus.onclick=()=>{
    if(detailView())view=previous
    else{previous=view==='Section'?'Top':view;view=view==='3D'?'Joint3D':'Joint'}
    reset()
  }
  $('#manufacture').onclick=()=>{
    if(view==='Manufacturing')view=returnView
    else{ returnView=view;view='Manufacturing' }
    reset()
    if(view==='Manufacturing')panel.scrollIntoView({block:'nearest'})
  }
  $('#inspectAssembly').onclick=()=>{view='Joint3D';reset()}
  svg.ondblclick=()=>view==='Manufacturing'?reset():focus.click()
  tabs.forEach(btn=>btn.onclick=()=>{
    view=detailView()?(btn.dataset.view==='3D'?'Joint3D':'Joint'):btn.dataset.view
    reset()
  })
  all('[data-layer]').forEach(btn=>btn.onclick=()=>{
    const key=btn.dataset.layer
    scene.toggle(key)
    btn.setAttribute('aria-pressed',scene.layers[key])
    $('#sceneNote').textContent=scene.note()
    transform()
  })
  function magnify(factor,x=500,y=144){
    const next=Math.max(.5,Math.min(10,zoom*factor))
    dx=(x-500)+(dx-x+500)*next/zoom
    dy=(y-144)+(dy-y+144)*next/zoom
    zoom=next
    transform()
  }
  $('#zoomIn').onclick=()=>magnify(1.25)
  $('#zoomOut').onclick=()=>magnify(1/1.25)
  $('#resetView').onclick=()=>reset()
  svg.onwheel=e=>{
    if(!panel.classList.contains('expanded')&&!e.ctrlKey)return
    e.preventDefault()
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    magnify(Math.exp(-Math.sign(e.deltaY)*.16),point.x,point.y)
  }
  const pointers=new Map()
  const distance=()=>{
    const [a,b]=[...pointers.values()]
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  let moved=0
  svg.onpointerdown=e=>{
    svg.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,new DOMPoint(e.clientX,e.clientY))
    moved=pointers.size>1?Infinity:0
  }
  svg.onpointermove=e=>{
    const old=pointers.get(e.pointerId)
    if(!old)return
    const before=pointers.size===2?distance():0
    const x=e.clientX-old.x,y=e.clientY-old.y
    moved+=Math.hypot(x,y)
    pointers.set(e.pointerId,new DOMPoint(e.clientX,e.clientY))
    if(pointers.size===2&&before>0){
      const [a,b]=[...pointers.values()]
      const mid=new DOMPoint((a.x+b.x)/2,(a.y+b.y)/2).matrixTransform(svg.getScreenCTM().inverse())
      magnify(distance()/before,mid.x,mid.y)
      return
    }
    if(view==='Manufacturing'&&!e.shiftKey){workshop.rotate(x,y);transform()}
    else if(view==='Joint3D'&&!e.shiftKey){
      if(x||y)endView.setAttribute('aria-pressed',false)
      scene.rotate(x,y);transform()
    }
    else if(view==='3D'&&!e.shiftKey){yaw+=x*.008;tilt+=y*.008;draw()}
    else{
      const scale=svg.getScreenCTM().a
      dx+=x/scale;dy+=y/scale
      transform()
    }
  }
  svg.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(view==='Joint'&&r.trace&&moved<4){
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.querySelector('g').getScreenCTM().inverse())
      player.seek((point.x-80)/840)
    }
  }
  svg.onlostpointercapture=svg.onpointercancel=e=>pointers.delete(e.pointerId)
  draw()
}
