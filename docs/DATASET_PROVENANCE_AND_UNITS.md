# Dataset Provenance, Licensing, Currency & Mileage Unit Audit

**Audit Date:** 2026-11-29 (Phase 4 Update)  
**Project Root:** `ford-intelligence/`  
**Clean Snapshot Row Count:** `17,811` rows across `23` trimmed Ford model labels (`17,966` raw -> `154` exact duplicates removed + `1` invalid model-year `2060` removed; `51` `engineSize = 0.0` records retained and excluded from strict cohorts).  
**Source SHA-256 (`data/raw/ford.csv`):** `373ddb513a9a955ae0d13a9c7e75e18857210fba1481464c73e104d084ea3d82`

---

## 1. Provenance & Statistical Unit Corroboration (`ford(1).csv`)

1. **Direct Handover Input (`backend/docs/DATA_DICTIONARY.md`):**
   - Originated as user-supplied `ford(1).csv` paired with `FORD.ipynb` and the corrected validation notebook (`CardioInsight_Ford_Validation.ipynb`).
   - The raw CSV header (`model,year,price,transmission,mileage,fuelType,tax,mpg,engineSize`) contains **no embedded currency symbol, distance unit label, collection date, VIN, dealer ID, or upstream copyright notice**.
2. **External Source Fingerprinting (`100,000 UK Used Car Data set`):**
   - Exact schema (`9` columns), raw row count (`17,966`), model taxonomy, and first sample rows (`Fiesta 2017 12000 Automatic 15944 Petrol 150 57.7 1.0`) match `ford.csv` in Kaggle creator Aditya Desai's (`adityadesai13`) *"100,000 UK Used Car Data set"* (scraped from UK automotive classified portals, matching **AutoTrader UK** field structure).
   - Several Kaggle mirrors carry uploader-selected **`CC0: Public Domain`** tags, documenting columns as UK **GBP (£)** prices/road tax, statutory **miles** odometer readings, Imperial **MPG**, and litre engine displacement.
3. **Internal Statutory UK VED Road-Tax Corroboration (`listings.csv`):**
   - Inspecting the recorded `tax` column against `year` inside `ford-intelligence/backend/data/processed/listings.csv` reproduces the **April 2017 UK DVLA Vehicle Excise Duty (VED) tax reform**:
     - For `year < 2017` (CO2-banded legacy UK VED): top recorded `tax` values are **`0`** (`1,529` rows), **`30`** (`922` rows), **`20`** (`854` rows), and **`125`** (`847` rows).
     - For `year >= 2017` (post-April 2017 flat standard rate UK VED): `tax` switches abruptly to **`145`** (`8,358` rows) and **`150`** (`1,787` rows) — exact statutory GBP (`£`) UK standard rates for 2019–2020 (`£145`) and 2020–2021 (`£150`).
   - Together with UK-exclusive European Ford nameplates (`B-MAX`, `Ka+`, `Puma`, `Grand C-MAX`, `Tourneo Custom`, `Tourneo Connect`), UK diesel/petrol tax rules, and right-hand UK market trim splits, this provides high-confidence external and statistical corroboration that the underlying market is **UK used listings priced in GBP (£)** with **statute miles** and **UK Imperial MPG**.

---

## 2. Commercial Governance & Legal Release Boundaries (Why Public Raw Redistribution Remains Gated)

| Dimension | Finding | Enforced UI / Governance Rule |
|---|---|---|
| **Currency (`price`, `tax`)** | **UK GBP (£)** strongly corroborated by Kaggle source + UK DVLA VED shift (`£0/£20/£30` pre-2017 -> `£145/£150` post-2017), **yet absent from supplied raw CSV headers**. | Displayed strictly in original **Dataset Units** without fabricating `£` symbols (`PUBLISHING_GUIDE.md` Rule #5) unless owner signs off. |
| **Odometer (`mileage`)** | UK statute **miles** strongly corroborated externally, **absent from raw CSV headers**. | Reported as recorded odometer units / mileage bands (`0–9,999` through `80,000+`) with unverified-unit disclosures. |
| **Fuel Economy (`mpg`)** | UK **Imperial MPG** indicated externally; extreme synthetic outliers reach `201.8`. | Labeled `Recorded MPG` with explicit warning against unadjusted comparisons. |
| **Vehicle Identity & Sales** | Zero VINs, dealer IDs, trim grades, damage status, listing dates, or sale prices. | All analytics explicitly warn: historical asking prices only — **never** live market values, auction quotes, depreciation curves, or sales share. |
| **Raw CSV Redistribution** | Even where Kaggle mirrors state `CC0`, the underlying scraped classifieds originated from third-party UK automotive classifieds whose upstream Terms of Service and database rights are not legally cleared in the handover. | Raw CSV redistribution remains **gated** behind formal legal/owner sign-off; Docker images exclude `raw/` CSV files completely. |
