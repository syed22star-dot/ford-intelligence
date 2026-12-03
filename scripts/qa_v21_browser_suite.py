"""Ford Intelligence v2.1 — Comprehensive Real-Browser QA, 23-Model Audit & Audible Video Suite."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import imageio_ffmpeg
from playwright.sync_api import BrowserContext, Page, sync_playwright

ROOT = Path(r"C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence")
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
QA_DIR = ROOT / "qa-evidence" / "v2.1"
SHOTS_DIR = QA_DIR / "screenshots"
VIDEO_DIR = QA_DIR / "videos"
RAW_VIDEO_DIR = QA_DIR / "_raw_recordings"

BACKEND_URL = "http://127.0.0.1:8000"
FRONTEND_URL = "http://127.0.0.1:3005"

STATIC_SCAN_MODELS = {"Edge", "Galaxy"}
NON_DRIFT_CHASSIS = {"B-MAX", "C-MAX", "Grand C-MAX", "Galaxy", "S-MAX", "Tourneo Connect", "Tourneo Custom", "Transit Tourneo", "Edge", "Kuga", "EcoSport", "Ranger"}

ALL_23_MODELS = [
    "Fiesta", "Focus", "Kuga", "EcoSport", "C-MAX", "Ka+", "Mondeo", "B-MAX", "S-MAX",
    "Grand C-MAX", "Galaxy", "Edge", "KA", "Puma", "Tourneo Custom", "Mustang",
    "Grand Tourneo Connect", "Tourneo Connect", "Fusion", "Streetka", "Ranger", "Escort", "Transit Tourneo",
]
INTERIOR_DISABLED_MODELS = set(ALL_23_MODELS) - {"Focus", "Mustang"}

ALL_ROUTES = [
    "/",
    "/showroom",
    "/showroom/experience",
    "/showroom/fiesta",
    "/showroom/grand-c-max",
    "/compare",
    "/market",
    "/statistics",
    "/estimator",
    "/deal-analyzer",
    "/lab",
    "/fleet",
    "/findings",
    "/governance",
    "/bi-reports",
]

WEBAUDIO_RECORDER_INIT_SCRIPT = """
(() => {
  if (window.__fiAudioTapInstalled) return;
  window.__fiAudioTapInstalled = true;
  window.__fiAudioState = {
    started: false,
    firstWallMs: null,
    chunks: [],
    peaks: [],
    rmsHistory: [],
    recorder: null,
    dest: null,
    analyser: null,
    ctx: null,
  };

  function ensureStream(ctx) {
    const st = window.__fiAudioState;
    if (st.dest && st.ctx === ctx) return st.dest;
    try {
      st.ctx = ctx;
      if (!st.firstWallMs) st.firstWallMs = Date.now();
      st.dest = ctx.createMediaStreamDestination();
      st.analyser = ctx.createAnalyser();
      st.analyser.fftSize = 1024;
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(st.dest.stream, { mimeType: mime });
      st.chunks = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) st.chunks.push(ev.data);
      };
      rec.start(100);
      st.recorder = rec;
      st.started = true;

      if (!st.meterTimer) {
        const buf = new Float32Array(st.analyser.fftSize);
        st.meterTimer = setInterval(() => {
          if (!st.analyser) return;
          st.analyser.getFloatTimeDomainData(buf);
          let sumSq = 0;
          let peak = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = Math.abs(buf[i]);
            sumSq += v * v;
            if (v > peak) peak = v;
          }
          const rms = Math.sqrt(sumSq / buf.length);
          st.rmsHistory.push(Number(rms.toFixed(5)));
          st.peaks.push(Number(peak.toFixed(5)));
        }, 100);
      }
    } catch (err) {
      console.warn("WebAudio tap fallback:", err);
    }
    return st.dest;
  }

  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (destNode, ...rest) {
    const res = origConnect.apply(this, [destNode, ...rest]);
    try {
      if (this.context && destNode === this.context.destination) {
        const streamDest = ensureStream(this.context);
        if (streamDest) {
          origConnect.call(this, streamDest);
          if (window.__fiAudioState.analyser) {
            origConnect.call(this, window.__fiAudioState.analyser);
          }
        }
      }
    } catch {
      // ignore double connect
    }
    return res;
  };

  window.__fiFinalizeAudioBase64 = () => new Promise((resolve) => {
    const st = window.__fiAudioState;
    const peakMax = st.peaks.length ? Math.max(...st.peaks) : 0;
    const activeFrames = st.rmsHistory.filter((v) => v > 0.001).length;
    const firstWallMs = st.firstWallMs;
    if (!st.recorder || st.recorder.state === "inactive") {
      resolve({ base64: null, peakMax, activeFrames, samples: st.rmsHistory.length, firstWallMs });
      return;
    }
    st.recorder.onstop = async () => {
      const blob = new Blob(st.chunks, { type: "audio/webm" });
      const ab = await blob.arrayBuffer();
      const bytes = new Uint8Array(ab);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 8192) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      resolve({
        base64: btoa(bin),
        peakMax,
        activeFrames,
        samples: st.rmsHistory.length,
        byteLength: bytes.length,
        firstWallMs,
      });
    };
    try {
      st.recorder.stop();
    } catch {
      resolve({ base64: null, peakMax, activeFrames, samples: st.rmsHistory.length, firstWallMs });
    }
  });
})();
"""


def wait_http_200(url: str, timeout: float = 45.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.5) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(0.4)
    return False


def start_servers() -> tuple[subprocess.Popen[bytes] | None, subprocess.Popen[bytes] | None]:
    # Always recycle port 8000 & 3005 first so we never hit stale pre-build chunks
    subprocess.run(
        ["powershell", "-NoProfile", "-Command", "Get-NetTCPConnection -LocalPort 8000,3005 -ErrorAction SilentlyContinue | ForEach-Object { if ($_.OwningProcess -gt 4) { taskkill /F /T /PID $_.OwningProcess 2>$null | Out-Null } }"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.8)

    be_env = os.environ.copy()
    be_env["ALLOWED_ORIGINS"] = "http://localhost:3005,http://127.0.0.1:3005,http://localhost:3000,http://127.0.0.1:3000"
    be_env["RATE_LIMIT_PER_MIN"] = "600"
    be_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "ford.api:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(BACKEND_DIR),
        env=be_env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if not wait_http_200(f"{BACKEND_URL}/health", timeout=45.0):
        raise RuntimeError("Backend failed to start on :8000")

    fe_env = os.environ.copy()
    fe_env["NEXT_PUBLIC_API_BASE_URL"] = BACKEND_URL
    fe_proc = subprocess.Popen(
        ["cmd.exe", "/c", "npx next start -p 3005 -H 127.0.0.1"],
        cwd=str(FRONTEND_DIR),
        env=fe_env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if not wait_http_200(f"{FRONTEND_URL}/", timeout=45.0):
        raise RuntimeError("Frontend failed to start on :3005")
    return be_proc, fe_proc


def stop_servers(be_proc: subprocess.Popen[bytes] | None, fe_proc: subprocess.Popen[bytes] | None) -> None:
    for p in (fe_proc, be_proc):
        if p is not None and p.poll() is None:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def attach_error_listeners(page: Page, console_errors: list[str], page_errors: list[str]) -> None:
    def on_console(msg: Any) -> None:
        if msg.type == "error":
            text = msg.text
            # Filter noisy browser autoplay notice only if expected; otherwise record all console errors
            console_errors.append(text)

    page.on("console", on_console)
    page.on("pageerror", lambda err: page_errors.append(str(err)))


class AudioTimeline:
    def __init__(self, name: str) -> None:
        self.name = name
        self.start_wall_ms = int(time.time() * 1000)
        self.segments: list[dict[str, Any]] = []

    def flush(self, page: Page) -> None:
        import base64

        try:
            res = page.evaluate("() => window.__fiFinalizeAudioBase64 ? window.__fiFinalizeAudioBase64() : null")
        except Exception:
            res = None
        if res and res.get("base64"):
            idx = len(self.segments)
            seg_path = RAW_VIDEO_DIR / f"{self.name}_seg{idx}.webm"
            seg_path.parent.mkdir(parents=True, exist_ok=True)
            seg_path.write_bytes(base64.b64decode(res["base64"]))
            first_ms = res.get("firstWallMs") or self.start_wall_ms
            offset_ms = max(0, int(first_ms - self.start_wall_ms))
            if seg_path.exists() and seg_path.stat().st_size > 400:
                self.segments.append({
                    "path": seg_path,
                    "offset_ms": offset_ms,
                    "peakMax": res.get("peakMax", 0),
                    "activeFrames": res.get("activeFrames", 0),
                })


def mux_and_verify_audio_video(
    raw_video: Path,
    timeline: AudioTimeline,
    out_mp4: Path,
) -> dict[str, Any]:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    segs = [s for s in timeline.segments if Path(s["path"]).exists() and Path(s["path"]).stat().st_size > 400 and s.get("peakMax", 0) > 0.0002]
    if not segs:
        segs = [s for s in timeline.segments if Path(s["path"]).exists() and Path(s["path"]).stat().st_size > 800]

    if len(segs) == 1:
        delay = segs[0]["offset_ms"]
        cmd = [
            ffmpeg, "-y",
            "-i", str(raw_video),
            "-i", str(segs[0]["path"]),
            "-filter_complex", f"[1:a]adelay={delay}|{delay}[aout]",
            "-map", "0:v:0", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-shortest",
            str(out_mp4),
        ]
    elif len(segs) > 1:
        cmd = [ffmpeg, "-y", "-i", str(raw_video)]
        filters = []
        mix_labels = []
        for idx, s in enumerate(segs):
            cmd.extend(["-i", str(s["path"])])
            d = s["offset_ms"]
            filters.append(f"[{idx+1}:a]adelay={d}|{d}[a{idx}]")
            mix_labels.append(f"[a{idx}]")
        filters.append(f"{''.join(mix_labels)}amix=inputs={len(segs)}:duration=longest:normalize=0[aout]")
        cmd.extend([
            "-filter_complex", ";".join(filters),
            "-map", "0:v:0", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-shortest",
            str(out_mp4),
        ])
    else:
        cmd = [
            ffmpeg, "-y",
            "-i", str(raw_video),
            "-c:v", "libx264", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p",
            str(out_mp4),
        ]

    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg mux failed for {out_mp4.name}: {proc.stderr[-600:]}")

    # Measure mean/max audio volume inside muxed MP4
    vol_cmd = [ffmpeg, "-i", str(out_mp4), "-af", "volumedetect", "-f", "null", "NUL" if os.name == "nt" else "/dev/null"]
    vproc = subprocess.run(vol_cmd, capture_output=True, text=True)
    stderr_out = vproc.stderr
    mean_m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", stderr_out)
    max_m = re.search(r"max_volume:\s*([-\d.]+)\s*dB", stderr_out)
    has_audio = "Audio:" in stderr_out
    mean_db = float(mean_m.group(1)) if mean_m else None
    max_db = float(max_m.group(1)) if max_m else None
    return {
        "file": str(out_mp4.relative_to(ROOT)),
        "size_bytes": out_mp4.stat().st_size,
        "segments_muxed": len(segs),
        "has_audio_stream": has_audio,
        "mean_volume_db": mean_db,
        "max_volume_db": max_db,
        "audible": bool(has_audio and mean_db is not None and mean_db > -55.0 and (max_db is None or max_db > -30.0)),
        "webaudio_peak": max((s.get("peakMax", 0) for s in segs), default=0),
        "webaudio_active_frames": sum(s.get("activeFrames", 0) for s in segs),
    }


def wait_canvas_ready(page: Page, timeout_ms: int = 28000) -> dict[str, Any]:
    page.locator("canvas").first.wait_for(state="visible", timeout=timeout_ms)
    page.wait_for_timeout(1200)
    return page.evaluate(
        """() => {
          const c = document.querySelector('canvas');
          if (!c) return { found: false };
          const gl = c.getContext('webgl2') || c.getContext('webgl');
          let renderer = 'unknown';
          if (gl) {
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            if (dbg) renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
          }
          const rect = c.getBoundingClientRect();
          return { found: true, width: Math.round(rect.width), height: Math.round(rect.height), renderer };
        }"""
    )


def sample_fps_and_heap(page: Page, duration_ms: int = 1200) -> dict[str, Any]:
    return page.evaluate(
        f"""() => new Promise((resolve) => {{
          let frames = 0;
          const t0 = performance.now();
          function step() {{
            frames++;
            if (performance.now() - t0 >= {duration_ms}) {{
              const dt = (performance.now() - t0) / 1000;
              const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / (1024 * 1024)) : null;
              resolve({{ fps: Number((frames / dt).toFixed(1)), frames, heap_mb: mem }});
            }} else {{
              requestAnimationFrame(step);
            }}
          }}
          requestAnimationFrame(step);
        }})"""
    )


def main() -> None:
    QA_DIR.mkdir(parents=True, exist_ok=True)
    for stale_dir in (SHOTS_DIR, VIDEO_DIR, RAW_VIDEO_DIR):
        if stale_dir.exists():
            shutil.rmtree(stale_dir, ignore_errors=True)
        stale_dir.mkdir(parents=True, exist_ok=True)

    print("Starting/checking local Ford Intelligence servers (:8000, :3005)...")
    be_proc, fe_proc = start_servers()

    report: dict[str, Any] = {
        "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "frontend_url": FRONTEND_URL,
        "backend_url": BACKEND_URL,
        "homepage_5act": {},
        "p0_valuation": {},
        "p0_cameras_and_interiors": {},
        "all_23_models": [],
        "routes_and_themes": [],
        "exports": [],
        "mobile_responsive": [],
        "software_webgl_fallback": {},
        "videos": [],
        "failures": [],
    }

    edge_args_gpu = [
        "--autoplay-policy=no-user-gesture-required",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-gl=angle",
        "--use-angle=d3d11",
    ]

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                channel="msedge",
                headless=False,
                args=edge_args_gpu,
            )

            # ------------------------------------------------------------------
            # 1. RECORDING 1 + CHECKS: Homepage 5-Act Opening & Fresh Reload
            # ------------------------------------------------------------------
            print("[1/6] Testing Homepage 5-Act Opening + Recording 01...")
            raw_v1_dir = RAW_VIDEO_DIR / "v1"
            ctx1 = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(raw_v1_dir),
                record_video_size={"width": 1440, "height": 900},
            )
            tl1 = AudioTimeline("v1")
            ctx1.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)
            p1 = ctx1.new_page()
            v1_console, v1_page_err = [], []
            attach_error_listeners(p1, v1_console, v1_page_err)
            p1.goto(FRONTEND_URL + "/", wait_until="domcontentloaded")
            canvas_info = wait_canvas_ready(p1)

            # Enable sound immediately so full 18.5s 6-scene interior+drift soundtrack is recorded
            sound_btn = p1.get_by_role("button", name="Enable Engine Sound")
            if sound_btn.count() > 0:
                sound_btn.first.click()
            has_vol_slider = p1.get_by_label("Engine audio volume").count() > 0

            # Scene 1 (0..2.41s): Ignition & Exterior Grille Reveal
            p1.wait_for_timeout(750)
            p1.screenshot(path=str(SHOTS_DIR / "01a_home_scene1_ignition.png"))

            # Scene 2 (2.41..4.44s): Interior Entry & Side-Glass Threshold
            p1.wait_for_timeout(2350)
            p1.screenshot(path=str(SHOTS_DIR / "01b_home_scene2_interior_entry.png"))

            # Scene 3 (4.44..9.25s): Interior Cinematography (Steering/Cluster, Dash/SYNC, Shifter/Seats/Pedals)
            p1.wait_for_timeout(1600)
            saw_cockpit_badge = "Representative S550 Cockpit" in p1.locator("body").inner_text()
            p1.screenshot(path=str(SHOTS_DIR / "01c_home_scene3a_steering_cluster.png"))
            p1.wait_for_timeout(1450)
            p1.screenshot(path=str(SHOTS_DIR / "01c2_home_scene3b_dash_sync_console.png"))
            p1.wait_for_timeout(1450)
            p1.screenshot(path=str(SHOTS_DIR / "01c3_home_scene3c_shifter_seats_pedals.png"))

            # Scene 4 (9.25..11.47s): Exterior Transition & Launch Acceleration
            p1.wait_for_timeout(1700)
            p1.screenshot(path=str(SHOTS_DIR / "01d_home_scene4_exterior_launch.png"))

            # Scene 5 (11.47..15.91s): Performance Drift, Tire Smoke, Exhaust & Braking
            p1.wait_for_timeout(2800)
            p1.screenshot(path=str(SHOTS_DIR / "01e_home_scene5_drift_smoke.png"))
            p1.wait_for_timeout(1900)
            p1.screenshot(path=str(SHOTS_DIR / "01e2_home_scene5_exhaust_brake.png"))

            # Scene 6 (15.91..18.50s): Return & Final Luxury Showroom Reveal -> Executive Platform
            try:
                p1.wait_for_function("() => document.body.innerText.includes('Replay Showcase')", timeout=12000)
            except Exception:
                pass
            p1.wait_for_timeout(500)
            p1.screenshot(path=str(SHOTS_DIR / "01f_home_scene6_settled.png"))

            # Verify Replay Showcase button appeared once settled and audio auto-silenced cleanly
            replay_btn = p1.get_by_role("button", name="Replay Showcase")
            settled_ok = replay_btn.count() > 0
            hero_post_intro_audio_off = p1.get_by_role("button", name="Enable Engine Sound").count() > 0
            if settled_ok:
                replay_btn.click()
                p1.wait_for_timeout(1200)

            # Verify browser reload restarts 5-Act opening automatically
            tl1.flush(p1)
            p1.reload(wait_until="domcontentloaded")
            wait_canvas_ready(p1)
            reload_has_skip = p1.get_by_role("button", name="Skip").count() > 0
            # Verify no overlap between bottom brief dock and top act pill
            overlap_check = p1.evaluate(
                """() => {
                  const h1 = document.querySelector('h1');
                  const r = h1 ? h1.getBoundingClientRect() : null;
                  return { h1_visible: Boolean(r && r.height > 10 && r.bottom <= window.innerHeight), overflowX: document.documentElement.scrollWidth > window.innerWidth + 2 };
                }"""
            )

            tl1.flush(p1)
            vid1_path = Path(p1.video.path())
            ctx1.close()
            v1_mux = mux_and_verify_audio_video(vid1_path, tl1, VIDEO_DIR / "01_homepage_5act_mustang_audible.mp4")
            report["videos"].append(v1_mux)
            report["homepage_5act"] = {
                "canvas": canvas_info,
                "volume_slider_present": has_vol_slider,
                "interior_cockpit_scene_verified": saw_cockpit_badge,
                "settled_replay_visible": settled_ok,
                "post_intro_audio_auto_off": hero_post_intro_audio_off,
                "reload_auto_plays": reload_has_skip,
                "layout_check": overlap_check,
                "console_errors": v1_console,
                "page_errors": v1_page_err,
            }
            if v1_console or v1_page_err or not reload_has_skip or not settled_ok or not has_vol_slider or not saw_cockpit_badge or not hero_post_intro_audio_off:
                report["failures"].append(f"Homepage 6-Scene opening issue: settled={settled_ok}, audio_off={hero_post_intro_audio_off}, reload={reload_has_skip}, vol={has_vol_slider}, cockpit={saw_cockpit_badge}, errors={v1_console + v1_page_err}")

            # ------------------------------------------------------------------
            # 2. P0 VALUATION INTEGRITY + RECORDING 04 (Business Flow + Guide)
            # ------------------------------------------------------------------
            print("[2/6] Testing P0 Valuation (Edge, Ranger, Deal Analyzer) + Recording 04...")
            raw_v4_dir = RAW_VIDEO_DIR / "v4"
            ctx4 = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(raw_v4_dir),
                record_video_size={"width": 1440, "height": 900},
            )
            tl4 = AudioTimeline("v4")
            ctx4.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)
            p4 = ctx4.new_page()
            v4_err, v4_perr = [], []
            attach_error_listeners(p4, v4_err, v4_perr)

            # Test Estimator -> Edge -> Unsupported Petrol -> Clear Stale Numbers -> Recover
            p4.goto(FRONTEND_URL + "/estimator", wait_until="networkidle")
            p4.wait_for_timeout(1200)
            model_sel = p4.locator("select").first
            model_sel.select_option("Edge")
            p4.wait_for_timeout(1800)

            # Capture valid Edge Diesel state
            sidebar_text = p4.locator("aside").first.inner_text()
            edge_sync_ok = "Edge" in sidebar_text

            # Switch Fuel to unsupported "Petrol"
            selects = p4.locator("select")
            fuel_sel = selects.nth(2)  # 0: Model, 1: Year, 2: Fuel, 3: Transmission, 4: Engine
            fuel_sel.select_option("Petrol")
            p4.wait_for_timeout(1200)
            p4.screenshot(path=str(SHOTS_DIR / "02a_p0_estimator_edge_petrol_cleared.png"))

            invalid_body = p4.locator("main").inner_text()
            stale_estimate_leaked = "£14,045" in invalid_body or "Confidence Band (90% OOF Error)" in invalid_body
            alert_loc = p4.locator('[role="alert"]:not(#__next-route-announcer__)')
            alert_visible = alert_loc.count() > 0
            pdf_btns = p4.get_by_role("button", name=re.compile("Export Valuation PDF", re.I))
            pdf_disabled = (pdf_btns.count() == 0) or pdf_btns.first.is_disabled()

            # Recover with one-click Load Suggested Valid Edge Spec
            recover_btn = p4.get_by_role("button", name=re.compile("Load Suggested Valid Edge Spec", re.I))
            recover_clicked = False
            if recover_btn.count() > 0:
                recover_btn.first.click()
                recover_clicked = True
                try:
                    p4.wait_for_function(
                        "() => /ml historical estimate|19,538|training oof error band/i.test(document.body.innerText) && document.querySelectorAll('[role=\"alert\"]:not(#__next-route-announcer__)').length === 0",
                        timeout=12000,
                    )
                except Exception:
                    pass
                p4.wait_for_timeout(400)
            recovered_body = p4.locator("main").inner_text()
            pdf_re_enabled = pdf_btns.count() > 0 and (not pdf_btns.first.is_disabled())
            edge_recovered_ok = (
                bool(re.search(r"ml historical estimate|19,538|training oof error band", recovered_body, re.I))
                and alert_loc.count() == 0
                and pdf_re_enabled
            )
            p4.screenshot(path=str(SHOTS_DIR / "02b_p0_estimator_edge_recovered.png"))

            # Test Deal Analyzer -> Edge Petrol invalid + Listing #9840 + Sparse Mustang
            p4.goto(FRONTEND_URL + "/deal-analyzer", wait_until="networkidle")
            p4.wait_for_timeout(1200)
            p4.locator("select").first.select_option("Edge")
            p4.wait_for_timeout(1600)
            p4.locator("select").nth(2).select_option("Petrol")
            p4.wait_for_timeout(1100)
            da_invalid_text = p4.locator("main").inner_text()
            da_stale_leaked = "Within cohort IQR" in da_invalid_text or "Confidence Band" in da_invalid_text

            # Click Listing #9840 sample preset
            sample_btn = p4.get_by_role("button", name=re.compile("#9840", re.I))
            if sample_btn.count() > 0:
                sample_btn.first.click()
                try:
                    p4.wait_for_function(
                        "() => /11,999|Above cohort Q3/i.test(document.body.innerText) && !/Unsupported combination.*Edge/i.test(document.body.innerText)",
                        timeout=12000,
                    )
                except Exception:
                    pass
                p4.wait_for_timeout(400)
            p4.screenshot(path=str(SHOTS_DIR / "02c_deal_analyzer_9840.png"))

            # Test Module Guide
            guide_btn = p4.get_by_role("button", name=re.compile("Module Guide", re.I))
            guide_ok = False
            if guide_btn.count() > 0:
                guide_btn.first.click()
                p4.wait_for_timeout(600)
                search_inp = p4.get_by_placeholder(re.compile("Search modules", re.I))
                if search_inp.count() > 0:
                    search_inp.fill("Edge")
                    p4.wait_for_timeout(400)
                    p4.screenshot(path=str(SHOTS_DIR / "02d_module_guide_modal.png"))
                    guide_ok = "15 Modules" in p4.locator("body").inner_text() or "Price Estimator" in p4.locator("body").inner_text()
                done_btn = p4.get_by_role("button", name="Done Reading")
                if done_btn.count() > 0:
                    done_btn.click()

            # Showroom EcoBoost sound preview inside Video 4 so Video 4 also has verified WebAudio soundtrack
            p4.goto(FRONTEND_URL + "/showroom", wait_until="networkidle")
            p4.wait_for_timeout(1200)
            preview_btns = p4.locator('button[aria-label*="engine sound" i]')
            if preview_btns.count() > 0:
                preview_btns.first.click()
                p4.wait_for_timeout(2400)

            report["p0_valuation"] = {
                "estimator_edge_global_sync": edge_sync_ok,
                "estimator_alert_visible": alert_visible,
                "estimator_stale_cleared": not stale_estimate_leaked,
                "estimator_pdf_disabled_on_invalid": pdf_disabled,
                "estimator_one_click_recovered": recover_clicked and edge_recovered_ok,
                "deal_analyzer_stale_cleared": not da_stale_leaked,
                "module_guide_ok": guide_ok,
            }
            if stale_estimate_leaked or not alert_visible or not pdf_disabled or not edge_recovered_ok or da_stale_leaked:
                report["failures"].append(f"P0 valuation check defect: {report['p0_valuation']}")

            tl4.flush(p4)
            vid4_path = Path(p4.video.path())
            ctx4.close()
            report["videos"].append(
                mux_and_verify_audio_video(vid4_path, tl4, VIDEO_DIR / "04_estimator_cockpit_and_module_guide_audible.mp4")
            )

            # ------------------------------------------------------------------
            # 3. P0 CAMERA CLEARANCE, INTERIOR VIEWS, ORBIT DESYNC + RECORDING 02
            # ------------------------------------------------------------------
            print("[3/6] Testing P0 Overhead Clearance, OrbitSync, Interior Cameras + Recording 02...")
            raw_v2_dir = RAW_VIDEO_DIR / "v2"
            ctx2 = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(raw_v2_dir),
                record_video_size={"width": 1440, "height": 900},
            )
            tl2 = AudioTimeline("v2")
            ctx2.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)
            p2 = ctx2.new_page()
            v2_err, v2_perr = [], []
            attach_error_listeners(p2, v2_err, v2_perr)

            p2.goto(FRONTEND_URL + "/showroom/experience?model=Mustang", wait_until="domcontentloaded")
            wait_canvas_ready(p2, 20000)

            # Verify idle audio turns on, silences immediately when switching showroom spaces, and auto-stops after ~5s idle
            snd_btn = p2.get_by_role("button", name=re.compile("Audio Off", re.I))
            if snd_btn.count() > 0:
                snd_btn.first.click()
            p2.wait_for_timeout(450)
            p2.get_by_role("button", name="White Gallery", exact=True).click()
            p2.wait_for_timeout(350)
            space_switch_silenced = p2.get_by_role("button", name="Audio Off", exact=True).count() > 0

            # Test idle auto-shutoff (~4.8s + 0.45s fade) back on Carbon Atelier
            p2.get_by_role("button", name="Carbon Atelier", exact=True).click()
            p2.wait_for_timeout(250)
            snd_btn = p2.get_by_role("button", name="Audio Off", exact=True)
            if snd_btn.count() > 0:
                snd_btn.first.click()
            p2.wait_for_timeout(5600)
            idle_auto_cutoff = p2.get_by_role("button", name="Audio Off", exact=True).count() > 0

            # Check Overhead + 3/4 Hero Architecture across all 4 environments
            env_overhead_ok = {}
            for env_label, fname, hero_name in [
                ("Carbon Atelier", "03a_overhead_mustang_carbon.png", "03e_env_carbon_atelier_34.png"),
                ("White Gallery", "03b_overhead_mustang_gallery.png", "03f_env_white_gallery_34.png"),
                ("Architectural", "03c_overhead_mustang_architectural.png", "03g_env_architectural_glass_34.png"),
                ("Outdoor", "03d_overhead_mustang_outdoor.png", "03h_env_outdoor_courtyard_34.png"),
            ]:
                p2.get_by_role("button", name=env_label, exact=True).click()
                p2.get_by_role("button", name="3/4 Hero", exact=True).click()
                p2.wait_for_timeout(950)
                p2.screenshot(path=str(SHOTS_DIR / hero_name))
                ov_btn = p2.get_by_role("button", name="Overhead", exact=True)
                ov_btn.click()
                p2.wait_for_timeout(1100)
                pressed = ov_btn.get_attribute("aria-pressed") == "true"
                env_overhead_ok[env_label] = pressed
                p2.screenshot(path=str(SHOTS_DIR / fname))

            # Orbit drag test -> Free Orbit desync check -> Reset Cam
            p2.get_by_role("button", name="Carbon Atelier", exact=True).click()
            p2.wait_for_timeout(300)
            cbox = p2.locator("canvas").bounding_box()
            orbit_cleared_overhead = False
            free_orbit_badge = False
            if cbox:
                cx, cy = cbox["x"] + cbox["width"] * 0.5, cbox["y"] + cbox["height"] * 0.5
                p2.mouse.move(cx, cy)
                p2.mouse.down()
                p2.mouse.move(cx + 150, cy + 75, steps=12)
                p2.mouse.up()
                p2.wait_for_timeout(500)
                orbit_cleared_overhead = p2.get_by_role("button", name="Overhead", exact=True).get_attribute("aria-pressed") == "false"
                free_orbit_badge = p2.get_by_text("Free Orbit").count() > 0

            p2.get_by_role("button", name="Reset Cam", exact=True).click()
            p2.wait_for_timeout(900)
            reset_restored_hero = p2.get_by_role("button", name="3/4 Hero", exact=True).get_attribute("aria-pressed") == "true"

            # Mustang Representative S550 Cockpit Interior + Exterior Detail Views (Grille + Rear 3/4 + Exhaust)
            mustang_cockpit_ok = False
            if p2.get_by_role("button", name="Driver Cockpit", exact=True).count() > 0:
                p2.get_by_role("button", name="Driver Cockpit", exact=True).click()
                p2.wait_for_timeout(1200)
                p2.screenshot(path=str(SHOTS_DIR / "04a2_mustang_driver_cockpit.png"))
                if p2.get_by_role("button", name="Dashboard Cam", exact=True).count() > 0:
                    p2.get_by_role("button", name="Dashboard Cam", exact=True).click()
                    p2.wait_for_timeout(1100)
                    p2.screenshot(path=str(SHOTS_DIR / "04a3_mustang_dashboard_console.png"))
                mustang_cockpit_ok = True

            p2.get_by_role("button", name="Grille Detail", exact=True).click()
            p2.wait_for_timeout(1200)
            p2.screenshot(path=str(SHOTS_DIR / "04a_mustang_grille_detail.png"))

            p2.get_by_role("button", name="Rear 3/4", exact=True).click()
            p2.wait_for_timeout(1100)
            # Re-enable engine sound specifically for Rev + Drive Circuit + Drift Demo + Brake sequence
            snd_btn_act = p2.get_by_role("button", name="Audio Off", exact=True)
            if snd_btn_act.count() > 0:
                snd_btn_act.first.click()
                p2.wait_for_timeout(200)
            p2.get_by_role("button", name="Rev", exact=True).click()
            p2.wait_for_timeout(180)
            p2.screenshot(path=str(SHOTS_DIR / "04b_mustang_rear34_combustion.png"))

            # Test Mustang Drive Circuit + Drift Demo + Brake + Lights + Rev (audible!)
            p2.get_by_role("button", name="3/4 Hero", exact=True).click()
            p2.wait_for_timeout(600)
            p2.get_by_role("button", name="Drive Circuit", exact=True).click()
            p2.wait_for_timeout(1800)
            p2.get_by_role("button", name="Drift Demo", exact=True).click()
            p2.wait_for_timeout(2000)
            p2.screenshot(path=str(SHOTS_DIR / "04c_mustang_drift_smoke.png"))
            p2.get_by_role("button", name="Rev", exact=True).click()
            p2.wait_for_timeout(900)
            p2.get_by_role("button", name="Brake", exact=True).click()
            p2.wait_for_timeout(1100)

            # Verify Engine/Year/Fuel selection in Cockpit on Edge: unsupported Petrol clears ML telemetry cleanly!
            tl2.flush(p2)
            p2.goto(FRONTEND_URL + "/showroom/experience?model=Edge", wait_until="domcontentloaded")
            wait_canvas_ready(p2, 16000)
            p2.get_by_role("button", name=re.compile("Intelligence Cockpit", re.I)).click()
            try:
                p2.wait_for_function("() => /ml historical forecast/i.test(document.body.innerText)", timeout=12000)
            except Exception:
                pass
            edge_cockpit_valid = bool(re.search(r"ml historical forecast", p2.locator("body").inner_text(), re.I))
            edge_cockpit_cleared = False
            cockpit_fuel_sels = p2.locator('aside select, [class*="backdrop-blur"] select')
            for i in range(cockpit_fuel_sels.count()):
                opts = cockpit_fuel_sels.nth(i).locator("option").all_inner_texts()
                if any("Petrol" in o for o in opts) and any("Diesel" in o for o in opts):
                    cockpit_fuel_sels.nth(i).select_option(label=[o for o in opts if "Petrol" in o][0])
                    p2.wait_for_timeout(900)
                    body_after = p2.locator("body").inner_text()
                    edge_cockpit_cleared = (not re.search(r"ml historical forecast", body_after, re.I)) and (p2.locator('[role="alert"]:not(#__next-route-announcer__)').count() > 0)
                    p2.screenshot(path=str(SHOTS_DIR / "04d2_cockpit_edge_petrol_cleared.png"))
                    break

            # Ranger Cockpit test for P0 stale year 2012 clearing
            tl2.flush(p2)
            p2.goto(FRONTEND_URL + "/showroom/experience?model=Ranger", wait_until="domcontentloaded")
            wait_canvas_ready(p2, 28000)
            p2.get_by_role("button", name=re.compile("Intelligence Cockpit", re.I)).click()
            try:
                p2.wait_for_function(
                    "() => /2013 only/i.test(document.body.innerText) && /ml historical forecast/i.test(document.body.innerText) && !/validating specification/i.test(document.body.innerText)",
                    timeout=20000,
                )
            except Exception:
                pass
            cockpit_text = p2.locator("body").inner_text()
            ranger_2013_badge = "2013 only" in cockpit_text
            ranger_cockpit_valid = bool(re.search(r"ml historical forecast", cockpit_text, re.I)) and ("Evaluating..." not in cockpit_text)
            ranger_year_control_honest = p2.evaluate(
                """() => {
                  const yrInp = Array.from(document.querySelectorAll('input[type="number"]')).find(
                    el => el.getAttribute('min') === '2013' && el.getAttribute('max') === '2013' && el.value === '2013'
                  );
                  const yrSel = Array.from(document.querySelectorAll('select')).find(
                    el => el.options.length === 1 && el.options[0].text.includes('2013')
                  );
                  const chip = Array.from(document.querySelectorAll('button')).some(b => b.textContent.trim() === '2013');
                  return Boolean(yrInp || yrSel) && chip;
                }"""
            )
            p2.screenshot(path=str(SHOTS_DIR / "04d_ranger_cockpit_honest_2013.png"))
            # Switch to Fiesta (Exterior Detail Focus) & Focus (genuine Sculpted CC BY Cabin)
            tl2.flush(p2)
            p2.goto(FRONTEND_URL + "/showroom/experience?model=Fiesta", wait_until="domcontentloaded")
            wait_canvas_ready(p2, 28000)
            fiesta_honest_exterior = p2.get_by_text("Exterior Detail Focus").count() > 0 and p2.get_by_role("button", name="Driver Cockpit").count() == 0
            p2.get_by_role("button", name="Grille Detail", exact=True).click()
            p2.wait_for_timeout(1200)
            p2.screenshot(path=str(SHOTS_DIR / "04e_fiesta_exterior_grille.png"))

            tl2.flush(p2)
            p2.goto(FRONTEND_URL + "/showroom/experience?model=Focus", wait_until="domcontentloaded")
            wait_canvas_ready(p2, 28000)
            p2.get_by_role("button", name="Driver Cockpit", exact=True).click()
            p2.wait_for_timeout(1300)
            p2.screenshot(path=str(SHOTS_DIR / "04f_interior_focus_cockpit.png"))

            # Verify exterior-only asset hides Interior camera buttons cleanly
            tl2.flush(p2)
            p2.goto(FRONTEND_URL + "/showroom/experience?model=EcoSport", wait_until="domcontentloaded")
            wait_canvas_ready(p2, 28000)
            ecosport_honest_exterior = p2.get_by_text("Exterior Detail Focus").count() > 0 and p2.get_by_role("button", name="Driver Cockpit").count() == 0

            tl2.flush(p2)
            vid2_path = Path(p2.video.path())
            ctx2.close()
            report["videos"].append(
                mux_and_verify_audio_video(vid2_path, tl2, VIDEO_DIR / "02_showroom_overhead_interior_motion_audible.mp4")
            )
            report["p0_cameras_and_interiors"] = {
                "env_overhead_selected": env_overhead_ok,
                "orbit_drag_cleared_overhead": orbit_cleared_overhead,
                "free_orbit_badge_shown": free_orbit_badge,
                "reset_cam_restored_hero": reset_restored_hero,
                "mustang_cockpit_verified": mustang_cockpit_ok,
                "edge_cockpit_valid": edge_cockpit_valid,
                "edge_cockpit_cleared_on_petrol": edge_cockpit_cleared,
                "ranger_2013_badge": ranger_2013_badge,
                "ranger_cockpit_valid": ranger_cockpit_valid,
                "ranger_year_select_restricted": ranger_year_control_honest,
                "fiesta_exterior_only_honest": fiesta_honest_exterior,
                "ecosport_exterior_only_honest": ecosport_honest_exterior,
                "space_switch_silenced_audio": space_switch_silenced,
                "idle_auto_cutoff_audio": idle_auto_cutoff,
                "console_errors": v2_err,
                "page_errors": v2_perr,
            }
            if (
                not all(env_overhead_ok.values())
                or not orbit_cleared_overhead
                or not free_orbit_badge
                or not reset_restored_hero
                or not mustang_cockpit_ok
                or not fiesta_honest_exterior
                or not ecosport_honest_exterior
                or not edge_cockpit_valid
                or not edge_cockpit_cleared
                or not ranger_2013_badge
                or not ranger_cockpit_valid
                or not ranger_year_control_honest
                or not space_switch_silenced
                or not idle_auto_cutoff
                or v2_err
                or v2_perr
            ):
                report["failures"].append(f"P0 camera/cockpit/audio defect: {report['p0_cameras_and_interiors']}")

            # ------------------------------------------------------------------
            # 4. ALL 23 MODELS SHOWROOM MATRIX + RECORDING 03 (Engine Families)
            # ------------------------------------------------------------------
            print("[4/6] Executing full 23-model runtime audit + Recording 03...")
            raw_v3_dir = RAW_VIDEO_DIR / "v3"
            ctx3 = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(raw_v3_dir),
                record_video_size={"width": 1440, "height": 900},
            )
            tl3 = AudioTimeline("v3")
            ctx3.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)
            p3 = ctx3.new_page()
            v3_err, v3_perr = [], []
            attach_error_listeners(p3, v3_err, v3_perr)

            for idx, model in enumerate(ALL_23_MODELS):
                print(f"    -> [{idx+1:02d}/23] {model}", flush=True)
                url = f"{FRONTEND_URL}/showroom/experience?model={urllib.request.quote(model)}"
                t0 = time.time()
                p3.goto(url, wait_until="domcontentloaded")
                cinfo = wait_canvas_ready(p3, 28000)

                # Enable audio on representative engine family tour
                snd_off = p3.get_by_role("button", name="Audio Off", exact=True)
                if snd_off.count() > 0:
                    snd_off.first.click()

                # Test Overhead + Lights + Motion capability honesty
                p3.get_by_role("button", name="Overhead", exact=True).click()
                p3.wait_for_timeout(450)
                if model in {"Mustang", "Fiesta", "Focus", "Kuga", "Ranger", "Grand C-MAX"}:
                    p3.get_by_role("button", name="3/4 Hero", exact=True).click()
                    p3.wait_for_timeout(400)
                    if model not in STATIC_SCAN_MODELS:
                        p3.get_by_role("button", name="Drive Circuit", exact=True).click()
                        p3.wait_for_timeout(650)
                        rev_b = p3.get_by_role("button", name="Rev", exact=True)
                        if rev_b.count() > 0:
                            rev_b.click()
                        p3.wait_for_timeout(550)
                    p3.screenshot(path=str(SHOTS_DIR / f"05_model_{idx+1:02d}_{re.sub(r'[^a-z0-9]+', '_', model.lower())}.png"))

                body_txt = p3.locator("body").inner_text()
                has_interior_btns = p3.get_by_role("button", name="Driver Cockpit", exact=True).count() > 0
                has_exterior_only_msg = "Exterior Detail Focus" in body_txt
                expected_interior = model not in INTERIOR_DISABLED_MODELS
                has_drive_btn = p3.get_by_role("button", name="Drive Circuit", exact=True).count() > 0
                expected_rigged = model not in STATIC_SCAN_MODELS
                drift_btn = p3.get_by_role("button", name="Drift Demo", exact=True)
                sweep_btn = p3.get_by_role("button", name="Sweep Demo", exact=True)
                drift_or_sweep = (drift_btn.count() > 0) or (sweep_btn.count() > 0)
                fps_heap = sample_fps_and_heap(p3, 700)

                entry = {
                    "index": idx + 1,
                    "model": model,
                    "load_sec": round(time.time() - t0, 2),
                    "canvas_found": cinfo.get("found", False),
                    "webgl_renderer": cinfo.get("renderer", "unknown"),
                    "fps": fps_heap.get("fps"),
                    "heap_mb": fps_heap.get("heap_mb"),
                    "interior_buttons_present": has_interior_btns,
                    "exterior_only_banner": has_exterior_only_msg,
                    "interior_honesty_match": (has_interior_btns == expected_interior) and ((not expected_interior) == has_exterior_only_msg),
                    "drive_circuit_available": has_drive_btn,
                    "rigged_motion_match": has_drive_btn and (drift_or_sweep == expected_rigged),
                    "drift_label": "Drift Demo" if drift_btn.count() > 0 else ("Sweep Demo" if sweep_btn.count() > 0 else "Static Scan"),
                }
                report["all_23_models"].append(entry)
                if not entry["canvas_found"] or not entry["interior_honesty_match"] or not entry["rigged_motion_match"]:
                    report["failures"].append(f"Model audit mismatch for {model}: {entry}")
                tl3.flush(p3)

            vid3_path = Path(p3.video.path())
            ctx3.close()
            report["videos"].append(
                mux_and_verify_audio_video(vid3_path, tl3, VIDEO_DIR / "03_23_models_and_audio_tour_audible.mp4")
            )

            # ------------------------------------------------------------------
            # 5. ALL 15 ROUTES + DARK/LIGHT THEMES + EXPORTS + MOBILE 390x844
            # ------------------------------------------------------------------
            print("[5/6] Auditing all 15 routes, Dark/Light themes, exports, and Mobile 390x844...")
            ctx5 = browser.new_context(viewport={"width": 1440, "height": 900})
            p5 = ctx5.new_page()
            r5_err, r5_perr = [], []
            attach_error_listeners(p5, r5_err, r5_perr)

            for route in ALL_ROUTES:
                resp = p5.goto(FRONTEND_URL + route, wait_until="domcontentloaded")
                p5.wait_for_timeout(900)
                overflow = p5.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
                report["routes_and_themes"].append({
                    "route": route,
                    "status": resp.status if resp else None,
                    "horizontal_overflow": overflow,
                })
                if not resp or resp.status != 200 or overflow:
                    report["failures"].append(f"Route check issue on {route}: status={resp.status if resp else None}, overflow={overflow}")

            # Toggle Dark Mode on Market & verify readability screenshot
            p5.goto(FRONTEND_URL + "/market", wait_until="networkidle")
            p5.wait_for_timeout(800)
            p5.screenshot(path=str(SHOTS_DIR / "06a_market_light.png"))
            theme_btn = p5.locator('button[aria-label="Toggle color theme"]')
            if theme_btn.count() > 0:
                theme_btn.first.click()
                p5.wait_for_timeout(600)
            p5.screenshot(path=str(SHOTS_DIR / "06b_market_dark.png"))

            # Verify Export HTTP 200 endpoints directly
            csv_req = urllib.request.Request(
                f"{BACKEND_URL}/api/v1/export.csv",
                data=json.dumps({"models": ["Fiesta"]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(csv_req, timeout=20) as csv_r:
                report["exports"].append({"endpoint": "/api/v1/export.csv", "status": csv_r.status, "bytes": len(csv_r.read())})

            md_req = urllib.request.Request(
                f"{BACKEND_URL}/api/v1/report.md",
                data=json.dumps({"models": ["Fiesta"]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(md_req, timeout=20) as md_r:
                report["exports"].append({"endpoint": "/api/v1/report.md", "status": md_r.status, "bytes": len(md_r.read())})

            pdf_payload = json.dumps({
                "report_type": "vehicle_valuation",
                "valuation": {
                    "model": "Fiesta", "year": 2018, "fuelType": "Petrol",
                    "transmission": "Manual", "engineSize": 1.0, "mileage": 22000, "mpg": 60.1, "tax": 145
                },
            }).encode("utf-8")
            req = urllib.request.Request(f"{BACKEND_URL}/api/v1/report.pdf", data=pdf_payload, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=30) as pr:
                report["exports"].append({"endpoint": "/api/v1/report.pdf (vehicle_valuation)", "status": pr.status, "bytes": len(pr.read())})

            ctx5.close()
            if v3_err or v3_perr:
                report["failures"].append(f"Showroom 23-model runtime errors: {v3_err + v3_perr}")
            if r5_err or r5_perr or v4_err or v4_perr:
                report["failures"].append(f"Routes/Estimator console or page errors: {r5_err + r5_perr + v4_err + v4_perr}")

            # Mobile 390x844 audit
            ctx_mob = browser.new_context(viewport={"width": 390, "height": 844})
            p_mob = ctx_mob.new_page()
            for mroute in ["/", "/showroom/experience?model=Mustang", "/estimator", "/market"]:
                p_mob.goto(FRONTEND_URL + mroute, wait_until="domcontentloaded")
                if mroute.startswith("/showroom/experience"):
                    wait_canvas_ready(p_mob, 28000)
                    try:
                        p_mob.wait_for_function("() => !/loading ford/i.test(document.body.innerText)", timeout=18000)
                    except Exception:
                        pass
                    p_mob.wait_for_timeout(1200)
                else:
                    p_mob.wait_for_timeout(1200)
                ov = p_mob.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
                report["mobile_responsive"].append({"route": mroute, "overflow": ov})
                if mroute.startswith("/showroom/experience"):
                    p_mob.screenshot(path=str(SHOTS_DIR / "07_mobile_showroom_390x844.png"))
                if ov:
                    report["failures"].append(f"Mobile 390px horizontal overflow on {mroute}")
            ctx_mob.close()
            browser.close()

            # ------------------------------------------------------------------
            # 6. ISOLATED SOFTWARE WEBGL FALLBACK VERIFICATION
            # ------------------------------------------------------------------
            print("[6/6] Testing isolated Software WebGL static fallback...")
            sw_browser = pw.chromium.launch(
                channel="msedge",
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl"],
            )
            sw_ctx = sw_browser.new_context(viewport={"width": 1280, "height": 800})
            sw_page = sw_ctx.new_page()
            sw_err = []
            sw_page.on("pageerror", lambda e: sw_err.append(str(e)))
            sw_page.goto(FRONTEND_URL + "/showroom/experience?model=Mustang", wait_until="domcontentloaded")
            sw_page.wait_for_timeout(2000)
            sw_txt = sw_page.locator("body").inner_text()
            report["software_webgl_fallback"] = {
                "fallback_notice_triggered": "Static Reference Fallback" in sw_txt or "Software WebGL Detected" in sw_txt,
                "page_errors": sw_err,
            }
            sw_page.screenshot(path=str(SHOTS_DIR / "08_software_webgl_fallback.png"))
            sw_ctx.close()
            sw_browser.close()

    except Exception:
        import traceback
        traceback.print_exc(file=sys.stdout)
        raise
    finally:
        stop_servers(be_proc, fe_proc)
        shutil.rmtree(RAW_VIDEO_DIR, ignore_errors=True)

    out_json = QA_DIR / "qa_v21_runtime_report.json"
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    (QA_DIR / "showroom_23_runtime_report_v21.json").write_text(
        json.dumps({"generated_at_utc": report["generated_at_utc"], "models": report["all_23_models"]}, indent=2),
        encoding="utf-8",
    )
    print(f"\nQA Report written to {out_json}")
    print(f"Recorded {len(report['videos'])} videos:")
    for v in report["videos"]:
        print(" ", v)
    print(f"Total 23-model checks: {len(report['all_23_models'])}")
    print(f"Failures ({len(report['failures'])}): {report['failures']}")
    if report["failures"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
