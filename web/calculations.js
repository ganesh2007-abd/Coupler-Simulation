import {esc,fixed,icon,labels,efficiency} from './shared.js'

// Keep full precision until display, including close supermode indices.
const val=(x,digits=8)=>String(Number(x.toPrecision(digits)))
const power=x=>val(x)+' mW'
const db=x=>x==null?'∞ dB':fixed(x)+' dB'
const sum=values=>values.reduce((a,b)=>a+b,0)
const square=x=>`(${val(x)})²`

function rows(items){
  return `<dl>${items.map(([name,substitution,result])=>`<div>
    <dt>${name}</dt><dd class="eq-math">${substitution}</dd><dd>${result}</dd>
  </div>`).join('')}</dl>`
}

function details(title,body){
  return `<details><summary>${title}${icon('down',16)}</summary>${body}</details>`
}

function source(c,r){
  const [a,b]=r.flow.launch
  const input=[['Input power',`P<sub>in</sub> = ${val(a)} + ${val(b)}`,power(r.input)],
    ['Wavelength',`λ = ${val(c.wave)} / 1000`,val(c.wave/1000)+' µm']]
  if(c.launch==='Coherent'){
    input.push(['Relative phase',`φ = ${c.phase}° × π / 180°`,val(c.phase*Math.PI/180)+' rad'])
  }
  const k=2000*Math.PI/c.wave
  const modes=[['Wave number',`k = 2π / ${val(c.wave/1000)}`,val(k)+' rad/µm']]
  r.leads.forEach((mode,i)=>{
    const [core,clad]=r.indices[i], radius=c['core'+(i+1)]/2
    modes.push(
      [`Fiber ${i+1} · NA`,`√(${square(core)} − ${square(clad)})`,val(mode.na)],
      ['Normalized frequency',`V = ${val(k)} × ${val(radius)} × ${val(mode.na)}`,val(mode.v)],
      ['LP₀₁ mode',`β = ${val(k)} × ${val(mode.neff,11)}`,val(mode.beta)+' rad/µm']
    )
  })
  return rows(input)+details('Fiber modes · both leads',rows(modes))
}

function segmentTable(c,r){
  const {segmentKappa,dimensions}=r.geometry
  const dz=dimensions.join/r.steps
  const body=segmentKappa.map((k,i)=>{
    const [z,p1,p2]=r.trace[i+1]
    const values=[i+1,z,k,Math.hypot(k,c.detune/2)*dz,p1,p2]
    return '<tr>'+values.map(x=>`<td>${val(x)}</td>`).join('')+'</tr>'
  }).join('')
  return details(`All ${r.steps} segments · guided power before joint losses`,
    `<div class="scroll"><table><thead><tr><th>Segment</th><th>End (mm)</th><th>κ (rad/mm)</th><th>q Δz (rad)</th><th>P₁ (mW)</th><th>P₂ (mW)</th></tr></thead><tbody>${body}</tbody></table></div>`)
}

