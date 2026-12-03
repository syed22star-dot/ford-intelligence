# Ford Intelligence — Phase 6 Analytical Integrity & Asset Completion Report

**Completion Date:** 2026-11-29  
**Scope:** Canonical valuation contract enforcement (P0), analytical presentation refinements (P1), honest 3D asset verification (P2), rendered PDF & UI verification, and acceptance package rebuild (P3).

---

## 1. P0 — Canonical Valuation Contract & Case `#9840` UI/API/PDF Parity

### Root Cause Resolved
Previously, `/api/v1/report.pdf` accepted partial payloads and silently defaulted omitted vehicle specification fields (`mileage=20000`, `transmission="Manual"`, `fuelType="Petrol"`, `tax=145`, `mpg=55.4`, `engineSize=1.0`) while retaining caller-supplied headline numbers (`ml_estimate=13675.83`). On Case `#9840`, this produced mixed outputs (`mileage=20,000`, `308` peers, median `10,600`, Q1–Q3 `10,000–11,211`, `+55.6%` deviation, heuristic band `10,707–14,184` around `12,445.82`) alongside `13,675.83`. `tests/build_review_package.py` also transmitted partial dictionaries lacking full specification fields.

### Implementation Summary
- Added additive canonical endpoint `POST /api/v1/valuation/evaluate` and server-side validator `_evaluate_canonical_report_payload` / `_resolve_canonical_subject` in `backend/ford/api.py`.
- Partial specifications without an authoritative `listing_id` now fail with `HTTP 422` (`Incomplete vehicle payload...`) instead of substituting hidden defaults.
- Stale/mixed snapshot metrics (`predicted_price`, `ml_estimate`, `heuristic_lower`, `heuristic_upper`, `comparable_count`, `benchmark_median`, `benchmark_p25`, `benchmark_p75`, `diff_pct`) that contradict recomputed canonical metrics are rejected with `HTTP 422`.
- Passing `listing_id` resolves authoritative vehicle specs and asking price directly from the cleaned snapshot, rejecting any contradictory overrides.
- Evaluations with and without asking price are explicitly separated (`asking_price_benchmark` vs `ml_estimate_only` with `(No Asking Price)` classifications and `Not Supplied` KPI labels).
- Half-up integer rounding (`ROUND_HALF_UP` via `_fmt_int_hu`) and matching frontend ECharts bar formatters align UI cards, charts, API JSON, and PDF tables (`11,000–12,999`, `11,937–15,414`).

### Before vs After — Case `#9840` (`2018 Fiesta 1.0L Manual`)

| Metric | Prior Inconsistent PDF | Verified UI / API / PDF (Post-Fix) |
|---|---:|---:|
| Recorded Odometer Units | `20,000` (fallback) | **`7,675`** |
| Subject Asking Price | `16,495` | **`16,495`** |
| ML Asking Estimate | `13,675.83` | **`13,675.83`** |
| OOF Heuristic Band (±1,739) | `10,707 – 14,184` (`12,445.82`) | **`11,937 – 15,414`** |
| Matched Comparable Peers | `308` | **`271`** |
| Matched Cohort Median | `10,600` | **`11,999`** |
| Comparable IQR (Q1–Q3) | `10,000 – 11,211` | **`11,000 – 12,999`** |
| Asking vs Cohort Median | `+55.6%` | **`+4,496 (+37.47%)`** |

---

## 2. P1 — Analytical Presentation, Unit Clarity & Visual Refinements

