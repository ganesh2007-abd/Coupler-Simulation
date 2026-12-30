# Coupler Studio

A local optical workbench for 1×2 and 2×2 fiber couplers. Use measured dimensions to explore fused tapers, characterize side-polished crossings, study tolerances and compare predictions with optical power meters.

**[Download Coupler Studio for Windows x64](https://github.com/ganesh2007-abd/Coupler-Simulation/releases/latest/download/CouplerStudio.exe)** · [Release notes and SHA-256 checksum](https://github.com/ganesh2007-abd/Coupler-Simulation/releases/latest)

Double-click **CouplerStudio.exe**. The first launch can take a few seconds while it unpacks. Your default browser opens the simulator on this PC. Keep the small Coupler Studio window open. Use **Open in browser** to reopen the tab and **Exit** to stop the app. No Python, Git, installer or internet connection is required after downloading.

The executable is unsigned. Windows may show a publisher warning. Download only from this repository's Releases page and check the file against the published checksum with `Get-FileHash .\CouplerStudio.exe -Algorithm SHA256` in PowerShell. Follow your organization's software policies.

Saved runs belong to the browser profile and local address. Use **Export → Configuration and results · JSON** to move a run to another PC or browser.

### Your first simulation

1. Choose **Take a tour** on the home page or **Start tour** when you first enter the studio. Use **Previous** and **Next** or the arrow keys to move between tips. Press **Esc** to leave. **Guide** replays the tour for the current workspace and includes a **Reference** link.
2. In **Parameters**, try the example as supplied or set **Input power A** to 10 mW. Select **Run simulation**.
3. Read the two output powers and the largest loss. **Output split** describes how the delivered power divides between the outputs. **Power efficiency** tells you how much of the input reached them.
4. Close the summary to explore the animation, chart and loss budget. **Summary** in Simulator reopens the latest result. Changing a selector updates the calculation quietly.

**Research prototype.** Defaults are illustrative. Automated tests check the implementation. No fabricated coupler has been validated with this software.

### Comparing published measurements

Run `python literature_check.py local/literature-inputs.json --shoulder-mm 8.5 --transfer` to include a separate reference calibration comparison. Each held-out device uses the mean optical correction inferred from the other devices. The test includes mesh and length sensitivity checks and a constant predictor. Two targets of 50% cannot establish general accuracy. See [Lab validation](docs/LAB.md) for the new fusion calibration and separate right-angle crossing analysis.

To reproduce the revised comparison, run `python literature_check.py local/literature-inputs.json --shoulder-mm 8.5`. The comparison writes a separate CSV with the original and revised runs. The assumed per-side shoulder length comes from half the reported elongation for the first device and half the difference between total and waist length for the second. The script also varies shoulder length by ±10%. The polished check uses a cladding-matched liquid plus an air control.

The revised one-reference speed check assumes loss in dB proportional to speed and keeps the same coupling phase. The additional two-reference check estimates slopes for loss and phase on the first branch of sin²(κL) and drops both references from scoring. These are retrospective comparisons on the same publications. Use independent device measurements to establish predictive accuracy.

Run `python literature_check.py local/literature-inputs.json` with a local file in the format shown in [the synthetic test fixtures](tests/test_literature_check.py). The top-level keys are `waists`, `speed` and `polish`. Each object also needs a `source` URL. The tool writes an adjacent CSV of inputs, targets, predictions and absolute errors. Measurements and generated reports stay local.

* [Hernández-Arriaga et al., Figs. 3–4](https://doi.org/10.1109/JSEN.2016.2629281) provide balance points in water. The original check represents the waist as two equal touching lobes, omits tapered transitions and varies grid density and waist length. Only the nominal default-grid runs count toward mean error.
* [Shuai et al., Table 1 and Figs. 2–5](https://doi.org/10.1007/s11771-007-0050-z) provide a draw-speed comparison. One calibration row fixes κL and aggregate loss. A 1 mm equivalent length and the default wavelength are placeholders for specified κ. The original model treats speed as metadata. Conflicting caption losses are reported separately for the same devices.
* [Uematsu et al., Fig. 11](https://doi.org/10.1109/JPHOT.2023.3293657) compare aligned polished fibers. The test checks the change in cross power divided by input when one radius changes. Fixed transfer cannot reproduce radius sensitivity. This comparison leaves a 90° crossing untested.

## Run from source on Windows

Install 64-bit Python 3.12 with the Windows Python launcher. Double-click **start.cmd** or run `.\start.cmd` in PowerShell. First launch creates a project-local virtual environment and installs NumPy and SciPy from PyPI. Subsequent runs can work offline. Open [Coupler Studio](http://127.0.0.1:8766/) if the browser does not open. Keep the console open during use and press Ctrl+C to stop. Use `.\start.cmd --port 8770` if another application occupies the port.

For Linux or macOS with Python 3.12 and compatible binary wheels:

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

The service binds only to loopback. No cloud account, Node build, external fonts or GPU required. Use a recent Chromium browser. Do not expose the development server on a network.

## First experiment

**Manufacturing losses** starts in **Automatic** for new designs. Measure the taper shoulder length for fusion, or the surface finish and block geometry for polishing. Select **Mated ends** only if the test includes connectors. The results show optical efficiency to five decimal places and the lost power. Select **Manual** to turn off the additional estimates. Existing runs saved before v1.4 open in Manual mode. See [loss assumptions and measurement guide](docs/AUTOMATIC_LOSSES.md).

Choose **Set parameters** on the overview to configure the device, or **Open studio** to see the default simulation. **3D lab** opens the current joint in a larger viewer. The workspaces share your setup during the session. Use **Save run** to keep a result across reloads. Click the Coupler Studio logo to return to the overview, where **Methods** opens either manufacturing animation.

**Light playback.** Click **Run simulation** to launch a pulse from the active inputs in the top view. The two numbers beside the scrubber follow the brightest pulse, cyan for fiber 1 and amber for fiber 2. Pause, replay, drag the slider or adjust the speed. **Loss markers** toggles the three regional callouts. Select **Largest loss** to inspect each contribution on both fibers. The section view is static. When reduced motion is enabled, press Play to start.

**Inspect the joint.** Choose **Full screen** in the animation header and **Zoom to joint** beside the zoom controls. Either works independently. Double-click the diagram to switch between detail and overview. The close-up loops just the join. In the fused view, click along a fiber to pause at that position and read the two guided powers. Arrows point toward the gaining fiber. In a polished crossing, scrub past the center to compare the incoming and outgoing powers. Click **Joint loss** for the per-fiber breakdown. Losses are regional totals. The markers cannot locate a physical defect.

Use the wheel in full screen, pinch on a touch screen, or press the + and − controls to change magnification. Drag to pan. Reset view recenters the current diagram. **Overview** returns to the whole coupler. **Exit** or Esc leaves full screen. Browsers without native full screen use the available viewport.

**Watch manufacturing.** Select the fabrication method and open **Manufacturing 3D** above the diagram. Each method has six steps. Pause and choose any step to hold a representative pose, or drag the timeline to a precise position. Drag the model to rotate it. Use **Full screen** and the zoom buttons to inspect a cut or the hot zone. **Finished joint** opens the corresponding 3D optical simulation. The sequence uses illustrative motion and compressed dimensions. It cannot determine furnace settings or predict the final geometry from a fabrication recipe.

**Monitor light during assembly.** Leave **Light estimate** enabled. Choose **Stretch** or **Join**, then play at 0.25× or scrub the timeline. Cyan and amber pulses follow the cores. Mint markers show power exchange and the red ring marks the joint loss allowance. The two miniature curves track coupling and excess loss through assembly. Single-input coupling is the fraction transferred to the other fiber before exit losses. Dual launches show the signed change in fiber 2 relative to total input. The split uses both external output powers. The result cards below the animation always describe the finished device.

**Rotate the joint.** In **Zoom to joint**, choose **3D joint**. Alternatively, zoom from the **3D** overview. Drag to rotate, Shift + drag to pan and select **End view** to look along fiber 1. Pause and scrub to compare a single position in 2D and 3D. The controls switch the cladding, core paths and light transfer on or off. Use **Spread apart** to see the opposed surfaces. It separates the drawing only. All readings still describe the assembled device.

In the fused view the moving arrows show local power exchange. The core paths are illustrative because the waist solver treats the glass as homogeneous. In the polished view a moving indicator connects the incoming and receiving arms at the crossing. Its direction uses the simulated net transfer. The schematic does not resolve the electric field or the exact route of light through the contact.

1. Choose 1×2 or 2×2 and a fabrication method. Select the wavelength, power, and launch. A 1×2 terminates the unused input. A 2×2 can launch either input or both. Coherent phase is specified at the start of the join.
2. Enter the fiber specifications. Use the small unit selectors to change display units. The five wavelength shortcuts are in nm. Numeric edits require **Run simulation**. Changing a preset or optical selector runs the current setup. A faded result belongs to the previous run.
3. **Fused taper** uses active fusion length, diameter of each waist lobe and spacing between lobe centers. Select the solver and the axial coupling profile. Try the default, then increase the mesh resolution and compare. Select **Exponential taper** for measured shoulders or **Hot-zone taper** for a constant heated-length estimate. Enter local speed and furnace corrections in **Process calibration** if measured.
4. **Side-polished** computes residual cladding, normal separation and projected face overlap. For near-parallel matched fibers choose **Mode overlap**. For a 90° crossing use a measured transfer fraction or fit a response curve. The default fraction is a demonstration. Radii are defined in [Model and parameter conventions](docs/MODELS.md).
5. Enter the fiber attenuation coefficient, length, and any bend radius and turns. The app calculates those losses. Expand **Measured loss allowances** only for independently characterized connector, additional bend or joint terms. Inspect powers, split, IL, excess loss, the residual and lead mode warnings. The geometry is a schematic. Drag to pan, or use 3D to rotate. The propagation graph shows computed powers before lumped joint and exit losses. Drag horizontally to zoom, Shift + drag to pan. Log view uses a floor of 10⁻¹⁰.
6. In **Design studies**, sweep one or two variables. For a 50:50 design, start with fusion length, a 50% output-1 target and the maximum allowed excess loss. Narrow the bounds around promising candidates and repeat. Test candidate sensitivity with seeded uniform tolerances. A grid optimum can miss narrow solutions.
7. In **Lab validation**, import a CSV or enter readings. Follow [Lab workflow](docs/LAB.md). Use **Save run** for named, local snapshots. Open a run, edit it and save under a new name to duplicate. Export JSON before clearing browser data.

## Files and reproducibility

* **Saved runs** live in browser local storage, separate per browser profile, host and port. JSON exports contain canonical units, all settings (including hidden inactive settings), solver output, warnings, trace, time and version. Import reruns with the installed engine. Store the original file for comparison.
* **Export** offers simulation JSON, CSV and a printable report. Select Save as PDF in the print dialog. Chart download saves SVG. A study or lab comparison has separate Results CSV and Analysis JSON controls. The latter includes analysis settings and any imported readings. Loading it as a run restores the underlying simulation only.
* Keep private data, reports, invention details and photos outside the public repository. `lab-data/`, `local/` and `reports/` are ignored. No data files are required to launch.
* [Research sources](docs/RESEARCH.md) · [Equations, limits and verification](docs/MODELS.md) · [Measurement protocol](docs/LAB.md).

## Script API

Run from the repository root in the virtual environment. Inputs are validated against `optics/config.py`. Missing inputs use illustrative defaults.

```python
from optics.engine import simulate
from optics.studies import study, measurements

setup = dict(ports="2×2", launch="A", wave=1550, waist=20, pitch=16, join=5.2)
r = simulate(setup, steps=480)
print(r["outputs"], r["excess"], r["warnings"])
s = study(setup, {"join": [0, 8]}, count=101, target=50, tolerance=1, max_loss=.5)
print(s["best"])
# measurements(setup, csv_text) uses the same format as Lab validation.
```

The server exposes GET `/schema`, JSON POST `/simulate`, `/study` and `/measure` with the Python keyword arguments. The UI streams study progress through `/study-stream`. At most two concurrent solver requests, 400 samples per study, 200 readings per comparison and 512,000 bytes per request. The optical engine is independent of the browser. Sparse mode results are cached in memory. A cancelled study stops as its client disconnects and a progress write fails.

## Build the Windows executable

For maintainers using 64-bit Python 3.12 on Windows, run the following in a clean checkout.

```powershell
py -3.12 -m venv local\windows-build
.\local\windows-build\Scripts\python.exe -m pip install --only-binary=:all: -r requirements-windows.txt
.\local\windows-build\Scripts\python.exe build_windows.py
```

The build creates `dist\CouplerStudio.exe` and `dist\CouplerStudio.exe.sha256`. Only the executable is needed to run the application. Third-party notices are available from the launcher. The default local port is 8766. If another program occupies that port, the launcher can select a free one.

## Developer checks

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m playwright install chromium --only-shell
.\.venv\Scripts\python.exe -m tests.browser_check
```

The browser test starts a temporary server and uses synthetic data in a fresh browser profile. The tests do not require laboratory records. Recheck scientific limits and repeat held-out validation after changing any physics module.

For an additional check of the 3D geometry, manufacturing stages and arrow calculations, run `node --test tests/*.test.mjs` with Node 24. The application itself does not need Node.