function fusion(c,r,cross){
  const g=r.geometry, {join,transition,waist,pitch}=g.dimensions
  const items=[]
  if(c.profile==='Hot-zone taper'){
    const pull=c.pull||c.speed*c.duration
    items.push(
      ['Pull distance',c.pull?'Specified pull':`${c.speed} × ${c.duration}`,val(pull)+' mm'],
      ['Join length',`L = ${c.zone} + ${val(pull)}`,val(join)+' mm'],
      ['Waist diameter',`${c.clad1} × e<sup>−${val(pull)} / (2 × ${c.zone})</sup>`,val(waist)+' µm'],
      ['Lobe spacing',`${val(waist)} × ${c.pitchRatio}`,val(pitch)+' µm']
    )
  }
  if(c.profile.endsWith('taper')){
    items.push(['Uniform waist length',`${val(join)} − 2 × ${val(transition)}`,val(join-2*transition)+' mm'])
  }
  const raw=g.even==null?'Specified κ':`π (${val(g.even,13)} − ${val(g.odd,13)}) / ${val(c.wave/1e6)}`
  items.push(['Base coupling',raw,val(g.baseKappa)+' rad/mm'])
  if(c.speedGain||c.heatGain||c.speedLoss||c.heatLoss||c.processLoss){
    const dv=val(c.speed-c.speedRef), dt=val(c.furnace-c.heatRef)
    items.push(
      ['Speed & heat change',`Δv = ${c.speed} − ${c.speedRef} · ΔT = ${c.furnace} − ${c.heatRef}`,`${dv} mm/s · ${dt} °C`],
      ['Process factor',`1 + (${c.speedGain} × ${dv} + ${c.heatGain} × ${dt}) / 100`,val(g.processScale)],
      ['Adjusted coupling',`${val(g.baseKappa)} × ${val(g.processScale)}`,val(g.untrimmedKappa)+' rad/mm'],
      ['Process loss',`${c.processLoss} + ${c.speedLoss} × ${dv} + ${c.heatLoss} × ${dt}`,val(g.processDb??0)+' dB']
    )
  }
  if(c.lengthBias){
    items.push(['Length correction',`${val(g.untrimmedKappa)} × [1 + ${c.lengthBias} / (1000 × ${val(g.integrated)})]`,val(g.kappa)+' rad/mm'])
  }
  const dz=join/r.steps, d=c.detune/2
  const uniform=c.profile==='Uniform'
  items.push(['Segment length',`Δz = ${val(join)} / ${r.steps}`,val(dz)+' mm'])
  if(d)items.push(['Half mismatch',`d = ${c.detune} / 2`,val(d)+' rad/mm'])
  let expression
  if(uniform&&d){
    const q=Math.hypot(g.kappa,d)
    items.push(['Beat rate',`q = √(${square(g.kappa)} + ${square(d)})`,val(q)+' rad/mm'])
    expression=`(${val(g.kappa)} / ${val(q)})² sin²(${val(q)} × ${val(join)})`
  }else if(!d){
    const phase=sum(g.segmentKappa)*dz
    items.push(['Coupling phase',uniform?`Φ = ${val(g.kappa)} × ${val(join)}`:`Φ = Σ κₛ × ${val(dz)}`,val(phase)+' rad'])
    expression=`sin²(${val(phase)})`
  }else{
    expression=`|(U<sub>${r.steps}</sub> … U₁)₂₁|² = |${complex(r.flow,1,0)}|²`
  }
  items.push(['Cross fraction',`C = ${expression}`,val(cross)])
  return rows(items)+segmentTable(c,r)
}

