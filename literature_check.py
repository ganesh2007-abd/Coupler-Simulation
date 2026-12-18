"""Compare saved literature observations using the unmodified optical engine.

Run with python literature_check.py local/literature-inputs.json.
The input and generated CSV stay next to one another outside version control.
"""
import argparse
import csv
import json
from math import asin, sqrt
from pathlib import Path
from statistics import mean

from optics.engine import simulate
from optics.studies import measurements


# Reference powers are normalized to 1 mW. No unreported losses are added.
BASE = dict(ports="2×2", launch="A", power1=1., connector1=0., connector2=0.,
            atten1=0., atten2=0., radiation=0., profile="Uniform", detune=0.)


def check_waist(data):
    """Predict splits without fitting any observed optical output."""
    diameter = data["width_um"] / 2
    for device in data["devices"]:
        wave, length = device["wave_nm"], device["length_mm"]
        params = BASE | dict(method="fusion", solver="Waist modes", wave=wave,
                             waist=diameter, pitch=diameter, medium=data["medium"],
                             dispersion="Silica shift")
        for grid, shift in [(20, 0), (32, 0), (48, 0), (48, -.01), (48, .01)]:
            setup = params | dict(grid=grid, join=length+shift)
            result = simulate(setup, trace=False)
            role = "unfitted" if grid == 20 else "length check" if shift else "grid check"
            yield record("waists", role, f"{wave} nm", "out1 share", "%",
                         device["split_pct"], result["split"], setup)


def check_speed(data):
    """Use one anchor only. Unknown lengths and wavelength preclude a waist fit."""
    ref = data["anchor"]
    # Represent reported ratio by port 2 consistently. The magnitude of
    # ratio differences is invariant under simultaneous channel reversal.
    angle = asin(sqrt(ref["ratio_pct"]/100))
    setup = BASE | dict(method="fusion", solver="Specified κ", join=1.,
                        kappa=angle, other=ref["excess_db"])
    for sample in data["validation"]:
        params = setup | dict(speed=sample["mm_s"])
        result = simulate(params, trace=False)
        name = f"{sample['mm_s']:.2f} mm/s"
        yield record("speed", "held out", name, "reported ratio", "%",
                     sample["ratio_pct"], 100-result["split"], params)
        yield record("speed", "held out", name, "excess loss", "dB",
                     sample["excess_db"], result["excess"], params)
        if "caption_db" in sample:
            yield record("speed", "caption", name, "excess loss", "dB",
                         sample["caption_db"], result["excess"], params)


def check_polish(data):
    """Test change in Pcross / Pin at fixed transfer, not an absolute fit."""
    common = BASE | dict(method="polish", wave=data["wave_nm"], angle=0.,
                         r1=data["r1_mm"], gap=data["estimated_gap_um"],
                         cross=10., curve=None)
    for i in (1, 2):
        common[f"clad{i}"] = 125.
        common[f"core{i}"] = 8.2
        common[f"depth{i}"] = (125.-8.2)/2-data[f"estimated_residual{i}_um"]
    before = common | dict(r2=data["r2_before_mm"])
    after = common | dict(r2=data["r2_after_mm"])

    def transmission(params):
        result = simulate(params, trace=False)
        return 100*result["outputs"][1]/result["input"]

    yield record("polish", "sensitivity", "aligned", "change in cross transmission",
                 "pp", data["delta_cross_pp"], transmission(after)-transmission(before),
                 dict(before=before, after=after))


def check_lab_math(data):
    # Algebraic consistency only. Reconstructed ports are NOT new observations.
    for sample in [data["anchor"], *data["validation"]]:
        total = 10**(-sample["excess_db"]/10)
        b = total*sample["ratio_pct"]/100
        csv_text = ("id,set,wave_nm,input_mw,out1_mw,out2_mw\n"
                    f"reconstructed,validation,1550,1,{total-b},{b}")
        row = measurements(BASE | {"solver": "Specified κ"}, csv_text)["rows"][0]
        if max(abs(100-row["split"]-sample["ratio_pct"]),
               abs(row["excess"]-sample["excess_db"])) > 1e-9:
            raise ArithmeticError("Lab split/loss round trip failed.")


def record(study, role, case, metric, unit, observed, predicted, inputs):
    return dict(study=study, role=role, case=case, metric=metric, unit=unit,
                target=observed, model=float(predicted), absolute_error=abs(predicted-observed),
                error_unit="pp" if unit=="%" else unit,
                simulation_overrides=json.dumps(inputs, ensure_ascii=False))


def run(data):
    check_lab_math(data["speed"])
    results = [*check_waist(data["waists"]), *check_speed(data["speed"]),
               *check_polish(data["polish"])]
    for row in results:
        row["source"] = data[row["study"]]["source"]
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    args = parser.parse_args()
    data = json.loads(args.data.read_text(encoding="utf-8-sig"))
    results = run(data)
    target = args.data.with_name(args.data.stem+"-results.csv")
    with target.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)
    print("Lab split/loss algebra round trip passed (reconstructed powers).")
    for row in results:
        print(f"{row['role']:12} {row['case']:14} {row['metric']:29} "
              f"{row['target']:8.3f} measured   {row['model']:8.3f} model")
    for role, metric in dict.fromkeys((r["role"], r["metric"]) for r in results
                                      if r["role"] in ("unfitted", "held out", "caption")):
        group = [r for r in results if (r["role"], r["metric"]) == (role, metric)]
        mae = mean(r["absolute_error"] for r in group)
        print(f"{role} {metric} MAE ({len(group)} cases): {mae:.4f} {group[0]['error_unit']}")
    print(target)


if __name__ == "__main__":
    main()
