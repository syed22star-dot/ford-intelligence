# Ford Intelligence — Final Handover & Development Freeze

**Release Designation:** **`FINAL LOCAL PORTFOLIO RELEASE`** *(Subject to Owner Acceptance)*  
**Freeze Date:** 2026-12-03  
**Prepared & Built By:** **Syed Tahir Ahamed R** *(Data Scientist · Automotive Market Intelligence & ML)*  
**Development Freeze Policy:** No additional features, UI redesigns, ML retraining, Power BI edits, paid purchases, or cloud deployments executed.

---

## 1. Complete Application Feature Inventory (`15` Next.js Routes · `21+` FastAPI Endpoints)

| Pillar / Route | Implemented Capabilities |
|---|---|
| **`/` — Executive Overview & Hero Showcase** | `18.5s` 6-scene Mustang GT automatic arrival cinematic (Dark Ignition -> Optical Cabin Entry -> Unobstructed S550 Cockpit Tour -> Exterior Profile -> Drift/Smoke/Exhaust/Braking -> Flagship Reveal) with opaque zero-wireframe loading cover, `Play/Pause/Skip/Replay Showcase`, paint swatches, headlamp toggle, `Enable Engine Sound` + volume control (auto-shuts off on completion/navigation/tab switch), Blue Oval crest, **Key Analytical Points & Decision Design — by Syed Tahir Ahamed R (Data Scientist)**, high-contrast typography, and KPIs (`17,811` rows, `23` models, `57` Mustang listings). |
| **`/showroom` — 23-Model Digital Showroom** | Interactive catalog of all `23/23` dataset models with verified reference photos (`CC BY` attributions), provenance classification (`Tier-A Verified`, `Rigged & Articulated (21)`, `Disclosed Scans (2)`), `2.6s` per-vehicle engine audio previews across `8` engine families, body-style/search/sort filters, mobile progressive card cap, Comparison selection, and direct Inspector/Evaluator handoff. |
| **`/showroom/[slug]` — Vehicle Detail Studio** | Supports both clean slugs (`/showroom/mustang`) and prefixed slugs (`/showroom/ford-mustang`) across all `23` models; interactive Orbit/Camera/Lighting/Paint/Audio 3D viewport, price quartiles, model-year cross-section, powertrain breakdown, holdout risk summary, typical-spec pricing preview, and sample listings. |
| **`/showroom/experience` — Immersive 3D Theater** | Full-bleed viewport (`AppShell` sidebar hidden) featuring 4 architectural stages (`Carbon Atelier`, `White Gallery`, `Architectural`, `Outdoor`), `OverheadClearanceGroup` collision clamping, honest interior exploration (`Mustang` Representative S550 Cockpit CC0 Retrofit & `Focus` Sculpted CC BY Cabin; 21 Exterior Detail vehicles), complete driving circuits & return-to-origin behavior (`23/23` models including `Edge` & `Galaxy` scans without fake wheel spin), steering, wheel rotation, braking, hazard lights, multi-lobe exhaust combustion & tire-smoke VFX, `HQ Finish` Clearcoat toggle, `Static Photo` fallback, and integrated **Automotive Intelligence Cockpit** drawer. |
| **`/compare` — Comparison Studio** | Side-by-side 2–4 model comparison with inline 3D inspection, quantitative metrics matrix, ECharts IQR Boxplot (`Min / Q1 / Median / Q3 / Max`), overlapping model-year curves, powertrain fuel-mix stack, and Comparison PDF download. |
| **`/market` — Interactive Market Terminal** | Global cross-filtering across models, fuels, transmissions, engine sizes, years, prices, mileage, and MPG; dynamic filtered narrative; ECharts Treemap, Donut, Asking-Price Histogram, Model-Level Top-12 Boxplots, Mileage Scatter, Curves, Matrix, Paginated Listings, and CSV/Markdown/PDF exports. |
| **`/statistics` — Econometric Analytics** | Fixed whole-snapshot within-spec regression (`-5.46%` asking price per `+10k` mileage units, 95% cluster CI `[-5.67%, -5.25%]`, `n=15,083`), `71` matched mileage-band pairs (`100%` negative), `92` adjacent-year matched cohorts (`+10.04%` median) rendered via ECharts histogram + median line, and `6x6` correlation matrix. |
| **`/governance` — Data Governance & 3D Asset Registry** | Immutable source CSV SHA-256 (`373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`), `17,966 -> 17,811` deduplication/year-cutoff audit, 10-column data dictionary, dataset unit caveats, complete `23`-model 3D asset ledger with license/creator credits, and sync docs. |
| **`/estimator` — Price Estimator & Sensitivity Studio** | Locked `hist_gradient_boosting` single-vehicle inference (`0.9430` holdout R², `817.82` MAE), OOF 90th-pct heuristic error band (`±1,738.56`), dependent spec hydration, strict precheck & `422` validation blocking stale outputs/PDFs on invalid specs, single-feature sensitivity sweeps, and Valuation PDF export. |
| **`/deal-analyzer` — Deal & Anomaly Desk** | Strict 6-feature peer matcher (`model`, `year`, `fuelType`, `transmission`, `engineSize`, mileage band; `n >= 30`), worked Case `#9840` (`271` peers, median `11,999`, IQR `11,000–12,999`, `+37.47%`, ML `13,675.83`), clean `Abstained` handling on sparse segments, `3,563`-row Holdout Triage Queue with anomaly presets, invalid-input clear guards, and Benchmark Deal PDF export. |
| **`/lab` — Predictive Analytics Laboratory** | Four-pipeline 5-fold CV (`n=14,248`) & holdout (`n=3,563`) comparison table, identical-subset (`n=2,078`) ML vs comparable cohort MAE bar chart, ECharts `3,563`-point Actual vs Predicted scatter + `y = x` line, ECharts 45-bin residual histogram, permutation feature importance, segment risk table, and Model Card PDF export. |
| **`/fleet` — Fleet Pricing & Batch Studio** | Downloadable CSV template, up-to-200-unit CSV batch scorer isolating invalid rows without aborting valid units, priority triage queue, scored CSV download, and Fleet Batch PDF report. |
| **`/findings` — Executive Findings (`F01–F10`)** | Authored Data Science insights (**by Syed Tahir Ahamed R**), KPI summary strip, all `10` verified statistical/benchmarking/ML findings, isolated **Ford India Strategic Restructuring Case Study (`2021-09-09`)**, and Executive Findings PDF export. |
| **`/bi-reports` — Independent Power BI Portal** | Lossless 4K gallery (`1. Ford Command Center` `3840x4600` + `9` `3842x2161` `16:9` pages) captured directly from unmodified `.pbix`, lazy full-res loading with `640px` WebP thumbnails, Previous/Next/Selector/Thumbnail navigation, Full-Screen Viewer (`Zoom In/Out`, `1:1 Native`, `Fit`, drag pan, keyboard `ArrowLeft`/`ArrowRight`/`Escape`, PNG download). |

