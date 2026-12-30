"""Named engineering units. Bounds also protect interactive numerical work."""
from math import isfinite, exp

CHOICES = {
    "lossMode": ["Automatic", "Manual"],
    "ends": ["Bare leads", "Mated ends"],
    "method": ["fusion", "polish"], "ports": ["1×2", "2×2"],
    "launch": ["A", "B", "Coherent", "Incoherent"],
    "solver": ["Waist modes", "Specified κ"],
    "polishModel": ["Supplied transfer", "Mode overlap"],
    "profile": ["Uniform", "Linear shoulders", "Cosine shoulders", "Custom",
                "Exponential taper", "Hot-zone taper"],
    "grid": [20, 32, 48],
    "dispersion": ["Fixed", "Silica shift"],
}

# Default, minimum, maximum, unit
FIELDS = {
    "wave": (1550, 400, 2400, "nm"), "power1": (1, 0, 10000, "mW"),
    "power2": (1, 0, 10000, "mW"), "phase": (0, -360, 360, "°"),
    "join": (5.2, 0, 500, "mm"), "waist": (20, 1, 500, "µm"),
    "pitch": (16, 0.01, 500, "µm"), "medium": (1, 1, 2, ""),
    "transition": (1, 0, 250, "mm"), "kappa": (.2, 0, 1000, "rad/mm"),
    "detune": (0, -1000, 1000, "rad/mm"),
    "angle": (90, 0, 180, "°"), "offset": (0, -5000, 5000, "µm"),
    "gap": (0, 0, 100, "µm"), "film": (0, 0, 100, "µm"),
    "adhesive": (1.45, 1, 3, ""), "roughness": (10, 0, 10000, "nm"),
    "correlation": (0.2, .001, 100, "µm"),
    "filmExtinction": (0, 0, 1, ""),
    "jointExtinction": (0, 0, .01, ""),
    "waistRms": (0, 0, 1000, "nm"),
    "shoulder": (10, .01, 500, "mm"),
    "endOffset": (0, 0, 50, "µm"), "endTilt": (0, 0, 15, "°"),
    "endGap": (0, 0, 500, "µm"), "matingMfd": (0, 0, 200, "µm"),
    "cross": (10, 0, 100, "%"),
    "scatterRate": (0, 0, 10000, "dB/µm²"),
    "thermo": (0, -1000, 1000, "10⁻⁶/K"),
    "speedRef": (0, 0, 1000, "mm/s"), "heatRef": (0, 0, 4000, "°C"),
    "speedGain": (0, -1000, 1000, "%/(mm/s)"), "heatGain": (0, -100, 100, "%/°C"),
    "speedLoss": (0, -1000, 1000, "dB/(mm/s)"), "heatLoss": (0, -100, 100, "dB/°C"),
    "processLoss": (0, 0, 100, "dB"),
    "pitchRatio": (1, .001, 1, ""),
    "lengthBias": (0, -500000, 500000, "µm"),
    "radiation": (0, 0, 100, "dB"), "absorption": (0, 0, 100, "dB"),
    "other": (0, 0, 100, "dB"), "reflection": (0, 0, 100, "%"),
    "temperature": (20, -273, 3000, "°C"), "furnace": (0, 0, 4000, "°C"),
    "duration": (0, 0, 86400, "s"), "zone": (0, 0, 500, "mm"),
    "pull": (0, 0, 1000, "mm"), "speed": (0, 0, 1000, "mm/s"),
    "cooling": (0, 0, 10000, "°C/s"),
}
for i in "12":
    for key, spec in {
        "length": (1, .00001, 100000, "m"), "core": (8.2, .1, 1000, "µm"),
        "clad": (125, 1, 2000, "µm"), "ncore": (1.449, 1, 3, ""),
        "nclad": (1.444, 1, 3, ""), "atten": (.2, 0, 100, "dB/km"),
        "connector": (0, 0, 100, "dB"), "bend": (0, 0, 100, "dB"),
        "bendRadius": (0, 0, 10000, "mm"),
        "bendTurns": (0, 0, 1000, "turns"),
        "r": (25, .1, 10000, "mm"), "depth": (57, .001, 1000, "µm"),
    }.items():
        FIELDS[key+i] = spec

DEFAULTS = {k:v[0] for k,v in {**FIELDS, **CHOICES}.items()}
DEFAULTS.update(notes="", custom="0, 1, 1, 0", polarization="Unspecified", material="Silica example", curve=None)
CURVE_AXES = ("r1","r2","depth1","depth2","angle","gap","offset","film","roughness","wave")


def reference(c, axis):
    keys = set(CURVE_AXES) | {"medium","adhesive","material","temperature","polarization","dispersion"}
    keys.update(k+i for k in ("core","clad","ncore","nclad") for i in "12")
    if c["lossMode"] == "Automatic":
        keys.update(("lossMode","correlation","filmExtinction","jointExtinction","ends","endOffset",
                     "endTilt","endGap","matingMfd","scatterRate"))
    return {key:c[key] for key in sorted(keys-{axis})}


