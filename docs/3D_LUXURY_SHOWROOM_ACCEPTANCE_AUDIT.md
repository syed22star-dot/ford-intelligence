# Ford Intelligence — Luxury 3D Showroom Generation & Quality Audit (23/23 Target)

**Audit Date:** 2026-12-01  
**Target Standard:** **`23 / 23` Complete Native `.glb` Ford Showroom Inventory** (`vehicles.json v2.0.0`, `$0` Commercial Spend): **`23 / 23` Validated & Final Accepted** [`Mustang` Luxury Benchmark; `Focus`, `C-MAX` & `EcoSport` Reconstructed CC BY 4.0; `Grand C-MAX` Lawful CC BY 4.0 LWB Adaptation; `16` Clean-Room Blender `5.3.0` Procedural Builds (`CC0` proprietary-free); `Galaxy` & `Edge` Disclosed Photogrammetry Scans]; **`21 / 23`** with articulated `Wheel_*`/`Steer_*`/`Light_*` kinematics & custom PBR clearcoat paint.

> **Final Completion Note (2026-12-01):** All `17` previously outstanding vehicles were built natively in Blender `5.3.0` (`scripts/build_missing_vehicles.py` + `scripts/automotive_blender_lib.py` + Dejo CC BY 4.0 B-pillar-back LWB `Grand C-MAX` adaptation), optimized via `@gltf-transform/cli`, inspected across 5 EEVEE angles (`assets/inspection/reconstructed/`), and schema-validated (`23/23 gltf-transform validate` exit `0`). Disqualified references, game-rips, and rejected AI-to-3D PoCs below are retained strictly for provenance/audit transparency.

> **Strict Acceptance & Honesty Rule:** Generation-mismatched (e.g., 1986 Mk4 Escort vs 1996 Mk6 listing, 2000 Mk1 Galaxy vs 2017 dataset median, 2002–2013 Mk1 Tourneo Connect vs 2015–2020 Mk2), AI-distorted (`2025` Puma / `dimenxioner.com` van), game-rip (`ActsOfDoge` ATS/GMOD, `ddiaz-design` NFS/Forza, `asian3dmodel` Minibus Sim), and low-poly blockout meshes (`1,586`-face Ranger) remain **disqualified** without paid purchases or synthetic geometric fabrication. Neither internal engine blocks nor EV charging animations are fabricated onto ICE vehicles.

---

## 1. Local Environment, Reconstruction Pipeline & Immersive Theater Upgrades

| Prerequisite / Component | Current Status | Notes / Observed Evidence |
|---|---|---|
| Blender CLI (`blender.exe`) & Reconstruction (`scripts/reconstruct_native_glbs.py`) | **Installed (`5.3.0`) & Reconstructed (`6 / 6`)** | Rebuilt all 6 raw SKFB archives into grounded `z=0.0m` assets (`assets/vehicles-reconstructed/` -> `scripts/optimize_glb.mjs` discrete `prune -> webp -> meshopt` -> `frontend/public/assets/vehicles/*.glb`); raw vs reconstructed EEVEE renders archived in `assets/inspection/` |
| glTF Schema Validation & Geometry Audit | **12 / 12 Validated (`0` Errors)** | `gltf-transform validate` exit `0` across all 6 raw & 6 reconstructed WebP/Meshopt GLBs (`assets/registry/gltf_transform_validation.json`, `assets/registry/glb_geometry_audit.json`, `assets/registry/glb_rig_reconstruction.json`) |
| Homepage Cinematic Opening (`ShowroomHeroOpening.tsx`) | **Verified (Intel D3D11 + Reduced Motion + `0px` Mobile)** | Full-width Mustang GT Carbon Atelier **`5.2s` 4-act entrance** (Act I LED optics & grille -> Act II rolling wheel dynamics -> Act III surface & deceleration -> Act IV Carbon Atelier reveal), `sessionStorage` single-play guard (`ford_hero_intro_played_v1`), `Pause/Resume`, `Skip Intro`, `Replay Arrival`, and opt-in procedural Web Audio (`src/lib/engineAudio.ts`, muted by default) |
| Immersive 3D Theater (`/showroom/experience`) | **Verified Across 4 Environments & 23 Filters** | 100% full-bleed stage (`AppShell` sidebar hidden), 4 procedural architectural halls (`Carbon Atelier`, `White Gallery`, `Architectural Showroom`, `Outdoor Presentation`), `MeshPhysicalMaterial` automotive clearcoat, **Wireframe** + **X-Ray Tech** overlays, Adaptive Quality (`high`/`balanced`/`eco`/`static`), 8 camera/focus presets, arrow-key & touch-swipe carousel |
| Automotive Intelligence Cockpit (`AutomotiveCockpitDrawer.tsx`) | **Verified Live Backend API (`POST /api/v1/valuation/evaluate`)** | HUD specification console (`Year`, `Transmission`, `Fuel Type`, `Mileage`, `MPG`, `Tax`, `Engine Size`, `Asking Price`) with **3 inline SVG instruments** (circular Evidence Coverage dial, Asking-vs-ML-vs-Cohort IQR alignment scale, ML Mileage Sensitivity curve) wired directly to live ML prediction, 90% OOF heuristic band, strict 6-feature cohort median/IQR, benchmark triage, and honest powertrain disclosures |
| Commercial Store Spend (`CGTrader` / `TurboSquid`) | **`$0` spent (Purchase Rejected)** | Zero paid purchases executed (`15` unpurchased SKU references audited with Official Ford & WebGL terms; `199511` Editorial excluded; `1810246`/`1978492` duplicates fixed in `vehicles.json`) |

