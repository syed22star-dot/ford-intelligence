# Ford Intelligence — Enterprise Automotive Market Analytics & ML Decision Support

**Author & Data Scientist:** Syed Tahir Ahamed R  
**Dataset Source:** Aditya Desai — *"100,000 UK Used Car Data set"* (Ford subset, Kaggle; originating from public UK used-car classifieds, `SHA-256: 373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`)  
**Target Zero-Cost Cloud Stack:** GitHub Free Private Repo · Vercel Hobby (`https://ford-intelligence-sigma.vercel.app`) · Render Free Docker (`https://ford-intelligence-api.onrender.com`)  
**Hosted DB Decision:** None required — `model.joblib` (`367 KB`), permitted k-anonymous cohorts (`n >= 30`), and public-safe synthetic demonstration files load strictly read-only in memory (`166.2–173.1 MiB` single-worker host RSS measured after edits, targeting Render Free `512 MiB` RAM).

> *Public Release Governance & Independence Disclosure: Independent automotive analytics product; not affiliated with or endorsed by Ford Motor Company. Preserved research KPIs reflect documented historical findings (`17,811` cleaned records across `23` Ford models, `0.9430` holdout R², `817.82` MAE). Because upstream classifieds redistribution rights for raw scraped source files could not be legally established from Kaggle's `CC0` tag alone, **zero scraped listing rows or singleton cohorts are hosted in this public deployment repository**. Interactive explorer, residual, and queue pages run on **explicitly labeled Synthetic Demonstration Records** (`1,800` demo profiles + `369` demo holdout samples) alongside genuine trained ML scoring and `101` permitted `n >= 30` aggregate cohorts.*

---

## 1. Public-Safe Data Governance & Asset Compliance

- **Dataset Licensing Resolution:** Kaggle `"100,000 UK Used Car Data set"` (`adityadesai13`) originates from third-party UK classified portals subject to anti-scraping Terms of Service and UK/EU database rights. To ensure lawful public hosting at `₹0`:
  - Excluded `data/raw/*.csv`, `data/processed/listings.csv`, `holdout_predictions.csv`, `holdout_benchmark_evaluation.csv`, and `ford.sqlite` from both runtime images and Git history.
  - Filtered `analytics/results/training_cohort_benchmarks.csv` strictly to **`n >= 30` (`101` k-anonymous cohorts)** (`0` singleton cells).
  - Kept bulk raw export (`POST /api/v1/export.csv`) disabled (`HTTP 403`) via `ENABLE_PUBLIC_RAW_EXPORT=false` and enforced `Cache-Control: no-store, private` on all listing/holdout/residual routes.
- **Third-Party Media & Neutral Branding:**
  - Removed `15` unverified Sketchfab thumbnail previews (`assets/previews/`) and omitted Power BI captures containing individual row tables (`Pages 01 & 06`) from the public web gateway (independent `ford-bi-showcase-deploy` and `.pbix/.pbip` files stay untouched).
  - Retained `12` verified Wikimedia Commons photos (`CC0` / `CC BY 4.0` / `CC BY-SA 4.0`) + `23` validated `.glb` models (`16` CC0 clean-room Blender builds + `7` CC BY 4.0 Sketchfab assets).
  - Replaced OEM-style italic `"Ford"` oval badges with a neutral geometric `FI` emblem (`FordBrandEmblem.tsx`, `reports.py`) alongside visible non-affiliation disclosures.
- **Security Patching:** Upgraded `pydantic==2.14.4` (patching `CVE-2026-133429`), paired with `starlette==1.10.0`, `fastapi==0.165.0`, `pillow>=13.0.0`, `reportlab>=4.2.0`, and `0` npm production vulnerabilities (`npm audit --omit=dev`).

---

## 2. Preserved Research Results (`n = 17,811` Cleaned Snapshot)

| Model Pipeline | 5-Fold Mean CV R² | Holdout R² (`n=3,563`) | Holdout MAE | Holdout RMSE | Median AE |
|---|---:|---:|---:|---:|---:|
| **`hist_gradient_boosting` (Selected)** | **0.9343** (`±0.0038`) | **0.9430** | **817.82** | **1,145.17** | **607.11** |
| `linear_onehot` (34 features) | 0.8441 (`±0.0101`) | 0.8577 | 1,351.29 | 1,808.69 | 1,084.48 |
| `ridge_onehot` | 0.8440 (`±0.0099`) | — | — | — | — |
| `linear_ordinal` (8 features) | 0.7378 (`±0.0067`) | 0.7549 | 1,740.33 | 2,373.51 | 1,321.59 |

- **Covered Strict Cohort Comparison (`n=2,078` eligible, `n >= 30` peers):** ML MAE `763.04` vs Cohort Median `856.68` vs Linear `1,197.76`; OOF `90th` percentile band `±1,738.56` (`90.04%` holdout empirical coverage).
- **Econometric & Matched-Cohort Findings:** `-5.46%` within-spec mileage association per `+10,000` units (`n=15,083`, `145` groups); `+10.04%` adjacent-year premium (`92` cohorts, `98.91%` positive); `100%` negative matched mileage-band shifts (`71` pairs).

---

## 3. Application Routes (`15` Analytics-First Responsive Modules)

- **Analytics, Econometrics & Valuation First:** `/` Executive Analytics Overview & Optional Lazy 3D · `/market` Synthetic Demo Explorer · `/statistics` · `/compare` · `/estimator` Live ML Inference · `/deal-analyzer` Strict `n >= 30` Cohorts + Synthetic Demo Queue · `/lab` ML Benchmarks · `/fleet` Batch Scorer & PDF · `/findings` · `/governance` Source & License Ledger · `/bi-reports` Independent Power BI Previews.
- **Optional 3D & Media Appendix (Lazy-Loaded + Auto Lightweight Mode on Mobile/Slow Connections):** `/showroom`, `/showroom/[slug]`, and `/showroom/experience` keep heavy `.glb` loading deferred behind a lightweight poster mode until explicitly requested on weak phones or slow networks, with all `12` Wikimedia photos and `23` `.glb` creator credits displayed directly on vehicle cards.

---

## 4. External Review & Validation Status

- **Current Status:** `0` external reviews logged. All metrics reflect reproducible 5-fold cross-validation and held-out split (`n = 3,563`) testing on the cleaned snapshot. Feedback quotes are intentionally withheld until 3–5 real pricing peers / users test the live deployment (`1-line reviewer notes to be added post-walkthrough`).

---

## 5. Architecture & Cloud Deployment Docs

- [Technical Architecture (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [Cloud Deployment, Auth Steps & Audit Ledger (`docs/DEPLOYMENT.md`)](docs/DEPLOYMENT.md)
- [Security & Governance Audit (`docs/PRE_PUBLIC_RELEASE_AUDIT.md`)](docs/PRE_PUBLIC_RELEASE_AUDIT.md)
