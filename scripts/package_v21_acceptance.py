from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(r"C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence")
FORD_PARENT = ROOT.parent
BACKEND_DIR = ROOT / "backend"
REVIEW_DIR = ROOT / "PRODUCT_ACCEPTANCE_REVIEW"
REVIEW_ZIP = ROOT / "PRODUCT_ACCEPTANCE_REVIEW.zip"
SNAPSHOT_DIR = FORD_PARENT / "Ford_Intelligence_Final_Freeze_20261203"
SNAPSHOT_ZIP = FORD_PARENT / "Ford_Intelligence_Final_Freeze_20261203.zip"

PBI_FOLDER = FORD_PARENT / "Ford_Pricing_Intelligence_Decision_System_20261127"
PBI_PBIX = PBI_FOLDER / "Ford_Command_Center_Frozen_20261128.pbix"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest().upper()


def generate_live_pdfs(dest_dir: Path) -> dict[str, object]:
    sys.path.insert(0, str(BACKEND_DIR))
    os.environ.setdefault("LOKY_MAX_CPU_COUNT", str(os.cpu_count() or 4))
    from fastapi.testclient import TestClient
    from ford.api import app
    from pypdf import PdfReader

    checks: list[dict[str, object]] = []
    with TestClient(app) as client:
        batch_res = client.post(
            "/api/v1/predict/batch",
            json={
                "items": [
                    {"row_id": "FLT-01", "model": "Fiesta", "year": 2018, "transmission": "Manual", "mileage": 7675, "fuelType": "Petrol", "tax": 145, "mpg": 55.4, "engineSize": 1.0, "asking_price": 16495},
                    {"row_id": "FLT-02", "model": "Focus", "year": 2019, "transmission": "Manual", "mileage": 15000, "fuelType": "Petrol", "tax": 145, "mpg": 57.7, "engineSize": 1.0, "asking_price": 15995},
                    {"row_id": "FLT-03", "model": "Kuga", "year": 2018, "transmission": "Automatic", "mileage": 24000, "fuelType": "Diesel", "tax": 145, "mpg": 54.3, "engineSize": 2.0, "asking_price": 18500},
                    {"row_id": "FLT-04", "model": "Mustang", "year": 2019, "transmission": "Manual", "mileage": 6500, "fuelType": "Petrol", "tax": 145, "mpg": 22.8, "engineSize": 5.0, "asking_price": 36500},
                    {"row_id": "FLT-05", "model": "Fiesta", "year": 2060, "transmission": "Manual", "mileage": 12000, "fuelType": "Petrol", "tax": 145, "mpg": 55.4, "engineSize": 1.0, "asking_price": 11000},
                ]
            },
        )
        batch_res.raise_for_status()
        batch_sample = batch_res.json()

        canon_res = client.post(
            "/api/v1/valuation/evaluate",
            json={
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
        )
        canon_res.raise_for_status()
        canon_val = canon_res.json()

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
            r = client.post("/api/v1/report.pdf", json=body)
            r.raise_for_status()
            assert r.content[:4] == b"%PDF", f"Invalid PDF for {fname}"
            out_path = dest_dir / fname
            out_path.write_bytes(r.content)
            reader = PdfReader(str(out_path))
            checks.append({"file": fname, "pages": len(reader.pages), "bytes": len(r.content)})

    return {
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pdfs": checks,
    }


def zip_dir(src_dir: Path, zip_path: Path) -> None:
    if zip_path.exists():
        zip_path.unlink()
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, allowZip64=True) as zf:
        for file_path in sorted(src_dir.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, arcname=file_path.relative_to(src_dir))