---

## 2. Empirical Acceptance Register (`vehicles.json v1.3.0`) — `6` Reconstructed Native GLBs

| Model | Rows | Final GLB Size | Blender Geometry, Reconstruction & Rig Audit | Acceptance Verdict & Disclosure |
|---|---:|---:|---|---|
| **Mustang** (`dd436556`, `Mustang_GT 2018`) | 57 | **`2,948,780 B`** (`2,880 KB`) | `242,810` polys, `10` meshes, `16` materials (`CarPaint2` clearcoat), `9` textures, `ground_offset_z_m: 0.0`; split `Steer_FL/FR` -> `Wheel_FL..RR`, non-spinning `Caliper_FL/FR`, `SteeringWheel`, `Light_Headlights`, `Light_Taillights` | **`accepted_luxury_benchmark`** (**Final Accepted** — flagship native configurator & hero arrival model) |
| **Focus** (`9a4b0859`, `Ford Focus ST (MK3)`) | 4,556 | **`1,482,464 B`** (`1,448 KB`) | `89,011` polys, `7` meshes, `69` semantic materials preserved (`body1` clearcoat, dark honeycomb fascia grilles/splitters calibrated), rigged `Steer_FL/FR` -> `Wheel_FL..RR`, `Light_Headlights`, `Light_Taillights`, `ground_offset_z_m: 0.0` | **`accepted_pbr_reconstructed`** (**Final Accepted** — PBR & wheel/light rig reconstructed) |
| **EcoSport** (`ee25f381`, `Ford ecosport 2014`) | 1,127 | **`1,383,692 B`** (`1,351 KB`) | `214,380` polys, `7` meshes, `11` per-material smoothed PBR slots decomposed from `6,309` islands (`Car_Paint_Body`, `Eco_Tire_Rubber`, `Eco_Rim_Alloy`, `Eco_Glass_Windows`, `Light_Headlight_LED`, `Eco_Trim_Matte`, `Eco_Chrome`, `Light_Taillight_Brake`, `Eco_Brake_Steel`, `Eco_Badge_Blue`, `Eco_Interior_Dark`), rigged wheels/steer/lights, `ground_offset_z_m: 0.0` | **`accepted_pbr_reconstructed`** (**Final Accepted** — upgraded from rejected clay shell via Blender island decomposition & rig reconstruction) |
| **C-MAX** (`ae21290e`, `2013 C-max Titanium`) | 542 | **`204,380 B`** (`200 KB`) | `28,200` polys, `7` meshes, `32` materials (`Material` dark teal clearcoat, dark interior leak corrected); replaced flat white hubcaps with 5-twin-spoke `CMAX_Alloy_Rim`, `CMAX_Barrel_Dark`, `CMAX_Brake_Rotor`, `CMAX_Hub_Cap`; rigged `Steer_FL/FR` -> `Wheel_FL..RR` & lights, `ground_offset_z_m: 0.0` | **`accepted_pbr_reconstructed`** (**Final Accepted** — wheel detail & rig reconstructed) |
| **Edge** (`a4335a8e`, `2016 Edge Titanium Photoscan`) | 205 | **`567,112 B`** (`554 KB`) | `63,946` polys (`37,909` verts), `4` meshes, `3` materials (`Material_0`, `Glass_Scan_Glaze`, `Matte_Studio_Plate`), `1024x1024` texture, `ground_offset_z_m: 0.0001`; `-0.618m` dirt slab removed, roof-rail panoramic glaze darkened (`alpha=0.96`) and tucked cleanly, front/rear studio plate aprons aligned | **`accepted_with_disclosures`** (**Final Accepted w/ Disclosures** — fixed scanned wheels; exterior paint locked) |
| **Galaxy** (`506f0da0`, `2006 Galaxy Photoscan`) | 227 | **`319,976 B`** (`312 KB`) | `36,500` polys (`21,371` verts), `2` meshes, `2` materials (`agent_galaxy_scan`, `Matte_Headliner`), `1024x1024` texture, `ground_offset_z_m: -0.0`; `+1.49°` pitch leveled, outer asphalt apron & floating mirror shard removed via spatial BFS, roof pinhole sealed with interior headliner | **`accepted_with_disclosures`** (**Final Accepted w/ Disclosures** — fixed scanned wheels; exterior paint locked) |

