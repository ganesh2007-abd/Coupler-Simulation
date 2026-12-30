# Optical model and limitations

New runs use [automatic manufacturing loss estimates](AUTOMATIC_LOSSES.md). Select Manual to disable these extra terms.

## Conventions

`optics/config.py` defines canonical units, allowed ranges and example values. Input limits protect the solver and are not manufacturing specifications. Wavelength is vacuum wavelength in nm. Transverse dimensions are µm, lead lengths m, axial lengths mm, powers mW, phase angles degrees and propagation mismatch rad/mm. The unit controls convert before calculation. One mW is 0 dBm. Glass geometry, axial profile and loss allowances are independent inputs unless constrained explicitly.

A 1×2 means input A active and B terminated without feedback. For 2×2, A follows fiber 1 and B follows fiber 2. “Through” means the output on the excited fiber. The normalized ratio is always ordered output 1 then output 2. A single Jones component is assumed. The polarization label records lab conditions. No returning waves are propagated.

## Leads and materials · optics/modes.py

For each circular step-index lead, use radius a = core diameter/2, k = 2π/λ in µm⁻¹ and NA = √(ncore² − nclad²). V = ka NA. Solve

    u J₁(u)/J₀(u) = w K₁(w)/K₀(w)
    w² = V² − u²
    β = √[(k ncore)² − (u/a)²],  neff = β/k

The first root below min(V, 2.40482556) is bracketed using Brent's method. The K ratio uses exponentially scaled functions. This is the scalar LP01 approximation. Below V = 0.45 the root is too close to the endpoint for the chosen numerical bracket. At V ≥ 2.405 additional modes may propagate. The software warns but still models only a fundamental pair. Strong guidance, graded-index, arbitrary multimode launch and polarization-dependent loss need other solvers. Lead β is diagnostic. It does not represent detuning in a thermally modified waist.

Fixed indices apply at all swept wavelengths. Optional **Silica shift** adds nSiO₂(λ) − nSiO₂(1550 nm) to both supplied 1550 nm indices. The 20 °C Sellmeier coefficients in `silica()` describe fused silica. Using the same shift for the doped core assumes constant index contrast. Attenuation, external index, explicit Δβ and loss factors do not automatically disperse.

## Fusion · optics/modes.py and optics/engine.py

The active region is represented by a pair of identical, overlapping circular lobes of homogeneous glass with index equal to that of the cladding. The surrounding medium has lower index. Pitch is the separation of lobe centers. Pitch ≤ diameter ensures touching or overlap. The waist diameter is that of one lobe, not the complete fused width. This geometry approximates cladding-guided operation at a reduced waist. It does not preserve a draw-volume constraint or resolve residual cores or stress. For unequal or characterized devices choose **Specified κ** and supply the local coupling and mismatch from external data. A shape change in that mode does not recalculate κ.

The scalar solver uses a 5-point finite-difference discretization for

    [−∇² + k²(nglass² − n(x,y)²)] ψ = (k² nglass² − β²) ψ

Cell-centered square cells have width h = radius/grid. At the symmetry planes, ghost cells impose even parity in y and either even or odd in x. At the outer box the field vanishes. Padding is max(0.55 radius, 4/(k√(nglass² − noutside²))). A 4×4 subcell quadrature averages boundary permittivity. Each sector uses a sparse shift-invert eigensolve for the lowest eigenvalue (relative tolerance 10⁻¹⁰). Unguided pairs are rejected. Grid options are 20, 32 and 48 cells per radius. The domain and even/odd indices are saved.

For the symmetric reference section κ₀ = (βeven − βodd)/2, converted from µm⁻¹ to rad/mm. The matched uniform power beat length is π/κ₀. Complete transfer first occurs at π/(2κ₀). The solver **assumes** adiabatic excitation and projection of one even/odd pair. High glass-to-air contrast, a nearly touching neck, nonadiabatic sections or additional guided modes can invalidate this reduction even when the grid has converged. The calculated κ is sensitive to profile errors. Benchmark against a measured length series before designing to a ratio.

Join length L includes the two optional shoulders. For h(z) = min(1,z/s,(L−z)/s) and shoulder length s, the linear envelope uses h and the cosine envelope uses (1−cos πh)/2. Uniform uses 1. Custom samples, comma separated in [0,1], are equally spaced over the join with linear interpolation. These represent κ(z)/κ₀, not radius or temperature. The reported effective length integrates this envelope by the trapezoid rule. The drawing exaggerates the transitions.

For differential mismatch Δβ and d = Δβ/2, omit common phase and take the exact local matrix exponential at each midpoint:

    H = [[ d, κ(z)], [κ(z), −d]]
    q = √(κ(z)²+d²)
    U = I cos(q Δz) + i H Δz sinc(q Δz/π)

