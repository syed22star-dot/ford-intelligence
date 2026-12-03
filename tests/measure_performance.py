"""Measure live FastAPI backend endpoint latencies & Next.js frontend TTFB / response sizes."""
from __future__ import annotations

import json
import os
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"


def wait_for_http(url: str, timeout_s: float = 45.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.4)
    raise TimeoutError(f"Timed out waiting for {url}")


def bench_http(method: str, url: str, body: dict | None = None, runs: int = 5) -> dict:
    times_ms: list[float] = []
    size_bytes = 0
    for _ in range(runs):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        t0 = time.perf_counter()
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = resp.read()
            size_bytes = len(payload)
        times_ms.append((time.perf_counter() - t0) * 1000.0)
    times_ms.sort()
    return {
        "runs": runs,
        "p50_ms": round(statistics.median(times_ms), 2),
        "max_ms": round(max(times_ms), 2),
        "min_ms": round(min(times_ms), 2),
        "payload_bytes": size_bytes,
    }


def main() -> None:
    env_be = {
        **os.environ,
        "ALLOWED_ORIGINS": "http://127.0.0.1:3006,http://localhost:3006",
        "RATE_LIMIT_PER_MIN": "500",
    }
    env_fe = {**os.environ, "NEXT_PUBLIC_API_BASE_URL": "http://127.0.0.1:8000"}
    be_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "ford.api:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(BACKEND_DIR),
        env=env_be,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    fe_proc = subprocess.Popen(
        ["npx", "next", "start", "-p", "3006", "-H", "127.0.0.1"],
        cwd=str(FRONTEND_DIR),
        env=env_fe,
        shell=(os.name == "nt"),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        wait_for_http("http://127.0.0.1:8000/health", 120)
        wait_for_http("http://127.0.0.1:3006", 120)

        empty_filters = {
            "models": [],
            "fuel_types": [],
            "transmissions": [],
            "engine_sizes": [],
            "year_min": None,
            "year_max": None,
            "price_min": None,
            "price_max": None,
            "mileage_min": None,
            "mileage_max": None,
            "mpg_min": None,
            "mpg_max": None,
        }
        sample_car = {
            "model": "Fiesta",
            "year": 2018,
            "transmission": "Manual",
            "mileage": 20000,
            "fuelType": "Petrol",
            "tax": 145,
            "mpg": 55.4,
            "engineSize": 1.0,
        }
        api_metrics = {
            "GET /health": bench_http("GET", "http://127.0.0.1:8000/health"),
            "GET /api/v1/vehicles": bench_http("GET", "http://127.0.0.1:8000/api/v1/vehicles"),
            "GET /api/v1/vehicles/Fiesta": bench_http("GET", "http://127.0.0.1:8000/api/v1/vehicles/Fiesta"),
            "POST /api/v1/analytics (full 17,811 rows)": bench_http("POST", "http://127.0.0.1:8000/api/v1/analytics", empty_filters),
            "POST /api/v1/analytics/deep": bench_http("POST", "http://127.0.0.1:8000/api/v1/analytics/deep", empty_filters),
            "POST /api/v1/predict/explain": bench_http("POST", "http://127.0.0.1:8000/api/v1/predict/explain", sample_car),
            "POST /api/v1/predict/batch (5 rows)": bench_http(
                "POST",
                "http://127.0.0.1:8000/api/v1/predict/batch",
                {"items": [{**sample_car, "row_id": f"P-{i}", "asking_price": 12995} for i in range(5)]},
            ),
            "POST /api/v1/benchmark/evaluate (#9840)": bench_http(
                "POST",
                "http://127.0.0.1:8000/api/v1/benchmark/evaluate",
                {
                    "model": "Fiesta",
                    "year": 2018,
                    "transmission": "Manual",
                    "mileage": 7675,
                    "fuelType": "Petrol",
                    "tax": 145,
                    "mpg": 55.4,
                    "engineSize": 1.0,
                    "asking_price": 16495,
                    "reference_population": "train",
                },
            ),
            "POST /api/v1/report.pdf (market_overview)": bench_http(
                "POST",
                "http://127.0.0.1:8000/api/v1/report.pdf",
                {"report_type": "market_overview", "filters": empty_filters},
            ),
        }

        routes = [
            "/",
            "/showroom",
            "/showroom/fiesta",
            "/compare",
            "/market",
            "/statistics",
            "/governance",
            "/estimator",
            "/deal-analyzer",
            "/lab",
            "/fleet",
            "/findings",
            "/bi-reports",
        ]
        frontend_metrics = {
            r: bench_http("GET", f"http://127.0.0.1:3006{r}", None, runs=3) for r in routes
        }

        print(json.dumps({"api": api_metrics, "frontend_ssr": frontend_metrics}, indent=2))
    finally:
        for proc in (be_proc, fe_proc):
            if os.name == "nt":
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            else:
                proc.terminate()
                proc.wait(timeout=10)


if __name__ == "__main__":
    main()
