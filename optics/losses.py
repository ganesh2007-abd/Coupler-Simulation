"""Ideal step-index LP01 macrobend estimate for unprocessed leads."""
from math import exp, log, pi, sqrt

from scipy.integrate import quad
from scipy.special import j0, k0e, k1e


def macrobend(core_um, ncore, nclad, wavelength_nm, neff, radius_mm, turns):
    """Return dB for N full turns using the Sakai-Kimura LP01 approximation.

    The radius is that of the fiber axis. Coatings, stress, trenches, and
    microbends are outside this ideal step-index model.
    """
    if not radius_mm or not turns:
        return dict(lossDb=0., gamma=0., cladFraction=0., bentLengthMm=0.)
    a = core_um / 2
    k = 2000*pi/wavelength_nm
    beta = k*neff
    v = k*a*sqrt(ncore*ncore-nclad*nclad)
    u = a*sqrt(max(0., (k*ncore)**2-beta**2))
    w = a*sqrt(max(0., beta**2-(k*nclad)**2))
    delta = (ncore*ncore-nclad*nclad)/(2*ncore*ncore)
    if w <= 0 or u <= 0:
        return dict(lossDb=0., gamma=0., cladFraction=0., bentLengthMm=0.)
    # Divide both radial integrals by a². Continuous LP01 field at r=a.
    inside = quad(lambda t: (j0(u*t)/j0(u))**2*t, 0, 1)[0]
    outside = quad(lambda t: (exp(-w*(t-1))*k0e(w*t)/k0e(w))**2*t, 1, 1+30./w)[0]
    clad_fraction = outside/(inside+outside)
    radius_um = radius_mm*1000
    denominator = k1e(w)**2-k0e(w)**2
    exponent = 2*w-4*delta*w**3*radius_um/(3*a*v*v)
    if exponent > 700:
        raise ValueError("Bend too tight for the step-index approximation.")
    gamma = (sqrt(pi)*clad_fraction/(4*a*denominator)
             * exp(exponent)/(w*sqrt(w*radius_um/a+v*v/(2*delta*w))))
    bent_length_mm = 2*pi*radius_mm*turns
    loss_db = 10/log(10)*gamma*(bent_length_mm*1000)
    return dict(lossDb=min(loss_db, 1000.), gamma=gamma,
                cladFraction=clad_fraction, bentLengthMm=bent_length_mm)
