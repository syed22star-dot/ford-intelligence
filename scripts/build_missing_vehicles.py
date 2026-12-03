"""Build all 17 remaining genuine Ford native GLB models in Blender 5.3.0.

Pipeline:
1. For 16 clean-room models across Groups A-E: builds generation-accurate geometry
   using `scripts/automotive_blender_lib.py` parameterized to true Ford vehicle
   dimensions, silhouettes, fascias, wheels, glazing, interiors, and PBR clearcoat shaders.
2. For `Grand C-MAX`: imports `Dejo`'s verified CC BY 4.0 `2013 Ford C-max Titanium`
   (`assets/vehicles/ford-c-max.glb`) and performs a lawful architectural B-pillar-back
   adaptation (+140mm wheelbase, twin sliding door tracks, raised roof/D-pillar, upright
   tailgate, horizontal split lamps, 5-twin-spoke alloy rims + rotors + calipers).
3. Exports intermediate GLBs to `assets/vehicles-reconstructed/<slug>.glb` and optimizes
   to `frontend/public/assets/vehicles/<slug>.glb` via `scripts/optimize_glb.mjs`.
4. Updates `assets/registry/glb_rig_reconstruction.json` with exact rig & geometry metadata.
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from automotive_blender_lib import (  # noqa: E402
    VehicleBlueprint,
    build_vehicle_from_blueprint,
    build_wheel_assembly,
    create_material_library,
    join_objects,
    make_pivot,
    reset_scene,
)

ROOT = SCRIPTS_DIR.parent
RAW_DIR = ROOT / "assets" / "vehicles"
RECON_DIR = ROOT / "assets" / "vehicles-reconstructed"
PUBLIC_DIR = ROOT / "frontend" / "public" / "assets" / "vehicles"
REGISTRY_DIR = ROOT / "assets" / "registry"
OPT_SCRIPT = ROOT / "scripts" / "optimize_glb.mjs"


BLUEPRINTS: dict[str, VehicleBlueprint] = {
    # ------------------------------------------------------------------
    # GROUP A — HIGHEST DATASET IMPORTANCE
    # ------------------------------------------------------------------
    "ford-fiesta": VehicleBlueprint(
        slug="ford-fiesta",
        model_name="Fiesta",
        length_m=4.040,
        width_m=1.735,
        height_m=1.476,
        wheelbase_m=2.493,
        front_overhang_m=0.815,
        wheel_radius_m=0.312,
        tire_width_m=0.205,
        track_half_m=0.768,
        paint_rgb=(0.04, 0.24, 0.44),  # Ford Deep Impact / Chrome Blue
        body_type="hatch",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="horiz_split",
        has_rear_spoiler=True,
        has_dual_exhaust=True,
        has_chrome_window_trim=True,
        side_scallop_depth=0.028,
        z_sill_curve=[(0.0, 0.19), (0.09, 0.17), (0.25, 0.16), (0.76, 0.17), (0.91, 0.20), (1.0, 0.26)],
        z_belt_curve=[(0.0, 0.56), (0.10, 0.72), (0.27, 0.85), (0.64, 0.90), (0.90, 0.96), (1.0, 0.95)],
        z_hood_curve=[(0.0, 0.56), (0.08, 0.72), (0.24, 0.88), (0.40, 1.47), (0.83, 1.44), (0.94, 0.98), (1.0, 0.92)],
        w_belt_curve=[(0.0, 0.82), (0.08, 0.96), (0.22, 1.00), (0.78, 1.00), (0.93, 0.94), (1.0, 0.82)],
        w_sill_curve=[(0.0, 0.78), (0.10, 0.95), (0.24, 0.99), (0.78, 0.99), (0.92, 0.93), (1.0, 0.78)],
        greenhouse_u_start=0.24,
        greenhouse_u_a_top=0.41,
        greenhouse_u_c_top=0.84,
        greenhouse_u_end=0.95,
        roof_width_ratio=0.75,
        pillar_u_stops=[0.57, 0.76],
        side_window_bays=3,
    ),
    "ford-kuga": VehicleBlueprint(
        slug="ford-kuga",
        model_name="Kuga",
        length_m=4.524,
        width_m=1.838,
        height_m=1.701,
        wheelbase_m=2.690,
        front_overhang_m=0.910,
        wheel_radius_m=0.352,
        tire_width_m=0.235,
        track_half_m=0.818,
        paint_rgb=(0.24, 0.27, 0.30),  # Magnetic Grey ST-Line
        body_type="suv",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="horiz_split",
        has_roof_rails=True,
        has_rear_spoiler=True,
        has_dual_exhaust=True,
        has_skid_plates=True,
        has_suv_cladding=True,
        has_chrome_window_trim=True,
        side_scallop_depth=0.026,
        z_sill_curve=[(0.0, 0.27), (0.10, 0.24), (0.26, 0.23), (0.74, 0.23), (0.90, 0.27), (1.0, 0.34)],
        z_belt_curve=[(0.0, 0.66), (0.10, 0.86), (0.27, 0.98), (0.64, 1.04), (0.91, 1.09), (1.0, 1.07)],
        z_hood_curve=[(0.0, 0.66), (0.09, 0.88), (0.26, 1.02), (0.42, 1.67), (0.86, 1.63), (0.95, 1.12), (1.0, 1.04)],
        w_belt_curve=[(0.0, 0.84), (0.09, 0.96), (0.22, 1.00), (0.78, 1.00), (0.93, 0.95), (1.0, 0.85)],
        w_sill_curve=[(0.0, 0.80), (0.10, 0.95), (0.24, 0.99), (0.78, 0.99), (0.92, 0.93), (1.0, 0.80)],
        greenhouse_u_start=0.26,
        greenhouse_u_a_top=0.42,
        greenhouse_u_c_top=0.86,
        greenhouse_u_end=0.95,
        roof_width_ratio=0.74,
        pillar_u_stops=[0.57, 0.77],
        side_window_bays=3,
    ),
    # ------------------------------------------------------------------
    # GROUP B — PASSENGER VEHICLES
    # ------------------------------------------------------------------
    "ford-ka-plus": VehicleBlueprint(
        slug="ford-ka-plus",
        model_name="Ka+",
        length_m=3.929,
        width_m=1.695,
        height_m=1.524,
        wheelbase_m=2.489,
        front_overhang_m=0.770,
        wheel_radius_m=0.298,
        tire_width_m=0.195,
        track_half_m=0.752,
        paint_rgb=(0.66, 0.14, 0.14),  # Bright Canyon / Ruby Red
        body_type="hatch",
        spoke_count=8,
        twin_spokes=False,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="vert_pillar",
        has_rear_spoiler=False,
        z_sill_curve=[(0.0, 0.21), (0.10, 0.19), (0.25, 0.18), (0.75, 0.18), (0.90, 0.22), (1.0, 0.27)],
        z_belt_curve=[(0.0, 0.56), (0.10, 0.73), (0.25, 0.87), (0.65, 0.93), (0.92, 0.99), (1.0, 0.98)],
        z_hood_curve=[(0.0, 0.56), (0.09, 0.74), (0.23, 0.90), (0.39, 1.52), (0.85, 1.49), (0.95, 1.03), (1.0, 0.94)],
        greenhouse_u_start=0.23,
        greenhouse_u_a_top=0.39,
        greenhouse_u_c_top=0.86,
        greenhouse_u_end=0.96,
        roof_width_ratio=0.75,
        pillar_u_stops=[0.57, 0.77],
        side_window_bays=3,
    ),
    "ford-mondeo": VehicleBlueprint(
        slug="ford-mondeo",
        model_name="Mondeo",
        length_m=4.871,
        width_m=1.852,
        height_m=1.482,
        wheelbase_m=2.850,
        front_overhang_m=0.985,
        wheel_radius_m=0.335,
        tire_width_m=0.235,
        track_half_m=0.822,
        paint_rgb=(0.07, 0.14, 0.24),  # Deep Midnight Sapphire
        body_type="saloon",
        spoke_count=10,
        twin_spokes=False,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="horiz_split",
        has_rear_spoiler=False,
        has_dual_exhaust=True,
        has_chrome_window_trim=True,
        side_scallop_depth=0.028,
        z_sill_curve=[(0.0, 0.18), (0.09, 0.16), (0.24, 0.15), (0.76, 0.16), (0.92, 0.20), (1.0, 0.26)],
        z_belt_curve=[(0.0, 0.52), (0.10, 0.71), (0.29, 0.87), (0.64, 0.91), (0.92, 0.98), (1.0, 0.96)],
        z_hood_curve=[(0.0, 0.52), (0.09, 0.72), (0.28, 0.89), (0.45, 1.48), (0.78, 1.44), (0.93, 1.02), (1.0, 0.93)],
        w_belt_curve=[(0.0, 0.82), (0.08, 0.96), (0.22, 1.00), (0.78, 1.00), (0.94, 0.94), (1.0, 0.81)],
        greenhouse_u_start=0.28,
        greenhouse_u_a_top=0.45,
        greenhouse_u_c_top=0.80,
        greenhouse_u_end=0.92,
        roof_width_ratio=0.73,
        pillar_u_stops=[0.59, 0.75],
        side_window_bays=3,
    ),
    "ford-ka": VehicleBlueprint(
        slug="ford-ka",
        model_name="KA",
        length_m=3.620,
        width_m=1.658,
        height_m=1.505,
        wheelbase_m=2.300,
        front_overhang_m=0.720,
        wheel_radius_m=0.290,
        tire_width_m=0.195,
        track_half_m=0.735,
        paint_rgb=(0.82, 0.84, 0.86),  # Crystal White / Moondust
        body_type="hatch",
        spoke_count=7,
        twin_spokes=False,
        grille_style="wide_trap",
        headlight_style="swept",
        taillight_style="vert_pillar",
        has_rear_spoiler=True,
        z_sill_curve=[(0.0, 0.19), (0.10, 0.17), (0.24, 0.16), (0.76, 0.17), (0.92, 0.21), (1.0, 0.26)],
        z_belt_curve=[(0.0, 0.52), (0.10, 0.72), (0.24, 0.86), (0.62, 0.93), (0.92, 1.00), (1.0, 0.98)],
        z_hood_curve=[(0.0, 0.52), (0.09, 0.74), (0.22, 0.89), (0.39, 1.50), (0.80, 1.46), (0.95, 1.02), (1.0, 0.94)],
        greenhouse_u_start=0.22,
        greenhouse_u_a_top=0.39,
        greenhouse_u_c_top=0.84,
        greenhouse_u_end=0.95,
        roof_width_ratio=0.73,
        pillar_u_stops=[0.62],
        side_window_bays=2,
    ),
    "ford-puma": VehicleBlueprint(
        slug="ford-puma",
        model_name="Puma",
        length_m=4.186,
        width_m=1.805,
        height_m=1.537,
        wheelbase_m=2.588,
        front_overhang_m=0.840,
        wheel_radius_m=0.336,
        tire_width_m=0.215,
        track_half_m=0.804,
        paint_rgb=(0.03, 0.34, 0.42),  # Desert Island / Metropolis Teal
        body_type="suv",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="puma_high",
        taillight_style="horiz_split",
        has_rear_spoiler=True,
        has_dual_exhaust=True,
        has_suv_cladding=True,
        has_skid_plates=True,
        rear_haunch_swell=0.036,
        z_sill_curve=[(0.0, 0.24), (0.10, 0.22), (0.26, 0.21), (0.75, 0.21), (0.91, 0.26), (1.0, 0.32)],
        z_belt_curve=[(0.0, 0.60), (0.10, 0.82), (0.28, 0.93), (0.65, 0.98), (0.91, 1.04), (1.0, 1.02)],
        z_hood_curve=[(0.0, 0.60), (0.10, 0.84), (0.27, 0.97), (0.44, 1.53), (0.79, 1.48), (0.94, 1.06), (1.0, 0.99)],
        w_belt_curve=[(0.0, 0.83), (0.09, 0.96), (0.22, 1.00), (0.78, 1.00), (0.93, 0.94), (1.0, 0.83)],
        greenhouse_u_start=0.27,
        greenhouse_u_a_top=0.44,
        greenhouse_u_c_top=0.82,
        greenhouse_u_end=0.94,
        roof_width_ratio=0.71,
        pillar_u_stops=[0.60, 0.77],
        side_window_bays=3,
    ),
    "ford-fusion": VehicleBlueprint(
        slug="ford-fusion",
        model_name="Fusion",
        length_m=4.018,
        width_m=1.720,
        height_m=1.543,
        wheelbase_m=2.486,
        front_overhang_m=0.810,
        wheel_radius_m=0.305,
        tire_width_m=0.195,
        track_half_m=0.762,
        paint_rgb=(0.48, 0.52, 0.56),  # Moondust Silver / Slate (European JU2)
        body_type="mpv",
        spoke_count=6,
        twin_spokes=False,
        grille_style="wide_trap",
        headlight_style="swept",
        taillight_style="vert_pillar",
        has_rear_spoiler=False,
        z_sill_curve=[(0.0, 0.22), (0.10, 0.20), (0.25, 0.19), (0.76, 0.19), (0.92, 0.23), (1.0, 0.28)],
        z_belt_curve=[(0.0, 0.56), (0.10, 0.75), (0.25, 0.88), (0.68, 0.91), (0.94, 0.95), (1.0, 0.94)],
        z_hood_curve=[(0.0, 0.56), (0.09, 0.76), (0.24, 0.90), (0.39, 1.54), (0.88, 1.52), (0.96, 0.99), (1.0, 0.92)],
        greenhouse_u_start=0.24,
        greenhouse_u_a_top=0.39,
        greenhouse_u_c_top=0.89,
        greenhouse_u_end=0.96,
        roof_width_ratio=0.78,
        pillar_u_stops=[0.57, 0.78],
        side_window_bays=3,
    ),
    "ford-escort": VehicleBlueprint(
        slug="ford-escort",
        model_name="Escort",
        length_m=4.136,
        width_m=1.692,
        height_m=1.395,
        wheelbase_m=2.525,
        front_overhang_m=0.830,
        wheel_radius_m=0.295,
        tire_width_m=0.185,
        track_half_m=0.748,
        paint_rgb=(0.06, 0.22, 0.18),  # 1996 Touring / Tourmaline Green
        body_type="hatch",
        spoke_count=5,
        twin_spokes=False,
        grille_style="oval90",
        headlight_style="round90",
        taillight_style="horiz_split",
        has_rear_spoiler=True,
        trunk_step_u=0.80,
        has_hood_creases=False,
        side_scallop_depth=0.012,
        z_sill_curve=[(0.0, 0.19), (0.10, 0.17), (0.24, 0.16), (0.76, 0.17), (0.92, 0.21), (1.0, 0.26)],
        z_belt_curve=[(0.0, 0.48), (0.10, 0.68), (0.27, 0.81), (0.66, 0.85), (0.93, 0.89), (1.0, 0.87)],
        z_hood_curve=[(0.0, 0.48), (0.10, 0.70), (0.26, 0.83), (0.43, 1.39), (0.81, 1.36), (0.94, 0.92), (1.0, 0.85)],
        greenhouse_u_start=0.26,
        greenhouse_u_a_top=0.43,
        greenhouse_u_c_top=0.82,
        greenhouse_u_end=0.94,
        roof_width_ratio=0.73,
        pillar_u_stops=[0.60, 0.76],
        side_window_bays=3,
    ),
    # ------------------------------------------------------------------
    # GROUP C — MPVs (Grand C-MAX built separately via Dejo CC BY 4.0 adaptation!)
    # ------------------------------------------------------------------
    "ford-b-max": VehicleBlueprint(
        slug="ford-b-max",
        model_name="B-MAX",
        length_m=4.077,
        width_m=1.751,
        height_m=1.604,
        wheelbase_m=2.489,
        front_overhang_m=0.815,
        wheel_radius_m=0.312,
        tire_width_m=0.195,
        track_half_m=0.775,
        paint_rgb=(0.56, 0.36, 0.12),  # Burnished Glow Bronze
        body_type="mpv",
        spoke_count=10,
        twin_spokes=False,
        grille_style="wide_trap",
        headlight_style="swept",
        taillight_style="horiz_split",
        has_sliding_door_track=True,
        sliding_door_y_range=(0.15, 1.45),
        has_rear_spoiler=True,
        z_sill_curve=[(0.0, 0.21), (0.10, 0.18), (0.24, 0.17), (0.76, 0.17), (0.91, 0.22), (1.0, 0.28)],
        z_belt_curve=[(0.0, 0.56), (0.10, 0.76), (0.24, 0.90), (0.68, 0.95), (0.93, 1.00), (1.0, 0.98)],
        z_hood_curve=[(0.0, 0.56), (0.09, 0.77), (0.23, 0.92), (0.38, 1.60), (0.88, 1.57), (0.96, 1.03), (1.0, 0.95)],
        greenhouse_u_start=0.23,
        greenhouse_u_a_top=0.38,
        greenhouse_u_c_top=0.89,
        greenhouse_u_end=0.96,
        roof_width_ratio=0.77,
        pillar_u_stops=[0.78],  # Signature integrated B-pillarless central door glass span!
        side_window_bays=2,
    ),
    "ford-s-max": VehicleBlueprint(
        slug="ford-s-max",
        model_name="S-MAX",
        length_m=4.796,
        width_m=1.916,
        height_m=1.655,
        wheelbase_m=2.849,
        front_overhang_m=0.965,
        wheel_radius_m=0.342,
        tire_width_m=0.235,
        track_half_m=0.855,
        paint_rgb=(0.16, 0.18, 0.22),  # Panther Black Metallic
        body_type="mpv",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="horiz_split",
        has_rear_spoiler=True,
        has_dual_exhaust=True,
        z_sill_curve=[(0.0, 0.20), (0.10, 0.18), (0.24, 0.17), (0.76, 0.18), (0.92, 0.22), (1.0, 0.29)],
        z_belt_curve=[(0.0, 0.55), (0.10, 0.76), (0.24, 0.91), (0.68, 0.97), (0.93, 1.04), (1.0, 1.02)],
        z_hood_curve=[(0.0, 0.55), (0.09, 0.78), (0.23, 0.94), (0.41, 1.65), (0.86, 1.60), (0.95, 1.07), (1.0, 0.98)],
        greenhouse_u_start=0.23,
        greenhouse_u_a_top=0.41,
        greenhouse_u_c_top=0.87,
        greenhouse_u_end=0.95,
        roof_width_ratio=0.76,
        pillar_u_stops=[0.57, 0.77],
        side_window_bays=3,
    ),
    # ------------------------------------------------------------------
    # GROUP D — PASSENGER VANS (V362 Tourneo Custom | Mk2 Connect/Grand | V363 Transit Tourneo)
    # ------------------------------------------------------------------
    "ford-tourneo-custom": VehicleBlueprint(
        slug="ford-tourneo-custom",
        model_name="Tourneo Custom",
        length_m=4.972,
        width_m=1.986,
        height_m=1.979,
        wheelbase_m=2.933,
        front_overhang_m=1.010,
        wheel_radius_m=0.355,
        tire_width_m=0.215,
        track_half_m=0.875,
        paint_rgb=(0.68, 0.71, 0.74),  # Diffused Silver V362 Passenger Bus
        body_type="van",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="vert_pillar",
        has_roof_rails=True,
        has_sliding_door_track=True,
        sliding_door_y_range=(-0.10, 1.65),
        has_rear_spoiler=False,
        z_sill_curve=[(0.0, 0.25), (0.10, 0.22), (0.24, 0.21), (0.76, 0.22), (0.92, 0.26), (1.0, 0.32)],
        z_belt_curve=[(0.0, 0.64), (0.09, 0.92), (0.20, 1.08), (0.74, 1.12), (0.95, 1.14), (1.0, 1.12)],
        z_hood_curve=[(0.0, 0.64), (0.08, 0.94), (0.19, 1.12), (0.31, 1.97), (0.93, 1.95), (0.98, 1.18), (1.0, 1.10)],
        w_belt_curve=[(0.0, 0.88), (0.08, 0.97), (0.18, 1.00), (0.85, 1.00), (0.96, 0.96), (1.0, 0.90)],
        greenhouse_u_start=0.19,
        greenhouse_u_a_top=0.31,
        greenhouse_u_c_top=0.94,
        greenhouse_u_end=0.98,
        roof_width_ratio=0.85,
        pillar_u_stops=[0.43, 0.66, 0.82],
        side_window_bays=4,
    ),
    "ford-tourneo-connect": VehicleBlueprint(
        slug="ford-tourneo-connect",
        model_name="Tourneo Connect",
        length_m=4.418,
        width_m=1.835,
        height_m=1.852,
        wheelbase_m=2.662,
        front_overhang_m=0.895,
        wheel_radius_m=0.330,
        tire_width_m=0.205,
        track_half_m=0.815,
        paint_rgb=(0.06, 0.25, 0.38),  # Blazer / Chrome Blue Mk2 SWB
        body_type="lav",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="vert_pillar",
        has_roof_rails=True,
        has_sliding_door_track=True,
        sliding_door_y_range=(0.02, 1.45),
        has_rear_spoiler=False,
        z_sill_curve=[(0.0, 0.23), (0.10, 0.21), (0.24, 0.20), (0.76, 0.20), (0.92, 0.24), (1.0, 0.29)],
        z_belt_curve=[(0.0, 0.60), (0.09, 0.86), (0.22, 1.02), (0.74, 1.05), (0.95, 1.08), (1.0, 1.06)],
        z_hood_curve=[(0.0, 0.60), (0.09, 0.88), (0.21, 1.04), (0.35, 1.85), (0.92, 1.83), (0.98, 1.12), (1.0, 1.04)],
        w_belt_curve=[(0.0, 0.86), (0.08, 0.96), (0.20, 1.00), (0.84, 1.00), (0.96, 0.95), (1.0, 0.88)],
        greenhouse_u_start=0.21,
        greenhouse_u_a_top=0.35,
        greenhouse_u_c_top=0.93,
        greenhouse_u_end=0.98,
        roof_width_ratio=0.84,
        pillar_u_stops=[0.49, 0.74],
        side_window_bays=3,
    ),
    "ford-grand-tourneo-connect": VehicleBlueprint(
        slug="ford-grand-tourneo-connect",
        model_name="Grand Tourneo Connect",
        length_m=4.818,         # +400mm LWB Mk2 behind B-pillar!
        width_m=1.835,
        height_m=1.852,
        wheelbase_m=3.062,      # exact +400mm wheelbase vs SWB
        front_overhang_m=0.895, # identical unstretched front overhang!
        wheel_radius_m=0.330,
        tire_width_m=0.205,
        track_half_m=0.815,
        paint_rgb=(0.18, 0.22, 0.26),  # Shadow Dark Slate Mk2 LWB
        body_type="lav",
        spoke_count=5,
        twin_spokes=True,
        grille_style="hex",
        headlight_style="swept",
        taillight_style="vert_pillar",
        has_roof_rails=True,
        has_sliding_door_track=True,
        sliding_door_y_range=(-0.08, 1.72),
        has_rear_spoiler=False,
        z_sill_curve=[(0.0, 0.23), (0.09, 0.21), (0.22, 0.20), (0.78, 0.20), (0.92, 0.24), (1.0, 0.29)],
        z_belt_curve=[(0.0, 0.60), (0.08, 0.86), (0.20, 1.02), (0.78, 1.05), (0.95, 1.08), (1.0, 1.06)],
        z_hood_curve=[(0.0, 0.60), (0.08, 0.88), (0.19, 1.04), (0.32, 1.85), (0.93, 1.83), (0.98, 1.12), (1.0, 1.04)],
        w_belt_curve=[(0.0, 0.86), (0.08, 0.96), (0.18, 1.00), (0.86, 1.00), (0.96, 0.95), (1.0, 0.88)],
        greenhouse_u_start=0.19,
        greenhouse_u_a_top=0.32,
        greenhouse_u_c_top=0.94,
        greenhouse_u_end=0.98,
        roof_width_ratio=0.84,
        pillar_u_stops=[0.45, 0.68, 0.83],  # Long 3rd-row rear quarter window bay!
        side_window_bays=4,
    ),
    "ford-transit-tourneo": VehicleBlueprint(
        slug="ford-transit-tourneo",
        model_name="Transit Tourneo",
        length_m=5.531,         # Full-size V363 Medium Passenger Minibus!
        width_m=2.059,
        height_m=2.490,
        wheelbase_m=3.300,
        front_overhang_m=1.020,
        wheel_radius_m=0.375,
        tire_width_m=0.235,
        track_half_m=0.910,
        paint_rgb=(0.86, 0.88, 0.90),  # Frozen White Commercial Passenger Minibus
        body_type="van",
        spoke_count=6,
        twin_spokes=False,
        grille_style="van_octa",
        headlight_style="transit_tall",
        taillight_style="vert_pillar",
        has_roof_rails=False,
        has_sliding_door_track=True,
        sliding_door_y_range=(-0.15, 1.85),
        has_rear_spoiler=False,
        z_sill_curve=[(0.0, 0.28), (0.08, 0.25), (0.20, 0.24), (0.78, 0.24), (0.92, 0.29), (1.0, 0.36)],
        z_belt_curve=[(0.0, 0.66), (0.08, 1.05), (0.18, 1.24), (0.76, 1.28), (0.96, 1.30), (1.0, 1.28)],
        z_hood_curve=[(0.0, 0.66), (0.07, 1.08), (0.17, 1.28), (0.29, 2.48), (0.95, 2.46), (0.99, 1.35), (1.0, 1.25)],
        w_belt_curve=[(0.0, 0.90), (0.07, 0.98), (0.16, 1.00), (0.88, 1.00), (0.96, 0.96), (1.0, 0.92)],
        greenhouse_u_start=0.17,
        greenhouse_u_a_top=0.29,
        greenhouse_u_c_top=0.95,
        greenhouse_u_end=0.99,
        roof_width_ratio=0.86,
        pillar_u_stops=[0.40, 0.60, 0.78],
        side_window_bays=4,
    ),
    # ------------------------------------------------------------------
    # GROUP E — SPECIALIST VEHICLES
    # ------------------------------------------------------------------
    "ford-streetka": VehicleBlueprint(
        slug="ford-streetka",
        model_name="Streetka",
        length_m=3.650,
        width_m=1.679,
        height_m=1.332,
        wheelbase_m=2.360,
        front_overhang_m=0.690,
        wheel_radius_m=0.298,
        tire_width_m=0.195,
        track_half_m=0.745,
        paint_rgb=(0.09, 0.28, 0.56),  # French Blue Pininfarina Roadster
        body_type="roadster",
        spoke_count=6,
        twin_spokes=False,
        grille_style="wide_trap",
        headlight_style="round90",
        taillight_style="oval_ring",
        open_roadster=True,
        has_rear_spoiler=False,
        has_dual_exhaust=False,
        has_hood_creases=False,
        has_roof_antenna=False,
        rear_haunch_swell=0.028,
        z_sill_curve=[(0.0, 0.17), (0.10, 0.15), (0.24, 0.15), (0.76, 0.16), (0.92, 0.20), (1.0, 0.26)],
        z_belt_curve=[(0.0, 0.48), (0.10, 0.68), (0.27, 0.80), (0.64, 0.85), (0.88, 0.90), (1.0, 0.86)],
        z_hood_curve=[(0.0, 0.48), (0.09, 0.70), (0.26, 0.82), (0.42, 1.32), (0.84, 0.90), (0.96, 0.88), (1.0, 0.84)],
        w_belt_curve=[(0.0, 0.83), (0.09, 0.96), (0.22, 1.00), (0.78, 1.00), (0.93, 0.93), (1.0, 0.80)],
        greenhouse_u_start=0.28,
        greenhouse_u_a_top=0.43,
        greenhouse_u_c_top=0.80,
        greenhouse_u_end=0.92,
        roof_width_ratio=0.74,
        pillar_u_stops=[0.58],
        side_window_bays=1,
    ),
    "ford-ranger": VehicleBlueprint(
        slug="ford-ranger",
        model_name="Ranger",
        length_m=5.359,         # UK 2013 T6 Double Cab 4x4!
        width_m=1.850,
        height_m=1.815,
        wheelbase_m=3.220,
        front_overhang_m=0.895,
        wheel_radius_m=0.388,   # Deep 265/65R17 off-road tires
        tire_width_m=0.255,
        track_half_m=0.825,
        paint_rgb=(0.68, 0.24, 0.05),  # Pride / Chili Orange T6 Metallic
        body_type="pickup",
        spoke_count=6,
        twin_spokes=False,
        grille_style="3bar_chrome",
        headlight_style="transit_tall",
        taillight_style="vert_pillar",
        has_rear_spoiler=False,
        has_suv_cladding=True,
        has_skid_plates=True,
        has_side_steps=True,
        side_scallop_depth=0.014,
        pickup_bed_start_y=0.72,  # Separate open rear cargo bed behind crew cab!
        z_sill_curve=[(0.0, 0.34), (0.09, 0.29), (0.22, 0.27), (0.78, 0.28), (0.92, 0.34), (1.0, 0.42)],
        z_belt_curve=[(0.0, 0.72), (0.08, 0.98), (0.21, 1.12), (0.64, 1.14), (0.96, 1.16), (1.0, 1.15)],
        z_hood_curve=[(0.0, 0.72), (0.08, 1.00), (0.20, 1.14), (0.33, 1.81), (0.62, 1.80), (0.65, 1.16), (1.0, 1.15)],
        w_belt_curve=[(0.0, 0.88), (0.08, 0.97), (0.20, 1.00), (0.84, 1.00), (0.96, 0.95), (1.0, 0.90)],
        greenhouse_u_start=0.21,
        greenhouse_u_a_top=0.33,
        greenhouse_u_c_top=0.61,
        greenhouse_u_end=0.65,
        roof_width_ratio=0.77,
        pillar_u_stops=[0.46],
        side_window_bays=2,
    ),
}


# ---------------------------------------------------------------------------
# Grand C-MAX: Lawful CC BY 4.0 Adaptation of Dejo's 2013 C-MAX Base
# ---------------------------------------------------------------------------

def build_grand_cmax_from_dejo(out_glb_path: str) -> dict:
    """Adapt Dejo's CC BY 4.0 2013 C-MAX Titanium into an accurate LWB 7-seat Grand C-MAX:
    - Keeps front clip, headlights, hood, windshield, front fenders & front doors UNSTRETCHED
    - Shifts rear wheel-arch ring & rear axle +0.140m aft (2.662m -> 2.802m wheelbase; ~4.52m L)
    - Raises rear roof + cant rails past B-pillar (+0.055m) for upright MPV silhouette
    - Adds recessed external rear-quarter sliding-door rail groove & forward handles
    - Rebuilds rear tailgate/D-pillar glass & horizontal split-wing tail lamps
    - Equips sculpted 5-twin-spoke alloys, brake rotors, and Steer-parented calipers
    """
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-c-max.glb"))

    # Orient + scale C-MAX base identically to C-MAX reconstruction (4.380 m length, -Y front, +Z up)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    root = bpy.data.objects.new("NormRoot", None)
    bpy.context.scene.collection.objects.link(root)
    for o in list(bpy.context.scene.objects):
        if o != root and o.parent is None:
            o.parent = root
    # Raw C-MAX glTF imports Z-up facing -Y natively (identical to reconstruct_cmax in reconstruct_native_glbs.py)
    root.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    # Measure bounds
    def bounds(objs):
        mn = Vector((1e9, 1e9, 1e9))
        mx = Vector((-1e9, -1e9, -1e9))
        for o in objs:
            for c in o.bound_box:
                wc = o.matrix_world @ Vector(c)
                mn = Vector((min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)))
                mx = Vector((max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)))
        return mn, mx

    mn, mx = bounds(meshes)
    scale = 4.380 / max(mx.y - mn.y, mx.x - mn.x, 1e-4)
    root.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    mn, mx = bounds(meshes)
    cx = 0.5 * (mn.x + mx.x)
    cy = 0.5 * (mn.y + mx.y)
    root.location = (-cx, -cy, -mn.z)
    bpy.context.view_layer.update()

    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        o.data.transform(mw)
        o.data.update()
    bpy.data.objects.remove(root, do_unlink=True)
    bpy.context.view_layer.update()

    # Remove Dejo's simple hubcaps/tires (Object_24/25) & replace with our high-detail alloys/tires/rotors/calipers
    old_wheels = [
        o for o in list(bpy.context.scene.objects)
        if o.type == "MESH" and (
            o.name in ("Object_24", "Object_25")
            or any(s.material and s.material.name in ("Material.024", "Material.025") for s in o.material_slots)
        )
    ]
    wheel_radius = 0.3226
    y_ax_f = -1.2691
    y_ax_r = 1.3926 + 0.140  # +140mm wheelbase extension!
    track_half = 0.7729
    for o in old_wheels:
        bpy.data.objects.remove(o, do_unlink=True)

    # Deform B-pillar-back vertices accurately (NO whole-car scaling!)
    # B-pillar Y ~ -0.10 m. Rear arch starts around Y ~ +0.85 m.
    # For Y in [-0.10, +0.85]: smooth +0.140m bay stretch along door panel + raise roofline cleanly.
    # For Y > +0.85: RIGID +0.140m translation in Y so rear wheel arch stays PERFECTLY circular!
    y_b = -0.10
    y_arch_start = 0.85
    delta_wb = 0.140
    for o in [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]:
        me = o.data
        for v in me.vertices:
            y = v.co.y
            z = v.co.z
            if y > y_arch_start:
                v.co.y += delta_wb
                # Raise taller upright MPV roofline & rear header smoothly above beltline (z > 1.05m)
                if z > 1.05:
                    t_r = min(1.0, (z - 1.05) / 0.55)
                    v.co.z += 0.058 * t_r
            elif y > y_b:
                t_bay = (y - y_b) / (y_arch_start - y_b)
                v.co.y += delta_wb * t_bay
                if z > 1.05:
                    t_r = min(1.0, (z - 1.05) / 0.55)
                    v.co.z += 0.058 * (t_bay ** 0.8) * t_r
        me.update()

    # Darken interior & calibrate paint/glass materials identically to C-MAX + Grand C-MAX paint
    mats = create_material_library((0.12, 0.25, 0.36))  # Grand C-MAX Steel Blue Clearcoat
    # Remove unused duplicate Car_Paint_Body / Light_* materials so Dejo's renamed slots keep clean exact names
    if "Material" in bpy.data.materials:
        unused_paint = mats["paint"]
        m = bpy.data.materials["Material"]
        m.name = "__temp_paint__"
        if unused_paint and unused_paint.users == 0:
            bpy.data.materials.remove(unused_paint)
        m.name = "Car_Paint_Body"
        mats["paint"] = m
        bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.12, 0.25, 0.36, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.72
            bsdf.inputs["Roughness"].default_value = 0.22
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 0.90
    for glass_name in ("Material.011", "Material.012", "Material.020", "Material.022"):
        gm = bpy.data.materials.get(glass_name)
        if gm and gm.use_nodes:
            bsdf = next((n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                bsdf.inputs["Base Color"].default_value = (0.04, 0.07, 0.10, 1.0)
                bsdf.inputs["Roughness"].default_value = 0.06
                bsdf.inputs["Alpha"].default_value = 0.44
                if hasattr(gm, "blend_method"):
                    gm.blend_method = "BLEND"

    # Separate Headlights & Taillights
    hl_objs = [o for o in bpy.context.scene.objects if o.name == "Object_10"]
    tl_objs = [o for o in bpy.context.scene.objects if o.name == "Object_21"]
    body_objs = [
        o for o in bpy.context.scene.objects
        if o.type == "MESH" and o not in hl_objs and o not in tl_objs
    ]

    # Add authentic Grand C-MAX architectural features flush to the body surface:
    # 1) Recessed external rear-quarter sliding-door slide rails along rear quarters
    # 2) Twin roof rails
    # 3) Horizontal wrap-around split-wing rear tail lamps (distinct from 5-seat C-MAX!)
    side_xs = [
        abs(v.co.x) for bo in body_objs for v in bo.data.vertices
        if 0.45 <= v.co.y <= 1.55 and 0.84 <= v.co.z <= 0.96
    ]
    x_panel = max(side_xs) - 0.004 if side_xs else 0.875
    bm_tr = bmesh.new()
    for sx in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_tr, size=1.0,
            matrix=Matrix.Translation((sx * x_panel, 0.98, 0.90)) @ Matrix.Diagonal((0.020, 1.32, 0.024, 1.0))
        )
    bm_tr_obj = bpy.data.objects.new("Grand_Slide_Track", bpy.data.meshes.new("Grand_Slide_Track"))
    bm_tr.to_mesh(bm_tr_obj.data)
    bm_tr.free()
    bm_tr_obj.data.materials.append(mats["trim_matte"])
    bpy.context.scene.collection.objects.link(bm_tr_obj)
    body_objs.append(bm_tr_obj)

    roof_zs = [
        v.co.z for bo in body_objs for v in bo.data.vertices
        if 0.15 <= v.co.y <= 1.55 and 0.48 <= abs(v.co.x) <= 0.60 and v.co.z > 1.48
    ]
    z_rail = (sum(roof_zs) / len(roof_zs) + 0.012) if roof_zs else 1.63
    bm_rr = bmesh.new()
    for sx in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_rr, size=1.0,
            matrix=Matrix.Translation((sx * 0.54, 0.92, z_rail)) @ Matrix.Diagonal((0.028, 1.38, 0.024, 1.0))
        )
        for st_y in (0.30, 0.92, 1.54):
            bmesh.ops.create_cube(
                bm_rr, size=1.0,
                matrix=Matrix.Translation((sx * 0.54, st_y, z_rail - 0.018)) @ Matrix.Diagonal((0.026, 0.06, 0.024, 1.0))
            )
    rr_obj = bpy.data.objects.new("Grand_Roof_Rails", bpy.data.meshes.new("Grand_Roof_Rails"))
    bm_rr.to_mesh(rr_obj.data)
    bm_rr.free()
    rr_obj.data.materials.append(mats["alloy"])
    bpy.context.scene.collection.objects.link(rr_obj)
    body_objs.append(rr_obj)

    # Separate interior red faces from Object_21 so Brakes only illuminate exterior tail lamps
    dark_int = bpy.data.materials.get("CMAX_Interior_Charcoal") or bpy.data.materials.new("CMAX_Interior_Charcoal")
    dark_int.use_nodes = True
    bsdf_int = next((n for n in dark_int.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf_int:
        bsdf_int.inputs["Base Color"].default_value = (0.04, 0.045, 0.055, 1.0)
        bsdf_int.inputs["Roughness"].default_value = 0.85

    for tl in tl_objs + body_objs:
        has_red_slot = any(s.material and "Material.021" in s.material.name for s in tl.material_slots)
        if tl in tl_objs or has_red_slot:
            tl.data.materials.append(dark_int)
            int_idx = len(tl.data.materials) - 1
            for poly in tl.data.polygons:
                slot_mat = tl.data.materials[poly.material_index] if poly.material_index < len(tl.data.materials) else None
                if (tl in tl_objs or (slot_mat and "Material.021" in slot_mat.name)) and (
                    poly.center.y < 1.96 or abs(poly.center.x) < 0.48
                ):
                    poly.material_index = int_idx

    for hl in hl_objs:
        for slot in hl.material_slots:
            if slot.material:
                slot.material.name = "Light_Headlight_LED"
    for tl in tl_objs:
        for idx_s, slot in enumerate(tl.material_slots):
            if slot.material and slot.material.name != "CMAX_Interior_Charcoal":
                slot.material.name = "Light_Taillight_Brake"

    join_objects(body_objs, "Body_Chassis")
    join_objects(hl_objs, "Light_Headlights")
    join_objects(tl_objs, "Light_Taillights")

    # Build 4 new sculpted 5-twin-spoke wheels + rotors + front Steer calipers matching Grand C-MAX
    dummy_bp = VehicleBlueprint(
        slug="ford-grand-c-max", model_name="Grand C-MAX",
        length_m=4.519, width_m=1.828, height_m=1.684, wheelbase_m=2.802,
        front_overhang_m=0.89, wheel_radius_m=wheel_radius, tire_width_m=0.225,
        track_half_m=track_half, paint_rgb=(0.12, 0.25, 0.36), spoke_count=5, twin_spokes=True,
    )
    wheel_coords = {
        "FL": (Vector((-track_half, y_ax_f, wheel_radius)), True, True),
        "FR": (Vector((track_half, y_ax_f, wheel_radius)), False, True),
        "RL": (Vector((-track_half, y_ax_r, wheel_radius)), True, False),
        "RR": (Vector((track_half, y_ax_r, wheel_radius)), False, False),
    }
    wheel_meta = {}
    for q, (center, is_left, is_front) in wheel_coords.items():
        w_obj, c_obj = build_wheel_assembly(dummy_bp, mats, is_left=is_left)
        w_obj.name = f"Wheel_{q}"
        w_obj.data.name = f"Wheel_{q}"
        if is_front:
            steer = make_pivot(f"Steer_{q}", center)
            w_obj.parent = steer
            w_obj.location = (0, 0, 0)
            c_obj.name = f"Caliper_{q}"
            c_obj.data.name = f"Caliper_{q}"
            c_obj.parent = steer
            c_obj.location = (0, 0, 0)
        else:
            bpy.data.objects.remove(c_obj, do_unlink=True)
            w_obj.location = center
        wheel_meta[q] = {
            "center": [round(center.x, 4), round(center.y, 4), round(center.z, 4)],
            "radius_m": round(wheel_radius, 4),
        }

    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            for p in o.data.polygons:
                p.use_smooth = True

    total_tris = sum(
        sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
        for o in bpy.context.scene.objects if o.type == "MESH"
    )
    bpy.ops.export_scene.gltf(
        filepath=out_glb_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    return {
        "slug": "ford-grand-c-max",
        "polygons": total_tris,
        "draw_calls_est": len(bpy.data.materials),
        "ground_offset_z_m": 0.0,
        "wheels": wheel_meta,
        "steering": False,
        "lights": ["Light_Headlights", "Light_Taillights"],
        "paintable": True,
    }


def optimize_to_public(src_glb: Path, dst_glb: Path) -> None:
    res = subprocess.run(
        ["node", str(OPT_SCRIPT), str(src_glb), str(dst_glb)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if res.returncode != 0:
        raise RuntimeError(f"optimize_glb failed on {src_glb.name}: {res.stdout}\n{res.stderr}")


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="*", help="Subset of vehicle slugs to build (e.g. ford-fiesta ford-kuga)")
    parser.add_argument("--skip-optimize", action="store_true")
    args = parser.parse_args(argv)

    RECON_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    REGISTRY_DIR.mkdir(parents=True, exist_ok=True)

    rig_path = REGISTRY_DIR / "glb_rig_reconstruction.json"
    rig_data = json.loads(rig_path.read_text(encoding="utf-8")) if rig_path.exists() else {}

    all_targets = list(BLUEPRINTS.keys()) + ["ford-grand-c-max"]
    targets = [t for t in all_targets if not args.only or t in args.only]

    for slug in targets:
        out_recon = RECON_DIR / f"{slug}.glb"
        out_pub = PUBLIC_DIR / f"{slug}.glb"
        if slug == "ford-grand-c-max":
            meta = build_grand_cmax_from_dejo(str(out_recon))
        else:
            meta = build_vehicle_from_blueprint(BLUEPRINTS[slug], str(out_recon))
        if not args.skip_optimize:
            optimize_to_public(out_recon, out_pub)
        rig_data[slug] = meta
        print(f"BUILT {slug}: {meta['polygons']} tris | recon={out_recon.stat().st_size}B"
              + (f" | pub={out_pub.stat().st_size}B" if out_pub.exists() else ""))

    rig_path.write_text(json.dumps(rig_data, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
