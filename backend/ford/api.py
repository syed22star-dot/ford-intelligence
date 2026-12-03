"""Read-only market analytics, strict benchmarking, reporting, and bounded ML prediction API."""
from __future__ import annotations

import json
import logging
import os

os.environ.setdefault("LOKY_MAX_CPU_COUNT", str(os.cpu_count() or 4))
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from typing import Any, Literal

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query as QueryParam, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sklearn.model_selection import train_test_split

from ford.data import (
    DEMO_HOLDOUT,
    DEMO_LISTINGS,
    DEMO_TAXONOMY,
    FEATURES,
    IS_PUBLIC_DEMO_MODE,
    NUM,
    PROCESSED,
    ROOT,
    SEED,
)
from ford.evidence import (
    BENCHMARK_BANDS,
    BENCHMARK_KEY,
    BENCHMARK_LABELS,
    BENCHMARK_MIN_N,
    asset_registry,
    assign_mileage_band,
    curated_findings,
    evidence_summary,
    ford_india_strategy_context,
    holdout_benchmark_frame,
    matched_mileage_cohorts,
    matched_mileage_summary,
    matched_year_cohorts,
    model_risk_by_segment,
    training_cohort_benchmarks,
)
from ford.reports import build_pdf_report

ART = ROOT / "artifacts"
MAX_REQUEST_BYTES = int(os.getenv("MAX_REQUEST_BYTES", str(1024 * 1024)))
RATE_LIMIT_PER_MIN = int(os.getenv("RATE_LIMIT_PER_MIN", "180"))
ENABLE_PUBLIC_RAW_EXPORT = os.getenv("ENABLE_PUBLIC_RAW_EXPORT", "true").strip().lower() in {"1", "true", "yes"}
ENABLE_PUBLIC_API_DOCS = os.getenv("ENABLE_PUBLIC_API_DOCS", "true").strip().lower() in {"1", "true", "yes"}
MAX_RATE_BUCKETS = 2048
RATE_LIMITED_PATHS = {
    "/api/v1/analytics",
    "/api/v1/analytics/deep",
    "/api/v1/listings",
    "/api/v1/compare",
    "/api/v1/benchmark/holdout",
    "/api/v1/export.csv",
    "/api/v1/report.md",
    "/api/v1/predict",
    "/api/v1/predict/explain",
    "/api/v1/predict/batch",
    "/api/v1/benchmark/evaluate",
    "/api/v1/valuation/evaluate",
    "/api/v1/report.pdf",
}

logger = logging.getLogger("ford_intelligence")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(handler)
logger.setLevel(os.getenv("LOG_LEVEL", "INFO"))

_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


@lru_cache(maxsize=1)
def data() -> pd.DataFrame:
    return pd.read_csv(PROCESSED if PROCESSED.exists() else DEMO_LISTINGS)


@lru_cache(maxsize=1)
def taxonomy_combos() -> set[tuple[str, int, str, str]]:
    if DEMO_TAXONOMY.exists():
        raw = json.loads(DEMO_TAXONOMY.read_text(encoding="utf-8")).get("combos", [])
        return {
            (str(r["model"]), int(r["year"]), str(r["fuelType"]), str(r["transmission"]))
            for r in raw
        }
    d = data()
    return {
        (str(r.model), int(r.year), str(r.fuelType), str(r.transmission))
        for r in d[["model", "year", "fuelType", "transmission"]].drop_duplicates().itertuples(index=False)
    }


@lru_cache(maxsize=1)
def train_split_frame() -> pd.DataFrame:
    df = data()
    train_df, _ = train_test_split(df, test_size=0.2, random_state=SEED)
    return train_df


@lru_cache(maxsize=2)
def _banded_reference_frame(pop: Literal["train", "all"]) -> pd.DataFrame:
    base = train_split_frame() if pop == "train" else data()
    ref = base[base["engineSize"] > 0].copy()
    ref["mileage_band"] = pd.cut(
        ref["mileage"], bins=BENCHMARK_BANDS, right=False, labels=BENCHMARK_LABELS
    ).astype(str)
    return ref


