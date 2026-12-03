# Ford Intelligence v2.2 — Targeted Corrections & Genuine Before-vs-After Evidence

Executed against local production builds (`Next.js 16.4.6` + `FastAPI`) and Microsoft Edge WebGL D3D11 (`ANGLE Intel(R) UHD Graphics`), preserving all analytical pipelines (`.joblib`), datasets (`17,811` cleaned rows), `v2.0` frozen snapshot (`Ford_Intelligence_Frozen_Portfolio_Release_20261201`), and the independent Power BI deliverable (`Ford_Command_Center_Frozen_20261128.pbix`, SHA-256 `8DF81F5E0CB4D69E2031A3226EDCE8C9E34EC98EAA362057F4947DEBB0EDB4C4`).

---

## 1. Summary Matrix (Genuine Before vs. After Measurements)

| Deliverable | Baseline (Before v2.2) | Verified State (After v2.2) | Source / Artifact |
| :--- | :--- | :--- | :--- |
| **Initial Showroom Stage Paint** | Blank empty grey showroom during GLB load (`before_empty_showroom_during_load.png`) | Non-empty Ford Mustang poster + `<ShowroomLoadingPlaceholder />` silhouette visible at `120 ms` (`luma=33.87`) + keeps previous model on vehicle switch (`mid_switch_canvas_luma=49.13`) | `qa-evidence/v2.2_before_after/after/after_initial_load_120ms.png`, `after_vehicle_switch_mid_transition.png` |
| **Homepage Initial Hero Load** | Shown with delayed scene init & unstarted backend alert (`before_homepage_during_load.png`) | Immediate non-empty Fastback opening frame at `120 ms`, zero warning (`homepage_backend_warning_at_120ms: false`) | `after_homepage_load_120ms.png` |
| **Mustang Interior Quality** | Bare grey stock shell; cabin views locked (`before_mustang_no_interior.png`, `before_mustang_cabin_blender.png`) | Representative S550 GT Cockpit CC0 retrofit (3-spoke red-stripe wheel aligned to `SteeringWheel`, dual-barrel dials, turbine vents, 8" SYNC UI, toggles + red Start button, cue-ball shifter, drilled pedals, sport seats) with 4 working interior presets (`Interior View`, `Driver Cockpit`, `Dashboard Cam`, `Passenger Cabin`) | `after_mustang_cabin_blender.png`, `after_mustang_console_blender.png`, `after_mustang_cockpit_live.png`, `after_mustang_dashboard_live.png`, `after_mustang_cabin_live.png`, `after_mustang_cockpit_white_gallery.png` |
| **Engine Audio Loudness (23 Models)** | Prior `qa_v21_runtime_report.json`: `-28.5` to `-40.4 dB` mean (`webaudio_peak ~0.10–0.11`) | WaveShaper combustion saturation, exhaust formant EQ, intake harmonic, cam lope & overrun crackle: **all `23/23` vehicles `-13.2` to `-12.4 dB` mean (`-12.83 dB` avg, `0.4014` avg peak)**; 4 muxed videos `-12.6` to `-23.3 dB` | `v22_targeted_report.json`, `qa_v21_runtime_report.json` |
| **Complete 23-Model Drive Circuits** | Static scans (`Edge`, `Galaxy`) omitted circuit drive button (`rigged_only`) | **All `23/23` vehicles** execute closed-loop `7.6 s` `Drive Circuit` and return to showroom origin (`mid_diff 29.98–40.08` -> `ret_diff 0.23–1.93`); `Edge`/`Galaxy` glide cleanly (`wheelAngleRad === 0`, no fake wheel spin) | `after_circuit_edge_idle.png`, `after_circuit_edge_mid.png`, `after_circuit_edge_returned.png`, `v22_targeted_report.json` |
| **Exhaust Combustion & Drift VFX** | Geometric cones previously; stepped drift tracks noted during QA review | Multi-lobe additive particle combustion & ember sparks anchored strictly to Mustang GLB tailpipe coordinates (`±0.503, 0.238, -1.852`), billowing tire smoke (`MAX_SMOKE = 96`), and pre-rotated ground-plane `skidGeo` tracks (`MAX_SKIDS = 96`) | `01e_home_shot5_rear34_combustion.png`, `after_mustang_rear_exhaust.png`, `after_mustang_exhaust_closeup.png`, `01d_home_shot4_drift_smoke.png`, `after_mustang_drift_vfx.png` |
| **GLB Loading Latency & Caching** | `4,533.8 ms` ready (`Mustang`), no `Cache-Control: immutable` | Cold ready `2,276.4 ms` (`50%` faster), **Warm reload `632.1 ms` ready (`795.0 ms` total, 7x faster)** with `Cache-Control: public, max-age=31536000, immutable` (`3,068,548` bytes) + `useGLTF.preload` neighbor warming | `v22_targeted_report.json`, `frontend/next.config.ts` |

---

## 2. Per-Model Drive Circuit & WebAudio Verification (`23 / 23` Passing)

Measured by `scripts/verify_v22_targeted.py` (`Failures: 0`):
- **Rigged & Articulated Vehicles (`21`):** Fiesta (`870.6 ms`, `mid 34.21 -> ret 1.34`, `-13.2 dB`), Focus (`1827.5 ms`, `40.08 -> 1.93`, `-12.8 dB`), Kuga (`1002.2 ms`, `29.98 -> 0.48`, `-12.9 dB`), EcoSport (`1365.4 ms`, `34.80 -> 0.42`, `-12.8 dB`), C-MAX (`1847.0 ms`, `32.45 -> 0.45`, `-12.9 dB`), Ka+ (`1111.1 ms`, `34.30 -> 0.63`, `-12.9 dB`), Mondeo (`1098.6 ms`, `37.36 -> 0.67`, `-12.9 dB`), B-MAX (`1051.5 ms`, `31.10 -> 0.64`, `-13.0 dB`), S-MAX (`1038.9 ms`, `32.09 -> 0.29`, `-12.7 dB`), Grand C-MAX (`1116.0 ms`, `33.16 -> 0.93`, `-13.2 dB`), KA (`856.6 ms`, `34.83 -> 0.53`, `-12.9 dB`), Puma (`1190.2 ms`, `35.55 -> 1.40`, `-12.8 dB`), Tourneo Custom (`1243.2 ms`, `32.47 -> 0.54`, `-12.8 dB`), Mustang (`1456.1 ms`, `39.30 -> 1.84`, `-12.4 dB`, peak `0.4544`), Grand Tourneo Connect (`3004.3 ms`, `30.70 -> 0.33`, `-12.7 dB`), Tourneo Connect (`1174.9 ms`, `30.10 -> 0.23`, `-12.9 dB`), Fusion (`1485.2 ms`, `32.43 -> 0.64`, `-12.7 dB`), Streetka (`1350.6 ms`, `35.24 -> 1.18`, `-12.7 dB`), Ranger (`1507.3 ms`, `37.03 -> 0.38`, `-12.9 dB`), Escort (`1167.4 ms`, `36.26 -> 1.51`, `-12.9 dB`), Transit Tourneo (`1007.9 ms`, `32.63 -> 0.39`, `-12.8 dB`).
- **Static Photogrammetry Scans (`2` — Honest Gliding Circuit):** Galaxy (`792.7 ms`, `mid 33.13 -> ret 0.36`, `-12.7 dB`), Edge (`1048.2 ms`, `35.90 -> 0.33`, `-12.7 dB`).

---

## 3. Full Verification Stack Status

- `node --experimental-strip-types scripts/test_v21_frontend_logic.mjs`: **Passed** (`23` profiles, `2` interiors, `21` exterior showcases, `Edge`/`Mustang` circuit origin return, `0` fake wheel spin).
- `pytest tests -q` (`backend/`): **28 passed**.
- `npx tsc --noEmit`, `npm run lint`, `npm run build` (`frontend/`): **Passed (`0` errors/warnings, `15/15` routes compiled)**.
- `python -u scripts/verify_v22_targeted.py`: **Passed (`23/23` circuits + audio `-12.83 dB` avg, `0` failures)**.
- `python -u scripts/verify_23_audio_differentiation.py`: **Passed (`23` `.wav` previews rendered & FFT-checked across `8` engine families, versioned `?v=<sha10>` `immutable` headers verified, `0` failures)**.
- `python -u scripts/qa_v21_browser_suite.py`: **Passed (`23/23` GLBs, `4/4` hardware WebGL environments + mobile `390x844`, `15/15` routes HTTP `200`, `3/3` exports HTTP `200`, Software WebGL fallback verified, `4/4` audible `.mp4` recordings `-11.9` to `-24.2 dB`, `0` failures)**.

---

## 4. Homepage 6-Scene Interior Opening, 23-Model Audio Differentiation & Versioned Caching

1. **Homepage 6-Scene Cinematic Opening (`22.5s`, [ShowroomHeroOpening.tsx](frontend/src/components/three/ShowroomHeroOpening.tsx)):**
   - **Scene 1 (`01a_home_scene1_ignition.png`):** Dark studio ignition, LED headlight reveal, Mustang GT honeycomb grille hero.
   - **Scene 2 (`01b_home_scene2_interior_entry.png`):** Smooth optical aperture entry through driver-side glass into the cabin (`orbitControls` unmounted during `introPlaying` so interior distances `< 0.65m` never clamp behind front seats).
   - **Scene 3 (`01c_home_scene3a_steering_cluster.png`, `01c2_home_scene3b_dash_sync_console.png`, `01c3_home_scene3c_shifter_seats_pedals.png`):** Unobstructed S550 3-spoke wheel with subtle sweep, illuminated dual-barrel gauge needles, triple turbine vents, 8" SYNC display, console switches & red Start button, cue-ball shifter, sport seats, and drilled pedals, paired with muffled interior cabin audio and `Representative S550 Cockpit (CC0 Retrofit)` disclosure.
   - **Scene 4 (`01d_home_scene4_exterior_launch.png`):** Exterior Rapid Red profile & caliper/alloy acceleration.
   - **Scene 5 (`01e_home_scene5_drift_smoke.png`, `01e2_home_scene5_exhaust_brake.png`):** Arena drift with billowing tire smoke, skid marks, combustion particles at dual quad tailpipes, and brake light illumination.
   - **Scene 6 (`01f_home_scene6_settled.png`):** Smooth podium return revealing interactive *Ford Intelligence* showcase (`01_homepage_5act_mustang_audible.mp4`: `8,318,456` bytes, mean `-13.8 dB`, max `-4.5 dB`, `248` active frames), with `Pause`, `Skip`, `Replay Showcase`, `Enable Sound`, `Volume` slider, and `prefers-reduced-motion` support.
2. **23-Model Acoustic Differentiation (`docs/AUDIO_AVAILABILITY_REGISTER.md` & `qa-evidence/audio_23_previews/`):**
   - Replaced uniform aggressive waveshaping with `8` distinct powertrain families (`ecoboost_i3`, `na_i4_commuter`, `ecoboost_turbo_i4`, `coyote_v8`, `tdci_car_diesel`, `duratorq_5cyl_pickup`, `duratorq_van_diesel`, plus Mustang flagship calibration), adding a `1,820 Hz` diesel injector knock bus, `560 Hz` commercial van viscous fan rush, and `overrunPops = false` for commuter cars & all diesels.
   - Spotlight FFT comparison (`qa-evidence/audio_23_previews/audio_23_verification_report.json`): **Mustang** (`idle 34.5 Hz`, `50.3% <50Hz`, `max_rev 214.0 Hz`, `double-snap pops`, `-11.74 dB`), **Fiesta** (`idle 81.8 Hz`, `max_rev 208.0 Hz`, `0.01% >1.5kHz` idle, `no pops`, `-14.23 dB`), **Focus** (`idle 48.2 Hz`, `max_rev 219.0 Hz`, `398.4 Hz` centroid, `5.07% >1.5kHz`, `-13.00 dB`), **Kuga** (`idle 60.0 Hz`, `max_rev 146.0 Hz`, `0.23% >1.5kHz` idle knock, `no pops`, `-14.67 dB`), **Ranger** (`idle 52.7 Hz`, `max_rev 142.0 Hz`, `no pops`, `-13.52 dB`), **Transit Tourneo** (`idle 50.9 Hz`, `max_rev 126.0 Hz`, `4,000 RPM` ceiling, `no pops`, `-14.67 dB`).
3. **Versioned GLB Asset URLs (`frontend/next.config.ts` & `frontend/src/lib/vehicleAssetVersions.ts`):**
   - Verified `/assets/vehicles/ford-mustang.glb?v=e2d89efaad` returns `Cache-Control: public, max-age=31536000, immutable`, while unversioned `/assets/vehicles/ford-mustang.glb` returns `public, max-age=0, must-revalidate`.