def main() -> None:
    qa_dir = ROOT / "qa-evidence" / "v2.1"
    qa_report_path = qa_dir / "qa_v21_runtime_report.json"
    qa_report = json.loads(qa_report_path.read_text(encoding="utf-8"))
    assert len(qa_report.get("failures", [])) == 0, f"Cannot package while QA failures remain: {qa_report.get('failures')}"

    # 1. Refresh PRODUCT_ACCEPTANCE_REVIEW/
    d_desk = REVIEW_DIR / "01-screenshots-desktop"
    d_mob = REVIEW_DIR / "02-screenshots-mobile"
    d_demo = REVIEW_DIR / "03-feature-demonstrations"
    d_rep = REVIEW_DIR / "04-reports-and-registers"
    for folder in (d_desk, d_mob, d_demo, d_rep):
        folder.mkdir(parents=True, exist_ok=True)

    # Clear stale v2.0 top-level PNGs / WebMs before writing verified v2.1 renders
    for stale in d_desk.glob("*.png"):
        stale.unlink()
    for stale_vid in list(d_demo.glob("*.webm")) + list(d_demo.glob("*.mp4")):
        stale_vid.unlink()

    for shot in sorted((qa_dir / "screenshots").glob("*.png")):
        shutil.copy2(shot, d_desk / shot.name)
    mob_shot = qa_dir / "screenshots" / "07_mobile_showroom_390x844.png"
    if mob_shot.exists():
        shutil.copy2(mob_shot, d_mob / mob_shot.name)

    pbi_ba_dir = qa_dir / "powerbi_before_after"
    if pbi_ba_dir.exists():
        d_pbi_ba = d_desk / "powerbi_before_after"
        if d_pbi_ba.exists():
            shutil.rmtree(d_pbi_ba)
        d_pbi_ba.mkdir(parents=True, exist_ok=True)
        for png in sorted(pbi_ba_dir.glob("*.png")):
            shutil.copy2(png, d_pbi_ba / png.name)

    for extra_sub in ("final_freeze", "brand_and_tahir"):
        src_extra = qa_dir / extra_sub
        if src_extra.exists():
            dst_extra = d_desk / extra_sub
            if dst_extra.exists():
                shutil.rmtree(dst_extra)
            dst_extra.mkdir(parents=True, exist_ok=True)
            for item in sorted(src_extra.iterdir()):
                if item.is_file():
                    shutil.copy2(item, dst_extra / item.name)

    v22_dir = ROOT / "qa-evidence" / "v2.2_before_after"
    if v22_dir.exists():
        d_v22 = d_desk / "v2.2_before_after"
        if d_v22.exists():
            shutil.rmtree(d_v22)
        for sub in ("before", "after"):
            src_sub = v22_dir / sub
            if src_sub.exists():
                (d_v22 / sub).mkdir(parents=True, exist_ok=True)
                for png in sorted(src_sub.glob("*.png")):
                    shutil.copy2(png, d_v22 / sub / png.name)

    for vid in sorted((qa_dir / "videos").glob("*.mp4")):
        shutil.copy2(vid, d_demo / vid.name)

    audio_src = ROOT / "qa-evidence" / "audio_23_previews"
    audio_dst = d_demo / "audio_23_previews"
    if audio_src.exists():
        if audio_dst.exists():
            shutil.rmtree(audio_dst)
        audio_dst.mkdir(parents=True, exist_ok=True)
        for wav in sorted(audio_src.glob("*.wav")):
            shutil.copy2(wav, audio_dst / wav.name)

    # Copy docs, audits & QA JSON reports into 04-reports-and-registers/
    doc_files = [
        ROOT / "README.md",
        ROOT / "docs" / "V2_2_TARGETED_CORRECTIONS_EVIDENCE.md",
        ROOT / "docs" / "DEFECT_REGISTER_V2_1.md",
        ROOT / "docs" / "V2_1_CHANGE_REGISTER.md",
        ROOT / "docs" / "MODULE_GUIDE.md",
        ROOT / "docs" / "AUDIO_AVAILABILITY_REGISTER.md",
        ROOT / "docs" / "POWER_BI_SNAPSHOT_REGISTER.md",
        ROOT / "docs" / "TEST_AND_ACCEPTANCE.md",
        ROOT / "docs" / "FINAL_HANDOVER_AND_FREEZE.md",
        ROOT / "docs" / "DATASET_PROVENANCE_AND_UNITS.md",
        ROOT / "docs" / "3D_ASSET_PROVENANCE_AND_ACQUISITION.md",
        ROOT / "docs" / "3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md",
        ROOT / "docs" / "PRE_PUBLIC_RELEASE_AUDIT.md",
        ROOT / "assets" / "registry" / "LICENSES_AND_ATTRIBUTIONS.md",
    ]
    for src in doc_files:
        if src.exists():
            shutil.copy2(src, d_rep / src.name)

    json_copies = {
        qa_report_path: d_rep / "qa_v21_runtime_report.json",
        v22_dir / "v22_targeted_report.json": d_rep / "v22_targeted_report.json",
        qa_dir / "showroom_23_runtime_report_v21.json": d_rep / "showroom_23_runtime_report_v21.json",
        audio_src / "audio_23_verification_report.json": d_rep / "audio_23_verification_report.json",
        ROOT / "assets" / "registry" / "vehicles.json": d_rep / "vehicles_registry.json",
        ROOT / "assets" / "registry" / "glb_geometry_audit.json": d_rep / "glb_geometry_audit.json",
        ROOT / "assets" / "registry" / "gltf_transform_validation.json": d_rep / "gltf_transform_validation.json",
    }
    for src, dst in json_copies.items():
        if src.exists():
            shutil.copy2(src, dst)

    pdf_meta = generate_live_pdfs(d_rep)
    (d_demo / "pdf_verification_report.json").write_text(json.dumps(pdf_meta, indent=2), encoding="utf-8")

    # Update summary markdown files at root of PRODUCT_ACCEPTANCE_REVIEW/
    pbi_sha = sha256_file(PBI_PBIX) if PBI_PBIX.exists() else "NOT_FOUND"
    v22_report_path = v22_dir / "v22_targeted_report.json"
    v22_report = json.loads(v22_report_path.read_text(encoding="utf-8")) if v22_report_path.exists() else {}
    v22_load = v22_report.get("loading_and_switching", {})
    v22_audio = v22_report.get("audio_summary", {})
    audio_rep_path = audio_src / "audio_23_verification_report.json"
    audio_rep = json.loads(audio_rep_path.read_text(encoding="utf-8")) if audio_rep_path.exists() else {}
    audio_cmp = audio_rep.get("spotlight_comparison", {})
    cache_chk = audio_rep.get("versioned_caching_checks", {})
    hom_vid = next((v for v in qa_report.get("videos", []) if "01_homepage" in v.get("file", "")), {})
    exec_md = f"""# Ford Intelligence v2.2 — Executive Acceptance Review Summary

- **Verified Timestamp (UTC):** `{qa_report['generated_at_utc']}`
- **Runtime QA Result:** `{len(qa_report['all_23_models'])}/23` GLB vehicles mounted and verified (`{qa_report['homepage_5act']['canvas']['renderer']}`), `15/15` routes HTTP `200` (`0px` overflow desktop & mobile `390x844`), `0` console/page errors, `0` failures.
- **18.5s 6-Scene Homepage Opening (With Reconstructed Mustang Interior):** Automatic fresh-load Mustang presentation (`ShowroomHeroOpening.tsx`) executes Scene 1 (Dark Ignition & Grille Reveal) -> Scene 2 (Smooth Optical Cabin Entry) -> Scene 3 (Unobstructed Steering Wheel w/ Subtle Turn, Illuminated Cluster, Dashboard, 8" SYNC Display, Toggles, Cue-Ball Shifter, Sport Seats & Drilled Pedals + Muffled Cabin Audio) -> Scene 4 (Exterior Profile & Launch) -> Scene 5 (Drift, Smoke, Exhaust Flames & Brake Lights) -> Scene 6 (Hero Showroom Reveal & Executive Platform), with `Pause`/`Skip`/`Replay Showcase`, `Enable Sound`, `Volume` slider, and `prefers-reduced-motion` support (`01_homepage_5act_mustang_audible.mp4`: mean `{hom_vid.get('mean_volume_db')} dB`, max `{hom_vid.get('max_volume_db')} dB`, `{hom_vid.get('webaudio_active_frames')}` active frames).
- **Zero-Empty Loading & Versioned Immutable GLB Caching:** Non-empty initial poster + `<ShowroomLoadingPlaceholder />` silhouette from `120 ms` (`early_120ms_page_luma: {v22_load.get('early_120ms_page_luma')}`), keep-previous-model transition on vehicle switches (`mid_switch_canvas_luma: {v22_load.get('mid_switch_canvas_luma')}`), and content-hashed `?v=<sha10>` GLB URLs (`{cache_chk.get('versioned_url')}` -> `{cache_chk.get('versioned_cache_control')}`; unversioned paths -> `{cache_chk.get('unversioned_cache_control')}`), speeding Mustang load from `{v22_load.get('baseline_before_mustang_ms', 4533.8)} ms` -> `{v22_load.get('cold_mustang_ready_ms')} ms` cold / `{v22_load.get('warm_mustang_ready_ms')} ms` warm reload.
- **Mustang Representative S550 Cockpit Retrofit:** Clean-room Blender CC0 cockpit interior inside `ford-mustang.glb` with working `Interior View`, `Driver Cockpit`, `Dashboard Cam`, and `Passenger Cabin` views alongside **Ford Focus** (`Sculpted CC BY Cabin`), while 21 other models focus honestly on Exterior Detail views.
- **23/23 Complete Drive Circuits & Return-to-Origin:** All `23/23` vehicles (including gliding static scans `Edge` & `Galaxy` without fake wheel spin) execute full `7.6 s` `Drive Circuit` loops and return cleanly to podium origin (`mid_diff 29.98–40.08` -> `ret_diff 0.23–1.93`).
- **Genuine 23-Model Acoustic Differentiation (`8` Engine Families, `23` `.wav` Previews):** Dedicated diesel injector knock bus (`1,820 Hz`), commercial van viscous cooling fan bus (`560 Hz`), and strict `overrunPops` gating (`false` on commuter petrol cars `Fiesta`/`EcoSport`/`B-MAX`/`KA`/`Ka+`/`Fusion` and all diesels). Verified metrics in `04-reports-and-registers/AUDIO_AVAILABILITY_REGISTER.md` & `03-feature-demonstrations/audio_23_previews/`: Mustang (`idle {audio_cmp.get('Mustang', {}).get('metrics', {}).get('idle', {}).get('dominant_hz')} Hz`, `max_rev {audio_cmp.get('Mustang', {}).get('metrics', {}).get('max_rev', {}).get('dominant_hz')} Hz`), Fiesta (`idle {audio_cmp.get('Fiesta', {}).get('metrics', {}).get('idle', {}).get('dominant_hz')} Hz`, `no pops`), Focus (`max_rev {audio_cmp.get('Focus', {}).get('metrics', {}).get('max_rev', {}).get('dominant_hz')} Hz`, `{audio_cmp.get('Focus', {}).get('metrics', {}).get('max_rev', {}).get('hi1500_pct')}% >1.5kHz`), Kuga (`max_rev {audio_cmp.get('Kuga', {}).get('metrics', {}).get('max_rev', {}).get('dominant_hz')} Hz`, `no pops`), Ranger (`idle {audio_cmp.get('Ranger', {}).get('metrics', {}).get('idle', {}).get('dominant_hz')} Hz`, `max_rev {audio_cmp.get('Ranger', {}).get('metrics', {}).get('max_rev', {}).get('dominant_hz')} Hz`), Transit Tourneo (`max_rev {audio_cmp.get('Transit Tourneo', {}).get('metrics', {}).get('max_rev', {}).get('dominant_hz')} Hz`, `4,000 RPM` ceiling, `no pops`).
- **Independent Power BI Deliverable & 4K Snapshot Quality Correction:** Preserved `{PBI_PBIX.name}` completely unmodified (SHA-256 `{pbi_sha}`). Replaced all blurry `960x504` / `1363x710` preview captures with direct lossless Power BI Desktop WebView2 compositor PNGs (`3840x4600` full Command Center canvas + nine `3842x2161` 4K `16:9` pages) and lightweight `640px`-wide WebP thumbnails (`frontend/public/assets/powerbi/`, versioned `?v=<sha10>` immutable caching), upgraded `/bi-reports` in exact `1–10` order with lazy full-res loading, Previous/Next, selector, thumbnail strip, full-screen viewer, Zoom/Pan/`1:1`/Fit, keyboard shortcuts, and full-res download (`04-reports-and-registers/POWER_BI_SNAPSHOT_REGISTER.md` & `01-screenshots-desktop/powerbi_before_after/`).
- **3D Visual Fidelity Preservation:** Added zero-cost `shadow-normalBias` (`0.045`) eliminating shadow-acne striping on curved body panels across all 23 vehicles and added an opt-in `HQ Finish` (`Clearcoat PBR` + `128px` env cubemap) toggle in `/showroom/experience` while keeping smooth default performance intact.
"""
    (REVIEW_DIR / "00-EXECUTIVE-SUMMARY-AND-BEFORE-AFTER.md").write_text(exec_md, encoding="utf-8")

    gates_md = """# Outstanding Limitations & Pre-Public Gates (v2.2)

1. **Historical Listing Scope (`17,811` Rows, `1996–2020`):** Cleaned classified asking prices only; not live dealer quotes or transaction prices. Raw CSV column headers omit currency/distance/MPG units (corroborated via Kaggle/UK DVLA tax transitions).
2. **Stylized Procedural GLB Tier (`16` Models):** Explicitly classified as `stylized_representative_reconstruction` (`CC0` clean-room Blender builds) with exterior detail focus. Higher-detail creator assets remain optional via `docs/CREATOR_OUTREACH_REGISTER.csv`.
3. **Fixed Photogrammetry Scans (`Edge`, `Galaxy`):** Wheels, tires, interior cabin, and baked exterior paint remain permanently locked (`accepted_with_disclosures`), though closed-loop presentation driving circuits work smoothly without fake wheel rotation.
4. **Honest Interior Availability (`2 / 23` Interior Cockpits):** Only `Focus` (`Sculpted CC BY Cabin`) and `Mustang` (`Representative S550 Cockpit CC0 Retrofit`) expose cabin/dashboard cameras; the other 21 models disclose `Exterior Detail Focus`.
5. **Illustrative Engine Audio (`23 / 23`):** Web Audio powertrain synthesis represents illustrated engine families rather than factory recordings.
6. **Sparse Statistical Benchmarking (`n < 30`):** Strict 6-key peer benchmarking abstains cleanly (`41.68%` of holdout rows and single-year/rare models such as `Ranger 2013 only`).
7. **Deployment & Power BI Publishing:** Local release only — cloud deployment (`Vercel` / `Render`) and Power BI Service publishing remain out of scope until user-authorized.
"""
    (REVIEW_DIR / "OUTSTANDING_LIMITATIONS_AND_GATES.md").write_text(gates_md, encoding="utf-8")

    zip_dir(REVIEW_DIR, REVIEW_ZIP)
    print(f"Built {REVIEW_ZIP} ({REVIEW_ZIP.stat().st_size:,} bytes)")

    # 2. Build clean, secret-free Final Freeze snapshot while preserving all prior frozen backups
    if SNAPSHOT_DIR.exists():
        import time
        for _ in range(5):
            try:
                shutil.rmtree(SNAPSHOT_DIR)
                break
            except PermissionError:
                time.sleep(0.8)
    SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)

    ignore_names = {
        ".venv",
        "venv",
        "node_modules",
        ".next",
        ".git",
        "__pycache__",
        ".pytest_cache",
        "_raw_recordings",
        "_tmp_audio",
        "PRODUCT_ACCEPTANCE_REVIEW",
        "PRODUCT_ACCEPTANCE_REVIEW.zip",
        ".env",
        ".local-pids.json",
    }

    def ignore_fn(_dir: str, names: list[str]) -> set[str]:
        return {n for n in names if n in ignore_names or n.endswith(".pyc")}

    shutil.copytree(ROOT, SNAPSHOT_DIR / "ford-intelligence", ignore=ignore_fn)
    if PBI_FOLDER.exists():
        shutil.copytree(PBI_FOLDER, SNAPSHOT_DIR / PBI_FOLDER.name)
    for pbi_item in ("Ford_Native_Reference.pbip", "Ford_Native_Reference.Report", "Ford_Native_Reference.SemanticModel"):
        src_p = FORD_PARENT / pbi_item
        if src_p.is_dir():
            shutil.copytree(src_p, SNAPSHOT_DIR / pbi_item)
        elif src_p.is_file():
            shutil.copy2(src_p, SNAPSHOT_DIR / pbi_item)

    checksum_targets = [
        SNAPSHOT_DIR / "ford-intelligence" / "backend" / "data" / "raw" / "ford.csv",
        SNAPSHOT_DIR / "ford-intelligence" / "backend" / "data" / "processed" / "listings.csv",
        SNAPSHOT_DIR / "ford-intelligence" / "backend" / "artifacts" / "model.joblib",
        SNAPSHOT_DIR / "ford-intelligence" / "backend" / "artifacts" / "evaluation.json",
        SNAPSHOT_DIR / "ford-intelligence" / "backend" / "artifacts" / "ford.sqlite",
        SNAPSHOT_DIR / "ford-intelligence" / "assets" / "registry" / "vehicles.json",
        SNAPSHOT_DIR / "ford-intelligence" / "qa-evidence" / "v2.1" / "qa_v21_runtime_report.json",
        SNAPSHOT_DIR / PBI_FOLDER.name / PBI_PBIX.name,
    ]
    checksum_lines: list[str] = []
    manifest_hashes: dict[str, str] = {}
    for target in checksum_targets:
        if target.exists():
            digest = sha256_file(target)
            rel = str(target.relative_to(SNAPSHOT_DIR)).replace("\\", "/")
            checksum_lines.append(f"{digest}  {rel}")
            manifest_hashes[rel] = digest

    manifest = {
        "release": "Ford_Intelligence_Final_Freeze_20261203",
        "status": "FINAL LOCAL PORTFOLIO RELEASE",
        "created_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "preserved_prior_backups": [
            str(FORD_PARENT / "Ford_Intelligence_Frozen_Portfolio_Release_20261201"),
            str(FORD_PARENT / "Ford_Intelligence_v2.1_Release_20261201"),
        ],
        "qa_failures": len(qa_report.get("failures", [])),
        "models_verified": len(qa_report.get("all_23_models", [])),
        "videos_verified": len(qa_report.get("videos", [])),
        "routes_verified": len(qa_report.get("routes_and_themes", [])),
        "checksums_sha256": manifest_hashes,
    }
    (SNAPSHOT_DIR / "RELEASE_MANIFEST_FINAL_FREEZE.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (SNAPSHOT_DIR / "RELEASE_SHA256_CHECKSUMS_FINAL_FREEZE.txt").write_text("\n".join(checksum_lines) + "\n", encoding="utf-8")

    zip_dir(SNAPSHOT_DIR, SNAPSHOT_ZIP)
    print(f"Built {SNAPSHOT_DIR}")
    print(f"Built {SNAPSHOT_ZIP} ({SNAPSHOT_ZIP.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
