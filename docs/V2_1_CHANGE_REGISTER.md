# Ford Intelligence v2.1 — Change & Enhancement Register

**Release Date:** 2026-12-01  
**Base Preserved:** Frozen `v2.0` snapshot (`C:\Users\Syed Tahir Ahamed R\Downloads\FORD\Ford_Intelligence_Frozen_Portfolio_Release_20261201`) preserved intact alongside this `v2.1` enhancement cycle.  
**Strictly Untouched Scope:** `.joblib` ML pipelines (no retraining), cleaned CSV/SQLite listing snapshots (`17,811` rows), and the independent Power BI deliverable (`Ford_Command_Center_Frozen_20261128.pbix` / `.pbip`). No cloud deployment or paid asset purchases performed.

---

## 1. Frontend UI, Valuation State & Navigation Fixes

- [`frontend/src/lib/valuationState.ts`](../frontend/src/lib/valuationState.ts) & [`frontend/src/lib/useDependentSpec.ts`](../frontend/src/lib/useDependentSpec.ts): Canonical specification state machine synchronizing dependent year/fuel/transmission options, local pre-check guards, model-profile equality assertions, instant clearing of stale ML estimates/bands/charts/exports on unsupported inputs, and one-click `Load Suggested Valid Spec` recovery.
- [`frontend/src/components/ui/SpecStatusStrip.tsx`](../frontend/src/components/ui/SpecStatusStrip.tsx): Unified dataset year chips (`2013 only`, `2016–2019`), `role="alert"` unsupported explanations, sparse segment disclosure badges, and one-click recovery buttons across Estimator, Deal Analyzer, and Intelligence Cockpit.
- [`frontend/src/app/estimator/page.tsx`](../frontend/src/app/estimator/page.tsx), [`frontend/src/app/deal-analyzer/page.tsx`](../frontend/src/app/deal-analyzer/page.tsx), & [`frontend/src/components/three/AutomotiveCockpitDrawer.tsx`](../frontend/src/components/three/AutomotiveCockpitDrawer.tsx): Wired `useValuationController`, locked Cockpit year range (`min={yearMin}`, `max={yearMax}`, `readOnly` when single year), gated PDF export actions when invalid, and fixed the `[vehicle.model]` mount effect dependency loop (`0` browser console errors).
- [`frontend/src/components/layout/ModuleGuideModal.tsx`](../frontend/src/components/layout/ModuleGuideModal.tsx) & [`docs/MODULE_GUIDE.md`](MODULE_GUIDE.md): Searchable 15-module workflow guide (live modal in top header + Markdown reference).

## 2. 3D Showroom Cinematography, VFX, Environments & Honest Camera Matrix

