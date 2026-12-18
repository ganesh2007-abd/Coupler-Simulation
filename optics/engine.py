"""Passive, two-forward-channel propagation and explicit power accounting."""
from math import pi

import numpy as np

from . import VERSION
from .config import config
from .geometry import polished, polished_phase
from .modes import lead, supermodes, silica


def loss(ratio):
    return float(-10*np.log10(ratio)) if ratio > 0 else None


def mw(value, unit):
    return {"mW": lambda: value, "W": lambda: value*1000,
            "dBm": lambda: 10**(value/10)}[unit]()


def envelope(c, z):
    profile = c["profile"]
    if profile == "Custom":
        samples = np.array([float(v) for v in c["custom"].split(",")])
        if not 2 <= len(samples) <= 101 or not np.all((samples >= 0) & (samples <= 1)):
            raise ValueError("Enter 2–101 comma-separated profile factors between 0 and 1.")
        return np.interp(z, np.linspace(0, c["join"], len(samples)), samples)
    if profile == "Uniform" or not c["transition"]:
        return np.ones_like(z)
    ramp = np.clip(np.minimum(z, c["join"]-z)/c["transition"], 0, 1)
    return ramp if profile == "Linear shoulders" else (1-np.cos(pi*ramp))/2


def transfer(c, peak, steps):
    """Exact unitary exponential of a traceless 2×2 Hamiltonian per midpoint."""
    edges = np.linspace(0, c["join"], steps+1)
    dz = c["join"]/steps
    k = peak*envelope(c, edges[1:]-dz/2)
    d = c["detune"]/2
    q = np.hypot(k, d)
    s = 1j*dz*np.sinc(q*dz/pi)
    diag = np.cos(q*dz) + s*d
    segments = np.array([[diag, s*k], [s*k, diag.conj()]]).transpose(2, 0, 1)
    mats = np.empty((steps+1, 2, 2), complex)
    mats[0] = np.eye(2)
    for j, seg in enumerate(segments):
        mats[j+1] = seg @ mats[j]
    return mats, edges, peak*envelope(c, edges)


