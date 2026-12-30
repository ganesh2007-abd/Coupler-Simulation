import pytest
from optics.studies import measurements, study

HEADER = "id,set,wave_nm,input_mw,out1_mw,out2_mw\n"
C = dict(method="polish", lossMode="Manual", atten1=0,atten2=0,connector1=0,connector2=0,radiation=0)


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


def test_fusion_phase_fit_deembeds_exit_losses_and_replaces_prior_bias():
    from optics.engine import simulate
    p = dict(solver="Specified κ", join=10, kappa=1.42, connector2=.75, bend1=.13)
    a,b = simulate(p | dict(lengthBias=7.5, other=.23))["outputs"]
    rows = HEADER+f"ref,calibration,1550,1,{a},{b}\n"
    def compare(x,y):
        return measurements(p | dict(lengthBias=-12), rows+f"test,validation,1550,1,{x},{y}", True)
    result = compare(a,b)
    assert result["fit"] == pytest.approx(dict(lengthBias=7.5, other=.23))
    assert result["split_mae"] < 1e-8 and result["within5"] == result["valid"] == 1
    assert compare(b,a)["fit"] == result["fit"]
    assert compare(b,a)["within5"] == 0
    with pytest.raises(ValueError,match="mismatch"):
        measurements(p | dict(detune=.2),rows,True)
    with pytest.raises(ValueError,match="calibration row"):
        measurements(p,HEADER+"v,validation,1550,1,.4,.3",True)


def test_response_curve():
    rows = HEADER.strip()+",r1\na,calibration,1550,1,.8,.1,20\nb,calibration,1550,1,.4,.3,30\nc,validation,1550,1,.6,.2,25"
    r = measurements(C,rows)
    assert r["valid"] == 1 and r["rmse"] < 1e-12
    fitted = C | r["fit"]
    s = study(fitted,dict(r1=[20,30]),count=3,max_loss=5)
    assert s["rows"][1]["split"] == pytest.approx(75)
    with pytest.raises(ValueError,match="outside the measured"):
        measurements(fitted | dict(r1=31),rows)
    with pytest.raises(ValueError,match="Fixed conditions"):
        measurements(fitted | dict(angle=45),rows)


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
