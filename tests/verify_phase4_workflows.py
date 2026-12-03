"""Phase 4 Priority 3 Commercial User-Journey Verification across Live Next.js + FastAPI."""
from __future__ import annotations

import csv
import io
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
REVIEW_DEMO_DIR = ROOT / "PRODUCT_ACCEPTANCE_REVIEW" / "03-feature-demonstrations"


def wait_for_http(url: str, timeout_s: float = 60.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.5)
    raise TimeoutError(f"Timed out waiting for {url}")


def main() -> None:
    REVIEW_DEMO_DIR.mkdir(parents=True, exist_ok=True)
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

    report: dict[str, object] = {
        "audit_date": "2026-11-29",
        "journeys": [],
        "console_errors": [],
        "page_errors": [],
    }

    try:
        wait_for_http("http://127.0.0.1:8000/health", 120)
        wait_for_http("http://127.0.0.1:3006/", 120)

        with sync_playwright() as p, tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            page = ctx.new_page()
            page.on("pageerror", lambda e: report["page_errors"].append(str(e)))
            page.on(
                "console",
                lambda msg: report["console_errors"].append(msg.text)
                if msg.type == "error" and "422" not in msg.text
                else None,
            )

            # Journey 1: Vehicle selection -> Showroom Studio -> Comparable-Price Deal Evaluation
            t1 = time.perf_counter()
            page.goto("http://127.0.0.1:3006/showroom", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('Showing 23 of 23 dataset models')")
            page.get_by_role("button", name="Tier-A Verified (23)").click()
            page.wait_for_function("() => document.body.innerText.includes('Showing 23 of 23 dataset models')")
            page.get_by_role("button", name="All 23 Models").click()
            page.goto("http://127.0.0.1:3006/showroom/focus", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('4,556') && document.body.innerText.includes('Tier-A Verified')")
            page.get_by_role("link", name="Review Deals").click()
            page.wait_for_url("**/deal-analyzer?model=Focus")
            page.wait_for_function("() => document.body.innerText.includes('2017 Ford Focus') && document.body.innerText.includes('12,725')")
            page.get_by_role("button", name="Load Verified Case: Listing #9840").click()
            page.wait_for_function("() => document.body.innerText.includes('+37.47%') && document.body.innerText.includes('271 peers')")
            with page.expect_download() as dl_bench:
                page.get_by_role("button", name="Benchmark PDF").click()
            bench_pdf_bytes = Path(dl_bench.value.path()).read_bytes()
            assert bench_pdf_bytes[:4] == b"%PDF" and len(bench_pdf_bytes) > 1500
            report["journeys"].append({
                "id": "J1_showroom_to_deal_evaluation",
                "passed": True,
                "elapsed_ms": round((time.perf_counter() - t1) * 1000, 1),
                "verified_details": {
                    "tier_a_filter_count": 23,
                    "focus_profile_rows": "4,556",
                    "case_9840_gap": "+37.47%",
                    "case_9840_peers": 271,
                    "benchmark_pdf_bytes": len(bench_pdf_bytes),
                },
            })

            # Journey 2: ML Valuation -> Evidence-Backed Pricing Recommendations -> PDF Export
            t2 = time.perf_counter()
            page.goto("http://127.0.0.1:3006/estimator", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('12,445.82')")
            page.locator("select").nth(0).select_option("Focus")
            page.locator("select").nth(2).select_option("Diesel")
            page.get_by_role("button", name="Estimate Historical Asking Price").click()
            page.wait_for_function("() => !document.body.innerText.includes('12,445.82') && !document.body.innerText.includes('Computing ML Estimate')")
            with page.expect_download() as dl_val:
                page.get_by_role("button", name="Export Valuation PDF").click()
            val_pdf_bytes = Path(dl_val.value.path()).read_bytes()
            assert val_pdf_bytes[:4] == b"%PDF" and len(val_pdf_bytes) > 1500
            report["journeys"].append({
                "id": "J2_ml_valuation_recommendations",
                "passed": True,
                "elapsed_ms": round((time.perf_counter() - t2) * 1000, 1),
                "verified_details": {
                    "custom_spec": "2018 Focus Manual Diesel 1.0L",
                    "valuation_pdf_bytes": len(val_pdf_bytes),
                },
            })

            # Journey 3: Scenario Simulation -> Non-Causal Price-Sensitivity Investigation
            t3 = time.perf_counter()
            page.get_by_role("button", name="Load Sample Fiesta").click()
            page.wait_for_function("() => document.body.innerText.includes('12,445.82')")
            page.locator('input[type="number"]').nth(1).fill("50000")
            page.get_by_role("button", name="Estimate Historical Asking Price").click()
            page.wait_for_function("() => !document.body.innerText.includes('12,445.82') && !document.body.innerText.includes('Computing ML Estimate')")
            page.wait_for_function("() => document.body.innerText.includes('Single-Feature Model Sensitivity (Non-Causal)') && document.body.innerText.includes('Non-Causal Mileage Price Sensitivity Sweep')")
            report["journeys"].append({
                "id": "J3_scenario_simulation_sensitivity",
                "passed": True,
                "elapsed_ms": round((time.perf_counter() - t3) * 1000, 1),
                "verified_details": {
                    "baseline_fiesta": "12,445.82",
                    "perturbed_mileage": 50000,
                    "non_causal_disclosure_present": True,
                    "what_if_sweeps_rendered": True,
                },
            })

            # Journey 4: Fleet CSV Upload -> Prioritized Queue Triage -> Scored CSV & PDF Exports
            t4 = time.perf_counter()
            page.goto("http://127.0.0.1:3006/fleet", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('FLT-01')")
            with page.expect_download() as dl_tpl:
                page.get_by_role("button", name="CSV Template").click()
            tpl_text = Path(dl_tpl.value.path()).read_text(encoding="utf-8")
            assert "model,year,transmission,mileage" in tpl_text

            fleet_csv_file = tmp_path / "custom_fleet_upload.csv"
            fleet_csv_file.write_text(
                "\n".join([
                    "row_id,model,year,transmission,mileage,fuelType,tax,mpg,engineSize,asking_price",
                    "TEST-HIGH,Fiesta,2018,Manual,7675,Petrol,145,55.4,1.0,16495",
                    "TEST-INBAND,Focus,2019,Manual,15000,Petrol,145,57.7,1.0,14500",
                    "TEST-SPARSE,Fusion,2009,Manual,60000,Petrol,200,40.0,1.4,3995",
                    "TEST-ERR,Fiesta,2060,Manual,10000,Petrol,145,55.4,1.0,12000",
                ]),
                encoding="utf-8",
            )
            page.locator('input[type="file"][accept*=".csv"]').set_input_files(str(fleet_csv_file))
            page.wait_for_function("() => document.body.innerText.includes('TEST-HIGH') && document.body.innerText.includes('TEST-SPARSE') && document.body.innerText.includes('TEST-ERR')")
            page.locator("button", has_text="Escalate (").click()
            page.wait_for_function("() => document.body.innerText.includes('TEST-HIGH') && !document.body.innerText.includes('TEST-INBAND')")
            page.get_by_role("button", name="All (4)").click()

            with page.expect_download() as dl_scored_csv:
                page.get_by_role("button", name="Scored CSV").click()
            scored_csv = Path(dl_scored_csv.value.path()).read_text(encoding="utf-8")
            parsed_rows = list(csv.DictReader(io.StringIO(scored_csv)))
            assert len(parsed_rows) == 4

            with page.expect_download() as dl_fleet_pdf:
                page.get_by_role("button", name="Fleet PDF Report").click()
            fleet_pdf_bytes = Path(dl_fleet_pdf.value.path()).read_bytes()
            assert fleet_pdf_bytes[:4] == b"%PDF" and len(fleet_pdf_bytes) > 1500
            report["journeys"].append({
                "id": "J4_fleet_csv_upload_triage_exports",
                "passed": True,
                "elapsed_ms": round((time.perf_counter() - t4) * 1000, 1),
                "verified_details": {
                    "uploaded_rows": 4,
                    "triage_filter_escalate_worked": True,
                    "scored_csv_rows": len(parsed_rows),
                    "fleet_pdf_bytes": len(fleet_pdf_bytes),
                },
            })

            # Journey 5: Executive Market Research -> Statistics -> Findings -> Power BI Portal
            t5 = time.perf_counter()
            page.goto("http://127.0.0.1:3006/market", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('17,811')")
            page.get_by_label("Select model filter").select_option("Kuga")
            page.wait_for_function("() => document.body.innerText.includes('2,208')")
            with page.expect_download() as dl_mkt_csv:
                page.get_by_role("button", name="CSV").click()
            mkt_csv_rows = Path(dl_mkt_csv.value.path()).read_text(encoding="utf-8").splitlines()
            assert len(mkt_csv_rows) == 2209  # header + 2,208 Kuga rows

            page.goto("http://127.0.0.1:3006/statistics", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('-5.46%') && document.body.innerText.includes('+10.04%')")

            page.goto("http://127.0.0.1:3006/findings", wait_until="domcontentloaded")
            page.wait_for_function("() => document.body.innerText.includes('F01') && document.body.innerText.includes('F10')")
            with page.expect_download() as dl_find_pdf:
                page.get_by_role("button", name="Download Executive Findings PDF").click()
            find_pdf_bytes = Path(dl_find_pdf.value.path()).read_bytes()
            assert find_pdf_bytes[:4] == b"%PDF"

            page.get_by_role("link", name="Open Power BI Reports").click()
            page.wait_for_url("**/bi-reports")
            page.wait_for_function("() => document.body.innerText.includes('37765f8c') && document.body.innerText.includes('Pending Service Publish')")

            report["journeys"].append({
                "id": "J5_executive_research_to_bi_reports",
                "passed": True,
                "elapsed_ms": round((time.perf_counter() - t5) * 1000, 1),
                "verified_details": {
                    "market_kuga_csv_lines": len(mkt_csv_rows),
                    "statistics_verified": ["-5.46%", "+10.04%"],
                    "findings_pdf_bytes": len(find_pdf_bytes),
                    "bi_reports_hash_verified": "37765f8c",
                },
            })

            browser.close()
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

    assert not report["page_errors"], f"Page errors: {report['page_errors']}"
    assert not report["console_errors"], f"Console errors: {report['console_errors']}"
    out_path = REVIEW_DEMO_DIR / "phase4_workflow_report.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
