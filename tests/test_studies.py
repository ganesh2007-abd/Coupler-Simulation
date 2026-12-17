import pytest
from optics.studies import measurements, study

HEADER = "id,set,wave_nm,input_mw,out1_mw,out2_mw\n"
C = dict(method="polish", atten1=0,atten2=0,connector1=0,connector2=0,radiation=0)


def test_calibrate_held_out():
    data = HEADER+"s1,calibration,1550,1,.6,.2\ns2,validation,1550,1,.5,.3"
    r = measurements(C,data)
    assert r["fit"]["cross"] == pytest.approx(25)
    assert r["fit"]["other"] == pytest.approx(.96910013)
    assert r["mae"] == pytest.approx(.1)
    assert r["rmse"] == pytest.approx(.1)


def test_validation_only():
    r = measurements(C,HEADER+"S,validation,1550,1,.8,0")
    assert r["fit"] == {} and r["rows"][0]["percent2"] is None


@pytest.mark.parametrize("line", ["a,calibration,1550,1,1,1","a,test,1550,1,0,0",
                                   "a,validation,1550,1,-1,1","a,validation,1310,1,.2,.2"])
def test_bad_data(line):
    with pytest.raises(ValueError):
        measurements(C,HEADER+line)


def test_study():
    r = study(dict(solver="Specified κ",kappa=.78539816339), {"join":[0,2]}, count=21)
    assert r["best"][0]["join"] == 1
    assert r["passed"] == 1
    r = study(C,dict(r1=[10,20],angle=[30,90]),count=3)
    assert len(r["rows"]) == 9
    assert r["rows"][0]["area"] > r["rows"][-1]["area"]
    assert study(C,dict(cross=[10,90]),seed=1) == study(C,dict(cross=[10,90]),seed=1)
    with pytest.raises(ValueError):
        study(C,dict(r1=[10,20],r2=[10,20]),count=21)
