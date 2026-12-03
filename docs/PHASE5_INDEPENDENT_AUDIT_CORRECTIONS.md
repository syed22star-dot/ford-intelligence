# Ford Intelligence — Phase 5: Independent Audit Corrections & Product Acceptance Summary

- **Audit Date:** 2026-11-29
- **Dataset Scope Preserved Unmodified:** `17,811` cleaned historical Ford used-vehicle listings (`1996–2020`, `23` models, SHA-256 `373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`), `hist_gradient_boosting` (`0.9430` holdout R², `817.82` MAE), and frozen Power BI `.pbix`/`.pbip` deliverables under `Ford_Pricing_Intelligence_Decision_System_20261127/`.

---

## 1. Audited Defects Resolved & Verified

| Original Audit Defect | Root Cause Verified | Implemented Resolution | Verification Result |
|---|---|---|---|
| Empty chart in Price Estimator (`05-estimator`) | Async `plotly.js-dist-min` chunk loaded after data resolved + `...layout` overwrite | Replaced estimator quartile bracket with synchronous `EChart` (`Q1`, `Median`, `Q3`, `Band`, `ML Estimate`) + hardened `PlotlyChart` cached loader & `data-plotly-ready` attribute | Verified live pixel variance across all `<canvas>` elements on `/estimator` & SVG traces on `/lab` (`e2e_verify.py`) |
| Empty dark 3D viewport on Fiesta profile (`03-showroom-fiesta`) | Sketchfab `<iframe>` overlaid dark backdrop immediately before streaming external scene | Layered verified Ford Fiesta photo (`1280×800`) / studio preview beneath `<iframe>` (`opacity-0` -> `opacity-100` `onLoad` fade) + status pill | Verified `img.complete && naturalWidth > 200` + active `iframe` in headless Playwright |
| Poor Fiesta homepage preview & low-contrast badges | Old thumbnail + translucent overlay badges over dark bodywork | Bundled 12 normalized verified Wikimedia Commons automotive photos (`93.7%` dataset volume) + crisp high-contrast overlay pills & gradient scrim | Inspected rendered `01-home-desktop.png` & `02-showroom-desktop.png` directly |
| Mobile Showroom vertical bloat (`10,716 px`) | Unpaginated stacked 23 cards at `390px` | Dense 4-column desktop grid (`Showing 23 of 23`) + mobile default 6-card slice with `Show All 23 Models` toggle | Reduced `showroom-mobile.png` to `390 × 3,236 px` with `0 px` horizontal overflow |
| Executive Findings PDF table overflows margins | Unwrapped string cells + `colWidths=None` in `reports.py` | Rebuilt `reports.py` on strict `178 mm` A4 printable grid, `Paragraph`-wrapped cells, vector charts, and `Page X of Y` running chrome | Visually inspected every rasterized PDF page (`pypdfium2`); zero clipping across all 7 PDFs |
| Benchmark PDF omitted Q1–Q3 & naive KPI dump | `api.py` flattened first 12 dict scalars only | Server-side enrichment inside `report.pdf` guarantees subject spec grid, `Q1–Q3`, strict peer `n`, vector valuation scale, sensitivity drivers & peer listings; Fleet PDF paginates all rows (>40) | `test_phase5_pdf_quality_and_peer_listings` + visual PDF inspection (`benchmark_deal` 2p, `fleet_batch` 3p) |
| Cross-model Fiesta spec leak (`Showroom -> Deal Analyzer/Estimator`) | `?model=` kept Fiesta's `1.0L / 7,675 mi / 16,495` spec | `?model=` & model switcher hydrate `typical_spec` via `/api/v1/vehicles/{model}` before running benchmark/ML | Verified `/deal-analyzer?model=Mustang` (`2018 Ford Mustang 5.0L Petrol`) & `/estimator?model=Focus` (`2017`) |
| Excessive vertical sprawl & technical clutter on `/` | Long stacked visual walls + API token/R² jargon on homepage | Transformed `/`, `/market`, `/statistics`, and `/lab` with executive summary hero + focused research tabs + dynamic live slice insight narrative; moved token mechanics to `/governance` | Verified cleanly across refreshed desktop & mobile screenshots (`1,091–1,569 px` desktop heights on key analysis workspaces) |
| Power BI desktop chrome in portal gallery | Raw Power BI Desktop window captures (`Auto recovery`, ribbon, editing panes) | Generated cropped presentation exports in `frontend/public/assets/pbi-clean/` while leaving `Ford_Pricing_Intelligence_Decision_System_20261127/` untouched | Verified `/bi-reports` (`15-bi-reports-desktop.png`) & clean `05-powerbi-previews` bundle |

---

## 2. Final Verification Metrics (Executed After Final Edit)

- **Backend Test Suite (`pytest -v`):** `25 passed, 1 warning in 26.74s` (including multi-page 75-row fleet PDF pagination, `Q1–Q3` / `Recommended Reviewer Action` / `Page X of Y` text validation, and exact `12` peer listings extraction).
- **Frontend Build Checks:** `tsc --noEmit` (`0` errors), `eslint src` (`0` errors, `0` warnings), `next build` (`14` routes compiled cleanly), `npm audit` (`0` vulnerabilities across `508` dependencies).
- **Playwright E2E Suite (`tests/e2e_verify.py`):** `12` route/feature checks passed, `0` console errors, `0` page errors, `<canvas>` non-transparent pixel checks + `[data-plotly-ready="true"] svg.main-svg` bounding checks passed, Mustang/Focus cross-model context hydration passed.
- **Commercial End-to-End Workflows (`tests/verify_phase4_workflows.py`):** `J1` through `J5` passed (`0` console/page errors).
- **Native Three.js/R3F GLB Runtime (`tests/verify_native_glb_runtime.py`):** Synthetic PBR coupe GLB fixture verified (`4024.8 ms` mount, 5 camera presets, swatches, studio backdrops, `0 px` mobile overflow).
- **Endpoint Latencies (`tests/measure_performance.py`):** `/benchmark/evaluate` `p50 110.86 ms`, `/report.pdf` `p50 159.31 ms`, `/predict/explain` `p50 115.77 ms`, all 13 SSR routes `6.47–55.62 ms`.

---

## 3. Historical Phase 5 Snapshot (`2026-11-29`, Superseded by `v1.3.0` / `2026-12-01`)

> **Superseded Asset Count Note:** Item 1 below records the pre-acquisition Phase 5 state (`0 / 23` GLBs). Under the reconciled `v1.3.0` state ([`3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md`](3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md)), **`6 / 23`** native GLBs (`Mustang`, `Focus`, `EcoSport`, `C-MAX`, `Edge`, `Galaxy`) are now downloaded, reconstructed in Blender `5.3.0`, and bundled, leaving **`17 / 23`** unacquired (`$0` spent).

1. **Local Native 3D GLB Models (`0 / 23` bundled as of `2026-11-29`):** `SKETCHFAB_API_TOKEN` was unset during Phase 5 prior to v1.3.0 ingestion.
2. **Historical Source Scope & Unit Provenance:** Dataset spans 1996–2020 asking prices without transaction sale timestamps, VINs, trim levels, or verified unit/redistribution documentation (`price`, `mileage`, `mpg` source conventions remain unverified). Outputs are strictly informational decision support, not live market valuations.
3. **Power BI Service Auth & Public Deployment:** Power BI Service interactive iframe requires organizational tenant authentication (`NEXT_PUBLIC_POWERBI_REPORT_URL`); application remains local-only as requested.
