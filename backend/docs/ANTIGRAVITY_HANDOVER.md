# Antigravity — implementation instructions

## Objective
Build a professional, responsive Ford Market Intelligence application from this already tested backend. Do not start a portfolio website or Enterprise Sales project. Do not replace the dataset, train a different model, hardcode metrics, or reimplement the analytical logic in JavaScript. Preserve original baseline and enhanced model. This package is the source of truth.

## Suggested stack
Next.js (TypeScript, App Router), Tailwind or existing design system, Plotly.js or ECharts, FastAPI (provided), Python Docker backend. A simpler framework is acceptable if it meets the requirements. Keep frontend and backend separate. Read `docs/openapi.json` and examples. Run the backend first, and inspect Swagger at http://127.0.0.1:8000/docs. Use `NEXT_PUBLIC_API_BASE_URL` for browser requests or a server-side proxy; for direct requests configure `ALLOWED_ORIGINS` explicitly. No credentials or secret data in client code.

## Design system
Use a restrained slate/teal palette (Power BI theme included), legible typography, generous whitespace, data-dense but not cramped charts, responsive layout and keyboard-friendly controls. Desktop left navigation; mobile drawer and stacked charts. No decorative animations, generic marketing or fake live indicators. Use accessible chart legends, descriptive headings, tabular numeric formatting, chart tooltips and downloadable data. Show "Historical listing dataset | model years 1996–2020" in header. Model year is not sale date; do not show fake month/year trends. Do not use £ or miles until the original source/units are verified; label numbers as dataset units.

## Screens and wiring
1. **Market overview**: sticky multi-select model/fuel/transmission plus year/price/mileage ranges; metadata supplies options. Apply every filter to POST analytics and listings/export/report. Cards: count, median asking price, median mileage, model count. Chart model count bars, fuel and transmission shares, median price by model year, histogram. Display sample count and total sample share. Click a model/fuel/transmission segment to toggle filter, clear/reset controls, chips for active filters. Show all values and loading/empty/error states. No hardcoded metrics.
2. **Pricing and segmentation**: price distribution, median and IQR per model/fuel/transmission; count and small-sample flag; sortable grouped table. For comparison across models use selected model subset; no causal claims. Show 30-row threshold. Include full paginated listing explorer with server sorting. CSV and Markdown export buttons POST filters and download response blobs.
3. **Model-year & mileage**: discrete year axis, median price plus IQR and count; mileage bands in natural order 0–10k, 10–25k, 25–50k, 50–75k, 75–100k, 100k+; price vs mileage sampled scatter with tooltip. Display correlation coefficient and scope; always flag observational nature. Adjacent model-year gap optional: compute only when adjacent year exists and both n>=30 under identical filters; label cross-sectional gap. Chart click should set corresponding year filter. Never imply realized depreciation or temporal demand.
4. **Price estimator**: inputs from metadata prediction options/ranges, model/year/transmission/mileage/fuel/tax/mpg/engineSize. Use integer fields where contract requires. Submit POST predict; present predicted asking price, heuristic band, historical peer count and median/IQR, and all warnings. Invalid combinations, unknown categories and out-of-range inputs return 422; display useful message. Show example from sample_prediction.json as a prefill, not a hardcoded answer. Explain peer group is same model/year/fuel/transmission, not a full feature match. No user login needed. Model predictions are historical and cannot be used as current dealership valuation.
5. **Model evaluation**: GET evaluation and residuals; show four CV bars, CV standard deviations, actual holdout rows for original baselines and selected model. Ridge is CV-only; no invented held-out score. Show actual-vs-predicted scatter with y=x reference, residual histogram, errors by segment with n and warning for n<30, permutation importance (decrease in R²). Holdout plots are independent of market filters. Explain 80/20 split, fold preprocessing, one-hot vs ordinal, and why winner chosen on CV. No adjusted R² for boosting. No claims of real-world accuracy.
6. **Data quality & methodology**: quality endpoint counts, data source hash optional, exact cleaning decisions, model label normalization, duplicate caveat, 51 zero engines, no timestamps or vehicle IDs. Link to documentation, SQL and baseline methodology. Source licensing and external validation pending until verified.

## Integration rules
- POST empty `{}` for unfiltered analytics; for listings POST `{"filters":{},"page":1,"page_size":25,"sort_by":"price","descending":true}`. Empty filter results must render 0 count and unavailable stats, never NaN or 0 price.
- Global filters must not change evaluation metrics. Debounce slider requests (200–400 ms), abort stale requests, protect against race conditions, use shared state or query keys. Reset page to 1 when filters change. Avoid downloading all 17k rows into the browser. The scatter sample is deterministic and its sample size is exposed.
- Parse HTTP 422 detail (string or Pydantic error array) and show human-readable feedback; handle network error and retry. No speculative predictions.
- Build no artificial data, fake loading success, mock production responses or external services without explicit approval. Keep public deployment blocked until data license/units verified and user provides hosting account authorization.

## Acceptance checklist
- [ ] Local frontend builds successfully, no TypeScript/lint errors, no secrets in git.
- [ ] Unfiltered count 17,811; median 11,289; 23 models; scatter max 1,200; filter counts agree with exported CSV. Fiesta 6,508.
- [ ] Multi-select, inclusive bounds, chart interactions, reset, pagination, sort and downloads work.
- [ ] Empty results and invalid prediction inputs show useful states. Prediction matches Swagger for sample request, including peer count and interval caveat.
- [ ] Actual evaluation values match artifacts; no holdout metrics fabricated for Ridge.
- [ ] Mobile widths 360–430 px and desktop ≥1280 px; no chart overflow; keyboard accessible controls and contrast.
- [ ] Backend tests pass and frontend smoke tests cover main workflows; verify public demo from signed-out browser after authorized deployment.
- [ ] README explains actual implemented, tested, and deployed status. Return exact GitHub and live demo URLs only after verification.

## Deliverables
Frontend source, environment example, lockfile, production build logs, test logs and instructions to deploy. Keep supplied backend intact except for documented bug fixes. Report every modification and verification result. Use free/affordable hosting when appropriate; no purchases or account changes without user approval.
