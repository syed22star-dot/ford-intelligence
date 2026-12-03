# Pre-Public Release Security, Governance & Deployment Readiness Audit

**Audit Date:** 2026-12-03  
**System Status:** **FINAL LOCAL PORTFOLIO RELEASE** (Subject to Owner Acceptance)  
**Author & Data Scientist Attribution:** Syed Tahir Ahamed R (`Data Scientist · Automotive Market Intelligence & ML`)

---

## 1. Security & Dependency Audit

### Frontend Dependencies (`npm audit` & `npm audit --omit=dev` in `ford-intelligence/frontend`)
- **Audit Summary (`437` packages after cleanup & patching):** **`0 critical`, `0 high`, `0 moderate`, `0 low`** (`0` total vulnerabilities).
- **Remediation Applied in Final Pass:** Upgraded `cross-spawn` (`7.0.6 -> 7.1.2`) to resolve `GHSA-ghv9-86vm-4v8m`, and uninstalled `plotly.js-dist-min` (`4,462.7 KB` chunk eliminated cleanly after migrating all charts to `echarts`).

### Backend Runtime & Python Packages (`backend/requirements.txt`)
- **Prior Baseline OSV Scan (`17` core & transitive packages):** `0` known advisories recorded against pinned runtime versions; zero dependencies modified in the final freeze pass.
- **Pinned Production Versions (`backend/requirements.txt`):** `fastapi==0.165.0`, `starlette==1.10.0`, `anyio>=4.16.0`, `idna>=3.20`, **`pydantic==2.14.4`** (upgraded from `2.13.5` to resolve `CVE-2026-133429`), `uvicorn==0.48.0`, `pandas==2.2.3`, `numpy==2.3.5`, `scipy==1.17.0`, `scikit-learn==1.8.0`, `joblib==1.5.3`, `pillow>=13.0.0`, `reportlab>=4.2.0`.
- **Restricted Row Purge & Caching Controls (`ford-intelligence-deploy`):** Scraped row datasets (`listings.csv`, `holdout_predictions.csv`, `holdout_benchmark_evaluation.csv`, `ford.sqlite`), `n < 30` sparse cohort buckets, `15` unverified `assets/previews/`, and Power BI row-table captures (`Pages 01 & 06`) are completely excluded from Git history and runtime containers. Interactive explorer/holdout/residual routes serve synthetic demo samples with `Cache-Control: no-store, private` and `POST /api/v1/export.csv` gated (`HTTP 403`).
- **Neutral Branding:** Trademark-style `"Ford"` Blue Oval SVG crests replaced cleanly with neutral `"FI"` telemetry emblem (`FordBrandEmblem.tsx`, `reports.py`).
- **Application Security Controls (`backend/ford/api.py`):**
  - **Payload Size Guard:** `MAX_REQUEST_BYTES` (`1 MiB` default) -> `HTTP 413`.
  - **Sliding-Window Rate Limiting:** Enforces `RATE_LIMIT_PER_MIN` (`180/min` local default) -> `HTTP 429` + `Retry-After: 60`.
  - **Strict Input Validation:** Pydantic `ConfigDict(extra="forbid")`, `allow_inf_nan=False` -> `HTTP 422`.
  - **CORS & Security Headers:** Explicit origin allowlist (`ALLOWED_ORIGINS`, `allow_credentials=False`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`.
  - **No Secret Leakage:** Regex secret scan across `frontend/src`, `backend/ford`, `deployment`, `.github`, and `scripts` returned **`0` hits**. `NEXT_PUBLIC_API_BASE_URL` contains only the non-secret API origin. Raw CSV (`backend/data/raw/*.csv`) is excluded via `.dockerignore`.

---

## 2. Dataset, 3D Asset & Intellectual Property Governance

| Asset Class | Current Frozen Status | Pre-Public Release Requirement |
|---|---|---|
| **Used Ford CSV Dataset** (`17,966` raw -> `17,811` cleaned, SHA-256 `373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`) | Ready for local portfolio presentation (external Kaggle source indicates GBP / statute miles / Imperial MPG; CSV header omits units) | Confirm upstream classifieds terms of service, public raw CSV redistribution rights, currency units, and odometer distance units before exposing raw downloads (`/api/v1/export.csv`) on a public URL (`docs/DATASET_PROVENANCE_AND_UNITS.md`). |
| **Luxury Benchmark & CC BY 4.0 Native GLBs (`5` Models)** (`Mustang`, `Focus`, `EcoSport`, `C-MAX`, `Grand C-MAX` LWB adaptation) | `CC BY 4.0` artist credits preserved + lawful derivative adaptation (`Dejo` base for C-MAX / Grand C-MAX); Blender `5.3.0` reconstructed & `gltf-transform validate` passed (`0` errors) | Keep visible creator + CC BY 4.0 attribution (`assets/registry/LICENSES_AND_ATTRIBUTIONS.md`, `/governance`). |
| **Photogrammetry Scans w/ Disclosures (`2` Models)** (`Edge`, `Galaxy`) | `CC BY 4.0` Polycam scans (`Giz`, `agent`); grounded, cleaned & validated (`0` errors) | Keep fixed wheels and locked paint swatch disclosures visible (`accepted_with_disclosures`). |
| **Clean-Room Stylized Procedural Builds (`16` Models)** (`Fiesta`, `Kuga`, `Ka+`, `Mondeo`, `B-MAX`, `S-MAX`, `KA`, `Puma`, `Tourneo Custom`, `Grand Tourneo Connect`, `Tourneo Connect`, `Fusion`, `Streetka`, `Escort`, `Ranger`, `Transit Tourneo`) | `CC0 / Proprietary-free` Blender `5.3.0` builds (`$0` commercial spend; explicit UI badge `Stylized Representative`) | Keep explicit `stylized_representative_reconstruction` badge & non-photorealistic disclosure. Optional replacement by artist assets stays tracked in `docs/CREATOR_OUTREACH_REGISTER.csv`. |
| **Ford Motor Company Trademarks & Strategy Appendix** | Neutral `FI` telemetry badge (`FordBrandEmblem.tsx`, `reports.py`) + non-affiliation notice visible in sidebar footer, Governance, and PDF exports; India Restructuring (`2021-09-09`) isolated | Retain independent non-affiliation disclaimers across UI & PDFs so zero OEM endorsement is implied on a public site. |
| **Independent Power BI Deliverable** | Unmodified `Ford_Command_Center_Frozen_20261128.pbix` (`SHA-256: 8DF81F5E0CB4D69E2031A3226EDCE8C9E34EC98EAA362057F4947DEBB0EDB4C4`) + 10 lossless PNG captures (`frontend/public/assets/powerbi/`) | Keep Power BI independent from web backend; publish to Power BI Service separately only when explicitly authorized. |

---

## 3. Unresolved Public Deployment Blockers & Practical Resolutions

1. **Raw Dataset Legal & Unit Clearance (`/api/v1/export.csv`):** Before public internet exposure, either obtain redistribution confirmation for scraped classifieds data or disable `/api/v1/export.csv` while retaining aggregated analytics, ML estimator endpoints, and summary PDFs.
2. **Public HTTPS Environment Variables:** Set production `ALLOWED_ORIGINS=https://<frontend-domain>` on the backend service and `NEXT_PUBLIC_API_BASE_URL=https://<backend-domain>` on the frontend host.
3. **Always-On Backend Memory Headroom:** Render Free tier (`512 MB` RAM) sleeps after 15m idle and sits close to concurrent `scikit-learn` + `pandas` + `ReportLab` memory usage; configure Render Starter/Standard (`$7–$25/mo`, `1–2 GB` RAM) before sharing widely.
4. **Portfolio Commercial Hosting Tier:** Vercel Hobby is restricted to non-commercial evaluation; use Vercel Pro (`$20/mo`) or self-hosted container deployment if used commercially.
