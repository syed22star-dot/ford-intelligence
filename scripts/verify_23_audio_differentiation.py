"""Ford Intelligence v2.2 — 23-Model Acoustic Differentiation, Individual Audible Previews & Complete Register."""

from __future__ import annotations

import base64
import json
import math
import os
import re
import subprocess
import sys
import time
import urllib.request
import wave
from pathlib import Path
from typing import Any

import imageio_ffmpeg
import numpy as np
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_v21_browser_suite import (  # noqa: E402
    ALL_23_MODELS,
    FRONTEND_URL,
    WEBAUDIO_RECORDER_INIT_SCRIPT,
    start_servers,
    stop_servers,
)

ROOT = Path(r"C:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence")
PREVIEWS_DIR = ROOT / "qa-evidence" / "audio_23_previews"
TMP_DIR = PREVIEWS_DIR / "_tmp_webm"
REGISTER_MD = ROOT / "docs" / "AUDIO_AVAILABILITY_REGISTER.md"
REPORT_JSON = PREVIEWS_DIR / "audio_23_verification_report.json"

EDGE_ARGS_GPU = [
    "--autoplay-policy=no-user-gesture-required",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--use-gl=angle",
    "--use-angle=d3d11",
]


def load_ts_audio_profiles() -> dict[str, dict[str, Any]]:
    cmd = [
        "node",
        "--experimental-strip-types",
        "-e",
        "import { VEHICLE_AUDIO_PROFILES } from './frontend/src/lib/vehicleAudioProfiles.ts'; console.log(JSON.stringify(VEHICLE_AUDIO_PROFILES));",
    ]
    proc = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True, check=True)
    return json.loads(proc.stdout)


def load_ts_glb_versions() -> dict[str, str]:
    cmd = [
        "node",
        "--experimental-strip-types",
        "-e",
        "import { VEHICLE_GLB_VERSIONS } from './frontend/src/lib/vehicleAssetVersions.ts'; console.log(JSON.stringify(VEHICLE_GLB_VERSIONS));",
    ]
    proc = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True, check=True)
    return json.loads(proc.stdout)


def slugify_model(model: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "-", model.lower().replace("+", " plus ")).strip("-")
    return clean if clean.startswith("ford-") else f"ford-{clean}"


def webm_to_wav_and_analyze(webm_path: Path, wav_path: Path) -> dict[str, Any]:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run(
        [ffmpeg, "-y", "-i", str(webm_path), "-ac", "1", "-ar", "48000", "-sample_fmt", "s16", str(wav_path)],
        capture_output=True,
        check=True,
    )
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        n = wf.getnframes()
        pcm = np.frombuffer(wf.readframes(n), dtype=np.int16).astype(np.float64) / 32768.0

    def slice_metrics(t0: float, t1: float) -> dict[str, float]:
        i0 = min(len(pcm), int(t0 * sr))
        i1 = min(len(pcm), int(t1 * sr))
        seg = pcm[i0:i1]
        if len(seg) < 1024:
            return {
                "rms_db": -99.0,
                "peak": 0.0,
                "centroid_hz": 0.0,
                "dominant_hz": 0.0,
                "sub120_pct": 0.0,
                "hi1500_pct": 0.0,
                "crest_factor": 0.0,
            }
        rms = float(np.sqrt(np.mean(seg * seg)) + 1e-9)
        peak = float(np.max(np.abs(seg)))
        win = np.hanning(len(seg))
        spec = np.abs(np.fft.rfft(seg * win))
        freqs = np.fft.rfftfreq(len(seg), d=1.0 / sr)
        power = spec * spec
        total_p = float(np.sum(power) + 1e-12)
        centroid = float(np.sum(freqs * power) / total_p)
        # Focus dominant pitch check cleanly on engine band [24 Hz .. 450 Hz]
        band_mask = (freqs >= 24.0) & (freqs <= 450.0)
        dom_idx = int(np.argmax(power[band_mask])) if np.any(band_mask) else 0
        dom_hz = float(freqs[band_mask][dom_idx]) if np.any(band_mask) else 0.0
        sub50 = float(np.sum(power[freqs < 48.0]) / total_p * 100.0)
        sub120 = float(np.sum(power[freqs < 120.0]) / total_p * 100.0)
        hi1500 = float(np.sum(power[freqs >= 1500.0]) / total_p * 100.0)
        return {
            "rms_db": round(20.0 * math.log10(rms), 2),
            "peak": round(peak, 4),
            "centroid_hz": round(centroid, 1),
            "dominant_hz": round(dom_hz, 1),
            "sub50_pct": round(sub50, 1),
            "sub120_pct": round(sub120, 1),
            "hi1500_pct": round(hi1500, 2),
            "crest_factor": round(peak / rms, 2),
        }

    overall_rms = float(np.sqrt(np.mean(pcm * pcm)) + 1e-9)
    return {
        "duration_sec": round(len(pcm) / sr, 2),
        "overall_rms_db": round(20.0 * math.log10(overall_rms), 2),
        "overall_peak": round(float(np.max(np.abs(pcm))), 4),
        "idle": slice_metrics(1.3, 2.4),
        "max_rev": slice_metrics(4.1, 5.1),
        "decel": slice_metrics(5.2, 6.2),
        "shutdown": slice_metrics(6.9, 7.7),
    }


