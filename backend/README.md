# Ford Market Intelligence

Historical used-car listing analytics and a reproducible price-estimation service. Built from the supplied Ford CSV and corrected Ford regression validation notebook. This repository is the analytics/ML/backend handover, not a deployed website or a finished Power BI report.

## Status

| Component | Status |
|---|---|
| Data quality, cleaning and analysis | Executed |
| Original regression validation | Reproduced exactly |
| Four candidate pipelines and trained winner | Executed, artifact included |
| API, filtered analytics, prediction, CSV and Markdown report exports | Implemented and integration-tested locally |
| SQLite star schema and SQL queries | Executed, outputs included |
| Power BI M, DAX, theme, model/page design | Authored; Desktop validation pending |
| Frontend, public deployment, public BI link | Pending Antigravity/local account setup |
| Redistribution rights, unit confirmation | Pending source verification |

## Run locally (Python 3.13)

From the repository root, with the extracted bundled artifacts intact:

```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m pytest -q
python -m uvicorn ford.api:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` for the interactive Swagger interface; `/health` is the health check. Training is not required to start: the package includes the evaluated model and cleaned dataset. For Windows, if activation is blocked, run `.venv\Scripts\python.exe` directly. Only deserialize the trusted included model or a model you train yourself.

### Reproduce results

```bash
python -m ford.train
python sql/build.py
python -m pytest -q
```

`ford.train` writes the cleaned data, quality audit, training CV results, evaluated model, holdout predictions and feature permutation importance. It selects the highest training-fold mean R² before assessing the historical holdout. Ridge is CV-only; both historical baselines are reported on the same holdout. This holdout has previously been used in the supplied notebook; treat it as internal evidence, not fresh external validation.

The original validation used raw category labels, including leading spaces. Keep raw values through ML cleaning to reproduce the results; trim only on display. The API maps a normalized model name to its most frequent corresponding training label. Two raw Focus spellings are collapsed for display. The 51 zero engine-size rows are retained, flagged and discussed. Without unique vehicle IDs, exact deduplication is a reproducibility choice, not proof of repeated physical vehicles.

## Executed results (price units as supplied)

| Model | CV R² | Holdout R² | Holdout MAE | Holdout RMSE |
|---|---:|---:|---:|---:|
| Linear Regression, one-hot | 0.844089 | 0.857692 | 1351.29 | 1808.69 |
| Linear Regression, ordinal | 0.737835 | 0.754934 | 1740.33 | 2373.51 |
| Ridge, one-hot | 0.844012 | Not evaluated | — | — |
| Histogram Gradient Boosting | 0.934258 | 0.942952 | 817.82 | 1145.17 |

One-hot baseline adjusted R²: 0.856321, computed with 34 transformed features as in the supplied notebook. This formula is not applied to the boosting model. Training size 14,248; test size 3,563; seed 42; 5 folds. Model features exclude price. The prediction band uses the 90th percentile of absolute training out-of-fold errors (1,738.56 units), not a calibrated individual prediction interval. Observed coverage on this holdout was 90.04%.

## API

Base URL `/api/v1`; endpoints accept the same `Filters` payload (e.g. `{"models":["Fiesta"],"year_min":2017,"year_max":2018}`), except listings nests it inside `filters`, and prediction accepts vehicle attributes. Empty arrays mean all; bounds inclusive; filters AND across fields, OR inside lists.

| Method | Path | Output |
|---|---|---|
| GET | /health (root) | Health |
| GET | /metadata | Observed filters and valid model inputs |
| POST | /analytics | Summary, grouped counts/medians/IQR, distributions, scatter and correlations |
| POST | /listings | Paginated sorted listings |
| POST | /predict | Price estimate, heuristic band, peer segment, warnings |
| POST | /export.csv | Filtered data export |
| POST | /report.md | Filtered summary report |
| GET | /evaluation | Fixed CV/holdout metrics and feature importance |
| GET | /evaluation/residuals | Fixed holdout rows, segments and folds |
| GET | /quality | Cleaning audit |

Exact API schema: `docs/openapi.json`; real examples in `docs/sample_*.json`. Dashboard prices must use dataset units until provenance and currency are confirmed. No live data or transaction claims. SQL is a separate reproducible analytical store; the API computes filtered metrics with pandas. Do not claim the API queries a PostgreSQL database.

## Repository map

- `data/raw/ford.csv` original input; `data/processed/listings.csv` clean display table.
- `ford/` cleaning, training and FastAPI source.
- `artifacts/` model, metrics, predictions, tests, SQL database and query results.
- `sql/` normalized model and runnable analytical SQL.
- `powerbi/` Power Query, DAX, theme and Desktop build/QA instructions.
- `docs/` data dictionary, analytical findings, API contract, deployment and Antigravity handover.
- `tests/` automated API and data tests; Dockerfile for backend packaging.

## Deployment and publication

See `docs/DEPLOYMENT.md`. Keep the repository private and run locally until the dataset's original source, license/terms, price currency, distance units, and permitted redistribution are verified. The uploaded CSV has no source metadata or listing timestamps. The `.gitignore` intentionally excludes data and derived artifacts; after approval, use a private build artifact or explicitly include authorized assets so the Docker build can access them. Do not deploy an empty clone. Original project Colab link was provided by the user, but the attached validation notebook and CSV, not the remote notebook, were the basis of this build. No credentials are required for local use; no accounts have been accessed or changed.