def check_curve(c):
    curve = c["curve"]
    if curve is None:
        return
    if not isinstance(curve,dict) or curve.get("axis") not in CURVE_AXES:
        raise ValueError("Invalid response curve.")
    axis = curve["axis"]
    pts = curve.get("points")
    if not isinstance(pts,list) or not 2 <= len(pts) <= 200:
        raise ValueError("Supply at least two distinct calibration positions.")
    previous = -1e9
    for row in pts:
        if (not isinstance(row,list) or len(row)!=3 or
                not all(type(v) in (float,int) and isfinite(v) for v in row)):
            raise ValueError("Invalid response curve samples.")
        x, total, coupled = row
        if not (FIELDS[axis][1] <= x <= FIELDS[axis][2] and previous < x
                and 1e-10 <= total <= 1 and 0 <= coupled <= total):
            raise ValueError("Calibration points must be ordered and passive.")
        previous = x
    if c["method"] == "polish":
        if curve.get("fixed") != reference(c,axis):
            raise ValueError("Fixed conditions changed. Clear the response curve or restore its reference conditions.")
        if not pts[0][0] <= c[axis] <= pts[-1][0]:
            raise ValueError(f"{axis} is outside the measured range {pts[0][0]}–{pts[-1][0]}.")


def config(params):
    if not isinstance(params, dict) or params.keys()-DEFAULTS.keys():
        raise ValueError("Unrecognized configuration fields.")
    c = DEFAULTS | params
    for k, (_, lo, hi, unit) in FIELDS.items():
        x = c[k]
        if type(x) not in (float, int) or not isfinite(x) or not lo <= x <= hi:
            raise ValueError(f"{k} must be between {lo} and {hi} {unit}.")
    for k, options in CHOICES.items():
        if c[k] not in options:
            raise ValueError(f"Invalid {k}.")
    for k in ("notes", "custom", "polarization", "material"):
        if not isinstance(c[k], str) or len(c[k]) > 4000:
            raise ValueError(f"Invalid {k} text.")
    for i in "12":
        if c["core"+i] >= c["clad"+i] or c["ncore"+i] <= c["nclad"+i]:
            raise ValueError(f"Fiber {i} needs a smaller core than cladding and a higher core index.")
    if c["ports"] == "1×2":
        c["launch"] = "A"
    if c["method"]=="polish" and c["polishModel"]=="Mode overlap":
        if c["curve"]:
            raise ValueError("Clear the measured curve before choosing mode overlap.")
        if any(c[k+"1"] != c[k+"2"] for k in ("core","ncore","nclad")):
            raise ValueError("Mode overlap requires matched cores and indices.")
    if c["method"] == "fusion":
        if c["profile"] in ("Exponential taper","Hot-zone taper") and c["solver"]!="Waist modes":
            raise ValueError("Use waist modes for a dimensioned taper.")
        if c["profile"]=="Hot-zone taper":
            pull = c["pull"] or c["speed"]*c["duration"]
            if not c["zone"] or not pull:
                raise ValueError("Enter a hot zone and pull distance or speed × duration.")
            if pull+c["zone"]>500:
                raise ValueError("Hot zone plus pull exceeds 500 mm.")
            c["transition"] = pull/2
            c["join"] = c["zone"]+pull
            c["waist"] = c["clad1"]*exp(-pull/(2*c["zone"]))
            c["pitch"] = c["waist"]*c["pitchRatio"]
            if c["waist"] < 1 or c["pitch"] < .01:
                raise ValueError("Hot-zone estimate falls below the solver diameter or pitch range.")
        if (c["heatGain"] or c["heatLoss"]) and not (c["furnace"] and c["heatRef"]):
            raise ValueError("Set furnace and reference temperatures for thermal calibration.")
        if c["join"] > 1000*min(c["length1"], c["length2"]):
            raise ValueError("Join exceeds fiber length.")
        if c["pitch"] > c["waist"] or c["waist"] > min(c["clad1"], c["clad2"]):
            raise ValueError("Require pitch ≤ waist lobe diameter ≤ cladding diameter.")
        if c["solver"] == "Waist modes":
            if any(c[k+"1"] != c[k+"2"] for k in ("clad","core","ncore","nclad")):
                raise ValueError("Symmetric waist requires matching fibers. Use specified κ and Δβ for unequal guides.")
            if c["medium"] >= c["nclad1"]:
                raise ValueError("Waist index must exceed the surrounding index.")
        if c["profile"] in ("Linear shoulders","Cosine shoulders","Exponential taper") and c["transition"]*2 > c["join"]:
            raise ValueError("Two transitions must fit inside the join.")
    check_curve(c)
    return c
