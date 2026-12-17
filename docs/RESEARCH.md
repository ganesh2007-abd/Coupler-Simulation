# Design basis and scope

The two fixtures need different models. All starting values are examples. No specimens or workshop records were used. This repository makes no claim about novelty, supply chains, or patentability.

## Evidence and design decisions

* I. H. Malitson (1965), [Interspecimen Comparison of the Refractive Index of Fused Silica](https://opg.optica.org/josa/abstract.cfm?uri=josa-55-10-1205). The 20 °C fused-silica Sellmeier relation in optics/modes.py is used within the measured spectral interval. The constant dopant offset in the optional dispersion model is an additional approximation.

* H. Chang and T.-H. Lin (1992), [Modeling of fused tapered optical fiber couplers through more rigorous modal analysis](https://doi.org/10.1364/OFC.1992.FA7). In a symmetric fused biconical taper (FBT), the reduced glass boundary can guide the field. Use κ = (βeven − βodd)/2 and integrate along the interaction. The scalar eigenproblem in optics/modes.py is our approximation, not a reproduction of their solver. Use measured supermode data where available.
* [Analytic expressions for guided modes of a step-index fiber](https://jayggg.github.io/fibermode/1_1_stepindex_exact.html), Computing Optical Fiber Modes (online technical notes, date not established). The scalar Helmholtz spectrum, LP01 characteristic equation and first higher-mode cutoff apply to circular step-index leads. They do not establish single-mode behavior in the fused region.
* O. Parriaux, S. Gidon and A. A. Kuznetsov (1981), [Distributed coupling on polished single-mode optical fibers](https://doi.org/10.1364/AO.20.002420). Evidence for side polishing and distributed interactions. A right-angle intersection lacks the translation symmetry of an aligned pair.
* [Complete Polarization Control for a Nanofiber Waveguide Using Directional Coupling](https://doi.org/10.1103/PhysRevApplied.11.064041), Physical Review Applied 11 (2019). Crossed nanofibers illustrate direction and polarization sensitivity. Those data cannot be transferred to polished standard fibers. We use an empirical forward port model with a separate geometry calculation, never extrapolate a parallel coupling length to 90 degrees, and require a reference measurement for predictive use.
* IEC (2023), [IEC 61300-3-4, Attenuation](https://webstore.iec.ch/en/publication/68498). Background for reference-power measurement. Our ratios are calculations, not a standards-compliant test protocol.

## Geometry convention to confirm with the lab

L is the length of the optically active join, not total fiber length or furnace length. For a polished pair, r1 and r2 are independently adjustable longitudinal curvature radii of the fibers on polishing blocks. A plane removes a cap from each curved fiber. This is a working interpretation, not a recovered dimension. If a radius refers instead to a cutter, a transverse arc or a remaining radius, replace the footprint function before using the dimensions. Confirm these definitions with a dimensioned cross section, including residual cladding, adhesive and angle. Record core and cladding **diameters** separately with units. Do not infer them from unclear numeric markings.

A furnace and pull recipe alone do not determine final cross section. Measure the waist, axial profile and separation. Thermal prediction requires viscosity, heat flow, tension and draw calibration. For strong scattering at an intersection a future 3D vector FEM or FDTD calculation should excite each local guided input, project onto all forward and backward port modes and check boundary/mesh convergence. A one-way paraxial BPM cannot represent both orthogonal propagation axes reliably. Keep long leads outside that domain. Multimode and graded-index extensions require launch distributions and mode-resolved matrices.

## Architecture and verification plan

Use a local Python service with NumPy and SciPy (BSD-licensed packages, see installed distributions for bundled notices) and a browser interface. Keep the optics package independent of HTTP. The model inputs use explicit engineering units. Verify with analytical limits, grid refinement, passive energy balance, held-out measurement workflows and browser tests. Store lab data outside version control.
