# Executive findings | Ford used-vehicle pricing intelligence

**Decision:** Provide transparent pricing comparisons where historical evidence is adequate, use ML as supplementary evidence, and route sparse or conflicting cases to manual review. This is a simulated dealership workflow, not a proven business outcome. All prices are dataset units; mileage units need confirmation. Findings are based on the original CSV and aligned existing held-out prediction artifact.

| ID | Finding and evidence | Decision / action | Limitation |
|---|---|---|---|
| F01 | 17,811 clean rows; top three models Fiesta (6,508), Focus (4,556), Kuga (2,208) represent 74.52%. | Prioritize high-coverage models for comparable pricing. | Listing concentration is not demand or sales. |
| F02 | Overall median 11,289, mean 12,269.88, Q1 8,999, Q3 15,295; Fiesta median 9,995 vs Kuga 15,972.5. | Use median and quartiles within model and specification, not one universal price. | Model mix and missing trim/condition confound comparisons. |
| F03 | Within-spec log-price regression: additional 10,000 mileage units associated with 5.46% lower price (95% cluster-robust CI: 5.25–5.67% lower; 15,083 records, 145 groups). | Include mileage in valuation comparisons. | Descriptive conditional association, not a causal estimate. Groups with >=20 observations and mileage variation only. |
| F04 | 92 adjacent-year matched comparisons, 91 positive; median newer-year premium 10.04%, middle half 6.58–14.01%. | Benchmark separately by model year. | Equal-weighted overlapping cohorts; cross-sectional data, not depreciation. |
| F05 | Matched mileage comparisons: 0–10K to 10–20K −5.24% (22 groups); 10–20K to 20–40K −6.00% (32); 20–40K to 40–80K −10.53% (17); all eligible comparisons negative. | Explain observed mileage differences using specification-matched groups. | Differing band widths; >=20 rows per group/band; no causal or linear depreciation assumption. |
| F06 | Strict train-only comparable rule covers 2,078 of 3,563 held-out records (58.32%); 1,485 lack >=30 matched peers. | Abstain from exact-cohort benchmarking when evidence is sparse. | Threshold is a chosen operational policy. Lack of coverage is not lack of a vehicle's market value. |
| F07 | On identical 2,078 covered held-out rows, median cohort baseline MAE 856.68, gradient boosting 763.04, linear baseline 1,197.76. | Use ML as a complement to a transparent median benchmark; assess disagreements. | Same previously used split, no external validation; MAE is in price units. |
| F08 | Within the covered 2,078 records, 535 below Q1, 1,020 within IQR, 523 above Q3. | Prioritize exceptional deviations for manual investigation, not automatic purchase decisions. | Roughly half outside an IQR is expected; these are descriptive screening categories, not proven anomalies or bargains. |
| F09 | Holdout: 20–30K band MAE 1,799.73, mean bias −841.99 (n=163); 5–10K band MAE 561.12 (n=1,194); 30K+ n=21, MAE 2,404.47. | Escalate higher-priced and sparse vehicle valuations; inspect segment error and support. | Segments are based on actual observed price; cannot use unknown true price to gate new estimates. Higher absolute error is not necessarily higher relative error. |
| F10 | Hybrid 22 and electric 2 in full snapshot; held-out hybrid n=5, no electric holdout. 51 engine-size-zero records retained in overall snapshot. | Suppress unsupported alternative-fuel comparisons and invalid-engine cohort valuation. | No observed electric holdout performance; zero engine-size may reflect missing/encoding issue, not confirmed invalid for every vehicle. |

## Worked review case (actual held-out row)

- Listing ID 9840, 2018 Ford Fiesta, Petrol, Manual, engine size 1.0, mileage 7,675.
- Asking price 16,495; 271 training reference listings match its model, year, fuel, transmission, engine size and mileage band (0–9,999).
- Cohort median 11,999, Q1 11,000, Q3 12,998.5. Asking price is 37.47% above cohort median and above Q3.
- Existing gradient-boosting prediction 13,675.83 (same held-out row).
- Recommended action: investigate trim, condition, warranty, options and other unrecorded attributes before recommending any price change. No actual sale or realized margin is known.

## Measurement and confidence

The correct benchmark is transparent: exact model, year, fuel, transmission, engine size and mileage band with >=30 training reference rows. In a live workflow exclude the subject from its reference population; this historical held-out evaluation already guarantees that. Do not use the subject price to choose the comparable cohort. IQR boundaries identify relative asking price, not a confidence interval or fraud. Preserve the current ML pipeline and document its historical R² 0.9430 / MAE 817.82 / RMSE 1,145.17 on 3,563 held-out rows. R² is not accuracy. Deployment and independent validation remain pending.