- [`frontend/src/components/three/VehicleVfxEffects.tsx`](../frontend/src/components/three/VehicleVfxEffects.tsx): Eliminated geometric cone flames completely; implemented turbulent multi-lobe additive exhaust combustion sprites (`MAX_FLAMES = 34`), localized tailpipe point light flashes, billowing drift tire smoke sprites (`MAX_SMOKE = 72`), and surface tire skid marks (`MAX_SKIDS = 72`).
- [`frontend/src/lib/vehicleMotion.ts`](../frontend/src/lib/vehicleMotion.ts): Added continuous `15.0s` `commercial_showcase` sequence (podium launch, oval acceleration sweep, `R = 4.25m` arena drift w/ counter-steering & brake lamp activation, rear overrun crackle, showroom settle) alongside interactive `Drive Circuit`, `Accelerate`, `Reverse`, `Brake`, `Drift Demo`/`Sweep Demo`, `360° Spin`, `Rev`, and `Steer L/R`.
- [`frontend/src/components/three/ShowroomHeroOpening.tsx`](../frontend/src/components/three/ShowroomHeroOpening.tsx) & [`frontend/src/app/page.tsx`](../frontend/src/app/page.tsx): Implemented 6-shot commercial arrival choreography (`01 Ignition & Grille`, `02 Triad LED & Body Crest`, `03 Rolling Alloy & Caliper`, `04 Arena Drift & Smoke`, `05 Rear 3/4 & Overrun Flash`, `06 Flagship Showroom Reveal`), removed overlapping BI stats during playback, and separated `57 cleaned listings (42 train / 15 holdout split)` from `Analytical Context: {selectedModel}`.
- [`frontend/src/components/three/ShowroomEnvironments.tsx`](../frontend/src/components/three/ShowroomEnvironments.tsx): Upgraded all 4 rooms (`Carbon Atelier`, `White Gallery`, `Architectural`, `Outdoor`) with cached procedural stone/terrazzo/basalt maps (`ROOM_MAPS_CACHE`), recessed multi-tier turntables, perimeter cove halo, architectural colonnades/curtain walls, `<Environment resolution={128}>` longitudinal softbox `Lightformer`s, `ContactShadows`, and `OverheadClearanceGroup`.
- [`frontend/src/components/three/VehicleRiggedModel.tsx`](../frontend/src/components/three/VehicleRiggedModel.tsx): Tuned `clearcoat: 1.0`, `clearcoatRoughness: 0.06`, `envMapIntensity: 1.68`, feathered CanvasTexture floor headlamp beam pools, and richer crimson taillight emissive glow (`#DC2626` / `1.95` idle, `#FF1728` / `3.6` brake).
- [`frontend/src/lib/vehicleCameraProfiles.ts`](../frontend/src/lib/vehicleCameraProfiles.ts), [`ShowroomCameraRig.tsx`](../frontend/src/components/three/ShowroomCameraRig.tsx), & [`StudioStageControls.tsx`](../frontend/src/components/three/StudioStageControls.tsx): Added `Grille Detail` & `Rear 3/4` presets, enforced honest `Exterior Detail Focus` on all 22 non-Focus models (`1` genuine sculpted `Focus` CC BY cabin + `22` exterior-detail vehicles), `OrbitControls` `Free Orbit` sync, and aspect-compensated mobile framing.
- Rebuilt 16 clean-room CC0 procedural GLBs in Blender `5.3.0` (`scripts/automotive_blender_lib.py`) & synced registry/bounds (`scripts/build_asset_registry.py`), while honestly classifying their interiors as stylized exterior showcases rather than exposing sparse slab interiors.

## 3. Synthesized WebAudio Acoustics & Backend Warmup

- [`frontend/src/lib/engineAudio.ts`](../frontend/src/lib/engineAudio.ts), [`vehicleAudioProfiles.ts`](../frontend/src/lib/vehicleAudioProfiles.ts), & [`soundManager.ts`](../frontend/src/lib/soundManager.ts): Modular single-instance Web Audio API synthesizer with 6 powertrain families (`coyote_v8`, `ecoboost_st_i4`, `ecoboost_i3`, `duratorq_i5`, `tdci_diesel`, `duratec_i4`) across all 23 vehicles, explicitly disclosed as illustrative synthesized profiles.
- [`backend/ford/api.py`](../backend/ford/api.py): Added `LOKY_MAX_CPU_COUNT` guard, lifespan ML predictor warmup, and `_VEHICLE_PROFILE_CACHE` eliminating Windows subprocess overhead on `/api/v1/vehicles/{model}`.

## 4. Verification & Packaging Harness

- [`scripts/test_v21_frontend_logic.mjs`](../scripts/test_v21_frontend_logic.mjs): Node TypeScript unit test verifying all 23 camera & audio profiles, cabin tiers (`Focus` vs `22` exterior-only), overhead clearance math, mobile pullback, kinematics, and valuation state logic.
- [`scripts/qa_v21_browser_suite.py`](../scripts/qa_v21_browser_suite.py): Automated 6-stage Microsoft Edge Playwright + WebAudio PCM recorder + `ffmpeg` muxing suite validating all 23 vehicles, 15 routes, Dark/Light themes, exports, mobile `390x844`, and isolated SwiftShader fallback (`0` failures).
- [`scripts/package_v21_acceptance.py`](../scripts/package_v21_acceptance.py): Assembles `PRODUCT_ACCEPTANCE_REVIEW.zip` and secret-free local handover snapshot `Ford_Intelligence_v2.1_Release_20261201`.