---

## 2. Final Architecture & Technology Stack

- **Frontend:** Next.js `16.4.6` (App Router + Turbopack), React `19.1.0`, TypeScript `5.8.2`, Tailwind CSS `4.1`, Apache ECharts `6.1.0`, Three.js `0.174.0` + React Three Fiber `9.1.2` + `@react-three/drei` `10.0.8`, Lucide icons, Web Audio API (`8`-family procedural powertrain synthesis), Custom geometric Blue Oval SVG brand identity & favicon (`icon.svg`).
- **Backend:** Python `3.12.10`, FastAPI `0.165.0`, Starlette `1.10.0`, Pydantic `2.13.5`, Uvicorn `0.48.0`, pandas `2.2.3` / scikit-learn `1.8.0` / joblib `1.5.3` / SQLite read artifacts, ReportLab (`>=4.2.0` / `5.1.2` runtime) generating vector Blue Oval + attributed multi-page PDF dossiers.
- **Independent Companion BI Deliverable:** Power BI Desktop `Ford_Command_Center_Frozen_20261128.pbix` + `Ford_Native_Reference.pbip` (strictly independent semantic model, DAX measures, and 10 report pages).

---

## 3. Summary of Cleanup & Optimization Changes

1. **Unified ECharts Engine & Removed `plotly.js-dist-min` (`-4,573.4 KB` JS):** Migrated all 5 remaining `<PlotlyChart>` charts in `compare/page.tsx`, `MarketResearchTabs.tsx`, `statistics/page.tsx`, and `lab/page.tsx` cleanly to Apache `<EChart>` (boxplots, `3,563`-row large scatter + `y = x` reference line, binned histograms w/ exact numeric `markLine`), added `data-echart-ready="true"`, added shared DRY helper `buildHistogramBins()` in `lib/format.ts`, and uninstalled `plotly.js-dist-min` + deleted `PlotlyChart.tsx` & `types/plotly.d.ts`.
2. **Patched Security Vulnerability & Resolved All ESLint Warnings:** Updated `cross-spawn` (`7.0.6 -> 7.1.2`) clearing `GHSA-ghv9-86vm-4v8m` (`0` vulnerabilities in `npm audit` and `npm audit --omit=dev`). Fixed missing `url` dependency in `VehicleRiggedModel.tsx` (`eslint src --max-warnings=0`: `0` errors, `0` warnings).
3. **Removed Obsolete/Orphaned Files & Unused Exports:** Deleted unreferenced `/assets/previews/ford-puma-coupe.jpg` (`11,064 B`), removed obsolete `"Awaiting 3D Asset (0)"` tab in `showroom/page.tsx` (replaced with real `Rigged & Articulated (21)` / `Disclosed Scans (2)` filters) + fixed mobile `bodyStyleFilter` slicing bug, removed unused exports (`formatYearRangeBadge`, `subscribeGlobalAudioPrefs`).
4. **Client Read Caching & Request Deduplication (`lib/api.ts`):** Added shared promise deduplication + immutable read cache for static GET endpoints (`metadata`, `vehicles`, `vehicleProfile`, `evaluation`, `residuals`, `quality`, `evidenceSummary`) and bounded LRU cache (`24` entries) for deterministic POST analytics (`analytics`, `deepAnalytics`, `compare`) with safe `AbortSignal` racing; removed duplicate cache map in `useDependentSpec.ts`.
5. **Slug Compatibility, Headings & Error Recovery UX:** Enhanced `slugToModelName()` to accept both `/showroom/mustang` and `vehicles.json` slugs (`/showroom/ford-mustang`), added semantic `<h1>` landmarks in `ShowroomExperienceClient.tsx` and `ShowroomHeroOpening.tsx` software fallback, removed duplicate module-level GLB preload, fixed literal backtick typography in `statistics/page.tsx`, added retry error banners on `lab`, `findings`, `governance`, and `showroom`, and caught PDF/CSV download errors cleanly across `market`, `compare`, `lab`, `findings`, `fleet`, `estimator`, and `deal-analyzer`.

