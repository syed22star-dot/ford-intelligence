"""Publish verified lossless Power BI Desktop captures with content-hashed URLs and lightweight thumbnails."""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "qa-evidence" / "v2.1" / "powerbi_captures_raw"
PUBLIC_PBI = ROOT / "frontend" / "public" / "assets" / "powerbi"
FULL_DIR = PUBLIC_PBI / "full"
THUMB_DIR = PUBLIC_PBI / "thumbs"
TS_OUT = ROOT / "frontend" / "src" / "lib" / "powerBiSnapshots.ts"

OLD_PBI = ROOT / "frontend" / "public" / "assets" / "pbi"
OLD_PBI_CLEAN = ROOT / "frontend" / "public" / "assets" / "pbi-clean"

PAGES_META = [
    {
        "id": 1,
        "slug": "01-ford-command-center",
        "title": "Ford Command Center",
        "pbixDisplayName": "Automotive Intelligence — Command Center",
        "audience": "Enterprise Stakeholders",
        "visuals": "Full 6-section scrollable executive surface (2,300px canvas height): market overview KPIs & model treemap, price-band & transmission heatmap, mileage/year evidence, historical Deal Analyzer, ML vs linear validation, and 10 numbered findings.",
        "objective": "Consolidate live slicers, market overview, price drivers, deal #9840 verification, predictive error diagnostics, and governance boundaries into one comprehensive command layout.",
        "downloadFilename": "Ford-Intelligence-P01-Ford-Command-Center.png",
    },
    {
        "id": 2,
        "slug": "02-executive-overview",
        "title": "Executive Overview",
        "pbixDisplayName": "Executive Overview",
        "audience": "Executive & Fleet Leadership",
        "visuals": "Headline KPI cards (17,811 listings, 11,289 median), ranked model bar chart, year trend curve, fuel & transmission donuts, top-three share donut, and whole-sample fixed research strips.",
        "objective": "Summarize portfolio concentration (74.5% in Fiesta, Focus, and Kuga) and baseline central pricing across 17,811 cleaned historical UK listings.",
        "downloadFilename": "Ford-Intelligence-P02-Executive-Overview.png",
    },
    {
        "id": 3,
        "slug": "03-pricing-intelligence",
        "title": "Pricing Intelligence",
        "pbixDisplayName": "Pricing Intelligence",
        "audience": "Pricing & Merchandising Analysts",
        "visuals": "Median/mean/P25/P75 KPI cards, ranked median price by model, year trajectory, source asking-price bands (10-15k & 5-10k), and per-model P25/Median/P75 matrix with sample-size flags.",
        "objective": "Compare asking-price dispersion across all 23 Ford models using robust quartiles rather than skewed unweighted means.",
        "downloadFilename": "Ford-Intelligence-P03-Pricing-Intelligence.png",
    },
    {
        "id": 4,
        "slug": "04-year-and-mileage",
        "title": "Year and Mileage",
        "pbixDisplayName": "Year and Mileage",
        "audience": "Valuation Specialists",
        "visuals": "Median mileage (18,274), matched mileage (-5.46%) & adjacent-year (+10.04%) evidence KPIs, year price curve, 30+ sample mileage bands, and adjacent-year matched cohort table.",
        "objective": "Separate cross-sectional year/mileage price patterns (-5.46% per +10k units within spec; +10.04% matched-cohort shift) from causal depreciation claims.",
        "downloadFilename": "Ford-Intelligence-P04-Year-and-Mileage.png",
    },
    {
        "id": 5,
        "slug": "05-segment-intelligence",
        "title": "Segment Intelligence",
        "pbixDisplayName": "Segment Intelligence",
        "audience": "Powertrain & Inventory Teams",
        "visuals": "Powertrain KPI cards (1.2L engine, 58.9 MPG, 145 tax, 51 zero-engine rows), fuel & transmission median price bars, matched mileage-pair summary, and specification-matched cohort table.",
        "objective": "Evaluate powertrain and transmission asking-price stratification while gating sparse Hybrid (22) and Electric (2) slices.",
        "downloadFilename": "Ford-Intelligence-P05-Segment-Intelligence.png",
    },
    {
        "id": 6,
        "slug": "06-holdout-listing-review",
        "title": "Holdout Listing Review",
        "pbixDisplayName": "Holdout Listing Review",
        "audience": "Deal Desk & Senior Appraisers",
        "visuals": "Strict train-only peer benchmark cards (Q1, Median, Q3, ML prediction, Gap %), model bar selector, and selectable 3,563-row historical evaluation table.",
        "objective": "Inspect individual holdout listings against training-split comparable cohorts to audit exceptions without automated repricing.",
        "downloadFilename": "Ford-Intelligence-P06-Holdout-Listing-Review.png",
    },
    {
        "id": 7,
        "slug": "07-model-validation",
        "title": "Model Validation",
        "pbixDisplayName": "Model Validation",
        "audience": "Data Science & Model Risk Owners",
        "visuals": "2,078 benchmark-eligible rows, Covered Cohort MAE (856.68) vs ML MAE (763.04) vs Linear MAE (1,197.76), 5-fold Mean CV R² comparison, permutation R² drop, and CV metrics table.",
        "objective": "Contrast 5-fold cross-validation selection criteria (HGBR CV R² 0.9343) against held-out historical test-split accuracy and feature sensitivity.",
        "downloadFilename": "Ford-Intelligence-P07-Model-Validation.png",
    },
    {
        "id": 8,
        "slug": "08-model-risk-diagnostics",
        "title": "Model Risk Diagnostics",
        "pbixDisplayName": "Model Risk Diagnostics",
        "audience": "Model Risk Governance",
        "visuals": "3,563 holdout rows, 58.32% benchmark coverage, 1,485 insufficient-comparable rows, classification bar breakdown, per-model MAE chart, and residual/bias/coverage diagnostic matrix.",
        "objective": "Identify sparse-segment evaluation gaps and model MAE/bias escalation boundaries where human specialist review is mandatory.",
        "downloadFilename": "Ford-Intelligence-P08-Model-Risk-Diagnostics.png",
    },
    {
        "id": 9,
        "slug": "09-data-quality-and-governance",
        "title": "Data Quality and Governance",
        "pbixDisplayName": "Data Quality and Governance",
        "audience": "Audit, Compliance & BI Engineers",
        "visuals": "Raw/clean funnel cards (17,966 -> 17,811, 154 duplicates, 0 missing cells), fuel/transmission/price-band audit distributions, and single-row pipeline governance summary table.",
        "objective": "Verify cleaning lineage (154 exact duplicates + 1 invalid 2060 year removed; 51 zero-engine rows explicitly retained) and unverified-unit disclosures.",
        "downloadFilename": "Ford-Intelligence-P09-Data-Quality-and-Governance.png",
    },
    {
        "id": 10,
        "slug": "10-ford-india-strategy-context",
        "title": "Ford India Strategy Context",
        "pbixDisplayName": "Ford India Strategy Context",
        "audience": "Corporate Strategy Reviewers",
        "visuals": "Structured newsroom narrative cards (Announcement, Stated Timeline, Activities to Continue, Business Interpretation, Evidence Boundaries, Source Citation; zero numeric joins).",
        "objective": "Present dated corporate restructuring context (9 September 2021) strictly isolated from historical UK listing analytics.",
        "downloadFilename": "Ford-Intelligence-P10-Ford-India-Strategy-Context.png",
    },
]


