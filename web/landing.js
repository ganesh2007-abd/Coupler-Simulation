import {$,all,icon} from './shared.js'

const destinations=[
  ['parameters','controls','Parameters','Set the source, fiber dimensions and fabrication method.'],
  ['simulator','sim','Simulator','Trace power and losses along both optical paths.'],
  ['model','geo','3D lab','Rotate the joint or watch the manufacturing sequence.']
]

function preview(key){
  let paths=''
  for(let i=0;i<30;i++){
    const t=i/29
    if(key==='parameters'){
      const x=12+i*13
      const h=12+Math.sin(t*5.4)**2*45+Math.cos(t*15)**4*16
      paths+=`<path d="M${x} ${86-h}v${2*h}" stroke-width="3" opacity="${.35+.65*t}"/>`
    }else if(key==='simulator'){
      paths+=`<path d="M-10 ${145-t*32} C90 ${150-t*40} 110 ${t*128-46} 209 82 S312 ${228-218*t} 420 50" opacity=".65"/>`
    }else{
      paths+=`<ellipse cx="${53+295*t}" cy="${119-68*t}" rx="${12+17*Math.cos(t*Math.PI)**2}" ry="${18+41*Math.cos(t*Math.PI)**2}" transform="rotate(-20 ${53+295*t} ${119-68*t})" opacity=".85"/>`
    }
  }
  return `<svg viewBox="0 0 400 170" aria-hidden="true"><defs><linearGradient id="${key}Tint" gradientUnits="userSpaceOnUse" x2="400">
  <stop stop-color="#7052ee"/><stop offset=".48" stop-color="#dbceff"/><stop offset="1" stop-color="#4ee3ff"/></linearGradient></defs>
  <g stroke="url(#${key}Tint)" fill="none">${paths}</g></svg>`
}

function glass(){
  return `<svg viewBox="0 0 500 330" aria-hidden="true">
  <defs>${['#9973ff','#44cfff'].map((color,i)=>`
    <linearGradient id="glass${i}" x2="0" y2="1">
    ${[.65,.08,.3,.8,.25,.06,.7].map((a,j)=>`<stop offset="${j/6}" stop-color="${color}" stop-opacity="${a}"/>`).join('')}
    </linearGradient>`).join('')}</defs>
    ${[0,1].map(i=>`<g class="rod rod${i}" transform="translate(250 165)">
    <rect x="-209" y="-24" width="418" height="48" rx="2" fill="url(#glass${i})" stroke="${i?'#48cfff':'#9973ff'}"/>
    <path d="M-208 0H208" stroke="#fff" stroke-width="3"/>
    <ellipse cx="209" cy="0" rx="9" ry="24" stroke="white" fill="${i?'#4abbff':'#a486ff'}"/>
    <ellipse cx="209" cy="0" rx="3" ry="8" fill="white"/></g>`).join('')}
  </svg>`
}

