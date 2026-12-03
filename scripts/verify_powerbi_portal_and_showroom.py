"""Verify upgraded /bi-reports portal (10 4K/full-res snapshots, lazy load, zoom/pan/1:1, immutable cache) and 3D shadow/HQ Finish."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "qa-evidence" / "v2.1" / "powerbi_before_after"
OUT_DIR.mkdir(parents=True, exist_ok=True)

BASE_URL = "http://127.0.0.1:3005"

EXPECTED_ORDER = [
    (1, "Ford Command Center", 3840, 4600),
    (2, "Executive Overview", 3842, 2161),
    (3, "Pricing Intelligence", 3842, 2161),
    (4, "Year and Mileage", 3842, 2161),
    (5, "Segment Intelligence", 3842, 2161),
    (6, "Holdout Listing Review", 3842, 2161),
    (7, "Model Validation", 3842, 2161),
    (8, "Model Risk Diagnostics", 3842, 2161),
    (9, "Data Quality and Governance", 3842, 2161),
    (10, "Ford India Strategy Context", 3842, 2161),
]


def main() -> None:
    report: dict = {"pages": [], "failures": []}
    console_errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="msedge",
            headless=True,
            args=["--enable-webgl", "--ignore-gpu-blocklist"],
        )
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = ctx.new_page()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))

        asset_responses: list[dict] = []

        def on_response(resp):
            url = resp.url
            if "/assets/pbi" in url or "/assets/powerbi/" in url:
                asset_responses.append({
                    "url": url,
                    "status": resp.status,
                    "cache_control": resp.headers.get("cache-control", ""),
                })

        page.on("response", on_response)

        page.goto(f"{BASE_URL}/bi-reports", wait_until="networkidle")
        page.evaluate("""async () => {
            const img = document.querySelector('img[alt^="Lossless Power BI Desktop capture"]');
            if (img && img.decode) await img.decode().catch(() => {});
        }""")
        page.wait_for_timeout(400)

        # 1. Verify initial mount only loaded thumbnails + 1 full-res PNG (NOT all 10 full-res simultaneously)
        full_initial = [r for r in asset_responses if "/assets/powerbi/full/" in r["url"]]
        thumb_initial = [r for r in asset_responses if "/assets/powerbi/thumbs/" in r["url"]]
        legacy_hits = [r for r in asset_responses if "/assets/pbi-clean/" in r["url"] or "/assets/pbi/" in r["url"]]

        report["initial_load"] = {
            "full_res_count": len(full_initial),
            "thumb_count": len(thumb_initial),
            "legacy_blurry_hits": len(legacy_hits),
            "full_initial_urls": full_initial,
        }
        if len(full_initial) != 1:
            report["failures"].append(f"Expected exactly 1 full-res image on initial load, got {len(full_initial)}")
        if len(thumb_initial) < 10:
            report["failures"].append(f"Expected 10 lightweight thumbnails on initial load, got {len(thumb_initial)}")
        if legacy_hits:
            report["failures"].append(f"Legacy blurry /assets/pbi* URLs still requested: {legacy_hits}")

        for r in full_initial + thumb_initial:
            if r["status"] != 200 or "max-age=31536000" not in r["cache_control"] or "immutable" not in r["cache_control"]:
                report["failures"].append(f"Unexpected asset status/cache header: {r}")

        # Verify Page 1 Order, Title, Natural Resolution & Aspect Ratio
        page.screenshot(path=str(OUT_DIR / "AFTER_bi_reports_p01_command_center.png"), full_page=False)

        # Verify option texts match exact 1..10 order
        opt_texts = page.locator('select[aria-label="Select Power BI report page"] option').all_inner_texts()
        for idx, (pid, expected_title, _, _) in enumerate(EXPECTED_ORDER):
            if idx >= len(opt_texts) or f"{pid}. {expected_title}" not in opt_texts[idx]:
                report["failures"].append(f"Page order mismatch at index {idx}: expected '{pid}. {expected_title}', got {opt_texts[idx] if idx < len(opt_texts) else 'MISSING'}")

        # Walk all 10 pages via Next button / initial 1 and inspect naturalWidth/naturalHeight & aspect preservation
        for idx, (pid, title, exp_w, exp_h) in enumerate(EXPECTED_ORDER):
            if idx > 0:
                page.get_by_role("button", name="Next Power BI page").click()
                page.wait_for_timeout(500)
                page.wait_for_function("() => document.querySelector('img[alt^=\"Lossless Power BI Desktop capture\"]')?.complete === true")
                page.wait_for_timeout(200)

            img_info = page.evaluate("""() => {
                const img = document.querySelector('img[alt^="Lossless Power BI Desktop capture"]');
                if (!img) return null;
                const r = img.getBoundingClientRect();
                const aHref = document.querySelector('a[download]')?.getAttribute('href') || '';
                const aDl = document.querySelector('a[download]')?.getAttribute('download') || '';
                const heading = document.querySelector('main h2, h2')?.innerText || '';
                return {
                    src: img.getAttribute('src'),
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                    renderedW: Math.round(r.width),
                    renderedH: Math.round(r.height),
                    downloadHref: aHref,
                    downloadName: aDl,
                    heading
                };
            }""")
            if not img_info or img_info["naturalWidth"] != exp_w or img_info["naturalHeight"] != exp_h:
                report["failures"].append(f"Page {pid} ({title}) image dimensions mismatch: {img_info}")
            else:
                nat_ratio = img_info["naturalWidth"] / img_info["naturalHeight"]
                ren_ratio = img_info["renderedW"] / max(1, img_info["renderedH"])
                if abs(nat_ratio - ren_ratio) > 0.03:
                    report["failures"].append(f"Page {pid} ({title}) aspect distortion: natural={nat_ratio:.3f} vs rendered={ren_ratio:.3f}")
            report["pages"].append({"id": pid, "title": title, **img_info})

            if pid == 2:
                page.screenshot(path=str(OUT_DIR / "AFTER_bi_reports_p02_exec_overview.png"), full_page=False)

        # Test Keyboard ArrowLeft back to Page 2 Executive Overview
        page.keyboard.press("ArrowLeft")  # -> 9
        page.select_option('select[aria-label="Select Power BI report page"]', "1")  # Page 2 (index 1)
        page.wait_for_timeout(400)

        # Open Full-Screen Modal + Test Zoom In, 1:1 Native, Drag-Pan, Fit-to-Screen, Escape
        page.get_by_role("button", name="Full-Screen & Zoom (1:1)").click()
        page.wait_for_timeout(400)
        dlg = page.locator('[role="dialog"]')
        if dlg.count() != 1:
            report["failures"].append("Full-screen modal failed to open")
        else:
            page.get_by_role("button", name="1:1 Native").click()
            page.wait_for_timeout(300)
            modal_1to1 = page.evaluate("""() => {
                const img = document.querySelector('[role="dialog"] img[alt^="High-resolution snapshot"]');
                const scroller = document.querySelector('[role="dialog"] .overflow-auto');
                if (!img || !scroller) return null;
                const ir = img.getBoundingClientRect();
                return {
                    cssW: Math.round(ir.width),
                    cssH: Math.round(ir.height),
                    scrollLeftBefore: scroller.scrollLeft,
                    scrollTopBefore: scroller.scrollTop,
                    scrollerBox: { x: scroller.getBoundingClientRect().left, y: scroller.getBoundingClientRect().top, w: scroller.clientWidth, h: scroller.clientHeight }
                };
            }""")
            # Test click-drag pan
            sb = modal_1to1["scrollerBox"]
            cx, cy = sb["x"] + sb["w"] / 2, sb["y"] + sb["h"] / 2
            page.mouse.move(cx, cy)
            page.mouse.down()
            page.mouse.move(cx - 240, cy - 160, steps=6)
            page.mouse.up()
            page.wait_for_timeout(200)
            scroll_after = page.evaluate("""() => {
                const scroller = document.querySelector('[role="dialog"] .overflow-auto');
                return { scrollLeft: scroller?.scrollLeft || 0, scrollTop: scroller?.scrollTop || 0 };
            }""")
            page.screenshot(path=str(OUT_DIR / "AFTER_bi_reports_fullscreen_1to1_zoom.png"))

            # Test Zoom Out + Fit-to-Screen + Escape
            page.get_by_role("button", name="Zoom out").click()
            page.get_by_role("button", name="Fit snapshot to screen").or_(page.get_by_role("button", name="Fit to Screen")).click()
            page.wait_for_timeout(250)
            page.keyboard.press("Escape")
            page.wait_for_timeout(250)
            closed_ok = page.locator('[role="dialog"]').count() == 0
            report["fullscreen_controls"] = {
                "native_1to1_dims": [modal_1to1["cssW"], modal_1to1["cssH"]],
                "pan_moved_scroll": scroll_after["scrollLeft"] != modal_1to1["scrollLeftBefore"] or scroll_after["scrollTop"] != modal_1to1["scrollTopBefore"],
                "escape_closed_modal": closed_ok,
            }
            if modal_1to1["cssW"] != 3842 or modal_1to1["cssH"] != 2161 or not report["fullscreen_controls"]["pan_moved_scroll"] or not closed_ok:
                report["failures"].append(f"Fullscreen 1:1 / pan / escape defect: {report['fullscreen_controls']}")

        # Mobile 390x844 check
        mob_ctx = browser.new_context(viewport={"width": 390, "height": 844})
        mp = mob_ctx.new_page()
        mp.goto(f"{BASE_URL}/bi-reports", wait_until="networkidle")
        mp.wait_for_timeout(800)
        mob_overflow = mp.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
        mp.screenshot(path=str(OUT_DIR / "AFTER_bi_reports_mobile_390x844.png"), full_page=False)
        mob_ctx.close()
        report["mobile_overflow"] = mob_overflow
        if mob_overflow:
            report["failures"].append("Mobile /bi-reports 390x844 horizontal overflow detected")

        # Quick check of Showroom Mustang shadow-normalBias + HQ Clearcoat toggle
        page.goto(f"{BASE_URL}/showroom/experience?model=Mustang", wait_until="domcontentloaded")
        page.wait_for_selector("canvas", timeout=18000)
        page.wait_for_function("() => !/initializing ford/i.test(document.body.innerText)", timeout=20000)
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT_DIR / "AFTER_mustang_clean_shadows.png"))
        hq_btn = page.get_by_role("button", name="HQ Finish")
        hq_found_before = hq_btn.count() > 0
        if hq_found_before:
            hq_btn.click()
            page.wait_for_timeout(1500)
            page.screenshot(path=str(OUT_DIR / "AFTER_mustang_hq_clearcoat.png"))
        report["hq_toggle_present"] = hq_found_before
        report["hq_toggle_active_label"] = page.get_by_role("button", name="HQ Clearcoat On").count() > 0

        report["console_errors"] = console_errors
        report["page_errors"] = page_errors
        if console_errors or page_errors:
            report["failures"].append(f"Console/Page errors: {console_errors + page_errors}")

        ctx.close()
        browser.close()

    out_json = OUT_DIR / "powerbi_portal_verification.json"
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    if report["failures"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