def simulate(params=None, *, trace=True, steps=240):
    c = config({} if params is None else params)
    if not isinstance(steps, int) or not 1 <= steps <= 10000:
        raise ValueError("Use 1–10000 steps.")
    warnings = []
    if c["dispersion"] == "Silica shift":
        shift = silica(c["wave"])-silica(1550)
        for i in "12":
            c["ncore"+i] += shift
            c["nclad"+i] += shift
            if c["nclad"+i] < 1:
                raise ValueError("Invalid silica reference index.")
        if c["method"]=="fusion" and c["solver"]=="Waist modes" and c["nclad1"] <= c["medium"]:
            raise ValueError("Dispersed waist index must exceed the surrounding index.")
        warnings.append("Both indices use the same 20 °C fused silica shift from 1550 nm. Dopant dispersion is omitted.")
    leads = [lead(c["core"+i], c["ncore"+i], c["nclad"+i], c["wave"]) for i in "12"]
    if any(l["v"] >= 2.4048255577 for l in leads):
        warnings.append("Higher lead modes are possible (V ≥ 2.405). Only the fundamental pair is represented.")
    if any(c["ncore"+i]/c["nclad"+i] > 1.02 for i in "12"):
        warnings.append("Strong lead contrast limits the scalar LP approximation.")
    active = c["launch"]
    pin = np.array([0 if active=="B" else c["power1"], 0 if active=="A" else c["power2"]], float)
    total = pin.sum()
    if total <= 0:
        raise ValueError("Launch positive power on an active input.")
    fusion = c["method"] == "fusion"
    process_db = 0.
    if fusion:
        if c["solver"] == "Waist modes":
            mode = supermodes(c["waist"], c["pitch"], c["wave"], c["nclad1"], c["medium"], c["grid"])
            model = "Scalar waist modes · two-mode propagation"
            warnings.append("Two homogeneous glass lobes. Neglects residual cores, vector effects and higher waist modes.")
        else:
            mode = dict(kappa=c["kappa"])
            model = "Specified κ · two-mode propagation"
            warnings.append("Specified κ and Δβ remain fixed when dimensions or wavelength change.")
        if c["profile"] != "Uniform":
            warnings.append("Longitudinal κ profile is an assumed envelope. Transitions are not a thermal prediction.")
        geometry = dict(mode, integrated=float(np.trapezoid(envelope(c, np.linspace(0,c["join"],1001)),
                                                           dx=c["join"]/1000)))
        mats, z, local = transfer(c, mode["kappa"], steps)
        if trace and c["join"]*np.hypot(mode["kappa"], c["detune"]/2) > steps*pi/4:
            warnings.append("Axial sampling is coarse for this beat length. Refine steps before interpreting the trace.")
    else:
        geometry = polished(c)
        model = "Polished faces · specified forward transfer"
        if c["polishModel"] == "Mode overlap":
            phase = polished_phase(c, geometry, leads[0])
            geometry.update(phaseRad=phase, cross=100*np.sin(phase)**2)
            process_db = c["scatterRate"]*(c["roughness"]/1000)**2
            model = "Polished faces · LP01 mode overlap"
            warnings.append("Approximate weak-guidance overlap for nearly parallel matched fibers. Layer decay ignores multiple reflections.")
            if c["angle"] > 5:
                warnings.append("Large crossing angle outside the near-parallel model. Near-zero forward coupling does not exclude scattering or backward power.")
            if any(t and n>=leads[0]["neff"] for t,n in
                   [(c["gap"],c["medium"]), (c["film"],c["adhesive"])]):
                warnings.append("High-index layer has zero modeled evanescent decay. Leaky or film modes require a different solver.")
        elif c["curve"]:
            axis = c["curve"]["axis"]
            xp, total_gain, coupled_gain = np.array(c["curve"]["points"]).T
            trans = np.interp(c[axis],xp,total_gain)
            c["cross"] = min(100.,100*np.interp(c[axis],xp,coupled_gain)/trans)
            c["other"] = loss(trans)
            geometry.update(cross=c["cross"], other=c["other"])
            model = "Polished faces · empirical response curve"
            warnings.append(f"Interpolated in {axis} between supplied calibration samples. Reverse launch assumes symmetric transfer.")
        else:
            warnings.append("Cross transfer is a supplied power fraction, not predicted from the cut. Re-measure after geometry, wavelength or polarization changes.")
        if active == "Coherent":
            warnings.append("Coherent outputs assume a symmetric quadrature phase. Power-only measurements cannot establish phase.")
        if "phaseRad" in geometry:
            t, r = np.cos(phase), 1j*np.sin(phase)
        else:
            t, r = np.sqrt(1-c["cross"]/100), 1j*np.sqrt(c["cross"]/100)
        mats = np.array([np.eye(2), [[t, r],[r, t]]])
        z, local = None, None

    if not 0 <= process_db <= 100:
        raise ValueError("Process calibration must yield 0–100 dB of loss.")
    if process_db:
        geometry["processDb"] = process_db
    budget = {}
    # Centered join. Attenuation applies to unprocessed pigtails only.
    lengths = np.array([c["length1"], c["length2"]], float)
    lengths -= c["join"]/1000 if fusion else np.array([geometry["one"]["span"], geometry["two"]["span"]])/1000
    paths = {
        "Fiber attenuation": lengths*np.array([c["atten1"],c["atten2"]])/1000,
        "Connectors": np.array([c["connector1"], c["connector2"]]),
        "Bending": np.array([c["bend1"], c["bend2"]]),
    }

    # Retain the same per-channel debits for the diagram and the global
    # budget. A lead's loss is known in aggregate, not at a particular z.
    stages = {}

    def debit(stage, name, power, factor):
        removed = power * (1-factor)
        budget[name] = budget.get(name, 0.) + float(removed.sum())
        if trace:
            stages.setdefault(stage, {})[name] = removed.tolist()

    def pigtail(p, stage):
        gains = np.ones(2)
        for name, db in paths.items():
            trans = 10**(-db/20)  # half the full fiber's dB each side
            debit(stage, name, p, trans)
            gains *= trans
            p = p*trans
        return p, gains

    entry, before = pigtail(pin, "input")
    field = np.sqrt(entry).astype(complex)
    field[1] *= np.exp(1j*np.deg2rad(c["phase"]))
    if active == "Incoherent":
        guided = abs(mats)**2 @ entry
    else:
        guided = abs(mats @ field)**2
    output = guided[-1].copy()
    gain = 1.
    factors = [("Reflection", 1-c["reflection"]/100),
                         ("Radiation", 10**(-c["radiation"]/10)),
                         ("Absorption", 10**(-c["absorption"]/10)),
               ("Other joint loss", 10**(-c["other"]/10))]
    if process_db:
        factors.append(("Process loss" if fusion else "Surface scattering", 10**(-process_db/10)))
    for name, factor in factors:
        debit("joint", name, output, factor)
        output *= factor
        gain *= factor
    exit_power = output.copy()
    output, after = pigtail(output, "output")
    matrix = np.sqrt(after[:,None]*gain*before) * mats[-1]
    useful = output.sum()
    if useful > total*(1+1e-10):
        raise ArithmeticError("Passivity check failed.")
    result = dict(version=VERSION, model=model, warnings=warnings, leads=leads, geometry=geometry,
                  indices=[[c["ncore"+i],c["nclad"+i]] for i in "12"],
                  input=total, outputs=output.tolist(), efficiency=100*useful/total,
                  split=100*output[0]/useful if useful else None, excess=loss(useful/total),
                  insertion=[loss(x/total) for x in output] if np.count_nonzero(pin)==1 else None,
                  imbalance=loss(min(output)/max(output)) if useful else None,
                  budget=budget, residual=total-useful-sum(budget.values()),
                  matrixReal=matrix.real.tolist(), matrixImag=matrix.imag.tolist(),
                  transmission=(abs(matrix)**2).tolist(), steps=steps if fusion else None)
    if trace:
        result["flow"] = dict(launch=pin.tolist(), entry=entry.tolist(),
                              mixed=guided[-1].tolist(), exit=exit_power.tolist(),
                              losses=stages)
        if fusion:
            result["trace"] = np.column_stack([z, guided, local]).tolist()
    return result
