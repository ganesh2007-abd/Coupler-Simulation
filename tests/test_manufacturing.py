"""Synthetic loss checks, independent of experimental accuracy."""
from math import log10
import numpy as np
import pytest
from optics.engine import simulate
from optics.studies import measurements, study


@pytest.mark.parametrize("method", ["fusion","polish"])
@pytest.mark.parametrize("ports,launch", [("1×2","A"),("2×2","B"),("2×2","Coherent"),("2×2","Incoherent")])
def test_10mw_balance_and_toggle(method, ports, launch):
    p = dict(method=method, ports=ports, launch=launch, power1=10, power2=10)
    if launch in ("Coherent","Incoherent"):
        p.update(power1=4,power2=6,phase=37)
    r = simulate(p)
    old = simulate(p | dict(lossMode="Manual"))
    assert r["input"] == 10
    assert "automatic" in r["geometry"] and "automatic" not in old["geometry"]
    assert 0 < r["efficiency"] < old["efficiency"] < 100
    assert sum(r["outputs"])+sum(r["budget"].values()) == pytest.approx(10, abs=1e-10)
    assert r["outputs"] == pytest.approx(simulate(p,trace=False)["outputs"])
    assert r["excess"]-old["excess"] == pytest.approx(sum(r["geometry"]["automatic"]["joint"].values()))
    assert r["split"] == pytest.approx(old["split"])
    scaled = simulate(p | dict(power1=p["power1"]/10,power2=p["power2"]/10))
    assert np.array(r["outputs"])/10 == pytest.approx(scaled["outputs"])


def test_two_mated_ends_alignment_and_reflection():
    ref = simulate()
    matched = dict(ends="Mated ends")
    assert simulate(matched)["outputs"] == pytest.approx(ref["outputs"])
    p = simulate(matched | dict(endGap=1,endTilt=.2,endOffset=.5,matingMfd=8))
    n = ref["leads"][0]["neff"]
    assert p["geometry"]["automatic"]["paths"]["End reflection"][0] == pytest.approx(
        -40*log10(1-((n-1)/(n+1))**2))
    assert all(p["budget"][key]>0 for key in ("End reflection","End alignment","Mode mismatch","Gap diffraction"))
    assert abs(p["residual"])<1e-10


def test_taper_dimensions_and_surface():
    short = simulate(dict(shoulder=5))
    long = simulate(dict(shoulder=15))
    assert 0 < long["excess"] < short["excess"]
    assert long["geometry"]["automatic"]["halfAngleDeg"] < short["geometry"]["automatic"]["halfAngleDeg"]
    assert simulate(dict(waistRms=10))["budget"]["Surface scattering"]>0
    hot = dict(profile="Hot-zone taper",zone=3,speed=.5,duration=20,pitchRatio=.9)
    assert simulate(hot)["geometry"]["automatic"]["shoulderMm"] == 5
    assert simulate(hot|dict(speed=.55))["excess"] != simulate(hot)["excess"]


def test_polish_roughness_geometry_and_absorption():
    p = dict(method="polish",angle=90)
    db = lambda **kw: simulate(p | kw)["geometry"]["automatic"]["joint"]
    surface = "Surface scattering"
    assert db(roughness=0)[surface] == 0
    assert db(roughness=20)[surface] == pytest.approx(4*db()[surface])
    assert db(depth1=54)[surface] < db()[surface]
    assert db(angle=0)[surface] < db()[surface]
    assert db(r1=18)["Block curvature"] > db()["Block curvature"]
    assert db(film=.5,filmExtinction=.0001)["Film absorption"] > 0
    assert db(jointExtinction=1e-7)["Added absorption"] > 0
    assert db(gap=.2)[surface] > db()[surface]
    assert simulate(p | dict(roughness=20,scatterRate=3))["geometry"]["processDb"] == pytest.approx(.0012)
    assert surface not in db(scatterRate=3)


def test_calibrated_residual_excludes_automatic_losses():
    p = dict(method="polish", ends="Mated ends",endOffset=.3)
    a,b = simulate(p | dict(cross=23,other=.18))["outputs"]
    csv = f"id,set,wave_nm,input_mw,out1_mw,out2_mw\na,calibration,1550,1,{a},{b}"
    result = measurements(p, csv)
    assert result["fit"] == pytest.approx(dict(cross=23,other=.18))
    rows = study(p,dict(roughness=[5,15]),count=3)["rows"]
    assert rows[0]["excess"] < rows[-1]["excess"]
    with pytest.raises(ValueError,match="lossMode"):
        simulate(dict(lossMode="invalid"))
