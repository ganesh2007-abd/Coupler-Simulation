import {$,all,icon,num,esc} from './shared.js'
import {workedRun} from './calculations.js'

function outputEquation(launch,n){
  const term=k=>`P<sub>${k}</sub> T<sub>${n}${k}</sub>`
  if(launch==='Coherent')return `|M<sub>${n}A</sub> √P<sub>A</sub> + M<sub>${n}B</sub> √P<sub>B</sub> e<sup>iφ</sup>|²`
  if(launch==='Incoherent')return term('A')+' + '+term('B')
  return term(launch==='B'?'B':'A')
}

function reference(c){
  const fused=c.method==='fusion'
  const metrics=[
    ['Splitting ratio','Sⱼ = 100 Pⱼ / P<sub>Σ</sub>'],
    ['Efficiency','η = 100 P<sub>Σ</sub> / P<sub>in</sub>'],
    ['Total lost','P<sub>loss</sub> = P<sub>in</sub> − P<sub>Σ</sub>'],
    ['Excess loss','EL = −10 log₁₀(P<sub>Σ</sub> / P<sub>in</sub>)'],
    ['Insertion loss · single input','ILⱼ = −10 log₁₀(Pⱼ / P<sub>in</sub>)'],
    ['Imbalance','10 log₁₀(P<sub>max</sub> / P<sub>min</sub>)']
  ]
  const fusedGroup=group('fusion','Fused taper',fusion,fused?c.profile:'')
  const polishedGroup=group('polish','Side-polished & 90° crossing',polish,fused?'':c.curve?'Empirical curve':c.polishModel)
  return `<article class="panel eq-power">
    <h2>${icon('split')}Output power</h2>
    <div class="eq-outputs">${[1,2].map(n=>`<div class="eq-port">
      <span><i></i>Output ${n}</span>
      <div class="eq-math">P<sub>${n}</sub> = ${outputEquation(c.launch,n)}</div>
    </div>`).join('')}</div>
    <div>${c.launch==='Coherent'?'M = field transmission including losses · φ = relative phase in radians':'T = power transmission from input to output, including losses'}</div>
  </article>
  <article class="panel eq-results">
    <div class="row"><h2>${icon('meter')}Key calculations</h2><span class="eq-math">P<sub>in</sub> = P<sub>A</sub> + P<sub>B</sub> &nbsp; · &nbsp; P<sub>Σ</sub> = P₁ + P₂</span></div>
    <div class="eq-grid">${metrics.map(([label,eq])=>`<div>${label}<div class="eq-math">${eq}</div></div>`).join('')}</div>
  </article>
  <article class="panel eq-reference">
    ${group('loss','Transmission & losses',transfer,'C = joint cross fraction')}
    ${group('meter','Automatic manufacturing estimates',estimates,c.lossMode)}
    ${fused?fusedGroup+polishedGroup:polishedGroup+fusedGroup}
    ${group('fiber','Fiber properties, units & validation',fiber)}
  </article>`
}

function group(key,title,rows,note=''){
  return `<details><summary>${icon(key,19)}${title}${note?`<small>${esc(note)}</small>`:''}${icon('down',16)}</summary>
    <dl>${rows.map(([name,eq])=>`<div><dt>${name}</dt><dd class="eq-math">${eq}</dd></div>`).join('')}</dl>
  </details>`
}

const transfer=[
  ['Power transmission','Tⱼₖ = |Mⱼₖ|² = G gₖ gⱼ |Uⱼₖ|² &nbsp; · &nbsp; A ↔ 1, B ↔ 2'],
  ['Joint cross fraction','C = |U₁₂|² = |U₂₁|² &nbsp; · &nbsp; |U₁₁|² = |U₂₂|² = 1 − C'],
  ['Input A only','P₁ = P<sub>A</sub> G g₁² (1 − C) &nbsp; · &nbsp; P₂ = P<sub>A</sub> G g₁ g₂ C'],
  ['Input B only','P₁ = P<sub>B</sub> G g₂ g₁ C &nbsp; · &nbsp; P₂ = P<sub>B</sub> G g₂² (1 − C)'],
  ['Incoherent inputs','Pⱼ = T<sub>jA</sub> P<sub>A</sub> + T<sub>jB</sub> P<sub>B</sub>'],
  ['Coherent inputs','Pⱼ = |M<sub>jA</sub> √P<sub>A</sub> + M<sub>jB</sub> √P<sub>B</sub> e<sup>iφ</sup>|² &nbsp; · &nbsp; Mⱼₖ = √(G gₖ gⱼ) Uⱼₖ'],
  ['Fiber loss · dB','Dₖ = αₖ ℓₖ + D<sub>connector,k</sub> + D<sub>bend,k</sub> + 2D<sub>end,k</sub> &nbsp; · &nbsp; ℓₖ = unprocessed length in km'],
  ['Ideal macrobend','L<sub>b</sub> = 2π R N &nbsp; · &nbsp; D<sub>bend</sub> = (10 / ln 10) γ L<sub>b</sub> &nbsp; · &nbsp; γ from LP₀₁ step-index bend model'],
  ['One lead per side','gₖ = 10<sup>−Dₖ / 20</sup>'],
  ['Joint loss · dB','D = D<sub>radiation</sub> + D<sub>absorption</sub> + D<sub>other</sub> + D<sub>process</sub> + ΣD<sub>automatic</sub>'],
  ['Joint transmission','G = (1 − R / 100) 10<sup>−D / 10</sup> &nbsp; · &nbsp; R = reflection in %'],
  ['Loss at each stage','ΔP = P<sub>before</sub> (1 − stage transmission)']
]

