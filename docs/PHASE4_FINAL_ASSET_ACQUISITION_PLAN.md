# Ford Intelligence — Asset Acquisition, Tooling & Acceptance Playbook (Reconciled v1.3.0)

**Original Baseline Date:** 2026-11-29 | **Reconciled State:** 2026-12-01 (`vehicles.json v1.3.0`, **`$0` Commercial Spend**)  
**Current Local Asset State:** **`6 / 23` Native GLBs Bundled, Blender `5.3.0` Reconstructed & `gltf-transform` Validated** (`Mustang` luxury benchmark; `Focus`, `C-MAX`, `EcoSport` PBR/wheel-rig reconstructed; `Edge`, `Galaxy` disclosed photogrammetry scans; `4 / 23` rigged), **`17 / 23` Remaining Unacquired / Outreach / Disqualified** (`0` unapproved purchases executed).

---

## 1. Sketchfab Account Setup, API Credentials & Local Security Protocol

Sketchfab's authenticated download endpoint (`/v3/models/{uid}/download`) requires an authorized personal Sketchfab API token (`HTTP 401 Unauthorized` unauthenticated). Token acquisition succeeded locally for ingesting the `6` clean `CC BY 4.0` vehicles (`fetch_sketchfab_assets.py`); **`SKETCHFAB_API_TOKEN` is never committed, logged, or exposed via `NEXT_PUBLIC_`**.

```powershell
$env:SKETCHFAB_API_TOKEN = Read-Host -Prompt "Enter Sketchfab API Token" -AsSecureString |
  ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
cd "c:\Users\Syed Tahir Ahamed R\Downloads\FORD\ford-intelligence"
python scripts/fetch_sketchfab_assets.py
```

---

## 2. Blender `5.3.0` & glTF Optimization Tooling Setup

- **Verified On Host:** **`@gltf-transform/cli 4.5.1`** (`scripts/optimize_glb.mjs` discrete `prune -> webp --quality 90 -> meshopt --level high` pipeline) and **`Blender 5.3.0`** (`reconstruct_native_glbs.py` + `inspect_glb_blender.py --render`).
- **Completed Bundled Native GLBs (`6 / 23` — All Reconstructed & Validated):**
  1. **Mustang** (`dd436556`, `Mustang_GT 2018` by `Demonic Arts / Jesterz86`, `CC BY 4.0`) — `2,948,780 B` (`accepted_luxury_benchmark`, PBR clearcoat + rigged `Steer_FL/FR` -> `Wheel_FL..RR` + calipers + steering wheel + lights).
  2. **Focus** (`9a4b0859`, `Ford Focus ST (MK3)` by `Savelliy 07`, `CC BY 4.0`) — `1,482,464 B` (`accepted_pbr_reconstructed`, 69 semantic materials + rigged wheels/lights).
  3. **EcoSport** (`ee25f381`, `Ford ecosport 2014` by `ithaishabarcelo`, `CC BY 4.0`) — `1,383,692 B` (`accepted_pbr_reconstructed`, decomposed from 6,309 single-material clay islands into 11 PBR slots + rigged wheels/lights).
  4. **C-MAX** (`ae21290e`, `2013 Ford C-max Titanium` by `Dejo`, `CC BY 4.0`) — `204,380 B` (`accepted_pbr_reconstructed`, sculpted 5-twin-spoke alloys + ventilated rotors + rigged wheels/lights).
  5. **Edge** (`a4335a8e`, `2016 Ford Edge Titanium Photoscan` by `Giz`, `CC BY 4.0`) — `567,112 B` (`accepted_with_disclosures`, dirt apron trimmed, panoramic roof/windshield glazed; fixed scan wheels/swatch).
  6. **Galaxy** (`506f0da0`, `3D Scanned Ford Galaxy (2006)` by `agentmooshroom5`, `CC BY 4.0`) — `319,976 B` (`accepted_with_disclosures`, pitch leveled, asphalt skirt/floating shard removed, roof sealed; fixed scan wheels/swatch; supersedes rejected 2000 Mk1 `ab609c73`).

---

## 3. Reconciled Disposition of Disqualified Tier-B Candidates (`$0` Spent)