function polish(c,r,cross){
  const g=r.geometry, items=[]
  for(const i of [1,2]){
    const radius=c['r'+i]*1000, t=c['depth'+i], cut=i===1?g.one:g.two
    items.push(
      [`Cut ${i} · length`,`2 √(2 × ${val(radius)} × ${t} − ${square(t)}) / 1000`,val(cut.span)+' mm'],
      [`Residual cladding ${i}`,`(${c['clad'+i]} − ${c['core'+i]}) / 2 − ${t}`,val(cut.residual)+' µm']
    )
  }
  items.push(['Normal spacing',`(${c.clad1} + ${c.clad2}) / 2 − ${c.depth1} − ${c.depth2} + ${c.gap} + ${c.film}`,val(g.normal)+' µm'],
    ['Contact area',`Projected intersection at ${c.angle}° · offset ${c.offset} µm`,val(g.area)+' µm²'])
  let note=''
  if(g.overlap){
    const o=g.overlap, v=val(r.leads[0].v)
    items.push(
      ['LP₀₁ spot radius',`${val(c.core1/2)} (0.65 + 1.619 / ${v}<sup>1.5</sup> + 2.879 / ${v}⁶)`,val(o.spot)+' µm'],
      ['Angle correction',`−(${val(r.leads[0].beta)} × ${val(o.spot)} × sin(${c.angle/2}°))² / 2`,val(o.angular)],
      ['Layer correction',`Gap ${c.gap} µm + film ${c.film} µm · w = ${val(o.w)}`,val(o.layer)],
      ['Center coupling',`κ(0) · u² = ${val(o.u2)} · h(0) = ${val(Math.hypot(g.normal,c.offset))} µm`,val(o.centerKappa)+' rad/µm'],
      ['Integrated phase',`Φ = ∫ κ(z) dz · −${val(o.limit)} to ${val(o.limit)} µm`,val(g.phaseRad)+' rad'],
      ['Cross fraction',`C = sin²(${val(g.phaseRad)})`,val(cross)],
      ['Calibrated scatter term',`${c.scatterRate} × (${c.roughness} / 1000)²`,val(g.processDb??0)+' dB']
    )
    if(c.angle>5)note='This angle is outside the near-parallel overlap model. Use measured transfer.'
  }else if(c.curve){
    const axis=c.curve.axis, x=c[axis], points=c.curve.points
    const i=Math.max(1,points.findIndex(point=>point[0]>=x))
    const [left,right]=points.slice(i-1,i+1), fraction=(x-left[0])/(right[0]-left[0])
    items.push([esc(labels[axis]||axis),`(${x} − ${left[0]}) / (${right[0]} − ${left[0]})`,val(fraction)])
    for(const [j,name,gain] of [[1,'Total gain',g.totalGain],[2,'Cross gain',g.coupledGain]]){
      items.push([name,`${left[j]} + ${val(fraction)} × (${right[j]} − ${left[j]})`,val(gain)])
    }
    items.push(['Cross fraction',`C = ${val(g.coupledGain)} / ${val(g.totalGain)}`,val(cross)],
      ['Other loss',`−10 log₁₀(${val(g.totalGain)})`,val(g.other)+' dB'])
  }else{
    items.push(['Supplied cross fraction',`C = ${c.cross} / 100`,val(cross)])
    note='The supplied transfer sets the split at the joint.'
  }
  return rows(items)+(note?`<p class="hint">${note}</p>`:'')
}

function leads(c,r){
  const g=r.geometry, f=r.flow, items=[]
  for(const i of [0,1]){
    const n=i+1, length=c['length'+n], span=g.dimensions?.join??(i?g.two:g.one).span
    const km=(length-span/1000)/1000
    const attenuation=c['atten'+n], connector=c['connector'+n], bend=c['bend'+n]
    const computedBend=r.bendLoss?.[i]??0
    const extra=Object.entries(g.automatic?.paths??{})
    const endLoss=sum(extra.map(([,pair])=>pair[i]))
    const loss=km*attenuation+connector+bend+computedBend+endLoss
    items.push(
      [`Fiber ${n} · unprocessed`,`(${length} − ${val(span)} / 1000) / 1000`,val(km)+' km'],
      [`Attenuation ${n}`,`${attenuation} × ${val(km)}`,val(attenuation*km)+' dB'],
      [`Bend length ${n}`,`2π × ${c['bendRadius'+n]} × ${c['bendTurns'+n]}`,val(r.bendDetails?.[i]?.bentLengthMm??0)+' mm'],
      [`Macrobend ${n}`,`(10 / ln 10) × ${val(r.bendDetails?.[i]?.gamma??0)} × ${val((r.bendDetails?.[i]?.bentLengthMm??0)*1000)}`,val(computedBend)+' dB'],
      ...extra.map(([name,pair])=>[name+' '+n,`2 × ${val(pair[i]/2)}`,val(pair[i])+' dB']),
      [`Loss · both leads ${n}`,`${val(attenuation*km)} + ${connector} + ${bend} + ${val(computedBend)} + ${val(endLoss)}`,val(loss)+' dB'],
      [`One lead · g${n===1?'₁':'₂'}`,`10<sup>−${val(loss)} / 20</sup>`,val(f.leadGain[i])],
      [`At joint · input ${i?'B':'A'}`,`${val(f.launch[i])} × ${val(f.leadGain[i])}`,power(f.entry[i])]
    )
  }
  return rows(items)
}

