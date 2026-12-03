# Ford Intelligence — Test, Verification & Acceptance Matrix (v2.1)

**Latest v2.1 Verification Date:** 2026-12-01 (`2026-12-01T16:45:06Z` QA run)  
**Project Root:** `ford-intelligence/`  
**Release State:** **Verified Local Release (`v2.1`)** — frozen `v2.0` snapshot (`Ford_Intelligence_Frozen_Portfolio_Release_20261201`), upstream analytics/ML artifacts, and independent Power BI deliverable `Ford_Pricing_Intelligence_Decision_System_20261127/Ford_Command_Center_Frozen_20261128.pbix` (SHA-256 `8DF81F5E0CB4D69E2031A3226EDCE8C9E34EC98EAA362057F4947DEBB0EDB4C4`) preserved unmodified.

---

## 1. Automated Verification Summary (Latest v2.1 Run)

| Suite / Check | Scope | Result | Command / Artifact |
|---|---|---|---|
| Backend API & Parity Tests | 11 core API + 17 extended tests (`vehicles.json` 23-model capability/rig assertions, `#9840` canonical parity, 7 PDF types, `422` validation guards, rate limits) | **28 / 28 PASSED** (`60.16s`) | `pytest backend/tests -q` |
| Frontend Logic & Kinematics | 23 camera & audio profiles, overhead bounds, mobile aspect scaling, `Focus` cabin vs `22` exterior-detail gating, `drive_circuit` & `drift_demo` vs `brake`, valuation precheck | **PASSED** (`exit 0`) | `node --experimental-strip-types scripts/test_v21_frontend_logic.mjs` |
| TypeScript & ESLint Check | Strict typecheck & lint across all 15 Next.js routes & v2.1 components (`ShowroomHeroOpening`, `ShowroomEnvironments`, `VehicleVfxEffects`, `useDependentSpec`, etc.) | **PASSED** (`0` TS/lint errors) | `cd frontend && npx tsc --noEmit && npm run lint` |
| Next.js Production Build | Static & dynamic Turbopack compilation (`Next.js 16.4.6`) | **15 / 15 Built** (`exit 0`) | `cd frontend && npm run build` |
| Full 6-Stage Edge Browser & Audible QA Suite | Live `:8000` FastAPI + `:3005` Next.js production server across: [1] 6-shot `15.0s` Hero Arrival + reload; [2] P0 Edge/Ranger/Deal Analyzer `#9840`/Module Guide; [3] All 4 Room Overhead clearances + Free Orbit + Reset + Focus Cockpit + 22 exterior-only checks; [4] **All 23 / 23 models** live D3D11 WebGL (`42.8–61.6 FPS`, `0` errors); [5] **15 / 15 routes** (`0px` overflow), Light & Dark Market themes, CSV/MD/PDF HTTP `200`, Mobile `390x844` (`0px` overflow); [6] Isolated SwiftShader fallback | **PASSED** (`23/23` models, `0` failures, `0` console/page errors) | `python -u scripts/qa_v21_browser_suite.py` (`qa-evidence/v2.1/qa_v21_runtime_report.json`) |
| Audible Video Walkthroughs (`H.264` + `AAC`) | 4 hardware-rendered Edge recordings muxed with live WebAudio PCM streams (`ffmpeg volumedetect` verified non-silent) | **4 / 4 Audible** (`-28.5` to `-40.4 dB` mean; peaks `-17.1` to `-19.4 dB`; `23` segments muxed in Tour) | `qa-evidence/v2.1/videos/01..04_*_audible.mp4` |
| Cold-Restart Launcher Verification | `start-local.ps1` / `stop-local.ps1` live `:8000/health` & `:3005` HTTP `200` + PID shutdown | **PASSED** | `.\start-local.ps1` / `.\stop-local.ps1` |
| glTF Schema & Blender Audits | `@gltf-transform/cli` validation (`23/23` passed, `0` errors) + Blender `5.3.0` geometry/grounding audit (`ground_offset_z_m: 0.0` on all 23) | **23 / 23 Inspected** (`gz=0.0m`) | `assets/registry/gltf_transform_validation.json`, `glb_geometry_audit.json` |

---

## 2. Frontend Production Route Inventory (`15` Routes · `Next.js 16.4.6`)