Earlier November 29 drafts listed unverified Sketchfab uploaders in Tier-B pending confirmation. Subsequent Sketchfab v3 portfolio & bio audits **permanently disqualified** those sources:
- **`Merc_TV` (`szymonpasterczyk`):** Bio admits importing from `BeamNG.Drive`, `Assetto Corsa`, `GTA San Andreas`, and `FS19`. **Excluded** for `Fiesta` (`b57e5114`), `KA` (`d2b74e92`), `S-MAX` (`6afccb04`), `EU Fusion` (`f77e06a8`), `Tourneo Connect Mk1` (`ef441fcc`), and `Puma Mk1` (`d9d718ea`).
- **`tonielpro520`:** Bio states `[I DON'T TAKE REQUESTS.]` + Roblox links with external automotive press photos (`diariomotor.com`, `autofacil.es`). **Downgraded** for `Ka+` (`5880bbbd`) and `Mondeo` (`cb5a3dc0`).
- **`MattDoesBlender` / `Tyler_Dave`:** Bio states `99.98% dead` and points to admitted repainter `Tyler_Dave`. **Excluded** for `S-MAX` (`900de161`).
- **`niev`:** Bio admits *"I did not make any of these models"*. **Permanently excluded** (`KA` `434d5030` & Transit uploads).
- **Regional / Gen / AI / Low-Poly Exclusions:** `Kuga` (`439bad60` US 2013 Escape + rejected `ford-kuga-ai3d-poc.glb`), `Puma` (`9ba54b07` 2025 Hunyuan3D AI & Forza `okbrobye`), `Escort` (`69eb7115` 1986 Mk4 & bronze-tuned `8bbe14e9`), `Ranger` (`61e6e01e` 1,586f blockout & `fffd6f07` Raptor; clean `CC BY 4.0` `2010 PJ/PK` `jme-vehicles` extract archived in `assets/poc/ford-ranger-jme-pjpk-2010.glb` and held on `2013 T6` gen lag).

---

## 4. Reconciled Acquisition Path for the `17` Remaining Models (`$0` Spent — No Unapproved Purchases)

All outreach templates, exact creator channels, and tracking state are maintained in [`CREATOR_CLEARANCE_OUTREACH_KIT.md`](CREATOR_CLEARANCE_OUTREACH_KIT.md) and [`CREATOR_OUTREACH_REGISTER.csv`](CREATOR_OUTREACH_REGISTER.csv). Engineering & variant rules are detailed in [`KUGA_AND_VARIANT_ENGINEERING_STUDY.md`](KUGA_AND_VARIANT_ENGINEERING_STUDY.md).