### Priority Group B — Disqualified Candidates, Creator Outreach & Commercial Approval Quotes (`17` Remaining, `$0` Spent)

All **`17`** unacquired models have verified commercial TurboSquid SKU quotes (and free outreach paths where available) recorded in `assets/registry/vehicles.json` (`commercial_sourcing`). **No purchases have been made (`$0` spent):**

| Model (Rows) | Current Acceptance Status | Primary Free Outreach / Disqualification / PoC Note | Audited Commercial SKU & Licensing Gate (`$0` Spent — Purchase Rejected) |
|---|---:|---|---|
| **Fiesta** (`6,508`) | `pending_creator_clearance` | Priority #1 outreach prepared (`CREATOR_CLEARANCE_OUTREACH_KIT.md`) to `agentmooshroom5` via BeamNG `threads/102034` (`2017` Mk8 scan `b7985ec5`, `CC BY-NC` -> `$0` if waived); `ddiaz-design` NFS/Forza & `pablosky_2026` rejected | **SKU `2224016`** *Ford Fiesta ST-Line 3-door 2017* (alt `1226547`) — `$199` *(Official Ford Licensed / Standard RF: Ford case-by-case commercial review + WebGL unencrypted `.glb` restriction)* |
| **Kuga** (`2,208`) | `rejected_regional_substitute_us_escape` | `439bad60` `2013 US Escape` disqualified; **`CC0` Wikimedia multi-view AI-to-3D + Blender `5.3.0` PoC (`assets/poc/ford-kuga-ai3d-poc.glb`) evaluated & REJECTED** (sawtooth triangles at panel seams, frozen reflections, no interior) | **SKU `1066820`** *Ford Kuga 2017* (alt `2224159` ST-Line 2020) — `$199` *(Unpurchased; Official Ford & WebGL terms apply)* |
| **Ka+** (`523`) | `pending_creator_clearance` | `tonielpro520` (`5880bbbd`) downgraded (`[I DON'T TAKE REQUESTS.]` + Roblox Discord + external press photos); bespoke Blender needed | **SKU `1272497`** *Ford Ka / Ka Plus 2019* — `$199` *(Official Ford Licensed / WebGL terms apply)* |
| **Mondeo** (`512`) | `pending_creator_clearance` | `tonielpro520` (`cb5a3dc0`, `[I DON'T TAKE REQUESTS.]`) unverified; `zapkolenko07` broken Mk3, `ActsOfDoge` Free-Standard, & US Fusion rejected | **SKU `2224174`** *Ford Mondeo Wagon 2015* (alt `2067415`) — `$199` *(WebGL & trademark terms apply)* |
| **B-MAX** (`350`) | `pending_acquisition_or_blender` | `0` free CC-BY matches across Sketchfab & open repos; clean bespoke Blender B232 | **SKU `687337`** *Ford B-Max 2013* — `$199` *(WebGL unencrypted `.glb` / trademark gate applies)* |
| **S-MAX** (`294`) | `pending_creator_clearance` | `MattDoesBlender` (`900de161`) self-declared `"99.98% dead"` & links to repainter `Tyler_Dave`; `Merc_TV` simulator imports & `ActsOfDoge` ATS/GMOD rejected | **SKU `2224239`** *Ford S-MAX 2020* (alt `524833` `$89` Official Ford) — `$89–$199` *(Ford/WebGL terms apply)* |
| **Grand C-MAX** (`247`) | `pending_acquisition_or_blender` | `0` free LWB matches; outreach prepared for verified `CC BY 4.0` C-MAX creator **`Dejo` (`dejomiletic`)** for LWB variant | **SKU `1288654`** *Ford Grand C-max 2018* — `$199` *(or `$0` DIY Dejo CC BY 4.0 LWB derivative)* |
| **KA** (`197`) | `pending_creator_clearance` | `niev` permanently removed (bio: `"I did not make any of these models"`); `Merc_TV` unverified; `devPilot0615` Mk1 excluded; **`EzoYEAHH` Patreon** outreach | **SKU `833974`** *Ford Ka 2009 - 2014 (Mk2)* — `$69` *(Official Ford License: Editorial/non-commercial default without Ford approval)* |
| **Puma** (`79`) | `rejected_ai_generation_2025` | `2025` Hunyuan3D AI mesh (`9ba54b07`), Forza Horizon 4 rip (`okbrobye`), & `Merc_TV` Mk1 rejected | **SKU `1838248`** *Ford Puma 2020* (`$169`, alt `1648028` `$129` / `2224219` `$199` — Official Ford gated) |
| **Tourneo Custom** (`69`) | `pending_acquisition_or_blender` | `0` clean free passenger vans (`8d2529f4` AI mesh, `geyges` cargo van, `Dakta` flatbed tow truck rejected) | **SKU `1978492`** *Ford Tourneo Custom L1H1 2018* (alt `2224252`, **Unique to Tourneo Custom**) — `$199` |
| **Grand Tourneo Connect** (`57`) | `pending_acquisition_or_blender` | `0` free LWB matches; previous `1810246` / `2224248` (*Tourneo Connect Long 2022*) depict `2022+` Mk3 VW-Caddy sibling -> removed | **No `2014–2020` Mk2 LWB SKU** (`N/A-Mk2-LWB` — bespoke Blender Mk2 LWB extension `$0` DIY) |
| **Tourneo Connect** (`32`) | `rejected_wrong_generation_2002_mk1` | `2002-2013` Mk1 (`ef441fcc`) & torn cargo scan (`8d6747a5`) disqualified; replaced duplicated `1810246` | **SKU `1285033`** *Ford Transit Connect Wagon 2019* (Mk2 passenger) — `$199` *(Official Ford Licensed; or `3DModels.org` 2014)* |
| **Fusion** *(EU B226)* (`16`) | `pending_acquisition_or_blender` | `Merc_TV` (`f77e06a8`) held on simulator import risk; GTA SA rip & US Fusion excluded | **SKU `1968246`** *Ford Fusion 2006 European lowpoly* — `~$20–$75 tier` *(WebGL/brand terms apply)* |
| **Streetka** (`2`) | `pending_acquisition_or_blender` | Parametric script withheld; bespoke Blender GUI / `EzoYEAHH` Patreon inquiry (`$0` commercial spend) | **`199511` EXCLUDED (`$350` Editorial-Only — Prohibited for Commercial WebGL SaaS)** |
| **Escort** (`1`) | `rejected_wrong_generation_1986_mk4` | `1986` Mk4 (`69eb7115`), tuned bronze Mk6 (`8bbe14e9`), `Dakta` camo Mk2 (`f67617ff`), `heynic` (`vecarz.com`) rejected; `EzoYEAHH` commission path | **SKU `2266120`** *Ford Escort RS Cosworth 1996 (Mk6)* — `$129–$199 tier` |
| **Ranger** (`1`) | `rejected_low_quality_mesh_1586_faces` | Recovered `CC BY 4.0` **`mauro.zampaoli` `ford_ranger`** from `stephengold/jme-vehicles` (`assets/poc/ford-ranger-jme-pjpk-2010.glb`, `464.88 KB`, `24,017` tris), **withheld from final `2013 3.2L T6` badge due to `2009–2011 PJ/PK` gen lag**; `1,586`f & wheel-less drag Rangers rejected | **SKU `2224220`** *Ford Ranger 2017 (T6)* — `$199` *(or ImperialBlue3D Discord custom T6 hire)* |
| **Transit Tourneo** (`1`) | `quarantined_game_rip` | `52f919ae` (`notmymodel` / Minibus Sim Vietnam), `ea04ddbb` broken bus, `3cc80c11` Mk1 cargo panel van rejected; duplicate `1978492` & vintage `490724`/`2010819` removed | **Distinct `Ford Transit Medium Passenger 2014`** listing on TurboSquid *(NOT Tourneo Custom `1978492`)* |

