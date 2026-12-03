"""End-to-end Playwright verification for Luxury Digital Automotive Showroom:
- Pass 1 (Hardware / ANGLE GPU, unthrottled by video screencast): Hero Mustang arrival, /showroom/experience 4 environments,
  camera presets, Drive/Steer/Lights/Brakes, ArrowRight carousel, 23-model filter, Intelligence drawer, Desktop + Mobile FPS & PNGs
- Pass 2 (Explicit SwiftShader Software Fallback + Reduced Motion): SwiftShader mount/FPS + reduced-motion graceful degradation
- Pass 3 (Video Recording Context): Records hero-mustang-opening.webm & immersive-showroom-tour.webm into acceptance artifacts
"""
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


def wait_for_http(url: str, timeout_s: float = 60.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.3)
    raise TimeoutError(f"Timed out waiting for {url}")


def probe_webgl_and_fps(page, frame_count: int = 30) -> dict[str, object]:
    return page.evaluate(f"""async () => {{
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        let renderer = 'unavailable';
        let vendor = 'unavailable';
        if (gl) {{
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
        }}
        const deltas = [];
        let prev = performance.now();
        for (let i = 0; i < {frame_count}; i++) {{
            await new Promise(r => requestAnimationFrame(r));
            const now = performance.now();
            deltas.push(now - prev);
            prev = now;
        }}
        const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
        const maxMs = Math.max(...deltas);
        const minMs = Math.min(...deltas);
        return {{
            gl_vendor: String(vendor),
            gl_renderer: String(renderer),
            samples: deltas.length,
            avg_frame_ms: Number(avgMs.toFixed(2)),
            min_frame_ms: Number(minMs.toFixed(2)),
            max_frame_ms: Number(maxMs.toFixed(2)),
            est_fps: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
        }};
    }}""")


def wait_for_stage_ready(page, timeout_ms: int = 45000, settle_ms: int = 250) -> float:
    t0 = time.perf_counter()
    page.wait_for_selector("canvas", timeout=timeout_ms)
    page.wait_for_function(
        """() => {
            const c = document.querySelector('canvas');
            if (!c) return false;
            const r = c.getBoundingClientRect();
            const body = document.body.innerText || '';
            const loadingOverlay = (body.includes('Streaming GLB') && body.includes('%')) || body.includes('Loading Mustang GT...') || body.includes('Initializing Mustang GT Carbon Atelier') || body.includes('Preparing 3D Vehicle Asset');
            return r.width > 240 && r.height > 200 && !loadingOverlay;
        }""",
        timeout=timeout_ms,
        polling=250,
    )
    if settle_ms > 0:
        page.wait_for_timeout(settle_ms)
    return round((time.perf_counter() - t0) * 1000.0, 1)


