import {icon,$,num,fixed,esc,efficiency,lossPower} from './shared.js'
import {geometry,wireGeometry} from './geometry.js'
import {chart} from './chart.js'

export function table(rows){
  return `<div class="scroll"><table><thead><tr>${Object.keys(rows[0]).map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${Object.values(row).map(x=>`<td>${typeof x==='number'?num(x,5):esc(x??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
export function render(c,r,restart,initialView){
  const g=r.geometry, fusion=!!r.trace
  if(fusion)c={...c,...g.dimensions}
  const tiles=r.outputs.map((p,i)=>`<article class="metric port${i}"><label><i></i>Output ${i+1}</label><strong>${fixed(p)} <small>mW</small></strong><span>${p?fixed(10*Math.log10(p),2):'−∞'} dBm</span></article>`).join('')
  const losses=Object.entries(r.budget).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1])
  const lost=losses.reduce((s,l)=>s+l[1],0)
  const auto=g.automatic
  const estimate=!auto?'Manual allowances':fusion?
    'Taper estimate · '+num(auto.shoulderMm)+' mm per shoulder · '+num(c.waistRms)+' nm waist RMS':
    'Polished estimate · '+num(c.roughness)+' nm RMS · '+num(c.correlation)+' µm correlation'
  $('#view').innerHTML=geometry()+`
    <div class="metrics">${tiles}
    <article class="metric"><label>${icon('split')}Splitting ratio</label><strong>${r.split==null?'—':fixed(r.split,1)+' <b>:</b> '+fixed(100-r.split,1)}</strong><div class="ratio" ${r.split==null?'hidden':''}><div style="width:${r.split||0}%"></div></div></article>
    <article class="metric"><label>${icon('loss')}Excess loss</label><strong>${r.excess==null?'∞':fixed(r.excess)} <small>dB</small></strong><span class="power-efficiency">${efficiency(r.efficiency)} efficiency</span><span class="lost-power">${lossPower(lost)} lost</span></article></div>
    <div class="bottom"><article class="panel"><div class="row"><h2>${icon('sim',20)}${fusion?'Power propagation':'Port power'}</h2>
    ${fusion?'<select id="series" aria-label="Chart"><option>Guided power</option><option>Coupling κ</option></select>':''}</div>
    <div id="chart"></div>
    <p class="hint">${fusion?'Inside the join, before lumped losses. Drag to zoom, Shift + drag to pan.':'Power at the two external output ports. Transfer follows the selected polished-joint model.'}</p></article>
    <article class="panel budget"><div class="row"><h2>${icon('meter',20)}Loss budget</h2><span>${auto?'Automatic':'Manual'}</span></div>
    ${losses.map(([k,v])=>`<div class="loss"><span>${k}</span><div><i style="width:${100*v/lost}%"></i></div><b>${lossPower(v)}</b></div>`).join('')}
    <div class="row sum">Total lost <b>${lossPower(lost)}</b></div>
    <p class="hint">${estimate}. ${auto?'Illustrative until checked against measurements.':''}</p></article></div>
    <article class="panel"><h2>${icon('info')}${r.model}</h2><p>Illustrative inputs · No experimental verification. ${r.warnings.map(esc).join(' ')}</p>
    ${g.phaseRad!=null?`<p>Mode overlap · ${num(g.cross,5)}% cross transfer · ${num(g.phaseRad,5)} rad</p>`:g.cross!=null?`<p>Interpolated cross transfer ${num(g.cross)}% · Other joint loss ${num(g.other)} dB</p>`:''}
    <div class="facts">${(fusion?[
      ...(c.profile.endsWith('taper')?[['Total length',num(c.join)+' mm'],['Uniform waist',num(c.join-2*c.transition)+' mm'],['Lobe diameter',num(c.waist)+' µm'],['Pitch',num(c.pitch)+' µm']]:[]),['Peak κ',num(g.kappa,6)+' rad/mm'],['Effective length',num(g.integrated)+' mm'],['Even / odd index',g.even?num(g.even,7)+' / '+num(g.odd,7):'—'],['Grid spacing',g.cell?num(g.cell,5)+' µm':'—']
    ]:[['Projected overlap',num(g.area)+' µm²'],['Normal spacing',num(g.normal)+' µm'],['Polish spans',num(g.one.span)+' / '+num(g.two.span)+' mm'],['Residual cladding',num(g.one.residual)+' / '+num(g.two.residual)+' µm']]).concat([
      ['Insertion loss 1 / 2',r.insertion?r.insertion.map(v=>v===null?'∞':num(v)).join(' / ')+' dB':'Dual input'],['Imbalance',num(r.imbalance)+' dB'],['Total input',num(r.input)+' mW'],['Balance residual',r.residual.toExponential(2)+' mW']
    ]).map(([n,v])=>`<div>${n}<b>${v}</b></div>`).join('')}</div>
    ${table(r.leads.map((l,i)=>({Fiber:i+1,NA:l.na,V:l.v,'Effective index':l.neff,'β (rad/µm)':l.beta,'A → out (%)':100*r.transmission[i][0],'B → out (%)':c.ports==='2×2'?100*r.transmission[i][1]:null})))}
    <p class="hint">Transmission columns refer to single-input excitation. Check lead attenuation, calibrated process terms and supplied loss allowances separately. See Guide for conventions.</p></article>`
  wireGeometry(c,r,restart,initialView)
  if(fusion){
    const update=()=>$('#series').selectedIndex?
      chart($('#chart'),r.trace.map(([z,,,k])=>[z,k]),['κ'],'Distance (mm)','rad/mm'):
      chart($('#chart'),r.trace.map(([z,a,b])=>[z,a,b]),['Fiber 1','Fiber 2'],'Propagation distance (mm)','Power (mW)',{max:r.input})
    $('#series').onchange=update
    update()
  }else{
    $('#chart').innerHTML=`<div class="bars">${r.outputs.map((v,i)=>`<div>Output ${i+1} · ${num(v,5)} mW<div style="width:${100*v/r.input}%"></div></div>`).join('')}</div>`
  }
}
