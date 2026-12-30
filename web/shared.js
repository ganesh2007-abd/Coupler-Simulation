export const $=s=>document.querySelector(s)
export const all=s=>[...document.querySelectorAll(s)]
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const num=(x,d=3)=>x==null?'—':Math.abs(x)>0 && Math.abs(x)<10**(-d)?x.toExponential(2):(+x.toFixed(d)).toString()
export const fixed=(x,d=3)=>x==null?'—':x!==0 && Math.abs(x)<10**(-d)?x.toExponential(2):x.toFixed(d)
export const efficiency=x=>x<100&&x.toFixed(5)==='100.00000'?'>99.99999%':fixed(Math.min(100,x),5)+'%'
export const lossPower=p=>p===0?'0 mW':p>=1?num(p,5)+' mW':p>=.001?num(p*1000,4)+' µW':num(p*1e6,3)+' nW'
export const icons={
  formulas:'M19 7V4H5l8 8-8 8h14v-3',
  sim:'M2 12h5l3-9 4 18 3-9h5',
  studies:'M4 3v17h17 M8 15l4-5 4 2 5-7',
  lab:'M9 3h6 M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3 M8 15h8',
  saved:'M3 6a2 2 0 012-2h5l2 3h7a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2Z',
  guide:'M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14',
  controls:'M3 6h4m4 0h10M3 17h10m4 0h4M7 4h4v4H7zM13 15h4v4h-4z',
  reset:'M3 5v6h6 M3 11a9 9 0 119 10q-5 0-7-4',
  save:'M4 3h12l4 4v14H4z M8 3v6h8V3 M8 21v-7h8v7',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  down:'m6 9 6 6 6-6',play:'M6 4v16l13-8z',
  fusion:'M2 5C9 5 7 11 12 11S15 5 22 5 M2 19c7 0 5-6 10-6s3 6 10 6',
  polish:'M3 9h18v6H3z M9 9V2h6v7m0 6v7H9v-7',
  source:'M2 12c5-20 15 20 20 0 M2 12c5 20 15-20 20 0',
  geo:'m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
  fiber:'M3 4h6q4 0 4 5v6q0 5 5 5h3M3 9h3q3 0 3 4v3q0 4 3 4',
  loss:'m3 5 7 7 4-4 7 9 M15 17h6v-6',
  meter:'M3 18a10 10 0 1118 0H3z M12 14l4-6',
  split:'M3 12h5c6 0 4-7 10-7h3m-3-3 3 3-3 3M8 12c6 0 4 7 10 7h3m-3-3 3 3-3 3',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  expand:'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6M3 3l6 6m6 0 6-6M3 21l6-6m6 0 6 6',
  collapse:'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  focus:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0zm-2 6 6 6M6 10h8m-4-4v8',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  check:'m5 12 4 4L19 6',info:'M12 11v5m0-9v.3M22 12a10 10 0 11-20 0 10 10 0 0120 0',
  file:'M5 3h10l4 4v14H5z M9 12h6M9 16h4',
}
export function icon(key,size=17){
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="${key==='play'?'currentColor':'none'}" aria-hidden="true"><path d="${icons[key]}"/></svg>`
}
export const labels={power1:'Input power A',power2:'Input power B',wave:'Wavelength',phase:'Relative phase',ports:'Coupler type',method:'Fabrication method',launch:'Launch',solver:'Fusion solver',profile:'Coupling profile',grid:'Cells per radius',join:'Fusion length',pitch:'Lobe separation',waist:'Waist diameter',medium:'Surrounding index',transition:'Each shoulder',detune:'Mismatch Δβ',kappa:'Peak κ',custom:'Profile samples',cross:'Cross transfer',angle:'Crossing angle',offset:'Lateral offset',gap:'Air gap',film:'Adhesive film',adhesive:'Adhesive index',roughness:'RMS roughness',radiation:'Radiation',absorption:'Absorption',other:'Other joint loss',reflection:'Reflection',temperature:'Ambient temp.',furnace:'Furnace temp.',duration:'Heating time',zone:'Hot zone',pull:'Pull distance',speed:'Pull speed',cooling:'Cooling rate',notes:'Notes',material:'Material',polarization:'Polarization'}
for(let i of [1,2])for(let [key,v] of Object.entries({length:'Fiber length',core:'Core Ø',clad:'Cladding Ø',ncore:'Core index',nclad:'Cladding index',atten:'Attenuation coefficient',connector:'Connector loss',bend:'Measured bend allowance',bendRadius:'Bend radius',bendTurns:'Bend turns',r:'Block radius r',depth:'Cut depth'}))labels[key+i]=v+(key==='r'?'':' ')+i

labels.dispersion='Dispersion'
export async function api(path,data,signal){
  let r=await fetch('/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal}:{})
  let val=await r.json()
  if(!r.ok)throw Error(val.error||'Request failed')
  return val
}
export function download(name,body,type='text/plain'){
  const a=document.createElement('a')
  a.download=name
  a.href=URL.createObjectURL(new Blob([body],{type}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
export function csv(name,rows){
  const quote=x=>'"'+String(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'"+x:x??'').replaceAll('"','""')+'"'
  download(name+'.csv',[Object.keys(rows[0]),...rows.map(Object.values)].map(line=>line.map(quote).join(',')).join('\r\n'),'text/csv')
}
export function modal(title,body){
  $('#dialogbody').innerHTML=`<h2 id="dialogTitle">${esc(title)}</h2>${body}`
  $('dialog').showModal()
}
let timer
export function toast(s){
  $('#toast').textContent=s
  $('#toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').hidden=true,3500)
}
export function upload(accept,cb){
  const input=$('#upload')
  input.value=''
  input.accept=accept
  input.onchange=async()=>{
    try{
      const file=input.files[0]
      if(file.size>3000000)throw Error('Choose a file under 3 MB.')
      await cb(await file.text())
    }catch(e){toast(e.message)}
  }
  input.click()
}
