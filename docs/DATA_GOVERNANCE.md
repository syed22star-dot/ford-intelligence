# Data Governance, Provenance & Methodology

## Dataset Provenance & Cleaning Audit

- **Raw File:** `ford.csv` (`SHA-256`: `373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`)
- **Raw Rows:** 17,966
- **Exact Duplicates Removed:** 154 (reproducibility step; physical VINs are absent so duplicate status cannot prove distinct vehicles)
- **Invalid Model-Year Removed:** 1 row (`year = 2060 > 2026`)
- **Cleaned Rows:** 17,811 across 23 displayed model labels (`24` raw labels before stripping whitespace on `Focus`)
- **Missing Cells:** 0
- **Retained Exceptions:** 51 listings with `engineSize = 0.0` (retained for ML parity, excluded from strict cohort & matched-specification regressions)
- **Model-Year Span:** 1996–2020 (manufacturing model year, NOT listing/sale timestamp)

## Units & Scope Boundaries

- **Unverified Source Units:** Original raw CSV contains no currency symbol, distance unit, tax period, or Imperial/US gallon specification. Numbers are displayed in original dataset units without inventing currency (`£`) or unit conversions.
- **No Transaction or Live Market Data:** Values represent historical asking prices only. The dataset contains no transaction sale prices, dealer inventory age, customer demand, revenue, or profit.
- **Ford India Strategy Context Isolation:** Corporate restructuring announcements dated 9 September 2021 (`https://www.india.ford.com/about-ford/media/newsroom/2021/ford-restructures-india-operations/`) are strictly isolated in a separate appendix and never joined to the UK used-listing analytics or ML model.

## Strict Comparable-Vehicle Benchmarking Rules

- **Cohort Key:** `(model, year, fuelType, transmission, engineSize, mileage_band)` where `mileage_band` is `0–9,999`, `10–19,999`, `20–39,999`, `40–79,999`, `80,000+`.
- **Eligibility Guardrail:** Minimum `n >= 30` reference peers AND `engineSize > 0`.
- **Abstention Policy:** When `n < 30` or `engineSize <= 0`, classification is `"Insufficient comparables"` and quartile bounds are suppressed (`null`).
- **Subject Exclusion:** Holdout evaluation uses strictly training-split cohorts (`14,248` rows); custom evaluation supports explicit subject exclusion.
