"""Approximate excess losses from measured geometry. Internal lengths are µm."""
from functools import lru_cache
from math import asin, atan, cos, degrees, hypot, log, log10, pi, radians, sin, sqrt

import numpy as np
from scipy.linalg import eigh_tridiagonal
from scipy.special import erfc, j0, j1, k0e, k1e

from .losses import macrobend
from .modes import lead

DB = 10/log(10)


def spot(c, i, mode):
    v = mode["v"]
    return c["core"+i]/2*(.65 + 1.619/v**1.5 + 2.879/v**6)


def termination(c, i, mode):
    """One identical mated pair at each end, two uncoated faces for an air gap."""
    w = spot(c, i, mode)
    b = c["matingMfd"]/2 or w
    gap = c["endGap"]
    n = mode["neff"]
    k = 2000*pi/c["wave"]
    width = w*w + b*b
    mismatch = -2*log(min(1., 2*w*b/width))
    lateral = 2*c["endOffset"]**2/width
    angular = (k*n*w*b*sin(radians(c["endTilt"])))**2/(2*width)
    divergence = log(1+(2*gap/(k*width))**2)
    reflection = -2*log(1-((n-1)/(n+1))**2) if gap else 0.
    return {"Mode mismatch": DB*mismatch, "End alignment": DB*(lateral+angular),
            "Gap diffraction": DB*divergence, "End reflection": DB*reflection}


@lru_cache(maxsize=256)
def radial_steps(core, clad, nc, ng, wave, waist, cells=192, slices=192):
    """LP01 ↔ LP02 in an isolated scaling cylinder with a hard outer wall.

    Solve the scalar radial operator on unit radius, using cell mass x dx.
    Eigenvectors represent sqrt(x) * field. Include the dilation derivative
    because equal grid indices move in physical space along the taper.
    """
    x = (np.arange(cells)+.5)/cells
    diagonal = np.full(cells, -2.*cells**2)
    diagonal[-1] -= cells**2/x[-1]
    off = np.arange(1,cells)*cells/np.sqrt(x[1:]*x[:-1])
    fraction = np.clip((core/clad-x)*cells+.5, 0., 1.)
    k = 2000*pi/wave
    potential = k*k*(ng*ng+(nc*nc-ng*ng)*fraction)
    dt = log(waist/clad)/slices
    previous = None
    steps = []
    for j in range(slices+1):
        radius = clad/2*np.exp(j*dt)
        values, basis = eigh_tridiagonal(diagonal/radius**2+potential, off/radius**2,
                                          select="i", select_range=(cells-2,cells-1))
        if values[0] <= 0:
            return None
        basis *= np.where(basis[0] < 0, -1., 1.)
        difference = sqrt(values[1])-sqrt(values[0])
        if previous is not None:
            first = (previous[:,1]+basis[:,1])/2
            second = (previous[:,0]+basis[:,0])/2
            rotation = second @ (basis[:,1]-previous[:,1]-dt*(x*np.gradient(first)*cells+.5*first))
            steps.append((float(rotation), (difference+old_difference)/2))
        previous, old_difference = basis, difference
    return steps


def taper(c, i, length):
    if not c["join"] or not length or c["waist"] == c["clad"+i]:
        return 0.
    steps = radial_steps(c["core"+i], c["clad"+i], c["ncore"+i], c["nclad"+i],
                         c["wave"], c["waist"])
    if steps is None:
        return None
    # Exponential diameter profile. Exact unitary two-mode step per slice.
    a, b = 1., 0.
    for rotation, gap in steps:
        phase = gap*length*1000/(2*len(steps))
        q = hypot(rotation, phase)
        sinc = sin(q)/q if q else 1.
        d, u = complex(cos(q), phase*sinc), rotation*sinc
        a, b = d*a+u*b, -u*a+d.conjugate()*b
    # Strip higher modes at the waist and output, without coherent recapture.
    return -20*log10(max(1e-15, min(1., abs(a)**2)))


def scattering(k, beta, glass, sigma, lc, first, second):
    """Scalar boundary perturbation with exponential height covariance."""
    angles = np.linspace(0, pi, 513)
    def spectrum(q):
        return 2*sigma**2*lc/(1+(q*lc)**2)
    angular = 2*np.trapezoid(spectrum(beta-k*glass*np.cos(angles)), angles)
    scatter = k**4/(8*pi*beta)*angular*first
    back = (k*k/(2*beta))**2*spectrum(2*beta)*second
    return {"Surface scattering": float(DB*scatter), "Guided backscatter": float(DB*back)}


def waist_surface(c, i, length):
    """Equivalent slab estimate from the integrated LP01 boundary intensity."""
    glass, outside = c["nclad"+i], c["medium"]
    if outside >= glass:
        raise ValueError("Waist roughness needs a lower-index surrounding medium.")
    mode = lead(c["waist"],glass,outside,c["wave"])
    k, radius = 2000*pi/c["wave"], c["waist"]/2
    u = radius*k*sqrt(max(0.,glass**2-mode["neff"]**2))
    w = radius*k*sqrt(max(0.,mode["neff"]**2-outside**2))
    if not w:
        raise ValueError("Unresolved waist field for the surface estimate.")
    density = 2/(radius*((j1(u)/j0(u))**2+(k1e(w)/k0e(w))**2))
    first = (glass**2-outside**2)**2*length*1000*density
    return scattering(k, mode["beta"], glass, c["waistRms"]/1000, c["correlation"],
                      first, first*density)


