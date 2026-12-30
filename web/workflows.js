import {$,all,api,num,esc,labels,icon,upload,csv,download,toast} from './shared.js'
import {table} from './results.js'
import {chart} from './chart.js'

function buttons(label){
  return `<div class="tools"><button class="primary" type="submit">${icon('play')}${label}</button><button type="button" id="cancel" hidden>Cancel</button><span id="progress"></span></div></form><div id="error" role="alert"></div><div id="analysis"></div>`
}
function connect(fn){
  const form=$('#workflow')
  let controller
  const watch=new MutationObserver(()=>{
    if(!form.isConnected){controller?.abort();watch.disconnect()}
  })
  watch.observe($('#view'),{childList:true})
  form.oninput=()=>{controller?.abort();$('#analysis').innerHTML='';$('#error').textContent=''}
  $('#cancel').onclick=()=>controller?.abort()
  form.onsubmit=async e=>{
    e.preventDefault()
    controller=new AbortController()
    const progress=$('#progress'),cancel=$('#cancel'),err=$('#error'),btn=form.querySelector('[type=submit]')
    btn.disabled=true;cancel.hidden=false;err.textContent=''
    progress.textContent='Computing…'
    $('#analysis').innerHTML=''
    try{await fn(Object.fromEntries(new FormData(form)),controller.signal,progress)}
    catch(e){err.textContent=e.name==='AbortError'?'Cancelled.':e.message}
    finally{btn.disabled=false;cancel.hidden=true;progress.textContent=''}
  }
}
async function runStudy(data,signal,progress){
  const response=await fetch('/study-stream',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal})
  if(!response.ok)throw Error((await response.json()).error)
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer=''
  while(true){
    const {value,done}=await reader.read()
    if(done)throw Error('The study was interrupted. Check the local server.')
    const lines=(buffer+value).split('\n')
    buffer=lines.pop()
    for(const line of lines){
      const event=JSON.parse(line)
      if(event.error)throw Error(event.error)
      if(event.result)return event.result
      progress.textContent=event.done+' / '+event.total+' evaluated'
    }
  }
}
const facts=rows=>`<div class="facts">${rows.map(([n,v])=>`<div>${n}<b>${v}</b></div>`).join('')}</div>`
function exportResults(last,settings,result){
  $('#dataset').onclick=()=>csv('dataset',result.rows)
  $('#archive').onclick=()=>download('analysis.json',JSON.stringify({...last,settings,analysis:result},null,2),'application/json')
}
const exports=`<div class="tools"><button id="dataset">Results CSV</button><button id="archive">Analysis JSON</button></div>`
const input=(key,label,value,min=0,max=100,step='any')=>`<label>${label}<input type="number" step="${step}" min="${min}" max="${max}" name="${key}" value="${value}" required></label>`
function study(last,apply,schema){
  const c=last.params, fusion=c.method==='fusion'
  const curve=!fusion&&c.curve
  const vars=(fusion?[...(c.profile==='Hot-zone taper'?['wave','medium','zone','pull','pitchRatio','duration']:['join',...(c.solver==='Waist modes'?['wave','waist','pitch','medium']:['kappa']),...(c.profile==='Exponential taper'?['transition']:[])]),'detune','speed','temperature','furnace']:curve?[curve.axis]:['angle','r1','r2','depth1','depth2','offset','gap',...(c.polishModel==='Mode overlap'?['film','wave','roughness']:['cross'])]).concat(['length1','length2','radiation','bend1','connector2'],curve?[]:['other'])
  if(c.lossMode==='Automatic'&&!curve){
    const physical=['jointExtinction','correlation',...(fusion?['waistRms',...(c.profile.endsWith('taper')?[]:['shoulder'])]:['roughness','film','filmExtinction','wave'])]
    if(c.ends==='Mated ends')physical.push('endOffset','endTilt','endGap','matingMfd')
    vars.push(...physical.filter(k=>!vars.includes(k)))
  }
  const label=k=>labels[k]+' ('+(schema.fields[k][3]||'index')+')'
  const axis=(id,optional)=>`<div class="inputs"><label>${optional?'Second variable':'First variable'}<select name="${id}">${optional?'<option value="">None</option>':''}${vars.map(k=>`<option value="${k}">${label(k)}</option>`).join('')}</select></label><div id="${id}bounds" class="inputs"></div></div>`
  $('#view').innerHTML=`<article class="panel"><h2>${icon('studies')}Parameter study</h2>
    <p>${c.ports} · ${c.wave} nm · ${last.result.model}. All other inputs stay fixed. ${fusion||curve?'Grid search ranks the closest splits within the loss limit.':'Cut parameters change the projected overlap. The supplied transfer fraction stays fixed unless selected.'}</p>
    <form id="workflow"><div class="inputs"><label>Method<select name="method"><option>Grid search</option><option>Uniform tolerances</option></select></label>${input('count','Points per axis',31,2,400,1)}<div id="seed"></div></div>
    ${axis('x',false)}${axis('y',true)}
    <div class="inputs">${input('target','Target output 1 (%)',50)}${input('tolerance','Tolerance (± points)',2)}${input('max_loss','Max excess loss (dB)',1)}</div><p>Up to 400 points. Tolerances sample independent uniform distributions across the given ranges. Invalid samples count as failures.</p>
    ${buttons('Run study')}</article>`
  for(let id of ['x','y']){
    const el=$('[name='+id+']')
    el.onchange=()=>{
      const k=el.value
      if(!k){$('#'+id+'bounds').innerHTML='';return}
      let [,min,max]=schema.fields[k],v=c[k],low=Math.max(min,v*.8),high=Math.min(max,v*1.2||1)
      if(k==='join'){low=0;high=Math.max(v*1.25,1)}
      if(k==='wave'){low=1260;high=1650}
      if(k==='angle'){low=0;high=90}
      if(k==='medium')high=1.4
      if(k==='jointExtinction'||k==='filmExtinction')high=Math.max(v,1e-7)
      if(k==='depth1'||k==='depth2')high=(c['clad'+k.at(-1)]-c['core'+k.at(-1)])/2
      if(v<0)[low,high]=[high,low]
      if(curve&&k===curve.axis){low=curve.points[0][0];high=curve.points.at(-1)[0]}
      $('#'+id+'bounds').innerHTML=input(id+'1','From',num(low,6),min,max)+input(id+'2','To',num(high,6),min,max)
      if(id==='y'&&k&&$('[name=count]').value>20)$('[name=count]').value=11
    }
    el.onchange()
  }
  $('[name=method]').onchange=e=>{
    const mc=e.target.selectedIndex===1
    $('#seed').innerHTML=mc?input('seed','Seed',42,0,1000000,1):''
    $('[name=count]').previousSibling.textContent=mc?'Total draws':'Points per axis'
  }
  connect(async(d,signal)=>{
    if(d.x===d.y)throw Error('Choose different variables.')
    const variables={[d.x]:[+d.x1,+d.x2]}
    if(d.y)variables[d.y]=[+d.y1,+d.y2]
    const settings={variables,count:+d.count,target:+d.target,tolerance:+d.tolerance,max_loss:+d.max_loss,seed:d.seed===undefined?null:+d.seed}
    const res=await runStudy({params:c,...settings},signal,$('#progress'))
    if(!$('#analysis')||!$('#workflow [name=x]'))return
    const uniform=settings.seed!==null
    $('#analysis').innerHTML=facts([[uniform?'Estimated yield':'Within limits',num(100*res.passed/res.samples,2)+'%'],['Mean split ± SD',num(res.mean,2)+' ± '+num(res.sd,2)+'%'],['Central 95% of splits',res.interval.map(v=>num(v,2)).join(' – ')+'%'],['Invalid samples',res.invalid+' / '+res.samples]])+
      `<div class="row"><h2>Response</h2><select id="response">${[...(fusion?[]:['Projected overlap (µm²)']),'Split 1 (%)','Excess loss (dB)','Output 1 (mW)','Output 2 (mW)'].map(v=>`<option>${v}</option>`).join('')}</select></div><div id="studyplot"></div>
      <h3>Best sampled designs within loss limit</h3><p>Ranked by absolute split error in percentage points, then excess loss. Check tolerance and verify candidates experimentally.</p>
      ${res.best.length?res.best.map((row,i)=>`<div class="record">${Object.keys(variables).map(k=>label(k)+' = '+num(row[k],5)).join(' · ')} · ${num(row.split,2)}% · ${num(row.excess)} dB · ${row.accepted?'Pass':'Outside tolerance'} <button data-apply="${i}">Apply</button></div>`).join(''):'No eligible samples.'}
      <p>${esc(res.warnings.join(' '))}</p>${exports}${table(res.rows)}`
    function plot(){
      const select=$('#response'),key=['area','split','excess','out1','out2'][select.selectedIndex+(fusion?1:0)]
      const rows=[...res.rows].sort((a,b)=>a[d.x]-b[d.x]), host=$('#studyplot'),unit=select.value
      if(!d.y&&!uniform){
        chart(host,rows.map(row=>[row[d.x],row[key]]),[unit],label(d.x),unit,{min:null});return
      }
      const values=rows.map(row=>row[key]),lo=Math.min(...values),hi=Math.max(...values)
      if(uniform){
        let bins=Array.from({length:15},(_,i)=>[lo+(i+.5)*(hi-lo)/15,0])
        for(let val of values)bins[Math.min(14,Math.floor(15*(val-lo)/(hi-lo||1)))][1]++
        chart(host,hi===lo?[[lo,values.length]]:bins,['Samples'],unit,'Count')
      }else{
        const size=320/+d.count
        host.innerHTML=`<p>Horizontal → ${label(d.x)} · Vertical ↑ ${label(d.y)}. Light to dark blue · ${num(lo)} to ${num(hi)}. Empty cells are invalid.</p><svg class="heat" viewBox="0 0 320 320">${rows.map(row=>`<rect x="${(row[d.x]-d.x1)/(d.x2-d.x1)*(320-size)}" y="${(d.y2-row[d.y])/(d.y2-d.y1)*(320-size)}" width="${size}" height="${size}" fill="#0656cb" fill-opacity="${.13+.87*(row[key]-lo)/(hi-lo||1)}"><title>${num(row[d.x])}, ${num(row[d.y])} → ${num(row[key],5)}</title></rect>`).join('')}</svg>`
      }
    }
    $('#response').onchange=plot;plot()
    all('[data-apply]').forEach(btn=>btn.onclick=()=>apply({...c,...Object.fromEntries(Object.keys(variables).map(k=>[k,res.best[+btn.dataset.apply][k]]))}).catch(e=>toast(e.message)))
    exportResults(last,settings,res)
  })
}
function crossingLab(last,back){
  const header='id,set,psi_deg,wave_nm,input_mw,through_mw,plus_mw,minus_mw'
  $('#view').innerHTML=`<article class="panel"><div class="row"><h2>${icon('lab')}90° crossing · polarization sweep</h2><button id="backLab">Two-port meter</button></div>
    <p>Measure input A, the through port and both ends (+ and −) of the perpendicular fiber. Keep the 90° contact fixed at ${last.params.wave} nm. Vary the angle of linear polarization at the crossing, in degrees from −90 to 90.</p>
    <p>Use <b>calibration</b> near horizontal (within 10° of 0°) and vertical (within 10° of ±90°). Mark test rows <b>validation</b>. This empirical fit estimates total transverse power from polarization, without predicting directional balance from the cuts.</p>
    <form id="workflow"><div class="tools"><button type="button" id="load">Import CSV</button><button type="button" id="template">Crossing template</button></div>
    <textarea name="data" required aria-label="Crossing CSV" rows="6" spellcheck="false">${header}\n</textarea>
    <p class="hint">For relative plots only, use the columns psi_deg,cross_sum_au. Near-axis samples calibrate the model and intermediate angles test it. Arbitrary units cannot establish split or loss.</p>
    ${buttons('Check crossing')}</article>`
  $('#backLab').onclick=back
  $('#template').onclick=()=>download('crossing-template.csv',header+'\n','text/csv')
  $('#load').onclick=()=>upload('.csv',s=>{
    $('textarea').value=s
    $('textarea').dispatchEvent(new Event('input',{bubbles:true}))
  })
  connect(async({data},signal)=>{
    const r=await api('crossing',{params:last.params,data},signal)
    if(!$('#backLab'))return
    const unit=r.relative?'a.u.':'% of input',err=r.relative?'a.u.':'pp'
    $('#analysis').innerHTML=facts([['Test rows',r.valid],['Fit rows',r.rows.length-r.valid],
      ['Cross sum MAE',num(r.mae,5)+' '+err],['Constant MAE',num(r.baseline,5)+' '+err]])+
      `<p>Estimated cross sum = ${num(r.horizontal,5)} cos² ψ + ${num(r.vertical,5)} sin² ψ (${unit}). ${r.relative?'Relative response only.':'Through power also uses horizontal and vertical reference gains.'}</p>
      <div id="measured"></div>${exports}${table(r.rows)}`
    const points=r.rows.map(v=>[v.psi_deg,v.cross_sum,v.estimated_cross_sum]).sort((a,b)=>a[0]-b[0])
    if(points.length>1)chart($('#measured'),points,['Measured','Estimated'],'Linear polarization ψ (°)',unit)
    exportResults(last,{data,analysis:'crossing'},r)
  })
}
function lab(last,apply,previous=null){
  const c=last.params
  const header='id,set,wave_nm,input_mw,out1_mw,out2_mw'
  $('#view').innerHTML=`<article class="panel"><h2>${icon('lab')}Compare power meter readings</h2>
    <p>${c.ports} · ${c.wave} nm · Input A only · ${last.result.model}. Use one device geometry, polarization and reference plane per data set. Keep the unused input terminated.</p>
    <p>Enter independent readings with set <b>validation</b> to test the model. In supplied-transfer or fusion mode, optional <b>calibration</b> rows at the configured wavelength fit other joint loss${c.method==='polish'?' and cross transfer':''}. Only validation rows contribute to error metrics.</p>
    <form id="workflow"><div class="tools"><button type="button" id="load">Import CSV</button><button type="button" id="template">Blank template</button></div>
    ${c.method==='fusion'&&c.detune===0?'<p><label><input type="checkbox" name="fitLength"> Fit optical length and loss on calibration rows</label></p><p>Uses the nearest coupling phase compatible with the measured split. Verify the coupling cycle separately. The fitted length correction replaces any prior correction. Test it on a separate device.</p>':''}
    ${c.method==='polish'?'<p><b>Response curve</b> · Append a column named r1, r2 (mm), depth1, depth2, gap, film, offset (µm), angle (°), roughness or wave (nm). Mode overlap uses validation rows only. For supplied transfer, use at least two distinct calibration positions. Hold other conditions fixed. For wavelength sweeps repeat wave_nm in wave. Use the text area or import a CSV.</p>':''}
    <textarea name="data" required aria-label="Measurements CSV" rows="7" spellcheck="false">${header}\n</textarea>
    <div class="inputs">${['ID','Set','nm','Input mW','Out 1 mW','Out 2 mW'].map((n,i)=>`<label>${n}${i===1?'<select id="m1"><option>validation</option><option>calibration</option></select>':`<input id="m${i}" value="${i===2?c.wave:i===3?c.power1:''}">`}</label>`).join('')}<button type="button" id="append">Add row</button></div>
    ${buttons('Compare readings')}</article>`
  const area=$('textarea')
  if(previous!==null)area.value=previous
  if(c.method==='polish'&&c.angle===90&&c.launch==='A'){
    const button=document.createElement('button')
    button.id='crossingLab'
    button.type='button'
    button.textContent='90° crossing · both directions'
    button.onclick=()=>crossingLab(last,()=>lab(last,apply,area.value))
    $('#template').after(button)
  }
  $('#template').onclick=()=>download('meter-template.csv',header+'\n','text/csv')
  $('#load').onclick=()=>upload('.csv',s=>{area.value=s;area.dispatchEvent(new Event('input',{bubbles:true}))})
  $('#append').onclick=()=>{
    let values=Array.from({length:6},(_,i)=>$('#m'+i).value.trim())
    if(values.some(x=>!x||/[,\n]/.test(x)))return toast('Fill all six fields without commas.')
    area.value=area.value.trim()+'\n'+values.join(',')+'\n'
    area.dispatchEvent(new Event('input',{bubbles:true}))
    for(let i of [0,4,5])$('#m'+i).value=''
  }
  connect(async({data,fitLength},signal)=>{
    const res=await api('measure',{params:c,data,fit_length:!!fitLength},signal)
    if(!$('#workflow textarea'))return
    $('#analysis').innerHTML=facts([['Validation rows',res.valid],['MAE (mW)',num(res.mae,6)],['RMSE (mW)',num(res.rmse,6)],['Calibration rows',res.rows.length-res.valid]])+
      (res.valid?`<p>Mean absolute split error <b>${num(res.split_mae,3)} pp</b> · <b>${res.within5} of ${res.valid}</b> validation rows below 5 percentage points of error. ${res.valid-res.split_valid} undefined splits.</p>`:'')+
      (res.fit.curve?`<p>${res.fit.curve.points.length} calibration positions · ${labels[res.fit.curve.axis]}. Applying selects the first position if the current value lies outside the measured range. <button id="usefit">Apply curve</button></p>`:Object.keys(res.fit).length?`<p>Fitted ${Object.keys(res.fit).map(k=>labels[k]+' = '+num(res.fit[k],6)+(k==='cross'?'%':k==='lengthBias'?' µm':' dB')).join(' · ')} <button id="usefit">Apply fit</button></p>`:'')+
      `<div id="measured"></div><p>Rows in CSV order. Error statistics pool both outputs on validation rows. ${esc(res.warnings.join(' '))}</p>${exports}${table(res.rows)}`
    chart($('#measured'),res.rows.map((v,i)=>[i+1,v.out1_mw,v.predicted1,v.out2_mw,v.predicted2]),['Meter 1','Model 1','Meter 2','Model 2'],'Row','Power (mW)')
    if($('#usefit'))$('#usefit').onclick=()=>{
      const params={...c,...res.fit},curve=params.curve
      if(curve&&(params[curve.axis]<curve.points[0][0]||params[curve.axis]>curve.points.at(-1)[0]))params[curve.axis]=curve.points[0][0]
      apply(params).catch(e=>toast(e.message))
    }
    exportResults(last,{data,fit_length:!!fitLength},res)
  })
}
export function workflow(page,last,apply,schema){
  if(page===1)study(last,apply,schema)
  else lab(last,apply)
}