function complexValue(a,b){
  if(!b)return val(a)
  if(!a)return val(b)+'i'
  return `(${val(a)} ${b<0?'−':'+'} ${val(Math.abs(b))}i)`
}

function complex(flow,j,k){
  return complexValue(flow.jointReal[j][k],flow.jointImag[j][k])
}

function jointFraction(f,j,k){
  return f.jointReal[j][k]**2+f.jointImag[j][k]**2
}

function fieldSum(coefficients,inputs,phase){
  const [a,b]=coefficients
  return `|${a} √${val(inputs[0])} + ${b} √${val(inputs[1])} e<sup>i(${val(phase*Math.PI/180)})</sup>|²`
}

function mixing(c,r){
  const f=r.flow
  const items=f.mixed.map((p,j)=>{
    let expression
    if(c.launch==='Coherent'){
      expression=fieldSum([complex(f,j,0),complex(f,j,1)],f.entry,c.phase)
    }else{
      // Use both magnitudes directly to retain very weak through paths.
      const terms=f.entry.map((input,k)=>{
        const gain=jointFraction(f,j,k)
        return `${val(input)} × ${val(gain)}`
      })
      expression=terms.join(' + ')
    }
    return [`Channel ${j+1}`,expression,power(p)]
  })
  items.unshift(['Through fraction',`1 − ${val(jointFraction(f,1,0))}`,val(jointFraction(f,0,0))])
  const hint=c.launch==='Coherent'&&c.method==='polish'?'<p class="hint">The polished joint assumes a 90° phase shift between through and cross fields.</p>':''
  return rows(items)+hint
}

// Substitute the same coefficients used in the direct Formulas tab.
function transmission(c,r){
  const f=r.flow, items=[]
  const coherent=c.launch==='Coherent'
  const inputs=c.launch==='A'?[0]:c.launch==='B'?[1]:[0,1]
  r.outputs.forEach((p,j)=>{
    const terms=inputs.map(k=>{
      const sub=`<sub>${j+1}${k?'B':'A'}</sub>`
      const gain=[f.jointGain,f.leadGain[k],f.leadGain[j]].map(x=>val(x)).join(' × ')
      if(coherent){
        const coefficient=complexValue(r.matrixReal[j][k],r.matrixImag[j][k])
        items.push(['M'+sub,`√(${gain}) × ${complex(f,j,k)}`,coefficient])
        return coefficient
      }
      const t=val(r.transmission[j][k])
      items.push(['T'+sub,`${gain} × ${val(jointFraction(f,j,k))}`,t])
      return `${val(f.launch[k])} × ${t}`
    })
    const expression=coherent?fieldSum(terms,f.launch,c.phase):terms.join(' + ')
    items.push([`Output ${j+1}`,expression,power(p)])
  })
  return details('Direct output equations · end-to-end transmission',rows(items))
}