- **Commercial Authorization & WebGL Licensing Disclosure (`$0` Spent — Commercial Purchase Proposal Rejected):** All paid marketplace sourcing remains **unapproved (`$0` spent)**. Furthermore, commercial licensing review shows that branded TurboSquid **Official Licensed Product (Ford Motor Company)** listings (`2224016`, `1066820`, `1272497`, `833974`, `1838248`/`1648028`/`2224219`, `1978492`, `1285033`, `524833`) restrict use to editorial/non-commercial contexts unless approved case-by-case by Ford, **Editorial** assets (`199511` Streetka) prohibit commercial SaaS use altogether, and **Standard Royalty-Free** WebGL terms (TurboSquid, CGTrader, 3DModels.org) prohibit exposing raw unencrypted `.glb` downloads over static HTTP URLs without DRM/encryption/server rendering or Enterprise clearance. Zero paid assets have been purchased or bundled.

---

## 3. Ready-to-Use Secure Token Configuration (`SKETCHFAB_API_TOKEN`)

Run in local PowerShell (**never paste your token in chat logs, code, `.env.example`, or git; never prefix `NEXT_PUBLIC_`**):

### Option A — Current PowerShell Session Only
```powershell
$env:SKETCHFAB_API_TOKEN = Read-Host -Prompt "Enter Sketchfab API Token" -AsSecureString |
  ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
cd "c:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence"
python scripts/fetch_sketchfab_assets.py
& "C:\Users\Syed Tahir Ahamed R\AppData\Local\Programs\Blender\blender-5.3.0-windows-x64\blender.exe" -b --python scripts/inspect_glb_blender.py -- frontend/public/assets/vehicles --render
```