def write_complete_audio_register(
    profiles: dict[str, dict[str, Any]],
    measurements: list[dict[str, Any]],
    versions: dict[str, str],
) -> None:
    by_slug = {m["slug"]: m for m in measurements}
    spotlight = ["Mustang", "Fiesta", "Focus", "Kuga", "Ranger", "Transit Tourneo"]
    spot_rows = [by_slug[slugify_model(name)] for name in spotlight]

    lines = [
        "# Ford Intelligence v2.2 — Complete 23-Model Engine & Exhaust Audio Register",
        "",
        "## Executive Summary & Technical Disclosure",
        "",
        "Every one of the **23 Ford vehicles** uses individualized multi-oscillator firing synthesis (`frontend/src/lib/engineAudio.ts` + `frontend/src/lib/vehicleAudioProfiles.ts`) calibrated explicitly per powertrain class so **ordinary passenger cars and commercial diesel vans never share aggressive sports exhaust saturation or overrun crackle pops**.",
        "",
        "All 23 profiles are explicitly classified as **Illustrative Engine-Family Synthesized Profiles** (zero external OEM audio rips, deterministic offline Web Audio DSP).",
        "",
        "### Immutable Asset Versioning Check",
        "",
        f"All **{len(versions)}/23** GLB bundles carry 10-character SHA-256 content-hash cache-busting query versions (`?v=<sha10>`) generated into `frontend/src/lib/vehicleAssetVersions.ts` and `assets/registry/vehicles.json`. `next.config.ts` serves `Cache-Control: public, max-age=31536000, immutable` strictly on versioned `?v=...` URLs and `public, max-age=0, must-revalidate` on unversioned asset paths so updated `.glb` rebuilds are never hidden by stale browser caches.",
        "",
        "---",
        "",
        "## Side-by-Side Acoustic Differentiation Showcase (6 Benchmark Powertrains)",
        "",
        "Captured in live Microsoft Edge Web Audio under an identical 6-phase envelope (**0.0s Ignition -> 1.2s Warm Idle -> 2.5s Throttle Accel -> 4.0s Max Rev -> 5.2s Decel/Lift -> 6.6s Shutdown**) and measured via FFT on the resulting 48 kHz `.wav` previews (`qa-evidence/audio_23_previews/`):",
        "",
        "| Model | Engine Variant | Config | Idle / Max RPM | Audio Character & Exhaust Profile | Measured Idle Dom Hz | Max-Rev Dom / Centroid Hz | >1.5 kHz Clatter/Turbo % | Overrun Pops |",
        "|---|---|---|---:|---|---:|---:|---:|:---:|",
    ]

    for row in spot_rows:
        sp = row["profile"]["synthParams"]
        m = row["audio_metrics"]
        lines.append(
            f"| **{row['model']}** | {row['profile']['representativeEngine']} | {row['profile']['cylinderConfig']} | "
            f"`{row['profile']['idleRpm']} / {row['profile']['maxRpm']}` | "
            f"{row['profile']['exhaustCharacter']} | "
            f"`{m['idle']['dominant_hz']} Hz` (`<48Hz {m['idle']['sub50_pct']}%`) | "
            f"`{m['max_rev']['dominant_hz']} Hz` / `{m['max_rev']['centroid_hz']} Hz` | "
            f"`{m['idle']['hi1500_pct']}%` idle (`{m['max_rev']['hi1500_pct']}%` rev) | "
            f"{'Double Snap' if sp['doublePopSnap'] else ('Single' if sp['overrunPops'] else 'No')} |"
        )

    lines += [
        "",
        "### Why Shared-Powertrain Vehicles Sound Related Yet Differentiated",
        "",
        "- **1.0L EcoBoost I3 Commuter Trio (`Fiesta`, `EcoSport`, `B-MAX`):** All use the 120° 3-cylinder `1.5x` triplet harmonic and subtle 1.0L turbo chirp (`1,580–3,450 Hz`) with clean `waveshaperDrive` (`1.25–1.45`) and **zero** overrun exhaust pops; `EcoSport` adds soft crossover bay damping and `B-MAX` drops sub-bass further for quiet family MPV refinement.",
        "- **1.2L–1.6L Duratec NA Economy Trio (`KA`, `Ka+`, `Fusion`):** Naturally aspirated 4-cylinder economy models (`sine`/`triangle` fundamental, lowest `waveshaperDrive` `1.12–1.28`, zero turbo, zero pops) keep an airy small-displacement tone distinct from sports models (`Mustang`, `Focus`, `Streetka`) and diesels.",
        "- **Classic Mechanical NA Pair (`Streetka`, `Escort`):** Open mechanical 4-cylinder induction (`sawtooth`, `intakeGain: 0.16–0.19`) with modest single lift burr.",
        "- **2.0L / 1.5L TDCi Common-Rail Diesels (`Kuga`, `Mondeo`, `C-MAX`, `Grand C-MAX`, `S-MAX`, `Galaxy`, `Edge`, `Tourneo Connect`, `Grand Tourneo Connect`):** Share Ford's European common-rail turbo-diesel compression signature (`dieselKnockGain: 0.32–0.48` at `16.5–19.5 Hz` injector rate, low `4,350–4,600 RPM` ceiling, VNT turbo spool `940–2,520 Hz`, zero petrol crackle). Executive `Mondeo` softens firewall clatter (`0.32`), while heavy bi-turbo `Edge` deepens low torque (`38 Hz` idle).",
        "- **Commercial Van Heavy-Duty Diesels (`Transit Tourneo`, `Tourneo Custom`):** Both use damped thick-walled commercial exhausts (`lowpassBase: 520–560 Hz`), high mechanical injector knock (`0.60–0.68`), low `4,000–4,100 RPM` governor ceilings, and an active viscous radiator cooling fan bus (`vanCoolingFanGain: 0.30–0.38`) instead of passenger car acoustics.",
        "- **Unique Singleton Engines:** **`Mustang`** (`5.0L Coyote Cross-Plane V8`, `7,200 RPM`, `camLopeDepth: 2.35`, double-snap overrun) and **`Ranger`** (`3.2L Duratorq 5-Cyl`, `harmonicRatio: 2.5`, off-beat 5-cyl diesel torque rumble) each remain acoustically distinct from every other model.",
        "",
        "---",
        "",
        "## Complete 23-Model Audio Parameter & Preview Register",
        "",
        "| # | Model | Representative Engine | Cylinders | Idle / Max RPM | Firing Characteristics | Exhaust Tone | Turbo Characteristics | Actual Synth DSP Parameters | Preview WAV & Verified dB |",
        "|---:|---|---|---|---:|---|---|---|---|---|",
    ]

    for idx, row in enumerate(measurements, 1):
        p = row["profile"]
        sp = p["synthParams"]
        m = row["audio_metrics"]
        turbo_str = (
            f"{sp['turboWhistleMinHz']}–{sp['turboWhistleMaxHz']} Hz (gain {sp['turboGain']})"
            if p["hasTurboSpool"]
            else "None (NA)"
        )
        dsp_str = (
            f"wave=`{sp['fundamentalWave']}/{sp['harmonicWave']}`, ratio=`{sp['harmonicRatio']}`, "
            f"drive=`{sp['waveshaperDrive']}`, formant=`{sp['exhaustFormantHz']}Hz(+{sp['exhaustFormantGainDb']}dB)`, "
            f"LPF=`{sp['lowpassBaseHz']}+{sp['lowpassSpanHz']}Hz`, knock=`{sp['dieselKnockGain']}@{sp['dieselKnockRateHz']}Hz`, "
            f"fan=`{sp['vanCoolingFanGain']}`, pops=`{sp['overrunPops']}`"
        )
        lines.append(
            f"| {idx} | **{row['model']}** | {p['representativeEngine']} | {p['cylinderConfig']} | "
            f"`{p['idleRpm']} / {p['maxRpm']}` | {p['firingCharacter']} | {p['exhaustCharacter']} | {turbo_str} | "
            f"{dsp_str} | `{row['wav_file']}` (`{m['overall_rms_db']} dB`, rev `{m['max_rev']['dominant_hz']} Hz`) |"
        )

    REGISTER_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    PREVIEWS_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    profiles = load_ts_audio_profiles()
    versions = load_ts_glb_versions()
    assert len(profiles) == 23
    assert len(versions) == 23

    print("Starting production servers for 23-model identical audio preview capture & versioned caching audit...")
    be_proc, fe_proc = start_servers()

    report: dict[str, Any] = {
        "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "versioned_caching_checks": {},
        "models": [],
        "spotlight_comparison": {},
        "failures": [],
    }

    try:
        # 1. Verify Versioned vs Unversioned Cache-Control headers on built Next.js server
        mustang_ver = versions["ford-mustang"]
        ver_url = f"{FRONTEND_URL}/assets/vehicles/ford-mustang.glb?v={mustang_ver}"
        unver_url = f"{FRONTEND_URL}/assets/vehicles/ford-mustang.glb"
        with urllib.request.urlopen(urllib.request.Request(ver_url, method="HEAD"), timeout=10) as r1:
            cc_ver = r1.headers.get("Cache-Control", "")
        with urllib.request.urlopen(urllib.request.Request(unver_url, method="HEAD"), timeout=10) as r2:
            cc_unver = r2.headers.get("Cache-Control", "")

        report["versioned_caching_checks"] = {
            "versioned_url": f"/assets/vehicles/ford-mustang.glb?v={mustang_ver}",
            "versioned_cache_control": cc_ver,
            "unversioned_cache_control": cc_unver,
            "versioned_immutable_ok": "immutable" in cc_ver.lower() and "31536000" in cc_ver,
            "unversioned_revalidates_ok": "immutable" not in cc_unver.lower() and "must-revalidate" in cc_unver.lower(),
            "all_23_version_hashes_count": len(versions),
        }
        if not report["versioned_caching_checks"]["versioned_immutable_ok"]:
            report["failures"].append(f"Versioned GLB URL did not receive immutable Cache-Control: {cc_ver}")
        if not report["versioned_caching_checks"]["unversioned_revalidates_ok"]:
            report["failures"].append(f"Unversioned GLB URL must revalidate cleanly instead of immutable: {cc_unver}")

        # 2. Capture all 23 vehicles under identical 6-phase audio protocol (ignition -> idle -> accel -> max_rev -> decel -> shutdown)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge", headless=False, args=EDGE_ARGS_GPU)
            ctx = browser.new_context(viewport={"width": 1280, "height": 760})
            ctx.add_init_script(WEBAUDIO_RECORDER_INIT_SCRIPT)

            # Warm Chromium JIT & MediaRecorder once before capturing 01/23 Fiesta
            warm_page = ctx.new_page()
            warm_page.goto(f"{FRONTEND_URL}/showroom/experience?model=Fiesta", wait_until="domcontentloaded")
            warm_page.locator("canvas").first.wait_for(state="visible", timeout=25000)
            warm_page.wait_for_timeout(1200)
            warm_snd = warm_page.get_by_role("button", name="Audio Off", exact=True)
            if warm_snd.count() > 0:
                warm_snd.first.click()
            warm_page.wait_for_timeout(500)
            warm_page.close()

            for idx, model in enumerate(ALL_23_MODELS, 1):
                slug = slugify_model(model)
                prof = profiles[slug]
                page = ctx.new_page()
                page.goto(f"{FRONTEND_URL}/showroom/experience?model={urllib.request.quote(model)}", wait_until="domcontentloaded")
                page.locator("canvas").first.wait_for(state="visible", timeout=25000)
                page.wait_for_function(
                    f"""() => {{
                      const glbOk = performance.getEntriesByType('resource').some(e => e.name.includes('{slug}.glb?v=') && e.responseEnd > 0);
                      const loadingTxt = /loading ford|initializing showroom/i.test(document.body.innerText);
                      return glbOk && !loadingTxt;
                    }}""",
                    timeout=25000,
                )
                # Let WebGL shader compilation settle cleanly so Audio timeline timers never hitch
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                page.wait_for_timeout(1200)

                # Unlock audio via real user gesture on "Audio Off", then drive exact identical 6-phase telemetry envelope
                snd_off = page.get_by_role("button", name="Audio Off", exact=True)
                snd_off.first.click()
                page.wait_for_timeout(150)

                # Ensure controller triggers deterministic identical 6 phases (total ~7.8s):
                # 0.0-1.2s Ignition | 1.2-2.5s Idle | 2.5-4.0s Throttle Accel | 4.0-5.2s Max Rev | 5.2-6.6s Decel | 6.6-7.8s Shutdown
                page.evaluate(
                    """async () => {
                      window.__fiPauseAudioSync = true;
                      const ctrl = window.__fiActiveAudioCtrl;
                      if (!ctrl) throw new Error('Missing __fiActiveAudioCtrl hook');
                      const wait = (ms) => new Promise(r => setTimeout(r, ms));
                      ctrl.triggerIgnition();
                      await wait(1200);
                      ctrl.setTelemetry({ rpmRatio: 0.20, speedMs: 0 });
                      await wait(1300);
                      for (let i = 1; i <= 15; i++) {
                        ctrl.setTelemetry({ rpmRatio: 0.22 + (0.64 * i / 15), speedMs: 4.5 * (i / 15) });
                        await wait(100);
                      }
                      ctrl.setTelemetry({ rpmRatio: 1.0, speedMs: 5.8 });
                      await wait(600);
                      ctrl.setTelemetry({ rpmRatio: 0.98, speedMs: 6.0 });
                      await wait(600);
                      ctrl.setTelemetry({ rpmRatio: 0.22, speedMs: 1.0, braking: true });
                      await wait(1400);
                      ctrl.triggerShutdown();
                      await wait(1150);
                    }"""
                )

                audio_res = page.evaluate("() => window.__fiFinalizeAudioBase64 ? window.__fiFinalizeAudioBase64() : null")
                if not audio_res or not audio_res.get("base64"):
                    raise RuntimeError(f"Empty WebAudio capture for {model}")

                webm_path = TMP_DIR / f"{idx:02d}_{slug}.webm"
                wav_rel = f"qa-evidence/audio_23_previews/{idx:02d}_{slug}.wav"
                wav_path = ROOT / wav_rel
                webm_path.write_bytes(base64.b64decode(audio_res["base64"]))
                metrics = webm_to_wav_and_analyze(webm_path, wav_path)

                row = {
                    "index": idx,
                    "model": model,
                    "slug": slug,
                    "wav_file": wav_rel,
                    "wav_bytes": wav_path.stat().st_size,
                    "profile": prof,
                    "audio_metrics": metrics,
                }
                report["models"].append(row)
                print(
                    f"  [{idx:02d}/23] {model:<22} | rms={metrics['overall_rms_db']:>6.2f}dB | "
                    f"idle={metrics['idle']['dominant_hz']:>5.1f}Hz (hi1.5k={metrics['idle']['hi1500_pct']:>5.2f}%) | "
                    f"rev={metrics['max_rev']['dominant_hz']:>5.1f}Hz centroid={metrics['max_rev']['centroid_hz']:>6.1f}Hz"
                )
                page.close()

            ctx.close()
            browser.close()

        # Verify objective acoustic differentiation among Mustang, Fiesta, Focus, Kuga, Ranger, Transit Tourneo
        by_name = {r["model"]: r for r in report["models"]}
        m_mustang = by_name["Mustang"]["audio_metrics"]
        m_fiesta = by_name["Fiesta"]["audio_metrics"]
        m_focus = by_name["Focus"]["audio_metrics"]
        m_kuga = by_name["Kuga"]["audio_metrics"]
        m_ranger = by_name["Ranger"]["audio_metrics"]
        m_transit = by_name["Transit Tourneo"]["audio_metrics"]

        report["spotlight_comparison"] = {
            name: {
                "engine": by_name[name]["profile"]["representativeEngine"],
                "idle_rpm": by_name[name]["profile"]["idleRpm"],
                "max_rpm": by_name[name]["profile"]["maxRpm"],
                "overrun_pops": by_name[name]["profile"]["synthParams"]["overrunPops"],
                "metrics": by_name[name]["audio_metrics"],
            }
            for name in ("Mustang", "Fiesta", "Focus", "Kuga", "Ranger", "Transit Tourneo")
        }

        if not (m_mustang["idle"]["sub50_pct"] > m_fiesta["idle"]["sub50_pct"] and m_mustang["idle"]["dominant_hz"] < m_fiesta["idle"]["dominant_hz"]):
            report["failures"].append("Mustang V8 idle should sit lower in frequency and hold deeper <48Hz sub-bass than 1.0L Fiesta")
        if not (m_transit["idle"]["hi1500_pct"] > m_mustang["idle"]["hi1500_pct"] and m_kuga["idle"]["hi1500_pct"] > m_fiesta["idle"]["hi1500_pct"]):
            report["failures"].append("Diesel Kuga/Transit Tourneo should show stronger >1.5kHz injector clatter share than petrol idle")
        if not (m_mustang["max_rev"]["dominant_hz"] > 170.0 and m_focus["max_rev"]["dominant_hz"] > m_transit["max_rev"]["dominant_hz"] + 40):
            report["failures"].append("Mustang & Focus redline rev pitches must sit high above 4000RPM Transit diesel ceiling")

        write_complete_audio_register(profiles, report["models"], versions)

    finally:
        stop_servers(be_proc, fe_proc)
        for p in TMP_DIR.glob("*.webm"):
            p.unlink(missing_ok=True)
        TMP_DIR.rmdir() if TMP_DIR.exists() else None

    REPORT_JSON.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\n[DONE] 23-Model Audio Verification & Previews saved to {PREVIEWS_DIR}")
    print(f"Complete register written to {REGISTER_MD}")
    print(f"Failures ({len(report['failures'])}): {report['failures']}")
    if report["failures"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
