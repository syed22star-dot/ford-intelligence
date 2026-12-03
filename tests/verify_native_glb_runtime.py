"""Verify genuine native Ford GLB assets in headless Three.js/WebGL across all 23 bundled models."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
REVIEW_DEMO_DIR = ROOT / "PRODUCT_ACCEPTANCE_REVIEW" / "03-feature-demonstrations"
SHOT_DIR = ROOT / "docs" / "screenshots"

NATIVE_VEHICLES = [
    {"slug": "mustang", "name": "Mustang", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "accepted_luxury_benchmark"},
    {"slug": "focus", "name": "Focus", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "accepted_pbr_reconstructed"},
    {"slug": "c-max", "name": "C-MAX", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "accepted_pbr_reconstructed"},
    {"slug": "galaxy", "name": "Galaxy", "paint_supported": False, "rigged_wheels": False, "lights": False, "acceptance": "accepted_with_disclosures"},
    {"slug": "edge", "name": "Edge", "paint_supported": False, "rigged_wheels": False, "lights": False, "acceptance": "accepted_with_disclosures"},
    {"slug": "ecosport", "name": "EcoSport", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "accepted_pbr_reconstructed"},
    {"slug": "grand-c-max", "name": "Grand C-MAX", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "accepted_pbr_reconstructed"},
    {"slug": "fiesta", "name": "Fiesta", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "kuga", "name": "Kuga", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "ka-plus", "name": "Ka+", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "mondeo", "name": "Mondeo", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "b-max", "name": "B-MAX", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "s-max", "name": "S-MAX", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "ka", "name": "KA", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "puma", "name": "Puma", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "tourneo-custom", "name": "Tourneo Custom", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "grand-tourneo-connect", "name": "Grand Tourneo Connect", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "tourneo-connect", "name": "Tourneo Connect", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "fusion", "name": "Fusion", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "streetka", "name": "Streetka", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "escort", "name": "Escort", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "ranger", "name": "Ranger", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
    {"slug": "transit-tourneo", "name": "Transit Tourneo", "paint_supported": True, "rigged_wheels": True, "lights": True, "acceptance": "stylized_representative_reconstruction"},
]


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


def wait_for_glb_ready(page) -> float:
    t0 = time.perf_counter()
    page.wait_for_function("() => document.body.innerText.includes('Native WebGL GLB')", timeout=45000)
    page.wait_for_selector("canvas", timeout=30000)
    page.wait_for_function(
        "() => !document.body.innerText.includes('Loading native 3D GLB mesh...')",
        timeout=60000,
    )
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    page.wait_for_timeout(2000)
    return round((time.perf_counter() - t0) * 1000, 1)


def main() -> None:
    REVIEW_DEMO_DIR.mkdir(parents=True, exist_ok=True)
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    native_shots_dir = REVIEW_DEMO_DIR / "native-glb-captures"
    native_shots_dir.mkdir(parents=True, exist_ok=True)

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
        "phase": "Native Ford GLB Acquisition & Luxury Showroom Acceptance",
        "verified_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "synthetic_fixtures_used": False,
        "console_errors": [],
        "page_errors": [],
        "models_verified": [],
        "mustang_presets_tested": [],
        "mustang_backdrops_tested": [],
        "mustang_swatches_tested": [],
        "captured_screenshots": [],
    }

    try:
        wait_for_http("http://127.0.0.1:8000/health", 120)
        wait_for_http("http://127.0.0.1:3006/showroom/mustang", 120)

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chromium",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=d3d11",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            vid_tmp = REVIEW_DEMO_DIR / "_tmp_native_vid"
            shutil.rmtree(vid_tmp, ignore_errors=True)
            vid_tmp.mkdir(parents=True, exist_ok=True)
            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(vid_tmp),
                record_video_size={"width": 1280, "height": 720},
            )
            page = context.new_page()
            page.on("pageerror", lambda err: report["page_errors"].append(str(err)))
            page.on(
                "console",
                lambda msg: report["console_errors"].append(msg.text)
                if msg.type == "error"
                else None,
            )

            for item in NATIVE_VEHICLES:
                slug = item["slug"]
                url = f"http://127.0.0.1:3006/showroom/{slug}"
                print(f"VERIFYING NATIVE GLB: {slug}", flush=True)
                try:
                    page.goto(url, wait_until="domcontentloaded", timeout=60000)
                    mount_ms = wait_for_glb_ready(page)
                except Exception as exc:
                    body_snippet = page.locator("body").inner_text()[:500] if page.locator("body").count() else ""
                    raise RuntimeError(
                        f"Native GLB check failed on {slug}: {exc} | console={report['console_errors']} | page={report['page_errors']} | body={body_snippet!r}"
                    ) from exc
                canvas_box = page.locator("canvas").first.bounding_box()
                assert canvas_box and canvas_box["width"] > 300 and canvas_box["height"] > 200, f"Invalid canvas box on {slug}"
                assert page.locator(f"iframe[title*='Ford {item['name']}']").count() == 0

                # Verify single-material scans disable paint buttons vs paintable models enable them
                crimson_btn = page.get_by_label("Select illustrative finish Crimson Red")
                is_disabled = crimson_btn.is_disabled()
                assert is_disabled == (not item["paint_supported"]), (
                    f"Paint disabled mismatch on {slug}: got disabled={is_disabled}, expected paint_supported={item['paint_supported']}"
                )

                # Verify articulated models enable Drive/Steer/Lights while baked scans lock them
                steer_btn = page.get_by_role("button", name="Steer L")
                steer_disabled = steer_btn.is_disabled()
                assert steer_disabled == (not item["rigged_wheels"]), (
                    f"Steer L disabled mismatch on {slug}: got disabled={steer_disabled}, expected rigged_wheels={item['rigged_wheels']}"
                )

                desktop_shot = native_shots_dir / f"native-glb-{slug}-desktop.png"
                page.locator("canvas").first.scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                page.screenshot(path=str(desktop_shot), full_page=False)
                report["captured_screenshots"].append(desktop_shot.name)

                if slug in {"mustang", "focus", "c-max", "ecosport", "fiesta", "kuga", "grand-c-max"}:
                    crimson_btn.click()
                    page.wait_for_timeout(450)
                    paint_shot = native_shots_dir / f"native-glb-{slug}-paint-crimson.png"
                    page.screenshot(path=str(paint_shot), full_page=False)
                    report["captured_screenshots"].append(paint_shot.name)

                    if slug in {"mustang", "ecosport", "fiesta", "kuga", "grand-c-max"}:
                        page.get_by_role("button", name="Drive Forward").click()
                        page.wait_for_timeout(250)
                        page.get_by_role("button", name="Lights").click()
                        page.wait_for_timeout(200)
                        page.get_by_role("button", name="Brakes").click()
                        page.wait_for_timeout(200)
                        page.get_by_role("button", name="Steer L").click()
                        page.wait_for_timeout(300)
                        if slug in {"ecosport", "fiesta", "kuga", "grand-c-max"}:
                            rig_shot = native_shots_dir / f"native-glb-{slug}-rigged-lights.png"
                            page.screenshot(path=str(rig_shot), full_page=False)
                            report["captured_screenshots"].append(rig_shot.name)
                        page.get_by_role("button", name="Drive Forward").click()
                        page.get_by_role("button", name="Steer L").click()
                        page.get_by_role("button", name="Lights").click()
                        page.get_by_role("button", name="Brakes").click()

                    if slug == "grand-c-max":
                        page.get_by_role("button", name="Profile").click()
                        page.wait_for_timeout(700)
                        gcmax_side_shot = native_shots_dir / "native-glb-grand-c-max-profile.png"
                        page.screenshot(path=str(gcmax_side_shot), full_page=False)
                        report["captured_screenshots"].append(gcmax_side_shot.name)
                        page.get_by_role("button", name="3/4 Hero").click()
                        page.wait_for_timeout(400)

                    if slug == "mustang":
                        # Copy hero showcase screenshot to docs/screenshots for desktop showcase set
                        shutil.copy2(desktop_shot, SHOT_DIR / "02b-mustang-native-glb-desktop.png")
                        page.get_by_label("Select illustrative finish Studio Teal").click()
                        page.wait_for_timeout(450)
                        teal_shot = native_shots_dir / "native-glb-mustang-paint-teal.png"
                        page.screenshot(path=str(teal_shot), full_page=False)
                        report["captured_screenshots"].append(teal_shot.name)
                        report["mustang_swatches_tested"] = ["Crimson Red", "Studio Teal"]

                        # Camera presets & angles
                        for label in ["Front", "Profile", "Rear", "Overhead", "3/4 Hero"]:
                            page.get_by_role("button", name=label).click()
                            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                            page.wait_for_timeout(1000)
                            report["mustang_presets_tested"].append(label)
                            if label in {"Front", "Profile", "Rear"}:
                                ang_shot = native_shots_dir / f"native-glb-mustang-{label.lower()}.png"
                                page.screenshot(path=str(ang_shot), full_page=False)
                                report["captured_screenshots"].append(ang_shot.name)

                        # 4 Virtual Environments
                        for bd in ["Carbon Atelier", "White Gallery", "Architectural Showroom", "Outdoor Presentation"]:
                            page.get_by_role("button", name=bd, exact=True).click()
                            page.wait_for_timeout(250)
                            report["mustang_backdrops_tested"].append(bd)

                        # OrbitControls drag + zoom
                        cx = canvas_box["x"] + canvas_box["width"] / 2
                        cy = canvas_box["y"] + canvas_box["height"] / 2
                        page.mouse.move(cx, cy)
                        page.mouse.down()
                        page.mouse.move(cx + 120, cy - 30, steps=10)
                        page.mouse.up()
                        page.mouse.wheel(0, -180)
                        page.wait_for_timeout(350)
                        page.get_by_label("Reset camera angle").click()
                        page.wait_for_timeout(300)

                fps_sample = page.evaluate("""async () => {
                    const deltas = [];
                    let prev = performance.now();
                    for (let i = 0; i < 20; i++) {
                        await new Promise(r => requestAnimationFrame(r));
                        const now = performance.now();
                        deltas.push(now - prev);
                        prev = now;
                    }
                    const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
                    return { avg_frame_ms: Number(avgMs.toFixed(2)), est_fps: Number((1000 / Math.max(1, avgMs)).toFixed(1)) };
                }""")

                report["models_verified"].append({
                    "slug": slug,
                    "model": item["name"],
                    "acceptance_gate": item["acceptance"],
                    "glb_mount_ms": mount_ms,
                    "canvas_box": canvas_box,
                    "paint_customizable": item["paint_supported"],
                    "rigged_wheels": item["rigged_wheels"],
                    "fps_probe": fps_sample,
                })
                page.goto("about:blank")
                page.wait_for_timeout(150)

            video_path = page.video.path() if page.video else None
            context.close()
            if video_path and Path(video_path).exists():
                shutil.move(str(video_path), str(REVIEW_DEMO_DIR / "native-glb-walkthrough.webm"))
            shutil.rmtree(vid_tmp, ignore_errors=True)

            # Mobile viewport check on flagship Mustang
            mob_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            mob_page = mob_ctx.new_page()
            mob_page.on("pageerror", lambda err: report["page_errors"].append(str(err)))
            mob_page.goto("http://127.0.0.1:3006/showroom/mustang", wait_until="domcontentloaded", timeout=60000)
            wait_for_glb_ready(mob_page)
            overflow = mob_page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            assert overflow <= 4, f"Mobile GLB overflow: {overflow}px"
            report["mobile_overflow_px"] = overflow
            mob_shot = native_shots_dir / "native-glb-mustang-mobile.png"
            mob_page.screenshot(path=str(mob_shot), full_page=False)
            report["captured_screenshots"].append(mob_shot.name)
            mob_ctx.close()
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

    assert not report["page_errors"], f"WebGL Page Errors: {report['page_errors']}"
    assert not report["console_errors"], f"WebGL Console Errors: {report['console_errors']}"
    (REVIEW_DEMO_DIR / "native_glb_runtime_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
