# 3D Vehicle Asset Provenance Audit, Kuga/Fusion Review & Local GLB Integration Guide

**Initial Audit Date:** 2026-11-28 | **Reconciled Status (`v1.3.0`):** 2026-12-01 (`$0` Spent — `6 / 23` Native GLBs Bundled)  
**Scope:** Independent provenance, licensing, geometric, and geographical/generation audit across all **23** Ford dataset models (`ford-intelligence/assets/registry/vehicles.json`) without purchasing external commercial assets or bypassing Sketchfab authentication.

> **Reconciliation Note (`v1.3.0`, 2026-12-01):** Sections 1–4 below preserve the initial November 28–29 investigation findings for traceability, superseded where noted by our final `v1.3.0` disposition in Section 6, [`3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md`](3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md), and [`CREATOR_CLEARANCE_OUTREACH_KIT.md`](CREATOR_CLEARANCE_OUTREACH_KIT.md). Specifically: **`6 / 23`** native GLBs (`Mustang`, `Focus`, `EcoSport`, `C-MAX`, `Edge`, `Galaxy`) are now downloaded, Blender `5.3.0` reconstructed, and validated (`4 / 23` wheel/light-rigged); `Kuga` (`439bad60` US Escape), `Escort` (`69eb7115` 1986 Mk4), and `Ranger` (`61e6e01e` 1,586f) are **disqualified** as final showroom models; `Galaxy` (`ab609c73`) was upgraded to `agentmooshroom5`'s EU 2006 Mk2 scan (`506f0da0`); `Mustang` (`c3be292e`) was upgraded to `Demonic Arts / Jesterz86`'s `CC BY 4.0` `Mustang_GT 2018` (`dd436556`); and `Merc_TV`, `tonielpro520`, `niev`, and `MattDoesBlender` are **excluded/downgraded** from creator clearance.

---

## 1. Investigation of Candidate: European Ford Fusion (`f77e06a8c6074e0bb4086425e880eb38`)

- **Target URL:** `https://sketchfab.com/3d-models/ford-fusion-europe-2002-2012-f77e06a8c6074e0bb4086425e880eb38`
- **API Inspection Result:**
  - **Availability:** Active and downloadable (`isDownloadable: true`, `isStore: null`, `price: null`, published `2025-05-27`).
  - **Geometry & Visual Accuracy:** `773,711` faces / `398,776` vertices; front-end styling (`Facelift` caption, Turkish license plate `34 RMS 2350`) accurately depicts the European **B226 Ford Fusion** tall-roof subcompact (`2004–2011` in `listings.csv`, `n = 16` listings) rather than the North American Mondeo/Fusion midsize sedan.
  - **Declared License:** Sketchfab `CC Attribution` (`CC BY 4.0`, commercial use allowed).
  - **Authorship & Provenance Finding:** Uploaded by **`Merc_TV`** (`https://sketchfab.com/szymonpasterczyk`). Auditing `Merc_TV`'s public Sketchfab catalog revealed explicit third-party game conversions (e.g., `BMW E46 330d Facelift`, UID `f097e2a0e8e24e7ca18740c476d3765a`, described verbatim as *"My first imported BMW from FS19"* [Farming Simulator 19]) alongside City Car Driving / simulator metadata (`"Direction of the steering wheel: right..."`) and unattributed high-poly re-uploads.
- **Commercial Acceptance Decision:** **REJECT / HOLD FOR COMMERCIAL USE.** Although technically downloadable and labeled `CC BY 4.0`, creator originality cannot be verified cleanly under commercial IP compliance rules. Notice that the alternate free European Fusion on Sketchfab (`5fb34983f3ff41428d6fe2a6192b553d`, `2009 Ford Fusion Europe` by `BHP3D`) is also explicitly a GTA San Andreas mod extract (`tags: ['gta', 'sa', 'rip']`) and therefore excluded.

---

## 2. Provenance Audit & Registry Classification (`16 / 23` Active CC BY 4.0 + `7` Pending/Quarantined)

