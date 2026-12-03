"""Assemble Ford Intelligence PRODUCT_ACCEPTANCE_REVIEW package, capture mobile/walkthrough & PDFs, and compress ZIP."""
from __future__ import annotations

import csv
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
PKG_DIR = ROOT / "PRODUCT_ACCEPTANCE_REVIEW"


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


def post_json_bytes(url: str, payload: dict) -> bytes:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        return resp.read()


def main() -> None:
    PKG_DIR.mkdir(parents=True, exist_ok=True)
    d_desk = PKG_DIR / "01-screenshots-desktop"
    d_mob = PKG_DIR / "02-screenshots-mobile"
    d_demo = PKG_DIR / "03-feature-demonstrations"
    d_rep = PKG_DIR / "04-reports-and-registers"
    d_pbi = PKG_DIR / "05-powerbi-previews"
    for d in (d_desk, d_mob, d_demo, d_rep, d_pbi):
        d.mkdir(parents=True, exist_ok=True)
    for stale_tmp in (d_demo / "_tmp_hero_vid", d_demo / "_tmp_exp_vid", d_demo / "_tmp_native_vid", PKG_DIR / "_tmp_video"):
        shutil.rmtree(stale_tmp, ignore_errors=True)

    # Copy refreshed desktop screenshots from docs/screenshots cleanly
    src_shots = ROOT / "docs" / "screenshots"
    for png in sorted(src_shots.glob("*.png")):
        if "-mobile" in png.name:
            shutil.copy2(png, d_mob / png.name)
        else:
            shutil.copy2(png, d_desk / png.name)

    # Copy clean presentation PBI exports (preserving original Desktop captures intact in assets/pbi & frozen .pbip)
    clean_pbi_dir = FRONTEND_DIR / "public" / "assets" / "pbi-clean"
    src_pbi_dir = clean_pbi_dir if clean_pbi_dir.exists() else (FRONTEND_DIR / "public" / "assets" / "pbi")
    for img in sorted(src_pbi_dir.glob("*")):
        if img.is_file():
            shutil.copy2(img, d_pbi / img.name)

    # Export 23-Model Consolidated Acquisition Register CSV + MD from verified registry
    reg = json.loads((ROOT / "assets" / "registry" / "vehicles.json").read_text(encoding="utf-8"))
    csv_path = d_rep / "23_MODEL_3D_ACQUISITION_REGISTER.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([
            "model", "body_style", "dataset_listings", "year_span", "provenance_tier", "pipeline_stage",
            "downloaded_raw", "validated_glb", "final_accepted", "final_acceptance_status",
            "interactive_3d_mode", "paint_customizable", "rigged_wheels", "working_lights",
            "local_glb_path", "glb_bytes", "creator", "license", "source_url", "face_count",
            "generation_accuracy_and_limits", "acquisition_cost_estimate", "remaining_blocker",
        ])
        for m in reg["models"]:
            caps = m.get("capabilities") or {}
            w.writerow([
                m["model"],
                m.get("body_style") or "",
                m["dataset_listings"],
                f"{m['supported_year_range'][0]}-{m['supported_year_range'][1]}",
                m.get("provenance_tier", ""),
                m.get("pipeline_stage", ""),
                m.get("downloaded_raw", False),
                m.get("validated_glb", False),
                m.get("final_accepted", False),
                m.get("final_acceptance_status", ""),
                m["interactive_3d_mode"],
                bool(caps.get("paintCustomization", False)),
                bool(caps.get("wheelRotation", False)),
                bool(caps.get("lightAnimation", False)),
                m.get("asset_path") or "",
                m.get("file_size_bytes") or "",
                m.get("creator") or "",
                m.get("license") or "",
                m.get("source_url") or "",
                m.get("triangle_count") or "",
                m.get("known_limitations") or "",
                m.get("acquisition_cost_estimate") or "",
                m.get("remaining_blocker") or "",
            ])
    shutil.copy2(ROOT / "docs" / "CREATOR_CLEARANCE_OUTREACH_KIT.md", d_rep / "CREATOR_CLEARANCE_OUTREACH_KIT.md")
    shutil.copy2(ROOT / "docs" / "CREATOR_OUTREACH_REGISTER.csv", d_rep / "CREATOR_OUTREACH_REGISTER.csv")
    shutil.copy2(ROOT / "docs" / "KUGA_AND_VARIANT_ENGINEERING_STUDY.md", d_rep / "KUGA_AND_VARIANT_ENGINEERING_STUDY.md")
    shutil.copy2(ROOT / "assets" / "registry" / "glb_raw_audit.json", d_rep / "glb_raw_audit.json")
    shutil.copy2(ROOT / "assets" / "registry" / "glb_geometry_audit.json", d_rep / "glb_geometry_audit.json")
    shutil.copy2(ROOT / "assets" / "registry" / "gltf_transform_validation.json", d_rep / "gltf_transform_validation.json")
    shutil.copy2(ROOT / "assets" / "registry" / "vehicles.json", d_rep / "vehicles_registry.json")
    insp_dest = d_demo / "blender-inspections"
    for folder in ("raw", "optimized", "reconstructed", "poc"):
        src_dir = ROOT / "assets" / "inspection" / folder
        if src_dir.exists():
            dst_sub = insp_dest / folder
            shutil.rmtree(dst_sub, ignore_errors=True)
            dst_sub.mkdir(parents=True, exist_ok=True)
            for png in sorted(src_dir.glob("*.png")):
                shutil.copy2(png, dst_sub / png.name)
    multi_dst = insp_dest / "multi-angle"
    shutil.rmtree(multi_dst, ignore_errors=True)
    multi_dst.mkdir(parents=True, exist_ok=True)
    for png in sorted((ROOT / "assets" / "inspection").glob("*.png")):
        shutil.copy2(png, multi_dst / png.name)
    shutil.copy2(ROOT / "docs" / "3D_ASSET_PROVENANCE_AND_ACQUISITION.md", d_rep / "3D_ASSET_PROVENANCE_AND_ACQUISITION.md")
    shutil.copy2(ROOT / "docs" / "3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md", d_rep / "3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md")
    shutil.copy2(ROOT / "docs" / "PHASE6_ANALYTICAL_INTEGRITY_AND_ASSET_REPORT.md", d_rep / "PHASE6_ANALYTICAL_INTEGRITY_AND_ASSET_REPORT.md")
    shutil.copy2(ROOT / "docs" / "DATASET_PROVENANCE_AND_UNITS.md", d_rep / "DATASET_PROVENANCE_AND_UNITS.md")
    shutil.copy2(ROOT / "docs" / "PHASE4_FINAL_ASSET_ACQUISITION_PLAN.md", d_rep / "PHASE4_FINAL_ASSET_ACQUISITION_PLAN.md")
    shutil.copy2(ROOT / "docs" / "PHASE5_INDEPENDENT_AUDIT_CORRECTIONS.md", d_rep / "PHASE5_INDEPENDENT_AUDIT_CORRECTIONS.md")
    shutil.copy2(ROOT / "docs" / "PHASE4_BUSINESS_WORKFLOW_EVALUATION.md", d_rep / "PHASE4_BUSINESS_WORKFLOW_EVALUATION.md")
    shutil.copy2(ROOT / "docs" / "PRE_PUBLIC_RELEASE_AUDIT.md", d_rep / "PRE_PUBLIC_RELEASE_AUDIT.md")
    shutil.copy2(ROOT / "docs" / "TEST_AND_ACCEPTANCE.md", d_rep / "TEST_AND_ACCEPTANCE.md")
    shutil.copy2(ROOT / "assets" / "registry" / "LICENSES_AND_ATTRIBUTIONS.md", d_rep / "LICENSES_AND_ATTRIBUTIONS.md")

    # Boot temporary servers for fresh mobile set, video walkthrough & live PDF generation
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

        # Generate all 7 live PDF decision-support reports directly from FastAPI
        batch_sample = json.loads(
            post_json_bytes(
                "http://127.0.0.1:8000/api/v1/predict/batch",
                {
                    "items": [
                        {"row_id": "FLT-01", "model": "Fiesta", "year": 2018, "transmission": "Manual", "mileage": 7675, "fuelType": "Petrol", "tax": 145, "mpg": 55.4, "engineSize": 1.0, "asking_price": 16495},
                        {"row_id": "FLT-02", "model": "Focus", "year": 2019, "transmission": "Manual", "mileage": 15000, "fuelType": "Petrol", "tax": 145, "mpg": 57.7, "engineSize": 1.0, "asking_price": 15995},
                        {"row_id": "FLT-03", "model": "Kuga", "year": 2018, "transmission": "Automatic", "mileage": 24000, "fuelType": "Diesel", "tax": 145, "mpg": 54.3, "engineSize": 2.0, "asking_price": 18500},
                        {"row_id": "FLT-04", "model": "Mustang", "year": 2019, "transmission": "Manual", "mileage": 6500, "fuelType": "Petrol", "tax": 145, "mpg": 22.8, "engineSize": 5.0, "asking_price": 36500},
                        {"row_id": "FLT-05", "model": "Fiesta", "year": 2060, "transmission": "Manual", "mileage": 12000, "fuelType": "Petrol", "tax": 145, "mpg": 55.4, "engineSize": 1.0, "asking_price": 11000},
                    ]
                },
            ).decode("utf-8")
        )
        canon_val = json.loads(
            post_json_bytes(
                "http://127.0.0.1:8000/api/v1/valuation/evaluate",
                {
                    "model": "Fiesta",
                    "year": 2018,
                    "transmission": "Manual",
                    "mileage": 20000,
                    "fuelType": "Petrol",
                    "tax": 145,
                    "mpg": 55.4,
                    "engineSize": 1.0,
                    "reference_population": "train",
                },
            ).decode("utf-8")
        )
        canon_9840 = json.loads(
            post_json_bytes(
                "http://127.0.0.1:8000/api/v1/valuation/evaluate",
                {"listing_id": 9840, "reference_population": "train"},
            ).decode("utf-8")
        )
        pdf_jobs = [
            ("ford-intelligence-market-overview.pdf", {"report_type": "market_overview"}),
            (
                "ford-intelligence-vehicle-valuation.pdf",
                {
                    "report_type": "vehicle_valuation",
                    "valuation": {
                        **canon_val["subject"],
                        "reference_population": canon_val["reference_population"],
                        "predicted_price": canon_val["ml_estimate"]["predicted_price"],
                        "comparable_count": canon_val["comparable_count"],
                        "benchmark_median": canon_val["benchmark_median"],
                        "benchmark_p25": canon_val["benchmark_p25"],
                        "benchmark_p75": canon_val["benchmark_p75"],
                    },
                },
            ),
            ("ford-intelligence-vehicle-comparison.pdf", {"report_type": "vehicle_comparison", "models": ["Fiesta", "Focus", "Kuga"]}),
            ("ford-intelligence-benchmark-deal.pdf", {"report_type": "benchmark_deal", "benchmark": {"listing_id": 9840}}),
            ("ford-intelligence-executive-findings.pdf", {"report_type": "executive_findings"}),
            ("ford-intelligence-model-evaluation.pdf", {"report_type": "model_evaluation"}),
            ("ford-intelligence-fleet-batch.pdf", {"report_type": "fleet_batch", "batch_summary": batch_sample["summary"], "batch_rows": batch_sample["rows"]}),
        ]
        for fname, body in pdf_jobs:
            pdf_bytes = post_json_bytes("http://127.0.0.1:8000/api/v1/report.pdf", body)
            assert pdf_bytes[:4] == b"%PDF"
            (d_rep / fname).write_bytes(pdf_bytes)

        # Fresh Phase 6 automated PDF wording & canonical parity verification report
        from datetime import datetime, timezone
        from pypdf import PdfReader
        pdf_checks: list[dict[str, object]] = []
        for pdf_file in sorted(d_rep.glob("*.pdf")):
            reader = PdfReader(str(pdf_file))
            norm_text = " ".join(" ".join((pg.extract_text() or "") for pg in reader.pages).split())
            row: dict[str, object] = {
                "file": pdf_file.name,
                "pages": len(reader.pages),
                "bytes": pdf_file.stat().st_size,
                "has_1996_2020_model_years": "1996–2020 vehicle model years" in norm_text,
            }
            if pdf_file.name in {"ford-intelligence-benchmark-deal.pdf", "ford-intelligence-vehicle-valuation.pdf", "ford-intelligence-fleet-batch.pdf", "ford-intelligence-model-evaluation.pdf"}:
                row["has_90th_pct_training_oof_wording"] = "90th percentile of absolute training out-of-fold (OOF) errors" in norm_text
            if pdf_file.name == "ford-intelligence-benchmark-deal.pdf":
                row["has_case_9840_parity"] = all(t in norm_text for t in ["7,675", "16,495", "13,675.83", "11,937 – 15,414", "271", "11,999", "11,000 – 12,999", "+37.47%"])
                row["has_strict_vs_broad_distinction"] = "Strict 6-feature comparable benchmarks" in norm_text and "broad 4-feature descriptive peer distributions" in norm_text
            pdf_checks.append(row)
        pdf_report = {
            "phase": "Phase 6 — Analytical Freeze & Asset Audit",
            "verified_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "pdfs": pdf_checks,
        }
        (d_demo / "pdf_verification_report.json").write_text(json.dumps(pdf_report, indent=2), encoding="utf-8")

        # Fresh Phase 6 performance latency benchmark
        import statistics
        def bench_call(fn, runs: int = 3) -> dict[str, object]:
            timings: list[float] = []
            sz = 0
            for _ in range(runs):
                t0 = time.perf_counter()
                raw = fn()
                timings.append(round((time.perf_counter() - t0) * 1000.0, 2))
                sz = len(raw)
            return {"runs": runs, "p50_ms": round(statistics.median(timings), 2), "max_ms": max(timings), "min_ms": min(timings), "payload_bytes": sz}

        perf_report = {
            "phase": "Phase 6 — Analytical Freeze & Asset Audit",
            "verified_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "api": {
                "GET /health": bench_call(lambda: urllib.request.urlopen("http://127.0.0.1:8000/health", timeout=30).read(), 5),
                "GET /api/v1/vehicles": bench_call(lambda: urllib.request.urlopen("http://127.0.0.1:8000/api/v1/vehicles", timeout=30).read(), 3),
                "POST /api/v1/valuation/evaluate (#9840)": bench_call(lambda: post_json_bytes("http://127.0.0.1:8000/api/v1/valuation/evaluate", {"listing_id": 9840}), 3),
                "POST /api/v1/benchmark/evaluate (#9840)": bench_call(lambda: post_json_bytes("http://127.0.0.1:8000/api/v1/benchmark/evaluate", {"model": "Fiesta", "year": 2018, "transmission": "Manual", "mileage": 7675, "fuelType": "Petrol", "tax": 145, "mpg": 55.4, "engineSize": 1.0, "asking_price": 16495, "reference_population": "train"}), 3),
                "POST /api/v1/report.pdf (benchmark_deal)": bench_call(lambda: post_json_bytes("http://127.0.0.1:8000/api/v1/report.pdf", {"report_type": "benchmark_deal", "benchmark": {"listing_id": 9840}}), 3),
            },
            "frontend_ssr": {
                route: bench_call(lambda r=route: urllib.request.urlopen(f"http://127.0.0.1:3006{r}", timeout=30).read(), 3)
                for route in ["/", "/showroom", "/showroom/fiesta", "/compare", "/market", "/estimator", "/deal-analyzer", "/fleet", "/findings", "/governance", "/bi-reports"]
            },
        }
        (d_demo / "performance_benchmark_report.json").write_text(json.dumps(perf_report, indent=2), encoding="utf-8")

        with sync_playwright() as p:
            browser = p.chromium.launch()

            # 1. Capture remaining full mobile coverage (390x844) across all major workspaces
            mob_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            mob_page = mob_ctx.new_page()
            mob_routes = [
                ("/showroom", "showroom-mobile.png", "23 of 23"),
                ("/showroom/fiesta", "showroom-fiesta-mobile.png", "6,508"),
                ("/compare", "compare-mobile.png", "Ford Kuga"),
                ("/estimator", "estimator-mobile.png", "12,445.82"),
                ("/deal-analyzer", "deal-analyzer-mobile.png", "11,999"),
                ("/statistics", "statistics-mobile.png", "-5.46%"),
                ("/lab", "lab-mobile.png", "0.9430"),
                ("/findings", "findings-mobile.png", "Ford India"),
                ("/governance", "governance-mobile.png", "Tier-A Verified"),
            ]
            for route, shot, tok in mob_routes:
                mob_page.goto(f"http://127.0.0.1:3006{route}", wait_until="domcontentloaded")
                mob_page.wait_for_function(f"() => document.body.innerText.includes('{tok}')")
                mob_page.wait_for_timeout(700)
                ov = mob_page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                sh = mob_page.evaluate("document.documentElement.scrollHeight")
                assert ov <= 4, f"Mobile overflow on {route}: {ov}px"
                if route == "/showroom":
                    assert sh < 5500, f"Mobile showroom scrollHeight too tall: {sh}px"
                mob_page.screenshot(path=str(d_mob / shot), full_page=True)
            mob_ctx.close()

            # 2. Record concise desktop video walkthrough across all 5 product experiences
            vid_tmp = PKG_DIR / "_tmp_video"
            vid_tmp.mkdir(parents=True, exist_ok=True)
            rec_ctx = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(vid_tmp),
                record_video_size={"width": 1440, "height": 900},
            )
            rp = rec_ctx.new_page()
            rp_errs: list[str] = []
            rp.on("pageerror", lambda e: rp_errs.append(f"PAGEERR: {e}"))
            rp.on("console", lambda m: rp_errs.append(f"CONSOLE[{m.type}]: {m.text}") if m.type == "error" else None)
            for route, tok in [
                ("/", "17,811"),
                ("/showroom", "23 of 23"),
                ("/showroom/experience", "Ford Mustang"),
                ("/showroom/fiesta", "6,508"),
                ("/market", "17,811"),
                ("/estimator", "12,445.82"),
                ("/deal-analyzer", "11,999"),
                ("/fleet", "FLT-01"),
                ("/bi-reports", "10 Pages"),
            ]:
                print(f"REC_ROUTE: {route} -> wait '{tok}'", flush=True)
                rp.goto(f"http://127.0.0.1:3006{route}", wait_until="domcontentloaded", timeout=60000)
                try:
                    rp.wait_for_function(f"() => document.body.innerText.includes('{tok}')", timeout=30000)
                except Exception:
                    main_txt = rp.locator("main").inner_text()[:800] if rp.locator("main").count() else rp.locator("body").inner_text()[:800]
                    raise RuntimeError(f"Timeout on {route} waiting for {tok!r}; errs={rp_errs!r}; main={main_txt!r}")
                rp.wait_for_timeout(800)
                rp.mouse.wheel(0, 420)
                rp.wait_for_timeout(400)
            video_path = rp.video.path() if rp.video else None
            rec_ctx.close()
            if video_path and Path(video_path).exists():
                shutil.move(str(video_path), str(d_demo / "ford-intelligence-walkthrough.webm"))
            shutil.rmtree(vid_tmp, ignore_errors=True)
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

    phase6_rep_dir = d_rep / "phase6-test-reports"
    phase6_rep_dir.mkdir(parents=True, exist_ok=True)
    for rep_json in sorted(d_demo.glob("*.json")):
        shutil.copy2(rep_json, phase6_rep_dir / rep_json.name)

    print("REVIEW_ASSETS_COLLECTED:", {
        "desktop_shots": len(list(d_desk.glob("*.png"))),
        "mobile_shots": len(list(d_mob.glob("*.png"))),
        "demos": [p.name for p in d_demo.iterdir()],
        "pdfs": [p.name for p in d_rep.glob("*.pdf")],
        "phase6_json_reports": [p.name for p in phase6_rep_dir.glob("*.json")],
        "pbi": len(list(d_pbi.iterdir())),
    })


def compress_review_zip() -> Path:
    zip_path = ROOT / "PRODUCT_ACCEPTANCE_REVIEW.zip"
    if zip_path.exists():
        zip_path.unlink()
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file in sorted(PKG_DIR.rglob("*")):
            if file.is_file():
                zf.write(file, arcname=f"PRODUCT_ACCEPTANCE_REVIEW/{file.relative_to(PKG_DIR).as_posix()}")
    return zip_path


if __name__ == "__main__":
    main()
    zp = compress_review_zip()
    print(f"ZIP_READY: {zp} ({zp.stat().st_size // 1024} KB)")