function output(c,r){
  const f=r.flow, g=r.geometry
  const automatic=g.automatic, contributions=Object.entries(automatic?.joint??{})
  const parts=[c.radiation,c.absorption,g.other??c.other,g.processDb??0,...contributions.map(([,v])=>v)]
  const items=[
    ...contributions.map(([name,v])=>[name,
      name==='Taper mode leakage'?`LP₀₁ → LP₀₂ · ${automatic.shoulderMm} mm per side · ${automatic.halfAngleDeg==null?'—':val(automatic.halfAngleDeg)}° mean half-angle`:
      name==='Surface scattering'||name==='Guided backscatter'?`σ = ${c.method==='fusion'?c.waistRms:c.roughness} nm · L = ${c.correlation} µm`:
      name==='Block curvature'?`Block radii ${c.r1}, ${c.r2} mm`:
      name==='Film absorption'?`k = ${c.filmExtinction} · film ${c.film} µm`:
      name==='Added absorption'?`k = ${c.jointExtinction} · λ = ${c.wave} nm`:
      `α₁, α₂ = ${c.atten1}, ${c.atten2} dB/km`,val(v)+' dB']),
    ['Joint loss · dB',parts.map(x=>val(x)).join(' + '),val(sum(parts))+' dB'],
    ['With reflection',`G = (1 − ${c.reflection} / 100) × 10<sup>−${val(sum(parts))} / 10</sup>`,val(f.jointGain)]
  ]
  r.outputs.forEach((p,i)=>{
    items.push(
      [`After joint ${i+1}`,`${val(f.mixed[i])} × ${val(f.jointGain)}`,power(f.exit[i])],
      [`Output ${i+1}`,`${val(f.exit[i])} × ${val(f.leadGain[i])}`,power(p)],
      [`Output ${i+1} · dBm`,`10 log₁₀(${val(p)})`,p?fixed(10*Math.log10(p),2)+' dBm':'−∞ dBm']
    )
  })
  const losses=Object.entries(r.budget).map(([name,total])=>{
    const terms=Object.values(f.losses).filter(stage=>stage[name]).map(stage=>sum(stage[name]))
    return [esc(name),terms.map(x=>val(x)).join(' + '),power(total)]
  })
  return rows(items)+transmission(c,r)+details('Loss budget · power removed by each source',rows(losses))
}

function metrics(r){
  const [p1,p2]=r.outputs, total=p1+p2, input=val(r.input)
  const ratio=`${val(total)} / ${input}`
  const items=[
    ['Total output',`${val(p1)} + ${val(p2)}`,power(total)],
    ['Splitting ratio',total?`100 × (${val(p1)}, ${val(p2)}) / ${val(total)}`:'Both outputs dark',
      total?`${fixed(r.split,1)} : ${fixed(100-r.split,1)}`:'—'],
    ['Efficiency',`100 × ${ratio}`,efficiency(r.efficiency)],
    ['Total lost',`${input} − ${val(total)}`,power(sum(Object.values(r.budget)))],
    ['Excess loss',`−10 log₁₀(${ratio})`,db(r.excess)]
  ]
  if(r.insertion){
    r.insertion.forEach((loss,i)=>items.push([`Insertion loss ${i+1}`,`−10 log₁₀(${val(r.outputs[i])} / ${input})`,db(loss)]))
  }else items.push(['Insertion loss','Single input only','—'])
  const imbalance=total?`10 log₁₀(${val(Math.max(p1,p2))} / ${val(Math.min(p1,p2))})`:'Both outputs dark'
  items.push(['Imbalance',imbalance,total?db(r.imbalance):'—'])
  return rows(items)
}

export function workedRun(c,r){
  const fused=c.method==='fusion', f=r.flow
  const cross=jointFraction(f,1,0)
  const steps=[
    ['Launch & wavelength',source(c,r)],
    fused?[`Fused taper · ${esc(c.profile)}`,fusion(c,r,cross)]:
      [`Side-polished · ${c.curve?'Empirical curve':esc(c.polishModel)}`,polish(c,r,cross)],
    ['Input leads',leads(c,r)],
    ['Power transfer inside the joint',mixing(c,r)],
    ['Joint losses & output leads',output(c,r)],
    ['Split, efficiency & losses',metrics(r)]
  ]
  return `<article class="panel eq-power">
    <div class="row"><h2>${icon('split')}Current run</h2><span>Input ${power(r.input)}</span></div>
    <div class="eq-outputs">${r.outputs.map((p,i)=>`<div class="eq-port"><span><i></i>Output ${i+1}</span>
      <strong>${fixed(p)} <small>mW</small></strong></div>`).join('')}</div>
    <div>Intermediate values are rounded for display.</div>
  </article>
  ${steps.map(([name,body],i)=>`<article class="panel eq-step"><h2><span>${i+1}</span>${name}</h2>${body}</article>`).join('')}`
}
