import {num,fixed} from './shared.js'

// The detail diagram keeps the join between x=140 and x=860. The short
// margins show the powers immediately before and after the component.
const start=140, length=720
const rail=(x,y,x2,y2,color,width)=>`
  <g stroke-linecap="round" fill="none">
    <path d="M${x} ${y}L${x2} ${y2}" stroke="${color}" stroke-opacity=".7" stroke-width="${width}"/>
    <path d="M${x} ${y}L${x2} ${y2}" stroke="#10243c" stroke-width="${width-2}"/>
    <path d="M${x} ${y}L${x2} ${y2}" stroke="${color}" stroke-opacity=".15" stroke-width="${width-7}"/>
    <path class="guide" d="M${x} ${y}L${x2} ${y2}" stroke="${color}" stroke-opacity=".26" stroke-width="2"/>
  </g>`
const label=(x,y,value,color='#c3d6ef',anchor='middle')=>`<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" font-size="14" font-weight="500">${value}</text>`

function transfer(r,colors){
  const rows=r.trace
  const last=rows.length-1
  const values=rows.map((row,i)=>{
    const prev=rows[Math.max(0,i-1)],next=rows[Math.min(last,i+1)]
    return (next[2]-prev[2])/(next[0]-prev[0]||1)
  })
  const maximum=Math.max(...values.map(Math.abs))
  // A chevron gives the net direction in a short interval of z. It is
  // deliberately omitted for constant power and unresolved oscillations.
  const resolved=maximum>1e-10*r.input&&!r.warnings.some(w=>w.includes('Axial sampling'))
  let arrows='',dots=''
  if(resolved){
    for(let j=0;j<36;j++){
      const index=Math.round((j+.5)*last/36)
      const slope=values[index], strength=Math.abs(slope)/maximum
      if(strength<.07)continue
      const x=start+(j+.5)*length/36, color=colors[slope>0?1:0]
      arrows+=`<g transform="translate(${x} 144) scale(1 ${Math.sign(slope)})" opacity="${.12+.68*strength}">
        <path d="M0 -15V12m-4 -4 4 5 4-5" stroke="${color}" fill="none" stroke-width="1.6" stroke-linecap="round"/>
      </g>`
      dots+=`<circle cx="${x}" r="${1+1.1*strength}" fill="${color}" opacity="${strength}" data-way="${Math.sign(slope)}"/>`
    }
  }
  let s=`<rect x="140" y="65" width="720" height="158" rx="12" fill="#2c769e" fill-opacity=".09" stroke="#6695be" stroke-opacity=".52" stroke-dasharray="5 5"/>`
  for(let i=0;i<2;i++){
    const y=i?190:98,color=colors[i]
    s+=rail(80,y,920,y,color,44)
    // A symmetric power envelope around each channel, separate from the
    // glass boundary. Width scales linearly with the guided power.
    const side=sign=>rows.map((row,j)=>[start+j*length/last,y+sign*17*row[i+1]/r.input])
    s+=`<polygon fill="${color}" fill-opacity=".45" points="${[...side(1),...side(-1).reverse()].join(' ')}"/>`
    s+=label(36,y+5,'Fiber '+(i+1),color)
    s+=label(962,y+5,fixed(r.flow.exit[i]),color)
  }
  s+=label(961,55,'mW')
  const distance=rows.at(-1)[0]
  if(distance>0){
    for(let i=0;i<=4;i++){
      const x=start+length*i/4
      s+=`<path d="M${x} 226v6" stroke="#87aacd"/>`+label(x,251,num(i*distance/4)+' mm')
    }
  }
  s+=label(140,49,'Join entrance','#a8bdd9','start')+label(860,49,'Exit','#a8bdd9','end')
  s+=`<g id="probe"><path d="M0 65V222" stroke="white" stroke-opacity=".8" stroke-width="1.4" stroke-dasharray="3 3"/>
      <path d="M-5 61h10L0 68Z" fill="#c9f7ff"/></g>`
  return s+arrows+`<g id="flowDots">${dots}</g>`
}

