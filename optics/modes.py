"""Scalar transverse modes. All transverse lengths and inverse lengths in µm."""
from functools import lru_cache
from math import pi, sqrt

import numpy as np
from scipy import sparse, special
from scipy.optimize import brentq
from scipy.sparse.linalg import eigsh


def silica(wavelength):
    """Malitson (1965), fused silica at 20 °C. Input in nm."""
    x = (wavelength/1000)**2
    return sqrt(1 + sum(b*x/(x-a*a) for b,a in (
        (.6961663,.0684043), (.4079426,.1162414), (.8974794,9.896161))))


@lru_cache(maxsize=2048)
def lead(core, n, clad, wavelength):
    k = 2000*pi/wavelength
    a = core/2
    na = sqrt(n*n-clad*clad)
    v = k*a*na
    if v < 0.45:
        raise ValueError("Lead V below 0.45. LP01 confinement is too weak for this solver.")

    def dispersion(u):
        w = sqrt(max(0, v*v-u*u))
        return (u*special.j1(u)/special.j0(u)
                - w*special.k1e(w)/special.k0e(w))

    u = brentq(dispersion, 0, min(v*(1-1e-14), 2.40482555769))
    neff = sqrt(n*n-(u/(k*a))**2)
    return dict(na=na, v=v, neff=neff, beta=k*neff)


def laplace(size, parity):
    diag = np.full(size, -2.)
    diag[0] += parity
    diag[-1] -= 1  # odd extension at the outer (Dirichlet) boundary
    return sparse.diags([np.ones(size-1), diag, np.ones(size-1)], [-1, 0, 1])


@lru_cache(maxsize=512)
def supermodes(diameter, pitch, wavelength, glass, outside, grid):
    """Even/odd fundamental pair in the union of two homogeneous circular lobes."""
    radius = diameter/2
    k = 2000*pi/wavelength
    h = radius/grid
    pad = max(radius*0.55, 4/(k*sqrt(glass**2-outside**2)))
    nx, ny = (int(np.ceil((end+pad)/h)) for end in (radius+pitch/2, radius))
    if nx*ny > 40000:
        raise ValueError("Transverse domain too large. Check ambient index and waist size.")
    x, y = np.mgrid[0:nx, 0:ny]
    # Average permittivity in cells straddling the glass boundary.
    fill = np.zeros_like(x, dtype=float)
    for dx in (0.125, .375, .625, .875):
        for dy in (0.125, .375, .625, .875):
            fill += (((x+dx)*h-pitch/2)**2 + ((y+dy)*h)**2 <= radius**2)/16
    potential = sparse.diags((k*k*(glass**2-outside**2)*(1-fill)).ravel())
    indices = []
    for parity in (1, -1):
        operator = potential - sparse.kronsum(laplace(ny, 1), laplace(nx, parity))/h**2
        # Solve for the lowest eigenvalue of k² n_glass² - β².
        val = eigsh(operator.tocsc(), k=1, sigma=0, which="LM",
                    v0=np.ones(nx*ny), tol=1e-10, return_eigenvectors=False)[0]
        if val >= k*k*(glass**2-outside**2):
            raise ValueError("No guided even/odd pair. Increase waist or index contrast.")
        indices.append(sqrt(glass**2-val/k**2))
    even, odd = indices
    return dict(even=even, odd=odd, kappa=500*k*(even-odd), cell=h,
                domain=[2*nx*h, 2*ny*h])
