"""Bounded grid exploration, repeatable tolerance studies and meter comparison."""
import csv
import io
import math
import numpy as np

from .config import FIELDS, config, reference, CURVE_AXES
from .engine import loss, simulate
from .taper import length_bias


def axes(c):
    common = ["length1","length2","radiation","bend1","connector2","other"]
    physical = []
    if c["lossMode"] == "Automatic" and not (c["method"]=="polish" and c["curve"]):
        physical = ["jointExtinction","correlation"]
        if c["ends"]=="Mated ends":
            physical += ["endOffset","endTilt","endGap","matingMfd"]
        if c["method"]=="fusion":
            physical += ["waistRms"]
            if not c["profile"].endswith("taper"):
                physical.append("shoulder")
        else:
            physical += ["roughness","film","filmExtinction","wave"]
    common = physical + common
    if c["method"] == "polish":
        if c["curve"]:
            return [c["curve"]["axis"]] + common[:-1]
        if c["polishModel"]=="Mode overlap":
            return list(CURVE_AXES) + common
        return ["r1","r2","angle","depth1","depth2","gap","offset","cross"] + common
    mode = ["wave","pitch","waist","medium"] if c["solver"] == "Waist modes" else ["kappa"]
    if c["profile"]=="Hot-zone taper":
        mode = ["wave","medium","zone","pull","pitchRatio","duration"]
    else:
        mode = ["join", *mode]
        if c["profile"]=="Exponential taper":
            mode.append("transition")
    return [*mode, "detune", "speed", "temperature", "furnace"] + common


def study(params, variables, count=31, target=50, tolerance=2, max_loss=1, seed=None, *, progress=None):
    c = config(params)
    if (not isinstance(count,int) or count < 2 or len(variables) not in (1,2)
            or (count if seed is not None else count**len(variables)) > 400):
        raise ValueError("Choose 2–400 total samples across one or two variables.")
    if not 0 <= target <= 100 or not 0 <= tolerance <= 100 or not 0 <= max_loss <= 100:
        raise ValueError("Check target, tolerance and loss limits.")
    rng = np.random.default_rng(seed)
    vectors = []
    for key, (lo,hi) in variables.items():
        if key not in axes(c) or not FIELDS[key][1] <= lo < hi <= FIELDS[key][2]:
            raise ValueError(f"Check bounds for {key}.")
        vectors.append(np.linspace(lo, hi, count) if seed is None else rng.uniform(lo,hi,count))
    if seed is None:
        values = np.stack(np.meshgrid(*vectors), axis=-1).reshape(-1,len(vectors))
    else:
        values = np.array(vectors).T
    rows, errors, notices = [], set(), set()
    for index,point in enumerate(values):
        if progress:
            progress(index,len(values))
        edits = dict(zip(variables, point.tolist()))
        try:
            result = simulate(c | edits, trace=False)
            notices.update(result["warnings"])
            if result["split"] is None:
                raise ValueError("No useful output.")
        except ValueError as err:
            errors.add(str(err))
            continue
        delta = abs(result["split"]-target)
        ok = result["excess"] <= max_loss and delta <= tolerance
        rows.append(dict(**edits, split=result["split"], excess=result["excess"],
                         out1=result["outputs"][0], out2=result["outputs"][1],
                         area=result["geometry"].get("area"), error=delta, accepted=bool(ok)))
    if not rows:
        raise ValueError("No valid samples. " + " ".join(sorted(errors)))
    splits = [row["split"] for row in rows]
    eligible = [row for row in rows if row["excess"] <= max_loss]
    best = sorted(eligible, key=lambda row: (row["error"],row["excess"]))[:5]
    return dict(rows=rows, best=best, samples=len(values), invalid=len(values)-len(rows),
                warnings=sorted(errors | notices), mean=np.mean(splits), sd=np.std(splits),
                interval=np.percentile(splits,[2.5,97.5]).tolist(),
                passed=sum(row["accepted"] for row in rows), seed=seed)


