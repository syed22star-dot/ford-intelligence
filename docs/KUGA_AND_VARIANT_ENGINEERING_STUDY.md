# Ford Intelligence — Kuga Hunyuan3D Retopology & Variant Engineering Study

**Study Date:** 2026-12-01  
**Experimental Archives Preserved:**
- [`assets/poc/ford-kuga-hunyuan2mv-raw.glb`](../assets/poc/ford-kuga-hunyuan2mv-raw.glb) (`8,186,784 B` — raw `tencent/Hunyuan3D-2mv` multi-view output, untouched)
- [`assets/poc/ford-kuga-ai3d-poc.glb`](../assets/poc/ford-kuga-ai3d-poc.glb) (`269.5 KB` — rejected `TRELLIS` automated refinement PoC)
- [`assets/poc/ford-ranger-jme-pjpk-2010.glb`](../assets/poc/ford-ranger-jme-pjpk-2010.glb) (`464.88 KB` — archived `CC BY 4.0` `2009–2011 PJ/PK` Ranger, held on gen lag vs `2013 T6`)

---

## 1. Priority 2 — Ford Kuga (`2,208` Listings): Hunyuan3D-2mv Topology Audit & Effort Comparison

### 1.1 Empirical Blender `5.3.0` Inspection of `ford-kuga-hunyuan2mv-raw.glb`
Direct mesh inspection in Blender `5.3.0` measured the retained multi-view mesh as follows:

| Metric | Observed Measurement (`ford-kuga-hunyuan2mv-raw.glb`) | UK `2017–2019` Kuga Mk2 Facelift Target (`C520`) | Engineering Implication |
|---|---|---|---|
| **Topology** | `304,662` triangles, `152,245` vertices, `0` quads, `2` islands, `1` mesh (`geometry_0`) | Clean quad-dominant Sub-D edge loops (`40k–85k` tris) | Dense isotropic marching-cubes triangle soup — zero automotive panel edge flow |
| **Manifoldness** | `0` non-manifold edges, `0` boundary edges | Clean closed solids per separable assembly | Watertight guide shell, **but wheels, tyres, body, glazing, grille & mirrors are fused into one solid** |
| **Materials & UVs** | `0` material slots, `0` UV layers (`raw_hy2mv_white_*.png`) | `10–25` semantic PBR slots (Clearcoat Paint, Tinted Glass, Gloss/Matte Trim, Chrome, Alloy, Tyre, LEDs) | Automated Z-threshold/normal classifiers reproduce sawtooth seams; manual seam loops required |
| **Dimensions & Proportions** | Raw bbox `0.9605 × 1.9537 × 0.8383` -> **`L/W = 2.034`**, **`H/L = 0.429`** | `4.524 m L × 1.838 m W (body) / 2.077 m (mirrors) × 1.701 m H`, `2.690 m` WB -> **`L/W = 2.178`**, **`H/L = 0.376`** | Two-view perspective foreshortening makes the raw mesh **~7% stubbier / ~14% taller** than real Kuga; direct Shrinkwrap without lattice correction yields inaccurate proportions |
| **Bilateral Symmetry** | Mirror-X median asym `0.00024` diag, P95 `0.00187`, max `0.02662` (`~6.2 cm` at car scale) | Strict `X=0` mirror symmetry on outer body | Manual retopology must enforce Blender `Mirror` modifier over one half |

### 1.2 Targeted Retopology Workflow Requirements (If Using Hunyuan3D-2mv as Reference)
To elevate `ford-kuga-hunyuan2mv-raw.glb` to luxury showroom parity (`Mustang` / `Focus` tier) **without repeating destructive automated face-classification**:
1. **3D Lattice Proportion Correction (`~1–2 hrs`):** Align and cage-deform the raw mesh to verified `2017–2019 UK Kuga Mk2 Facelift` orthographic blueprint dimensions (`4.524 m L`, `2.690 m WB`, `1.701 m H`, corrected beltline/wheel-arch rake).
2. **Manual Half-Body Quad Retopology + Crease Loops (`~7–9 hrs`):** Build clean Sub-D quad flow with `Mirror + Shrinkwrap` over the corrected guide shell, placing deliberate edge-loop creases at hood shutlines, doors, wheel arches, hexagonal front grille opening, tailgate recess, and window pillars.
3. **Component Separation & Recessed Detailing (`~4–6 hrs`):** Separate/extrude recessed tinted glazing, headlight projector bowls/DRL strips, tail-lamp housings, hexagonal trapezoidal upper/lower grilles, wing mirrors, roof rails, door handles, and a dark interior cabin liner.
4. **Independent Wheel/Brake Rig + UVs + PBR (`~4–5 hrs`):** Delete fused raw wheels cleanly, model `18"` twin-spoke alloy rims + tyres + brake rotors/calipers + `Steer_FL/FR` -> `Wheel_FL..RR` hierarchy, unwrap clean UVs, and calibrate PBR clearcoat shaders (`reconstruct_native_glbs` standard).