| Route | Mode | Experience Pillar & Workspace |
|---|---|---|
| `/` | Static (`○`) | Executive Platform Overview & Cinematic Mustang Carbon Atelier 3D Hero |
| `/showroom` | Static (`○`) | **1. Luxury Digital Showroom** — 23-Model Catalog & Body-Style Filter |
| `/showroom/experience` | Static (`○`) | **1. Luxury Digital Showroom** — Full-Viewport Immersive 3D Theater, Tech Overlays & Intelligence Cockpit |
| `/showroom/[slug]` | Dynamic (`ƒ`) | **1. Luxury Digital Showroom** — Individual Studio, Profile & Listings |
| `/compare` | Static (`○`) | **1. Luxury Digital Showroom** — Multi-Model Comparison Studio |
| `/market` | Static (`○`) | **2. Market Terminal** — Market Command Center |
| `/statistics` | Static (`○`) | **2. Market Terminal** — Econometric & Matched-Cohort Analytics |
| `/governance` | Static (`○`) | **2. Market Terminal** — Data Governance & 23-Model 3D Acquisition Ledger |
| `/estimator` | Static (`○`) | **3. Valuation Center** — Single-Vehicle Price Estimator & Non-Causal Sensitivity Simulator |
| `/deal-analyzer` | Static (`○`) | **3. Valuation Center** — Comparable Deal Analyzer & Anomaly Triage Desk |
| `/lab` | Static (`○`) | **3. Valuation Center** — Model Risk & Validation Lab |
| `/fleet` | Static (`○`) | **4. Fleet & Research** — Fleet Pricing & Batch CSV Studio |
| `/findings` | Static (`○`) | **4. Fleet & Research** — Executive Findings (`F01–F10`) & Ford India Appendix |
| `/bi-reports` | Static (`○`) | **5. BI Reports** — Independent Power BI 10-Page Reference Portal |
| `/_not-found` | Static (`○`) | Fallback Error Boundary |

---

## 3. Analytical & Model Parity Checks (Frozen Unmodified)

- **Dataset Cleaning (`ford/data.py`):** `17,966` raw -> `154` exact duplicates + `1` invalid model year (`2060`) removed -> **`17,811`** cleaned rows across **`23`** distinct trimmed model labels; **`51`** `engineSize == 0` rows retained in dataset and excluded from strict cohort comparables.
- **Portfolio Distribution:** Median **`11,289`**, mean **`12,269.88`**, Q1 **`8,999`**, Q3 **`15,295`**, range **`495–54,995`**. Fiesta (**`6,508`**), Focus (**`4,556`**), and Kuga (**`2,208`**) comprise `13,272` of `17,811` (**`74.52%`**).
- **Controlled Statistical Associations (`analytics/results/summary.json`):** Within-specification log-price regression shows **`-5.46%`** per `+10,000` mileage units (cluster-robust 95% CI **`-5.67%` to `-5.25%`**, `n = 15,083`, `145` groups, within R² `0.345`). Matched adjacent-year premium across `92` cohorts is **`+10.04%`** (`91/92` positive, IQR `6.58%–14.01%`). Matched mileage-band transitions (`71` pairs across 3 steps) are **`100%` negative** (`-5.24%`, `-6.00%`, `-10.53%`).
- **ML Evaluation (`artifacts/evaluation.json`):** 5-fold CV selected **`hist_gradient_boosting`** (mean CV R² **`0.9343`**, SD `±0.0038`); held-out (`n = 3,563`) R² **`0.9430`**, MAE **`817.82`** (-39.5% vs One-Hot Linear MAE `1,351.29`, R² `0.8577`), RMSE **`1,145.17`**. 90th-percentile OOF heuristic band half-width **`±1,738.56`**.
- **Verified Benchmark Worked Case `#9840`:** 2018 Fiesta, `1.0L` Petrol Manual, mileage `7,675`, asking price `16,495` -> **`271`** training peers (`0–9,999` band), median **`11,999`**, IQR **`11,000–12,999`**, gap **`+37.47%`** (`Above cohort Q3`), cross-checked ML prediction **`13,675.83`** (`OOF band 11,937–15,414`).

---

## 4. Final Requirement Classification Ledger

| Workstream | Status | Notes / Classification |
|---|---|---|
| FastAPI analytics, benchmarking, explainability, fleet batch & 7 PDF reports | **Verified v2.1** | `28/28` pytest passed; ML lifespan warmup & profile cache active |
| Next.js 16.4.6 / React 19 / Three.js 5-experience frontend (`15` routes) | **Verified v2.1** | `23/23` GLBs mounted in Edge D3D11 WebGL (`42.8–61.6 FPS`, `0` errors), `0px` mobile overflow, `4/4` audible `.mp4` videos |
| Native 3D Showroom Inventory (`23 / 23` local GLBs, `$0` spend) | **23 / 23 Accepted (v2.1)** | `Focus` (`1`) sculpted CC BY cabin; `Mustang` (`1`), CC0 builds (`16`), & `CC BY`/scan exterior assets (`5`) verified honest Exterior Detail showcases; `21 / 23` rigged wheels/lights/paint |
| Independent Power BI `.pbix` / `.pbip` Deliverable | **Frozen Unmodified** | `Ford_Command_Center_Frozen_20261128.pbix` (`8DF81F5E0CB4D69E2031A3226EDCE8C9E34EC98EAA362057F4947DEBB0EDB4C4`) |
| Public Cloud Hosting (`Vercel` + `Render`) & Power BI Service Publish | **Not Executed (Frozen Local)** | Templates (`deployment/`) retained for future user-authorized launch; zero cloud deployments performed |