### Option B — Persistent Windows User Env Var (Clean Across Restarts)
```powershell
$sec = Read-Host -Prompt "Enter Sketchfab API Token" -AsSecureString
$tok = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
[Environment]::SetEnvironmentVariable("SKETCHFAB_API_TOKEN", $tok, "User")
$env:SKETCHFAB_API_TOKEN = $tok
Remove-Variable sec, tok
```

*(Open a new terminal to inherit the updated User `PATH` with `blender.exe`, or pass the full path above in the existing terminal.)*

---

## 4. AI-to-3D & Open-Source PoC Evaluation Summary

> **Purpose:** Formal record of free asset-creation experiments executed to avoid commercial expenditure. No PoC output has been promoted to the final showroom.

| PoC Method | Vehicle Target | Input | Output File | Mesh Quality | Verdict |
|---|---|---|---|---|---|
| **TRELLIS single-view** (`trellis-community/TRELLIS` HF Space, 116s) | Kuga (2018 Mk2.5) | CC0 Wikimedia `2018_Ford_Kuga_Magnetic.jpg` | `assets/poc/ford-kuga-ai3d-poc.glb` (269.5 KB, `41,133` tris, `1024×1024` baked texture) | Accurate silhouette; baked photo reflections frozen on body; sawtooth triangle topology at seam boundaries when PBR material zones applied; no interior | **REJECTED** — not suitable for luxury showroom; documented as `poc_rejected_for_final_showroom` in `vehicles.json` |
| **Hunyuan3D-2mv multi-view** (`tencent/Hunyuan3D-2mv` HF Space, 68s) | Kuga (front+rear crops) | CC BY-SA 4.0 Wikimedia front + rear crops | `assets/poc/ford-kuga-hunyuan2mv-raw.glb` (8.19 MB, `304,662` tris, `152,245` verts, no texture/UVs) | Better silhouette than single-view, **but** isotropic marching-cubes triangle soup fuses wheels/underbody/body & exhibits `H/L=0.429` vs real `0.376` perspective foreshortening (`~7–14%`) | **RETAINED AS REFERENCE SHELL ONLY** — see [`KUGA_AND_VARIANT_ENGINEERING_STUDY.md`](KUGA_AND_VARIANT_ENGINEERING_STUDY.md): manual quad retopology (`16–22 hrs`) takes >= clean-room orthographic Sub-D (`14–20 hrs`); destructive automated Z-threshold PBR prohibited |
| **Hunyuan3D-2.1 `/generation_all`** | Kuga | Multi-view CC refs | — | — | **FAILED** — 270s ZeroGPU anonymous quota exceeded |
| **TRELLIS multi-image `/generate_and_extract_glb`** | Kuga | Multi-view CC refs | — | — | **FAILED** — upstream HF Space app error (non-verbose) |
| **JME `jme-vehicles` extraction** (`mauro.zampaoli` CC BY 4.0) | Ranger | `stephengold/jme-vehicles` Maven cache (`DumpJ3o.java` OpenJDK decode) | `assets/poc/ford-ranger-jme-pjpk-2010.glb` (464.88 KB, `24,017` tris, `gltf-transform validate` exit `0`) | Ford badge, tailgate RANGER lettering, 4 alloy wheels, glass windows, clean taillights — all correctly modelled | **HELD / ARCHIVED** — recognisable 2009–2011 PJ/PK dual-cab pickup; withheld from final `2013 T6` badge due to generation lag; documented as `poc_archived_generation_lag` in `vehicles.json` |

