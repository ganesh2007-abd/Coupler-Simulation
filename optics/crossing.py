"""Separate calibrated right-angle analysis. The two cross directions are summed."""
import csv
import io
from math import cos, radians, isfinite, log10
from statistics import mean

from .config import config


def crossing(params, data):
    """Analyze a fixed contact under linearly polarized input A.

    The plotted-data format has arbitrary units and cannot establish absolute
    transfer. For power meters, require both ends of the transverse fiber.
    """
    c = config(params)
    if c["method"]!="polish" or c["angle"]!=90 or c["launch"]!="A":
        raise ValueError("Use the 90° side-polished geometry with launch A.")
    reader = csv.DictReader(io.StringIO(data.strip().lstrip("\ufeff")))
    fields = set(reader.fieldnames or [])
    relative = fields == {"psi_deg","cross_sum_au"}
    required = {"id","set","psi_deg","wave_nm","input_mw","through_mw","plus_mw","minus_mw"}
    if not relative and not required.issubset(fields):
        raise ValueError("Use the crossing meter template or exactly psi_deg,cross_sum_au.")
    refs = [[],[]]
    seen, records = set(), []
    for i, row in enumerate(reader, 1):
        if i>5000:
            raise ValueError("Maximum 5000 rows per crossing.")
        psi = float(row["psi_deg"])
        if not -90<=psi<=90:
            raise ValueError("Polarization angle must be between −90° and 90°.")
        band = 0 if abs(psi)<=10 else 1 if abs(psi)>=80 else None
        if relative:
            name = str(i)
            group = "validation" if band is None else "calibration"
            value = float(row["cross_sum_au"])
            if not isfinite(value) or value<0:
                raise ValueError("Relative cross power must be finite and nonnegative.")
            through = None
        else:
            name,group = row["id"],row["set"]
            if not name or name in seen or group not in ("calibration","validation"):
                raise ValueError("Use a unique ID and calibration or validation for every row.")
            if float(row["wave_nm"]) != c["wave"]:
                raise ValueError("Match the configured wavelength.")
            power, straight, plus, minus = [float(row[k]) for k in
                                           ("input_mw","through_mw","plus_mw","minus_mw")]
            if not all(isfinite(x) and x>=0 for x in (power,straight,plus,minus)) or not 0<straight+plus+minus<=power:
                raise ValueError("Require nonnegative power readings and total output between zero and launch.")
            value = 100*(plus+minus)/power
            through = 100*straight/power
        seen.add(name)
        if group=="calibration":
            if band is None:
                raise ValueError("Use reference angles within 10° of horizontal or vertical.")
            refs[band].append((value,through))
        records.append((name,group,psi,value,through))

    if not all(refs):
        raise ValueError("Supply horizontal and vertical calibration readings.")
    # Simple convex interpolation preserves passivity. See Lei et al.,
    # Phys. Rev. Applied 11, 064041, Fig. 4(a), for the angular form.
    def endpoints(column):
        return [mean(pair[column] for pair in group) for group in refs]

    h,v = endpoints(0)
    if not relative:
        th,tv = endpoints(1)
    errors, control, rows = [], [], []
    constant = mean(pair[0] for group in refs for pair in group)
    for name,group,psi,value,through in records:
        weight = cos(radians(psi))**2
        estimate = h*weight+v*(1-weight)
        error = abs(estimate-value)
        if group=="validation":
            errors.append(error)
            control.append(abs(constant-value))
        out = dict(id=name,set=group,psi_deg=psi,cross_sum=value,
                   estimated_cross_sum=estimate,absolute_error=error)
        if not relative:
            pred_through = th*weight+tv*(1-weight)
            out.update(through_pct=through,estimated_through_pct=pred_through,
                       loss_db=-10*log10((through+value)/100),
                       estimated_loss_db=-10*log10((pred_through+estimate)/100))
        rows.append(out)
    return dict(rows=rows,valid=len(errors),relative=relative,horizontal=h,vertical=v,
                mae=mean(errors) if errors else None,baseline=mean(control) if control else None)
