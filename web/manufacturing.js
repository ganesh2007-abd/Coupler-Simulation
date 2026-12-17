import {$,all,num,icon} from './shared.js'
import {chapters,processFrame} from './process-model.js'
import {drawProcess} from './process-scene.js'
import {meterMarkup,processMeter} from './process-meter.js'

const pause='<svg width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" stroke-width="4"><path d="M4 2v12M12 2v12"/></svg>'
const explanations={
  fusion:['Bring the two fibers together between the grips.',
    'The heater warms the central section.',
    'The softened cladding merges along the contact.',
    'The grips pull apart and the fused waist narrows.',
    'The heater withdraws and the taper cools.',
    'Inspect the waist and both transitions.'],
  polish:['Bend each fiber over its curved support.',
    'Polish the underside of fiber 1 to a flat face.',
    'Polish the upper side of fiber 2 to a flat face.',
    'Turn fiber 2 to the selected crossing angle.',
    'Bring the two flat faces together.',
    'Inspect the crossing and the remaining cladding.']
}

function dimensions(c,m){
  const [a,b]=m.fibers
  if(c.method==='fusion'){
    if(m.step<=2)return `Target join ${num(c.join)} mm · Waist ${num(c.waist)} µm`
    if(m.step===3)return `Draw animation ${Math.round(m.draw*100)}% · Target waist ${num(c.waist)} µm`
    return `Join ${num(c.join)} mm · Pitch ${num(c.pitch)} µm`
  }
  if(m.step===0)return `r₁ ${num(c.r1)} mm · r₂ ${num(c.r2)} mm`
  if(m.step<3){
    const i=m.step,f=m.fibers[i-1]
    return `r${i===1?'₁':'₂'} ${num(c['r'+i])} mm · Cut ${f.removed.toFixed(1)} / ${num(c['depth'+i])} µm`
  }
  if(m.step===3)return `Crossing ${m.angle.toFixed(1)}° · Target ${num(c.angle)}°`
  if(m.step===4)return `${num(c.angle)}° · Gap ${num(c.gap)} µm · Film ${num(c.film)} µm`
  return `Residual ${num(a.remaining)} / ${num(b.remaining)} µm · ${num(c.angle)}°`
}

export function processControls(){
  return `<div id="processInfo">
    <div id="chapters" role="group" aria-label="Manufacturing steps"></div>
    <div class="processReadout"><span id="processAction" aria-live="polite"></span><b id="processDimensions"></b></div>
    ${meterMarkup()}
  </div>`
}

export function processTransport(){
  return `<div id="processBar">
    <button id="playProcess"></button>
    <button id="replayProcess" title="Replay manufacturing" aria-label="Replay manufacturing">${icon('reset',17)}</button>
    <select id="processSpeed" aria-label="Manufacturing speed">${[.25,.5,1,2].map(v=>`<option value="${v}">${v}×</option>`).join('')}</select>
    <button id="prevStep" aria-label="Previous step" title="Previous step">‹</button>
    <span id="stepNumber"></span>
    <button id="nextStep" aria-label="Next step" title="Next step">›</button>
    <input id="processPosition" type="range" min="0" max="6000" value="0" aria-label="Manufacturing progress">
    <button id="inspectAssembly">${icon('geo',16)}Finished joint</button>
  </div>`
}

let speed=1
export function manufacturing(c,r,colors){
  const canvas=$('#processCanvas'),range=$('#processPosition'),play=$('#playProcess')
  const labels=chapters[c.method]
  $('#chapters').innerHTML=labels.map((name,i)=>`<button><span>${i+1}</span>${name}</button>`).join('')
  const buttons=all('#chapters button')
  const pose={yaw:0,tilt:0}
  let meter,showLight=true
  const toggle=$('#processLight')
  toggle.onclick=()=>{
    showLight=!showLight
    toggle.setAttribute('aria-pressed',showLight)
    paint()
  }
  let time=0,step=-1,active=false,playing=false,last=0,frame=0
  function paint(){
    if(!active)return
    const m=processFrame(c,time)
    if(step!==m.step){
      step=m.step
      buttons.forEach((b,i)=>{
        b.setAttribute('aria-current',i===step?'step':'false')
        b.classList.toggle('passed',i<step)
      })
      $('#processAction').textContent=explanations[c.method][step]
      $('#stepNumber').textContent=`${step+1} / ${labels.length}`
      $('#prevStep').disabled=step===0
      $('#nextStep').disabled=step===labels.length-1
    }
    $('#processDimensions').textContent=dimensions(c,m)
    range.value=Math.round(time*1000)
    range.style.setProperty('--travel',time/labels.length*100+'%')
    range.setAttribute('aria-valuetext',`${labels[step]} · ${Math.round((time-step)*100)}%`)
    if(!meter)meter=processMeter(c,r)
    const optical=showLight?meter(m):null
    if(!showLight){
      $('#processMeter').hidden=true
      $('#processWarning').hidden=true
    }
    drawProcess(canvas,c,m,colors,pose,optical)
  }
  function tick(now){
    if(!active||!canvas.isConnected||canvas.closest('.stale'))return
    if(!last||now-last>=30){
      if(last)time=Math.min(labels.length,time+Math.min(100,now-last)*speed/4000)
      last=now
      if(time>=labels.length){setPlaying(false);return}
      paint()
    }
    frame=requestAnimationFrame(tick)
  }
  function setPlaying(on){
    cancelAnimationFrame(frame)
    last=0
    playing=on
    if(on&&time>=labels.length)time=0
    play.innerHTML=on?pause:icon('play',16)
    play.title=on?'Pause manufacturing':'Play manufacturing'
    play.setAttribute('aria-label',play.title)
    paint()
    if(on)frame=requestAnimationFrame(tick)
  }
  function jump(i){
    // Hold a representative pose when stepping through a paused animation.
    time=i+(playing?0:.55)
    setPlaying(playing)
  }
  buttons.forEach((btn,i)=>btn.onclick=()=>jump(i))
  $('#nextStep').onclick=()=>jump(step+1)
  $('#prevStep').onclick=()=>jump(step-1)
  $('#processSpeed').value=speed
  $('#processSpeed').onchange=e=>speed=Number(e.target.value)
  $('#replayProcess').onclick=()=>{time=0;setPlaying(true)}
  play.onclick=()=>setPlaying(!playing)
  range.oninput=()=>{time=Number(range.value)/1000;setPlaying(false)}
  function resize(){
    if(!active)return
    const ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(5000000/Math.max(1,canvas.clientWidth*canvas.clientHeight)))
    canvas.width=Math.round(canvas.clientWidth*ratio)
    canvas.height=Math.round(canvas.clientHeight*ratio)
    paint()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  const cleanup=new MutationObserver(()=>{
    if(canvas.isConnected)return
    cancelAnimationFrame(frame)
    observer.disconnect()
    cleanup.disconnect()
  })
  cleanup.observe($('#view'),{childList:true})
  return {
    reset(){pose.yaw=pose.tilt=0},
    rotate(x,y){pose.yaw+=x*.008;pose.tilt+=y*.008},
    layout(show,zoom,dx,dy){
      Object.assign(pose,{zoom,dx,dy})
      if(show===active){paint();return}
      active=show
      time=0
      setPlaying(show&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
    }
  }
}
