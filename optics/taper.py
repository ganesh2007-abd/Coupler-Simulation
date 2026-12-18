"""Local supermode integration on a symmetric exponential taper."""
import numpy as np
from scipy.interpolate import PchipInterpolator

from .modes import supermodes


def process_response(c):
    """First-order empirical expansion around a measured reference run."""
    speed = c["speed"]-c["speedRef"]
    heat = c["furnace"]-c["heatRef"]
    scale = 1+(speed*c["speedGain"]+heat*c["heatGain"])/100
    loss = c["processLoss"]+speed*c["speedLoss"]+heat*c["heatLoss"]
    if not 0 <= scale <= 100:
        raise ValueError("Coupling factor outside 0–100. Check calibration range.")
    return scale, loss


def taper_profile(c, scale, samples=33):
    """Return κ and its primitive versus distance from the nearest end.

    Both lobes expand exponentially from waist to full diameter. Keep their
    pitch/diameter ratio fixed. The interpolation nodes are denser near
    the waist. Integrating the spline avoids sampling through a narrow waist.
    """
    ratio = c["pitch"]/c["waist"]
    shoulder = c["transition"]
    s = np.linspace(0., 1., samples)**2
    diameters = c["waist"]*(c["clad1"]/c["waist"])**s
    modes = [supermodes(float(d), float(d*ratio), c["wave"], c["nclad1"],
                        c["medium"], c["grid"]) for d in diameters]
    k = scale*np.array([m["kappa"] for m in modes])
    if k.min() < 0:
        raise ValueError("Unresolved mode ordering in the taper. Check transverse resolution.")
    spline = PchipInterpolator(s, k)
    primitive = spline.antiderivative()
    length = c["join"]

    def sample(z):
        d = np.minimum(z, length-z)
        return spline(np.clip(1-d/shoulder, 0, 1))

    def integral(z):
        d = np.minimum(z, length-z)
        partial = shoulder*(primitive(1)-primitive(np.clip(1-d/shoulder, 0, 1)))
        partial += np.maximum(0, d-shoulder)*k[0]
        total = 2*shoulder*primitive(1)+(length-2*shoulder)*k[0]
        return np.where(z<=length/2, partial, total-partial)

    return sample, integral