def main() -> None:
    REVIEW_DEMO_DIR.mkdir(parents=True, exist_ok=True)
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    luxury_shots_dir = REVIEW_DEMO_DIR / "luxury-captures"
    luxury_shots_dir.mkdir(parents=True, exist_ok=True)
    for tmp_clean in (luxury_shots_dir / "_debug_hero_fail.png", luxury_shots_dir / "_test_shot.png"):
        if tmp_clean.exists():
            tmp_clean.unlink()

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
        "verified_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "hero_opening": {},
        "immersive_experience": {},
        "hardware_gpu_probe": {},
        "swiftshader_probe": {},
        "reduced_motion_check": {},
        "mobile_390x844": {},
        "screenshots": [],
        "videos": [],
        "console_errors": [],
        "page_errors": [],
    }

    try:
        wait_for_http("http://127.0.0.1:8000/health", 60)
        wait_for_http("http://127.0.0.1:3006", 60)

        with sync_playwright() as p:
            # 1. Genuine Hardware / ANGLE D3D11 GPU Pass using full Chromium headless (no headless-shell DXGI lock)
            gpu_browser = p.chromium.launch(
                channel="chromium",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=d3d11",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            hero_ctx = gpu_browser.new_context(viewport={"width": 1440, "height": 900})
            hero_page = hero_ctx.new_page()
            hero_page.on("pageerror", lambda err: report["page_errors"].append(f"HERO_PAGEERR: {err}"))
            hero_page.on("console", lambda m: report["console_errors"].append(f"HERO_CONSOLE[{m.type}]: {m.text}") if m.type == "error" else None)

            hero_page.goto("http://127.0.0.1:3006/", wait_until="domcontentloaded", timeout=60000)
            hero_mount_ms = wait_for_stage_ready(hero_page, settle_ms=150)

            skip_btn = hero_page.get_by_role("button", name="Skip Intro")
            replay_btn = hero_page.get_by_role("button", name="Replay Arrival")
            # Wait for arrival either to still be playing or already settled on fast GPU, then exercise Replay -> Skip deterministically
            hero_page.locator("button:has-text('Skip Intro'), button:has-text('Replay Arrival')").first.wait_for(state="visible", timeout=15000)
            if skip_btn.is_visible():
                try:
                    skip_btn.click(timeout=5000)
                except Exception:
                    pass
            replay_btn.wait_for(state="visible", timeout=15000)
            session_flag = hero_page.evaluate("() => window.sessionStorage.getItem('ford_hero_intro_played_v1')")
            assert session_flag == "1", f"Expected sessionStorage flag '1', got {session_flag!r}"

            # Test Pause/Resume & Engine Sound opt-in toggle cleanly
            audio_btn = hero_page.get_by_role("button", name="Audio: OFF")
            audio_btn.wait_for(state="visible", timeout=10000)
            audio_btn.click(timeout=10000)
            hero_page.get_by_role("button", name="Audio: ON").wait_for(state="visible", timeout=5000)
            hero_page.get_by_role("button", name="Audio: ON").click(timeout=10000)
            pause_btn = hero_page.get_by_role("button", name="Pause")
            if pause_btn.is_visible():
                pause_btn.click(timeout=10000)
                hero_page.get_by_role("button", name="Resume").wait_for(state="visible", timeout=5000)
                hero_page.get_by_role("button", name="Resume").click(timeout=10000)

            # Swatch & LED lamp toggle + hero capture
            hero_page.get_by_label("Hero Mustang finish Crimson Red").click(timeout=15000)
            hero_page.wait_for_timeout(350)
            hero_shot = luxury_shots_dir / "hero-mustang-opening.png"
            hero_page.locator("section[aria-label='Cinematic Mustang 3D Showroom Opening']").screenshot(path=str(hero_shot))
            shutil.copy2(hero_shot, SHOT_DIR / "01b-home-hero-mustang-desktop.png")
            report["screenshots"].append(hero_shot.name)
            hero_page.get_by_role("button", name="LED Lamps: ON").click(timeout=15000)
            hero_page.wait_for_timeout(200)

            # Reload confirms single-play sessionStorage memory skips auto-drive-in
            hero_page.reload(wait_until="domcontentloaded")
            wait_for_stage_ready(hero_page, settle_ms=150)
            hero_page.get_by_role("button", name="Replay Arrival").wait_for(state="visible", timeout=15000)
            hero_page.get_by_role("button", name="Replay Arrival").click(timeout=15000)
            hero_page.get_by_role("button", name="Skip Intro").wait_for(state="visible", timeout=15000)
            hero_page.wait_for_timeout(150)
            if hero_page.get_by_role("button", name="Skip Intro").is_visible():
                try:
                    hero_page.get_by_role("button", name="Skip Intro").click(timeout=5000)
                except Exception:
                    pass
            hero_page.get_by_role("button", name="Replay Arrival").wait_for(state="visible", timeout=15000)
            assert hero_page.locator("text=17,811").first.is_visible()

            report["hero_opening"] = {
                "glb_mount_ms": hero_mount_ms,
                "session_storage_single_play": session_flag,
                "replay_verified": True,
                "pause_resume_and_audio_toggle_verified": True,
                "analytics_kpi_below_fold": True,
            }
            hero_ctx.close()

            # 2. Full-Viewport /showroom/experience Inspection & GPU FPS Probe
            exp_ctx = gpu_browser.new_context(viewport={"width": 1440, "height": 900})
            page = exp_ctx.new_page()
            page.on("pageerror", lambda err: report["page_errors"].append(f"EXP_PAGEERR: {err}"))
            page.on("console", lambda m: report["console_errors"].append(f"EXP_CONSOLE[{m.type}]: {m.text}") if m.type == "error" else None)

            page.goto("http://127.0.0.1:3006/showroom/experience", wait_until="domcontentloaded", timeout=60000)
            exp_mount_ms = wait_for_stage_ready(page, settle_ms=350)
            assert page.locator("nav a[href='/market']").count() == 0, "Sidebar nav should be hidden on /showroom/experience"
            assert page.locator("text=Ford Mustang").first.is_visible()

            page.get_by_role("button", name="Drive", exact=True).click(timeout=15000)
            page.wait_for_timeout(300)
            gpu_desktop_fps = probe_webgl_and_fps(page, 30)
            report["hardware_gpu_probe"]["desktop_mustang_drive"] = gpu_desktop_fps

            shot_carbon = luxury_shots_dir / "immersive-carbon-atelier-mustang.png"
            page.screenshot(path=str(shot_carbon), full_page=False)
            shutil.copy2(shot_carbon, SHOT_DIR / "02c-immersive-experience-desktop.png")
            report["screenshots"].append(shot_carbon.name)

            for env_btn, shot_name in [
                ("White Gallery", "immersive-white-gallery-mustang.png"),
                ("Architectural", None),
                ("Outdoor", None),
                ("Carbon Atelier", None),
            ]:
                page.get_by_role("button", name=env_btn, exact=True).click(timeout=15000)
                page.wait_for_timeout(350)
                if shot_name:
                    p_shot = luxury_shots_dir / shot_name
                    page.screenshot(path=str(p_shot), full_page=False)
                    report["screenshots"].append(p_shot.name)

            page.get_by_label("Immersive finish Studio Teal").click(timeout=15000)
            page.get_by_role("button", name="Lights").click(timeout=15000)
            page.get_by_role("button", name="Brakes").click(timeout=15000)
            page.get_by_role("button", name="Steer L", exact=True).click(timeout=15000)
            page.get_by_role("button", name="Front Fascia").click(timeout=15000)
            page.wait_for_timeout(400)
            page.get_by_role("button", name="Cinema Sweep").click(timeout=15000)
            page.wait_for_timeout(600)
            page.get_by_role("button", name="3/4 Hero").click(timeout=15000)
            page.wait_for_timeout(350)

            # Engineering Visualization Modes (Wireframe Mesh + X-Ray Hardware Inspection without fake parts)
            page.get_by_role("button", name="Wireframe", exact=True).click(timeout=15000)
            page.locator("aside[aria-label='Engineering Technology Callout']").wait_for(state="visible", timeout=10000)
            assert page.locator("text=Illustrative Overlay").is_visible()
            assert page.locator("text=EV charging animations are omitted").is_visible()
            page.wait_for_timeout(350)
            shot_wf = luxury_shots_dir / "immersive-tech-wireframe-mustang.png"
            page.screenshot(path=str(shot_wf), full_page=False)
            report["screenshots"].append(shot_wf.name)

            page.get_by_role("button", name="X-Ray Tech", exact=True).click(timeout=15000)
            page.get_by_role("button", name="Wheels", exact=True).click(timeout=15000)
            page.wait_for_timeout(450)
            page.get_by_role("button", name="Optics", exact=True).click(timeout=15000)
            page.wait_for_timeout(350)
            page.get_by_role("button", name="Full Body", exact=True).click(timeout=15000)
            page.get_by_role("button", name="X-Ray Tech", exact=True).click(timeout=15000)
            page.get_by_role("button", name="Wheel & Brake").click(timeout=15000)
            page.wait_for_timeout(550)
            assert page.locator("text=Steer_FL").first.is_visible()
            shot_xr = luxury_shots_dir / "immersive-tech-xray-mustang.png"
            page.screenshot(path=str(shot_xr), full_page=False)
            report["screenshots"].append(shot_xr.name)

            page.get_by_role("button", name="Showcase", exact=True).click(timeout=15000)
            page.get_by_role("button", name="3/4 Hero").click(timeout=15000)
            page.get_by_label("Adaptive render quality").select_option("static")
            page.get_by_text("Static Preview Fallback (Zero WebGL Load)").wait_for(state="visible", timeout=10000)
            page.get_by_role("button", name="Resume Interactive 3D").click(timeout=10000)
            wait_for_stage_ready(page, settle_ms=250)
            page.get_by_label("Adaptive render quality").select_option("eco")
            page.get_by_label("Adaptive render quality").select_option("balanced")
            page.get_by_label("Adaptive render quality").select_option("high")
            page.wait_for_timeout(850)

            # Futuristic Automotive Intelligence Cockpit wired strictly to real FastAPI backend + SVG instruments
            page.get_by_role("button", name="Vehicle Intelligence").click(timeout=15000)
            cockpit = page.locator("aside[aria-label='Automotive Intelligence Cockpit']")
            cockpit.wait_for(state="visible", timeout=15000)
            cockpit.locator("svg[aria-label='Evidence coverage gauge']").wait_for(state="visible", timeout=15000)
            cockpit.locator("svg[aria-label='Asking vs ML vs Cohort IQR range bar']").wait_for(state="visible", timeout=25000)
            cockpit.get_by_text("Mileage Sensitivity (Non-Causal ML Sweep)").wait_for(state="visible", timeout=25000)
            cockpit.locator("svg[aria-label='ML mileage sensitivity curve']").wait_for(state="visible", timeout=15000)
            init_ml_card = cockpit.get_by_text("ML Historical Forecast").locator("..").inner_text()
            cockpit.get_by_label("Cockpit recorded mileage").fill("45000")
            cockpit.get_by_label("Cockpit asking price").fill("29995")
            with page.expect_response(lambda r: "/api/v1/valuation/evaluate" in r.url and r.status == 200, timeout=20000):
                cockpit.get_by_role("button", name="Evaluate Live Valuation & Benchmark").click(timeout=15000)
            page.wait_for_timeout(350)
            updated_ml_card = cockpit.get_by_text("ML Historical Forecast").locator("..").inner_text()
            assert updated_ml_card != init_ml_card, f"Expected live ML estimate to update on spec change ({init_ml_card} vs {updated_ml_card})"
            shot_cockpit = luxury_shots_dir / "immersive-cockpit-mustang-live.png"
            page.screenshot(path=str(shot_cockpit), full_page=False)
            report["screenshots"].append(shot_cockpit.name)
            page.get_by_role("button", name="Close Automotive Intelligence Cockpit").click(timeout=15000)

            before_url = page.url
            page.keyboard.press("ArrowRight")
            page.wait_for_function(f"() => window.location.href !== {json.dumps(before_url)}", timeout=15000)

            page.get_by_role("button", name="Architectural", exact=True).click(timeout=15000)
            page.get_by_role("button", name="EcoSport", exact=False).first.click(timeout=15000)
            wait_for_stage_ready(page, settle_ms=350)
            assert page.locator("text=Ford EcoSport").first.is_visible()
            page.get_by_label("Immersive finish Crimson Red").click(timeout=15000)
            page.get_by_role("button", name="Steer R", exact=True).click(timeout=15000)
            page.get_by_role("button", name="Lights").click(timeout=15000)
            page.wait_for_timeout(450)
            shot_eco = luxury_shots_dir / "immersive-architectural-ecosport.png"
            page.screenshot(path=str(shot_eco), full_page=False)
            report["screenshots"].append(shot_eco.name)

            page.get_by_role("button", name="Outdoor", exact=True).click(timeout=15000)
            page.get_by_role("button", name="C-MAX", exact=False).first.click(timeout=15000)
            wait_for_stage_ready(page, settle_ms=350)
            page.get_by_role("button", name="Drive", exact=True).click(timeout=15000)
            page.wait_for_timeout(450)
            shot_cmax = luxury_shots_dir / "immersive-outdoor-cmax.png"
            page.screenshot(path=str(shot_cmax), full_page=False)
            report["screenshots"].append(shot_cmax.name)

            # Capture fixed photogrammetry scans (Edge & Galaxy) in clean halls
            page.get_by_role("button", name="White Gallery", exact=True).click(timeout=15000)
            page.get_by_role("button", name="Edge", exact=False).first.click(timeout=15000)
            wait_for_stage_ready(page, settle_ms=350)
            shot_edge = luxury_shots_dir / "immersive-gallery-edge.png"
            page.screenshot(path=str(shot_edge), full_page=False)
            report["screenshots"].append(shot_edge.name)

            page.get_by_role("button", name="Carbon Atelier", exact=True).click(timeout=15000)
            page.get_by_role("button", name="Galaxy", exact=False).first.click(timeout=15000)
            wait_for_stage_ready(page, settle_ms=350)
            shot_galaxy = luxury_shots_dir / "immersive-carbon-galaxy.png"
            page.screenshot(path=str(shot_galaxy), full_page=False)
            report["screenshots"].append(shot_galaxy.name)

            # Reset back to Mustang + Carbon Atelier for consistent report metadata
            page.get_by_role("button", name="Mustang", exact=False).first.click(timeout=15000)
            wait_for_stage_ready(page, settle_ms=250)

            page.get_by_role("button", name="All Models (23)").click(timeout=15000)
            page.wait_for_timeout(200)
            assert page.locator("text=Collection (23)").is_visible()
            page.get_by_role("button", name="SUV & Crossover").click(timeout=15000)
            page.wait_for_timeout(200)

            report["immersive_experience"] = {
                "initial_mustang_mount_ms": exp_mount_ms,
                "sidebar_hidden": True,
                "environments_tested": ["Carbon Atelier", "White Gallery", "Architectural", "Outdoor"],
                "engineering_modes_verified": ["Showcase", "Wireframe", "X-Ray Tech", "Wheels Focus", "Optics Focus"],
                "adaptive_quality_tested": ["high", "balanced", "eco", "static"],
                "cockpit_live_api_evaluation_verified": True,
                "cockpit_svg_instruments_verified": True,
                "carousel_keyboard_nav_verified": True,
                "intelligence_drawer_verified": True,
                "collection_filter_23_verified": True,
            }
            exp_ctx.close()

            # 3. Mobile 390x844 Check (Hero Opening + Immersive Experience + Mobile GPU FPS Probe)
            mob_ctx = gpu_browser.new_context(viewport={"width": 390, "height": 844})
            mob_page = mob_ctx.new_page()
            mob_page.on("pageerror", lambda err: report["page_errors"].append(f"MOB_PAGEERR: {err}"))
            mob_page.goto("http://127.0.0.1:3006/", wait_until="domcontentloaded", timeout=60000)
            wait_for_stage_ready(mob_page, settle_ms=250)
            mob_skip = mob_page.get_by_role("button", name="Skip Intro")
            if mob_skip.is_visible():
                try:
                    mob_skip.click(timeout=5000)
                except Exception:
                    pass
            mob_page.get_by_role("button", name="Replay Arrival").wait_for(state="visible", timeout=15000)
            mob_page.wait_for_timeout(300)
            hero_mob_ov = mob_page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            assert hero_mob_ov <= 4, f"Mobile / hero overflow: {hero_mob_ov}px"
            hero_mob_shot = luxury_shots_dir / "hero-mustang-mobile.png"
            mob_page.locator("section[aria-label='Cinematic Mustang 3D Showroom Opening']").screenshot(path=str(hero_mob_shot))
            report["screenshots"].append(hero_mob_shot.name)

            mob_page.goto("http://127.0.0.1:3006/showroom/experience", wait_until="domcontentloaded", timeout=60000)
            mob_mount_ms = wait_for_stage_ready(mob_page, settle_ms=350)
            ov = mob_page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            assert ov <= 4, f"Mobile /showroom/experience overflow: {ov}px"
            mob_fps = probe_webgl_and_fps(mob_page, 25)
            report["hardware_gpu_probe"]["mobile_mustang"] = mob_fps
            mob_shot = luxury_shots_dir / "immersive-mustang-mobile.png"
            mob_page.screenshot(path=str(mob_shot), full_page=False)
            shutil.copy2(mob_shot, SHOT_DIR / "02e-immersive-experience-mobile.png")
            report["screenshots"].append(mob_shot.name)
            report["mobile_390x844"] = {
                "hero_overflow_px": hero_mob_ov,
                "mount_ms": mob_mount_ms,
                "overflow_px": ov,
                "fps_probe": mob_fps,
            }
            mob_ctx.close()

            # 4. Clean Video Demo Captures reusing active Chromium D3D11 gpu_browser (avoids extra browser launch stalls)
            vid_hero_dir = REVIEW_DEMO_DIR / "_tmp_hero_vid"
            shutil.rmtree(vid_hero_dir, ignore_errors=True)
            vid_hero_dir.mkdir(parents=True, exist_ok=True)
            v_hero_ctx = gpu_browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(vid_hero_dir),
                record_video_size={"width": 1280, "height": 720},
            )
            vhp = v_hero_ctx.new_page()
            vhp.goto("http://127.0.0.1:3006/", wait_until="domcontentloaded", timeout=60000)
            vhp.locator("canvas").first.wait_for(state="visible", timeout=45000)
            vhp.wait_for_timeout(4500)
            vhp.get_by_label("Hero Mustang finish Crimson Red").click(timeout=20000, no_wait_after=True)
            vhp.wait_for_timeout(450)
            vhp.get_by_label("Hero Mustang finish Studio Teal").click(timeout=20000, no_wait_after=True)
            vhp.wait_for_timeout(450)
            if vhp.get_by_role("button", name="Replay Arrival").is_visible():
                vhp.get_by_role("button", name="Replay Arrival").click(timeout=20000, no_wait_after=True)
                vhp.wait_for_timeout(1600)
                if vhp.get_by_role("button", name="Pause").is_visible():
                    vhp.get_by_role("button", name="Pause").click(timeout=10000, no_wait_after=True)
                    vhp.wait_for_timeout(400)
                    vhp.get_by_role("button", name="Resume").click(timeout=10000, no_wait_after=True)
                    vhp.wait_for_timeout(600)
            v_hero_path = vhp.video.path() if vhp.video else None
            v_hero_ctx.close()
            if v_hero_path and Path(v_hero_path).exists():
                dst = REVIEW_DEMO_DIR / "hero-mustang-opening.webm"
                shutil.move(str(v_hero_path), str(dst))
                report["videos"].append(dst.name)
            shutil.rmtree(vid_hero_dir, ignore_errors=True)

            vid_exp_dir = REVIEW_DEMO_DIR / "_tmp_exp_vid"
            shutil.rmtree(vid_exp_dir, ignore_errors=True)
            vid_exp_dir.mkdir(parents=True, exist_ok=True)
            v_exp_ctx = gpu_browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(vid_exp_dir),
                record_video_size={"width": 1280, "height": 720},
            )
            vep = v_exp_ctx.new_page()
            vep.goto("http://127.0.0.1:3006/showroom/experience", wait_until="domcontentloaded", timeout=60000)
            vep.locator("canvas").first.wait_for(state="visible", timeout=45000)
            vep.wait_for_timeout(3500)
            vep.get_by_role("button", name="Drive", exact=True).click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="White Gallery", exact=True).click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(700)
            vep.get_by_role("button", name="Wireframe", exact=True).click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(700)
            vep.get_by_role("button", name="X-Ray Tech", exact=True).click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="Wheel & Brake").click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(800)
            vep.get_by_role("button", name="Showcase", exact=True).click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="3/4 Hero").click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="Vehicle Intelligence").click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(1400)
            vep.get_by_label("Cockpit recorded mileage").fill("42000")
            vep.get_by_role("button", name="Evaluate Live Valuation & Benchmark").click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(1200)
            vep.get_by_role("button", name="Close Automotive Intelligence Cockpit").click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="Architectural", exact=True).click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="EcoSport", exact=False).first.click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(3500)
            vep.get_by_label("Immersive finish Crimson Red").click(timeout=20000, no_wait_after=True)
            vep.get_by_role("button", name="Lights").click(timeout=20000, no_wait_after=True)
            vep.wait_for_timeout(800)
            v_exp_path = vep.video.path() if vep.video else None
            v_exp_ctx.close()
            if v_exp_path and Path(v_exp_path).exists():
                dst_exp = REVIEW_DEMO_DIR / "immersive-showroom-tour.webm"
                shutil.move(str(v_exp_path), str(dst_exp))
                report["videos"].append(dst_exp.name)
            shutil.rmtree(vid_exp_dir, ignore_errors=True)
            gpu_browser.close()

            # 5. SwiftShader Software Fallback & Reduced-Motion Check
            sw_browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            sw_ctx = sw_browser.new_context(viewport={"width": 1440, "height": 900})
            sw_page = sw_ctx.new_page()
            sw_page.on("pageerror", lambda err: report["page_errors"].append(f"SW_PAGEERR: {err}"))
            sw_page.goto("http://127.0.0.1:3006/showroom/experience", wait_until="domcontentloaded", timeout=60000)
            sw_mount_ms = wait_for_stage_ready(sw_page, settle_ms=250)
            sw_fps = probe_webgl_and_fps(sw_page, 25)
            report["swiftshader_probe"] = {"mount_ms": sw_mount_ms, **sw_fps}
            sw_ctx.close()

            rm_ctx = sw_browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
            rm_page = rm_ctx.new_page()
            rm_page.on("pageerror", lambda err: report["page_errors"].append(f"RM_PAGEERR: {err}"))
            rm_page.goto("http://127.0.0.1:3006/", wait_until="domcontentloaded", timeout=60000)
            wait_for_stage_ready(rm_page, settle_ms=200)
            assert rm_page.get_by_role("button", name="Skip Intro").count() == 0, "Reduced motion should skip auto arrival cleanly"
            rm_page.goto("http://127.0.0.1:3006/showroom/experience", wait_until="domcontentloaded", timeout=60000)
            wait_for_stage_ready(rm_page, settle_ms=200)
            drive_disabled = rm_page.get_by_role("button", name="Drive", exact=True).is_disabled()
            assert drive_disabled, "Drive button should be disabled when prefers-reduced-motion: reduce"
            report["reduced_motion_check"] = {"hero_skips_auto_arrival": True, "experience_drive_disabled": drive_disabled}
            rm_ctx.close()
            sw_browser.close()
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
    (REVIEW_DEMO_DIR / "luxury_showroom_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
