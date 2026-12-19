import {num,esc,download,icon} from './shared.js'
export const palette=['#087fea','#ed9311','#079985','#9b69ea']
export function chart(host,points,names,xlabel,unit,{min=0,max=null}={}){
  if(!points.length)return
  let a=0,b=points.length-1,log=false
  const W=620,H=235,L=66,R=18,T=14,B=43
  const label=(x,y,str,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="13" fill="#64758b">${esc(str)}</text>`
  function draw(){
    const rows=points.slice(a,b+1)
    const fn=y=>log?Math.log10(Math.max(y,1e-10)):y
    const values=rows.flatMap(row=>row.slice(1)).map(fn)
    const low=log||min==null?Math.min(...values):min
    const high=Math.max(low+1e-10,log||max==null?Math.max(...values):max)
    const x0=rows[0][0],x1=rows.at(-1)[0]
    const X=x=>L+(W-L-R)*(x-x0)/(x1-x0||1),Y=y=>T+(H-B-T)*(high-y)/(high-low)
    let svg=''
    for(let i=0;i<=4;i++){
      const v=low+(high-low)*i/4,x=x0+(x1-x0)*i/4
      svg+=`<path d="M${L} ${Y(v)}H${W-R}" stroke="#dfe6ef" stroke-dasharray="4 4"/>`+label(L-10,Y(v)+4,num(v,3),'end')+(x0!==x1||i===0?label(X(x),H-23,num(x,3)):'')
    }
    svg+=label(W/2,H-3,xlabel)+`<g transform="translate(13 106) rotate(-90)">${label(0,0,(log?'log₁₀ ':'')+unit)}</g>`
    names.forEach((_,j)=>{
      const d=rows.map(row=>[X(row[0]),Y(fn(row[j+1]))].join(',')).join(' ')
      svg+=`<polyline pathLength="100" fill="none" stroke="${palette[j]}" stroke-width="2.8" stroke-linejoin="round" points="${d}"/>`
      if(rows.length<=50)svg+=rows.map(row=>`<circle data-series="${j}" cx="${X(row[0])}" cy="${Y(fn(row[j+1]))}" r="3" fill="${palette[j]}"/>`).join('')
    })
    host.innerHTML=`<div class="legend">${names.map((n,i)=>`<span><i style="--series:${palette[i]}"></i>${esc(n)}</span>`).join('')}<div><button title="Toggle log scale">${log?'Linear':'Log'}</button><button title="Reset chart">${icon('fit',15)}</button><button title="Download SVG">${icon('export',15)}</button></div></div><div class="plot"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, sans-serif">${svg}</svg><output hidden></output></div>`
    const [scale,reset,save]=host.querySelectorAll('button'), plot=host.querySelector('.plot'), tip=host.querySelector('output')
    save.onclick=()=>{
      const legend=names.map((name,i)=>`<g transform="translate(${L+138*i} -12)"><circle r="4" fill="${palette[i]}"/>${label(10,4,name,'start')}</g>`).join('')
      download('chart.svg',plot.firstChild.outerHTML.replace('0 0 620 235','0 -30 620 265').replace('</svg>',legend+'</svg>'),'image/svg+xml')
    }
    reset.onclick=()=>{a=0;b=points.length-1;log=false;draw()}
    scale.onclick=()=>{log=!log;draw()}
    const index=e=>Math.min(b,Math.max(a,Math.round(a+((e.clientX-plot.getBoundingClientRect().left)*W/plot.clientWidth-L)/(W-L-R)*(b-a))))
    plot.onpointermove=e=>{
      const row=points[index(e)]
      tip.hidden=false
      tip.style.left=Math.max(0,Math.min(plot.clientWidth-158,e.clientX-plot.getBoundingClientRect().left+9))+'px'
      tip.textContent=xlabel+'  '+num(row[0])+'\n'+names.map((n,i)=>n+'  '+num(row[i+1],5)).join('\n')
    }
    plot.onpointerleave=()=>tip.hidden=true
    plot.onpointerdown=e=>{
      const start=index(e)
      plot.setPointerCapture(e.pointerId)
      plot.onpointerup=up=>{
        const end=index(up)
        if(up.shiftKey){
          const span=b-a
          a=Math.max(0,Math.min(points.length-span-1,a+start-end));b=a+span
        }else if(Math.abs(end-start)>=2){a=Math.min(start,end);b=Math.max(start,end)}
        draw()
      }
    }
  }
  draw()
}
