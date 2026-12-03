# Verified analytical findings and interview prompts

Full cleaned sample: 17,811 rows, 23 displayed model names; median asking price 11,289, mean 12,269.88, median mileage 18,274, price IQR 8,999–15,295. Listing counts describe this sample, not total market supply or sales.

- Fiesta (6,508), Focus (4,556), Kuga (2,208) are the largest segments, together 13,272 of 17,811 listings. Their observed median asking prices are 9,995, 12,725 and 15,972.5 respectively. **Recommendation:** use model-specific comparisons rather than one Ford-wide valuation; focus validation on well-represented segments first.
- Petrol: 12,080 listings, median 10,799; Diesel: 5,706, median 13,260. Hybrid has only 22, Electric 2, Other 1. **Recommendation:** do not claim fuel premiums independent of model year/mileage; compare within comparable cohorts and flag small groups.
- Median price in the 2017 model-year cohort is 10,990 (4,854 listings), vs 16,600 for 2019 (3,152). These are cross-sectional cohort differences. **Recommendation:** use model-year peer benchmarking, not a realized annual depreciation estimate.
- Full-sample Pearson correlations with price: year +0.6452, mileage −0.5304, engine size +0.4115. Correlation is not causation; relationships can be nonlinear and confounded by model and trim. Boosting's holdout permutation importance ranks model year and engine size first (mean R² decrease 0.4315, 0.3878), followed by mileage and model. Correlated inputs may share or distort importance; not causal effects.
- Mean CV R² and held-out scores improve with histogram gradient boosting. Conditional interactions and nonlinear splits can capture pricing structure that additive linear regression misses. This is an internal improvement on one historical source; unseen models and changed market conditions remain risks. Small peer groups and off-range combinations are flagged or rejected by the service.

## Interview topics to study
1. Why one-hot encoding rather than ordinal for unordered nominal data? Artificial order imposes arbitrary linear structure. Explain unknown category handling and raw-label preservation.
2. How did you prevent leakage? Split before learning scalers/encoders; use pipelines inside training folds; exclude target price; deduplicate before split to limit identical records across train/test. Vehicle identity is unavailable, so grouped leakage cannot be ruled out.
3. How did you choose a model? Compare fixed candidates on identical 5-fold training CV; choose mean R²; report selected winner on fixed historical test, not tune on it. New external validation is needed.
4. What are R², adjusted R², MAE and RMSE? R² measures proportion of variance explained relative to mean benchmark; not percentage prediction accuracy. Adjusted R² accounts for transformed feature count for baseline. MAE is average absolute error; RMSE weights large errors more.
5. What is histogram gradient boosting? Sequential additive trees fit residual-gradient information using binned numerical features; models capture nonlinear interactions. Early stopping and regularization are built-in/explicit. It is not deep learning.
6. Why not claim price prediction intervals? The band is a global empirical out-of-fold error quantile, not a calibrated conditional interval. Coverage of the historical holdout is descriptive.
7. What is a star schema? Fact listing grain is one cleaned row; dimensions model, fuel, transmission and model year support one-to-many filters. SQL demonstrates joins, CTEs, medians and window functions. The API uses pandas, not the SQLite query layer.
8. Why no business revenue/turnover? Listing prices are asking values, no transactions or duration. Distinguish historical listing sample share from market share.
9. How did you use AI-assisted engineering? Be truthful: explain how the code was generated, reviewed and tested; demonstrate ability to explain and modify it. Do not claim unaided engineering or a deployed application before it is deployed.

## CV evidence (only after personal review and verification)
- Reproduced a Ford used-car price regression baseline on 17,811 cleaned listings using five-fold CV and an 80/20 split; validated held-out R² 0.8577 and MAE 1,351.29.
- Compared four preprocessing/model pipelines, selecting histogram gradient boosting via training-fold CV (R² 0.9343); achieved internal held-out R² 0.9430 and 39.5% lower MAE versus the one-hot linear baseline.
- Implemented a tested FastAPI analytics and inference backend with filter-driven segmentation, paginated exploration, exports and bounded prediction; constructed a SQLite star schema and executable CTE/window-function analyses.
- Add Power BI and public demo claims only after the native report is validated and public deployment is verified. Do not claim real-world business impact or unaided authorship.