def main() -> None:
    shutil.rmtree(PUBLIC_PBI, ignore_errors=True)
    FULL_DIR.mkdir(parents=True, exist_ok=True)
    THUMB_DIR.mkdir(parents=True, exist_ok=True)

    # Remove stale blurry snapshot directories so no legacy blurry images remain in public assets
    for old_dir in (OLD_PBI, OLD_PBI_CLEAN):
        if old_dir.exists():
            shutil.rmtree(old_dir, ignore_errors=True)
            print(f"Removed legacy blurry directory: {old_dir}")

    records = []
    for meta in PAGES_META:
        src = RAW_DIR / f"{meta['slug']}.png"
        if not src.exists():
            raise FileNotFoundError(f"Missing native Power BI capture: {src}")
        raw_bytes = src.read_bytes()
        sha256 = hashlib.sha256(raw_bytes).hexdigest()
        sha10 = sha256[:10]

        with Image.open(src) as im:
            w, h = im.size
            thumb_w = 640
            thumb_h = max(1, round(h * (thumb_w / w)))
            thumb = im.convert("RGB").resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)

        full_name = f"{meta['slug']}.{sha10}.png"
        thumb_name = f"{meta['slug']}.{sha10}.webp"

        full_dest = FULL_DIR / full_name
        thumb_dest = THUMB_DIR / thumb_name

        full_dest.write_bytes(raw_bytes)
        thumb.save(thumb_dest, format="WEBP", quality=88, method=6)

        ratio = w / h
        aspect_label = (
            "16:9 Native Landscape (4K UHD)"
            if abs(ratio - (16.0 / 9.0)) < 0.02
            else f"{w}:{h} Full Scrolling Canvas (1920x2300 @ 2x)"
        )

        rec = {
            **meta,
            "fullUrl": f"/assets/powerbi/full/{full_name}?v={sha10}",
            "thumbUrl": f"/assets/powerbi/thumbs/{thumb_name}?v={sha10}",
            "fullFilename": full_name,
            "thumbFilename": thumb_name,
            "nativeWidth": w,
            "nativeHeight": h,
            "thumbWidth": thumb_w,
            "thumbHeight": thumb_h,
            "fileBytes": len(raw_bytes),
            "thumbBytes": thumb_dest.stat().st_size,
            "sha256": sha256,
            "sha10": sha10,
            "aspectRatioLabel": aspect_label,
            "captureMethod": "Power BI Desktop WebView2 compositor CDP @ 2.0x DPR (native 1920px canvas width, lossless PNG)",
        }
        records.append(rec)
        print(
            f"[{meta['id']:02d}] {meta['title']}: {w}x{h} ({len(raw_bytes):,} B) | thumb {thumb_w}x{thumb_h} ({rec['thumbBytes']:,} B) | v={sha10}"
        )

    ts_lines = [
        "// Auto-generated by scripts/build_powerbi_snapshots.py — verified native Power BI Desktop lossless snapshots",
        "export interface PowerBiSnapshotPage {",
        "  id: number;",
        "  slug: string;",
        "  title: string;",
        "  pbixDisplayName: string;",
        "  audience: string;",
        "  visuals: string;",
        "  objective: string;",
        "  downloadFilename: string;",
        "  fullUrl: string;",
        "  thumbUrl: string;",
        "  fullFilename: string;",
        "  thumbFilename: string;",
        "  nativeWidth: number;",
        "  nativeHeight: number;",
        "  thumbWidth: number;",
        "  thumbHeight: number;",
        "  fileBytes: number;",
        "  thumbBytes: number;",
        "  sha256: string;",
        "  sha10: string;",
        "  aspectRatioLabel: string;",
        "  captureMethod: string;",
        "}",
        "",
        f"export const POWERBI_SNAPSHOT_PAGES: PowerBiSnapshotPage[] = {json.dumps(records, indent=2, ensure_ascii=False)};",
        "",
    ]
    TS_OUT.write_text("\n".join(ts_lines), encoding="utf-8")
    print(f"\nWrote {TS_OUT} cleanly ({len(records)} pages).")


if __name__ == "__main__":
    main()
