# Technical Architecture — Ford Intelligence (Public-Safe Cloud Deployment)

## 1. Two-Tier Zero-Cost Cloud Topology

- **Frontend Tier (`frontend/` on Vercel Hobby Free Tier):**
  - **Framework:** Next.js `16.4.6` (App Router, Turbopack), React `19.1`, TypeScript `5.8`, Tailwind CSS v4 (light-theme default `#F4F7FA` / `#FFFFFF` with accessible dark toggle).
  - **Visualization & 3D:** Apache ECharts `6.1.0` + Three.js / React Three Fiber (`23` validated `.glb` meshes + `12` Wikimedia Commons photos). Build-time Google Fonts network dependency removed from `layout.tsx` (`--font-inter` / `--font-mono` CSS stacks) for deterministic offline/CI builds.
  - **Cold-Start Resilience (`src/lib/api.ts`, `src/context/IntelligenceContext.tsx`, `src/components/layout/AppShell.tsx`):** Fires an initial `/health` wakeup check; automatically retries transient `502`/`503`/`504` and network errors across `4` attempts (`65s` request budget); surfaces a warmup banner only when startup exceeds `1.8s`.
  - **Asset & Route Caching:** `frontend/vercel.json` serves static `/assets/*` with `max-age=31536000, immutable` alongside security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).

- **Backend Tier (`backend/` on Render Free Docker):**
  - **Runtime (`deployment/Dockerfile.backend`):** Non-root `appuser` inside `python:3.12-slim` serving FastAPI `0.165.0`, Starlette `1.10.0`, Pydantic `2.14.4` (`CVE-2026-133429` resolved), scikit-learn `1.8.0`, Pandas `2.2.3`, NumPy `2.3.5`, ReportLab `5.1.3`, and Uvicorn `0.48.0`.
  - **512 MB Container Memory Optimization:** `--workers 1`, `OPENBLAS_NUM_THREADS=1`, `OMP_NUM_THREADS=1`, `MKL_NUM_THREADS=1`, `NUMEXPR_NUM_THREADS=1`, `LOKY_MAX_CPU_COUNT=1`. Keeps resident container RAM cleanly inside Render Free (`512 MB`).
  - **No External Postgres (Supabase / Neon):** All artifacts are deterministic read-only statistical summaries, trained model weights (`model.joblib`), and compact synthetic demonstration CSVs (`backend/data/demo/`), avoiding external connection latency and DB free-tier pause limits.

---

## 2. Public-Safe Data Boundary (`IS_PUBLIC_DEMO_MODE`)

| Component | Local Verified Mode (`PROCESSED` present) | Public Cloud Mode (`ford-intelligence-deploy`) |
|---|---|---|
| **Interactive Explorer & Scatter (`/market`, `/analytics`)** | `17,811` cleaned historical listings | **`1,800` Synthetic Demonstration Records** (`listing_id >= 900001`, explicitly labeled synthetic) |
| **Strict Cohort Benchmarks (`/benchmark/evaluate`, `train`)** | All train cohorts (`n >= 30` pass, `<30` abstain) | **`101` permitted `n >= 30` k-anonymous aggregate cohorts** (`0` singleton cells stored) |
| **ML Inference (`/estimator`, `/predict`, `/fleet`)** | Real `model.joblib` + full lookup | Real `model.joblib` + pure mechanical `model_taxonomy.json` (`0` scraped prices) |
| **Holdout Queue & Residuals (`/benchmark/holdout`, `/residuals`)** | `3,563` held-out test records | **`369` Synthetic Holdout Demo Samples** (`listing_id >= 910001`, `Cache-Control: no-store`) |
| **Preserved Research KPIs (`/findings`, `/lab`, `/evidence/summary`)** | Executed `summary.json` & `evaluation.json` | Executed `summary.json` & `evaluation.json` (`0.9430` R², `817.82` MAE, `-5.46%` slope) |
| **Raw CSV Download (`/api/v1/export.csv`)** | Enabled | **Disabled (`HTTP 403`)** via `ENABLE_PUBLIC_RAW_EXPORT=false` |

---

## 3. Caching & Security Middleware (`backend/ford/api.py`)

- **`Cache-Control: no-store, private`:** Enforced on `/health`, `/api/v1/listings`, `/api/v1/benchmark/holdout*`, `/api/v1/evaluation/residuals`, `/api/v1/export.csv`, `/api/v1/valuation/evaluate`, `/api/v1/report.md`, and `/api/v1/report.pdf` (zero public CDN caching of row-level or user evaluation payloads).
- **`Cache-Control: public, max-age=300, stale-while-revalidate=900`:** Applied on immutable aggregate/catalog `GET` endpoints (`/api/v1/metadata`, `/api/v1/vehicles*`, `/api/v1/evaluation`, `/api/v1/quality`, `/api/v1/evidence/summary`).
- **CORS & Abuse Protection:** Explicit `ALLOWED_ORIGINS` + optional `ALLOWED_ORIGIN_REGEX` (`allow_credentials=False`), `MAX_REQUEST_BYTES=1048576` (`413`), bounded sliding-window rate limiter (`MAX_RATE_BUCKETS=2048`, `RATE_LIMIT_PER_MIN=60` in `render.yaml`), `ENABLE_PUBLIC_API_DOCS=false`, and safe non-traceback `500` JSON handler.
