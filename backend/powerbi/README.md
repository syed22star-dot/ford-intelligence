# Power BI Desktop build kit

These are actual Power Query expressions and DAX definitions, not a compiled PBIX/PBIP. Power BI Desktop is needed to author and validate the native report. Web backend is separately executable. No report is published.

1. Create text parameter `FordCsvPath` using absolute path to `data/raw/ford.csv`. Create query `Listings`, paste `Listings.m` in Advanced Editor; create four additional queries with their matching names and M files. Disable auto date/time (year is manufacturing year, not event date).
2. Apply changes. Model view: create 1-to-many active single-direction relationships from DimModel[model], DimFuel[fuelType], DimTransmission[transmission], DimYear[year] to matching Listings columns. Hide fact model/fuel/year/transmission from report view; use dimensions for slicers. Keep listing_id as a row-level surrogate, not a vehicle identifier. Sort Mileage Band by Mileage Band Sort. Set numeric identifier and year to Don't summarize. This compact star schema uses natural category keys.
3. Create measures in `measures.dax` individually. Set price units to plain numbers pending source verification. Import theme.json through View > Themes > Browse for themes.
4. Optional ML model evaluation page: import artifacts/model_comparison.csv and holdout_predictions.csv as disconnected tables. No relationship to Listings by row number. Keep all evaluation metrics independent from market filters; show CV vs holdout distinctly. Import cv_folds.csv and holdout_segments.csv if needed. Display selected model from evaluation.json; don't compute adjusted R² for boosting.

## Pages and visuals

| Page | Core visuals | Interactions |
|---|---|---|
| 1 Executive overview | Count, median asking price, median mileage, model count; count by model, median by year, fuel mix, transmission mix | Sync model/year/fuel/transmission slicers; edit interactions to filter all market cards/charts. |
| 2 Price & segmentation | Median + IQR by model; price histogram (bins of 5,000); matrix model/fuel with count, median, small sample; table for listing details | Cross-filter from model and fuel; drill through to Model Detail. |
| 3 Year & mileage | Year vs median (categorical or discrete year); adjacent year price gap; mileage band medians; scatter mileage vs price with listing_id details | No time-series claims. Filter to one model for comparability; data tooltips include n and median. |
| 4 Model detail | Drill-through field DimModel[model]; model cards, year/fuel/mileage breakdown, listing table | Keep all filters; back button; detail page can be hidden. |
| 5 Model evaluation | CV bar chart, held-out metrics, actual vs predicted scatter, residual histogram, segment errors | Do not sync market slicers; label fixed holdout and low-n segments. |
| 6 Data quality | Quality totals, cleaning decisions, zero-engine count, scope and limitations | Fixed audit numbers from artifacts/quality.json, not filter-sensitive except zero-engine measure. |

Create a hidden report tooltip page (Page information > Tooltip, page size Tooltip) with Listing Count, Median Asking Price, P25/P75 and Small Sample Flag. Set tooltip on market charts. Do not put the detail page inside the sync-slicer workflow unless testing confirms the expected behavior.

## Desktop acceptance checks
- Unfiltered counts 17,811, 23 normalized model labels, median price 11,289, median mileage 18,274; zero engine count 51.
- Fiesta 6,508; 2017 4,854; Petrol 12,080. Every dimension relationship must be active and one-to-many. No hidden bidirectional filtering.
- Click one model bar and verify all related cards update. Select multiple models; verify totals and tooltip values. Clear filters. Test no matches, drill-through/back, keyboard tab order and tooltip visibility.
- Verify model-year gap only when both adjacent year cohorts contain 30+ rows; manufacturing year is not sale date.
- No actual sales revenue, profit, inventory turnover, market share, realized depreciation or live prices can be claimed.
- Save PBIP or PBIX on local machine and publish only after dataset rights are confirmed. Public Power BI links require organizational sign-in and enabled Publish to web tenant settings; do not expose data without rights. The custom API + frontend avoids that account dependency.
