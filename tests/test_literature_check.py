"""Synthetic fixtures only. Published observations are stored separately."""
import pytest

from literature_check import check_lab_math, check_polish, check_speed, check_waist, reference_transfer


def test_held_out_speed_rows_cannot_change_anchor_or_inflate_sample_count():
    data = dict(anchor=dict(mm_s=.1, ratio_pct=30, excess_db=.2),
                validation=[dict(mm_s=.4, ratio_pct=70, excess_db=.7, caption_db=.9)])
    check_lab_math(data)
    ratio, loss, alternate = check_speed(data)
    assert ratio["model"] == pytest.approx(30)
    assert loss["model"] == pytest.approx(.2)
    assert loss["absolute_error"] == pytest.approx(.5)
    assert alternate["role"] == "caption"
    assert alternate["absolute_error"] == pytest.approx(.7)


def test_waist_prediction_does_not_read_the_target():
    def first(target):
        return next(check_waist(dict(width_um=40, medium=1,
            devices=[dict(wave_nm=1550, length_mm=1, split_pct=target)])))
    assert first(10)["model"] == first(85)["model"]


def test_calibration_excludes_own_device_target():
    data = dict(width_um=10., medium=1., devices=[
        dict(wave_nm=1550, length_mm=2., split_pct=31),
        dict(wave_nm=1320, length_mm=1., split_pct=69)])
    def predict():
        return next(reference_transfer(data, .7))["model"]
    a = predict()
    data["devices"][0]["split_pct"] = 80
    assert predict() == a
    data["devices"][1]["split_pct"] = 20
    assert predict() != pytest.approx(a)


def test_radius_response_uses_cross_power_change():
    row, = check_polish(dict(wave_nm=1550, r1_mm=25, r2_before_mm=25,
                             r2_after_mm=45, estimated_gap_um=0,
                             estimated_residual1_um=1, estimated_residual2_um=1,
                             delta_cross_pp=5))
    assert row["model"] == 0
    assert row["absolute_error"] == 5


def test_reference_speed_loss_and_two_point_holdout_are_separate():
    ref = dict(mm_s=.1, ratio_pct=25., excess_db=.2)
    second = dict(mm_s=.2, ratio_pct=30., excess_db=.3)
    last = dict(mm_s=.3, ratio_pct=40., excess_db=.6)
    data = dict(anchor=ref, validation=[second, last])
    rows = list(check_speed(data, revised=True))
    assert len(rows) == 4
    assert rows[-1]["model"] == pytest.approx(.6)
    assert rows[-2]["model"] == pytest.approx(25.)
    ratio, loss = check_speed(data, two_point=True)
    assert ratio["case"] == "0.30 mm/s"
    assert loss["model"] == pytest.approx(.4)
    last.update(ratio_pct=0, excess_db=1)
    changed = list(check_speed(data, two_point=True))
    assert [r["model"] for r in changed] == [ratio["model"], loss["model"]]