// Draw the fine strands once. Only the traveling light packets need a frame loop.
function lightArt(){
  const base=$('#strand'), moving=$('#pulses'), frame=$('#art')
  const still=base.getContext('2d',{willReadFrequently:true}), ctx=moving.getContext('2d')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  let width,height,packets=[],animation,time=0,previous=0,visible=false,paused=reduce.matches
  function path(x,sign,phase,spread){
    const t=x-.5, fan=Math.pow(Math.abs(t)*2,1.52)
    const wave=Math.sin(t*6.6)*.16+Math.sin(t*10.5)*.08+t*.27
    const twist=Math.cos(phase+t*9)*.65+Math.sin(phase-t*14)*.36
    return height*(.56+sign*wave+fan*spread*twist+.016*Math.sin(phase+t*24)+.032*Math.sin(t*12))
  }
  function glow(context,x,y,r,color,alpha){
    const gradient=context.createRadialGradient(x,y,0,x,y,r)
    gradient.addColorStop(0,`rgba(${color},${alpha})`)
    gradient.addColorStop(1,`rgba(${color},0)`)
    context.fillStyle=gradient
    context.fillRect(x-r,y-r,r*2,r*2)
  }
  function sprite(color){
    const tile=document.createElement('canvas')
    tile.width=tile.height=32
    glow(tile.getContext('2d'),16,16,16,color,.5)
    return tile
  }
  function draw(){
    width=frame.clientWidth;height=frame.clientHeight
    if(!width||!height)return
    const scale=Math.min(devicePixelRatio,2)
    for(const canvas of [base,moving]){
      canvas.width=width*scale;canvas.height=height*scale
      canvas.getContext('2d').scale(scale,scale)
    }
    let seed=937
    const random=()=>((seed=seed*16807%2147483647)-1)/2147483646
    packets=[]
    still.globalCompositeOperation='lighter'
    for(let i=0;i<750;i++){
      const x=random(),y=random()*height
      glow(still,x*width,y,random()*2+.45,'163,160,255',random()*.65)
    }
    for(const sign of [1,-1]){
      const color=sign===1?'134,72,255':'32,155,255'
      const shine=sprite(color)
      const line=still.createLinearGradient(0,0,width,0)
      line.addColorStop(0,sign===1?'#ad62fc':'#4540dd')
      line.addColorStop(.34,sign===1?'#6935fd':'#3763ff')
      line.addColorStop(.5,'#afa2ff')
      line.addColorStop(.7,sign===1?'#8841fb':'#116eff')
      line.addColorStop(1,sign===1?'#fa66e8':'#30ddff')
      for(let i=0;i<74;i++){
        const x=i/73
        glow(still,x*width,path(x,sign,1,0),height*.31,color,.026)
      }
      for(let i=0;i<185;i++){
        const phase=random()*Math.PI*2,spread=.03+Math.pow(random(),2)*.38
        const linePath=new Path2D()
        for(let j=0;j<=125;j++){
          const x=j/125
          linePath.lineTo(x*width,path(x,sign,phase,spread))
        }
        still.strokeStyle=line
        still.globalAlpha=.09+random()*.4
        still.lineWidth=.24+random()*.84
        still.stroke(linePath)
        if(i%7===0){
          still.globalAlpha=.035;still.lineWidth=7;still.stroke(linePath)
        }
        if(i%2===0)packets.push({sign,phase,spread,shine,offset:random(),speed:.05+.14*random(),radius:random()*1.55+.4})
        for(let j=0;j<13;j++){
          const x=random(),y=path(x,sign,phase,spread)+(random()-.5)*random()*height*.28
          still.globalAlpha=random()*.8;still.fillStyle=line
          still.beginPath();still.arc(x*width,y,random()**3*1.5+.35,0,Math.PI*2);still.fill()
        }
      }
      still.globalAlpha=1
    }
    glow(still,width*.5,height*.56,height*.31,'147,80,255',.32)
    paint()
  }
  function paint(){
    ctx.clearRect(0,0,width,height)
    ctx.globalCompositeOperation='lighter'
    for(const p of packets){
      const u=(p.offset+time*p.speed)%1
      const y=path(u,p.sign,p.phase,p.spread), x=u*width
      const radius=7*p.radius
      ctx.drawImage(p.shine,x-radius,y-radius,radius*2,radius*2)
      ctx.strokeStyle='rgba(234,244,255,.88)'
      ctx.lineWidth=p.radius
      ctx.beginPath();ctx.moveTo(x,y)
      const t=u-p.radius*3/width
      ctx.lineTo(t*width,path(t,p.sign,p.phase,p.spread));ctx.stroke()
    }
  }
  function tick(now){
    if(now-previous>=30){
      time+=Math.min((now-previous)/1000,.05);previous=now;paint()
    }
    animation=requestAnimationFrame(tick)
  }
  const toggle=$('#pauseArt')
  function play(){
    cancelAnimationFrame(animation)
    toggle.setAttribute('aria-label',(paused?'Play':'Pause')+' light animation')
    toggle.innerHTML=paused?icon('play',15):'<span></span><span></span>'
    if(visible&&!paused&&!document.hidden)animation=requestAnimationFrame(tick)
  }
  toggle.onclick=()=>{paused=!paused;play()}
  reduce.onchange=()=>{paused=reduce.matches;play()}
  document.addEventListener('visibilitychange',play)
  new IntersectionObserver(([item])=>{visible=item.isIntersecting;play()}).observe(frame)
  new ResizeObserver(draw).observe(frame)
}

export function landing(){
  $('.inspect').insertAdjacentHTML('afterbegin',icon('geo',18))
  $('.destinations').innerHTML=destinations.map(([key,symbol,title,copy])=>`<a href="#${key}">
    ${preview(key)}<h3>${icon(symbol,21)}${title}<span>↗</span></h3><p>${copy}</p></a>`).join('')
  $('.shortcuts').innerHTML=[['studies','Design studies'],['lab','Lab validation'],['formulas','Formulas'],['saved','Saved runs']]
    .map(([key,label])=>`<a href="#${key}">${icon(key)}${label} <span>↗</span></a>`).join('')
  $('.method-art').innerHTML=glass()
  const reveal=new IntersectionObserver(items=>items.forEach(item=>{
    if(item.isIntersecting)item.target.classList.add('arrived')
  }),{threshold:.08})
  all('.landing-section h2,.destinations a,.shortcuts,.method-copy article').forEach(el=>{
    el.classList.add('reveal');reveal.observe(el)
  })
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let pending=false
  function scroll(){
    pending=false
    if($('#home').hidden)return
    const hero=$('.hero'), methods=$('#methods').getBoundingClientRect()
    const progress=Math.min(1,Math.max(0,(innerHeight*.43-methods.top)/(methods.height*.56)))
    hero.style.setProperty('--slide',reduced.matches?'0px':Math.min(scrollY,hero.offsetHeight)*.2+'px')
    $('.method-art').style.setProperty('--angle',reduced.matches?'45deg':(5+progress*40)+'deg')
    $('.landing-bar').classList.toggle('scrolled',scrollY>30)
    const active=methods.top<innerHeight*.45?'#methods':$('#spaces').getBoundingClientRect().top<innerHeight*.45?'#spaces':'#home'
    all('.anchors a').forEach(link=>link.classList.toggle('here',link.hash===active))
  }
  function schedule(){
    if(!pending){pending=true;requestAnimationFrame(scroll)}
  }
  addEventListener('scroll',schedule,{passive:true})
  new ResizeObserver(schedule).observe($('#home'))
  reduced.addEventListener('change',scroll)
  scroll()
  lightArt()
}
