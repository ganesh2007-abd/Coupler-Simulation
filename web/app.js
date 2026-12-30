import {$,all,icon,labels,api,esc,modal,toast,csv,download,upload,num} from './shared.js'
import {render,table,showSummary} from './results.js'
import {formulas} from './formulas.js'
import {landing} from './landing.js'
import {geometry,wireGeometry} from './geometry.js'
import {tour,welcome,markVisited} from './tour.js'

landing()
const schema=await api('schema')
const defaults=schema.defaults
Object.assign(labels,{lengthBias:'Optical length correction',polishModel:'Transfer model',scatterRate:'Scatter slope',thermo:'Index slope',
  lossMode:'Loss model',ends:'Connections',shoulder:'Each taper shoulder',waistRms:'Waist RMS roughness',
  correlation:'Roughness correlation length',filmExtinction:'Film extinction k',jointExtinction:'Added joint extinction k',
  endOffset:'End offset',endTilt:'End tilt',endGap:'End air gap',matingMfd:'Mating mode diameter',
  speedRef:'Reference speed',heatRef:'Reference heat',speedGain:'κ vs speed',heatGain:'κ vs heat',
  speedLoss:'Loss vs speed',heatLoss:'Loss vs heat',processLoss:'Reference loss',pitchRatio:'Pitch / waist',gap:'Gap thickness'})