---

## 4. Before-and-After Performance Measurements (Measured Locally on Production Builds)

| Metric | Before Final Polish (`Baseline`) | After Final Polish (`Freeze`) | Measured Change |
|---|---:|---:|---|
| **Total Frontend JS Chunks (`.next/static/chunks/*.js`)** | `7,953.4 KB` | **`3,380.0 KB`** | **`-4,573.4 KB` (`-57.5%`)** |
| **Largest Single JS Chunk** | `4,462.7 KB` (`plotly.js-dist-min`) | **`1,104.0 KB`** (`echarts`) | **`-3,358.7 KB` (`-75.3%`)** |
| **Static Public Assets (`frontend/public/assets`)** | `72` files (`17.27 MB`, `1` orphan) | **`71` files (`17.26 MB`, `0` orphans)** | `1` orphan removed cleanly |
| **Homepage `/` First Paint (`first-paint` / FCP)** | `2,888 ms` | **`1,172 ms`** | **`-59.4%`** (faster initial render) |
| **Homepage Init (`verify_brand_and_init.py`)** | `dom 114.4 ms`, `stage_ready 3,459.0 ms` | **`dom 85.3 ms`, `canvas 361.9 ms`, `stage_ready 3,075.2 ms`** | Faster stage readiness w/ `0` overlay bleed |
| **Statistics Route JS Heap (`/statistics`)** | `38.63 MB` | **`25.24 MB`** | **`-34.7%`** |
| **Estimator Route JS Heap (`/estimator`)** | `31.26 MB` | **`16.41 MB`** | **`-47.5%`** |
| **Predictive Lab JS Heap (`/lab`)** | `39.41 MB` | **`16.87 MB`** | **`-57.2%`** |
| **Fleet Pricing JS Heap (`/fleet`)** | `49.70 MB` | **`26.41 MB`** | **`-46.9%`** |
| **Market Terminal JS Heap (`/market`)** | `21.50 MB` | **`15.40 MB`** | **`-28.4%`** |
| **`npm audit` Production / Full Advisories** | `1` critical (`cross-spawn`) | **`0` vulnerabilities** | Patched cleanly |

