// The solver describes the finished device. These schedules assign a
// fraction of its interaction to a pose, not to a measured process time.
export function progress(c,m){
  return c.method==='fusion' ? (m.fuse+m.draw)/2 : m.join
}

export function interaction(c,x){
  if(c.method==='fusion')return x<=.5 ? .4*x : .2+1.6*(x-.5)
  return Math.max(0,2*x-1)**2
}

const sum=pair=>pair[0]+pair[1]
const mix=(a,b,t)=>a+(b-a)*t
const clamp=x=>Math.min(1,Math.max(0,x))

function traceAt(trace,f){
  const index=clamp(f)*(trace.length-1),j=Math.floor(index)
  const a=trace[j],b=trace[Math.min(j+1,trace.length-1)]
  return [mix(a[1],b[1],index-j),mix(a[2],b[2],index-j)]
}

// Symmetric quadrature transfer as in optics.engine, including relative
// phase for a coherent dual launch. A curve supplies the endpoint only.
function crossed(c,r,f){
  const [a,b]=r.flow.entry
  const phase=r.geometry.phaseRad
  const cross=phase==null?clamp(f*(r.geometry.cross??c.cross)/100):Math.sin(f*phase)**2
  const product=phase==null?Math.sqrt(cross*(1-cross)):Math.sin(f*phase)*Math.cos(f*phase)
  const interference=c.launch==='Coherent'
    ? 2*Math.sqrt(a*b)*product*Math.sin(c.phase*Math.PI/180) : 0
  const first=Math.max(0,Math.min(a+b,mix(a,b,cross)-interference))
  return [first,a+b-first]
}

export function processOptics(c,r){
  const {entry,launch}=r.flow
  const fusion=c.method==='fusion'
  const coarse=fusion&&r.warnings.some(w=>w.includes('Axial sampling'))
  const other=(r.geometry.other??c.other)+(r.geometry.processDb??0)
  // Fixed lead allowances on either side, including an initially dark
  // channel. Inferring gain from output/exit would fail for a dark port.
  const leadGain=[1,2].map(i=>{
    const mm=fusion?c.join:r.geometry[i===1?'one':'two'].span
    const length=c['length'+i]-mm/1000
    const db=c['atten'+i]*length/1000+c['connector'+i]+c['bend'+i]
    return 10**(-db/20)
  })
  function at(f){
    if(coarse&&f>0&&f<1)return null
    const end=f===1
    const mixed=end?r.flow.mixed:f===0?entry:fusion?traceAt(r.trace,f):crossed(c,r,f)
    const gain=(1-f*c.reflection/100)*10**(-f*(c.radiation+c.absorption+other)/10)
    const exit=end?r.flow.exit:mixed.map(p=>p*gain)
    const outputs=end?r.outputs:exit.map((p,i)=>p*leadGain[i])
    const useful=sum(outputs)
    const split=end?r.split:useful?100*outputs[0]/useful:null
    const excess=end?r.excess:useful?Math.max(0,-10*Math.log10(useful/r.input)):null
    const jointLoss=Math.max(0,sum(mixed)-sum(exit))
    const net=mixed[1]-entry[1]
    const cross=sum(entry)===0||(launch[0]&&launch[1])?null:
      Math.min(100,100*mixed[launch[0]?1:0]/sum(entry))
    return {f,outputs,mixed,exit,split,excess,jointLoss,net,cross}
  }
  function frame(m){
    const x=progress(c,m),f=interaction(c,x),state=at(f)
    if(!state)return null
    const half=fusion ? m.halfWaist/(m.grip+49)/2 : 0
    const start=.5-half,stop=.5+half
    // Draw the visible coupler between the two lead reference planes.
    // Keep lumped joint loss at the exit, separate from channel exchange.
    function power(u){
      if(u<start)return entry
      if(u>=stop)return state.exit
      if(!f)return entry
      if(coarse)return null
      return traceAt(r.trace,f*(u-start)/(stop-start))
    }
    return {...state,x,power,start,stop,entry,input:r.input,coarse}
  }
  return {at,frame,coarse}
}