function crossing(c,r,colors){
  const a=c.angle*Math.PI/180
  const parallel=Math.abs(Math.sin(a))<.19
  const span=Math.min(300,95/Math.max(.01,Math.sin(a)))
  const dx=span*Math.cos(a),dy=parallel?0:span*Math.sin(a)
  const y1=parallel?105:144,y2=parallel?183:144
  let s=rail(96,y1,904,y1,colors[0],48)
  s+=rail(500-dx,y2-dy,500+dx,y2+dy,colors[1],48)
  s+=label(40,y1+5,'In A',colors[0])+label(960,y1+5,'Out 1',colors[0])
  const left=c.ports==='1×2'?'Off':'In B'
  const shift=parallel?Math.sign(dx)*54:0
  s+=label(500-dx-shift,y2-dy+(parallel?5:-32),left,colors[1])
  s+=label(500+dx+shift,y2+dy+(parallel?5:42),'Out 2',colors[1])
  s+=label(84,42,`${num(c.angle)}° · ${c.curve?'Calibrated curve':'Supplied transfer'}`,'#c3d6ef','start')
  s+=label(84,255,`Normal spacing  ${num(r.geometry.normal)} µm`,'#c3d6ef','start')
  s+=`<circle cx="500" cy="144" r="${parallel?46:34}" fill="#90edff" fill-opacity=".1" stroke="#92d6ff" stroke-dasharray="4 4"/>`
  return s
}

export function jointDiagram(c,r,colors){
  return r.trace?transfer(r,colors):crossing(c,r,colors)
}

export function jointReadout(){
  return `<div id="jointData" hidden>
    ${[1,2].map(i=>`<div class="channel"><span>Fiber ${i}</span><strong></strong><div><i></i></div></div>`).join('')}
    <div class="exchange"><span></span><strong></strong></div>
  </div>`
}

export function jointUpdate(panel,r){
  const channels=[...panel.querySelectorAll('.channel')]
  const exchange=panel.querySelector('.exchange')
  const trace=r.trace
  const coarse=r.warnings.some(w=>w.includes('Axial sampling'))
  let probe,dots
  exchange.firstChild.textContent=trace?'Local power transfer':'Net transfer at contact'
  return (u,power)=>{
    const fraction=Math.max(0,Math.min(1,(u*840-60)/length))
    channels.forEach((channel,i)=>{
      const value=power[i]<1e-14*r.input?0:power[i]
      channel.querySelector('strong').textContent=fixed(value)+' mW'
      channel.querySelector('i').style.width=100*value/r.input+'%'
    })
    let change=r.flow.mixed[1]-r.flow.entry[1]
    if(trace){
      if(!probe?.isConnected){
        probe=panel.querySelector('#probe')
        dots=[...panel.querySelectorAll('#flowDots circle')]
      }
      probe.setAttribute('transform',`translate(${start+length*fraction},0)`)
      // Travel direction, not speed, encodes the local signed transfer.
      const phase=(u*7)%1
      for(const dot of dots)dot.setAttribute('cy',144+(phase-.5)*30*Number(dot.dataset.way))
      const index=Math.min(trace.length-2,Math.floor(fraction*(trace.length-1)))
      const a=trace[index],b=trace[index+1]
      change=b[0]===a[0]?0:(b[2]-a[2])/(b[0]-a[0])
      if(u<1/14||u>=13/14)change=0
    }
    const direction=change>0?'1 → 2':'2 → 1'
    exchange.lastChild.textContent=trace&&coarse?'Coarse axial sampling':
      Math.abs(change)<1e-10*r.input?'No net transfer':
      `${direction}  ·  ${num(Math.abs(change),3)} ${trace?'mW/mm':'mW'}`
  }
}