*(Raw telemetry saved in `qa-evidence/v2.1/final_freeze/baseline_audit_report.json` & `after_audit_report.json`; after-build hardware Chromium Edge ran full WebGL Mustang on `/` in `5,759.6 ms` total to `networkidle` + `1.2s` settle.)*

---

## 5. Final Comprehensive Test Results (Executed Post-Final Edit)

| Check / Suite | Scope Verified | Exact Result |
|---|---|---|
| `eslint src --max-warnings=0` | Entire `frontend/src` | **PASSED (`0` errors, `0` warnings)** |
| `tsc --noEmit` | Full TypeScript type check | **PASSED (exit `0`)** |
| `npm run build` | All `16` Next.js App Router entries (`15` app routes + `_not-found`) | **PASSED (`16/16` built cleanly)** |
| `node scripts\test_v21_frontend_logic.mjs` | All `23` camera/audio/GLB version profiles, drive kinematics, & valuation state machine | **PASSED (`ALL v2.1 LOGIC UNIT TESTS PASSED SUCCESSFULLY`)** |
| `pytest tests -q` | FastAPI API endpoints, validation (`413`/`422`), benchmarking & ReportLab PDFs | **PASSED (`28 passed in 62.40s`)** |
| `python scripts\qa_v21_browser_suite.py` | 5-Act `/` opening, all `23/23` GLB models, driving circuits, overhead/interior views, `15` routes, dark/light, exports, mobile `390x844`, WebGL fallback, `4` muxed `.mp4` videos w/ verified audio | **PASSED (`Total 23-model checks: 23`, `4/4` audible videos, `Failures (0): []`)** |
| `verify_final_freeze.py` | Hardware WebGL across `15` routes (inc. `/showroom/ford-mustang`, `/showroom/ford-fiesta`), ECharts migrations (`0` Plotly elements), SPA nav memory loop, invalid-input stale guards (`estimator` + `deal-analyzer`), `#9840` PDF text parity, audio route/room/vehicle shutoff, `15` mobile routes | **PASSED (`failures: []`, `0` console/page/HTTP>=400 errors, `0px` mobile overflow)** |
| `scripts\verify_powerbi_portal_and_showroom.py` | All `10` Power BI snapshots (`3840x4600` + `9x 3842x2161`), lazy loading (`1` full-res + `10` thumbs), zoom/pan/`Escape`, mobile overflow, `HQ Finish` Showroom toggle | **PASSED (`failures: []`, `console_errors: []`, `page_errors: []`)** |
| `verify_brand_and_init.py` | Blue Oval SVG emblem count (`4`), GLB `<link rel="preload">` on `/`, Tahir attribution & insights, PDF `2` pages (`9,584 B`), zero overlay ghosting (`overlay_still_in_dom: false`) | **PASSED** |
| Immutable Frozen PBIX SHA-256 | `Ford_Command_Center_Frozen_20261128.pbix` | **`8DF81F5E0CB4D69E2031A3226EDCE8C9E34EC98EAA362057F4947DEBB0EDB4C4` (Verified Unchanged)** |

---

## 6. Remaining Known Limitations

1. **Historical Listing Scope (`17,811` Rows, `1996–2020`):** Cleaned historical asking prices only — never realized transaction values or live dealer quotes. Raw CSV omits currency, odometer distance, and MPG units (externally corroborated as GBP / statute miles / Imperial MPG).
2. **Stylized Representative Procedural Tier (`16` Models) & Fixed Scans (`Edge`, `Galaxy`):** `16` clean-room Blender procedural vehicles are explicitly labeled `Stylized Representative` (CC0), `Edge`/`Galaxy` scans lock paint and wheel spin (`accepted_with_disclosures`), and only `Mustang` (CC0 S550 retrofit) and `Focus` (sculpted CC BY cabin) support cabin interior views (`21` focus on exterior details).
3. **Illustrative Engine Audio (`23 / 23`):** All engine-family Web Audio profiles are explicitly labeled `illustrative_web_audio_synthesis` rather than dyno recordings.
4. **Strict Benchmarking Coverage (`n >= 30`):** Strict 6-key peer matching intentionally abstains on `41.68%` of holdout rows and sparse segments (e.g. `Ranger` single-year `2013`, Hybrid `n=22`, Electric `n=2`, zero-engine rows).
5. **Local Showcase Scope:** No live cloud deployment or Power BI Service publish performed.

