# Ford Intelligence — REST API Reference

Base URL: `http://127.0.0.1:8000` · Interactive OpenAPI / Swagger UI: `/docs` · Exported Spec: [`backend/docs/openapi.json`](../backend/docs/openapi.json) (`21` paths)

## Core & Preserved Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health status, cleaned row count (`17811`), selected ML pipeline (`hist_gradient_boosting`) |
| `GET` | `/api/v1/metadata` | Observed filter options (`model`, `fuelType`, `transmission`, `engineSize`), numeric ranges, prediction bounds, `small_sample_threshold: 30` |
| `POST` | `/api/v1/analytics` | Filter-responsive KPIs, group summaries, price histogram, deterministic scatter sample (max 1,200), correlations, caveats |
| `POST` | `/api/v1/listings` | Paginated, server-sorted historical listings explorer |
| `POST` | `/api/v1/predict` | Live scikit-learn asking-price prediction, 90th percentile OOF heuristic band, peer segment summary, and validation warnings |
| `POST` | `/api/v1/export.csv` | Download filtered cleaned rows as CSV |
| `POST` | `/api/v1/report.md` | Download filtered summary report as Markdown |
| `GET` | `/api/v1/evaluation` | Fixed 5-fold CV results, holdout scores, permutation importance, and error-band parameters |
| `GET` | `/api/v1/evaluation/residuals` | 3,563 held-out predictions/residuals, segment breakdowns, and 5-fold CV rows |
| `GET` | `/api/v1/quality` | Data-cleaning audit counts and source SHA-256 hash |

## Extended Commercial Decision-Support Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/vehicles` | Live stats for all 23 dataset models merged with `assets/registry/vehicles.json` (`16` active CC BY 4.0, `7` pending/quarantined) |
| `GET` | `/api/v1/vehicles/{model_name}` | Full analytical profile, histogram, year/fuel/transmission/engine/mileage splits, holdout risk, `typical_spec`, `inline_ml_estimate`, `inline_benchmark`, and 3D asset provenance metadata |
| `POST` | `/api/v1/analytics/deep` | Filter-responsive 6×6 correlation matrix, model box-plot quartiles, MPG comparisons, and top-model year curves |
| `POST` | `/api/v1/compare` | Side-by-side comparison for 2–4 distinct vehicle models with sample-size imbalance warnings |
| `POST` | `/api/v1/predict/explain` | Live ML prediction paired with single-feature sensitivity deltas against same-model baseline, deterministic mileage-decay curve, and model-year sweep (`RATE_LIMITED_PATHS`) |
| `POST` | `/api/v1/predict/batch` | Batch scoring for up to `200` vehicle rows with per-row error isolation, OOF heuristic bands, `priority_queue_summary`, per-row `action_priority` (`HIGH_ESCALATE`, `MEDIUM_CHECK`, `LOW_IN_BAND`, `ABSTAIN_SPARSE`, `REJECTED_INPUT`), `evidence_warning`, and strict 6-feature cohort screening (`RATE_LIMITED_PATHS`) |
| `GET` | `/api/v1/benchmark/holdout` | Filterable, paginated held-out benchmark triage queue (`n = 3,563`, strict training-only cohorts) supporting `min_abs_gap_pct`, `min_abs_ml_diff`, `priority_preset` (`extreme_above_q3`, `extreme_below_q1`, `ml_divergence`, `insufficient`), and `anomaly_summary` |
| `GET` | `/api/v1/benchmark/holdout/{listing_id}` | Detailed breakdown for any held-out listing (including verified worked example `#9840`) |
| `POST` | `/api/v1/benchmark/evaluate` | Evaluate any vehicle + asking price against strict 6-feature cohort (`n >= 30`, `engineSize > 0`) paired with live ML estimate |
| `GET` | `/api/v1/evidence/summary` | Executed statistical evidence (`summary.json`), matched mileage/year cohorts, segment risk, F01–F10 findings, and isolated Ford India appendix |
| `POST` | `/api/v1/report.pdf` | Generate downloadable PDF analytical reports (`market_overview`, `vehicle_valuation`, `vehicle_comparison`, `benchmark_deal`, `executive_findings`, `model_evaluation`, `fleet_batch`) |
