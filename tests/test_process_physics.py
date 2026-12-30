import pytest
from optics.engine import simulate
from optics.studies import measurements


def test_polish_modal_sensitivity_and_loss_budget():
    p = dict(lossMode="Manual", method="polish", polishModel="Mode overlap", r1=180, r2=180,
             medium=1.444, angle=0, gap=.3, film=.15, adhesive=1.44)
    base = simulate(p)
    phase = base["geometry"]["phaseRad"]
    assert phase > 0
    for edit in [dict(offset=5), dict(angle=1), dict(gap=1), dict(medium=1),
                 dict(film=.8), dict(depth1=54), dict(r2=80)]:
        assert simulate(p | edit)["geometry"]["phaseRad"] < phase
    surface = simulate(p | dict(roughness=100, scatterRate=4))
    assert surface["excess"]-base["excess"] == pytest.approx(.04)
    assert abs(surface["residual"]) < 1e-10
    assert "Surface scattering" in surface["budget"]
    assert any("outside" in w for w in simulate(p | dict(angle=90))["warnings"])


def test_overlap_uses_unfitted_validation_rows():
    params = dict(method="polish", polishModel="Mode overlap", angle=0)
    csv = "id,set,wave_nm,input_mw,out1_mw,out2_mw,r1\na,validation,1310,1,.3,.5,30"
    assert measurements(params, csv)["valid"] == 1
    with pytest.raises(ValueError, match="supplied transfer"):
        measurements(params, csv.replace("validation", "calibration"))
    with pytest.raises(ValueError, match="matched cores"):
        simulate(params | dict(core1=9))


def test_exponential_shoulders_integrate_and_conserve_power():
    p = dict(profile="Exponential taper", join=6., transition=2., waist=18., pitch=16.)
    result = simulate(p)
    assert result["trace"][0][3] < result["trace"][120][3]
    assert 2 < result["geometry"]["integrated"] < 6
    assert result["trace"][0][3] == pytest.approx(result["trace"][-1][3])
    assert abs(result["residual"]) < 1e-10
    assert simulate(p, steps=37)["split"] == pytest.approx(result["split"])
    assert simulate(p | dict(transition=0))["split"] == pytest.approx(
        simulate(p | dict(profile="Uniform"))["split"])


def test_constant_zone_pull_precedence_and_invalid_dimensions():
    p = dict(profile="Hot-zone taper", zone=3, speed=.5, duration=20, pitchRatio=.9)
    a = simulate(p)
    assert a["geometry"]["dimensions"]["join"] == 13
    assert a["geometry"]["dimensions"]["waist"] == pytest.approx(23.60945, abs=.001)
    assert simulate(p | dict(pull=10, duration=21))["split"] == a["split"]
    with pytest.raises(ValueError, match="hot zone"):
        simulate(p | dict(zone=0))
    with pytest.raises(ValueError, match="below"):
        simulate(p | dict(zone=.1))


def test_furnace_rate_and_ambient_effects_require_coefficients():
    p = dict(lossMode="Manual", solver="Specified κ", join=1, kappa=.4, speed=.3, speedRef=.2,
             furnace=1300, heatRef=1200, temperature=30)
    base = simulate(p)
    assert base["split"] == simulate(p | dict(speed=.7, furnace=1400))["split"]
    x = simulate(p | dict(speedGain=50, heatGain=.1, heatLoss=.002,
                          speedLoss=.5, thermo=10))
    assert x["geometry"]["kappa"] == pytest.approx(.4*1.15)
    assert x["excess"]-base["excess"] == pytest.approx(.25)
    assert x["indices"][0][0]-base["indices"][0][0] == pytest.approx(.0001)
    assert abs(x["residual"]) < 1e-10
    with pytest.raises(ValueError, match="calibration"):
        simulate(p | dict(speedLoss=-1))
