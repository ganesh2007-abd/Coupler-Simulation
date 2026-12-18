import pytest
from optics.crossing import crossing

SETUP = {"method":"polish", "angle":90}
HEADER = "id,set,psi_deg,wave_nm,input_mw,through_mw,plus_mw,minus_mw\n"
REFS = HEADER+"h,calibration,0,1550,1,.5,.2,.1\nv,calibration,90,1550,2,1.6,.1,.1\n"


def test_transverse_power_needs_both_directions():
    result = crossing(SETUP, REFS+"d,validation,-45,1550,1,.65,.15,.05")
    assert result["valid"] == 1
    assert result["mae"] == pytest.approx(0)
    sample = result["rows"][-1]
    assert sample["estimated_cross_sum"] == pytest.approx(20)
    assert sample["estimated_through_pct"] == pytest.approx(65)
    assert sample["estimated_loss_db"] == pytest.approx(sample["loss_db"])
    with pytest.raises(ValueError):
        crossing(SETUP, REFS+"a,validation,45,1550,1,.85,.2,.1")
    with pytest.raises(ValueError):
        crossing(SETUP, REFS+"a,validation,45,1310,1,.6,.1,.1")


def test_relative_response_excludes_target_points_from_fit():
    data = "psi_deg,cross_sum_au\n-90,.4\n90,.6\n0,1\n45,"
    a,b = [crossing(SETUP,data+x) for x in (".75",".8")]
    assert a["relative"] and a["valid"] == 1
    assert a["mae"] == pytest.approx(0)
    assert b["mae"] == pytest.approx(.05)
    assert "loss_db" not in a["rows"][-1]
    with pytest.raises(ValueError):
        crossing(dict(SETUP, angle=0),data+".75")