Auditing the uploader portfolios (`Sketchfab API v3`) for linked CC BY 4.0 assets uncovered uneven commercial provenance quality across free Sketchfab models. `scripts/build_asset_registry.py` (`vehicles.json`) has been updated accordingly (`8` Tier-A verified, `8` Tier-B commercial clearance recommended, `1` quarantined game-rip, `6` pending missing/rejected):

### Tier A — Verifiable Original Authoring or Photogrammetry Provenance (`8` Models)
1. **Ford Focus (`9a4b0859a3484e2ebfbc9eb54537b5eb`):** `Ford Focus ST (MK3)` by `Savelliy 07` — `89,027` faces, `CC BY 4.0`, tagged `blender3dmodel`; consistent custom Blender vehicle portfolio.
2. **Ford Kuga (`439bad60a5b44dd78d45e16d0757d037`):** `2013 Ford Escape Photoscan` by `Giz` — `83,056` faces, `CC BY 4.0`, documented Polycam video photogrammetry provenance.
3. **Ford Edge (`a4335a8ef6714330a8d5e3ae62920b61`):** **`2016 Ford Edge Titanium Photoscan`** by `Giz` — `85,355` faces, `CC BY 4.0`, documented Polycam photogrammetry matching `2016–2018` UK pre-facelift Edge years (upgraded in `vehicles.json` over `GARAGISTA`'s unattributed `FORD EDGE 2020`).
4. **Ford EcoSport (`ee25f381ae594e28a8028d48d8615435`):** `Ford ecosport 2014 lowpad` by `ithaishabarcelo` — `214,954` faces, `CC BY 4.0`.
5. **Ford C-MAX (`ae21290ed9724e73abdf7495d1313d4f`):** `2013 Ford C-max Titanium` by `Dejo` — `27,126` faces, `CC BY 4.0`, creator states: *"This is my first official model ive fully completed."*
6. **Ford Galaxy (`ab609c7313a94748b04800582b81bb42`):** `Ford Galaxy 2000` by `LEON elenaisakova248` — `8,280` faces, `CC BY 4.0`.
7. **Ford Escort (`69eb711566834234b5dfbde3c6d4ee0a`):** **`1986 Ford Escort XR3`** by **`EzoYEAHH`** — `37,328` faces (`20,475` verts), `CC BY 4.0`, tagged `european`, `hothatch`, `noai`; consistent self-baked original hatchback portfolio (upgraded in `vehicles.json` over `DisneyCars`' NFS Hot Pursuit risk; depicts 1986 Mk4 silhouette vs single 1996 Mk6 dataset listing).
8. **Ford Ranger (`61e6e01ef40747ef99338394d6ac89a8`):** `2012 Ford Ranger` by `ImperialBlue3D` — `1,586` faces, `CC BY 4.0`, creator documents custom low-poly blueprint build.

### Tier B — Provenance-Flagged Active Embeds (`8` Models — Clearance Recommended Before Commercial Release)
These models remain active Sketchfab `CC BY 4.0` embeds in `vehicles.json` for local demo continuity with visible **Commercial Clearance Recommended** warnings, **but MUST be cleared with the original author or replaced with commercial licenses before public/commercial distribution:**
- **Mustang (`c3be292e50774be98bac9de749579d80` by `_the.render.box_`):** Creator states *"I don't own this model"* on another uploaded vehicle (`Chevrolet Aveo Sonic 2012`). *(Note: Verified student Maya upload `05f2a294...` by `kristian123` is a 1965 Mustang Convertible and mismatched with dataset `2016–2020` S550 listings.)*
- **Fiesta (`b57e5114d605433abf6c6b9f7749b473`), KA (`d2b74e929d9745ea9d151f8e2b195b17`), S-MAX (`6afccb04c49b47bc9d98a38b69788106`), Tourneo Connect (`ef441fcc51fa425aaa393d589a156ba6`), and Puma Mk1 Coupe (`d9d718ea72d94afd8ea65073c719885d`) by `Merc_TV`:** Same uploader whose catalog contains acknowledged `FS19` / simulator imports (`f097e2a0e8e24e7ca18740c476d3765a`) plus 1.51M-face unattributed uploads (and `S-MAX` lacks a custom cover thumbnail, so stale generic fallback imagery was removed).
- **Ka+ (`5880bbbd6a9b4038b8043b8684dacbb8`) & Mondeo (`cb5a3dc0adff4bde9c2b897c892f8663`) by `tonielpro520`:** High-poly (`396k–455k` faces) paired only with external press images (`diariomotor.com`, `autofacil.es`); authorship unverified.
- **Puma 2025 (`9ba54b07df4247c5b3766eb4f1264f4e` by `teenlin3`):** Tagged `3d-hunyuan-ai` (`1.50M` faces, AI-generated geometry from `2025` model year rather than `2019–2020`).

### Quarantined Game-Rip (`1` Model — Excluded from Active 3D Showcase)
- **Transit Tourneo (`52f919aedaa1497a9c0395ec0ac63af1` by `asian3dmodel`):** Carries Sketchfab tags **`notmymodel`** and **`minibussimulatorvietnam`** ("export from Minibus Simulator Vietnam") — quarantined in `vehicles.json` (`status: "quarantined_game_rip"`, `verification_status: "missing_free_licensed_asset"`) and its local thumbnail was removed.

---

## 3. Geographical & Generation Accuracy Review: Ford Kuga vs. Ford Escape

- **Dataset Year Distribution (`model == 'Kuga'`, `n = 2,208`):**
  - `2009–2012` (Mk1 C394): `15` listings (`0.68%`)
  - **`2013–2019` (Mk2 C520):** **`2,185` listings (`98.96%`)** — peak years `2017` (`766`), `2019` (`501`), `2018` (`395`), `2016` (`204`), `2015` (`169`)
  - `2020` (Mk3 CX482): `8` listings (`0.36%`)
- **Evaluation of Active Asset (`439bad60a5b44dd78d45e16d0757d037`, `2013 Ford Escape Photoscan`):**
  - **Accuracy Strengths:** Under Ford's global "One Ford" C520 platform, the `2013–2016` North American Ford Escape and the `2013–2016` European/UK Ford Kuga Mk2 share virtually identical bodyside stampings, greenhouse proportions, roofline, and rear tailgate architecture. Visually verified real Polycam geometry with `CC BY 4.0` attribution.
  - **Geographical & Facelift Gaps:** North American Escape specs feature US amber side-marker lenses, bumper/fog-lamp styling, and pre-facelift (`2013–2016`) upper grille bars rather than the post-facelift European `2017–2019` hexagonal Kuga Mk2 grille (`1,662` listings = `75.27%` of Kuga rows) or `2020` Mk3 body (`8` rows).
  - **Rejected Sketchfab Kuga Alternatives:** `c1605bbcdf2e4aafb1c66fc8aacf6f19` (`Ford Kuga ST-Line`, explicitly admitted GTA 5 mod rip), `af11acd6199b4f70b801ffd248d7efe6` (`Ford Kuga 2010`, incomplete clay shell missing wheels), `3412188f796f46bc8db90b5e59827548` (unverified thumbnail/origin).
  - **Recommended Upgrade Path:** Retain `439bad60a5b44dd78d45e16d0757d037` with explicit UK/US C520 disclosure in the UI, or procure a commercial European `2017–2019` Kuga Mk2 facelift / `2020+` Kuga Mk3 asset (`$135–$140` on CGTrader) prior to commercial launch.

---

## 4. Exact Free & Paid Alternatives for Unresolved / Quarantined Models (Zero Purchases Made)

| Model (Rows) | Status | Free Non-Game-Rip Alternative? | Exact Paid Marketplace / Bespoke Alternatives |
|---|---|---|---|
| **B-MAX** (`350`) | Missing | **None verified** (`0` Sketchfab results; no clean free 3D Warehouse/CGTrader CC0/CC-BY) | TurboSquid commercial **Ford B-MAX** (`~$129–$199`, Royalty-Free/Editorial check at checkout); bespoke Blender model (`8–16 hrs`, `$250–$600`) |
| **Grand C-MAX** (`247`) | Missing | **None verified** (`0` Sketchfab results) | TurboSquid **Ford Grand C-Max 2018** (`$199` observed); or adapt CC-BY `Dejo` `2013 C-MAX Titanium` mesh in Blender (`6–10 hrs`) |
| **Tourneo Custom** (`69`) | Missing | **None verified** (`b29129cfc4134fd1ab6068634bddb41a` view-only `dl=False`, no license; AI-distorted `8d2529f4` & cargo panel vans rejected) | Distinct `V362` `2018` Tourneo Custom (`1978492` `$199` Official Ford/WebGL gated — unapproved) or clean-room Blender `V362` build (`14–20 hrs`) |
| **Grand Tourneo Connect** (`57`) | Missing | **None verified** (free `Tourneo Connect MK1` `ef441fcc...` is wrong short-wheelbase `2002–2013` gen & `Merc_TV` provenance unverified) | **No accurate `2014–2020` Mk2 LWB SKU** (`1810246` / `2224248` depict `2022+` Mk3 VW-Caddy platform and are excluded); bespoke Mk2 LWB `+400 mm` Blender adaptation (`10–16 hrs`, see [`KUGA_AND_VARIANT_ENGINEERING_STUDY.md`](KUGA_AND_VARIANT_ENGINEERING_STUDY.md)) |
| **European Fusion** (`16`) | Held (`f77e06a8...` rejected) | Free candidates exist (`f77e06a8...` by `Merc_TV` `CC BY`, `5fb34983...` by `BHP3D` GTA SA rip), **none** pass commercial non-rip audit. *(Note: `b9df0c1e...` `2016 Ford Fusion Photoscan` is the US sedan twin of Mondeo, NOT European Fusion)* | `EzoYEAHH` Patreon inquiry or clean-room Blender JU2 build (`10–14 hrs`); commercial `1968246` (`~$20–$75` tier, WebGL gated — unapproved) |
| **Streetka** (`2`) | Missing | **None verified** (`0` Sketchfab results) | TurboSquid `199511` (**Excluded: Editorial/Brand restriction prohibits commercial WebGL SaaS**); clean-room Blender roadster (`12–20 hrs`) / `EzoYEAHH` commission |
| **Remaining Disqualified / Pending Set (`Transit Tourneo`, `Fiesta`, `Kuga`, `KA`, `S-MAX`, `Mondeo`, `Ka+`, `Puma`, `Escort`, `Ranger`, `Tourneo Connect`)** | Active Clearance / Disqualified | **Accepted Native GLBs (`6`):** `Mustang`, `Focus`, `EcoSport`, `C-MAX`, `Edge`, `Galaxy`. **Disqualified refs:** `Kuga` (`439bad60` US Escape), `Escort` (`69eb7115` 1986 Mk4), `Ranger` (`61e6e01e` 1.5k blockout & `2010 PJ/PK` JME PoC held on `2013 T6` lag). **Prioritized Creator Outreach:** [`CREATOR_CLEARANCE_OUTREACH_KIT.md`](CREATOR_CLEARANCE_OUTREACH_KIT.md) (`agentmooshroom5` Fiesta Mk8, `EzoYEAHH`, `Dejo`, `ImperialBlue3D`, `Savelliy 07`, `devPilot0615`) | All commercial purchases **rejected / unapproved (`$0` spent)**; commercial SKUs documented with Official Ford & Standard RF WebGL DRM gates in [`3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md`](3D_LUXURY_SHOWROOM_ACCEPTANCE_AUDIT.md) |

---

## 5. Secure Sketchfab API Token Setup & Local GLB Integration Workflow

### Security Rules
- **NEVER** commit `SKETCHFAB_API_TOKEN`, paste it into `frontend/`, commit `.env` files, or prefix it with `NEXT_PUBLIC_`.
- Use server-side / build-time shell environment variables only (`backend/.env` and CI secrets excluded via `.gitignore`).

### Step-by-Step Setup & Pipeline
1. **Generate Token:** Sign in to Sketchfab -> *Settings -> Password & API -> API Token* -> copy token.
2. **Export Safely in PowerShell (Session Only — Never Logged in Repo):**
   ```powershell
   $env:SKETCHFAB_API_TOKEN = Read-Host -Prompt "Enter Sketchfab API Token" -AsSecureString |
     ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
   ```
3. **Download Verified CC BY 4.0 Archives:**
   ```powershell
   cd "c:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence"
   python scripts/fetch_sketchfab_assets.py
   ```
   - `fetch_sketchfab_assets.py` reads `assets/registry/vehicles.json`, skips pending entries (`verification_status != "verified_cc_by_4_0"`), authenticates via `Authorization: Token <SKETCHFAB_API_TOKEN>`, extracts `.glb`, and stores binaries in `assets/vehicles/` and `frontend/public/assets/vehicles/`.
4. **Optimize for WebGL Performance (Target `2–5 MB` per GLB):**
   ```powershell
   Get-ChildItem assets\vehicles\*.glb | ForEach-Object {
     node scripts\optimize_glb.mjs $_.FullName "frontend\public\assets\vehicles\$($_.Name)"
   }
   python scripts/build_asset_registry.py
   ```
   - `optimize_glb.mjs` runs `@gltf-transform/cli optimize --compress meshopt --texture-compress webp --texture-size 1024 --simplify true --simplify-error 0.002`.
5. **Native Three.js (`Vehicle3DViewport.tsx`) Verification Status:**
   - **Code Inspected & Verified:** `Vehicle3DViewport.tsx` includes `NormalizedGlbModel` (`THREE.Box3` normalization to `3.8` units, grounded `min.y` offset), `<Canvas shadows dpr={[1, 2]}>`, `Environment preset="studio"`, `ContactShadows`, `OrbitControls` (`enablePan={false}`, `minDistance={2.4}`, `maxDistance={9}`, `maxPolarAngle={Math.PI/2 - 0.04}`), `prefers-reduced-motion` auto-rotate guard, `WebGLErrorBoundary` + `staticFallback`, and `FINISH_PALETTE` material tinting targeting materials matching `/paint|body|car|exterior/i`.
   - **Runtime GLB Execution Status:** **Blocked on missing `SKETCHFAB_API_TOKEN`** (`HTTP 401 Unauthorized` on unauthenticated `/download`). Live runtime WebGL verification cleanly validated Sketchfab WebGL iframe embedding, preview/3D switching, camera reset, auto-rotate toggling, fullscreen toggle, and `0px` mobile horizontal overflow (`390x844`).

---

## 6. Tooling Installation, Extended Free-Asset Audit (`2026-11-29`) & Creator Clearance Templates

### 6.1 Authorized Local Tooling Verified (`2026-11-29`)
- **Blender `5.3.0`** (`hash 02f0899d78e3`, `2026-11-10`): Installed in user space at `C:\Users\Syed Tahir Ahamed R\AppData\Local\Programs\Blender\blender-5.3.0-windows-x64\blender.exe` from official `blender-5.3.0-windows-x64.zip` (`SHA256 = 3ac567a63d59d9934f7b9213bfb27ba05760e1fb366f8f55c381573ec3eabfa8`) and appended to User `PATH`. Verified glTF 2.0 import/export, Draco/MeshOptimizer support, and `BLENDER_EEVEE` studio thumbnail rendering (`scripts/inspect_glb_blender.py --render`).
- **`@gltf-transform/cli 4.5.1`:** Installed globally; `scripts/optimize_glb.mjs` chains discrete `prune` -> `webp --quality 90` -> `meshopt --level high` stages (`process.execPath`, `shell: false`) instead of monolithic `optimize`, avoiding both `--simplify` geometry dents/pinholes and `--dedup` material-slot merging across Focus (`69` slots) and C-MAX (`28` slots). `scripts/fetch_sketchfab_assets.py` enforces `encoding="utf-8", errors="replace"` across all subprocesses (resolving the Windows `cp1252` `UnicodeDecodeError`) and supports `--reoptimize` without redundant re-downloads.
- **Native GLB Acquisition & Empirical Pipeline State (`2026-11-30`, `vehicles.json v1.3.0`):**
  - **Linked CC BY 4.0 References:** `16 / 23`
  - **Downloaded Raw GLBs (`assets/vehicles/*.glb`):** `6 / 23` (`Focus`, `EcoSport`, `C-MAX`, `Galaxy`, `Edge`, `Mustang`)
  - **Blender 5.3.0 Reconstructed & Validated GLBs (`frontend/public/assets/vehicles/*.glb`):** `6 / 23` (`gltf-transform validate` exit `0` + Blender 5.3.0 EEVEE raw vs reconstructed renders + live WebGL mounts with `0` console/page errors)
  - **Final Accepted Showpieces:** **`6 / 23`** (`Mustang` as `accepted_luxury_benchmark`; `Focus`, `C-MAX` & `EcoSport` upgraded to `accepted_pbr_reconstructed` with isolated exterior clearcoat, separated glass/trim/lamps, and articulated `Steer_FL/FR` + `Wheel_FL..RR` + light rigs; `Galaxy` & `Edge` upgraded to `accepted_with_disclosures` after pitch/apron/glaze reconstruction with fixed wheels & locked swatches); **`17 / 23`** unacquired/outreach/disqualified models remaining (`$0` spent; `SKETCHFAB_API_TOKEN` unset; commercial CGTrader/TurboSquid alternatives typically `$30–$140` USD/model pending explicit user authorization).

### 6.2 Updated Registry (`vehicles.json v1.2.1`), Visual Thumbnail Audit & Rejections (`$0` Spent)
- **Registry Summary (`v1.2.0`):** `6` Tier-A `CC BY 4.0` showroom candidates (`Focus`, `EcoSport`, `C-MAX`, `Galaxy`, `Edge`, `Mustang`), `10` Tier-B / Disqualified regional-or-generation items (`Fiesta`, `Kuga`, `Ka+`, `Mondeo`, `S-MAX`, `KA`, `Puma`, `Tourneo Connect`, `Escort`, `Ranger`), and `7` Pending / Quarantined commercial or clean-room Blender builds (`B-MAX`, `Grand C-MAX`, `Tourneo Custom`, `Grand Tourneo Connect`, `Fusion`, `Streetka`, `Transit Tourneo`).
- **Galaxy Mk2 Upgrade (`506f0da0417e4fafb66ce9b96b462e87`):** `3D Scanned Ford Galaxy (2006) [Free]` by `agentmooshroom5` — **`CC BY 4.0`** (`41,305` faces). Visually verified European silver Mk2 (`2006–2015`), replacing rejected `2000 Mk1`.
- **Mustang GT Upgrade (`dd4365565b6b4e0ea6c06a1ca4113e3e`):** `Mustang_GT 2018` by `Demonic Arts / Jesterz86` — **`CC BY 4.0`** (`242,812` faces). Visually clean S550 facelift replacing `_the.render.box_` Tier-B risk (decimate to `<=80k` tris upon download).
- **Focus (`9a4b0859...`) & EcoSport (`ee25f381...`):** Both retained in Tier-A queue pending Blender PBR inspection because hi-res thumbnails show untextured white/grey clay shells (`9c2f32f0...` `2018 EcoSport` has US amber markers + glass cutout and is held as regional ref only).
- **Disqualified Regional Substitutes, Wrong Generations & Tuned / Low-Poly Meshes:**
  - `Kuga` (`439bad60...` `2013 Ford Escape`): Demoted/disqualified as **regional US substitute** (US amber reflectors, pre-facelift Escape).
  - `Mondeo` (`b9df0c1e...` `2016 Ford Fusion`): **Rejected as regional US sedan substitute**; `tonielpro520` EU `Mondeo Hybrid Estate` (`cb5a3dc0...`) retained in outreach queue.
  - `Escort`: `69eb7115...` (`1986 Mk4` gen mismatch) demoted; `8bbe14e986bb4e4baea402a611eb68e8` (`Ford Escort Mk6 1.8 16v` by `gui123sparda`, `236,472` faces) **rejected after hi-res visual review** due to custom bronze "fangs" tuned bumper, halo lighting, and gold wheels.
  - `Ranger`: `61e6e01e...` (`1,586`f) demoted for low quality; `stephengold/jme-vehicles` upstream `dade78dc...` returns **`HTTP 404`**; `fffd6f07...` (`Ranger Raptor`, `983k`f) has T6.2 Raptor trim mismatch & faceted shading.
  - `Tourneo Connect`: `ef441fcc...` (`Mk1`) wrong gen; `8d6747a5...` (`Transit Connect`) has panel-van sides and a prominent windshield/roof scan tear.
  - `Fiesta`: `b7985ec506bb45efa59dce5ad374946f` (`2017` UK Mk8 by `agentmooshroom5`) & `776528c6aadc4a3ba52600944dab77c9` (`2015 C-Max` by `agentmooshroom5`) are **`CC BY-NC`** (outreach required); `ddiaz-design` Fiestas (`1baa5c51`, `44a06a21`, `5f560740`, `890f9f3c`) are `by-nc-sa` + NFS/Forza rips; `ActsOfDoge` S-Max (`3899745f`) states `"Source = ATS / GMOD"`; `dimenxioner.com` Transit Custom (`8d2529f4`) is AI-distorted.

### 6.3 Ready-to-Send Creator Outreach Kit & Consolidated Tracking Register
- Individual ready-to-send permission requests covering **public interactive WebGL display, Blender optimization/modification, browser `.glb` delivery, and attribution** (targeting authentic creators **`agentmooshroom5`**, **`dejomiletic` (`Dejo`)**, **`EzoYEAHH`**, **`ImperialBlue3D`**, **`Savelliy 07`**, and **`devPilot0615`** — with `niev`, `MattDoesBlender`, `tonielpro520`, and `Merc_TV` permanently excluded/downgraded) are maintained alongside a consolidated tracking register in [`CREATOR_CLEARANCE_OUTREACH_KIT.md`](CREATOR_CLEARANCE_OUTREACH_KIT.md) and [`CREATOR_OUTREACH_REGISTER.csv`](CREATOR_OUTREACH_REGISTER.csv). Zero replies or permissions have been obtained yet.

### 6.4 Alternative AI-to-3D + Blender 5.3.0, Open-Repo & Variant Engineering Audit (`$0`-Spend Paths)
- **Clean-Room Parametric Scripting (Withheld):** Earlier parametric `Streetka` script (`56 KB`) was rejected as simplified/synthetic geometry.
- **Open-Source Repository Extraction (`stephengold/jme-vehicles` -> `assets/poc/ford-ranger-jme-pjpk-2010.glb`):** Decoded `mauro.zampaoli` `CC BY 4.0` `pickup.j3o` + `wheel.j3o` (`24,017` tris) via OpenJDK 17 (`DumpJ3o`), flipped glTF UVs, rebuilt tinted glass/clearcoat/wheels in Blender `5.3.0`, and validated (`464.88 KB`, `0` errors). Visually clean, **but withheld from final `2013 3.2L` Ranger acceptance** due to `2009–2011 PJ/PK` generation lag vs `2013` UK `T6`.
- **Free AI Multi-View / Image-to-3D PoC (`CC0` `2018 Ford Kuga` -> `assets/poc/ford-kuga-ai3d-poc.glb` & `assets/poc/ford-kuga-hunyuan2mv-raw.glb`):** `TRELLIS` single-view automated refinement (`41,133` tris) was **visually REJECTED (`poc_rejected_for_final_showroom`)** due to sawtooth seam triangles and frozen photo reflections. The untouched `tencent/Hunyuan3D-2mv` white mesh (`ford-kuga-hunyuan2mv-raw.glb`, `304,662` tris, `0` UVs/materials, `H/L = 0.429` vs real `0.376`) is preserved strictly as an experimental volume reference; targeted manual quad retopology over it (`16–22 hrs`) takes roughly as long or slightly longer than clean-room orthographic Sub-D modeling (`14–20 hrs`, see [`KUGA_AND_VARIANT_ENGINEERING_STUDY.md`](KUGA_AND_VARIANT_ENGINEERING_STUDY.md)).
- **Variant Adaptation Engineering (`C-MAX -> Grand C-MAX` & Passenger Vans):** Accurate `C-MAX -> Grand C-MAX` adaptation under `Dejo`'s `CC BY 4.0` license requires B-pillar-back structural rebuilding (`+140 mm` wheelbase shift, twin sliding doors + external slide rail, taller D-pillar/upright tailgate, `~8–12 hrs`), while `Tourneo Custom` (`V362`) and `Transit Tourneo` (`V363`) remain strictly non-interchangeable platforms.