def measurements(params, data, fit_length=False):
    """One active input, fixed device conditions except optional fusion wavelength."""
    c = config(params)
    if c["launch"] != "A":
        raise ValueError("Use input A only for meter comparison.")
    if fit_length and (c["method"]!="fusion" or c["detune"]):
        raise ValueError("Fit equivalent length only for fusion with zero mismatch.")
    reader = csv.DictReader(io.StringIO(data.strip().lstrip("\ufeff")))
    required = "id,set,wave_nm,input_mw,out1_mw,out2_mw".split(",")
    if not reader.fieldnames or not set(required).issubset(reader.fieldnames):
        raise ValueError("Required CSV header: " + ",".join(required))
    sweep = [k for k in reader.fieldnames if k in CURVE_AXES]
    if len(sweep)>1 or (sweep and c["method"] != "polish"):
        raise ValueError("Use one extra geometry column for polished joints only.")
    axis = sweep[0] if sweep else None
    meters, calibration, ids = [], {}, set()
    for row in reader:
        if len(meters) >= 200:
            raise ValueError("Use at most 200 readings.")
        name, group = row["id"], row["set"]
        if not name or name in ids or group not in ("validation","calibration"):
            raise ValueError("Provide unique IDs and set = calibration or validation.")
        ids.add(name)
        wave, power, a, b = [float(row[k]) for k in required[2:]]
        if not all(math.isfinite(v) for v in (a,b,power,wave)) or min(a,b)<0 or not 0 < a+b <= power:
            raise ValueError(f"Check meter readings for {name}. Require 0 < total output ≤ launch.")
        overlap = c["method"]=="polish" and c["polishModel"]=="Mode overlap"
        fixed = not overlap and (c["method"]=="polish" or c["solver"]=="Specified κ")
        if fixed and wave != c["wave"] and axis != "wave":
            raise ValueError("Use one matching wavelength for fixed transfer coefficients.")
        setup = c | dict(wave=wave,power1=power)
        if axis:
            setup[axis] = float(row[axis])
            if setup["wave"] != wave:
                raise ValueError("The wave column must match wave_nm.")
        meters.append((name, group, setup, a,b))
        if group == "calibration":
            if overlap:
                raise ValueError("Mode overlap accepts validation rows. Choose supplied transfer to fit data.")
            if wave != c["wave"] and axis != "wave":
                raise ValueError("Calibration rows must match the configured wavelength.")
            base = setup | dict(other=0,curve=None)
            samples = calibration.setdefault(setup[axis] if axis else 0,[])
            if c["method"]=="polish":
                # Undo port-dependent gains before estimating the symmetric ratio.
                through = simulate(base | dict(cross=0),trace=False)["outputs"][0]
                cross = simulate(base | dict(cross=100),trace=False)["outputs"][1]
                if min(through,cross) <= 0:
                    raise ValueError("Both output paths must have positive transmission.")
                u, v = a/through, b/cross
                samples.append([u+v,v])
            elif fit_length:
                reference_run = simulate(base | dict(lengthBias=0), trace=False)
                geometry = reference_run["geometry"]
                ga, gb = geometry["pathGainsA"]
                if min(ga,gb)<=0:
                    raise ValueError("Both output paths must have positive transmission.")
                u, v = a/(power*ga), b/(power*gb)
                samples.append([u+v,v])
            else:
                predicted = sum(simulate(base,trace=False)["outputs"])
                if predicted <= 0:
                    raise ValueError("A calibration requires positive predicted output.")
                samples.append([(a+b)/predicted,0])
    if not meters:
        raise ValueError("Enter readings below the header.")
    fit = {}
    points = []
    for pos, group_samples in sorted(calibration.items()):
        transmission, coupled = np.mean(group_samples,axis=0)
        if not 1e-10 <= transmission <= 1+1e-9:
            raise ValueError("Calibration requires gain or >100 dB loss. Check reference planes and modeled losses. If fitting total joint loss, select Manual and clear overlapping allowances.")
        points.append([pos,float(min(1,transmission)),float(min(1,coupled))])
    if axis and calibration:
        fit["curve"] = dict(axis=axis,fixed=reference(c,axis),points=points)
    elif axis and c["polishModel"]!="Mode overlap" and (not c["curve"] or c["curve"]["axis"]!=axis):
        raise ValueError("Provide calibration rows or load a matching response curve.")
    elif calibration:
        if c["curve"]:
            raise ValueError("Clear the response curve before fitting a fixed transfer.")
        fit["other"] = max(0,loss(transmission))
        if c["method"] == "polish":
            fit["cross"] = float(min(100.,100*coupled/transmission))
        elif fit_length:
            fit["lengthBias"] = length_bias(geometry, float(coupled/transmission))
    elif fit_length:
        raise ValueError("Provide at least one calibration row for the length fit.")
    rows, errors, warnings, split_errors = [], [], set(), []
    for name, group, setup, a,b in meters:
        sim = simulate(setup | fit,trace=False)
        warnings.update(sim["warnings"])
        x,y = sim["outputs"]
        if group == "validation":
            errors.extend([x-a,y-b])
            if sim["split"] is not None:
                split_errors.append(abs(sim["split"]-100*a/(a+b)))
        rows.append(dict(id=name,set=group,wave_nm=setup["wave"], input_mw=setup["power1"],
                         out1_mw=a,out2_mw=b, predicted1=x,predicted2=y,
                         absolute1=abs(x-a),absolute2=abs(y-b),
                         percent1=100*abs(x-a)/a if a else None, percent2=100*abs(y-b)/b if b else None,
                         split=100*a/(a+b),predicted_split=sim["split"],
                         split_error_pp=None if sim["split"] is None else abs(sim["split"]-100*a/(a+b)),
                         il1=loss(a/setup["power1"]),il2=loss(b/setup["power1"]),
                         excess=loss((a+b)/setup["power1"])))
        if axis:
            rows[-1][axis] = setup[axis]
    return dict(rows=rows, fit=fit, warnings=sorted(warnings), valid=len(errors)//2,
                split_mae=float(np.mean(split_errors)) if split_errors else None,
                split_valid=len(split_errors), within5=sum(int(e<5) for e in split_errors),
                mae=np.mean(np.abs(errors)) if errors else None,
                rmse=np.sqrt(np.mean(np.square(errors))) if errors else None)