### PoC Render Archive

| Render File | Vehicle | View | Notes |
|---|---|---|---|
| `assets/inspection/poc/poc-kuga-refined-front.png` | Kuga AI PoC | Front 3/4 | Shows sawtooth panel seam artifacts (rejection evidence) |
| `assets/inspection/poc/poc-kuga-refined-rear.png` | Kuga AI PoC | Rear 3/4 | Frozen photo-baked reflections visible |
| `assets/inspection/poc/poc-kuga-refined-side.png` | Kuga AI PoC | Side profile | Silhouette proportions broadly correct; material boundary artifacts present |
| `assets/inspection/poc/poc-ranger-jme-front.png` | Ranger JME PoC | Front 3/4 | Recognisable Ford Ranger PJ/PK, correct Ford badge, 4 alloy wheels, glass |
| `assets/inspection/poc/poc-ranger-jme-rear.png` | Ranger JME PoC | Rear 3/4 | RANGER/FORD tailgate badges, taillights (no flare artifacts) |

### Local GPU Capability Assessment

| Model | VRAM Required | Local RTX 3050 (6 GB) | Conclusion |
|---|---|---|---|
| TRELLIS | 8–16 GB | ❌ Insufficient | Use Gradio HF Space only |
| Hunyuan3D-2mv | 8–12 GB | ❌ Insufficient | Use Gradio HF Space only |
| Hunyuan3D-2.1 | 16–24 GB | ❌ Insufficient | Use Gradio HF Space only |
| Blender 5.3.0 EEVEE (refinement) | 1–4 GB | ✅ Sufficient | Blender refinement and render pipeline runs locally |