def polish(c, i, mode, face):
    """First-order rough boundary estimate using a local scalar slab slice."""
    j = "2" if i == "1" else "1"
    radius = c["r"+i]*1000
    half = face["span"]*500
    arc = 2*asin(half/radius)
    bent = macrobend(c["core"+i], c["ncore"+i], c["nclad"+i], c["wave"],
                     mode["neff"], c["r"+i], arc/(2*pi))["lossDb"]
    w = spot(c, i, mode)
    k = 2000*pi/c["wave"]
    beta = mode["beta"]
    glass = c["nclad"+i]
    sigma = c["roughness"]/1000
    lc = c["correlation"]
    # Optical intensity integrated along the transverse tangent, per µm.
    z = np.linspace(-half,half,3201)
    height = c["core"+i]/2+face["residual"]+z*z/(radius+np.sqrt(radius**2-z*z))
    density = sqrt(2/pi)/w*np.exp(-2*(height/w)**2)
    # Test whether the opposite cut covers the centerline of this face.
    theta = radians(c["angle"])
    x, y = ((z*cos(theta)-c["offset"]*sin(theta), -z*sin(theta)-c["offset"]*cos(theta))
            if i=="1" else (z*cos(theta), z*sin(theta)+c["offset"]))
    r = c["r"+j]*1000
    cap = c["depth"+j]-x*x/(r+np.sqrt(np.maximum(0,r*r-x*x)))
    width = np.sqrt(np.maximum(0, cap*(c["clad"+j]-cap)))
    blur = hypot(w*cos(theta)/2, (z[1]-z[0])/sqrt(12))
    covered = .5*(erfc((y-width)/(sqrt(2)*blur))-erfc((y+width)/(sqrt(2)*blur)))
    adjacent = c["medium"] if c["gap"] else c["adhesive"] if c["film"] else c["nclad"+j]
    contrast = covered*(glass**2-adjacent**2)**2+(1-covered)*(glass**2-c["medium"]**2)**2
    surface = scattering(k,beta,glass,sigma,lc,np.trapezoid(contrast*density,z),
                         np.trapezoid(contrast*density**2,z))
    tail = lambda y: .5*erfc(sqrt(2)*y/w)
    thickness = tail(height+c["gap"])-tail(height+c["gap"]+c["film"])
    absorption = 2*k*c["filmExtinction"]*np.trapezoid(covered*thickness,z)
    return {"Block curvature": bent, **surface, "Film absorption": DB*absorption}


def estimate(c, leads, geometry, warnings):
    """Paired connector dB per channel and a shared joint dB per mechanism."""
    paths, joint, details = {}, {}, {}
    if c["lossMode"] != "Automatic":
        return paths, joint, details
    if c["ends"] == "Mated ends":
        for index, mode in enumerate(leads):
            for name, value in termination(c, str(index+1), mode).items():
                paths.setdefault(name,[0.,0.])[index] = 2*value
        warnings.append("One mated pair at each end. Gaussian alignment and gap terms assume small errors.")
    if c["method"] == "fusion":
        length = c["transition"] if c["profile"] in ("Exponential taper","Hot-zone taper") else c["shoulder"]
        details["shoulderMm"] = length
        details["halfAngleDeg"] = degrees(atan((c["clad1"]-c["waist"])/(2000*length))) if length else None
        losses = [taper(c,i,length) for i in "12"]
        if None in losses:
            warnings.append("Second radial mode unresolved. Taper leakage omitted for this waist.")
        else:
            joint["Taper mode leakage"] = sum(losses)/2
        spans = [c["join"]]*2
        if c["waistRms"]:
            uniform = c["join"]-(2*length if c["profile"].endswith("taper") else 0)
            for i in "12":
                for name, value in waist_surface(c,i,uniform).items():
                    joint[name] = joint.get(name,0.)+value/2
            warnings.append("Waist scattering uses an isolated cylindrical mode on the uniform span only.")
        warnings.append("Estimated taper loss uses isolated circular lobes, two radial modes and no recapture. Verify against measured transmission.")
        if not length:
            warnings.append("No shoulder dimension supplied. Taper leakage omitted.")
    else:
        spans = []
        for i, mode, key in zip("12",leads,("one","two")):
            spans.append(geometry[key]["span"])
            for name, value in polish(c,i,mode,geometry[key]).items():
                if c["scatterRate"] and name in ("Surface scattering","Guided backscatter"):
                    continue
                joint[name] = joint.get(name,0.)+float(value)/2
        warnings.append("Estimated polish loss averages two faces. Weak roughness, Gaussian field and intact-fiber bend approximations. Check against meter readings.")
        if c["roughness"]*2*pi/c["wave"] > .3 or sum(joint.values())>1:
            warnings.append("Large perturbation. First-order surface and curvature estimates may be unreliable.")
    joint["Joint material"] = sum(c["atten"+i]*s for i,s in zip("12",spans))/2e6
    joint["Added absorption"] = DB*4*pi*c["jointExtinction"]*sum(spans)*5e5/c["wave"]
    if any(not np.isfinite(v) or v<0 for v in joint.values()) or sum(joint.values())>100:
        raise ValueError("Automatic joint loss outside 0–100 dB. Check dimensions and material extinction.")
    return paths, joint, details
