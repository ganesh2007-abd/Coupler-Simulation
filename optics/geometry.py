"""Two polished bent fibers, with projected overlap of their flat faces."""
from math import sqrt, radians, cos, sin

import numpy as np
from scipy.integrate import quad
from scipy.special import k0e, k1e
from scipy.spatial import ConvexHull


def footprint(diameter, core, depth, radius, length):
    if not 0 < depth <= (diameter-core)/2:
        raise ValueError("Polish depth must be positive and cannot cut the core.")
    r = radius*1000
    if r <= diameter:
        raise ValueError("Block radius must exceed the fiber diameter.")
    half = sqrt(2*r*depth-depth**2)
    if 2*half > length*1e6:
        raise ValueError("Polished length exceeds available fiber.")
    # Paraxial sections of the bent guide, sampled on both sides.
    x = np.linspace(-half, half, 161)
    cap = np.maximum(0, depth-x*x/(r+np.sqrt(r*r-x*x)))
    y = np.sqrt(cap*(diameter-cap))
    return (np.vstack((np.c_[x, y], np.c_[x, -y])),
            dict(span=2*half/1000, width=2*float(y.max()), residual=(diameter-core)/2-depth))


def polished(c):
    a, one = footprint(c["clad1"], c["core1"], c["depth1"], c["r1"], c["length1"])
    b, two = footprint(c["clad2"], c["core2"], c["depth2"], c["r2"], c["length2"])
    t = radians(c["angle"])
    b = b @ np.array([[cos(t), sin(t)], [-sin(t), cos(t)]]) + [0, c["offset"]]
    # Clip the convex faces by successive half planes.
    poly = a[ConvexHull(a).vertices]
    for dx, dy, const in ConvexHull(b).equations:
        d = poly @ [dx, dy] + const
        mask = d <= 1e-9
        if mask.all():
            continue
        if not mask.any():
            poly = []
            break
        cuts = []
        for i in range(len(poly)):
            if mask[i-1] != mask[i]:
                cuts.append(poly[i-1] + (poly[i]-poly[i-1])*d[i-1]/(d[i-1]-d[i]))
            if mask[i]:
                cuts.append(poly[i])
        poly = np.array(cuts)
    area = 0.
    if len(poly) >= 3:
        x, y = poly.T
        area = abs(x @ np.roll(y, 1)-y @ np.roll(x, 1))/2
    if area < 1e-8:
        raise ValueError("Polished faces do not overlap. Check alignment.")
    separation = (c["clad1"]+c["clad2"])/2-c["depth1"]-c["depth2"]+c["gap"]+c["film"]
    return dict(one=one, two=two, area=area, normal=separation)


def polished_phase(c, geometry, mode, *, record=False):
    """LP01 coupling integral in µm. See Uematsu et al. (2023), Eqs. 3–9.

    Finite cut lengths, angular mismatch and layer decay are approximations.
    The parallel, index-matched limit uses the published radial kernel.
    """
    k = 2000*np.pi/c["wave"]
    a = c["core1"]/2
    u2 = (k*a)**2*(c["ncore1"]**2-mode["neff"]**2)
    w = k*a*sqrt(max(0., mode["neff"]**2-c["nclad1"]**2))
    if w <= 0 or u2 <= 0:
        raise ValueError("Insufficient LP01 confinement for mode overlap.")
    prefactor = u2/(k*c["ncore1"]*a*a*mode["v"]**2*k1e(w)**2)
    theta = radians(c["angle"])
    # Project the phase mismatch onto an approximate Gaussian LP01 spot.
    v = mode["v"]
    spot = a*(.65+1.619/v**1.5+2.879/v**6)
    angular = -.5*(mode["beta"]*spot*sin(theta/2))**2
    layer = 0.
    for thickness, index in [(c["gap"],c["medium"]), (c["film"],c["adhesive"])]:
        decay = k*sqrt(max(0., mode["neff"]**2-index**2))
        layer += thickness*(w/a-decay)
    radius1, radius2 = 1000*c["r1"], 1000*c["r2"]
    limit = min(geometry[name]["span"] for name in ("one","two"))*500
    offset = c["offset"]

    def local(z):
        height = geometry["normal"]
        for radius in (radius1,radius2):
            height += z*z/(radius+sqrt(max(0.,radius*radius-z*z)))
        distance = sqrt(height**2+(z*(1-cos(theta)))**2+(offset+z*sin(theta))**2)
        arg = w*distance/a
        return prefactor*k0e(arg)*np.exp(2*w-arg+layer+angular)

    angle, _ = quad(local, -limit, limit, points=[0], epsabs=1e-11, epsrel=1e-7)
    if record:
        geometry["overlap"] = dict(u2=u2, w=w, spot=spot, angular=angular,
                                   layer=layer, limit=limit, centerKappa=local(0.))
    return angle
