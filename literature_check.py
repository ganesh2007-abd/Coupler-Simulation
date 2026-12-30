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
from optics.taper import length_bias


# Reference powers are normalized to 1 mW. No unreported losses are added.
BASE = dict(lossMode="Manual", ports="2×2", launch="A", power1=1., connector1=0., connector2=0.,
            atten1=0., atten2=0., radiation=0., profile="Uniform", detune=0.)


def check_waist(data, shoulder=None):
    """Predict splits without fitting any observed optical output."""
    diameter = data["width_um"] / 2
    for device in data["devices"]:
        wave, length = device["wave_nm"], device["length_mm"]
        params = BASE | dict(method="fusion", solver="Waist modes", wave=wave,
                             waist=diameter, pitch=diameter, medium=data["medium"],
                             dispersion="Silica shift")
        for grid, shift in [(20, 0), (32, 0), (48, 0), (48, -.01), (48, .01)]:
            setup = params | dict(grid=grid, join=length+shift)
            if shoulder is not None:
                setup.update(profile="Exponential taper", transition=shoulder,
                             join=length+shift+2*shoulder)
            result = simulate(setup, trace=False)
            role = "unfitted" if grid == 20 else "length check" if shift else "grid check"
            yield record("waists", role, f"{wave} nm", "out1 share", "%",
                         device["split_pct"], result["split"], setup)
        if shoulder is not None:
            for delta in [-.1,.1]:
                side = shoulder*(1+delta)
                setup = params | dict(grid=20, profile="Exponential taper",
                                      join=length+2*side, transition=side)
                yield record("waists", "shoulder check", f"{wave} nm", "out1 share", "%",
                             device["split_pct"], simulate(setup, trace=False)["split"], setup)


def check_speed(data, revised=False, two_point=False):
    """Use one anchor only. Unknown lengths and wavelength preclude a waist fit."""
    ref = data["anchor"]
    # Represent reported ratio by port 2 consistently. The magnitude of
    # ratio differences is invariant under simultaneous channel reversal.
    angle = asin(sqrt(ref["ratio_pct"]/100))
    setup = BASE | dict(method="fusion", solver="Specified κ", join=1.,
                        kappa=angle, other=ref["excess_db"])
    trials = data["validation"]
    if revised:
        # Explicit hypothesis: all reference loss is speed-dependent with
        # zero intercept. The anchor alone cannot identify a slope.
        setup.update(other=0., speedRef=ref["mm_s"], processLoss=ref["excess_db"],
                     speedLoss=ref["excess_db"]/ref["mm_s"])
    if two_point:
        # Separate comparison. Hold out ONLY rows after the two anchors.
        second, *trials = trials
        dv = second["mm_s"]-ref["mm_s"]
        angle2 = asin(sqrt(second["ratio_pct"]/100))
        setup.update(other=0., speedRef=ref["mm_s"], processLoss=ref["excess_db"],
                     speedGain=100*(angle2/angle-1)/dv,
                     speedLoss=(second["excess_db"]-ref["excess_db"])/dv)
    for sample in trials:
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


def check_polish(data, overlap=False, matched=False):
    """Test change in Pcross / Pin at fixed transfer, not an absolute fit."""
    common = BASE | dict(method="polish", wave=data["wave_nm"], angle=0.,
                         r1=data["r1_mm"], gap=data["estimated_gap_um"],
                         cross=10., curve=None)
    if overlap:
        common.update(polishModel="Mode overlap")
    if matched:
        # The experiment used index matching liquid. Approximate it by
        # the lead cladding index. Also report an air-gap control.
        common.update(medium=1.444)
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


def reference_transfer(data, shoulder):
    """Leave one device out. No target from the held-out device enters its fit."""
    devices = data["devices"]
    if len(devices)<2:
        raise ValueError("Use at least two distinct reference devices.")
    diameter = data["width_um"]/2
    for grid in (20,32,48):
        setups = [BASE | dict(solver="Waist modes", profile="Exponential taper",
                               waist=diameter, pitch=diameter, wave=d["wave_nm"],
                               medium=data["medium"], dispersion="Silica shift",
                               grid=grid, join=d["length_mm"]+2*shoulder,
                               transition=shoulder) for d in devices]
        for i, device in enumerate(devices):
            refs = [j for j in range(len(devices)) if j!=i]
            corrections = [length_bias(simulate(setups[j],trace=False)["geometry"],
                                       1-devices[j]["split_pct"]/100) for j in refs]
            setup = setups[i] | dict(lengthBias=mean(corrections))
            case = str(device["wave_nm"])+" nm"
            for shift in ([0,-.01,.01] if grid==20 else [0]):
                p = setup | dict(join=setup["join"]+shift)
                predicted = simulate(p, trace=False)["split"]
                role = "length check" if shift else "held out" if grid==20 else "grid check"
                yield record("waists", role, case, "out1 share", "%",
                             device["split_pct"], predicted, p)
            if grid==20:
                yield record("waists", "control", case, "constant predictor", "%",
                             device["split_pct"], mean(devices[j]["split_pct"] for j in refs), {})


def compare(data, shoulder, transfer=False):
    # Keep nuisance sweeps and alternative captions outside the test counts.
    batches = {
        "legacy": run(data),
        "revised": [*check_waist(data["waists"], shoulder),
                    *check_speed(data["speed"], revised=True),
                    *check_polish(data["polish"], True, True)],
        "air control": list(check_polish(data["polish"], True, False)),
        "two anchors": list(check_speed(data["speed"], two_point=True))
    }
    if transfer:
        batches["reference"] = list(reference_transfer(data["waists"], shoulder))
    return [dict(row, variant=variant, source=data[row["study"]]["source"])
            for variant, rows in batches.items() for row in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("--transfer", action="store_true",
                        help="Also evaluate equivalent length calibration on separate devices.")
    parser.add_argument("--shoulder-mm", type=float,
                        help="Compare both models assuming this length per shoulder.")
    args = parser.parse_args()
    data = json.loads(args.data.read_text(encoding="utf-8-sig"))
    revised = args.shoulder_mm is not None
    if args.transfer and not revised:
        parser.error("--transfer requires --shoulder-mm")
    results = compare(data, args.shoulder_mm, args.transfer) if revised else run(data)
    suffix = "-transfer.csv" if args.transfer else "-comparison.csv" if revised else "-results.csv"
    target = args.data.with_name(args.data.stem+suffix)
    with target.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)
    print("Lab split/loss algebra round trip passed (reconstructed powers).")
    for row in results:
        print(f"{row.get('variant','legacy'):12} {row['role']:12} {row['case']:14} {row['metric']:29} "
              f"{row['target']:8.3f} measured   {row['model']:8.3f} model")
    def group_key(r):
        return (r.get("variant","legacy"), r["role"], r["metric"])
    for key in dict.fromkeys(group_key(r) for r in results
                             if r["role"] in ("unfitted", "held out", "caption","sensitivity")):
        group = [r for r in results if group_key(r) == key]
        mae = mean(r["absolute_error"] for r in group)
        limit = sum(r["absolute_error"]<5 for r in group)
        threshold = f", {limit}/{len(group)} below 5 pp" if group[0]["unit"]=="%" else ""
        print(f"{' '.join(key)} MAE ({len(group)} cases): {mae:.4f} {group[0]['error_unit']}{threshold}")
    print(target)


if __name__ == "__main__":
    main()