- Renamed `"What-If Mileage Decay Sweep"` -> **`"Non-Causal Mileage Price Sensitivity Sweep"`** (`frontend/src/app/estimator/page.tsx`, updated regression check in `tests/verify_phase4_workflows.py`).
- Corrected `/api/v1/report.pdf` `executive_findings` and homepage KPI/narrative strings: dynamically computed **`74.52% (13,272 / 17,811 rows)`** (`6,508 + 4,556 + 2,208`), reconciled **`-39.5%` overall (`n=3,563`) vs `-36.3%` matched cohort (`n=2,078`)** MAE lift, and aligned Case `#9840` Q3 display (`12,999`).
- Replaced unverified distance `"mi"` abbreviations with source-unit labels (`"Odo Units"` / `"Band 0–9,999 odo"` / `"Recorded Odometer (Units)"`) and explicit unverified-unit disclaimers across PDFs and UI tables.
- Updated `frontend/src/app/compare/page.tsx` cards to use verified automotive photography (`getVehicleMedia`) and provenance tags (`getProvenanceDisplayLabel`).
- Reorganized `frontend/src/app/findings/page.tsx` and `frontend/src/app/governance/page.tsx` into focused tabs (`scrollHeight < 2400px` on default `/findings` desktop load), fixed the erroneous CLI instruction in `GovernanceMediaSection.tsx` (`scripts/sync_sketchfab_glbs.py` -> `scripts/fetch_sketchfab_assets.py`), and separated colliding box-plot labels on no-asking-price `vehicle_valuation` PDFs in `backend/ford/reports.py`.
- Preserved Power BI `.pbix` / `.pbip` deliverables under `Ford_Pricing_Intelligence_Decision_System_20261127/` completely untouched.

---

## 3. P2 — Genuine 3D Asset Verification & Blockers

- Live `Sketchfab API v3` inspection (`2026-11-29`) verified all `16` linked Sketchfab models (`8` Tier-A, `8` Tier-B) remain active, `isDownloadable=True`, `license=by` (`CC BY 4.0`).
- Local environment status: `SKETCHFAB_API_TOKEN` is unset (`None`), `blender` and `gltf-transform` CLIs are not installed locally, and **`0 / 23` native `.glb` binaries** exist under `frontend/public/assets/vehicles/`.
- Candidate & missing-model provenance findings documented in [`docs/3D_ASSET_PROVENANCE_AND_ACQUISITION.md`](docs/3D_ASSET_PROVENANCE_AND_ACQUISITION.md): `B-MAX`, `Grand C-MAX`, `Tourneo Custom`, `Grand Tourneo Connect`, `Streetka`, and non-ripped `Transit Tourneo` remain blocked (`0` clean free CC-BY/CC0 matches), `European Fusion` (`f77e06a8...`) & high-poly `S-MAX` (`900de161...`) remain held on originality/polygon-budget grounds, and `8` Tier-B embeds carry creator clearance notices.

---

## 4. Post-Edit Verification Results

- **Backend `pytest -v` (`backend/`):** `26 passed, 1 warning in 60.40s` (including new `test_p0_canonical_valuation_contract_and_pdf_parity` covering `422` incomplete/stale/contradictory rejections, `#9840`, `20k Fiesta` without asking price, `Focus`, and sparse `Mustang`).
- **Frontend checks (`frontend/`):** `npm run typecheck` (`0` errors), `npm run lint` (`0` errors), `npm run build` (`14` routes compiled cleanly), `npm audit` (`0` vulnerabilities across `info`/`low`/`moderate`/`high`/`critical`).
- **Browser E2E & Workflows:** `tests/e2e_verify.py` (`exit 0`, `12` assertions including live Deal Analyzer `#9840` UI-to-PDF byte verification, `18` screenshots, `0` console/page errors), `tests/verify_phase4_workflows.py` (`exit 0`, `5/5` commercial journeys, `0` console/page errors), `tests/verify_native_glb_runtime.py` (`exit 0`, GLB runtime fixture tested at `643.66x440` desktop & `0px` mobile overflow).
- **Acceptance Package & PDF Render Audit:** Rebuilt `PRODUCT_ACCEPTANCE_REVIEW.zip` (`17,346 KB`, `13` desktop PNGs, `13` mobile PNGs, `7` canonical PDFs, `26` PBI assets, walkthrough `.webm`), rasterized all `10` pages across all `7` PDFs with `pypdfium2`, and visually verified layout/margin/chart alignment.
