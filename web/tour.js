import {$,icon,modal} from './shared.js'

const key='coupler-studio-welcome'
let offered=false
export function markVisited(){
  if(offered)return false
  offered=true
  try{
    if(localStorage.getItem(key))return false
    localStorage.setItem(key,'seen')
  }catch{/* Private browsing can restrict storage. Offer once per session. */}
  return true
}
export function welcome(page,start){
  if(!markVisited())return
  modal('Welcome to Coupler Studio',`
    <div id="welcome">
      <svg viewBox="0 0 390 76" aria-hidden="true">
        <path d="M5 10 C135 10 109 35 195 35 S255 10 385 10"/>
        <path d="M5 66 C135 66 109 41 195 41 S255 66 385 66"/>
      </svg>
      <p>A coupler shares light between two fibers. Try the example inputs first, then compare the power at each output and see where light was lost.</p>
      <p>Take a quick tour of <b>${page}</b>. Each workspace has its own tips under <b>Guide</b>.</p>
      <div><button id="dismissWelcome">Skip for now</button><button id="beginTour" class="primary" autofocus>Start tour →</button></div>
    </div>`)
  $('#dismissWelcome').onclick=()=>$('dialog').close()
  $('#beginTour').onclick=start
}

// Tips point to live controls. Never change the user's configuration to show a tip.
function steps(c){
  const fusion=c.method==='fusion'
  const runTip=['#run','Run your simulation','Press Run simulation to see both output powers and the losses. Close the summary to watch the light move.']
  const setup=[
    ['.ports','Choose your inputs','1×2 sends one input to two outputs. Choose 2×2 if you need a second input. You can still light just one fiber.'],
    ['.method','How is the joint made?','Fused taper heats and stretches the fibers together. Side-polished brings two polished faces into contact, including a + shaped crossing.'],
    ['[data-section="Optical source"] summary','Set the light source','Wavelength is the color of the light, measured in nanometers (nm). Power is how much light goes in, usually in milliwatts (mW). Try 1550 nm and 10 mW.'],
    fusion
      ? ['[data-section="Fusion geometry"] summary','Describe the fused region','Fusion length is how far the fibers interact. The waist is the narrow part. Its diameter and the distance between the two centers affect how much light transfers.']
      : ['[data-section="Polished joint"] summary','Describe the polished faces','Use the two block radii, cut depths and crossing angle. For a 90° crossing, use measured cross transfer. The example percentage is illustrative.'],
    ['[data-section="Manufacturing losses"] summary','Estimate missing power','Automatic estimates losses from the physical dimensions and surface finish. Keep it on for your first run. Replace the examples with measurements when you have them.'],
    ['[data-section="Fiber properties"] summary','Use your fiber data sheet','Enter each fiber’s length, core and cladding sizes, and refractive indices here. You can leave the example values for now.'],
    ['[data-section="Fiber loss geometry"] summary','Account for length and bends','Attenuation tells you how much power a kilometer of fiber loses. Use the value for your wavelength. For coiled fiber, enter the radius of each loop and number of turns.'],
    runTip
  ]
  const visual=[
    ['.views','Look inside the joint','Choose 3D, drag to rotate the joint and zoom in to inspect it. Top shows the path from the inputs to the outputs.'],
    ['#layers','Separate the layers','Hide the outer cladding to see the core, the thin region that guides light. Turn the layers back on to compare their sizes.'],
    ['#position','Follow the light','Move this slider to pause and inspect the light along the fiber. The playback speed is for viewing only.'],
    ['#largest','Locate a loss','Select the loss readout to see which effects remove power from the two outputs. The markers show where they occur.'],
    ['#manufacture','Watch the joint take shape',fusion?'Manufacturing 3D shows heating and stretching. Follow the changing power estimates as the waist narrows.':'Manufacturing 3D shows both cuts and how the faces meet. Watch the estimated split change during contact.'],
    ['#chapters','Inspect each stage','Choose a stage to jump to it. The arrows below the animation move one step at a time.'],
    ['#processMeter','Check power during assembly','These changing values illustrate the process. Use the finished simulation and your meter readings to assess a real joint.'],
    ['#fullscreen','Get a closer look','Open full screen for more room. Press Escape to return to the workspace.']
  ]
  const save=['.actions','Keep your work','Save run keeps a copy in this browser. To share a setup or move it to another computer, choose Export and download the JSON file.']
  const pages={
    parameters:setup,
    simulator:[
      ['#controls .config','Start with the example','The simulator opens with a working setup. Choose the number of inputs and how you join the fibers. Open Parameters for a larger view of all the settings.'],
      setup[2],setup[3],setup[4],runTip,
      ...visual.slice(0,4),
      ['.metrics','Read the two outputs','Each value is power leaving a fiber. The split describes how the delivered power is shared. A 50 / 50 split means equal outputs, even if some light was lost.'],
      ['.budget h2','Find where power went','The largest loss appears first. Add the two outputs and the lost power to recover your input. Efficiency tells you how much power came through.'],
      ['#summary','Review the last result','Summary reopens the latest power and loss report. After editing a number, run again to update it.'],
      save
    ],
    model:[...visual,['.model-strip a','Try a different joint','Edit parameters to change the fabrication method or dimensions. Return to 3D lab to inspect the new design.']],
    studies:[
      ['#workflow [name="method"]','Compare designs','Grid search tests evenly spaced values. Choose Uniform tolerances for random variations to show how manufacturing differences affect the results.'],
      ['#workflow [name="x"]','Change one setting first','Choose one variable and a small range around your current value. Leave the second variable at None for a simple curve.'],
      ['#workflow .primary','Run the study','The response chart lets you compare the split, loss or output power across the range. Start with a few points for a quick test.']
    ],
    lab:[
      ['#template','Prepare your readings','Download the template to see the required columns and units. Use meter readings from the same setup and wavelength as the device you want to check.'],
      ['#workflow textarea','Enter measurements','Import a CSV or paste rows here, keeping the header. Use a separate set of readings to check a model after tuning it.'],
      ['#append','Add a single test','Use validation to check a prediction. Use calibration only for readings you plan to fit. Enter both measured outputs in milliwatts.'],
      ['#workflow .primary','Compare the results','Run the comparison to see how closely the predictions match the measurements. Smaller errors mean closer agreement.']
    ],
    formulas:[
      ['#directTab','Read the equations','Formulas shows the equations for the selected fabrication method. Start with the inputs and follow the two output powers.'],
      ['#moreTab','See your numbers','Choose More to see the same calculations with your actual inputs. Expand a step to follow how each value was obtained.'],
      ['#run','Try changing one number','Edit the light source and run again. Close the summary to see the updated calculations here.']
    ],
    saved:[
      ['#save','Name your design','Save run stores your last successful simulation in this browser. Include the method and wavelength in the name so you can find it later.'],
      ['#view h2','Compare saved runs','Open a saved run to reuse its inputs. Export JSON before clearing browser data or moving to a different computer.'],
      ['#import','Bring back a setup','Choose a JSON file exported by Coupler Studio. The simulator loads its inputs and calculates the outputs again.']
    ]
  }
  return [
    ['#nav','Find your way around','Start in Parameters, see the results in Simulator and explore the joint in 3D lab. Guide gives tips for whichever page you’re on.'],
    ...pages[document.body.dataset.screen]
  ].filter(([selector])=>$(selector)?.getClientRects().length)
}

