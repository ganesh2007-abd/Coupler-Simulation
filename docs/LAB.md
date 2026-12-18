# From the bench to a comparison

## Collect a reference

1. Give the specimen a unique identifier. Record fabrication method, measured dimensions, wavelength, polarization, instrument uncertainty, reference plane, termination and date. Keep the original measurements separate from analysis files.
2. Use input A only for meter comparison. Reference input power to the device input. Use the same linear units for both output meters and account for fixture loss consistently. The CSV requires mW. Convert dBm as 10^(dBm/10).
3. Record output 1 on the A fiber and output 2 on the B fiber. Check meter zero, saturation and the dark-port noise floor. The app rejects negative readings, no useful output and total output greater than input. Review uncertainties and reference planes instead of clipping measured values.
4. Enter fixed geometry and known losses. If measured attenuation already contains bending or connectors, omit duplicate allowances. Record conditions in Process record. Save a run before fitting if you want to compare the baseline.
5. In **Lab validation** enter readings or import UTF-8 CSV with exactly these required column names. Choose unique IDs and lower-case `calibration` or `validation` for each set. No rows are preloaded.

```csv
id,set,wave_nm,input_mw,out1_mw,out2_mw
```

Only independent validation rows contribute to MAE and RMSE. With no calibration rows the current simulation is compared unchanged. With no validation rows no validation score is shown. All readings in one import share current fiber, fixture, geometry and loss settings, except wavelength for the numerical waist solver or the one explicitly varied polished dimension below. Separate different designs into separate analyses. Use independent specimens when estimating manufacturing repeatability.

## Calibration

Mode overlap accepts validation rows including geometry or wavelength changes. To fit a polished response curve, switch to **Supplied transfer**. For fusion, the CSV fit adjusts residual loss only. Enter independently measured local speed and temperature coefficients in **Process calibration** and reserve additional devices for evaluation.

Calibration changes residual joint loss, and for side-polished devices the effective cross fraction. It does not change glass properties. Calibration rows must match the setup wavelength except for a designated wavelength curve.

* For a fused device compute the measured total divided by modeled useful power with **Other joint loss** set to zero. Average this factor over calibration rows, then convert it to dB. The result cannot correct an incorrect split.
* For a polished joint calculate full-through and full-cross reference output powers with residual loss zero and the entered input power. Divide the two meter readings by the corresponding references to obtain corrected gains u and v. Estimate total transmission T = mean(u + v) and coupled gain C = mean(v). Set other loss to −10 log₁₀ T and cross percentage to 100 C/T. Fits requiring gain or more than 100 dB of extra loss are rejected.
* To fit a polished response curve, append **one** extra CSV column from the table below. Supply at least two distinct calibration positions. Replicate readings are averaged at each position. Use a separate validation row between calibration positions to quantify interpolation error. For a wavelength curve, enter the same reading in `wave_nm` and `wave`.

| CSV column | Units |
|---|---|
| r1, r2 | mm of longitudinal curvature radius |
| depth1, depth2, gap, film, offset | µm |
| angle | degrees |
| roughness, wave | nm |

The curve linearly interpolates T and C, preserving nonnegative gains and T ≤ 1. It rejects extrapolation and changes to fixed joint conditions. It cannot capture unmeasured sharp resonances or interactions between two changing dimensions. External pigtail losses can be varied independently after fitting. If the fixture or assumptions about loss allocation change, refit from raw data. Applying a curve replaces the manual transfer and other loss controls until cleared. To test new readings at multiple positions, load the curve and use validation rows with the same axis column.

Use **Analysis JSON** before applying the fit to retain raw readings, split assignment, coefficients, input model, units, version and errors. Applying a fit transfers parameters into the simulator and starts a new run. A saved run alone does not retain the raw calibration CSV.

## Scores and design studies

Absolute errors and percentage errors use the measured value as denominator, with percentage undefined for a dark output. MAE and RMSE pool both output powers in mW across the held-out rows. Report sample count, range, systematic bias and measurement uncertainty alongside these scores. A fit to the training rows is not validation.

Grid search samples evenly including both bounds. It ranks the five closest valid candidates below the excess-loss limit, breaking ties by smaller excess loss. Pass requires the absolute output-1 split error in percentage points to be within tolerance as well. For two variables, the heatmap uses horizontal first variable and vertical second variable. Hover for values. Inspect the table for gaps and export exact numeric values.

Uniform tolerances use NumPy's seeded default random generator with independent, uniform bounds. The reported central 95% interval is the sample percentile range, not a confidence interval. Mean and population standard deviation use valid samples only. Yield includes invalid samples as failures. This is an assumed input distribution. Use real process statistics and additional samples before making production claims.
