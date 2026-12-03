"""Ford Intelligence v2.2 — Targeted Verification & Genuine Before/After Capture Suite."""

from __future__ import annotations

import base64
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

import imageio_ffmpeg
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import Page, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_v21_browser_suite import (  # noqa: E402
    ALL_23_MODELS,
    BACKEND_URL,
    FRONTEND_URL,
    STATIC_SCAN_MODELS,
    WEBAUDIO_RECORDER_INIT_SCRIPT,
    attach_error_listeners,
    start_servers,
    stop_servers,
)

ROOT = Path(r"C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence")
OUT_DIR = ROOT / "qa-evidence" / "v2.2_before_after"
AFTER_DIR = OUT_DIR / "after"
AUDIO_TMP_DIR = OUT_DIR / "_tmp_audio"

EDGE_ARGS_GPU = [
    "--autoplay-policy=no-user-gesture-required",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--use-gl=angle",
    "--use-angle=d3d11",
]


def slugify(model: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", model.lower().replace("+", " plus ")).strip("-")


def wait_glb_loaded(page: Page, model: str, timeout_ms: int = 24000) -> float:
    """Wait until canvas is live and GLB network/init settles; return elapsed ms."""
    t0 = time.perf_counter()
    slug = f"ford-{slugify(model)}.glb"
    page.locator("canvas").first.wait_for(state="visible", timeout=timeout_ms)
    page.wait_for_function(
        f"""() => {{
          const glbDone = performance.getEntriesByType('resource').some(
            e => e.name.includes('{slug}') && e.responseEnd > 0
          );
          const loadingText = /loading ford|initializing showroom/i.test(document.body.innerText);
          return glbDone && !loadingText;
        }}""",
        timeout=timeout_ms,
    )
    page.wait_for_timeout(180)
    return round((time.perf_counter() - t0) * 1000.0, 1)


def canvas_image(page: Page) -> Image.Image:
    png_bytes = page.locator("canvas").first.screenshot()
    return Image.open(io.BytesIO(png_bytes)).convert("RGB")


def mean_pixel_diff(img_a: Image.Image, img_b: Image.Image) -> float:
    if img_a.size != img_b.size:
        img_b = img_b.resize(img_a.size)
    diff = ImageChops.difference(img_a, img_b)
    stat = ImageStat.Stat(diff)
    return round(sum(stat.mean) / 3.0, 2)


def mean_luma(img: Image.Image) -> float:
    stat = ImageStat.Stat(img.convert("L"))
    return round(float(stat.mean[0]), 2)


def measure_webm_volume(webm_bytes: bytes, out_path: Path) -> dict[str, Any]:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(webm_bytes)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    proc = subprocess.run(
        [ffmpeg, "-i", str(out_path), "-af", "volumedetect", "-f", "null", "NUL" if os.name == "nt" else "/dev/null"],
        capture_output=True,
        text=True,
    )
    mean_m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", proc.stderr)
    max_m = re.search(r"max_volume:\s*([-\d.]+)\s*dB", proc.stderr)
    return {
        "mean_volume_db": float(mean_m.group(1)) if mean_m else None,
        "max_volume_db": float(max_m.group(1)) if max_m else None,
        "bytes": len(webm_bytes),
    }


def main() -> None:
    AFTER_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_TMP_DIR.mkdir(parents=True, exist_ok=True)

    print("Starting clean production servers (:8000 Backend, :3005 Frontend)...")
    be_proc, fe_proc = start_servers()

    results: dict[str, Any] = {
        "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "cache_headers": {},
        "loading_and_switching": {},
        "mustang_interior": {},
        "vfx_and_exhaust": {},
        "circuit_and_audio_all_23": [],
        "audio_summary": {},
        "console_errors": [],
        "failures": [],
    }

    try:
        # Check Cache-Control immutable header on GLB assets
        req = urllib.request.Request(f"{FRONTEND_URL}/assets/vehicles/ford-mustang.glb", method="HEAD")
        with urllib.request.urlopen(req, timeout=10) as resp:
            cc = resp.headers.get("Cache-Control", "")
            results["cache_headers"] = {
                "status": resp.status,
                "cache_control": cc,
                "immutable_present": "immutable" in cc.lower(),
                "content_length": resp.headers.get("Content-Length"),
            }
            if "immutable" not in cc.lower():
                results["failures"].append(f"Missing Cache-Control immutable on GLB asset: {cc}")

        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge", headless=False, args=EDGE_ARGS_GPU)

            # ------------------------------------------------------------------
            # 1. EMPTY SHOWROOM PREVENTION + COLD/WARM TIMINGS + SWITCHING
            # ------------------------------------------------------------------
            print("[1/4] Verifying zero empty showroom on load & vehicle switching speeds...")
            ctx_load = browser.new_context(viewport={"width": 1440, "height": 900})
            p_home = ctx_load.new_page()
            attach_error_listeners(p_home, results["console_errors"], results["console_errors"])
            p_home.goto(f"{FRONTEND_URL}/", wait_until="domcontentloaded")
            p_home.wait_for_timeout(120)
            p_home.screenshot(path=str(AFTER_DIR / "after_homepage_load_120ms.png"))
            home_body_120 = p_home.locator("body").inner_text()
            p_home.close()

            p_load = ctx_load.new_page()
            attach_error_listeners(p_load, results["console_errors"], results["console_errors"])
            nav_t0 = time.perf_counter()
            p_load.goto(f"{FRONTEND_URL}/showroom/experience?model=Mustang", wait_until="domcontentloaded")
            p_load.wait_for_timeout(120)
            p_load.screenshot(path=str(AFTER_DIR / "after_initial_load_120ms.png"))
            # Capture visual state of early mount
            early_shot_luma = mean_luma(Image.open(AFTER_DIR / "after_initial_load_120ms.png"))
            cold_wait_ms = wait_glb_loaded(p_load, "Mustang", 25000)
            cold_total_ms = round((time.perf_counter() - nav_t0) * 1000.0, 1)

            # Measure warm reload timing
            warm_t0 = time.perf_counter()
            p_load.reload(wait_until="domcontentloaded")
            warm_wait_ms = wait_glb_loaded(p_load, "Mustang", 25000)
            warm_total_ms = round((time.perf_counter() - warm_t0) * 1000.0, 1)

            # Measure vehicle switch transition (keep-previous-rendered behavior!)
            next_btn = p_load.locator('button[aria-label*="Next" i], button[title*="Next" i], button:has-text("Next"), button:has(svg.lucide-chevron-right)').first
            switch_t0 = time.perf_counter()
            next_btn.click()
            p_load.wait_for_timeout(80)
            p_load.screenshot(path=str(AFTER_DIR / "after_vehicle_switch_mid_transition.png"))
            mid_switch_canvas = canvas_image(p_load)
            mid_switch_luma = mean_luma(mid_switch_canvas)
            p_load.wait_for_timeout(1200)
            switch_done_ms = round((time.perf_counter() - switch_t0) * 1000.0, 1)

            results["loading_and_switching"] = {
                "homepage_backend_warning_at_120ms": "Backend Connection Warning" in home_body_120,
                "early_120ms_page_luma": early_shot_luma,
                "cold_mustang_total_ms": cold_total_ms,
                "cold_mustang_ready_ms": cold_wait_ms,
                "warm_mustang_total_ms": warm_total_ms,
                "warm_mustang_ready_ms": warm_wait_ms,
                "mid_switch_canvas_luma": mid_switch_luma,
                "switch_settle_ms": switch_done_ms,
                "baseline_before_mustang_ms": 4533.8,
            }
            ctx_load.close()

            # ------------------------------------------------------------------
            # 2. MUSTANG REPRESENTATIVE S550 COCKPIT + CINEMA TOUR + DRIFT/EXHAUST VFX
            # ------------------------------------------------------------------
            print("[2/4] Capturing live Mustang S550 cockpit interiors, Cinema Tour, Drift VFX & Exhaust...")
            ctx_m = browser.new_context(viewport={"width": 1440, "height": 900})
            ctx_m.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)
            p_m = ctx_m.new_page()
            attach_error_listeners(p_m, results["console_errors"], results["console_errors"])
            p_m.goto(f"{FRONTEND_URL}/showroom/experience?model=Mustang", wait_until="domcontentloaded")
            wait_glb_loaded(p_m, "Mustang", 25000)

            p_m.get_by_role("button", name="Carbon Atelier", exact=True).click()
            p_m.get_by_role("button", name="Driver Cockpit", exact=True).click()
            p_m.wait_for_timeout(1200)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_cockpit_live.png"))

            p_m.get_by_role("button", name="Dashboard Cam", exact=True).click()
            p_m.wait_for_timeout(1200)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_dashboard_live.png"))

            p_m.get_by_role("button", name="Passenger Cabin", exact=True).click()
            p_m.wait_for_timeout(1200)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_cabin_live.png"))

            p_m.get_by_role("button", name="White Gallery", exact=True).click()
            p_m.get_by_role("button", name="Driver Cockpit", exact=True).click()
            p_m.wait_for_timeout(1100)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_cockpit_white_gallery.png"))

            p_m.get_by_role("button", name="Carbon Atelier", exact=True).click()
            p_m.get_by_role("button", name="Cinema Tour", exact=True).click()
            p_m.wait_for_timeout(2400)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_cinema_tour.png"))

            # VFX: Drift + Tire Smoke
            p_m.get_by_role("button", name="3/4 Hero", exact=True).click()
            p_m.wait_for_timeout(500)
            p_m.get_by_role("button", name="Drift Demo", exact=True).click()
            p_m.wait_for_timeout(2550)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_drift_vfx.png"))

            # Reload clean Mustang for exact Rear 3/4 + Exhaust close-up combustion
            p_m.goto(f"{FRONTEND_URL}/showroom/experience?model=Mustang", wait_until="domcontentloaded")
            wait_glb_loaded(p_m, "Mustang", 25000)
            snd_off = p_m.get_by_role("button", name="Audio Off", exact=True)
            if snd_off.count() > 0:
                snd_off.first.click()
            p_m.get_by_role("button", name="Rear 3/4", exact=True).click()
            p_m.wait_for_timeout(1000)
            p_m.get_by_role("button", name="Rev", exact=True).click()
            p_m.wait_for_timeout(160)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_rear_exhaust.png"))

            p_m.get_by_role("button", name="Exhaust", exact=True).click()
            p_m.wait_for_timeout(950)
            p_m.get_by_role("button", name="Rev", exact=True).click()
            p_m.wait_for_timeout(160)
            p_m.screenshot(path=str(AFTER_DIR / "after_mustang_exhaust_closeup.png"))

            results["mustang_interior"] = {
                "cockpit_present": p_m.get_by_role("button", name="Driver Cockpit", exact=True).count() > 0,
                "dashboard_present": p_m.get_by_role("button", name="Dashboard Cam", exact=True).count() > 0,
                "cabin_present": p_m.get_by_role("button", name="Passenger Cabin", exact=True).count() > 0,
                "reconstructed_badge_present": "Representative S550 Cockpit" in p_m.locator("body").inner_text(),
            }
            results["vfx_and_exhaust"] = {
                "drift_shot": "after_mustang_drift_vfx.png",
                "rear_exhaust_shot": "after_mustang_rear_exhaust.png",
                "closeup_exhaust_shot": "after_mustang_exhaust_closeup.png",
            }
            ctx_m.close()

            # ------------------------------------------------------------------
            # 3. ALL 23 VEHICLES: FULL 7.6s DRIVE CIRCUIT + RETURN + AUDIO LOUDNESS
            # ------------------------------------------------------------------
            print("[3/4] Running complete Drive Circuit + Return-to-Origin + WebAudio capture across ALL 23 vehicles...")
            ctx_23 = browser.new_context(viewport={"width": 1280, "height": 760})
            ctx_23.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)

            for idx, model in enumerate(ALL_23_MODELS):
                p = ctx_23.new_page()
                m_err: list[str] = []
                attach_error_listeners(p, m_err, m_err)
                p.goto(f"{FRONTEND_URL}/showroom/experience?model={urllib.request.quote(model)}", wait_until="domcontentloaded")
                load_ms = wait_glb_loaded(p, model, 28000)
                p.wait_for_timeout(450)

                # Turn Audio ON
                snd_off = p.get_by_role("button", name="Audio Off", exact=True)
                if snd_off.count() > 0:
                    snd_off.first.click()
                    p.wait_for_timeout(150)

                idle_img = canvas_image(p)
                if model == "Edge":
                    p.screenshot(path=str(AFTER_DIR / "after_circuit_edge_idle.png"))

                drive_btn = p.get_by_role("button", name="Drive Circuit", exact=True)
                has_drive = drive_btn.count() > 0 and not drive_btn.is_disabled()
                drive_btn.click()

                # Mid-circuit check around t=2.6s when vehicle is clearly off origin along loop
                p.wait_for_timeout(2600)
                mid_img = canvas_image(p)
                if model == "Edge":
                    p.screenshot(path=str(AFTER_DIR / "after_circuit_edge_mid.png"))

                # Trigger Rev mid/end for crisp engine audio measurement
                rev_btn = p.get_by_role("button", name="Rev", exact=True)
                if rev_btn.count() > 0:
                    rev_btn.click()

                # Wait out remainder of 7.6s circuit + 1.2s smooth settle -> total 9.0s
                p.wait_for_timeout(6400)
                if rev_btn.count() > 0:
                    rev_btn.click()
                    p.wait_for_timeout(900)

                ret_img = canvas_image(p)
                if model == "Edge":
                    p.screenshot(path=str(AFTER_DIR / "after_circuit_edge_returned.png"))

                mid_diff = mean_pixel_diff(idle_img, mid_img)
                return_diff = mean_pixel_diff(idle_img, ret_img)
                body_end = p.locator("body").inner_text()
                settled_to_zero = bool(re.search(r"\b0(?:\.0)?\s*mph\b", body_end, re.I)) or (
                    drive_btn.get_attribute("aria-pressed") == "false"
                )

                audio_res = p.evaluate("() => window.__fiFinalizeAudioBase64 ? window.__fiFinalizeAudioBase64() : null")
                vol_stats: dict[str, Any] = {"mean_volume_db": None, "max_volume_db": None, "bytes": 0}
                if audio_res and audio_res.get("base64"):
                    webm_bytes = base64.b64decode(audio_res["base64"])
                    vol_stats = measure_webm_volume(webm_bytes, AUDIO_TMP_DIR / f"{idx+1:02d}_{slugify(model)}.webm")

                moved_clearly = mid_diff > 2.2
                returned_cleanly = return_diff < max(3.5, mid_diff * 0.45) and settled_to_zero
                audible_ok = bool(
                    vol_stats["mean_volume_db"] is not None
                    and vol_stats["mean_volume_db"] > -28.0
                    and (audio_res or {}).get("peakMax", 0) > 0.12
                )

                row = {
                    "index": idx + 1,
                    "model": model,
                    "static_scan": model in STATIC_SCAN_MODELS,
                    "load_ms": load_ms,
                    "drive_circuit_enabled": has_drive,
                    "mid_circuit_pixel_diff": mid_diff,
                    "return_origin_pixel_diff": return_diff,
                    "settled_at_origin": settled_to_zero,
                    "circuit_verified": bool(has_drive and moved_clearly and returned_cleanly),
                    "webaudio_peak": round((audio_res or {}).get("peakMax", 0), 4),
                    "webaudio_active_frames": (audio_res or {}).get("activeFrames", 0),
                    "mean_volume_db": vol_stats["mean_volume_db"],
                    "max_volume_db": vol_stats["max_volume_db"],
                    "audible_ok": audible_ok,
                    "console_errors": m_err,
                }
                results["circuit_and_audio_all_23"].append(row)
                print(
                    f"  [{idx+1:02d}/23] {model:<22} load={load_ms:>6.1f}ms | mid_diff={mid_diff:>5.2f} -> ret_diff={return_diff:>4.2f} | "
                    f"mean={vol_stats['mean_volume_db']}dB peak={row['webaudio_peak']}"
                )
                if not row["circuit_verified"]:
                    results["failures"].append(f"Circuit verification failed for {model}: {row}")
                if not row["audible_ok"]:
                    results["failures"].append(f"Audio audibility below threshold for {model}: {row}")
                if m_err:
                    results["failures"].append(f"Runtime errors on {model}: {m_err}")

                p.close()

            ctx_23.close()
            browser.close()

        # Audio summary stats across all 23 vehicles
        means = [r["mean_volume_db"] for r in results["circuit_and_audio_all_23"] if r["mean_volume_db"] is not None]
        peaks = [r["webaudio_peak"] for r in results["circuit_and_audio_all_23"]]
        results["audio_summary"] = {
            "models_measured": len(means),
            "models_audible_passed": sum(1 for r in results["circuit_and_audio_all_23"] if r["audible_ok"]),
            "avg_mean_volume_db": round(sum(means) / len(means), 2) if means else None,
            "min_mean_volume_db": round(min(means), 2) if means else None,
            "max_mean_volume_db": round(max(means), 2) if means else None,
            "avg_webaudio_peak": round(sum(peaks) / len(peaks), 4) if peaks else None,
            "prior_v21_mean_db_range": "-28.5 dB to -40.4 dB (peak ~0.10-0.11)",
        }

    finally:
        stop_servers(be_proc, fe_proc)

    report_path = OUT_DIR / "v22_targeted_report.json"
    report_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"\n[DONE] v2.2 Targeted Verification saved to {report_path}")
    print(f"Summary: loading={results['loading_and_switching']}")
    print(f"Audio summary: {results['audio_summary']}")
    print(f"Failures ({len(results['failures'])}): {results['failures']}")
    if results["failures"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
