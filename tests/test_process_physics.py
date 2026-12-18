import pytest
from optics.engine import simulate
from optics.studies import measurements


def test_polish_modal_sensitivity_and_loss_budget():
    p = dict(method="polish", polishModel="Mode overlap", r1=180, r2=180,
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