const estimates=[
  ['One mated end','D = −10 log₁₀(T<sub>spot</sub> T<sub>align</sub> T<sub>gap</sub> T<sub>faces</sub>) · W = w² + b²'],
  ['Mode & alignment','T<sub>spot</sub> = (2wb/W)² · T<sub>align</sub> = exp[−2d²/W − (knwb sin θ)²/(2W)]'],
  ['Air gap','T<sub>gap</sub> = 1/[1 + (2g/kW)²] · T<sub>faces</sub> = [1 − ((n−1)/(n+1))²]² for g &gt; 0'],
  ['Two taper shoulders','D = −20 log₁₀(|a₀₁|²) · a₀₁ from radial LP₀₁/LP₀₂ propagation over one shoulder'],
  ['Block arc','L = 2R asin(span / 2R) · D = 10γL / ln 10'],
  ['Roughness spectrum','S(q) = 2σ²L<sub>c</sub> / [1 + (qL<sub>c</sub>)²] · k = 2π/λ'],
  ['Scatter depth','τ = k⁴ ∫(Δε)² I dz ∫S(β − kn cos θ)dθ / (8πβ)'],
  ['Backscatter depth','τ = [k²/(2β)]² S(2β) ∫(Δε)² I² dz'],
  ['Absorption depth','τ = 4π kᵢ L<sub>effective</sub>/λ · D = 10τ / ln 10'],
  ['Bulk attenuation','D = (α₁ L₁ + α₂ L₂)/2 · joint lengths in km']
]

const fusion=[
  ['Coupling coefficient','κ = (β<sub>even</sub> − β<sub>odd</sub>) / 2 = π(n<sub>even</sub> − n<sub>odd</sub>) / λ &nbsp; · &nbsp; λ in mm for κ in rad/mm'],
  ['Phase matched','Φ = ∫₀ᴸ κ(z) dz &nbsp; · &nbsp; C = sin² Φ'],
  ['Uniform coupling','d = Δβ / 2 &nbsp; · &nbsp; q = √(κ² + d²) &nbsp; · &nbsp; C = (κ / q)² sin²(qL) for q > 0, else 0'],
  ['Axial segments','U = U<sub>N</sub> … U₁ &nbsp; · &nbsp; Uₛ = I cos(q Δz) + i H sin(q Δz) / q &nbsp; · &nbsp; H = [[d, κ], [κ, −d]] &nbsp; · &nbsp; Uₛ = I at q = 0'],
  ['Hot zone of length Z','p = pull or speed × time &nbsp; · &nbsp; L = Z + p &nbsp; · &nbsp; S = p / 2 &nbsp; · &nbsp; D<sub>w</sub> = D<sub>clad</sub> e<sup>−p / (2Z)</sup>'],
  ['Taper shoulder','D(z) = D<sub>w</sub> (D<sub>clad</sub> / D<sub>w</sub>)<sup>1 − z / S</sup> &nbsp; · &nbsp; 0 ≤ z ≤ S from either end'],
  ['Process calibration','κ′ = κ [1 + (kᵥ Δv + k<sub>T</sub> ΔT) / 100] &nbsp; · &nbsp; D<sub>process</sub> = D<sub>ref</sub> + sᵥ Δv + s<sub>T</sub> ΔT'],
  ['Length correction','Φ′ = Φ + κ<sub>peak</sub> δL &nbsp; · &nbsp; Δβ = 0']
]