export function tour(page,c,reference){
  if($('#welcome')?.closest('dialog[open]'))$('dialog').close()
  if($('#tour'))return
  const tips=steps(c)
  const dialog=document.createElement('dialog')
  dialog.id='tour'
  dialog.setAttribute('aria-labelledby','tipTitle')
  dialog.innerHTML=`<div id="spot"></div><div id="coach">
    <div class="coach-row"><span>${icon('guide')} ${page}</span><button id="skipTour">Skip tour</button></div>
    <div aria-live="polite" aria-atomic="true">
      <h2 id="tipTitle"></h2><p id="tipText"></p>
      <div class="coach-row"><span id="tipCount"></span><div class="progress-track"><div></div></div></div>
    </div>
    <div class="coach-row"><button id="reference">Reference</button><button id="prevTip">Previous</button>
      <button id="nextTip" class="primary" autofocus>Next →</button></div></div>`
  document.body.append(dialog)
  const positions=[$('#controls'),$('main'),$('#nav'),window].map(el=>[el,el.scrollLeft??scrollX,el.scrollTop??scrollY])
  const card=$('#coach'),spot=$('#spot'),next=$('#nextTip'),prev=$('#prevTip')
  let index=0
  function position(){
    const target=$(tips[index][0])
    if(!target?.isConnected||!target.getClientRects().length){dialog.close();return}
    const w=dialog.clientWidth,h=dialog.clientHeight
    card.style.maxHeight=''
    const width=card.offsetWidth,height=card.offsetHeight
    const section=target.closest('details[open]')
    const whole=section&&section.offsetHeight<Math.min(300,h*.43)&&section.offsetWidth+width+40<w
    const focus=whole?section:target
    focus.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
    let rect=focus.getBoundingClientRect()
    // On phones a centered panel may leave too little room on either side.
    // Move it toward the top, leaving room for the tip underneath.
    if(rect.right+width+31>w&&rect.left<width+31&&
       Math.max(rect.top,h-rect.bottom)<height+32&&document.documentElement.scrollHeight>h){
      window.scrollBy({top:rect.top-14,behavior:'instant'})
      rect=focus.getBoundingClientRect()
    }
    const x=Math.max(3,rect.left-5),y=Math.max(3,rect.top-5)
    const right=Math.min(w-3,rect.right+5)
    let bottom=Math.min(h-3,rect.bottom+5)
    const clamp=(n,max)=>Math.max(10,Math.min(max-10,n))
    let left=(x+right-width)/2,top=bottom+16
    if(right+width+26<=w||x>=width+26){
      left=right+width+26<=w?right+16:x-width-16
      top=(y+bottom-height)/2
    }else{
      const above=top+height+10>h&&y>h-bottom
      const available=(above?y:h-bottom)-26
      if(available<height)card.style.maxHeight=Math.max(130,available)+'px'
      if(above){
        top=y-card.offsetHeight-16
        // Include the fields under an open heading when they fit above the run bar.
        if(section){
          const end=section.getBoundingClientRect().bottom
          if(end<$('.runbox').getBoundingClientRect().top-6&&end<h-8)bottom=end+5
        }
      }
    }
    Object.assign(spot.style,{left:x+'px',top:y+'px',width:right-x+'px',height:bottom-y+'px'})
    card.style.left=clamp(left,w-width)+'px'
    card.style.top=clamp(top,h-card.offsetHeight)+'px'
  }
  function display(i){
    index=i
    const [,title,text]=tips[i]
    $('#tipTitle').textContent=title
    $('#tipText').textContent=text
    $('#tipCount').textContent=`${i+1} of ${tips.length}`
    $('.progress-track div').style.width=100*(i+1)/tips.length+'%'
    next.textContent=i===tips.length-1?'Finish ✓':'Next →'
    prev.disabled=i===0
    if(!i)next.focus({preventScroll:true})
    card.scrollTop=0
    position()
  }
  prev.onclick=()=>display(index-1)
  next.onclick=()=>index===tips.length-1?dialog.close():display(index+1)
  $('#skipTour').onclick=()=>dialog.close()
  $('#reference').onclick=()=>{dialog.close();reference()}
  dialog.onkeydown=e=>{
    if(e.key==='ArrowRight')next.click()
    if(e.key==='ArrowLeft')prev.click()
  }
  dialog.onclose=()=>{
    window.removeEventListener('resize',position)
    dialog.remove()
    if(document.body.dataset.screen===screen)for(const [el,x,y] of positions)el.scrollTo(x,y)
  }
  const screen=document.body.dataset.screen
  window.addEventListener('resize',position)
  dialog.showModal()
  display(0)
}
