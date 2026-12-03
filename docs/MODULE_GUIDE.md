# Ford Intelligence v2.1 — Complete Module & Workflow Guide

This guide explains every module in **Ford Intelligence**, what business question it answers, which workflows each button drives, how to interpret outputs safely, and which limitations apply.

---

## Quick Start: Worked Appraisal Walkthrough (Listing #9840)

1. Open **Showroom (`/showroom`)** or **3D Experience (`/showroom/experience`)** to verify body style, dimensions, cabin controls, and model-specific sample statistics (`Fiesta`: 6,508 rows).
2. Open **Market Terminal (`/market`)** filtered to `Model = Fiesta` and `Year = 2018` to inspect quartile asking spreads (`Q1–Q3`).
3. Open **Price Estimator (`/estimator`)** pre-populated with a valid observed combination (`2018 Fiesta 1.0L Manual Petrol`) to compute the historical ML benchmark (`~13,675.83`) and non-causal OOF error band (`±1,738.56`).
4. Open **Deal Analyzer (`/deal-analyzer`)** and load **Verified Case #9840** (`16,495` asking vs `271` exact training peers; median `11,999`, IQR `11,000–12,998.5`, `+37.47%` above cohort median). Because `+37.47% > Q3`, the system escalates for trim, ST-Line / Vignale option packs, and condition verification rather than blindly repricing.
5. Click **Benchmark PDF** (or **Export CSV / Markdown / Fleet PDF**) to download an audit-consistent executive dossier.

---

## Module-by-Module Field Guide (15 Modules & Export Surfaces)

| # | Module | Route | Business Question Answered | Key Limitations |
|---:|---|---|---|---|
| 1 | **Homepage & Commercial Opening** | `/` | What is the portfolio scope, sample concentration, ML vs baseline lift, and Mustang flagship presentation? | Asking prices reflect 1996–2020 model years without sale dates; sparse tail models (Mustang: 57 cleaned / 15 holdout) abstain frequently. |
| 2 | **Showroom Catalog** | `/showroom` | Which 23 models exist in the dataset, what are their price quartiles, and how do engine profiles sound? | Audio previews are illustrative synthesized profiles; GLB models blend CC BY scans/imports with CC0 procedural builds. |
| 3 | **3D Showroom Theater & Cockpit** | `/showroom/experience` | How does each vehicle look (exterior/interior), drive, steer, brake, illuminate, and price live against valid dataset specs? | Ford Focus features a genuine sculpted CC BY cabin and Ford Mustang showcases a Representative S550 CC0 cockpit (`Driver Cockpit`, `Dashboard`, `Cabin`); the remaining 21 models (16 CC0 procedural models and 5 exterior assets) focus honestly on Exterior Detail views while all 23 support closed-loop Drive Circuits returning to origin. |
| 4 | **Vehicle Profile Detail** | `/showroom/[slug]` | How do price, mileage, fuel, transmission, and holdout error risk break down for a single Ford model? | Single-year/sparse models (e.g. Ranger `2013`, Escort `1996`, Transit Tourneo `2014`) carry `n < 30` caveats. |
| 5 | **Vehicle Comparison Studio** | `/compare` | How do 2–4 candidate Ford models compare in median price, IQR spread, fuel efficiency, and sample balance? | Comparing unequal sample volumes creates asymmetric outlier sensitivity. |
| 6 | **Market Intelligence Terminal** | `/market` | How are volume, median prices, and attribute distributions structured inside an active filter slice? | Sample share in historical listings is not dealership demand or sales throughput. |
| 7 | **Econometrics & Statistics** | `/statistics` | What within-specification mileage slopes (`-5.46%` per +10k) and adjacent-year shifts (`+10.04%`) exist? | Observational cross-sectional slopes; trim and physical damage are unobserved (not causal depreciation). |
| 8 | **Price Estimator & What-If** | `/estimator` | What does the HistGradientBoosting pipeline estimate for an observed vehicle spec, and how sensitive is it to mileage/year? | Unsupported model/year/fuel/transmission choices immediately clear outputs and block invalid PDF export. |
| 9 | **Comparable Deal Analyzer** | `/deal-analyzer` | Is a candidate asking price below Q1, within IQR, or above Q3 relative to `n >= 30` strict 6-feature peers? | Strict benchmarks abstain whenever matched peers `< 30` or `engineSize = 0`. |
| 10 | **Model Validation & Risk Lab** | `/lab` | How accurate is the selected ML pipeline vs linear baselines (`Holdout R² 0.9430`, `MAE 817.82`), and where does error rise? | Upper-price segments (`>20k`) and rare vehicles require human appraisal checks due to elevated MAE/bias. |
| 11 | **Fleet Batch Valuation** | `/fleet` | Which multi-vehicle fleet units require immediate escalation (`HIGH_ESCALATE`) vs normal pricing vs sparse abstention? | Rejects impossible specs row-by-row (`REJECTED_INPUT`) without halting valid batch units. |
| 12 | **Ten Key Findings & India Context** | `/findings` | What core statistical, benchmarking, and governance insights F01–F10 emerged across the entire snapshot? | Ford India Sept 2021 corporate restructuring appendix is strictly unjoined from UK pricing tables. |
| 13 | **Power BI Presentation Portal** | `/bi-reports` | How are offline semantic DAX metrics organized across all 10 Power BI executive pages? | Power BI artifact (`PBIX`/`PBIP`) is frozen independently; live arbitrary ML remains in FastAPI. |
| 14 | **Data Governance & 3D Ledger** | `/governance` | What cryptographic hashes, row exclusions (`17,966 -> 17,811`), unit caveats, and 3D licenses apply? | Source currency and odometer distance unit require confirmation in upstream source documentation. |
| 15 | **PDF / CSV / MD Report Suite** | Across Modules | How can analysts export verified, audit-consistent packets (`7 PDF types`, `CSV`, `Markdown`)? | Exports lock automatically on invalid valuation states; every PDF reconciles identically to live API totals. |

---

## Understanding Valuation States & Why Estimates Sometimes Clear

When selecting sparse models (such as **Ranger**, which has only **2013 Diesel Manual 3.2L**, or **Edge**, which has **2016–2019 Diesel 2.0L only**):
1. Switching models automatically hydrates a **verified observed dataset specification** and synchronizes the active sidebar model.
2. Attempting an unobserved combination (e.g., *2012 Ranger* or *2018 Petrol 1.0L Edge*) transitions the Valuation State Machine into **`unsupported`**, **clears prior computed figures, error bands, charts, and PDF exports**, explains the observed dataset coverage, and offers a one-click **Load Suggested Valid Spec** recovery control.
3. Valid but rare configurations (`comparable_count < 30` or `engineSize = 0`) enter **`sparse`** mode: strict 6-key cohort benchmarking abstains honestly (`Abstained`), preventing false statistical certainty.