let draft={...defaults}, last, page=-1, seq=0, dirty=false
let opened=new Set(['Optical source','Fusion geometry','Polished joint','Manufacturing losses'])
const pages=['Simulator','Design studies','Lab validation','Saved runs','Formulas','Parameters','3D lab']
const routes=['simulator','studies','lab','saved','formulas','parameters','model']
const titles=['Simulation <em>workspace</em>',...pages.slice(1,6),'3D <em>lab</em>']
const tips={pitch:'Center-to-center spacing of the two glass lobes at the waist',waist:'Diameter of each reduced glass lobe',join:'Total optically active joining distance, including shoulders',cross:'Power transferred to the other channel at the joint, before output leads',phase:'B relative to A at the start of the joint',reflection:'Measured or assumed fraction leaving the forward pair',detune:'Specified differential propagation constant in the interaction region',medium:'Index of the surrounding medium',grid:'Transverse finite-difference grid resolution',profile:'Axial envelope of the coupling coefficient',r1:'Longitudinal curvature radius of fiber 1 on its block',r2:'Longitudinal curvature radius of fiber 2 on its block'}
const names={fusion:'Fused taper',polish:'Side-polished'}
const lengths={'nm':1e-9,'µm':1e-6,mm:.001,cm:.01,m:1,km:1000}
const displayUnits={}
function converted(k,x,inverse=false){
  const base=schema.fields[k][3],unit=displayUnits[k]||base
  if(x==null||base===unit)return x
  if(unit==='dBm')return inverse?10**(x/10):10*Math.log10(x)
  const factor=unit==='W'?.001:lengths[base]/lengths[unit]
  return Number((inverse?x/factor:x*factor).toPrecision(13))
}
function numeric(k,values,v){
  const [,min,max,unit]=values
  const options=unit==='mW'?['mW','W','dBm']:lengths[unit]?Object.keys(lengths):null
  if(v===0&&displayUnits[k]==='dBm')delete displayUnits[k]
  const suffix=options?`<select data-unit="${k}" aria-label="${labels[k]} unit">${options.map(u=>`<option ${(displayUnits[k]||unit)===u?'selected':''}>${u}</option>`).join('')}</select>`:`<span>${unit}</span>`
  const low=displayUnits[k]==='dBm'?-300:converted(k,min)
  return `<div class="number"><input name="${k}" type="number" step="any" required min="${low}" max="${converted(k,max)}" value="${converted(k,v)??''}">${suffix}</div>`
}
const button=(key,label)=>icon(key)+label
for(const [key,id] of Object.entries({guide:'guide',reset:'reset',save:'save',export:'export',run:'play'})){
  const el=$('#'+key)
  el.innerHTML=button(id,el.textContent)
}
$('#parameters').innerHTML=button('controls','Parameters')
$('#setupArt').innerHTML=Array.from({length:26},(_,i)=>{
  const t=i/25
  return `<path d="M0 ${42+t*32} C125 ${-34+105*t} 167 ${113-52*t} 275 45 S424 ${12+145*t} 550 ${28-12*t}" pathLength="100"/>`
}).join('')
const order=[5,0,6,1,2,4,3]
$('#nav').innerHTML=order.map(i=>`<button data-page="${i}">${button(['sim','studies','lab','saved','formulas','controls','geo'][i],pages[i])}</button>`).join('')
all('#nav button').forEach(b=>b.onclick=()=>visit(+b.dataset.page))
$('#nav').insertAdjacentHTML('beforeend','<button id="morePages" aria-expanded="false">More '+icon('down',14)+'</button>')
const morePages=$('#morePages')
morePages.onclick=()=>morePages.setAttribute('aria-expanded',String(morePages.getAttribute('aria-expanded')!=='true'))
$('#close').onclick=()=>$('dialog').close()
$('#summary').onclick=()=>showSummary(last)
function field(k){
  const data=schema.fields[k],opts=schema.choices[k],v=draft[k]
  const control=opts?`<select name="${k}">${opts.map(x=>`<option ${v===x?'selected':''}>${x}</option>`).join('')}</select>`:
    data?numeric(k,data,v):
    `<input type="text" name="${k}" maxlength="4000" value="${esc(v)}">`
  return `<label class="field" title="${esc(tips[k]||labels[k])}"><span>${labels[k]}</span>${control}</label>`
}
function segment(k,options){
  return `<div class="segment ${k}">${options.map(x=>`<button type="button" data-key="${k}" data-value="${x}" class="${draft[k]===x?'active':''}">${names[x]?button(x,names[x]):x}</button>`).join('')}</div>`
}
function section(name,key,content){
  return `<details data-section="${name}" ${opened.has(name)?'open':''}><summary>${icon(key,18)}${name}${icon('down',15)}</summary><div class="group">${content}</div></details>`
}
const hint=s=>`<p class="hint">${s}</p>`
const fields=keys=>keys.split(' ').map(field).join('')
function geometryFields(c){
  if(c.method==='polish'){
    const overlap=c.polishModel==='Mode overlap'
    const transfer=c.curve?hint('Measured curve · '+labels[c.curve.axis]+' from '+c.curve.points[0][0]+' to '+c.curve.points.at(-1)[0]+'. Replaces cross transfer and other joint loss.')+
      '<button type="button" id="clearcurve">Clear response curve</button>':
      field('polishModel')+(overlap?
        hint('LP01 estimate for matched fibers near parallel. A 90° crossing needs measured transfer for quantitative use.'):
        hint('Set transfer from measurements. The 10% default is illustrative.')+field('cross'))
    return section('Polished joint','polish',transfer+fields('r1 r2 depth1 depth2 angle offset gap film')+
      (overlap&&c.lossMode==='Manual'?fields('medium adhesive roughness scatterRate')+hint('Use the surrounding index for the gap. Surface loss equals scatter slope × RMS roughness² in µm. Enter a measured slope.'):''))
  }
  const hot=c.profile==='Hot-zone taper'
  let input=field('profile')
  if(hot){
    input+=fields('zone pull speed duration pitchRatio')+
      hint('Constant hot zone. Pull distance overrides speed × time. Diameter, pitch and total length are calculated.')
  }else{
    input+=fields('join waist pitch')
    if(c.profile==='Custom')input+=field('custom')
    else if(c.profile!=='Uniform')input+=field('transition')
    if(c.profile==='Exponential taper')input+=hint('Fusion length includes both shoulders. Each side tapers from full cladding to the waist. Uses waist modes.')
  }
  return section('Fusion geometry','fusion',input)
}
function processFields(c){
  const hot=c.profile==='Hot-zone taper',fusion=c.method==='fusion'
  const slopes=fusion?section('Process calibration','controls',
    field('lengthBias')+hint('Equivalent length changes the coupling phase, leaving measured dimensions intact. Fit on a separate reference under Lab validation. Use zero for uncalibrated runs.')+
    hint('Optional local slopes from your own runs. Zero disables a correction. κ slopes are percent changes per unit. Process loss is additional to the loss settings.')+
    fields((hot?'':'speed ')+'speedRef speedGain speedLoss furnace heatRef heatGain heatLoss processLoss')):''
  const record=fusion?(hot?'cooling':'zone duration pull cooling'):c.polishModel==='Mode overlap'||c.lossMode==='Automatic'?'':'roughness adhesive medium'
  return slopes+section('Process record','file',fields('temperature thermo')+
    hint('Index slope shifts both glass indices from 20 °C. The fields below are for lab records only.')+
    fields('material polarization notes')+(record?fields(record):''))
}
function lossControls(c){
  const auto=c.lossMode==='Automatic', fusion=c.method==='fusion'
  let content=segment('lossMode',['Automatic','Manual'])
  if(!auto)return section('Manufacturing losses','meter',content+
    hint('Automatic estimates are off. Fiber attenuation, lead bend geometry and any measured allowances still apply.'))
  content+=hint('Estimates use example dimensions until you replace them with measurements. Direct loss allowances are optional and additive.')
  if(fusion){
    content+=(c.profile.endsWith('taper')?hint('Uses each shoulder from the taper geometry.'):field('shoulder')+
      hint('Measure one transition from full diameter to the waist. This length sets leakage separately from the coupling profile.'))+
      fields('waistRms correlation')+(c.solver==='Specified κ'?field('medium'):'')+
      hint('Use surface profilometry for roughness. Zero waist roughness omits scattering. Pull speed changes hot-zone geometry. Furnace effects need calibration.')
  }else{
    content+=fields('roughness correlation medium adhesive filmExtinction')+
      hint('Use measured face roughness and correlation length. Film extinction applies only to the layer covered by adhesive. A 90° split still needs measured transfer.')
  }
  content+=field('jointExtinction')+hint('Enter only extra material absorption using the imaginary index k at the launch wavelength. Zero means no extra absorption.')+
    field('ends')
  if(c.ends==='Mated ends')content+=fields('endOffset endTilt endGap matingMfd')+
    hint('One identical connection at each end. Zero mating mode diameter matches the fiber. A positive gap adds reflection and diffraction.')
  return section('Manufacturing losses','meter',content)
}
function controls(){
  let c=draft,f=c.method==='fusion',dual=c.ports==='2×2',waist=c.solver==='Waist modes'
  if(!dual)c.launch='A'
  $('#controls').innerHTML=`<div class="config"><label>Coupler type</label>${segment('ports',['1×2','2×2'])}<label>Fabrication method</label>${segment('method',['fusion','polish'])}</div>`+
    section('Optical source','source',field('wave')+segment('wave',[850,1310,1490,1550,1625])+(dual?field('launch'):'')+
      (c.launch==='B'?'':field('power1'))+(c.launch==='A'?'':field('power2'))+(c.launch==='Coherent'?field('phase'):'') )+
    geometryFields(c)+
    lossControls(c)+
    section('Fiber properties','fiber',fields('length1 length2 core1 core2 clad1 clad2 dispersion ncore1 ncore2 nclad1 nclad2')+hint(c.dispersion==='Fixed'?'Step-index leads. Indices remain fixed in wavelength sweeps.':'Enter both indices at 1550 nm. Applies the change in fused silica index at 20 °C to both.'))+
    section('Fiber loss geometry','loss',fields('atten1 atten2 bendRadius1 bendTurns1 bendRadius2 bendTurns2')+
      hint('Attenuation uses unprocessed length. Bend loss estimates an ideal step-index fiber from radius and full turns. Set both to zero when no bend is modeled. Check against measured bend-loss data for your fiber.'))+
    section('Measured loss allowances','meter',fields('connector1 connector2 bend1 bend2 radiation absorption reflection'+(!f&&c.curve?'':' other'))+
      (!f&&c.lossMode==='Automatic'?field('scatterRate')+hint('A positive scatter slope replaces the calculated surface scattering and guided backscatter.'):'')+
      hint('Only enter additional losses here. Do not count any loss that is already modeled.'))+
    (f?section('Solver settings','controls',field('solver')+(waist?fields('medium grid'):field('kappa'))+field('detune')+hint('Scalar model with a single pair of forward channels.')):'')+
    processFields(c)
  if($('#clearcurve'))$('#clearcurve').onclick=()=>{draft.curve=null;controls();run()}
  all('[data-unit]').forEach(el=>el.onchange=()=>{
    displayUnits[el.dataset.unit]=el.value
    controls()
  })
  all('#controls details').forEach(el=>el.ontoggle=()=>{const n=el.querySelector('summary').textContent;if(el.open)opened.add(n);else opened.delete(n)})
  all('[data-key]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.key
    if(k==='wave')delete displayUnits.wave
    if(k==='lossMode'&&draft.curve&&draft.lossMode!==b.dataset.value){
      toast('Clear the measured curve before changing loss models.');return
    }
    draft[k]=k==='wave'?+b.dataset.value:b.dataset.value
    controls();run()
  })
}
function status(s,ok=false){
  $('#status').className=ok?'ok':''
  $('#status').textContent=s
  $('#setupStatus').textContent=s
  $('#setupSummary').textContent=[draft.ports,names[draft.method],draft.wave==null?'':num(draft.wave)+' nm'].filter(Boolean).join('  ·  ')
}
function changed(){
  seq++
  dirty=true
  status('Inputs changed')
  $('#alert').hidden=true
  $('#summary').disabled=$('#save').disabled=$('#export').disabled=true
  $('#view').classList.add('stale')
  $('#view').inert=true
}
$('#controls').oninput=e=>{
  const el=e.target,k=el.name
  if(!k)return
  draft[k]=schema.fields[k]?el.value===''?null:converted(k,Number(el.value),true):k==='grid'?Number(el.value):el.value
  if(k==='wave')all('[data-key="wave"]').forEach(b=>b.classList.toggle('active',draft.wave===+b.dataset.value))
  if(k==='profile'&&el.value.endsWith('taper'))draft.solver='Waist modes'
  if(k==='solver'&&el.value==='Specified κ'&&draft.profile.endsWith('taper'))draft.profile='Uniform'
  changed()
  if(el.tagName==='SELECT'){controls();run()}
}
$('#controls').onsubmit=e=>{e.preventDefault();run(true)}
$('#reset').onclick=()=>{for(let k in displayUnits)delete displayUnits[k];draft={...defaults};controls();run()}
async function run(restart=false,target,process=false){
  changed()
  let current=seq
  status('Solving…')
  try{
    const params={...draft},result=await api('simulate',{params})
    if(current!==seq)return
    last={params,result,time:new Date().toISOString(),units:Object.fromEntries(Object.entries(schema.fields).map(([k,v])=>[k,v[3]]))}
    dirty=false
    $('#summary').disabled=$('#save').disabled=$('#export').disabled=false
    $('#view').classList.remove('stale')
    $('#view').inert=false
    const destination=target??(page===4?4:page===5&&!restart?5:0)
    if(destination===5&&page===5){status('Ready');return}
    show(destination,restart,process)
    if(restart&&matchMedia('(max-width:800px)').matches)$(destination===4?'#formulas':'#geometry').scrollIntoView({block:'start'})
    if(restart)showSummary(last,true)
  }catch(e){
    if(current!==seq)return
    status('Check inputs')
    $('#alert').hidden=false
    $('#alert').textContent=e.message
    if(page===-1||page===6)show(5)
  }
}
async function apply(params){
  const merged={...defaults,...params}
  if(!Object.hasOwn(params,'lossMode'))merged.lossMode='Manual'
  await api('simulate',{params:merged})
  draft=merged;controls();await run()
}
function visit(i,method){
  if(i===5){show(5);return}
  if(method){
    draft.method=method
    controls()
    run(false,i,true)
  }else if(!last||dirty)run(false,i)
  else show(i)
}
function route(){
  $('dialog[open]')?.close()
  const hash=location.hash.slice(1)
  const i=routes.indexOf(hash)
  if(i!==-1){visit(i);return}
  seq++
  page=-1
  $('#view').replaceChildren()
  document.body.dataset.screen='home'
  $('#home').hidden=false
  document.title='Coupler Studio'
  const section=['spaces','methods'].includes(hash)?hash:'home'
  document.getElementById(section).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#"]')
  if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  const i=routes.indexOf(link.hash.slice(1))
  if(i!==-1){visit(i,link.dataset.process);return}
  if(link.hash!==location.hash)window.history.pushState(null,'',link.hash)
  route()
})
window.addEventListener('popstate',route)
function show(i,restart=false,process=false){
  if(i!==5&&(!last||dirty)){toast('Run the simulation with your changes first.');return}
  $('#tour[open]')?.close()
  const enteringSimulator=i===0&&page!==0
  page=i
  if(location.hash!=='#'+routes[i])window.history.pushState(null,'','#'+routes[i])
  document.body.dataset.screen=routes[i]
  document.title=pages[i]+' · Coupler Studio'
  $('#home').hidden=true
  window.scrollTo(0,0)
  $('#title').innerHTML=titles[i]
  status(i===0?(last.params.method==='polish'?(last.params.curve?'Empirical curve':last.params.polishModel):'Calculated'):'',i===0)
  morePages.setAttribute('aria-expanded','false')
  morePages.classList.toggle('active',order.indexOf(i)>2)
  all('#nav [data-page]').forEach(n=>{
    const active=i===+n.dataset.page
    n.classList.toggle('active',active)
    n.setAttribute('aria-current',active?'page':'false')
    if(active)n.scrollIntoView({block:'nearest',inline:'nearest'})
  })
  const showMore=!!$('#moreTab[aria-selected="true"]')
  $('.model-strip')?.remove()
  $('#view').innerHTML=''
  $('main').scrollTop=0
  if(!i)render(last.params,last.result,restart,enteringSimulator?'Top':undefined)
  if(i===5){
    status(dirty?($('#alert').hidden?'Inputs changed':'Check inputs'):'')
    $('#controls').scrollTop=0
    $('aside').scrollTop=0
  }
  if(i===6){
    const c=last.params,r=last.result
    $('#title').insertAdjacentHTML('afterend',`<div class="model-strip"><b>${names[c.method]}</b><span>${esc(c.ports)} · ${num(c.wave)} nm · ${num(r.input)} mW</span><a href="#parameters">${icon('controls')} Edit parameters</a></div>`)
    $('#view').innerHTML=`${geometry()}
      <div class="model-results">${r.outputs.map((p,j)=>`<span>Output ${j+1} <b>${num(p,5)} mW</b></span>`).join('')}<a href="#simulator">View all results →</a></div>`
    wireGeometry({...c,...r.geometry.dimensions},r,false,process?'Manufacturing':'Joint3D')
  }
  if(i===3)saved()
  if(i===4)formulas(last.params,last.result,showMore)
  if(i===1||i===2)import('./workflows.js').then(m=>{if(page===i)m.workflow(i,last,apply,schema)}).catch(e=>toast(e.message))
  if(!restart)welcome(pages[i],()=>$('#guide').click())
}
const key='coupler-studio-runs'
const history=()=>JSON.parse(localStorage.getItem(key)||'[]')
function saveRuns(runs){
  try{localStorage.setItem(key,JSON.stringify(runs));if(page===3)saved();return true}
  catch{toast('Local storage is full. Export JSON and remove old runs.');return false}
}
$('#save').onclick=()=>{
  const name=prompt('Run name',names[last.params.method]+' · '+last.params.wave+' nm')
  if(name?.trim()&&saveRuns([{...last,name:name.trim()},...history()]))toast('Saved in this browser')
}
function saved(){
  let runs=history()
  $('#view').innerHTML=`<article class="panel"><div class="row"><h2>${icon('saved')}Local runs</h2><button id="import">Import JSON</button></div>
  <p>Saved only in this browser at this address. Export JSON for backup. Open a run to reuse or edit its inputs.</p>
  ${runs.length?table([{...summary(last),Name:'Current'},...runs.map(summary)]):'<p>No saved runs yet. Use Save run to keep the current setup.</p>'}
  ${runs.map((r,i)=>`<div class="record"><div><b>${esc(r.name)}</b><p>${esc(new Date(r.time).toLocaleString())} · ${esc(r.params.notes)}</p></div><div>${['Open','Rename','JSON','Delete'].map(a=>`<button data-row="${i}">${a}</button>`).join('')}</div></div>`).join('')}</article>`
  $('#import').onclick=()=>upload('.json',async s=>{const obj=JSON.parse(s);await apply(obj.params||obj)})
  all('[data-row]').forEach(b=>b.onclick=async()=>{
    let i=+b.dataset.row,r=runs[i]
    if(b.textContent==='Open')return apply(r.params).catch(e=>toast(e.message))
    if(b.textContent==='JSON')return json(r)
    if(b.textContent==='Rename')r.name=prompt('Run name',r.name)?.trim()||r.name
    if(b.textContent==='Delete'&&confirm('Delete '+r.name+'?'))runs.splice(i,1)
    saveRuns(runs)
  })
}
function summary({name,params:c,result:r}){
  return {Name:name,Method:names[c.method],Ports:c.ports,Losses:c.lossMode??'Manual',nm:c.wave,'Input (mW)':r.input,'Out 1 (mW)':r.outputs[0],'Out 2 (mW)':r.outputs[1],'Split 1 (%)':r.split,'Excess (dB)':r.excess,'Efficiency (%)':r.efficiency,'Lost (mW)':Object.values(r.budget).reduce((a,b)=>a+b,0)}
}
const json=obj=>download('coupler-run.json',JSON.stringify(obj,null,2),'application/json')
$('#export').onclick=()=>{
  const r=last.result
  modal('Export simulation',`<p>Exports use the last successful simulation.</p><div class="menu"><button id="json">Configuration and results · JSON</button><button id="csv">Port summary · CSV</button>${r.trace?'<button id="trace">Power propagation · CSV</button>':''}<button id="report">Print report / Save PDF</button></div>`)
  $('#json').onclick=()=>json(last)
  $('#csv').onclick=()=>csv('ports',[summary(last)])
  if(r.trace)$('#trace').onclick=()=>csv('propagation',r.trace.map(([mm,fiber1_mw,fiber2_mw,kappa_rad_mm])=>({mm,fiber1_mw,fiber2_mw,kappa_rad_mm})))
  $('#report').onclick=()=>{
    $('dialog').close()
    show(0)
    $('#paper').innerHTML=`<h2>Simulation record · v${r.version}</h2><p>${last.time} · ${r.model} · ${r.steps||'No'} axial steps</p>
    <p>Split = P₁ / (P₁ + P₂). Excess loss = −10 log₁₀[(P₁ + P₂) / Pᵢₙ]. For one active input, ILⱼ = −10 log₁₀(Pⱼ / Pᵢₙ).</p>
    <div class="papergrid">${Object.entries(last.params).map(([k,v])=>`<div>${labels[k]||k} · ${esc(v)} ${last.units[k]||''}</div>`).join('')}</div><p>All configuration fields included, including inactive settings. See docs/RESEARCH.md. Chang &amp; Lin (1992), DOI 10.1364/OFC.1992.FA7. Parriaux et al. (1981), DOI 10.1364/AO.20.002420.</p>`
    window.print()
  }
}
$('#startTour').onclick=()=>{markVisited();show(5);$('#guide').click()}
$('#guide').onclick=()=>tour(pages[page],draft,reference)
function reference(){modal('Using Coupler Studio',`<p>Start with the example, replace dimensions and loss allowances, then select <b>Run simulation</b>. Open Design studies for sweeps or Lab validation for measurements.</p>
<h3>Fused taper</h3><p>Enter the active join length, individual waist lobe diameter and center spacing. The symmetric scalar solver estimates κ from even and odd modes. Use specified κ for externally characterized or asymmetric devices. Δβ is the differential propagation constant in the join. Exponential taper solves both transitions. Hot-zone taper estimates dimensions using a constant heated length. Furnace temperature and speed corrections need calibrated slopes.</p>
<h3>Side-polished joint</h3><p>r₁ and r₂ are longitudinal bend radii. Depth is measured from the outer surface. Projected overlap is geometric. Enter a measured cross fraction or fit one in Lab validation. Mode overlap estimates forward exchange for near-parallel matched guides. The scatter slope must come from measurements.</p>
<h3>Power and loss</h3><p>1×2 assumes a terminated second input. For 2×2 select A, B or simultaneous inputs. Output 1 follows fiber 1. The split normalizes useful output only. Efficiency is total output divided by input. It does not measure prediction accuracy.</p>
<p>Manufacturing losses defaults to Automatic. Measure the taper shoulders or polished finish. Select Mated ends to model alignment and gaps. Manual retains lead attenuation, bends and measured allowances. Fit remaining loss only. No backward propagation is simulated.</p>
<p>Use Guide alongside docs/MODELS.md in the repository. No full-wave, thermal, polarization-resolved or multimode prediction is made.</p>`)}
controls()
route()
