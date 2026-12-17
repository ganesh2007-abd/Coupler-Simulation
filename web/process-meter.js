import {$,fixed} from './shared.js'
import {processOptics,interaction} from './process-optics.js'

export function meterMarkup(){
  return `<div id="processMeter" aria-label="Estimated optical response">
    <div><span id="exchangeLabel"></span><b id="processCross"></b><svg id="exchangeTrend"></svg></div>
    <div><span>Outputs 1 / 2 · mW</span><b><em id="processOut1"></em> / <em id="processOut2"></em></b></div>
    <div><span>Split 1 : 2</span><b id="processSplit"></b><i id="processRatio"></i></div>
    <div><span>Excess loss</span><b id="processLoss"></b><svg id="lossTrend"></svg></div>
  </div><div id="processWarning" hidden>Axial sampling is too coarse for a live estimate. Only endpoints are shown.</div>`
}

// A preview over the entire normalized interaction, independent of play
// direction and frame rate. A marker follows the current sample on seek.
function trend(svg,series,range){
  const valid=series.filter(Number.isFinite)
  if(valid.length!==series.length||!valid.length){svg.style.display='none';return ()=>{}}
  const bottom=range?range[0]:Math.min(0,...valid)
  const span=(range?range[1]:Math.max(...valid))-bottom||1
  const y=v=>32-28*(v-bottom)/span
  const path=series.map((v,i)=>`${i?'L':'M'}${3+i*90/(series.length-1)} ${y(v)}`).join(' ')
  svg.setAttribute('viewBox','0 0 96 36')
  svg.setAttribute('aria-hidden','true')
  svg.innerHTML=`<path d="M3 32H93" stroke="currentColor" opacity=".2"/>
    <path d="${path}" stroke="currentColor" stroke-width="1.7" fill="none"/>
    <circle r="3" fill="white" stroke="currentColor" stroke-width="1.5"/>`
  const cursor=svg.querySelector('circle')
  return (f,v)=>{
    cursor.setAttribute('cx',3+90*f)
    cursor.setAttribute('cy',y(v))
  }
}

export function processMeter(c,r){
  const model=processOptics(c,r)
  const dual=r.flow.launch.every(v=>v>0)
  const exchange=s=>dual?100*s.net/r.input:s.cross
  const fromA=r.flow.launch[0]>0
  $('#exchangeLabel').textContent=dual?'Net to 2 / input':`Coupling ${fromA?'1 → 2':'2 → 1'}`
  $('#processMeter').title=(dual?'Signed change in fiber 2 as a share of launched power. ':
    'Coupling is the share transferred before joint and exit losses. ')+
    'Curves show estimated change from separated fibers to the finished joint. '+
    (c.method==='fusion'?'The effective length follows a prefix of the final power trace.':
      'Transfer ramps toward the supplied or calibrated final fraction as the faces approach.')
  const series=model.coarse?[]:Array.from({length:181},(_,i)=>model.at(interaction(c,i/180)))
  const moveCross=trend($('#exchangeTrend'),series.map(exchange))
  const moveLoss=trend($('#lossTrend'),series.map(s=>s.excess))
  return m=>{
    const s=model.frame(m)
    $('#processWarning').hidden=!!s
    $('#processMeter').hidden=!s
    if(!s)return null
    const ratio=exchange(s)
    $('#processCross').textContent=ratio==null?'—':ratio.toFixed(1)+'%'
    $('#processOut1').textContent=fixed(s.outputs[0])
    $('#processOut2').textContent=fixed(s.outputs[1])
    $('#processLoss').textContent=s.excess==null?'∞ dB':fixed(s.excess)+' dB'
    $('#processSplit').textContent=s.split==null?'—':s.split.toFixed(1)+' : '+(100-s.split).toFixed(1)
    $('#processRatio').hidden=s.split==null
    $('#processRatio').style.setProperty('--part',s.split+'%')
    moveCross(s.x,ratio)
    moveLoss(s.x,s.excess)
    return s
  }
}