### 1.3 Effort & Risk Comparison Before Proceeding
| Acquisition Option | Estimated Effort / Cash Cost | Geometric & Legal Risk | Recommendation |
|---|---|---|---|
| **Option A — Targeted Manual Blender Retopology over Hunyuan3D-2mv Guide** | **`16–22 hrs`** manual Blender (`$0` cash) | Moderate distortion risk unless fully corrected against Kuga blueprints; clean-room topology once retopologized, though retopo over blurred marching-cubes arches takes slightly longer than box-modeling cleanly | **Use Hunyuan3D-2mv only as secondary 3D viewport visual volume reference**, not as Shrinkwrap cage where creases are blurred |
| **Option B — Clean-Room Orthographic Sub-D Modelling in Blender `5.3.0`** | **`14–20 hrs`** manual Blender (`$0` cash) | **Zero IP/licensing ambiguity** (`CC0`/proprietary internal build), accurate `2017` UK `C520` proportions from frame 1, clean `~55k`-tri multi-material clearcoat & wheel rig | **Preferred `$0`-spend engineering path** if creator outreach fails or commercial spend remains unapproved |
| **Option C — Creator Outreach (`Savelliy 07` / `agentmooshroom5` / `EzoYEAHH`)** | **`1–2 weeks` wait** (`$0` if waived, or indie fee upon approval) | Dependent on creator availability/catalog | **Dispatched alongside Option B planning** (no purchase without approval) |
| **Option D — Commercial TurboSquid SKU `1066820` (`2017 Kuga`) / `2224159`** | **`~$199 USD`** (`$0` spent — blocked) | Carries **Official Ford Licensed Product** case-by-case commercial review + Standard RF **unencrypted `.glb` WebGL delivery restriction** | **Hold / Not recommended** unless Enterprise/brand clearance and asset DRM are explicitly budgeted |

---

## 2. Priority 3 — Technically Accurate, Legally Permitted Variant Adaptations

> **Strict Architectural Integrity Rule:** Do **not** uniformly scale full-body geometry (`Scale Y`) to fake an LWB vehicle (which turns circular wheel arches into ovals and stretches front doors/bonnets), and do **not** relabel distinct platforms or generations.

### 2.1 `C-MAX` (`542` Rows) -> `Grand C-MAX` (`247` Rows) — Lawful `CC BY 4.0` Adaptation Study

**Legal Basis:** `assets/vehicles/ford-c-max.glb` (`2013 Ford C-max Titanium`, UID `ae21290ed9724e73abdf7495d1313d4f` by `Dejo`) is licensed under **`CC BY 4.0`**, which **explicitly permits adaptation and derivative works** (`modification: True`, `commercial_use: True`) provided prominent attribution to `Dejo` and clear disclosure of modifications are preserved. *(Outreach is also queued to `dejomiletic` in [`CREATOR_CLEARANCE_OUTREACH_KIT.md`](CREATOR_CLEARANCE_OUTREACH_KIT.md) for direct collaboration.)*

**Empirical Blender `5.3.0` Inspection of `Dejo`'s Base Mesh:**
- Reconstructed dimensions (`ford-c-max.glb`): `2.0384 m W × 4.380 m L × 1.6064 m H`; measured `Wheel_FL` (`Y = -1.2691 m`) to `Wheel_RL` (`Y = +1.3926 m`) = **`2.662 m` wheelbase** (matching real C-MAX `2,648 mm`).
- Raw archive (`assets/vehicles/ford-c-max.glb`) splits cleanly into `29` discrete object parts including a separate front clip (`Object_31`, `6,394` tris) and rear body shell (`Object_29`, `5,018` tris), allowing non-destructive B-pillar-back engineering!