| Model (`Rows`) | Current Disposition | Free Outreach / Adaptation Path (`$0` Unless Approved) | Commercial SKU Audit & Licensing Gate (`$0` Spent) |
|---|---|---|---|
| **Fiesta** (`6,508`) | Priority #1 Creator Outreach | Ready-to-send permission request to **`agentmooshroom5`** via BeamNG [`threads/102034`](https://www.beamng.com/threads/102034/) for `2017` Mk8 scan (`b7985ec5`, `CC BY-NC` -> public WebGL/optimization/browser `.glb` grant) | `2224016` (`$199`) — *Official Ford Licensed / WebGL DRM gated; unapproved* |
| **Kuga** (`2,208`) | Experimental Raw Ref Held / Blender Clean-Room | Retained [`ford-kuga-hunyuan2mv-raw.glb`](../assets/poc/ford-kuga-hunyuan2mv-raw.glb) (`304k` tris, white) as viewport reference only; clean-room orthographic Sub-D (`14–20 hrs`) or `Savelliy 07` outreach (`$0`) | `1066820` (`$199`) — *Official Ford Licensed / WebGL DRM gated; unapproved* |
| **Ka+** (`523`) | Bespoke Blender / Search | Clean-room Blender B562 hatch (`12–16 hrs`) | `1272497` (`$199`) — *Official Ford Licensed / WebGL DRM gated; unapproved* |
| **Mondeo** (`512`) | Bespoke Blender / Creator Inquiry | Clean-room Blender Mk5 Estate/Hatch (`14–20 hrs`) + `Savelliy 07` inquiry | `2224174` (`$199`) — *WebGL DRM / Ford brand gated; unapproved* |
| **B-MAX** (`350`) | Bespoke Blender / Creator Inquiry | Clean-room B232 pillarless sliding-door build (`12–16 hrs`) + `ImperialBlue3D` inquiry | `687337` (`$199`) — *WebGL DRM / Ford brand gated; unapproved* |
| **S-MAX** (`294`) | Bespoke Blender / Creator Inquiry | Clean-room CD539 Mk2 MPV build (`14–18 hrs`) + `Savelliy 07` inquiry | `2224239` (`$199`) / `524833` (`$89` Official Ford) — *unapproved* |
| **Grand C-MAX** (`247`) | Lawful `CC BY 4.0` Adaptation + `Dejo` Outreach | **Permitted `CC BY 4.0` B-pillar-back architectural rebuild** from `Dejo` C-MAX (`+140 mm` WB, twin sliding doors & external slide track, upright tailgate/D-pillar, horizontal lamps; `~8–12 hrs`) + `dejomiletic` inquiry | `1288654` (`$199`) — *unapproved* |
| **KA** (`197`) | Creator Commission / Bespoke Blender | `EzoYEAHH` Patreon inquiry + `devPilot0615` inquiry or clean-room `2009–2016` Mk2 (`10–14 hrs`) | `833974` (`$69` Official Ford — editorial default; unapproved) |
| **Puma** (`79`) | Bespoke Blender / Creator Inquiry | Clean-room `2019–2020` Mk2 crossover (`14–18 hrs`) + `Savelliy 07` inquiry | `1838248` (`$169`) / `1648028` (`$129`) / `2224219` (`$199`) — *Official Ford gated* |
| **Tourneo Custom** (`69`) | Independent `V362` Passenger Van | Clean-room Blender `V362` glazed 8/9-seat low-roof MPV (`14–20 hrs`); never merge with `V363` Transit | `1978492` (`$199`) — *Unique to Tourneo Custom; Official Ford gated* |
| **Grand Tourneo Connect** (`57`) | Mk2 LWB `+400 mm` Extension | Derive LWB (`4,818 mm`, `3,062 mm` WB, 3rd-row glass) cleanly from clean-room Mk2 SWB; **2022+ Mk3 (`1810246`, `2224248`) permanently excluded** | `N/A-Mk2-LWB` (no accurate `2014–2020` Mk2 LWB SKU on TurboSquid) |
| **Tourneo Connect** (`32`) | Bespoke Blender / Creator Inquiry | Clean-room `2014–2020` Mk2 SWB glazed passenger LAV (`12–16 hrs`) + `ImperialBlue3D` inquiry | `1285033` (`$199`) — *Official Ford gated; distinct from `1810246`* |
| **Fusion** *(EU JU2)* (`16`) | Creator Inquiry / Bespoke Blender | `EzoYEAHH` Patreon inquiry or clean-room `2004–2011` tall-hatch (`10–14 hrs`); US Fusion excluded | `1968246` (`~$20–$75` tier) — *WebGL DRM gated* |
| **Streetka** (`2`) | Creator Commission / Bespoke Blender | `EzoYEAHH` Patreon inquiry or clean-room roadster (`12–20 hrs`) | **`199511` (`$350`) PERMANENTLY EXCLUDED (`Editorial-Only`)** |
| **Escort** (`1`) | Creator Commission / Bespoke Blender | `EzoYEAHH` Patreon commission for `1996` Mk6 or clean-room Mk6 (`12–16 hrs`) | `2266120` (`$129–$199` tier) — *WebGL/brand gated* |
| **Ranger** (`1`) | Creator Hire / T6 Clean-Room (`PJ/PK` Archived) | `ImperialBlue3D` Discord (`thenightcomesdown`) mid-poly T6 quote OR clean-room `2013` T6; `2010 PJ/PK` JME PoC retained in `assets/poc/` only | `2224220` (`$199`) — *WebGL/brand gated* |
| **Transit Tourneo** (`1`) | Independent `V363` Minibus | Clean-room `2014 2.2L` `V363` glazed minibus (`16–22 hrs`); never reuse `V362` `Tourneo Custom` or cargo panel vans | Distinct `Ford Transit Medium Passenger 2014` (`NOT 1978492`) |