Here sinc(x) = sin(πx)/(πx). Multiply segments in propagation order. The browser uses 240 steps. The Python API accepts 1–10,000. In uniform media, launched A couples fraction κ² sin²(qL)/q². At q = 0 use the identity. A constant mismatch perturbation is supplied independently and is not derived from the lead indices.

### Dimensioned tapers and process terms

**Exponential taper** takes the full end-to-end length L and shoulder length S. For distance z measured from the nearest end, diameter is Dwaist × (Dclad/Dwaist)^(1−z/S) up to S. The remaining uniform waist spans L − 2S. Each local spacing scales with diameter. The scalar mode solver samples 33 transverse sections per symmetric profile. The program integrates a monotone piecewise cubic interpolant of κ over each axial interval. For Δβ = 0 this preserves the interpolated total phase independent of axial step count. With detuning, repeat with finer axial steps. This model neglects core recovery on thick shoulders, radiation into other modes, variable fusion fraction and asymmetric taper deformation.

**Hot-zone taper** estimates diameter as Dclad × exp(−P/(2H)) with constant heated length H, elongation P, S = P/2 and L = H + P. This idealization follows [constant-zone taper theory](https://dcc.ligo.org/public/0029/T980086/000/T980086-00.pdf). The entered pitch ratio sets the degree of fusion. P is the entered pull if positive, otherwise the separation rate times duration. Duration should then describe the pulling interval. Prefer measured dimensions when available.

**Process calibration** is optional. With speed difference Δv and furnace temperature difference ΔT relative to calibration, multiply κ by 1 + (speedGain Δv + heatGain ΔT)/100. Add processLoss + speedLoss Δv + heatLoss ΔT in dB once at the joint. Enter coefficients only over a measured range. Negative loss or a negative scale is rejected. The default coefficients are zero. Ambient temperature applies a separate linear glass-index shift of thermo × 10⁻⁶ × (temperature − 20) to both indices. No thermal fields, viscosity or cooling dynamics are solved. Cooling rate remains a record. Keep duplicate contributions out of other loss fields.

## Side-polishing · optics/geometry.py and optics/studies.py

r1 and r2 refer to longitudinal guide curvature on polishing blocks. Depth d is removed from a cladding of radius R. Residual cladding is R − a − d and must be nonnegative. The bent-axis approximation uses local cap depth

    D(x) = d − r + √(r² − x²)
    |x| ≤ √(2rd − d²)
    face half-width = √(D(2R − D))

This neglects section tilt and requires r much larger than R. Each projected convex footprint uses 161 axial samples and is clipped against the rotated and translated partner. Angle is measured between projected axes, offset along the first fiber's transverse direction. Projected overlap (µm²) is not necessarily physical contact. Normal spacing is the sum of the two center-to-face distances, gap and adhesive thickness. It is not the 3D minimum separation of displaced bent axes. No strain deformation or refractive boundary field is computed.

### Mode overlap

For identical weakly guiding leads the parallel model uses [Uematsu et al., Eqs. 3–9](https://doi.org/10.1109/JPHOT.2023.3293657). With the LP01 parameters above, κ(z) = u² K₀(w h(z)/a) / [k ncore a² V² K₁(w)²]. Here h(z) is the distance between core centers including both bend sags, the residual claddings and surface spacing. Integrate over the shorter polished chord in µm. The signed phase φ gives amplitudes cos φ and i sin φ.

Our additional approximations use equal axial coordinates on each guide and the entered offset. The angle factor exp[−(β spot sin(θ/2))²/2] estimates phase mismatch with a Gaussian spot radius a(0.65 + 1.619/V^1.5 + 2.879/V^6). For each gap or film thickness t the correction is exp[(w/a − q)t], where q = k √max(0, neff² − nlayer²). This reduces to unity for matched cladding. Multiple reflections, leaky modes and high-index guidance are omitted. A 90° junction is far outside the parallel approximation. Use direct measurements for the + geometry. RMS roughness in µm squared times a calibrated scattering coefficient gives additional dB.

### Supplied and measured transfer

The forward surrogate for supplied cross fraction f is

    U = [[√(1−f), i√f], [i√f, √(1−f)]]

This parameterizes an assumed passive symmetric mixer with quadrature phase. It is a scenario until characterized. In particular, a power-only A measurement does not establish B response or complex phase. For quantitative work use the measured launch and polarization. No parallel interaction law is applied at an intersection. A calibrated one-dimensional response can replace f and aggregate residual loss inside measured bounds. See [Lab workflow](LAB.md). With supplied transfer the cross fraction stays fixed. In Automatic mode cut geometry also affects scattering, bend loss and film absorption.

## Power budget · optics/engine.py

The join is centered in each specified total length. Remove L or the corresponding polish span from each length. On each side apply half the full pigtail attenuation in dB plus half the specified full-fiber connector and bending allowances. Power transmission for loss A dB is 10^(−A/10). Coherent input B phase is relative to A at the join. The launch vector uses square roots of the powers after input losses. Coherent propagation uses |U E|² and incoherent propagation uses |U|² P. Port transmission includes both pigtails and common losses. The complex forward matrix omits independent external lead phases. It is not a four-port scattering matrix.

After mixing, remove the specified reflection fraction, then apply radiation, absorption, other joint loss, calibrated terms and automatic joint estimates in sequence before the exit leads. Mated ends add a physical connector loss to each lead. Each reported mW debit is the power decrement at that stage. Reflection represents power leaving the forward pair at the join. Its return destination and return-path losses are unknown. No return loss, isolation or directivity is inferred.

| Entry | What to supply |
|---|---|
| Fiber attenuation | Measured dB/km at wavelength. Includes ordinary absorption and Rayleigh scattering if already in the specification. |
| Macrobending | Enter each lead's bend radius at its fiber axis and number of full turns. The ideal step-index LP01 estimate uses the lead's wavelength, diameter and refractive indices. The bent length is 2πRN and the bend loss is (10/ln 10)γ times that length. γ follows the Sakai-Kimura approximation with the calculated cladding power fraction; see [OptiFiber's documented equation](https://optiwave.com/wp-content/uploads/2014/08/fiber-cad.pdf#page=65). This is an uncoated, smooth-bend estimate, not a universal bend-loss specification. |
| Connectors, additional bending | Optional measured full-length allowances per fiber in dB. Additional bending is added to the calculated macrobend term, so avoid counting it twice. |
| Reflection | Known aggregate fraction, in percent. Zero means omitted. |
| Radiation, absorption | Additional joint terms in dB if separately characterized. |
| Other joint loss | Residual measured insertion penalty after all other terms, not an extra copy of total excess loss. |

Automatic estimates cover surface roughness, film absorption, end alignment, mode mismatch and taper leakage. Defects, stress and recapture of stripped modes remain unresolved. The macrobend approximation omits coating, stress, trench-assisted profiles and microbends. [ITU-T G.657](https://www.itu.int/epublications/publication/itu-t-g-657-2024-08-characteristics-of-a-bending-loss-insensitive-single-mode-optical-fibre-and-cable) states that no generally applicable bend-loss model describes all fibers from bend radius alone. Compare the calculated bend penalty with manufacturer data at the same radius, turns and wavelength. Capture unresolved loss once through measurements. In Automatic mode a calibrated scatter slope replaces the two roughness terms.

For launched power P and useful outputs A,B, split = 100 A/(A+B), efficiency = 100(A+B)/P, excess loss = −10 log₁₀((A+B)/P), IL = −10 log₁₀(Pout/P) for one excited input, imbalance = 10 log₁₀(max(A,B)/min(A,B)). Undefined or nonfinite log results use null in JSON. Residual = P − A − B − sum of debits. Floating-point residuals test arithmetic consistency only.

## Light playback · web/playback.js

The diagram animates a slowed schematic of the steady-state solution. Brightness scales with the square root of the guided power fraction for visibility. Colors identify channels, not wavelengths. Playback speed, pulse spacing and the apparent travel time through each region have no physical time calibration. No transient electromagnetic field is computed.

In the taper, the bright pulse follows the sampled numerical trace with linear interpolation. At the exit it switches to the values after the joint debits. A polished crossing switches directly between entry and exit values. Lead readouts interpolate between the two boundary powers for display. They do not determine where individual connector or bending losses occur.

The JSON result's `flow` records the launch, entry to the join, mixed power, and exit after joint loss, in mW per fiber. Regional amounts in the callouts sum the same per-fiber debits used for the loss budget. The highlighted region has the largest absolute power removed. The source listed is its largest individual contribution. Rings are schematic anchors for these regional sums, not defect coordinates or measured loss densities. A lossless split shows no markers.

The joint view expands the active length to fill the diagram. Channel separation is exaggerated for legibility. In fusion, the shaded width is proportional to local power divided by total launched power. The local transfer readout uses the change in fiber 2 power divided by the segment length in mm. Positive means net transfer from 1 to 2. Arrow direction uses a centered difference and opacity shows relative magnitude. Motion along the arrows illustrates direction only. When the engine warns about coarse axial sampling, directional estimates are suppressed. The dashed exit marker shows the lumped joint loss applied after mixing. For a polished contact, only the net difference between fiber 2's mixed and entry power is shown, in mW. There is no inferred spatial profile. Neither view resolves local radiation or a microscopic field distribution.

### 3D inspection · web/joint-mesh.js and web/joint-scene.js

An orthographic camera projects the glass surfaces, core paths, animated power samples and loss anchors in the same coordinate frame. In a fused waist the center spacing divided by lobe diameter follows the specified pitch-to-diameter ratio. The drawing clips overlapping circular arcs at their symmetry plane, adds schematic shoulders outside the active length and marks the lumped loss at the exit. The colored core rods identify channels only. No residual core trajectory is solved, and light drawn on these rods represents power in the two-channel basis.

For a side-polished joint each cross section is clipped by the plane at the specified removal depth minus the local bend sag. The ends of the remaining arc form the flat face. The opposing planes are separated by the gap plus film thickness. Fiber 2 uses the specified crossing angle. Axial extents are compressed separately, fine cores enlarged for legibility and large transverse offsets limited to keep the contact visible. Use the numerical geometry report for dimensions. A single animated handoff shows the sign of net exchange before joint loss. Neither the graphic nor its spread-apart mode computes a ray path through an adhesive or air gap.

The camera, layer visibility and exploded spacing are display settings. They do not alter the specimen configuration, transfer matrix, trace, loss budget or saved simulation data.

### Manufacturing animation

Each chapter lasts four seconds at normal playback speed. The timeline in `web/process-model.js` interpolates display geometry between poses. Pausing, changing speed and rotating the camera leave the optical simulation unchanged.

For side polishing, r₁ and r₂ are longitudinal support radii in mm. The cut depths are independent inputs in µm. At each pose the model clips the bent cladding at the current removal depth and uses the circular chord formula above for the face length. It rotates the second fiber to the selected angle (90° gives a +), then brings the two faces to their configured gap plus film thickness. The final camera looks down on the crossing.

For fusion the grips move symmetrically. The heater color indicates a stage in the animation. The specified joining length, lobe diameter and pitch describe the target waist. The display compresses axial distances, enlarges fine features and exaggerates taper thickness using square-root scaling. It preserves the target pitch-to-diameter ratio at the waist. Temperature, glass flow, tension, material removal rates and actual process times are outside the model. The illustrated tools and motion cannot serve as machine settings or a manufacturing specification.

### Optical estimates during manufacturing

The animation samples a sequence of assumed steady states. `web/process-optics.js` uses the configured launch, phase, lead gains and finished solution. The moving packets are slowed visual cues. Brightness is scaled for visibility. The final response includes enabled process corrections. Playback does not solve transient heating.

* For fusion, the **Fuse** step advances through the first 20% of the calculated axial power trace. **Stretch** advances through the remaining 80%. This illustrative length schedule holds the final coupling profile and detuning fixed. The current mixing powers are linearly interpolated at the end of that prefix. The prefix is mapped onto the visible waist. Under-resolved traces suppress intermediate readings.
* For polished fibers, let j be the normalized eased progress of **Join**. Transfer stays zero through the first half. During the final approach the fraction f = max(0, 2j − 1)² scales the supplied or calibrated final cross power fraction. For mode overlap f scales the signed coupling phase instead. Coherent launch uses the same quadrature convention as the finished model. The animation uses only the endpoint of any calibration curve. The approach schedule is illustrative and does not predict coupling versus physical gap.
* For either method, f denotes the fraction of the final interaction reached so far. The animation scales the reflection fraction and each modeled joint loss in dB by f, then applies the output lead gains. Both lead allowances stay fixed throughout. The red marker reports total joint power removed at the exit of the modeled interaction. Its position is an accounting convention. Excess loss includes both leads and the joint.

The small curves use normalized stage progress on the horizontal axis and independent vertical scales. For two powered inputs the signed exchange is 100 × (fiber 2 power after mixing − fiber 2 entry power) / total input. For a single input the coupling percentage uses opposite-channel power before joint loss divided by power entering the joint. The output split uses external powers after all losses. The end of either sequence uses the solver results directly.

## Verification

See `tests/test_engine.py` and `tests/test_studies.py`. In Manual mode the ideal κL = π/4, lossless A launch gives 0.5 mW per output for 1 mW launched, 3.0103 dB IL and 0 dB excess loss. Opposite quadrature phases on balanced inputs route light to opposite ports. Tests also cover detuning, custom envelopes, invalid geometry, grid refinement, fixed random seeds, gain rejection and held-out interpolation. At 1550 nm, 20 µm lobe diameter, 16 µm pitch, nglass = 1.444 and air, the numerical κ is approximately 0.765 rad/mm on the 20-cell grid and 0.767 rad/mm at higher resolution. Compare output powers as well as κ because small phase errors accumulate with length. This single mesh check does not establish general convergence, domain independence or agreement with hardware. No experimental error bars are available.
