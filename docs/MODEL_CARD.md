# Model Card — Ford Asking-Price Estimator

## Model Overview

- **Selected Pipeline:** `hist_gradient_boosting` (`ColumnTransformer(StandardScaler(NUM), OneHotEncoder(CAT))` -> `HistGradientBoostingRegressor(max_iter=250, learning_rate=0.08, max_leaf_nodes=31, min_samples_leaf=20, l2_regularization=1, random_state=42)`)
- **Target Variable:** `price` (historical listed asking price in dataset units)
- **Inputs (8 features):** `model`, `year`, `transmission`, `mileage`, `fuelType`, `tax`, `mpg`, `engineSize`
- **Data Partition:** 14,248 training / 3,563 historical holdout (80/20 split, `random_state=42`); 5-fold training CV for model selection

## Recorded Performance

| Pipeline | 5-Fold CV R² (±SD) | CV MAE | Holdout R² | Holdout MAE | Holdout RMSE |
|---|---:|---:|---:|---:|---:|
| Linear Regression (One-Hot) | 0.8441 (±0.0101) | 1,366.82 | 0.8577 | 1,351.29 | 1,808.69 |
| Linear Regression (Ordinal) | 0.7378 (±0.0067) | 1,742.63 | 0.7549 | 1,740.33 | 2,373.51 |
| Ridge Regression (One-Hot) | 0.8440 (±0.0099) | 1,366.84 | CV-only | — | — |
| Histogram Gradient Boosting | 0.9343 (±0.0038) | 824.53 | 0.9430 | 817.82 | 1,145.17 |

- **Benchmark-Eligible Subset (`n = 2,078`):** Linear MAE `1,197.76` vs. Comparable Cohort Median MAE `856.68` vs. Gradient Boosting MAE `763.04`.
- **Heuristic Error Band:** `±1,738.56` (90th percentile of absolute training out-of-fold residuals; observed holdout coverage `90.04%`). This is a global heuristic spread, **not** a calibrated individual prediction interval.

## Limitations & Failure Modes

- **Internal Random Split:** Evaluated on a random 80/20 split from one historical snapshot; not validated across future time periods or external markets.
- **High-Price & Sparse Segment Risk:** Holdout MAE increases to `1,799.73` (`20–30K`, bias `-841.99`, `n=163`) and `2,404.47` (`30K+`, `n=21`). Sparse segments (`Hybrid n=5`, `Electric n=0`, `Mustang n=15`, `Escort/Ranger/Transit Tourneo` absent from holdout) carry elevated or unmeasured prediction risk.
- **R² Interpretation:** R² reflects proportion of variance explained relative to the mean baseline, **not** percentage prediction accuracy.
