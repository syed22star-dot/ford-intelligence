"""Read-only analytical evidence, benchmark cohorts, asset registry, and strategy context."""
from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ford.data import DEMO_HOLDOUT, ROOT

PROJECT_ROOT = ROOT.parent
ANALYTICS_RESULTS_DIR = Path(
    os.getenv("FORD_ANALYTICS_DIR", str(PROJECT_ROOT / "analytics" / "results"))
)
ASSET_REGISTRY_PATH = Path(
    os.getenv(
        "FORD_ASSETS_REGISTRY",
        str(PROJECT_ROOT / "assets" / "registry" / "vehicles.json"),
    )
)

BENCHMARK_KEY = ["model", "year", "fuelType", "transmission", "engineSize"]
BENCHMARK_BANDS = [0, 10000, 20000, 40000, 80000, np.inf]
BENCHMARK_LABELS = ["0–9,999", "10–19,999", "20–39,999", "40–79,999", "80,000+"]
BENCHMARK_MIN_N = 30


def _read_records(path: Path) -> list[dict[str, Any]]:
    return json.loads(pd.read_csv(path).to_json(orient="records"))


@lru_cache(maxsize=1)
def evidence_summary() -> dict[str, Any]:
    return json.loads((ANALYTICS_RESULTS_DIR / "summary.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def training_cohort_benchmarks() -> pd.DataFrame:
    return pd.read_csv(ANALYTICS_RESULTS_DIR / "training_cohort_benchmarks.csv")


@lru_cache(maxsize=1)
def holdout_benchmark_frame() -> pd.DataFrame:
    full_path = ANALYTICS_RESULTS_DIR / "holdout_benchmark_evaluation.csv"
    if full_path.exists():
        return pd.read_csv(full_path)
    return pd.read_csv(DEMO_HOLDOUT)


@lru_cache(maxsize=1)
def matched_mileage_summary() -> list[dict[str, Any]]:
    return _read_records(ANALYTICS_RESULTS_DIR / "matched_mileage_summary.csv")


@lru_cache(maxsize=1)
def matched_mileage_cohorts() -> list[dict[str, Any]]:
    return _read_records(ANALYTICS_RESULTS_DIR / "matched_mileage_cohorts.csv")


@lru_cache(maxsize=1)
def matched_year_cohorts() -> list[dict[str, Any]]:
    return _read_records(ANALYTICS_RESULTS_DIR / "matched_year_cohorts.csv")


@lru_cache(maxsize=1)
def model_risk_by_segment() -> list[dict[str, Any]]:
    return _read_records(ANALYTICS_RESULTS_DIR / "model_risk_by_segment.csv")


@lru_cache(maxsize=1)
def asset_registry() -> dict[str, Any]:
    if not ASSET_REGISTRY_PATH.exists():
        return {"schema_version": "1.0.0", "summary": {}, "models": []}
    return json.loads(ASSET_REGISTRY_PATH.read_text(encoding="utf-8"))


def assign_mileage_band(mileage: float) -> str:
    band = pd.cut([mileage], bins=BENCHMARK_BANDS, right=False, labels=BENCHMARK_LABELS)[0]
    return str(band)


def curated_findings() -> list[dict[str, Any]]:
    s = evidence_summary()
    o = s["overall"]
    b = s["benchmark"]
    w = s["within_spec_mileage"]
    my = s["matched_year"]
    cls = b["classification"]
    mae_red = 1.0 - b["ml_same_subset"]["mae"] / b["linear_same_subset"]["mae"]
    all_mae_red = 1.0 - b["ml_all"]["mae"] / 1351.2944341503523

    return [
        {
            "id": "F01",
            "theme": "Portfolio concentration",
            "question": "Which vehicle models account for most historical benchmarking coverage?",
            "evidence": (
                f"Fiesta (6,508), Focus (4,556), and Kuga (2,208) account for 13,272 of {o['clean']:,} "
                f"cleaned listings ({o['top3_share'] * 100:.2f}%)."
            ),
            "sample_size": o["clean"],
            "population": "Full cleaned snapshot (n = 17,811)",
            "interpretation": "Listing supply in the sample is highly concentrated in three high-volume models; aggregate Ford averages mask sharp model-tier differences.",
            "action": "Prioritize model-specific comparable pricing for Fiesta, Focus, and Kuga while flagging long-tail models separately.",
            "limitation": "Listing sample concentration is not UK market share, dealer stock volume, or realized customer demand.",
        },
        {
            "id": "F02",
            "theme": "Model-specific price positioning",
            "question": "How strongly does asking price vary across core models?",
            "evidence": (
                f"Overall median {o['median_price']:,.0f} (mean {o['mean_price']:,.2f}, Q1 {o['price_p25']:,.0f}, "
                f"Q3 {o['price_p75']:,.0f}); Fiesta median 9,995 vs Focus 12,725 vs Kuga 15,972.5."
            ),
            "sample_size": o["clean"],
            "population": "Full cleaned snapshot (n = 17,811)",
            "interpretation": "Upper-tail listings pull the portfolio mean 8.7% above the median, and cross-model medians span from 1,924.5 (Streetka, n=2) to 33,979 (Mustang, n=57).",
            "action": "Anchor pricing benchmarks to model- and spec-level medians and quartiles rather than portfolio averages.",
            "limitation": "Unadjusted model medians reflect differing model-year and trim mixes; currency units remain unverified in raw source.",
        },
        {
            "id": "F03",
            "theme": "Price dispersion & quartiles",
            "question": "How useful are interquartile ranges for triage across eligible listings?",
            "evidence": (
                f"Within the {b['covered_n']:,} strictly covered held-out rows, {cls['Below cohort Q1']} sit below Q1, "
                f"{cls['Within cohort IQR']} within Q1–Q3 IQR, and {cls['Above cohort Q3']} above Q3."
            ),
            "sample_size": b["covered_n"],
            "population": "Benchmark-eligible held-out subset (n = 2,078)",
            "interpretation": "Roughly half of listings naturally fall outside the interquartile range; quartile boundaries act as triage screening flags rather than pricing verdicts.",
            "action": "Queue above-Q3 and below-Q1 exceptions for trim, condition, warranty, and service-history inspection.",
            "limitation": "IQR bands are descriptive empirical spreads, not calibrated confidence intervals or proof of mispricing.",
        },
        {
            "id": "F04",
            "theme": "Controlled mileage association",
            "question": "How is mileage associated with asking price once vehicle specs are held constant?",
            "evidence": (
                f"Within-specification log-price regression estimates {w['pct_per_10k']:.2f}% asking price "
                f"per +10,000 mileage units (95% cluster-robust CI: {w['ci95_pct'][0]:.2f}% to {w['ci95_pct'][1]:.2f}%)."
            ),
            "sample_size": w["n"],
            "population": f"Full cleaned snapshot with engineSize > 0 in groups >= 20 ({w['n']:,} rows, {w['groups']} spec groups)",
            "interpretation": "Higher odometer readings consistently correspond to lower asking prices even after matching model, year, fuel, transmission, and engine size.",
            "action": "Always evaluate asking prices inside mileage-banded peer groups rather than pooling low- and high-mileage listings.",
            "limitation": "Observational cross-sectional association, not causal vehicle depreciation; trim and physical condition remain unmeasured.",
        },
        {
            "id": "F05",
            "theme": "Matched model-year differences",
            "question": "What price premium separates adjacent model years within identical specifications?",
            "evidence": (
                f"Across {my['cohorts']} matched adjacent-year comparisons (91/92 positive, {my['positive_share'] * 100:.1f}%), "
                f"the median newer-year premium is +{my['median_pct']:.2f}% (IQR {my['p25']:.2f}%–{my['p75']:.2f}%)."
            ),
            "sample_size": my["cohorts"],
            "population": "Matched cohorts >= 20 listings in each adjacent year (92 comparisons)",
            "interpretation": "Newer model years command a consistent premium within matched fuel, transmission, engine size, and mileage bands.",
            "action": "Segment comparable benchmarks strictly by model year alongside mileage band.",
            "limitation": "Equal-weighted overlapping cohort comparisons on cross-sectional data; does not measure longitudinal annual depreciation.",
        },
        {
            "id": "F06",
            "theme": "Matched mileage-band progression",
            "question": "Does the mileage penalty persist across matched specification transitions?",
            "evidence": (
                "0–9,999 to 10–19,999: -5.24% (22 cohorts); 10–19,999 to 20–39,999: -6.00% (32 cohorts); "
                "20–39,999 to 40–79,999: -10.53% (17 cohorts); 100% of 71 comparisons are negative."
            ),
            "sample_size": 71,
            "population": "Matched exact-spec mileage-band pairs >= 20 rows per band (71 comparisons)",
            "interpretation": "Every qualifying specification group shows lower median asking prices in higher mileage bands, with widening steps across broader bands.",
            "action": "Use non-overlapping mileage bands when presenting comparable ranges to buyers or pricing analysts.",
            "limitation": "Band widths double across higher tiers (10k vs 20k vs 40k), so percentage drops are not linear per unit mileage.",
        },
        {
            "id": "F07",
            "theme": "Fuel & transmission composition",
            "question": "How balanced is the dataset across fuel types and transmissions?",
            "evidence": (
                "Petrol 12,080 (67.8%), Diesel 5,706 (32.0%), Hybrid 22 (0.12%), Electric 2 (0.01%), Other 1; "
                "Manual 15,383 (86.4%), Automatic 1,353 (7.6%), Semi-Auto 1,075 (6.0%)."
            ),
            "sample_size": o["clean"],
            "population": "Full cleaned snapshot (n = 17,811)",
            "interpretation": "Internal combustion manual vehicles dominate the snapshot; raw aggregate fuel or transmission premiums reflect model mix.",
            "action": "Suppress comparative claims for Hybrid/Electric cohorts and control for model and year before comparing fuel or gearbox medians.",
            "limitation": "Historical snapshot does not represent current electrified registrations or recent powertrain demand.",
        },
        {
            "id": "F08",
            "theme": "Strict benchmark coverage gap",
            "question": "How many vehicles qualify for strict >=30-peer comparable benchmarking?",
            "evidence": (
                f"Strict training-only cohort rule covers {b['covered_n']:,} of {b['test_n']:,} held-out listings "
                f"({b['coverage'] * 100:.2f}%); {b['classification']['Insufficient comparables']:,} lack >=30 matched peers."
            ),
            "sample_size": b["test_n"],
            "population": "Held-out split evaluated against 14,248 training rows (101/1,458 eligible cohorts)",
            "interpretation": "Over 41% of held-out vehicles sit in sparse model/year/spec/mileage cells where automated quartile rules would be statistically noisy.",
            "action": "Enforce automatic benchmark abstention below n=30 or when engineSize=0 and route sparse vehicles to specialist appraisal.",
            "limitation": "n=30 is an operational governance threshold, not an optimal statistical boundary.",
        },
        {
            "id": "F09",
            "theme": "ML predictive improvement",
            "question": "Does gradient boosting add pricing precision beyond linear and cohort baselines?",
            "evidence": (
                f"On identical {b['covered_n']:,} covered held-out rows: Linear baseline MAE {b['linear_same_subset']['mae']:,.2f}, "
                f"Cohort median MAE {b['cohort']['mae']:,.2f}, Gradient Boosting MAE {b['ml_same_subset']['mae']:,.2f} "
                f"({mae_red * 100:.1f}% lower MAE vs linear). Full holdout (n=3,563): R² 0.9430, MAE 817.82 ({all_mae_red * 100:.1f}% reduction)."
            ),
            "sample_size": b["test_n"],
            "population": "Matched held-out subset (n = 2,078) & full holdout (n = 3,563)",
            "interpretation": "Histogram Gradient Boosting captures nonlinear year/engine/mileage/model interactions that additive linear models miss while agreeing closely with transparent medians.",
            "action": "Pair ML predictions with exact comparable medians; escalate large ML-vs-cohort divergences for human review.",
            "limitation": "Evaluated on an internal random 80/20 split of one historical source; requires temporal and external validation before live pricing.",
        },
        {
            "id": "F10",
            "theme": "Segment-level prediction risk & sparse data",
            "question": "Where should analysts distrust or escalate automated ML estimates?",
            "evidence": (
                "Holdout MAE rises from 561.12 (5–10K band, n=1,194) to 1,799.73 (20–30K band, n=163, bias -841.99) "
                "and 2,404.47 (30K+, n=21); Hybrid holdout n=5 (MAE 1,239.09), Electric holdout n=0; 51 zero-engine rows."
            ),
            "sample_size": b["test_n"],
            "population": "Held-out segment risk audit (n = 3,563) & quality audit (n = 17,811)",
            "interpretation": "High-price trims, low-volume models (Mustang MAE 2,453.49, Tourneo Custom 2,287.80), alternative fuels, and zero-engine encodings carry elevated error or zero holdout evidence.",
            "action": "Attach mandatory risk flags on small segments (<30), upper price tiers, EV/Hybrid queries, and engineSize=0 records.",
            "limitation": "Price-band risk uses realized observed price, which is unknown for an unpriced subject vehicle at inference time.",
        },
    ]


def ford_india_strategy_context() -> dict[str, Any]:
    return {
        "title": "Ford India | Strategic Restructuring Case Study",
        "subtitle": "Documented corporate strategy context | Announcement: 9 September 2021",
        "isolation_notice": (
            "Explicitly separated from the UK historical used-car pricing dataset and ML pipeline. "
            "No join, shared filter, or causal link is made between India manufacturing decisions and UK used listings."
        ),
        "source": {
            "publisher": "Ford India Newsroom",
            "headline": "Ford restructures India operations",
            "date": "2021-09-09",
            "url": "https://www.india.ford.com/about-ford/media/newsroom/2021/ford-restructures-india-operations/",
        },
        "sections": [
            {
                "heading": "The Announcement",
                "points": [
                    "Ford announced it would cease local vehicle manufacturing for sale in India.",
                    "The release described a transition away from domestic vehicle production, not a withdrawal from all customer support.",
                ],
            },
            {
                "heading": "Stated Timeline (Announcement-Era Plans)",
                "points": [
                    "Sanand vehicle assembly plant: wind-down planned by Q4 2021.",
                    "Chennai vehicle and engine manufacturing plants: wind-down planned by Q2 2022.",
                    "These are announcement-era plans from 2021, not a live operating-status feed.",
                ],
            },
            {
                "heading": "Activities Described to Continue or Grow",
                "points": [
                    "Ford Business Solutions was identified for expansion in India.",
                    "Parts, service, and warranty support for existing customers were described as continuing.",
                    "The Chennai engine facility was described in connection with export production.",
                ],
            },
            {
                "heading": "Business Interpretation & Evidence Boundaries",
                "points": [
                    "Separate domestic manufacturing exit decisions from global business-services, aftermarket parts, and export operations.",
                    "Do not infer India market shares, competitor sales volumes, financial losses, or current plant status from this single announcement alone.",
                    "Verify later corporate disclosures before making present-day operational assessments.",
                ],
            },
        ],
    }