---

## 7. Deployment Readiness Checklist

- [x] Zero secrets, API tokens, or credentials committed (`0` hits in static secret scan; `.env.example` templates only).
- [x] Production `npm audit` & `npm audit --omit=dev` clean (`0` vulnerabilities across `437` dependencies).
- [x] Strict backend request guards active (`MAX_REQUEST_BYTES=1 MiB`, `RATE_LIMIT_PER_MIN`, `ALLOWED_ORIGINS`, Pydantic `extra="forbid"`, security response headers).
- [x] Versioned GLB & Power BI asset URLs (`?v=<sha10>`) served with `public, max-age=31536000, immutable`.
- [x] Container & platform configs prepared (`deployment/Dockerfile.backend`, `Dockerfile.frontend`, `docker-compose.yml`, `render.yaml`, `vercel.json`).
- [ ] **Owner Sign-Off Required Before Public Launch:** Legal clearance of scraped raw classifieds CSV for `/api/v1/export.csv` (see §8).

---

## 8. Dataset & Asset Publishing Restrictions

- **Used Car CSV Dataset (`backend/data/raw/ford.csv`, SHA-256 `373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`):** Unverified commercial/public redistribution rights; confirm source licensing or disable raw row export (`/api/v1/export.csv`) before public deployment.
- **CC BY 4.0 3D Models & Photographs (`assets/registry/LICENSES_AND_ATTRIBUTIONS.md`):** Must retain visible creator credit & CC BY 4.0 license links for `Mustang`, `Focus`, `EcoSport`, `C-MAX`, `Grand C-MAX` (derived from `Dejo`), `Edge`, `Galaxy`, and Wikimedia photography.
- **CC0 Procedural Models (`16` Models):** Clean-room Blender geometry (`$0` spend); keep non-photorealistic representative disclosure.
- **Independent Trademarks:** Keep explicit non-affiliation notice with Ford Motor Company on all UI & PDF views.

---

## 9. Required Hosting Resources (When Ready to Deploy)

- **Frontend Hosting:** Vercel Pro (`$20/mo` for commercial/public portfolio; Hobby `$0` strictly non-commercial) — Next.js static + CDN delivery for `17.26 MB` assets and `3.38 MB` total JS chunks.
- **Backend API Hosting:** Render Starter/Standard (`$7–$25/mo`, `512 MB–2 GB` RAM, Docker runtime using `deployment/Dockerfile.backend`) — avoids Render Free cold-start sleep (`15m`) and supports concurrent `scikit-learn` + `ReportLab` requests.
- **Optional Independent BI Service:** Power BI Pro / Fabric capacity only if owner elects separately to publish `Ford_Command_Center_Frozen_20261128.pbix`.

---

## 10. Local Startup & Shutdown Instructions

- **Quick Start (Windows):** Run `.\start-local.ps1 -OpenBrowser` (or double-click `start-local.bat`) inside `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence`.
- **Clean Shutdown:** Run `.\stop-local.ps1` inside `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence`.
- **Live Local URLs:** Frontend `http://127.0.0.1:3005/` · Showroom Theater `http://127.0.0.1:3005/showroom/experience` · Power BI Portal `http://127.0.0.1:3005/bi-reports` · API Health `http://127.0.0.1:8000/health` · OpenAPI Swagger `http://127.0.0.1:8000/docs`.

---

## 11 & 12. Updated Acceptance Archive & Preserved Versioned Release Backups

- **Preserved Prior Frozen Backups (Untouched):**
  - `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\Ford_Intelligence_Frozen_Portfolio_Release_20261201\` *(and `.zip`)*
  - `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\Ford_Intelligence_v2.1_Release_20261201\` *(and `.zip`)*
- **Updated Acceptance Review Package:** `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence\PRODUCT_ACCEPTANCE_REVIEW.zip` (screenshots, 4 audible videos, 23 engine `.wav` previews, Power BI before/after comparisons, ECharts freeze evidence, JSON reports, live generated PDFs).
- **Final Freeze Release Snapshot + Checksums:** `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\Ford_Intelligence_Final_Freeze_20261203\` *(and `.zip`)* containing `RELEASE_MANIFEST_FINAL_FREEZE.json` and `RELEASE_SHA256_CHECKSUMS_FINAL_FREEZE.txt`.