@lru_cache(maxsize=1)
def evaluation() -> dict[str, Any]:
    return json.loads((ART / "evaluation.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def estimator():
    return joblib.load(ART / "model.joblib")  # trusted locally trained artifact only


@asynccontextmanager
async def lifespan(app: FastAPI):
    data()
    evaluation()
    estimator()
    evidence_summary()
    training_cohort_benchmarks()
    _banded_reference_frame("train")
    asset_registry()
    vehicles_catalog()
    evidence_bundle()
    try:
        _run_ml_prediction(
            Vehicle(
                model="Fiesta",
                year=2018,
                transmission="Manual",
                mileage=20000,
                fuelType="Petrol",
                tax=145,
                mpg=58.9,
                engineSize=1.0,
            )
        )
    except Exception:
        pass
    yield


app = FastAPI(
    title="Ford Intelligence API",
    version="2.0.0",
    description=(
        "Historical Ford listing analytics, strict comparable-vehicle benchmarking, "
        "and bounded ML asking-price estimation; not transaction data or a live dealership quote."
    ),
    docs_url="/docs" if ENABLE_PUBLIC_API_DOCS else None,
    redoc_url="/redoc" if ENABLE_PUBLIC_API_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_PUBLIC_API_DOCS else None,
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.error(json.dumps({"event": "unhandled_error", "path": request.url.path, "type": type(exc).__name__}))
    return Response(
        content=json.dumps({"detail": "Unexpected server error while processing analytical request."}),
        status_code=500,
        media_type="application/json",
    )

origins = [
    x.strip()
    for x in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if x.strip()
]
origin_regex = os.getenv("ALLOWED_ORIGIN_REGEX", "").strip() or None
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)

STATIC_GET_CACHE_PATHS = (
    "/api/v1/metadata",
    "/api/v1/vehicles",
    "/api/v1/evaluation",
    "/api/v1/quality",
    "/api/v1/evidence/summary",
)
NO_STORE_PATHS = (
    "/health",
    "/api/v1/listings",
    "/api/v1/benchmark/holdout",
    "/api/v1/evaluation/residuals",
    "/api/v1/export.csv",
    "/api/v1/valuation/evaluate",
    "/api/v1/report.md",
    "/api/v1/report.pdf",
)


@app.middleware("http")
async def security_and_logging_middleware(request: Request, call_next):
    start = time.perf_counter()

    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > MAX_REQUEST_BYTES:
        return Response(
            content=json.dumps({"detail": "Request payload exceeds maximum allowed size."}),
            status_code=413,
            media_type="application/json",
        )

    if request.url.path in RATE_LIMITED_PATHS and RATE_LIMIT_PER_MIN > 0:
        forwarded_for = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        client_ip = (
            request.headers.get("cf-connecting-ip")
            or forwarded_for
            or (request.client.host if request.client else "unknown")
        )[:64]
        now = time.monotonic()
        if len(_rate_buckets) >= MAX_RATE_BUCKETS:
            stale_keys = [k for k, q in _rate_buckets.items() if not q or (now - q[-1] > 60.0)]
            for k in stale_keys:
                del _rate_buckets[k]
            if len(_rate_buckets) >= MAX_RATE_BUCKETS:
                oldest = next(iter(_rate_buckets), None)
                if oldest is not None:
                    del _rate_buckets[oldest]
        bucket = _rate_buckets[f"{client_ip}:{request.url.path}"]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_PER_MIN:
            return Response(
                content=json.dumps({"detail": "Rate limit exceeded. Please retry shortly."}),
                status_code=429,
                media_type="application/json",
                headers={"Retry-After": "60"},
            )
        bucket.append(now)

    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    if any(request.url.path == p or request.url.path.startswith(p + "/") for p in NO_STORE_PATHS):
        response.headers["Cache-Control"] = "no-store, private"
    elif request.method == "GET" and response.status_code == 200 and any(
        request.url.path == p or request.url.path.startswith(p + "/") for p in STATIC_GET_CACHE_PATHS
    ):
        response.headers.setdefault("Cache-Control", "public, max-age=300, stale-while-revalidate=900")
    logger.info(
        json.dumps(
            {
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration_ms": duration_ms,
            }
        )
    )
    return response


class Filters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    models: list[str] = Field(default_factory=list, max_length=50)
    fuel_types: list[str] = Field(default_factory=list, max_length=10)
    transmissions: list[str] = Field(default_factory=list, max_length=10)
    engine_sizes: list[float] = Field(default_factory=list, max_length=25)
    year_min: int | None = None
    year_max: int | None = None
    price_min: float | None = Field(None, ge=0, allow_inf_nan=False)
    price_max: float | None = Field(None, ge=0, allow_inf_nan=False)
    mileage_min: float | None = Field(None, ge=0, allow_inf_nan=False)
    mileage_max: float | None = Field(None, ge=0, allow_inf_nan=False)
    mpg_min: float | None = Field(None, gt=0, allow_inf_nan=False)
    mpg_max: float | None = Field(None, gt=0, allow_inf_nan=False)

    @model_validator(mode="after")
    def check_range(self):
        for c in ["year", "price", "mileage", "mpg"]:
            lo, hi = getattr(self, c + "_min"), getattr(self, c + "_max")
            if lo is not None and hi is not None and lo > hi:
                raise ValueError(f"{c}_min must not exceed {c}_max")
        return self


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid")
    filters: Filters = Field(default_factory=Filters)
    page: int = Field(1, ge=1, le=10000)
    page_size: int = Field(25, ge=1, le=100)
    sort_by: Literal["price", "year", "mileage", "model", "listing_id"] = "listing_id"
    descending: bool = False


class Vehicle(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    model: str = Field(min_length=1, max_length=100)
    year: int = Field(strict=True)
    transmission: str
    mileage: int = Field(ge=0, strict=True)
    fuelType: str
    tax: int = Field(ge=0, strict=True)
    mpg: float = Field(gt=0)
    engineSize: float = Field(ge=0)


class CompareRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    models: list[str] = Field(min_length=2, max_length=4)


class BenchmarkEvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    model: str = Field(min_length=1, max_length=100)
    year: int = Field(strict=True)
    transmission: str
    mileage: int = Field(ge=0, strict=True)
    fuelType: str
    tax: int = Field(ge=0, strict=True)
    mpg: float = Field(gt=0)
    engineSize: float = Field(ge=0)
    asking_price: float = Field(gt=0, le=500000)
    reference_population: Literal["train", "all"] = "train"
    exclude_listing_id: int | None = Field(default=None, ge=1)


class BatchPredictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[dict[str, Any]] = Field(min_length=1, max_length=200)


class CanonicalValuationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    listing_id: int | None = Field(default=None, ge=1)
    model: str | None = Field(default=None, min_length=1, max_length=100)
    year: int | None = Field(default=None, strict=True)
    transmission: str | None = None
    mileage: int | None = Field(default=None, ge=0, strict=True)
    fuelType: str | None = None
    tax: int | None = Field(default=None, ge=0, strict=True)
    mpg: float | None = Field(default=None, gt=0)
    engineSize: float | None = Field(default=None, ge=0)
    asking_price: float | None = Field(default=None, gt=0, le=500000)
    reference_population: Literal["train", "all"] = "train"
    exclude_listing_id: int | None = Field(default=None, ge=1)


class ReportPdfRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    report_type: Literal[
        "market_overview",
        "vehicle_valuation",
        "vehicle_comparison",
        "benchmark_deal",
        "executive_findings",
        "model_evaluation",
        "fleet_batch",
    ] = "market_overview"
    filters: Filters = Field(default_factory=Filters)
    models: list[str] = Field(default_factory=list, max_length=4)
    valuation: dict[str, Any] | None = None
    benchmark: dict[str, Any] | None = None
    batch_summary: dict[str, Any] | None = None
    batch_rows: list[dict[str, Any]] | None = None


def records(df: pd.DataFrame) -> list[dict[str, Any]]:
    return json.loads(df.to_json(orient="records"))


def select(f: Filters) -> pd.DataFrame:
    df = data()
    mask = pd.Series(True, index=df.index)
    for field, col in [("models", "model"), ("fuel_types", "fuelType"), ("transmissions", "transmission")]:
        vals = getattr(f, field)
        if vals:
            if not set(vals) <= set(df[col]):
                raise HTTPException(422, f"Unknown {field}: {sorted(set(vals) - set(df[col]))}")
            mask &= df[col].isin(vals)
    if f.engine_sizes:
        known_engines = {round(float(x), 3) for x in df["engineSize"].unique()}
        req_engines = [round(float(x), 3) for x in f.engine_sizes]
        unknown = [x for x in req_engines if x not in known_engines]
        if unknown:
            raise HTTPException(422, f"Unknown engine_sizes: {unknown}")
        mask &= df["engineSize"].round(3).isin(req_engines)
    for c in ["year", "price", "mileage", "mpg"]:
        lo, hi = getattr(f, c + "_min"), getattr(f, c + "_max")
        if lo is not None:
            mask &= df[c] >= lo
        if hi is not None:
            mask &= df[c] <= hi
    return df.loc[mask]


def summary(df: pd.DataFrame) -> dict[str, Any]:
    if df.empty:
        return dict(
            listings=0,
            median_price=None,
            mean_price=None,
            min_price=None,
            max_price=None,
            median_mileage=None,
            median_mpg=None,
            models=0,
            price_p25=None,
            price_p75=None,
            share_of_dataset_pct=0,
        )
    return dict(
        listings=len(df),
        median_price=float(df.price.median()),
        mean_price=float(df.price.mean()),
        min_price=int(df.price.min()),
        max_price=int(df.price.max()),
        median_mileage=float(df.mileage.median()),
        median_mpg=float(df.mpg.median()),
        models=int(df.model.nunique()),
        price_p25=float(df.price.quantile(0.25)),
        price_p75=float(df.price.quantile(0.75)),
        share_of_dataset_pct=100 * len(df) / len(data()),
    )


def group(df: pd.DataFrame, col: str) -> list[dict[str, Any]]:
    if df.empty:
        return []
    g = (
        df.groupby(col, observed=True)
        .agg(
            listings=("price", "size"),
            median_price=("price", "median"),
            mean_price=("price", "mean"),
            median_mileage=("mileage", "median"),
            median_mpg=("mpg", "median"),
            price_p25=("price", lambda x: x.quantile(0.25)),
            price_p75=("price", lambda x: x.quantile(0.75)),
        )
        .reset_index()
        .rename(columns={col: "segment"})
    )
    g["share_pct"] = 100 * g.listings / len(df)
    g["small_sample"] = g.listings < BENCHMARK_MIN_N
    return records(g.sort_values("segment") if col == "year" else g.sort_values("listings", ascending=False))


def bins(df: pd.DataFrame, col: str, edges: list[float], labels: list[str]) -> list[dict[str, Any]]:
    counts = pd.cut(df[col], bins=edges, labels=labels, right=False, include_lowest=True)
    return [{"band": k, "count": int(v)} for k, v in counts.value_counts(sort=False).items()]


def _run_ml_prediction(v: Vehicle | BenchmarkEvaluateRequest) -> dict[str, Any]:
    e = evaluation()
    x = {k: getattr(v, k) for k in FEATURES}
    d = data()
    model = x["model"].strip()
    if model not in e["model_mapping"]:
        raise HTTPException(422, "Model not present in training data")
    x["model"] = e["model_mapping"][model]
    for c, vals in e["training_categories"].items():
        if x[c] not in vals:
            raise HTTPException(422, f"Unsupported {c}")
    for c, r in e["training_ranges"].items():
        if not r["min"] <= x[c] <= r["max"]:
            raise HTTPException(422, f"{c} outside training range {r}")

    model_rows = d[d.model == model]
    peers = model_rows[
        (model_rows.year == v.year)
        & (model_rows.fuelType == v.fuelType)
        & (model_rows.transmission == v.transmission)
    ]
    if peers.empty:
        if (model, int(v.year), str(v.fuelType), str(v.transmission)) in taxonomy_combos():
            peers = model_rows if not model_rows.empty else d
        else:
            raise HTTPException(422, "No observed model/year/fuel/transmission combination in dataset taxonomy")

    p = float(estimator().predict(pd.DataFrame([x], columns=FEATURES))[0])
    q = e["approximate_error_band"]["half_width"]
    warnings = [
        "Historical asking-price estimate (1996–2020 vehicle model years; listing dates absent), not a current-market quote.",
        f"Heuristic band (±{round(q, 2):,.2f}) equals the 90th percentile of absolute training OOF errors (coverage assessed separately on holdout at {e['approximate_error_band']['observed_holdout_coverage'] * 100:.2f}%), not a calibrated conformal interval.",
    ]
    if len(peers) < BENCHMARK_MIN_N:
        warnings.append("Small comparable segment; estimate may be unreliable.")
    if not peers.mileage.min() <= v.mileage <= peers.mileage.max():
        warnings.append("Mileage outside observed peer segment range.")
    if v.engineSize not in peers.engineSize.values:
        warnings.append("Engine size not observed in this peer segment.")
    if v.engineSize == 0:
        warnings.append("Zero engine size may be missing or an electric vehicle; verify input.")
    if model in {"Mustang", "Tourneo Custom", "Puma", "Escort", "Ranger", "Transit Tourneo", "Streetka", "Fusion"}:
        warnings.append(f"Holdout coverage/error risk is elevated or unverified for {model}; review comparable listings closely.")
    if v.fuelType in {"Hybrid", "Electric", "Other"}:
        warnings.append(f"Alternative-fuel holdout sample is sparse or absent ({v.fuelType}); verify against current listings.")
    if p < 0:
        warnings.append("Model produced a negative price; result clipped to zero.")

    return {
        "predicted_price": round(max(0.0, p), 2),
        "heuristic_band": {
            "lower": round(max(0.0, p - q), 2),
            "upper": round(max(0.0, p + q), 2),
        },
        "peer_segment": {
            "listings": len(peers),
            "median_price": float(peers.price.median()),
            "price_p25": float(peers.price.quantile(0.25)),
            "price_p75": float(peers.price.quantile(0.75)),
        },
        "selected_model": e["selected_model"],
        "warnings": warnings,
    }


def _recommended_review_action(classification: str, eligible: bool) -> str:
    if not eligible or classification == "Insufficient comparables":
        return (
            "Strict benchmark unavailable (<30 exact comparables or zero engine size). "
            "Route to manual specification and broader peer appraisal before quoting."
        )
    if classification == "Above cohort Q3":
        return (
            "Asking price sits above cohort Q3. Investigate trim level, optional packs, warranty, "
            "service history, and physical condition before suggesting any price adjustment."
        )
    if classification == "Below cohort Q1":
        return (
            "Asking price sits below cohort Q1. Verify specification accuracy, mileage history, "
            "previous damage/category status, and mechanical condition before treating as attractive value."
        )
    return (
        "Asking price aligns within the matched cohort interquartile range (Q1–Q3). "
        "Proceed with routine condition and specification verification."
    )


@app.get("/health")
def health():
    return {
        "status": "ok",
        "rows": len(data()),
        "selected_model": evaluation()["selected_model"],
        "data_mode": "synthetic_demo" if IS_PUBLIC_DEMO_MODE else "verified_local",
    }


@app.get("/api/v1/metadata")
def metadata():
    d = data()
    e = evaluation()
    return {
        "data_mode": "synthetic_demo" if IS_PUBLIC_DEMO_MODE else "verified_local",
        "scope": (
            "Public Cloud Demo Mode combines verified historical research aggregates (17,811 findings; R2 0.9430 ML pipeline) with explicitly labeled Synthetic Demonstration Records sampled from segment statistics."
            if IS_PUBLIC_DEMO_MODE
            else "Historical Ford asking prices; no listing dates, actual sales, inventory age or revenue. Currency and mileage units require source confirmation."
        ),
        "filter_options": {
            **{c: sorted(d[c].unique().tolist()) for c in ["model", "fuelType", "transmission"]},
            "engineSize": sorted(float(x) for x in d["engineSize"].unique()),
        },
        "ranges": {c: {"min": float(d[c].min()), "max": float(d[c].max())} for c in NUM + ["price"]},
        "prediction_options": {"model": sorted(e["model_mapping"]), **e["training_categories"]},
        "prediction_ranges": e["training_ranges"],
        "small_sample_threshold": BENCHMARK_MIN_N,
    }


@app.post("/api/v1/analytics")
def analytics(f: Filters):
    d = select(f)
    scatter = d.sample(min(len(d), 1200), random_state=42) if len(d) else d
    bands = pd.cut(
        d.mileage,
        [0, 10000, 25000, 50000, 75000, 100000, np.inf],
        labels=["0–10k", "10–25k", "25–50k", "50–75k", "75–100k", "100k+"],
        right=False,
    )
    return {
        "summary": summary(d),
        "by_model": group(d, "model"),
        "by_year": group(d, "year"),
        "by_fuel": group(d, "fuelType"),
        "by_transmission": group(d, "transmission"),
        "by_mileage_band": group(d.assign(mileage_band=bands), "mileage_band"),
        "price_histogram": bins(
            d,
            "price",
            [0, 5000, 10000, 15000, 20000, 25000, 30000, 40000, np.inf],
            ["0–5k", "5–10k", "10–15k", "15–20k", "20–25k", "25–30k", "30–40k", "40k+"],
        ),
        "scatter": records(scatter[["listing_id", "model", "year", "mileage", "price", "fuelType"]]),
        "scatter_sample_size": len(scatter),
        "correlations": {
            c: (
                float(d.price.corr(d[c]))
                if len(d) > 1 and d.price.nunique() > 1 and d[c].nunique() > 1
                else None
            )
            for c in NUM
        },
        "caveats": [
            "All KPIs reflect the active filters. Shares use the filtered denominator except share_of_dataset_pct.",
            "Model year differences are cross-sectional, not actual depreciation.",
            "Scatter uses a deterministic sample; all summary statistics use the full filtered set.",
            "Segments with fewer than 30 listings are flagged.",
        ],
    }


@app.post("/api/v1/analytics/deep")
def analytics_deep(f: Filters):
    d = select(f)
    cols = ["price", "year", "mileage", "tax", "mpg", "engineSize"]
    if len(d) > 1:
        corr_df = d[cols].corr()
        corr_matrix = [
            {
                "x": c1,
                "y": c2,
                "r": None if pd.isna(corr_df.loc[c1, c2]) else round(float(corr_df.loc[c1, c2]), 4),
            }
            for c1 in cols
            for c2 in cols
        ]
    else:
        corr_matrix = [{"x": c1, "y": c2, "r": None} for c1 in cols for c2 in cols]

    if d.empty:
        return {
            "summary": summary(d),
            "correlation_matrix": corr_matrix,
            "model_boxplots": [],
            "mpg_by_model": [],
            "mpg_by_fuel": [],
            "engine_distribution": [],
            "year_curves_top_models": [],
        }

    box_rows = []
    for model_name, grp in d.groupby("model"):
        box_rows.append(
            {
                "model": model_name,
                "listings": int(len(grp)),
                "min": float(grp.price.min()),
                "p25": float(grp.price.quantile(0.25)),
                "median": float(grp.price.median()),
                "p75": float(grp.price.quantile(0.75)),
                "max": float(grp.price.max()),
                "mean": float(grp.price.mean()),
                "median_mpg": float(grp.mpg.median()),
                "mean_mpg": float(grp.mpg.mean()),
                "min_mpg": float(grp.mpg.min()),
                "max_mpg": float(grp.mpg.max()),
                "small_sample": bool(len(grp) < BENCHMARK_MIN_N),
            }
        )
    box_rows.sort(key=lambda r: r["listings"], reverse=True)

    fuel_mpg = []
    for fuel, grp in d.groupby("fuelType"):
        fuel_mpg.append(
            {
                "fuelType": fuel,
                "listings": int(len(grp)),
                "median_mpg": float(grp.mpg.median()),
                "mean_mpg": float(grp.mpg.mean()),
                "median_price": float(grp.price.median()),
                "small_sample": bool(len(grp) < BENCHMARK_MIN_N),
            }
        )
    fuel_mpg.sort(key=lambda r: r["listings"], reverse=True)

    eng_rows = []
    for eng, grp in d.groupby("engineSize"):
        eng_rows.append(
            {
                "engineSize": float(eng),
                "listings": int(len(grp)),
                "median_price": float(grp.price.median()),
                "median_mpg": float(grp.mpg.median()),
                "small_sample": bool(len(grp) < BENCHMARK_MIN_N),
            }
        )
    eng_rows.sort(key=lambda r: r["engineSize"])

    top_models = [r["model"] for r in box_rows[:6]]
    yc = (
        d[d.model.isin(top_models)]
        .groupby(["model", "year"])
        .agg(listings=("price", "size"), median_price=("price", "median"))
        .reset_index()
        .sort_values(["model", "year"])
    )

    return {
        "summary": summary(d),
        "correlation_matrix": corr_matrix,
        "model_boxplots": box_rows,
        "mpg_by_model": box_rows,
        "mpg_by_fuel": fuel_mpg,
        "engine_distribution": eng_rows,
        "year_curves_top_models": records(yc),
    }


@app.post("/api/v1/listings")
def listings(q: Query):
    d = select(q.filters).sort_values(
        [q.sort_by, "listing_id"] if q.sort_by != "listing_id" else ["listing_id"],
        ascending=[not q.descending, True] if q.sort_by != "listing_id" else [not q.descending],
    )
    start = (q.page - 1) * q.page_size
    return {
        "total": len(d),
        "page": q.page,
        "page_size": q.page_size,
        "data_mode": "synthetic_demo" if IS_PUBLIC_DEMO_MODE else "verified_local",
        "rows": records(d.iloc[start : start + q.page_size]),
    }


@app.post("/api/v1/export.csv")
def export(f: Filters):
    enabled = os.getenv("ENABLE_PUBLIC_RAW_EXPORT")
    allow_export = ENABLE_PUBLIC_RAW_EXPORT if enabled is None else enabled.strip().lower() in {"1", "true", "yes"}
    if not allow_export:
        raise HTTPException(
            status_code=403,
            detail=(
                "Raw row-level CSV export is disabled in public deployment pending upstream dataset "
                "redistribution clearance. Aggregated Markdown and executive PDF reports remain enabled."
            ),
        )
    return Response(
        select(f).to_csv(index=False),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="ford-filtered-listings.csv"'},
    )


@app.post("/api/v1/report.md")
def report(f: Filters):
    d = select(f)
    s = summary(d)
    lines = [
        "# Ford listing intelligence — filtered report",
        "",
        "Historical asking prices; no actual sales data.",
        "",
        "## Filters",
        f"`{f.model_dump_json()}`",
        "",
        "## Summary",
    ] + [f'- {k}: {v if v is not None else "N/A"}' for k, v in s.items()]
    if not d.empty:
        lines += [
            "",
            "## Largest model segments",
            "| Model | Listings | Median asking price |",
            "|---|---:|---:|",
        ] + [f"| {r['segment']} | {r['listings']} | {r['median_price']:.2f} |" for r in group(d, "model")[:10]]
    lines += [
        "",
        "## Limitations",
        "Historical cross-section. Model year is not sale date; price differences are not realized depreciation. Price units require verification. Small samples can be unstable.",
    ]
    return Response(
        "\n".join(lines),
        media_type="text/markdown",
        headers={"Content-Disposition": 'attachment; filename="ford-market-report.md"'},
    )


_CANONICAL_SPEC_FIELDS = ("model", "year", "transmission", "mileage", "fuelType", "tax", "mpg", "engineSize")


def _is_num(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _fmt_int_hu(value: Any) -> str:
    if value is None or not _is_num(value):
        return "—"
    return f"{int(Decimal(str(float(value))).quantize(Decimal('1'), rounding=ROUND_HALF_UP)):,}"


def _resolve_canonical_subject(
    payload: dict[str, Any],
    *,
    expect_asking: bool = False,
) -> tuple[dict[str, Any], float | None, Literal["train", "all"], int | None, int | None]:
    if not isinstance(payload, dict) or not payload:
        raise HTTPException(
            422,
            "Canonical valuation/report payload requires either listing_id or complete vehicle specifications.",
        )

    subj_nested = payload.get("subject")
    if isinstance(subj_nested, dict):
        merged = {**subj_nested}
        for key, val in payload.items():
            if key == "subject":
                continue
            if key in (*_CANONICAL_SPEC_FIELDS, "asking_price", "listing_id", "reference_population", "exclude_listing_id"):
                if key in subj_nested and subj_nested[key] is not None and val is not None:
                    if str(subj_nested[key]).strip() != str(val).strip():
                        raise HTTPException(422, f"Top-level '{key}' contradicts nested subject['{key}'].")
                if val is not None:
                    merged[key] = val
            else:
                merged[key] = val
        payload = merged

    listing_id_raw = payload.get("listing_id")
    exclude_raw = payload.get("exclude_listing_id")
    ref_pop_raw = payload.get("reference_population", "train")
    if ref_pop_raw not in {"train", "all"}:
        raise HTTPException(422, "reference_population must be 'train' or 'all'.")
    reference_population: Literal["train", "all"] = ref_pop_raw

    exclude_listing_id: int | None = None
    if exclude_raw is not None:
        if isinstance(exclude_raw, bool) or not isinstance(exclude_raw, int) or exclude_raw < 1:
            raise HTTPException(422, "exclude_listing_id must be a positive integer.")
        exclude_listing_id = int(exclude_raw)

    if listing_id_raw is not None:
        if isinstance(listing_id_raw, bool) or not isinstance(listing_id_raw, int) or listing_id_raw < 1:
            raise HTTPException(422, "listing_id must be a positive integer.")
        listing_id = int(listing_id_raw)
        df = data()
        row_df = df[df["listing_id"] == listing_id]
        if row_df.empty:
            raise HTTPException(422, f"Listing #{listing_id} not found in cleaned dataset.")
        row = row_df.iloc[0]
        auth_spec = {
            "model": str(row["model"]),
            "year": int(row["year"]),
            "transmission": str(row["transmission"]),
            "mileage": int(row["mileage"]),
            "fuelType": str(row["fuelType"]),
            "tax": int(row["tax"]),
            "mpg": float(row["mpg"]),
            "engineSize": float(row["engineSize"]),
        }
        auth_price = float(row["price"])
        for key in _CANONICAL_SPEC_FIELDS:
            if key in payload and payload[key] is not None:
                val = payload[key]
                if isinstance(auth_spec[key], str):
                    if str(val).strip() != auth_spec[key]:
                        raise HTTPException(422, f"Payload field '{key}' ({val}) contradicts authoritative listing #{listing_id} ({auth_spec[key]}).")
                elif isinstance(auth_spec[key], int):
                    if isinstance(val, bool) or int(val) != auth_spec[key]:
                        raise HTTPException(422, f"Payload field '{key}' ({val}) contradicts authoritative listing #{listing_id} ({auth_spec[key]}).")
                else:
                    if not _is_num(val) or abs(float(val) - auth_spec[key]) > 1e-3:
                        raise HTTPException(422, f"Payload field '{key}' ({val}) contradicts authoritative listing #{listing_id} ({auth_spec[key]}).")
        asking_raw = payload.get("asking_price")
        if asking_raw is not None:
            if not _is_num(asking_raw) or float(asking_raw) <= 0:
                raise HTTPException(422, "asking_price must be a positive number.")
            if abs(float(asking_raw) - auth_price) > 0.5:
                raise HTTPException(422, f"Payload asking_price ({asking_raw}) contradicts authoritative listing #{listing_id} ({auth_price}).")
            asking_price: float | None = float(asking_raw)
        else:
            asking_price = auth_price if expect_asking or payload.get("include_listing_asking_price", True) else None
        if exclude_listing_id is None:
            exclude_listing_id = listing_id
        elif exclude_listing_id != listing_id:
            raise HTTPException(422, f"exclude_listing_id ({exclude_listing_id}) contradicts listing_id ({listing_id}).")
        return auth_spec, asking_price, reference_population, exclude_listing_id, listing_id

    missing = [k for k in _CANONICAL_SPEC_FIELDS if k not in payload or payload[k] is None]
    if missing:
        raise HTTPException(
            422,
            f"Incomplete vehicle payload; missing required specification field(s): {', '.join(missing)}. Pass listing_id or all 8 specification fields.",
        )

    try:
        vehicle = Vehicle(
            model=str(payload["model"]).strip(),
            year=int(payload["year"]),
            transmission=str(payload["transmission"]).strip(),
            mileage=int(payload["mileage"]),
            fuelType=str(payload["fuelType"]).strip(),
            tax=int(payload["tax"]),
            mpg=float(payload["mpg"]),
            engineSize=float(payload["engineSize"]),
        )
    except Exception as exc:
        raise HTTPException(422, f"Invalid vehicle specification in canonical payload: {exc}") from exc

    asking_raw = payload.get("asking_price")
    asking_price = None
    if asking_raw is not None:
        if not _is_num(asking_raw) or float(asking_raw) <= 0 or float(asking_raw) > 500000:
            raise HTTPException(422, "asking_price must be between 0 and 500,000.")
        asking_price = float(asking_raw)
    elif expect_asking:
        raise HTTPException(422, "benchmark_deal payload requires a positive asking_price or listing_id.")

    return vehicle.model_dump(), asking_price, reference_population, exclude_listing_id, exclude_listing_id


def _compute_canonical_valuation(
    subject: dict[str, Any],
    *,
    asking_price: float | None,
    reference_population: Literal["train", "all"] = "train",
    exclude_listing_id: int | None = None,
    source_listing_id: int | None = None,
) -> dict[str, Any]:
    vehicle = Vehicle(**subject)
    explain_res = predict_explain(vehicle)
    ml_pred = float(explain_res["predicted_price"])
    probe_asking = float(asking_price) if asking_price is not None else float(min(500000.0, max(1.0, ml_pred)))
    bench = _evaluate_strict_benchmark(
        BenchmarkEvaluateRequest(
            **subject,
            asking_price=probe_asking,
            reference_population=reference_population,
            exclude_listing_id=exclude_listing_id,
        ),
        include_peers=True,
    )

    comp_n = int(bench["comparable_count"])
    eligible = bool(bench["eligible"])
    bench_med = bench["benchmark_median"]
    bench_p25 = bench["benchmark_p25"]
    bench_p75 = bench["benchmark_p75"]

    ml_vs_cohort_amount: float | None = None
    ml_vs_cohort_pct: float | None = None
    if eligible and isinstance(bench_med, (int, float)) and bench_med > 0:
        ml_vs_cohort_amount = round(ml_pred - float(bench_med), 2)
        ml_vs_cohort_pct = round((ml_pred / float(bench_med) - 1.0) * 100.0, 2)

    if asking_price is not None:
        valuation_mode: Literal["asking_price_benchmark", "ml_estimate_only"] = "asking_price_benchmark"
        classification = str(bench["classification"])
        recommended_action = str(bench["recommended_action"])
        diff_amount = bench["diff_amount"]
        diff_pct = bench["diff_pct"]
    else:
        valuation_mode = "ml_estimate_only"
        diff_amount = None
        diff_pct = None
        if not eligible or bench_p25 is None or bench_p75 is None:
            classification = "ML Estimate Only — Insufficient Comparables (<30)"
            recommended_action = (
                "Strict benchmark unavailable (<30 exact comparables or zero engine size). "
                "Use ML forecast cautiously alongside broader model/year peers."
            )
        elif ml_pred < float(bench_p25):
            classification = "ML Estimate Below Peer Q1 (No Asking Price)"
            recommended_action = (
                "No asking price supplied. ML estimate sits below peer Q1; compare trim and condition "
                "against exact peer quartiles when setting an offer or listing target."
            )
        elif ml_pred > float(bench_p75):
            classification = "ML Estimate Above Peer Q3 (No Asking Price)"
            recommended_action = (
                "No asking price supplied. ML estimate sits above peer Q3; confirm option specs and mileage "
                "before pricing above the matched peer interquartile range."
            )
        else:
            classification = "ML Estimate Within Peer IQR (No Asking Price)"
            recommended_action = (
                "No asking price supplied. ML estimate aligns inside the matched peer Q1–Q3 band; "
                "anchor target asking or offer price around peer median and condition inspection."
            )

    warnings = list(dict.fromkeys([*(explain_res.get("warnings") or []), *(bench.get("warnings") or [])]))
    return {
        "valuation_mode": valuation_mode,
        "source_listing_id": source_listing_id,
        "subject": subject,
        "asking_price": asking_price,
        "mileage_band": bench["mileage_band"],
        "reference_population": reference_population,
        "reference_description": bench["reference_description"],
        "min_comparables_required": BENCHMARK_MIN_N,
        "comparable_count": comp_n,
        "eligible": eligible,
        "classification": classification,
        "benchmark_median": bench_med,
        "benchmark_p25": bench_p25,
        "benchmark_p75": bench_p75,
        "diff_amount": diff_amount,
        "diff_pct": diff_pct,
        "ml_vs_cohort_amount": ml_vs_cohort_amount,
        "ml_vs_cohort_pct": ml_vs_cohort_pct,
        "recommended_action": recommended_action,
        "warnings": warnings,
        "ml_estimate": {
            "predicted_price": explain_res["predicted_price"],
            "heuristic_band": explain_res["heuristic_band"],
            "peer_segment": explain_res["peer_segment"],
            "selected_model": explain_res["selected_model"],
        },
        "explain": explain_res,
        "peer_listings_scope": bench["peer_listings_scope"],
        "peer_listings": bench["peer_listings"],
    }


def _evaluate_canonical_report_payload(payload: dict[str, Any], *, expect_asking: bool = False) -> dict[str, Any]:
    subject, asking_price, reference_population, exclude_listing_id, source_listing_id = _resolve_canonical_subject(
        payload,
        expect_asking=expect_asking,
    )
    canonical = _compute_canonical_valuation(
        subject,
        asking_price=asking_price,
        reference_population=reference_population,
        exclude_listing_id=exclude_listing_id,
        source_listing_id=source_listing_id,
    )

    ml_pred = float(canonical["ml_estimate"]["predicted_price"])
    band_lo = float(canonical["ml_estimate"]["heuristic_band"]["lower"])
    band_hi = float(canonical["ml_estimate"]["heuristic_band"]["upper"])

    # Reject stale/mixed UI snapshots rather than silently pairing old metrics with recomputed specs.
    ml_field = payload.get("ml_estimate")
    if isinstance(ml_field, dict):
        if _is_num(ml_field.get("predicted_price")) and abs(float(ml_field["predicted_price"]) - ml_pred) > 0.05:
            raise HTTPException(
                422,
                f"Stale valuation payload: ml_estimate.predicted_price ({ml_field['predicted_price']}) != canonical ({ml_pred:.2f}).",
            )
        hb = ml_field.get("heuristic_band")
        if isinstance(hb, dict):
            if _is_num(hb.get("lower")) and abs(float(hb["lower"]) - band_lo) > 0.55:
                raise HTTPException(
                    422,
                    f"Stale valuation payload: heuristic_band.lower ({hb['lower']}) != canonical ({band_lo:.2f}).",
                )
            if _is_num(hb.get("upper")) and abs(float(hb["upper"]) - band_hi) > 0.55:
                raise HTTPException(
                    422,
                    f"Stale valuation payload: heuristic_band.upper ({hb['upper']}) != canonical ({band_hi:.2f}).",
                )
    elif _is_num(ml_field) and abs(float(ml_field) - ml_pred) > 0.05:
        raise HTTPException(
            422,
            f"Stale valuation payload: ml_estimate ({ml_field}) != canonical ({ml_pred:.2f}).",
        )

    if _is_num(payload.get("predicted_price")) and abs(float(payload["predicted_price"]) - ml_pred) > 0.05:
        raise HTTPException(
            422,
            f"Stale valuation payload: predicted_price ({payload['predicted_price']}) != canonical ({ml_pred:.2f}).",
        )
    if _is_num(payload.get("heuristic_lower")) and abs(float(payload["heuristic_lower"]) - band_lo) > 0.55:
        raise HTTPException(
            422,
            f"Stale valuation payload: heuristic_lower ({payload['heuristic_lower']}) != canonical ({band_lo:.2f}).",
        )
    if _is_num(payload.get("heuristic_upper")) and abs(float(payload["heuristic_upper"]) - band_hi) > 0.55:
        raise HTTPException(
            422,
            f"Stale valuation payload: heuristic_upper ({payload['heuristic_upper']}) != canonical ({band_hi:.2f}).",
        )

    if _is_num(payload.get("comparable_count")) and int(payload["comparable_count"]) != canonical["comparable_count"]:
        raise HTTPException(
            422,
            f"Stale valuation payload: comparable_count ({payload['comparable_count']}) != canonical ({canonical['comparable_count']}).",
        )

    for key in ("benchmark_median", "benchmark_p25", "benchmark_p75"):
        if key in payload and payload[key] is not None:
            canon_val = canonical.get(key)
            if not _is_num(payload[key]) or canon_val is None or abs(float(payload[key]) - float(canon_val)) > 0.55:
                raise HTTPException(
                    422,
                    f"Stale valuation payload: {key} ({payload[key]}) != canonical ({canon_val}).",
                )

    if "diff_pct" in payload and payload["diff_pct"] is not None:
        canon_diff = canonical.get("diff_pct")
        if not _is_num(payload["diff_pct"]) or canon_diff is None or abs(float(payload["diff_pct"]) - float(canon_diff)) > 0.05:
            raise HTTPException(
                422,
                f"Stale valuation payload: diff_pct ({payload['diff_pct']}) != canonical ({canon_diff}).",
            )

    return canonical


@app.post("/api/v1/report.pdf")
def report_pdf(req: ReportPdfRequest):
    if req.report_type == "market_overview":
        d = select(req.filters)
        s = summary(d)
        kpis = [
            ("Filtered Listings", f"{s['listings']:,}"),
            ("Distinct Models", f"{s['models']}"),
            ("Median Asking Price", f"{s['median_price']:,.0f}" if s["median_price"] is not None else "Unavailable"),
            ("Mean Asking Price", f"{s['mean_price']:,.2f}" if s["mean_price"] is not None else "Unavailable"),
            ("Price IQR (Q1 – Q3)", f"{s['price_p25']:,.0f} – {s['price_p75']:,.0f}" if s["price_p25"] is not None else "Unavailable"),
            ("Median Mileage", f"{s['median_mileage']:,.0f}" if s["median_mileage"] is not None else "Unavailable"),
            ("Median Recorded MPG", f"{s['median_mpg']:,.1f}" if s["median_mpg"] is not None else "Unavailable"),
        ]
        tables = []
        charts = []
        if not d.empty:
            top = group(d, "model")[:12]
            charts.append(
                {
                    "type": "horizontal_bar",
                    "title": "Portfolio Mix: Top Models by Historical Listing Count",
                    "caption": "Filtered count and segment median asking price in source units.",
                    "height_mm": 44,
                    "items": [
                        {
                            "label": r["segment"],
                            "value": r["listings"],
                            "value_label": f"{r['listings']:,} (Med {r['median_price']:,.0f})",
                            "tone": "navy",
                        }
                        for r in top[:8]
                    ],
                }
            )
            tables.append(
                {
                    "title": "Model Portfolio Breakdown (Top 12 by Listing Count)",
                    "headers": ["Model", "Listings", "Share %", "Median Price", "IQR (Q1 – Q3)", "Median Mileage"],
                    "aligns": ["left", "right", "right", "right", "right", "right"],
                    "col_widths_mm": [36, 24, 22, 28, 38, 30],
                    "rows": [
                        [
                            r["segment"],
                            f"{r['listings']:,}",
                            f"{r['share_pct']:.2f}%",
                            f"{r['median_price']:,.0f}",
                            f"{r['price_p25']:,.0f} – {r['price_p75']:,.0f}",
                            f"{r['median_mileage']:,.0f}",
                        ]
                        for r in top
                    ],
                }
            )
        pdf_bytes = build_pdf_report(
            title="Executive Market Intelligence Report",
            subtitle=(
                "Synthetic demonstration filter-responsive showcase (sampled from permitted segment aggregates)"
                if IS_PUBLIC_DEMO_MODE
                else "Filter-responsive snapshot of historical Ford used-vehicle listings"
            ),
            eyebrow="MARKET INTELLIGENCE SNAPSHOT" + (" — SYNTHETIC DEMO" if IS_PUBLIC_DEMO_MODE else ""),
            filters=req.filters.model_dump(),
            kpis=kpis,
            charts=charts,
            tables=tables,
            recommendations=[
                "Anchor pricing discussions to model-, year-, and mileage-specific quartiles rather than portfolio-wide averages.",
                "Flag segments below 30 listings before making comparative valuation judgments.",
            ],
            limitations=[
                *(
                    ["Public Cloud Demonstration Mode: interactive filtered counts and distributions in this PDF are synthetic demonstration records sampled from segment statistics, NOT original scraped listings."]
                    if IS_PUBLIC_DEMO_MODE
                    else []
                ),
                "Historical asking prices across 1996–2020 vehicle model years only (no confirmed listing or sale dates, dealer stock duration, or live inventory).",
                "Currency, distance, and MPG conventions require source provenance confirmation prior to external pricing use.",
            ],
        )
    elif req.report_type == "vehicle_comparison":
        d = data()
        models = req.models or ["Fiesta", "Focus"]
        sub = d[d.model.isin(models)]
        rows = []
        bar_items = []
        for m in models:
            grp = sub[sub.model == m]
            if grp.empty:
                continue
            med_p = float(grp.price.median())
            bar_items.append(
                {
                    "label": m,
                    "value": med_p,
                    "value_label": f"{med_p:,.0f} (n={len(grp):,})",
                    "tone": "teal" if len(grp) >= 30 else "amber",
                }
            )
            rows.append(
                [
                    m,
                    f"{len(grp):,}",
                    f"{int(grp.year.min())}–{int(grp.year.max())}",
                    f"{med_p:,.0f}",
                    f"{grp.price.quantile(0.25):,.0f} – {grp.price.quantile(0.75):,.0f}",
                    f"{grp.mileage.median():,.0f}",
                    f"{grp.mpg.median():.1f}",
                ]
            )
        pdf_bytes = build_pdf_report(
            title="Vehicle Comparison Studio Report",
            subtitle=f"Side-by-side cohort comparison for: {', '.join(models)}",
            eyebrow="MULTI-MODEL BENCHMARKING BRIEF",
            filters=None,
            kpis=[
                ("Compared Models", ", ".join(models)),
                ("Combined Historical Listings", f"{len(sub):,}"),
                ("Median Asking (Combined)", f"{sub.price.median():,.0f}" if not sub.empty else "Unavailable"),
                ("Lowest / Highest Model Median", f"{min(x['value'] for x in bar_items):,.0f} / {max(x['value'] for x in bar_items):,.0f}" if bar_items else "—"),
            ],
            charts=[
                {
                    "type": "horizontal_bar",
                    "title": "Median Asking Price by Compared Model",
                    "caption": "Amber bars denote small model samples or caution on direct cross-segment equivalence.",
                    "items": bar_items,
                }
            ],
            tables=[
                {
                    "title": "Model Comparison Matrix",
                    "headers": ["Model", "Listings", "Years", "Median Price", "IQR (Q1–Q3)", "Med Mileage", "Med MPG"],
                    "aligns": ["left", "right", "right", "right", "right", "right", "right"],
                    "col_widths_mm": [28, 22, 24, 24, 34, 24, 22],
                    "rows": rows,
                }
            ],
            recommendations=[
                "Account for sample-size disparities across models before drawing cross-segment conclusions.",
                "Inspect fuel, transmission, and model-year composition differences driving unadjusted median gaps.",
            ],
            limitations=[
                "Cross-sectional comparison across 1996–2020 vehicle model years (not confirmed listing dates) without trim, condition, or regional metadata; descriptive model-level spreads only.",
            ],
        )
    elif req.report_type == "executive_findings":
        findings = curated_findings()
        ev_sum = evidence_summary()
        ov = ev_sum["overall"]
        bm = ev_sum["benchmark"]
        my = ev_sum["matched_year"]
        top3_n = sum(r["listings"] for r in group(data(), "model")[:3])
        top3_pct = round(100.0 * top3_n / ov["clean"], 2)
        all_mae_red = round(100.0 * (1.0 - bm["ml_all"]["mae"] / 1351.2944341503523), 1)
        cov_mae_red = round(100.0 * (1.0 - bm["ml_same_subset"]["mae"] / bm["linear_same_subset"]["mae"]), 1)
        matched_pos_n = round(my["positive_share"] * my["cohorts"])
        pdf_bytes = build_pdf_report(
            title="Executive Business Findings & Decision Support Brief",
            subtitle="Ten verified statistical, benchmarking, and ML findings from the Ford evidence suite",
            eyebrow="EXECUTIVE RESEARCH DOSSIER (F01–F10)",
            filters=None,
            callout={
                "badge": "RESEARCH SUMMARY",
                "title": f"Strict peer rules cover {bm['coverage'] * 100:.2f}% of holdout rows; ML cuts MAE by {all_mae_red:.1f}% overall (-{cov_mae_red:.1f}% matched)",
                "body": "Combine exact 6-feature peer quartiles (n >= 30) with Gradient Boosting valuation in dense segments, and route sparse cohorts (<30 listings) or high-price outliers (>20,000 source price units) to specialist human review.",
                "tone": "blue",
            },
            kpis=[
                ("Cleaned Listings", f"{ov['clean']:,} across {ov['models']} models"),
                ("Strict Benchmark Coverage", f"{bm['coverage'] * 100:.2f}% ({bm['covered_n']:,} / {bm['test_n']:,})"),
                ("Within-Spec Mileage Slope", f"{ev_sum['within_spec_mileage']['pct_per_10k']:.2f}% / +10k (n={ev_sum['within_spec_mileage']['n']:,})"),
                ("ML Holdout R² / MAE", f"0.9430 / {bm['ml_all']['mae']:.2f} (-{all_mae_red:.1f}% all)"),
            ],
            charts=[
                {
                    "type": "horizontal_bar",
                    "title": "Core Decision Coverage & Model Fit Benchmarks",
                    "caption": "Computed dynamically from executed dataset, cohort, and holdout benchmarks.",
                    "height_mm": 35,
                    "items": [
                        {"label": "Top-3 Model Share", "value": top3_pct, "value_label": f"{top3_pct:.2f}% ({top3_n:,} rows)", "tone": "navy"},
                        {"label": "Matched-Year Positive", "value": round(my["positive_share"] * 100, 1), "value_label": f"{matched_pos_n} / {my['cohorts']} (+{my['median_pct']:.2f}% med)", "tone": "teal"},
                        {"label": "Strict Holdout Coverage", "value": round(bm["coverage"] * 100, 2), "value_label": f"{bm['coverage'] * 100:.2f}% ({bm['covered_n']:,} / {bm['test_n']:,})", "tone": "amber"},
                        {"label": "ML Holdout Variance (R²)", "value": 94.30, "value_label": f"0.9430 (MAE {bm['ml_all']['mae']:.2f})", "tone": "emerald"},
                    ],
                }
            ],
            tables=[
                {
                    "title": "Verified Decision Support Register (F01–F10)",
                    "headers": ["ID", "Decision Theme", "Verified Quantitative Evidence", "Sample"],
                    "aligns": ["left", "left", "left", "right"],
                    "col_widths_mm": [12, 34, 112, 20],
                    "rows": [[f["id"], f["theme"], f["evidence"], f"{f['sample_size']:,}"] for f in findings],
                }
            ],
            recommendations=[f"{f['id']}: {f['action']}" for f in findings],
            limitations=[
                "Findings combine fixed whole-snapshot regressions, matched cohorts, and the existing 80/20 holdout split.",
                "Requires external temporal validation and source unit verification (currency, odometer unit, MPG convention) before live pricing use.",
            ],
        )
    elif req.report_type == "model_evaluation":
        ev = evaluation()
        cv_rows = [
            [
                r["model"],
                f"{r['cv_r2']:.4f} ± {r['cv_r2_sd']:.4f}",
                f"{r['cv_mae']:,.2f}",
                f"{r['cv_rmse']:,.2f}",
            ]
            for r in ev["cv_results"]
        ]
        hold_rows = [
            [
                k,
                f"{v['r2']:.4f}",
                f"{v['mae']:,.2f}",
                f"{v['rmse']:,.2f}",
                f"{v['bias_pred_minus_actual']:+.2f}",
            ]
            for k, v in ev["holdout"].items()
        ]
        perm_items = [
            {
                "label": p["feature"],
                "value": float(p["mean_r2_drop"]),
                "value_label": f"{p['mean_r2_drop']:.4f} ± {p['sd']:.4f}",
                "tone": "teal" if p["mean_r2_drop"] > 0.1 else "navy",
            }
            for p in ev.get("permutation_importance", [])[:7]
        ]
        pdf_bytes = build_pdf_report(
            title="Predictive Analytics Laboratory — Model Evaluation Summary",
            subtitle=f"Selected Pipeline: {ev['selected_model']} (80/20 split, 5-fold CV, seed {ev['seed']})",
            eyebrow="PREDICTIVE VALIDATION & DIAGNOSTICS",
            filters=None,
            kpis=[
                ("Training / Holdout Rows", f"{ev['train_rows']:,} / {ev['test_rows']:,}"),
                ("Selected Model Holdout R²", f"{ev['holdout'][ev['selected_model']]['r2']:.4f}"),
                ("Holdout MAE / RMSE", f"{ev['holdout'][ev['selected_model']]['mae']:,.2f} / {ev['holdout'][ev['selected_model']]['rmse']:,.2f}"),
                ("90th Pct Training OOF Band", f"±{ev['approximate_error_band']['half_width']:,.2f}"),
            ],
            charts=[
                {
                    "type": "horizontal_bar",
                    "title": "Holdout Permutation Feature Importance (Mean R² Drop)",
                    "caption": "Higher drop indicates stronger dependence of the HistGradientBoosting estimator on that input feature.",
                    "items": perm_items,
                }
            ],
            tables=[
                {
                    "title": "5-Fold Training Cross-Validation Comparison",
                    "headers": ["Pipeline", "Mean CV R² ± SD", "CV MAE", "CV RMSE"],
                    "aligns": ["left", "right", "right", "right"],
                    "col_widths_mm": [52, 46, 40, 40],
                    "rows": cv_rows,
                },
                {
                    "title": "Historical Holdout Evaluation (n = 3,563; Ridge CV-only)",
                    "headers": ["Pipeline", "Holdout R²", "Holdout MAE", "Holdout RMSE", "Bias (Pred-Act)"],
                    "aligns": ["left", "right", "right", "right", "right"],
                    "col_widths_mm": [48, 30, 32, 34, 34],
                    "rows": hold_rows,
                },
            ],
            recommendations=[
                "R² reflects variance explained on the historical holdout, not guaranteed percentage price accuracy on any single vehicle.",
                "Escalate high-price (>20k), sparse (<30), and zero-engine vehicles for manual specialist inspection.",
            ],
            limitations=[
                "Internal random split across 1996–2020 vehicle model years (not confirmed listing dates) without temporal or external out-of-sample validation.",
                f"Heuristic error band (±{ev['approximate_error_band']['half_width']:,.2f}) equals the 90th percentile of absolute training out-of-fold (OOF) errors; coverage ({ev['approximate_error_band']['observed_holdout_coverage'] * 100:.2f}%) is assessed separately on the historical holdout, not a conformal interval.",
            ],
        )
    elif req.report_type == "fleet_batch":
        bs = req.batch_summary or {}
        b_rows = req.batch_rows or []
        pq = bs.get("priority_queue_summary") or {}
        cc = bs.get("classification_counts") or {}
        high_n = int(pq.get("HIGH_ESCALATE", cc.get("Above cohort Q3", 0)))
        med_n = int(pq.get("MEDIUM_CHECK", 0))
        low_n = int(pq.get("LOW_IN_BAND", cc.get("Within cohort IQR", 0)))
        abstain_n = int(pq.get("ABSTAIN_SPARSE", cc.get("Insufficient comparables", 0)))
        reject_n = int(pq.get("REJECTED_INPUT", bs.get("error_rows", 0)))
        kpis = [
            ("Submitted Fleet Units", f"{bs.get('total', len(b_rows)):,}"),
            ("Valid ML / Rejected", f"{bs.get('valid_rows', 0):,} / {bs.get('error_rows', 0):,}"),
            ("Strict Cohort Eligible", f"{bs.get('eligible_benchmarks', 0):,}"),
            ("High Escalations", f"{high_n:,}"),
        ]
        triage_segments = [
            {"label": "High Escalate", "count": high_n, "tone": "rose"},
            {"label": "Medium Check", "count": med_n, "tone": "amber"},
            {"label": "Low In-Band", "count": low_n, "tone": "emerald"},
            {"label": "Abstain Sparse", "count": abstain_n, "tone": "slate"},
            {"label": "Rejected Input", "count": reject_n, "tone": "navy"},
        ]
        table_rows = []
        for r in b_rows:
            row_id = str(r.get("row_id", "—"))
            veh = f"{r.get('year', '')} {r.get('model', '')}".strip() or "Invalid spec"
            if r.get("mileage") is not None:
                veh = f"{veh} · {int(r['mileage']):,} odo"
            ask_s = _fmt_int_hu(r["asking_price"]) if isinstance(r.get("asking_price"), (int, float)) else "Not supplied"
            pred_s = _fmt_int_hu(r["predicted_price"]) if isinstance(r.get("predicted_price"), (int, float)) else "Rejected"
            if isinstance(r.get("benchmark_median"), (int, float)):
                coh_s = f"{_fmt_int_hu(r['benchmark_median'])} (n={r.get('comparable_count', 0)})"
            elif r.get("status") == "ok":
                coh_s = f"Sparse ({r.get('comparable_count', 0)})"
            else:
                coh_s = "—"
            gap_s = f"{r['diff_pct']:+.2f}%" if isinstance(r.get("diff_pct"), (int, float)) else "—"
            status_s = str(r.get("action_priority") or r.get("classification") or r.get("error") or "—")
            table_rows.append([row_id, veh, ask_s, pred_s, coh_s, gap_s, status_s])

        pdf_bytes = build_pdf_report(
            title="Fleet Pricing Intelligence — Batch Valuation & Triage Report",
            subtitle=f"Complete fleet scoring across all {len(b_rows):,} submitted units paired with strict 6-feature cohort rules (source units)",
            eyebrow="FLEET BATCH TRIAGE DOSSIER",
            filters=None,
            callout={
                "badge": "TRIAGE POLICY",
                "title": f"{high_n} High Escalation(s) · {abstain_n} Sparse Abstention(s) · {reject_n} Rejected Row(s)",
                "body": "HIGH_ESCALATE units exceed peer Q3 or show >20% deviation from cohort median and require manual option/condition review. ABSTAIN_SPARSE rows lack n >= 30 matched peers and are withheld from automated benchmarking.",
                "tone": "amber" if high_n or abstain_n else "emerald",
            },
            kpis=kpis,
            charts=[
                {
                    "type": "priority_stack",
                    "title": "Fleet Queue Priority Mix",
                    "caption": "Proportion of uploaded units by deterministic review escalation tier.",
                    "segments": triage_segments,
                }
            ],
            tables=[
                {
                    "title": "Deterministic Fleet Escalation Rules & Counts",
                    "headers": ["Queue Tier", "Trigger Condition", "Count", "Required Reviewer Action"],
                    "aligns": ["left", "left", "right", "left"],
                    "col_widths_mm": [32, 68, 16, 62],
                    "rows": [
                        ["HIGH_ESCALATE", "Asking > cohort Q3 or |gap| > 20%", f"{high_n:,}", "Inspect trim, condition, history & option pack before listing."],
                        ["MEDIUM_CHECK", "Asking < cohort Q1 or ML vs cohort gap > 15%", f"{med_n:,}", "Verify damage history, low-spec trim, or pricing discount rationale."],
                        ["LOW_IN_BAND", "Asking inside Q1–Q3 with n >= 30 exact peers", f"{low_n:,}", "Routine sign-off; monitor days-in-stock externally."],
                        ["ABSTAIN_SPARSE", "Comparable n < 30 or zero engine size", f"{abstain_n:,}", "Do not auto-price; route directly to specialist valuation."],
                        ["REJECTED_INPUT", "Invalid model/category or out-of-range numeric", f"{reject_n:,}", "Correct CSV field format and re-upload row."],
                    ],
                },
                {
                    "title": f"Complete Fleet Scoring & Priority Triage Table ({len(table_rows):,} rows)",
                    "headers": ["ID", "Vehicle & Odometer", "Asking", "ML Est", "Cohort Med", "Gap %", "Triage / Error Detail"],
                    "aligns": ["left", "left", "right", "right", "right", "right", "left"],
                    "col_widths_mm": [16, 40, 20, 19, 25, 16, 42],
                    "rows": table_rows or [["—", "No batch rows provided", "—", "—", "—", "—", "—"]],
                },
            ],
            recommendations=[
                "Prioritize HIGH_ESCALATE units (>+20% above cohort Q3 median or wide ML divergence) for trim, condition, and option inspection.",
                "Do not apply automated repricing on ABSTAIN_SPARSE rows (n < 30 peers or engineSize=0); route directly to manual specialist appraisal.",
            ],
            limitations=[
                "Estimated asking prices reflect conditional historical expectations across 1996–2020 vehicle model years (not confirmed listing or sale dates), NOT live fleet liquidation or current market values.",
                "Heuristic error bounds (±1,738.56) derive from the 90th percentile of absolute training out-of-fold (OOF) errors with coverage assessed separately on historical holdout (90.04%), not per-vehicle conformal intervals; out-of-range inputs are isolated cleanly.",
            ],
        )
    elif req.report_type in {"vehicle_valuation", "benchmark_deal"}:
        payload = req.benchmark or req.valuation or {}
        canonical = _evaluate_canonical_report_payload(payload, expect_asking=(req.report_type == "benchmark_deal"))
        is_deal = canonical["valuation_mode"] == "asking_price_benchmark"
        subj = canonical["subject"]
        classification = canonical["classification"]
        rec_action = canonical["recommended_action"]
        ml_pred = canonical["ml_estimate"]["predicted_price"]
        band_lo = canonical["ml_estimate"]["heuristic_band"]["lower"]
        band_hi = canonical["ml_estimate"]["heuristic_band"]["upper"]
        comp_n = canonical["comparable_count"]
        eligible_flag = canonical["eligible"]
        med_q2 = canonical["benchmark_median"]
        q1_val = canonical["benchmark_p25"]
        q3_val = canonical["benchmark_p75"]
        asking_val = canonical["asking_price"]
        ask_diff_amt = canonical["diff_amount"]
        ask_diff_pct = canonical["diff_pct"]
        ml_diff_amt = canonical["ml_vs_cohort_amount"]
        ml_diff_pct = canonical["ml_vs_cohort_pct"]
        explain_res = canonical["explain"]

        desc_peer = explain_res["peer_segment"]
        plot_q1 = q1_val if isinstance(q1_val, (int, float)) else desc_peer.get("price_p25")
        plot_med = med_q2 if isinstance(med_q2, (int, float)) else desc_peer.get("median_price")
        plot_q3 = q3_val if isinstance(q3_val, (int, float)) else desc_peer.get("price_p75")

        if "Above cohort Q3" in classification or "Above Peer Q3" in classification:
            tone = "rose"
        elif "Within cohort IQR" in classification or "Within Peer IQR" in classification:
            tone = "emerald"
        elif "Below" in classification or "Insufficient" in classification or "Sparse" in classification:
            tone = "amber"
        else:
            tone = "blue"

        iqr_str = f"{_fmt_int_hu(q1_val)} – {_fmt_int_hu(q3_val)}" if (isinstance(q1_val, (int, float)) and isinstance(q3_val, (int, float))) else f"Insufficient (<{BENCHMARK_MIN_N})"
        if is_deal and isinstance(ask_diff_amt, (int, float)) and isinstance(ask_diff_pct, (int, float)):
            gap_label = "Asking vs Cohort Med"
            gap_val = f"{ask_diff_amt:+,.0f} ({ask_diff_pct:+.2f}%)"
        elif not is_deal and isinstance(ml_diff_amt, (int, float)) and isinstance(ml_diff_pct, (int, float)):
            gap_label = "ML Est vs Cohort Med"
            gap_val = f"{ml_diff_amt:+,.0f} ({ml_diff_pct:+.2f}%)"
        else:
            gap_label = "Asking vs Cohort Med" if is_deal else "ML Est vs Cohort Med"
            gap_val = "Abstained (n < 30)"

        kpis = [
            ("Classification Verdict", str(classification)),
            ("ML Asking Estimate", f"{ml_pred:,.2f}"),
            ("Training OOF Band (±1,739)", f"{_fmt_int_hu(band_lo)} – {_fmt_int_hu(band_hi)}"),
            ("Subject Asking Price", _fmt_int_hu(asking_val) if asking_val is not None else "Not Supplied"),
            ("Matched Cohort Median", _fmt_int_hu(med_q2) if isinstance(med_q2, (int, float)) else "Abstained (n < 30)"),
            ("Comparable IQR (Q1 – Q3)", iqr_str),
            ("Matched Peers (Strict n)", f"{comp_n:,}"),
            (gap_label, gap_val),
        ]

        spec_grid = [
            ("Model", subj["model"]),
            ("Model Year", str(subj["year"])),
            ("Transmission", subj["transmission"]),
            ("Fuel Type", subj["fuelType"]),
            ("Recorded Mileage (Units)", f"{subj['mileage']:,}"),
            ("Engine Size", f"{subj['engineSize']:.1f} L"),
            ("Recorded Tax (Units)", f"{subj['tax']:,}"),
            ("Recorded MPG (Units)", f"{subj['mpg']:.1f}"),
        ]

        charts = [
            {
                "type": "valuation_band",
                "title": (
                    "Strict 6-Feature Benchmark Position (Q1 · Median · Q3 · ML" + (" · Asking)" if is_deal else ")")
                    if eligible_flag
                    else "Broad 4-Feature Descriptive Peer Spread (Strict Benchmark Abstained)"
                ),
                "caption": (
                    (
                        "Strict 6-feature benchmark (Model + Year + Fuel + Transmission + Engine Size > 0 + Mileage Band; n >= 30 exact peers) compared directly against ML forecast and subject asking price."
                        if is_deal
                        else "No asking price supplied; strict 6-feature benchmark quartiles (n >= 30) shown as offer reference. Distinct from broad 4-feature descriptive peer distributions."
                    )
                    if eligible_flag
                    else f"Strict 6-feature benchmark ABSTAINED (only {comp_n} exact peer(s), below n = {BENCHMARK_MIN_N} minimum). Grey range displays ONLY a broad descriptive 4-feature distribution (model/year/fuel/transmission, ignoring engine size & mileage band) — NOT a strict comparable benchmark."
                ),
                "q1": plot_q1,
                "median": plot_med,
                "q3": plot_q3,
                "ml_estimate": ml_pred,
                "asking_price": asking_val,
                "eligible": bool(eligible_flag),
            }
        ]

        tables = []
        if explain_res.get("feature_sensitivities"):
            sens_rows = [
                [
                    s["feature"],
                    str(s["subject_value"]),
                    str(s["baseline_value"]),
                    f"{s['price_delta_vs_baseline']:+,.0f}",
                ]
                for s in explain_res["feature_sensitivities"]
            ]
            tables.append(
                {
                    "title": f"Local Feature Sensitivity vs Median {subj['model']} Baseline ({explain_res['model_baseline']['predicted_price']:,.2f})",
                    "headers": ["Input Feature", "Subject Spec", "Baseline Spec", "Single-Feature ML Delta"],
                    "aligns": ["left", "left", "left", "right"],
                    "col_widths_mm": [36, 48, 48, 46],
                    "rows": sens_rows,
                }
            )

        peer_rows = canonical.get("peer_listings") or []
        peer_scope = canonical.get("peer_listings_scope") or ""
        if peer_rows:
            scope_note = "Exact 6-Feature Cohort" if peer_scope == "exact_6_feature_cohort" else "Broad Descriptive Reference Only (Strict n < 30)"
            tables.append(
                {
                    "title": f"Nearest Comparable Peer Listings ({scope_note})",
                    "headers": ["ID", "Model", "Year", "Trans.", "Fuel", "Engine", "Odo Units", "MPG", "Asking Price"],
                    "aligns": ["right", "left", "right", "left", "left", "right", "right", "right", "right"],
                    "col_widths_mm": [16, 22, 14, 22, 18, 16, 24, 18, 28],
                    "rows": [
                        [
                            str(p.get("listing_id", "—")),
                            str(p.get("model", "")),
                            str(p.get("year", "")),
                            str(p.get("transmission", "")),
                            str(p.get("fuelType", "")),
                            f"{float(p.get('engineSize', 0)):.1f}L",
                            f"{int(p.get('mileage', 0)):,}",
                            f"{float(p.get('mpg', 0)):.1f}",
                            _fmt_int_hu(p.get("price", 0)),
                        ]
                        for p in peer_rows[:10]
                    ],
                }
            )

        id_tag = f" [Ref Listing #{canonical['source_listing_id']}]" if canonical.get("source_listing_id") else ""
        callout_body = (
            f"Evaluated against {canonical['reference_population']} split ({BENCHMARK_MIN_N}-peer rule; band {canonical['mileage_band']}). Peer Q1–Q3: {iqr_str}."
            if is_deal
            else f"No subject asking price submitted; classification compares ML estimate ({ml_pred:,.2f}) against {comp_n:,} matched peers in {canonical['reference_population']} split (Peer Q1–Q3: {iqr_str})."
        )
        pdf_bytes = build_pdf_report(
            title=f"{subj['year']} {subj['model']}{id_tag} — Deal Benchmark & Comparable Brief" if is_deal else f"{subj['year']} {subj['model']}{id_tag} — ML Price Valuation Dossier",
            subtitle="Canonical single-source evaluation pairing ML estimate with strict 6-feature cohort screening (original source units)",
            eyebrow="SINGLE-VEHICLE PRICING & BENCHMARK DOSSIER",
            filters=None,
            callout={
                "badge": str(classification).upper(),
                "title": f"Recommended Reviewer Action: {rec_action}",
                "body": callout_body,
                "tone": tone,
            },
            kpis=kpis,
            spec_grid=spec_grid,
            charts=charts,
            tables=tables,
            recommendations=[
                str(rec_action),
                "Inspect trim level, full service history, factory options, and warranty terms that are absent from the tabular listing dataset.",
                "Use peer listings and single-feature sensitivity deltas together to separate fair trim premiums from asking-price outliers.",
            ],
            limitations=[
                "Historical asking prices across 1996–2020 vehicle model years only (not confirmed listing or sale dates; unverified source currency/odometer units); does not capture transaction settlements.",
                "Heuristic error band (±1,738.56) derives from the 90th percentile of absolute training out-of-fold (OOF) errors; coverage (90.04%) was assessed separately on the 3,563-row historical holdout, not a per-vehicle conformal interval.",
                "Strict 6-feature comparable benchmarks (model, year, fuel, transmission, engineSize > 0, mileage_band; n >= 30) are distinct from broad 4-feature descriptive peer distributions (which pool across engine sizes and mileage bands when displayed as supplementary context or upon abstention).",
            ],
        )

    filename = f"ford-intelligence-{req.report_type.replace('_', '-')}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@lru_cache(maxsize=1)
def _cached_vehicles_catalog():
    d = data()
    reg_by_model = {item["model"]: item for item in asset_registry().get("models", [])}
    risk_by_model = {
        r["segment"]: r for r in model_risk_by_segment() if r.get("dimension") == "model"
    }

    items = []
    for model_name, grp in d.groupby("model"):
        risk = risk_by_model.get(model_name, {})
        items.append(
            {
                "model": model_name,
                "listings": int(len(grp)),
                "share_pct": round(100.0 * len(grp) / len(d), 4),
                "year_min": int(grp.year.min()),
                "year_max": int(grp.year.max()),
                "median_price": float(grp.price.median()),
                "mean_price": float(grp.price.mean()),
                "price_p25": float(grp.price.quantile(0.25)),
                "price_p75": float(grp.price.quantile(0.75)),
                "min_price": int(grp.price.min()),
                "max_price": int(grp.price.max()),
                "median_mileage": float(grp.mileage.median()),
                "median_mpg": float(grp.mpg.median()),
                "median_tax": float(grp.tax.median()),
                "zero_engine_count": int((grp.engineSize == 0).sum()),
                "fuel_types": sorted(grp.fuelType.unique().tolist()),
                "transmissions": sorted(grp.transmission.unique().tolist()),
                "engine_sizes": sorted(float(x) for x in grp.engineSize.unique()),
                "small_sample": bool(len(grp) < BENCHMARK_MIN_N),
                "holdout_risk": risk or None,
                "asset": reg_by_model.get(model_name),
            }
        )
    items.sort(key=lambda x: x["listings"], reverse=True)
    return {
        "total_models": len(items),
        "data_mode": "synthetic_demo" if IS_PUBLIC_DEMO_MODE else "verified_local",
        "registry_summary": asset_registry().get("summary", {}),
        "vehicles": items,
    }


@app.get("/api/v1/vehicles")
def vehicles_catalog():
    return _cached_vehicles_catalog()


_VEHICLE_PROFILE_CACHE: dict[str, dict[str, Any]] = {}


@app.get("/api/v1/vehicles/{model_name}")
def vehicle_profile(model_name: str):
    d = data()
    matched = [m for m in d.model.unique() if m.lower() == model_name.strip().lower()]
    if not matched:
        raise HTTPException(404, f"Vehicle model '{model_name}' not found in dataset.")
    canon = matched[0]
    if canon in _VEHICLE_PROFILE_CACHE:
        return _VEHICLE_PROFILE_CACHE[canon]
    grp = d[d.model == canon]
    reg_by_model = {item["model"]: item for item in asset_registry().get("models", [])}
    risk = next((r for r in model_risk_by_segment() if r["dimension"] == "model" and r["segment"] == canon), None)

    bands = pd.cut(
        grp.mileage,
        [0, 10000, 20000, 40000, 80000, np.inf],
        labels=["0–9,999", "10–19,999", "20–39,999", "40–79,999", "80,000+"],
        right=False,
    )
    warnings = []
    if len(grp) < BENCHMARK_MIN_N:
        warnings.append(f"Small sample size (n={len(grp)} < {BENCHMARK_MIN_N}); descriptive statistics may be unstable.")
    if (grp.engineSize == 0).any():
        warnings.append(f"Contains {int((grp.engineSize == 0).sum())} zero engine-size record(s); excluded from strict cohort benchmarks.")
    if not risk:
        warnings.append("No held-out evaluation records exist for this model in the 80/20 test split.")
    elif risk.get("low_sample"):
        warnings.append(f"Held-out evaluation sample is small (n={risk.get('n')} < 30); treat error metrics cautiously.")

    typical_spec: dict[str, Any] | None = None
    inline_ml_estimate: dict[str, Any] | None = None
    inline_benchmark: dict[str, Any] | None = None
    if not grp.empty:
        typical_spec = {
            "model": canon,
            "year": int(round(float(grp.year.median()))),
            "transmission": str(grp.transmission.mode().iloc[0]),
            "mileage": int(round(float(grp.mileage.median()))),
            "fuelType": str(grp.fuelType.mode().iloc[0]),
            "tax": int(round(float(grp.tax.median()))),
            "mpg": round(float(grp.mpg.median()), 1),
            "engineSize": float(grp.engineSize.mode().iloc[0]),
            "asking_price": round(float(grp.price.median()), 2),
        }
        try:
            # Ensure typical_spec hits an observed combination for inline ML & strict benchmark
            typ_match = grp[
                (grp.year == typical_spec["year"])
                & (grp.fuelType == typical_spec["fuelType"])
                & (grp.transmission == typical_spec["transmission"])
            ]
            if typ_match.empty:
                mode_combo = (
                    grp.groupby(["year", "fuelType", "transmission"], as_index=False)
                    .size()
                    .sort_values("size", ascending=False)
                    .iloc[0]
                )
                sub_combo = grp[
                    (grp.year == int(mode_combo["year"]))
                    & (grp.fuelType == str(mode_combo["fuelType"]))
                    & (grp.transmission == str(mode_combo["transmission"]))
                ]
                typical_spec.update(
                    {
                        "year": int(mode_combo["year"]),
                        "fuelType": str(mode_combo["fuelType"]),
                        "transmission": str(mode_combo["transmission"]),
                        "mileage": int(round(float(sub_combo.mileage.median()))),
                        "tax": int(round(float(sub_combo.tax.median()))),
                        "mpg": round(float(sub_combo.mpg.median()), 1),
                        "engineSize": float(sub_combo.engineSize.mode().iloc[0]),
                        "asking_price": round(float(sub_combo.price.median()), 2),
                    }
                )
            inline_ml_estimate = _run_ml_prediction(
                Vehicle(**{k: typical_spec[k] for k in FEATURES})
            )
            inline_benchmark = _evaluate_strict_benchmark(
                BenchmarkEvaluateRequest(**typical_spec, reference_population="train")
            )
        except HTTPException:
            pass

    observed_years = sorted(int(y) for y in grp.year.unique())
    observed_combos_df = (
        grp.groupby(["year", "fuelType", "transmission", "engineSize"], as_index=False)
        .agg(
            listings=("price", "size"),
            median_price=("price", "median"),
            median_mileage=("mileage", "median"),
            median_mpg=("mpg", "median"),
            median_tax=("tax", "median"),
        )
        .sort_values(["listings", "year"], ascending=[False, False])
    )
    observed_combinations = [
        {
            "year": int(r.year),
            "fuelType": str(r.fuelType),
            "transmission": str(r.transmission),
            "engineSize": float(r.engineSize),
            "listings": int(r.listings),
            "median_price": round(float(r.median_price), 2),
            "median_mileage": int(round(float(r.median_mileage))),
            "median_mpg": round(float(r.median_mpg), 1),
            "median_tax": int(round(float(r.median_tax))),
        }
        for r in observed_combos_df.itertuples(index=False)
    ]

    payload = {
        "model": canon,
        "data_mode": "synthetic_demo" if IS_PUBLIC_DEMO_MODE else "verified_local",
        "summary": {
            **summary(grp),
            "year_min": int(grp.year.min()),
            "year_max": int(grp.year.max()),
            "median_tax": float(grp.tax.median()),
            "zero_engine_count": int((grp.engineSize == 0).sum()),
            "small_sample": bool(len(grp) < BENCHMARK_MIN_N),
        },
        "typical_spec": typical_spec,
        "observed_years": observed_years,
        "observed_combinations": observed_combinations,
        "inline_ml_estimate": inline_ml_estimate,
        "inline_benchmark": inline_benchmark,
        "price_histogram": bins(
            grp,
            "price",
            [0, 5000, 10000, 15000, 20000, 25000, 30000, 40000, np.inf],
            ["0–5k", "5–10k", "10–15k", "15–20k", "20–25k", "25–30k", "30–40k", "40k+"],
        ),
        "by_year": group(grp, "year"),
        "by_fuel": group(grp, "fuelType"),
        "by_transmission": group(grp, "transmission"),
        "by_engine_size": group(grp, "engineSize"),
        "by_mileage_band": group(grp.assign(mileage_band=bands), "mileage_band"),
        "holdout_risk": risk,
        "warnings": warnings,
        "asset": reg_by_model.get(canon),
    }
    _VEHICLE_PROFILE_CACHE[canon] = payload
    return payload


@app.post("/api/v1/compare")
def compare_vehicles(req: CompareRequest):
    d = data()
    unique_models = list(dict.fromkeys(m.strip() for m in req.models))
    if len(unique_models) < 2:
        raise HTTPException(422, "Select at least two distinct vehicle models to compare.")
    unknown = [m for m in unique_models if m not in set(d.model)]
    if unknown:
        raise HTTPException(422, f"Unknown models: {unknown}")

    reg_by_model = {item["model"]: item for item in asset_registry().get("models", [])}
    risk_by_model = {r["segment"]: r for r in model_risk_by_segment() if r.get("dimension") == "model"}

    profiles = []
    year_series: dict[int, dict[str, Any]] = {}
    counts = []
    for m in unique_models:
        grp = d[d.model == m]
        counts.append(len(grp))
        profiles.append(
            {
                "model": m,
                "listings": int(len(grp)),
                "share_pct": round(100.0 * len(grp) / len(d), 3),
                "year_min": int(grp.year.min()),
                "year_max": int(grp.year.max()),
                "median_price": float(grp.price.median()),
                "mean_price": float(grp.price.mean()),
                "price_p25": float(grp.price.quantile(0.25)),
                "price_p75": float(grp.price.quantile(0.75)),
                "min_price": int(grp.price.min()),
                "max_price": int(grp.price.max()),
                "median_mileage": float(grp.mileage.median()),
                "median_mpg": float(grp.mpg.median()),
                "median_tax": float(grp.tax.median()),
                "engine_sizes": sorted(float(x) for x in grp.engineSize.unique()),
                "fuel_breakdown": group(grp, "fuelType"),
                "transmission_breakdown": group(grp, "transmission"),
                "small_sample": bool(len(grp) < BENCHMARK_MIN_N),
                "holdout_risk": risk_by_model.get(m),
                "asset": reg_by_model.get(m),
            }
        )
        for yr, ygrp in grp.groupby("year"):
            year_series.setdefault(int(yr), {"year": int(yr)})[m] = float(ygrp.price.median())
            year_series[int(yr)][f"{m}_n"] = int(len(ygrp))

    warnings = []
    if any(c < BENCHMARK_MIN_N for c in counts):
        warnings.append("One or more selected models have fewer than 30 listings; small-sample medians can be volatile.")
    if min(counts) > 0 and max(counts) / min(counts) >= 5:
        warnings.append(
            f"Large sample-size imbalance ({min(counts):,} vs {max(counts):,} listings); interpret cross-model dispersion cautiously."
        )

    return {
        "models": unique_models,
        "profiles": profiles,
        "year_matrix": [year_series[y] for y in sorted(year_series)],
        "warnings": warnings,
    }


@app.get("/api/v1/benchmark/holdout")
def holdout_benchmarks(
    model: str | None = None,
    classification: str | None = None,
    eligible_only: bool = False,
    listing_id: int | None = None,
    min_abs_gap_pct: float | None = QueryParam(None, ge=0, le=500),
    min_abs_ml_diff: float | None = QueryParam(None, ge=0),
    priority_preset: Literal["extreme_above_q3", "extreme_below_q1", "ml_divergence", "insufficient"] | None = None,
    sort_by: Literal["listing_id", "price", "gap_pct", "ml_abs_error", "n"] = "listing_id",
    descending: bool = False,
    page: int = QueryParam(1, ge=1, le=1000),
    page_size: int = QueryParam(25, ge=1, le=100),
):
    base_df = holdout_benchmark_frame()
    ml_diff_all = (base_df["ml_prediction"] - base_df["benchmark_median"]).abs()
    anomaly_summary = {
        "total_holdout": int(len(base_df)),
        "extreme_above_q3_gt20pct": int(((base_df["classification"] == "Above cohort Q3") & (base_df["gap_pct"] > 20.0)).sum()),
        "extreme_below_q1_lt15pct": int(((base_df["classification"] == "Below cohort Q1") & (base_df["gap_pct"] < -15.0)).sum()),
        "ml_cohort_divergence_gt2500": int((base_df["eligible"] & (ml_diff_all > 2500.0)).sum()),
        "insufficient_comparables": int((~base_df["eligible"]).sum()),
    }

    df = base_df.copy()
    if listing_id is not None:
        df = df[df["listing_id"] == listing_id]
    if model:
        df = df[df["model"] == model]
    if classification:
        df = df[df["classification"] == classification]
    if eligible_only:
        df = df[df["eligible"]]
    if min_abs_gap_pct is not None:
        df = df[df["gap_pct"].abs() >= min_abs_gap_pct]
    if min_abs_ml_diff is not None:
        df = df[df["eligible"] & ((df["ml_prediction"] - df["benchmark_median"]).abs() >= min_abs_ml_diff)]
    if priority_preset == "extreme_above_q3":
        df = df[(df["classification"] == "Above cohort Q3") & (df["gap_pct"] > 20.0)]
    elif priority_preset == "extreme_below_q1":
        df = df[(df["classification"] == "Below cohort Q1") & (df["gap_pct"] < -15.0)]
    elif priority_preset == "ml_divergence":
        df = df[df["eligible"] & ((df["ml_prediction"] - df["benchmark_median"]).abs() > 2500.0)]
    elif priority_preset == "insufficient":
        df = df[~df["eligible"]]

    df = df.sort_values([sort_by, "listing_id"] if sort_by != "listing_id" else ["listing_id"], ascending=[not descending, True] if sort_by != "listing_id" else [not descending], na_position="last")
    total = len(df)
    start = (page - 1) * page_size
    page_df = df.iloc[start : start + page_size].copy()
    rows = records(page_df)
    for r in rows:
        r["recommended_action"] = _recommended_review_action(str(r.get("classification", "")), bool(r.get("eligible")))

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "coverage_summary": evidence_summary()["benchmark"],
        "anomaly_summary": anomaly_summary,
        "rows": rows,
    }


@app.get("/api/v1/benchmark/holdout/{listing_id}")
def holdout_benchmark_detail(listing_id: int):
    df = holdout_benchmark_frame()
    sub = df[df["listing_id"] == listing_id]
    if sub.empty:
        raise HTTPException(404, f"Held-out listing_id {listing_id} not found.")
    rec = records(sub)[0]
    rec["recommended_action"] = _recommended_review_action(str(rec.get("classification", "")), bool(rec.get("eligible")))
    rec["reference_population"] = "train_only_14248"
    rec["notes"] = [
        "Evaluated strictly against training-only reference cohorts (subject excluded from reference).",
        "Asking price difference from cohort median is a screening signal, not proof of overpricing or a guaranteed bargain.",
    ]
    return rec


def _evaluate_strict_benchmark(req: BenchmarkEvaluateRequest, *, include_peers: bool = True) -> dict[str, Any]:
    e = evaluation()
    model = req.model.strip()
    if model not in e["model_mapping"]:
        raise HTTPException(422, "Model not present in dataset.")
    for c, vals in e["training_categories"].items():
        if getattr(req, c) not in vals:
            raise HTTPException(422, f"Unsupported {c}")
    for c, r in e["training_ranges"].items():
        if not r["min"] <= getattr(req, c) <= r["max"]:
            raise HTTPException(422, f"{c} outside observed range {r}")

    mileage_band = assign_mileage_band(req.mileage)
    if req.reference_population == "train" and req.exclude_listing_id is None:
        lookup = training_cohort_benchmarks()
        match = lookup[
            (lookup["model"] == model)
            & (lookup["year"] == req.year)
            & (lookup["fuelType"] == req.fuelType)
            & (lookup["transmission"] == req.transmission)
            & (lookup["engineSize"] == req.engineSize)
            & (lookup["mileage_band"] == mileage_band)
        ]
        if match.empty:
            n, med, p25, p75 = 0, None, None, None
        else:
            row = match.iloc[0]
            n = int(row["n"])
            med, p25, p75 = float(row["median"]), float(row["p25"]), float(row["p75"])
        ref_desc = "Training reference split (14,248 records; engineSize > 0)"
    else:
        ref = _banded_reference_frame(req.reference_population)
        if req.exclude_listing_id is not None:
            ref = ref[ref["listing_id"] != req.exclude_listing_id]
        peers = ref[
            (ref["model"] == model)
            & (ref["year"] == req.year)
            & (ref["fuelType"] == req.fuelType)
            & (ref["transmission"] == req.transmission)
            & (ref["engineSize"] == req.engineSize)
            & (ref["mileage_band"] == mileage_band)
        ]
        n = int(len(peers))
        if n > 0:
            med = float(peers.price.median())
            p25 = float(peers.price.quantile(0.25))
            p75 = float(peers.price.quantile(0.75))
        else:
            med = p25 = p75 = None
        ref_desc = (
            "Training reference split (subject excluded)"
            if req.reference_population == "train"
            else "Full cleaned dataset (17,811 records; engineSize > 0; subject excluded if applicable)"
        )

    eligible = (n >= BENCHMARK_MIN_N) and (req.engineSize > 0)
    if not eligible:
        classification = "Insufficient comparables"
        bench_med = bench_p25 = bench_p75 = diff_amount = diff_pct = None
    else:
        bench_med, bench_p25, bench_p75 = med, p25, p75
        diff_amount = round(req.asking_price - bench_med, 2)
        diff_pct = round((req.asking_price / bench_med - 1.0) * 100.0, 2)
        if req.asking_price < bench_p25:
            classification = "Below cohort Q1"
        elif req.asking_price > bench_p75:
            classification = "Above cohort Q3"
        else:
            classification = "Within cohort IQR"

    ml_result: dict[str, Any] | None = None
    ml_unavailable_reason: str | None = None
    try:
        ml_result = _run_ml_prediction(req)
    except HTTPException as exc:
        ml_unavailable_reason = str(exc.detail)

    warnings = []
    if req.engineSize == 0:
        warnings.append("Zero engine size is excluded from strict comparable-cohort benchmarking.")
    if not eligible:
        warnings.append(f"Matched cohort has {n} comparable(s), below the strict minimum threshold of {BENCHMARK_MIN_N}.")
    warnings.append("Comparable quartiles are empirical asking-price spreads, not transaction values or automated price verdicts.")

    peer_listings: list[dict[str, Any]] = []
    peer_scope = ""
    if include_peers:
        ref_peers = _banded_reference_frame(req.reference_population)
        if req.exclude_listing_id is not None:
            ref_peers = ref_peers[ref_peers["listing_id"] != req.exclude_listing_id]
        exact_peers = ref_peers[
            (ref_peers["model"] == model)
            & (ref_peers["year"] == req.year)
            & (ref_peers["fuelType"] == req.fuelType)
            & (ref_peers["transmission"] == req.transmission)
            & (ref_peers["engineSize"] == req.engineSize)
            & (ref_peers["mileage_band"] == mileage_band)
        ]

        if eligible and not exact_peers.empty:
            chosen_peers = exact_peers.copy()
            peer_scope = "exact_6_feature_cohort"
        else:
            broad_peers = ref_peers[
                (ref_peers["model"] == model)
                & (ref_peers["year"] == req.year)
                & (ref_peers["fuelType"] == req.fuelType)
                & (ref_peers["transmission"] == req.transmission)
            ]
            if broad_peers.empty:
                broad_peers = ref_peers[(ref_peers["model"] == model) & (ref_peers["year"] == req.year)]
            if broad_peers.empty:
                broad_peers = ref_peers[ref_peers["model"] == model]
            chosen_peers = broad_peers.copy()
            peer_scope = "descriptive_broad_sample_only"

        if not chosen_peers.empty:
            chosen_peers["mileage_gap"] = (chosen_peers["mileage"] - req.mileage).abs()
            top_peers = chosen_peers.sort_values(["mileage_gap", "listing_id"]).head(12 if eligible else 8)
            for r in top_peers.itertuples(index=False):
                peer_listings.append(
                    {
                        "listing_id": int(r.listing_id),
                        "model": str(r.model),
                        "year": int(r.year),
                        "transmission": str(r.transmission),
                        "fuelType": str(r.fuelType),
                        "mileage": int(r.mileage),
                        "engineSize": float(r.engineSize),
                        "mpg": float(r.mpg),
                        "tax": int(r.tax),
                        "price": int(r.price),
                        "mileage_gap": int(r.mileage_gap),
                    }
                )

    return {
        "subject": req.model_dump(),
        "mileage_band": mileage_band,
        "reference_population": req.reference_population,
        "reference_description": ref_desc,
        "min_comparables_required": BENCHMARK_MIN_N,
        "comparable_count": n,
        "eligible": eligible,
        "classification": classification,
        "benchmark_median": bench_med,
        "benchmark_p25": bench_p25,
        "benchmark_p75": bench_p75,
        "diff_amount": diff_amount,
        "diff_pct": diff_pct,
        "ml_estimate": ml_result,
        "ml_unavailable_reason": ml_unavailable_reason,
        "recommended_action": _recommended_review_action(classification, eligible),
        "warnings": warnings,
        "peer_listings_scope": peer_scope,
        "peer_listings": peer_listings,
    }


@app.post("/api/v1/benchmark/evaluate")
def benchmark_evaluate(req: BenchmarkEvaluateRequest):
    return _evaluate_strict_benchmark(req)


@app.post("/api/v1/valuation/evaluate")
def canonical_valuation_evaluate(req: CanonicalValuationRequest):
    payload = req.model_dump(exclude_none=True)
    subject, asking_price, reference_population, exclude_listing_id, source_listing_id = _resolve_canonical_subject(
        payload,
        expect_asking=False,
    )
    return _compute_canonical_valuation(
        subject,
        asking_price=asking_price,
        reference_population=reference_population,
        exclude_listing_id=exclude_listing_id,
        source_listing_id=source_listing_id,
    )


@lru_cache(maxsize=1)
def _cached_evidence_bundle():
    return {
        "summary": evidence_summary(),
        "matched_mileage_summary": matched_mileage_summary(),
        "matched_mileage_cohorts": matched_mileage_cohorts(),
        "matched_year_cohorts": matched_year_cohorts(),
        "model_risk_by_segment": model_risk_by_segment(),
        "findings": curated_findings(),
        "ford_india_strategy": ford_india_strategy_context(),
    }


@app.get("/api/v1/evidence/summary")
def evidence_bundle():
    return _cached_evidence_bundle()


@app.get("/api/v1/evaluation")
def model_evaluation():
    e = evaluation()
    return {k: v for k, v in e.items() if k not in ("model_mapping", "training_categories", "training_ranges")}


@app.get("/api/v1/evaluation/residuals")
def residuals():
    pred_path = ART / "holdout_predictions.csv"
    if pred_path.exists():
        rows = records(pd.read_csv(pred_path))
        mode = "verified_local"
    else:
        df_h = holdout_benchmark_frame().copy()
        df_h["actual_price"] = df_h["price"]
        df_h["predicted_price"] = df_h["ml_prediction"]
        df_h["residual_actual_minus_predicted"] = (df_h["price"] - df_h["ml_prediction"]).round(2)
        df_h["absolute_error"] = df_h["ml_abs_error"]
        df_h["baseline_prediction"] = df_h["linear_prediction"]
        rows = records(
            df_h[
                [
                    "model",
                    "year",
                    "transmission",
                    "mileage",
                    "fuelType",
                    "tax",
                    "mpg",
                    "engineSize",
                    "actual_price",
                    "predicted_price",
                    "residual_actual_minus_predicted",
                    "absolute_error",
                    "baseline_prediction",
                ]
            ]
        )
        mode = "synthetic_demo"
    return {
        "data_mode": mode,
        "rows": rows,
        "segments": records(pd.read_csv(ART / "holdout_segments.csv")),
        "folds": records(pd.read_csv(ART / "cv_folds.csv")),
    }


@app.get("/api/v1/quality")
def quality():
    return json.loads((ART / "quality.json").read_text(encoding="utf-8"))


@app.post("/api/v1/predict")
def predict(v: Vehicle):
    return _run_ml_prediction(v)


@app.post("/api/v1/predict/explain")
def predict_explain(v: Vehicle):
    base = _run_ml_prediction(v)
    e = evaluation()
    d = data()
    canon = v.model.strip()
    mapped_model = e["model_mapping"][canon]
    mrows = d[d.model == canon]

    baseline = {
        "model": mapped_model,
        "year": int(round(float(mrows.year.median()))),
        "transmission": str(mrows.transmission.mode().iloc[0]),
        "mileage": int(round(float(mrows.mileage.median()))),
        "fuelType": str(mrows.fuelType.mode().iloc[0]),
        "tax": int(round(float(mrows.tax.median()))),
        "mpg": round(float(mrows.mpg.median()), 1),
        "engineSize": float(mrows.engineSize.mode().iloc[0]),
    }
    subject = {k: getattr(v, k) for k in FEATURES}
    subject["model"] = mapped_model

    # Batch single-feature perturbations relative to same-model baseline and relative to subject
    rows_to_score = [baseline]
    perturbation_keys = ["year", "mileage", "engineSize", "mpg", "tax", "transmission", "fuelType"]
    for key in perturbation_keys:
        alt = {**subject, key: baseline[key]}
        rows_to_score.append(alt)

    mileage_grid = [0, 5000, 10000, 20000, 30000, 40000, 60000, 80000, 100000]
    for m in mileage_grid:
        rows_to_score.append({**subject, "mileage": m})

    obs_years = sorted(int(y) for y in mrows.year.unique())[-10:]
    for yr in obs_years:
        rows_to_score.append({**subject, "year": yr})

    preds = estimator().predict(pd.DataFrame(rows_to_score, columns=FEATURES))
    baseline_pred = round(max(0.0, float(preds[0])), 2)
    subject_pred = float(base["predicted_price"])

    sensitivities = []
    idx = 1
    for key in perturbation_keys:
        pred_without = round(max(0.0, float(preds[idx])), 2)
        delta = round(subject_pred - pred_without, 2)
        sensitivities.append(
            {
                "feature": key,
                "subject_value": getattr(v, key),
                "baseline_value": baseline[key],
                "price_delta_vs_baseline": delta,
            }
        )
        idx += 1
    sensitivities.sort(key=lambda item: abs(item["price_delta_vs_baseline"]), reverse=True)

    mileage_curve = []
    for m in mileage_grid:
        mileage_curve.append(
            {
                "mileage": m,
                "predicted_price": round(max(0.0, float(preds[idx])), 2),
            }
        )
        idx += 1

    year_curve = []
    for yr in obs_years:
        year_curve.append(
            {
                "year": yr,
                "predicted_price": round(max(0.0, float(preds[idx])), 2),
            }
        )
        idx += 1

    return {
        **base,
        "model_baseline": {
            "year": baseline["year"],
            "transmission": baseline["transmission"],
            "mileage": baseline["mileage"],
            "fuelType": baseline["fuelType"],
            "tax": baseline["tax"],
            "mpg": baseline["mpg"],
            "engineSize": baseline["engineSize"],
            "predicted_price": baseline_pred,
        },
        "feature_sensitivities": sensitivities,
        "mileage_curve": mileage_curve,
        "year_curve": year_curve,
        "methodology_note": (
            "Single-feature local sensitivity on the trained HistGradientBoosting pipeline comparing subject inputs "
            "against the same-model dataset baseline. Features are correlated; deltas are non-additive and non-causal."
        ),
    }


@app.post("/api/v1/predict/batch")
def predict_batch(req: BatchPredictRequest):
    results: list[dict[str, Any]] = []
    valid_count = 0
    error_count = 0
    eligible_benchmarks = 0
    class_counts = {
        "Above cohort Q3": 0,
        "Within cohort IQR": 0,
        "Below cohort Q1": 0,
        "Insufficient comparables": 0,
    }

    priority_counts = {
        "HIGH_ESCALATE": 0,
        "MEDIUM_CHECK": 0,
        "LOW_IN_BAND": 0,
        "ABSTAIN_SPARSE": 0,
        "REJECTED_INPUT": 0,
    }

    for idx, raw in enumerate(req.items):
        row_id = raw.get("row_id", idx + 1)
        try:
            asking_raw = raw.get("asking_price")
            v = Vehicle(
                model=str(raw["model"]),
                year=int(raw["year"]),
                transmission=str(raw["transmission"]),
                mileage=int(raw["mileage"]),
                fuelType=str(raw["fuelType"]),
                tax=int(raw["tax"]),
                mpg=float(raw["mpg"]),
                engineSize=float(raw["engineSize"]),
            )
            ml = _run_ml_prediction(v)
            bench_summary: dict[str, Any] = {
                "comparable_count": None,
                "eligible": None,
                "classification": None,
                "benchmark_median": None,
                "diff_pct": None,
                "ml_vs_cohort_diff": None,
                "action_priority": "LOW_IN_BAND",
                "evidence_warning": None,
            }
            if v.fuelType in {"Hybrid", "Electric", "Other"}:
                bench_summary["evidence_warning"] = f"Low alternative-fuel training support ({v.fuelType}); treat historical ML forecast cautiously."
            elif v.engineSize == 0:
                bench_summary["evidence_warning"] = "engineSize=0.0 retained in snapshot but excluded from strict cohort benchmarking."
            elif ml["peer_segment"]["listings"] < BENCHMARK_MIN_N:
                bench_summary["evidence_warning"] = f"Broad peer segment small (n={ml['peer_segment']['listings']} < {BENCHMARK_MIN_N})."

            if asking_raw is not None and str(asking_raw).strip() != "":
                bench = _evaluate_strict_benchmark(
                    BenchmarkEvaluateRequest(
                        model=v.model,
                        year=v.year,
                        transmission=v.transmission,
                        mileage=v.mileage,
                        fuelType=v.fuelType,
                        tax=v.tax,
                        mpg=v.mpg,
                        engineSize=v.engineSize,
                        asking_price=float(asking_raw),
                        reference_population="train",
                    ),
                    include_peers=False,
                )
                cls = bench["classification"]
                class_counts[cls] = class_counts.get(cls, 0) + 1
                if bench["eligible"]:
                    eligible_benchmarks += 1
                ml_vs_cohort = (
                    round(ml["predicted_price"] - bench["benchmark_median"], 2)
                    if bench["benchmark_median"] is not None
                    else None
                )
                diff_pct = bench["diff_pct"]
                if not bench["eligible"]:
                    priority = "ABSTAIN_SPARSE"
                    warn_note = bench_summary["evidence_warning"] or f"Strict 6-key cohort sparse (n={bench['comparable_count']} < {BENCHMARK_MIN_N})."
                elif (diff_pct is not None and abs(diff_pct) > 20.0) or (ml_vs_cohort is not None and abs(ml_vs_cohort) > 2500.0):
                    priority = "HIGH_ESCALATE"
                    warn_note = bench_summary["evidence_warning"] or "Large gap vs strict cohort median or wide ML divergence; escalate for spec/trim audit."
                elif cls in {"Above cohort Q3", "Below cohort Q1"}:
                    priority = "MEDIUM_CHECK"
                    warn_note = bench_summary["evidence_warning"] or f"Outside cohort IQR ({cls}); review trim & condition."
                else:
                    priority = "LOW_IN_BAND"
                    warn_note = bench_summary["evidence_warning"]

                bench_summary = {
                    "comparable_count": bench["comparable_count"],
                    "eligible": bench["eligible"],
                    "classification": cls,
                    "benchmark_median": bench["benchmark_median"],
                    "diff_pct": diff_pct,
                    "ml_vs_cohort_diff": ml_vs_cohort,
                    "action_priority": priority,
                    "evidence_warning": warn_note,
                }
            else:
                priority = "ABSTAIN_SPARSE" if ml["peer_segment"]["listings"] < BENCHMARK_MIN_N else "LOW_IN_BAND"
                bench_summary["action_priority"] = priority
                if not bench_summary["evidence_warning"]:
                    bench_summary["evidence_warning"] = "No asking_price supplied; strict cohort spread skipped (ML historical forecast only)."

            priority_counts[bench_summary["action_priority"]] += 1
            valid_count += 1
            results.append(
                {
                    "row_id": row_id,
                    "status": "ok",
                    "model": v.model,
                    "year": v.year,
                    "transmission": v.transmission,
                    "fuelType": v.fuelType,
                    "mileage": v.mileage,
                    "engineSize": v.engineSize,
                    "asking_price": float(asking_raw) if asking_raw not in (None, "") else None,
                    "predicted_price": ml["predicted_price"],
                    "heuristic_lower": ml["heuristic_band"]["lower"],
                    "heuristic_upper": ml["heuristic_band"]["upper"],
                    "peer_listings": ml["peer_segment"]["listings"],
                    **bench_summary,
                    "error": None,
                }
            )
        except Exception as exc:
            error_count += 1
            priority_counts["REJECTED_INPUT"] += 1
            detail = getattr(exc, "detail", str(exc))
            results.append(
                {
                    "row_id": row_id,
                    "status": "error",
                    "model": raw.get("model"),
                    "year": raw.get("year"),
                    "predicted_price": None,
                    "action_priority": "REJECTED_INPUT",
                    "evidence_warning": "Input rejected by domain/range guard.",
                    "error": str(detail),
                }
            )

    return {
        "summary": {
            "total": len(req.items),
            "valid_rows": valid_count,
            "error_rows": error_count,
            "eligible_benchmarks": eligible_benchmarks,
            "classification_counts": class_counts,
            "priority_queue_summary": priority_counts,
        },
        "rows": results,
    }