const polish=[
  ['Cut length · fiber k','Lₖ = 2 √(2 rₖ tₖ − tₖ²) &nbsp; · &nbsp; depth tₖ and radius rₖ in the same units'],
  ['Residual cladding','bₖ = (D<sub>clad,k</sub> − D<sub>core,k</sub>) / 2 − tₖ'],
  ['Normal spacing','h₀ = (D<sub>clad,1</sub> + D<sub>clad,2</sub>) / 2 − t₁ − t₂ + gap + film'],
  ['Specified transfer','C = cross transfer (%) / 100'],
  ['Empirical curve','C = interpolated cross gain / interpolated total gain &nbsp; · &nbsp; D<sub>other</sub> = −10 log₁₀(total gain)'],
  ['Near-parallel overlap','Φ = ∫ κ(z) dz across the shorter cut &nbsp; · &nbsp; C = sin² Φ'],
  ['Surface scattering','D<sub>process</sub> = scatter slope × (roughness in µm)²'],
  ['LP₀₁ coupling','κ(z) = u² K₀(w h(z) / a) e<sup>A + B</sup> / [k n<sub>core</sub> a² V² K₁(w)²]'],
  ['Core distance','h²(z) = [h₀ + Σₖ (rₖ − √(rₖ² − z²))]² + [z (1 − cos θ)]² + [offset + z sin θ]²'],
  ['Angle correction','A = −(β ρ sin(θ / 2))² / 2 &nbsp; · &nbsp; ρ = a (0.65 + 1.619 V<sup>−1.5</sup> + 2.879 V<sup>−6</sup>)'],
  ['Gap & film correction','B = Σₗ thicknessₗ [w / a − k √max(0, n<sub>eff</sub>² − nₗ²)]'],
  ['Joint matrix','U = [[cos Φ, i sin Φ], [i sin Φ, cos Φ]] &nbsp; · &nbsp; Φ = arcsin √C for supplied C'],
  ['90° crossing · lab','F = 100 (P₊ + P₋) / P<sub>in</sub> &nbsp; · &nbsp; F(ψ) = F<sub>H</sub> cos² ψ + F<sub>V</sub> sin² ψ'],
  ['Three-port loss · lab','EL = −10 log₁₀[(P<sub>through</sub> + P₊ + P₋) / P<sub>in</sub>]']
]

const fiber=[
  ['Power units','P<sub>dBm</sub> = 10 log₁₀(P<sub>mW</sub>) &nbsp; · &nbsp; P<sub>mW</sub> = 10<sup>P<sub>dBm</sub> / 10</sup>'],
  ['Numerical aperture','NA = √(n<sub>core</sub>² − n<sub>clad</sub>²)'],
  ['Normalized frequency','V = k a NA &nbsp; · &nbsp; k = 2π / λ &nbsp; · &nbsp; a = core radius'],
  ['Propagation constant','β = k n<sub>eff</sub> &nbsp; · &nbsp; u² = a²(k² n<sub>core</sub>² − β²) &nbsp; · &nbsp; w² = V² − u²'],
  ['Fundamental mode','u J₁(u) / J₀(u) = w K₁(w) / K₀(w)'],
  ['Index corrections','n = n<sub>ref</sub> + 10⁻⁶ s (T − 20 °C) + Δn<sub>silica</sub> &nbsp; · &nbsp; optional shift from 1550 nm'],
  ['Validation errors','e = predicted − measured &nbsp; · &nbsp; MAE = Σ |e| / N &nbsp; · &nbsp; RMSE = √(Σ e² / N)']
]

export function formulas(c,r,showMore){
  const method=c.method==='fusion'?'Fused taper':'Side-polished'
  const launch=['A','B'].includes(c.launch)?'Input '+c.launch:c.launch
  $('#view').innerHTML=`<div id="formulas">
    <div class="row eq-switch">
      <div role="tablist" aria-label="Calculation view">
        <button role="tab" id="directTab" aria-controls="direct">${icon('formulas',16)}Formulas</button>
        <button role="tab" id="moreTab" aria-controls="worked">${icon('studies',16)}More</button>
      </div>
      <span>${esc(c.ports)} · ${method} · ${num(c.wave)} nm · ${esc(launch)}</span>
    </div>
    <div role="tabpanel" id="direct" aria-labelledby="directTab">${reference(c)}</div>
    <div role="tabpanel" id="worked" aria-labelledby="moreTab" hidden></div>
  </div>`

  const tabs=all('#formulas [role=tab]')
  function select(tab){
    if(tab.id==='moreTab'&&!$('#worked').hasChildNodes())$('#worked').innerHTML=workedRun(c,r)
    for(const item of tabs){
      const active=item===tab
      item.setAttribute('aria-selected',String(active))
      item.tabIndex=active?0:-1
      document.getElementById(item.getAttribute('aria-controls')).hidden=!active
    }
  }
  for(const tab of tabs){
    tab.onclick=()=>select(tab)
    tab.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
      e.preventDefault()
      const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs[1]:tabs.find(other=>other!==tab)
      select(next)
      next.focus()
    }
  }
  select(showMore?tabs[1]:tabs[0])
}
