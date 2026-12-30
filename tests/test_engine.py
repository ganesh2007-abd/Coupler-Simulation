import numpy as np
import pytest
from optics.engine import simulate, mw
from optics.modes import supermodes, silica

IDEAL = dict(lossMode="Manual", solver="Specified κ", kappa=np.pi/4, join=1, radiation=0,
             connector1=0, connector2=0, atten1=0, atten2=0)


def test_balanced():
    r = simulate(IDEAL)
    np.testing.assert_allclose(r["outputs"], [.5, .5])
    np.testing.assert_allclose(r["insertion"], [3.01029995664]*2)
    assert abs(r["excess"]) < 1e-10
    assert mw(0,"dBm") == mw(.001,"W") == mw(1,"mW")


def test_silica_reference():
    assert silica(1550) == pytest.approx(1.444024,abs=1e-6)
    assert simulate(IDEAL | dict(dispersion="Silica shift"))["indices"] == simulate(IDEAL)["indices"]
    assert simulate(IDEAL | dict(dispersion="Silica shift",wave=1310))["indices"][0][1] > 1.444


@pytest.mark.parametrize("change", [dict(join=0), dict(kappa=0)])
def test_no_coupling(change):
    assert simulate(IDEAL | change)["outputs"] == [1,0]


@pytest.mark.parametrize("phase, power", [(90,0),(-90,2),(0,1)])
def test_phase(phase, power):
    c = IDEAL | dict(ports="2×2", launch="Coherent", phase=phase)
    assert simulate(c)["outputs"][0] == pytest.approx(power)
    assert simulate(c | dict(launch="Incoherent"))["outputs"][0] == pytest.approx(1)
    assert simulate(c)["insertion"] is None


@pytest.mark.parametrize("method", ["fusion","polish"])
def test_balance(method):
    for launch in ["A","B","Coherent","Incoherent"]:
        c = dict(method=method, ports="2×2", launch=launch, phase=27,
                 reflection=3, bend2=.25, absorption=.6, connector1=.4)
        r = simulate(c)
        assert abs(r["residual"]) < 1e-10
        assert min(r["outputs"]) >= 0 and sum(r["outputs"]) <= r["input"]
        assert r == simulate(c)
        assert np.linalg.norm(np.array(r["matrixReal"])+1j*np.array(r["matrixImag"]),2) <= 1+1e-10


def test_polish_and_lengths():
    c = IDEAL | dict(method="polish", cross=30, atten1=1)
    r = simulate(c)
    assert r["geometry"]["one"]["residual"] == pytest.approx(1.4)
    assert 0 < r["geometry"]["area"] < 125**2
    assert r["outputs"][0] > simulate(c | dict(length1=1000))["outputs"][0]
    assert simulate(c | dict(reflection=100))["split"] is None


@pytest.mark.parametrize("params", [dict(method="polish",depth1=60),dict(pitch=29),
    dict(ncore1=1.4),dict(power1=0),dict(wave=float("nan")),dict(length1=.0001)])
def test_invalid(params):
    with pytest.raises(ValueError):
        simulate(params)


def test_mesh_and_step_refinement():
    k = [supermodes(20,16,1550,1.444,1,n)["kappa"] for n in (20,32,48)]
    assert abs(k[-1]-k[0])/k[-1] < .01
    p = [simulate(IDEAL | dict(profile="Cosine shoulders",transition=.4,detune=1),
                  steps=n)["split"] for n in (20,80,320)]
    assert abs(p[2]-p[1]) < abs(p[1]-p[0])


def test_analytical_detuning_and_custom_profile():
    k, d, length = .82, .6, 2.3
    q = np.hypot(k,d)
    expected = (k*np.sin(q*length)/q)**2
    r = simulate(IDEAL | dict(kappa=k,join=length,detune=2*d))
    assert r["outputs"][1] == pytest.approx(expected)
    r = simulate(IDEAL | dict(profile="Custom",custom="0,1,0"))
    assert r["outputs"][1] == pytest.approx(np.sin(np.pi/8)**2)


def test_default_modes_and_dark_port():
    assert 1.444 < simulate()["leads"][0]["neff"] < 1.449
    r = simulate(IDEAL | dict(reflection=100))
    assert r["outputs"] == [0,0] and r["excess"] is None
    assert r["budget"]["Reflection"] == pytest.approx(1)


@pytest.mark.parametrize("method", ["fusion","polish"])
def test_flow_debits_close_each_channel(method):
    c = dict(method=method, ports="2×2", launch="Coherent", phase=53,
             power2=2, bend2=.2, connector1=.8, radiation=.3, reflection=4)
    r = simulate(c)
    flow = r["flow"]
    joint = np.array(flow["jointReal"]) + 1j*np.array(flow["jointImag"])
    field = np.sqrt(flow["entry"]).astype(complex)
    field[1] *= np.exp(1j*np.deg2rad(c["phase"]))
    np.testing.assert_allclose(abs(joint @ field)**2, flow["mixed"])
    np.testing.assert_allclose(np.array(flow["mixed"])*flow["jointGain"]*flow["leadGain"],
                               r["outputs"])
    if method == "fusion":
        assert len(r["geometry"]["segmentKappa"]) == r["steps"]
    for stage, start, end in [
        ("input", flow["launch"],flow["entry"]),
        ("joint", flow["mixed"],flow["exit"]),
        ("output",flow["exit"],r["outputs"]),
    ]:
        removed = np.sum(list(flow["losses"][stage].values()),axis=0)
        np.testing.assert_allclose(np.subtract(start,end),removed,atol=1e-14)
    assert sum(flow["entry"]) == pytest.approx(sum(flow["mixed"]))
    for name, total in r["budget"].items():
        assert sum(sum(d.get(name,[])) for d in flow["losses"].values()) == pytest.approx(total)
    compact = simulate(c,trace=False)
    assert "flow" not in compact and compact["outputs"] == r["outputs"]


def test_flow_distinguishes_transfer_from_loss():
    flow = simulate(IDEAL)["flow"]
    assert flow["entry"] == [1,0]
    np.testing.assert_allclose(flow["exit"],[.5,.5])
    assert all(sum(v)==0 for d in flow["losses"].values() for v in d.values())
    assert simulate(IDEAL | dict(reflection=100))["flow"]["exit"] == [0,0]


def test_macrobend_geometry_and_loss_accounting():
    params = dict(bendRadius1=15, bendTurns1=2, bend1=0)
    bent = simulate(params)
    straight = simulate(dict(bend1=0))
    assert bent["bendLoss"][0] > 0
    assert bent["bendDetails"][0]["bentLengthMm"] == pytest.approx(2*np.pi*15*2)
    assert bent["outputs"][0] < straight["outputs"][0]
    assert simulate(params | dict(bendRadius1=20))["bendLoss"][0] < bent["bendLoss"][0]
    assert simulate(params | dict(bendTurns1=1))["bendLoss"][0] == pytest.approx(bent["bendLoss"][0]/2)
    assert abs(bent["residual"]) < 1e-10
    with pytest.raises(ValueError, match="both bend radius and turns"):
        simulate(dict(bendRadius1=15))
    with pytest.raises(ValueError, match="Bent length exceeds"):
        simulate(dict(bendRadius1=100, bendTurns1=2))
