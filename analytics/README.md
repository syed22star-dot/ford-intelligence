# Ford Automotive Market Intelligence | Decision-support evidence pack

This is an additive analysis package for the existing Ford project, not a replacement PBIP, frontend or deployed product. It provides executed analytical evidence and a specific implementation contract for Codex. The existing Windows-native report must be preserved and validated there.

## Reproduce

Python 3.11+ with `pip install -r requirements.txt` (tested with pandas 2.2.3, scikit-learn 1.8.0, statsmodels 0.14.6; see requirements for environment). Supply the original Ford CSV and the existing `Ford_Market_Intelligence_Handover.zip` (neither duplicated here).

```bash
python analyze.py --data "ford(1).csv" --handover Ford_Market_Intelligence_Handover.zip
```

The script checks the source hash against the existing evaluation metadata, verifies every held-out row and price against the stored prediction file, reconciles counts, and checks cohort eligibility and quartile ordering. It uses the same historical 80/20 split, not a new independent test dataset. ML predictions are reused, not retrained by this script. The original notebook established the linear-regression baseline.

## Read in order

- `FINDINGS.md`: executive brief and ten evidence-backed findings.
- `CODEX_IMPLEMENTATION.md`: practical dashboard/product acceptance contract.
- `results/summary.json`: machine-readable results.
- `results/training_cohort_benchmarks.csv`: reference cohort statistics (training records only).
- `results/holdout_benchmark_evaluation.csv`: held-out row-level benchmark and prediction evidence. `listing_id` is the sequential clean-row ID used in the earlier Python package; verify alignment before joining to local Power BI tables. It is not a VIN.
- `results/matched_mileage_cohorts.csv`, `matched_mileage_summary.csv`, `matched_year_cohorts.csv`: matched descriptive analyses on all clean records, not independent predictions.
- `results/model_risk_by_segment.csv`: held-out error, bias and coverage by segment. Bias = prediction minus actual. Relative MAE = MAE / segment median actual price, not MAPE or percentage accuracy. `low_sample` means fewer than 30 test records.
- `results/*_summary.csv`: whole-snapshot descriptive aggregates. Use underlying Listings DAX for dynamic slice statistics, not averages of precomputed medians.

## Scope and assumptions

Historical asking prices only, model years 1996–2020, no listing dates, sales outcomes, VINs, location, transaction prices, costs, trim or condition. Verify provenance, currency, mileage units, and publication rights before external release. No causal depreciation or demand claims. Engine size zero is retained for parity with the original pipeline but excluded from strict cohort and matched-specification analyses. Min 30 training comparables and min 20 per matched band are policy choices, not optimized or universal statistical thresholds. Empirical quartiles are descriptive, not calibrated prediction intervals. The cluster-robust regression CI assumes sufficiently independent groups and an appropriate log-linear specification; selection and omitted attributes limit generalization. Repeated comparisons use overlapping cohorts and should not be treated as independent hypothesis tests. Do not use the test set to tune the rule or model. Historical holdout has been examined previously; obtain fresh data for production validation.