**Mandatory Structural Deltas Required for an Accurate `Grand C-MAX` (`C344 LWB`, `2011–2019`):**
| Feature | 5-Seat `C-MAX` (`2013 Base`) | 7-Seat `Grand C-MAX` (`Required Target`) | Required Blender Operation (No Whole-Body Stretch) |
|---|---|---|---|
| **Wheelbase** | `2,648 mm` (`2.662 m` mesh) | **`2,788 mm`** (`+140 mm`) | Translate `Wheel_RL/RR`, rear brakes, & circular rear wheel-arch ring **`+0.140 m` aft** while preserving circular arch radius (`r = 0.3226 m`) |
| **Overall Length & Height** | `4,380 mm L × 1,610 mm H` | **`4,519 mm L × 1,642–1,684 mm H`** (`+139 mm L`, `+32 to +74 mm H`) | Extend body aft of B-pillar only; raise roof crown & cant rails smoothly past B-pillar (`+45–70 mm` headroom over row 2–3) |
| **Rear Doors** | Conventional hinged doors, upswept rear-quarter beltline | **Dual sliding rear doors** with exposed horizontal external **slide-rail groove** along rear quarter | Rebuild rear door seam vertical at B-pillar & C-pillar; add lower horizontal door sill, recessed side slide track behind door opening, and forward-mounted sliding door handle |
| **Roofline, C/D-Pillar & Tailgate** | Sloped fastback hatch glass, high boomerang tail lamps | Flatter roofline, boxy upright **D-pillar**, larger rectangular **3rd-row quarter window**, wider near-vertical tailgate with **horizontal split-wing tail lamps** | Re-sculpt `Object_29` rear roof/tailgate/D-pillar shell cleanly + rebuild `Light_Taillights` into Grand C-MAX horizontal wrap-around clusters |
| **Estimated Build Time** | Already complete (`accepted_pbr_reconstructed`) | **`~8–12 hrs`** manual Blender GUI rebuild | Reuses A-pillar forward (`~45%` of car) legitimately while delivering genuine Grand C-MAX architecture |

### 2.2 `Tourneo Connect` (`32` Rows) & `Grand Tourneo Connect` (`57` Rows)
- **Dataset Era:** `2014–2020` **Mk2 (`C170/Global C-Car`)** glazed passenger MPV/LAV.
- **Hard Exclusions:**
  1. **`2022+` Mk3 (`TurboSquid 1810246`, `2224248`):** Rebadged VW Caddy platform — **permanently excluded** for both variants.
  2. **`2002–2013` Mk1 (`ef441fcc` by `Merc_TV`):** Generation mismatch + unverified Tier-B importer risk — **excluded**.
  3. **Cargo Panel Vans (`8d6747a5` by `Spiicy`):** Solid blind steel side panels + windshield roof tear — **cannot be relabeled as glazed passenger Tourneo**.
- **Legitimate Variant Adaptation Rule (`Tourneo Connect SWB -> Grand Tourneo Connect LWB`):**
  - If a modifiable clean-room Blender (or cleared permissive-license) **`2014–2020 Mk2 Tourneo Connect` SWB** (`4,418 mm L`, `2,662 mm WB`, `1,852 mm H`) is built first, **Grand Tourneo Connect** (`4,818 mm L`, `3,062 mm WB`, **`+400 mm` wheelbase**) shares the identical front fascia, doors, mirrors, and wheels, while requiring **`+400 mm` insertion strictly inside the rear sliding-door bay + longer 3rd-row side glazing + rearward axle relocation + extended roof rails**. Never scale front overhangs or arches.

### 2.3 `Tourneo Custom` (`69` Rows) vs `Transit Tourneo` (`1` Row) — Separate Vehicle Platforms
- **`Tourneo Custom` (`2015–2019` UK mode):** Ford **`V362`** 1-tonne low-roof (`1,979 mm H`, `4,972 mm` SWB / `5,339 mm` LWB, `2,933 mm` WB) front-wheel-drive MPV with sleek trapezoidal grille and angled headlamps.
- **`Transit Tourneo` (`2014`, `2.2L` Diesel):** Full-size **`V363`** medium-passenger minibus (`5,531–5,981 mm L`, `2,490–2,786 mm` medium/high roof, taller step-up hood & tall vertical halogen headlamps).
- **Engineering Ruling:** **`V362` and `V363` share almost zero exterior body panels.** Never adapt or stretch a `Tourneo Custom` into a `Transit Tourneo` (nor turn an unglazed `Transit` cargo van into a passenger bus without rebuilding pillars, flush passenger glass, and 3-row/4-row seating silhouettes). Each requires an independent blueprint build or distinct verified source.
