"""Two polished bent fibers, with projected overlap of their flat faces."""
from math import sqrt, radians, cos, sin

import numpy as np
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
