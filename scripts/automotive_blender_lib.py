"""Modular Blender 5.3.0 automotive modeling, PBR material, and rig library (v2.0 Sculpted).

Builds clean-room, generation-accurate stylized representative Ford vehicles with:
- Sculpted 12-point cross-section bodywork: hood power-dome ridges, fender haunch flares,
  crisp beltline crease, concave lower door scallop, & curved plan-wrapped bumpers
- C1-smooth curved 3D greenhouse with cylindrical wrap-around windshield, tumbled side glass,
  flush integrated pillars, chrome/black window moldings & 3D door shut-line seams
- Vehicle-specific curved multi-column Ford grilles (hex, Kuga 2-bar, Ranger 3-bar chrome,
  Tourneo/Transit octagonal, Escort Mk6 oval), fog-lamp corner air curtains & SUV skid plates
- Multi-element headlights (bezel, projector rings, LED DRL blade, clear glass lens)
  including Puma raised fender-top teardrops & Streetka speedster twin-hump cowls
- Multi-element contoured rear tail lamps, rear diffuser & twin/single chrome exhausts
- Standardized Three.js rig hierarchy (Steer_FL/FR -> Wheel_FL/FR, Caliper_FL/FR,
  Wheel_RL/RR, Body_Chassis, SteeringWheel, Light_Headlights, Light_Taillights)
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector


# ---------------------------------------------------------------------------
# Standardized PBR Automotive Material Library
# ---------------------------------------------------------------------------

def _principled(
    name: str,
    color: tuple[float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    alpha: float = 1.0,
    coat: float = 0.0,
    coat_roughness: float = 0.1,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = coat_roughness
        if alpha < 0.999:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "blend_method"):
                mat.blend_method = "BLEND"
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_material_library(paint_rgb: tuple[float, float, float]) -> dict[str, bpy.types.Material]:
    """Create the standardized showroom PBR material suite for one vehicle."""
    return {
        "paint": _principled("Car_Paint_Body", paint_rgb, metallic=0.76, roughness=0.18, coat=0.96, coat_roughness=0.06),
        "glass": _principled("Car_Glass_Tinted", (0.024, 0.042, 0.062), metallic=0.18, roughness=0.04, alpha=0.42, coat=1.0, coat_roughness=0.02),
        "glass_clear": _principled("Car_Glass_Headlamp_Cover", (0.86, 0.92, 0.98), metallic=0.10, roughness=0.04, alpha=0.22, coat=0.9),
        "trim_gloss": _principled("Car_Trim_Gloss_Black", (0.014, 0.016, 0.020), metallic=0.18, roughness=0.14, coat=0.75),
        "trim_matte": _principled("Car_Trim_Matte_Plastic", (0.026, 0.028, 0.033), metallic=0.02, roughness=0.72),
        "grille": _principled("Car_Grille_Mesh", (0.016, 0.018, 0.022), metallic=0.28, roughness=0.42),
        "chrome": _principled("Car_Chrome", (0.86, 0.89, 0.92), metallic=0.96, roughness=0.09),
        "skid_silver": _principled("Car_Trim_Silver_Skid", (0.64, 0.67, 0.71), metallic=0.82, roughness=0.28),
        "tire": _principled("Car_Tire_Rubber", (0.018, 0.019, 0.021), metallic=0.0, roughness=0.80),
        "alloy": _principled("Car_Rim_Alloy", (0.80, 0.83, 0.87), metallic=0.92, roughness=0.15),
        "barrel": _principled("Car_Trim_Dark_Barrel", (0.030, 0.033, 0.038), metallic=0.35, roughness=0.45),
        "rotor": _principled("Car_Brake_Rotor", (0.48, 0.50, 0.54), metallic=0.88, roughness=0.26),
        "caliper": _principled("Car_Brake_Caliper", (0.64, 0.05, 0.05), metallic=0.48, roughness=0.28),
        "interior": _principled("Car_Interior_Dark", (0.045, 0.048, 0.056), metallic=0.02, roughness=0.78),
        "interior_trim": _principled("Car_Interior_SeatTrim", (0.09, 0.10, 0.12), metallic=0.04, roughness=0.66),
        "screen_ui": _principled("Car_Interior_Screen", (0.05, 0.34, 0.44), metallic=0.12, roughness=0.10, emission=(0.12, 0.70, 0.88), emission_strength=0.45),
        "dash_gauges": _principled("Car_Dash_Gauges", (0.04, 0.38, 0.62), metallic=0.15, roughness=0.08, emission=(0.18, 0.78, 1.00), emission_strength=0.85),
        "underbody": _principled("Car_Underbody_Dark", (0.012, 0.013, 0.016), metallic=0.05, roughness=0.90),
        "badge_blue": _principled("Car_Badge_Blue", (0.015, 0.12, 0.42), metallic=0.32, roughness=0.14, coat=0.9),
        "plate_front": _principled("Car_License_Plate_Front", (0.88, 0.88, 0.86), metallic=0.04, roughness=0.32),
        "plate_rear": _principled("Car_License_Plate_Rear", (0.88, 0.72, 0.08), metallic=0.04, roughness=0.32),
        "headlight_led": _principled(
            "Light_Headlight_LED", (0.94, 0.97, 1.0), metallic=0.1, roughness=0.05, emission=(0.9, 0.96, 1.0), emission_strength=0.22
        ),
        "taillight_brake": _principled(
            "Light_Taillight_Brake", (0.72, 0.03, 0.03), metallic=0.18, roughness=0.10, emission=(0.95, 0.06, 0.06), emission_strength=0.15
        ),
        "indicator_amber": _principled("Car_Lamp_Amber", (0.85, 0.42, 0.03), metallic=0.1, roughness=0.18),
    }


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _new_mesh_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material | None = None, smooth: bool = True) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if mat is not None:
        me.materials.append(mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def join_objects(objs: Sequence[bpy.types.Object], name: str) -> bpy.types.Object | None:
    valid = [o for o in objs if o is not None and o.type == "MESH" and len(o.data.polygons) > 0]
    if not valid:
        return None
    if len(valid) == 1:
        valid[0].name = name
        valid[0].data.name = name
        return valid[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = name
    return joined


# ---------------------------------------------------------------------------
# Smooth Interpolation Helpers
# ---------------------------------------------------------------------------

def _catmull(p0: float, p1: float, p2: float, p3: float, t: float) -> float:
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def eval_curve(pts: list[tuple[float, float]], x: float) -> float:
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        if x1 <= x <= x2:
            t = (x - x1) / max(1e-6, x2 - x1)
            y0 = pts[i - 1][1] if i > 0 else y1 - (y2 - y1) * 0.5
            y3 = pts[i + 2][1] if i + 2 < len(pts) else y2 + (y2 - y1) * 0.5
            val = _catmull(y0, y1, y2, y3, t)
            lo, hi = min(y1, y2), max(y1, y2)
            span = (hi - lo) * 0.22 + 0.012
            return max(lo - span, min(hi + span, val))
    return pts[-1][1]


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / max(1e-6, edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


# ---------------------------------------------------------------------------
# Vehicle Blueprint Specification
# ---------------------------------------------------------------------------

@dataclass
class VehicleBlueprint:
    slug: str
    model_name: str
    length_m: float
    width_m: float
    height_m: float
    wheelbase_m: float
    front_overhang_m: float
    wheel_radius_m: float
    tire_width_m: float
    track_half_m: float
    paint_rgb: tuple[float, float, float]
    body_type: str = "hatch"
    spoke_count: int = 5
    twin_spokes: bool = True
    grille_style: str = "hex"
    headlight_style: str = "swept"
    taillight_style: str = "horiz_split"
    has_roof_rails: bool = False
    has_sliding_door_track: bool = False
    sliding_door_y_range: tuple[float, float] = (0.05, 1.35)
    has_rear_spoiler: bool = True
    has_dual_exhaust: bool = False
    open_roadster: bool = False
    pickup_bed_start_y: float | None = None
    has_fog_cheeks: bool = True
    has_skid_plates: bool = False
    has_suv_cladding: bool = False
    has_chrome_window_trim: bool = False
    has_side_steps: bool = False
    has_roof_antenna: bool = True
    has_hood_creases: bool = True
    rear_haunch_swell: float = 0.0
    trunk_step_u: float | None = None
    side_scallop_depth: float = 0.024
    z_sill_curve: list[tuple[float, float]] = field(default_factory=list)
    z_belt_curve: list[tuple[float, float]] = field(default_factory=list)
    z_hood_curve: list[tuple[float, float]] = field(default_factory=list)
    w_belt_curve: list[tuple[float, float]] = field(default_factory=list)
    w_sill_curve: list[tuple[float, float]] = field(default_factory=list)
    greenhouse_u_start: float = 0.25
    greenhouse_u_a_top: float = 0.40
    greenhouse_u_c_top: float = 0.84
    greenhouse_u_end: float = 0.94
    roof_width_ratio: float = 0.74
    pillar_u_stops: list[float] = field(default_factory=lambda: [0.42, 0.62, 0.84])
    side_window_bays: int = 3


# ---------------------------------------------------------------------------
# Modular Wheels, Tires, Brakes
# ---------------------------------------------------------------------------

def build_wheel_assembly(
    bp: VehicleBlueprint,
    mats: dict[str, bpy.types.Material],
    is_left: bool,
) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Build detailed tire + multi-spoke alloy rim + lug studs + rotor + separate Caliper centered at origin."""
    r = bp.wheel_radius_m
    w = bp.tire_width_m
    r_rim = r * 0.70
    sign = -1.0 if is_left else 1.0

    parts: list[bpy.types.Object] = []

    bm_t = bmesh.new()
    n_seg = 44
    prof = [
        (r_rim * 0.98, -w * 0.42),
        (r * 0.88, -w * 0.50),
        (r * 0.985, -w * 0.45),
        (r, -w * 0.34),
        (r, 0.0),
        (r, w * 0.34),
        (r * 0.985, w * 0.45),
        (r * 0.88, w * 0.50),
        (r_rim * 0.98, w * 0.42),
    ]
    rings = []
    for i in range(n_seg):
        ang = (2.0 * math.pi * i) / n_seg
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([bm_t.verts.new((xoff, rad * ca, rad * sa)) for rad, xoff in prof])
    for i in range(n_seg):
        ni = (i + 1) % n_seg
        for j in range(len(prof) - 1):
            bm_t.faces.new((rings[i][j], rings[ni][j], rings[ni][j + 1], rings[i][j + 1]))
    parts.append(_new_mesh_obj("Tire_Tmp", bm_t, mats["tire"]))

    bm_b = bmesh.new()
    b_prof = [
        (r_rim * 0.99, sign * w * 0.41),
        (r_rim * 0.92, sign * w * 0.42),
        (r_rim * 0.88, sign * w * 0.28),
        (r_rim * 0.88, -sign * w * 0.36),
        (r_rim * 0.98, -sign * w * 0.41),
    ]
    b_rings = []
    for i in range(36):
        ang = (2.0 * math.pi * i) / 36
        ca, sa = math.cos(ang), math.sin(ang)
        b_rings.append([bm_b.verts.new((xoff, rad * ca, rad * sa)) for rad, xoff in b_prof])
    for i in range(36):
        ni = (i + 1) % 36
        for j in range(len(b_prof) - 1):
            bm_b.faces.new((b_rings[i][j], b_rings[ni][j], b_rings[ni][j + 1], b_rings[i][j + 1]))
    parts.append(_new_mesh_obj("Barrel_Tmp", bm_b, mats["barrel"]))

    bm_lip = bmesh.new()
    l_prof = [
        (r_rim * 0.99, sign * w * 0.415),
        (r_rim * 0.93, sign * w * 0.43),
        (r_rim * 0.90, sign * w * 0.39),
    ]
    l_rings = []
    for i in range(36):
        ang = (2.0 * math.pi * i) / 36
        ca, sa = math.cos(ang), math.sin(ang)
        l_rings.append([bm_lip.verts.new((xoff, rad * ca, rad * sa)) for rad, xoff in l_prof])
    for i in range(36):
        ni = (i + 1) % 36
        for j in range(len(l_prof) - 1):
            bm_lip.faces.new((l_rings[i][j], l_rings[ni][j], l_rings[ni][j + 1], l_rings[i][j + 1]))
    parts.append(_new_mesh_obj("Lip_Tmp", bm_lip, mats["alloy"]))

    bm_h = bmesh.new()
    bmesh.ops.create_cone(
        bm_h, cap_ends=True, cap_tris=False, segments=20,
        radius1=r_rim * 0.26, radius2=r_rim * 0.22, depth=w * 0.22,
        matrix=Matrix.Translation((sign * w * 0.28, 0, 0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    for li in range(5):
        la = (2.0 * math.pi * li) / 5.0
        bmesh.ops.create_cone(
            bm_h, cap_ends=True, segments=8, radius1=0.011, radius2=0.009, depth=w * 0.06,
            matrix=Matrix.Translation((sign * w * 0.38, r_rim * 0.17 * math.cos(la), r_rim * 0.17 * math.sin(la)))
            @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
    parts.append(_new_mesh_obj("Hub_Tmp", bm_h, mats["alloy"]))

    bm_cap = bmesh.new()
    bmesh.ops.create_cone(
        bm_cap, cap_ends=True, cap_tris=False, segments=16,
        radius1=r_rim * 0.11, radius2=r_rim * 0.10, depth=w * 0.04,
        matrix=Matrix.Translation((sign * w * 0.39, 0, 0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    parts.append(_new_mesh_obj("Cap_Tmp", bm_cap, mats["badge_blue"]))

    bm_sp = bmesh.new()
    n_sp = bp.spoke_count
    offsets = (-0.12, 0.12) if bp.twin_spokes else (0.0,)
    for si in range(n_sp):
        base_a = (2.0 * math.pi * si) / n_sp
        for off_a in offsets:
            ang = base_a + off_a
            sp_len = r_rim * 0.78
            sp_w = r_rim * (0.072 if bp.twin_spokes else 0.115)
            bm_one = bmesh.new()
            bmesh.ops.create_cube(bm_one, size=1.0)
            for v in bm_one.verts:
                rad_t = (v.co.z + 0.5)
                dish_x = sign * (w * 0.33 + 0.032 * rad_t)
                taper = 1.0 - 0.18 * rad_t
                v.co = Vector((v.co.x * (w * 0.09) + dish_x, v.co.y * sp_w * taper, rad_t * sp_len + r_rim * 0.16))
            bmesh.ops.rotate(bm_one, verts=bm_one.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "X"))
            for v in bm_one.verts:
                bm_sp.verts.new(v.co)
            bm_sp.verts.ensure_lookup_table()
            base_idx = len(bm_sp.verts) - len(bm_one.verts)
            for f in bm_one.faces:
                bm_sp.faces.new([bm_sp.verts[base_idx + v.index] for v in f.verts])
            bm_one.free()
    parts.append(_new_mesh_obj("Spokes_Tmp", bm_sp, mats["alloy"]))

    bm_rot = bmesh.new()
    bmesh.ops.create_cone(
        bm_rot, cap_ends=True, cap_tris=False, segments=32,
        radius1=r_rim * 0.70, radius2=r_rim * 0.70, depth=w * 0.10,
        matrix=Matrix.Translation((sign * w * 0.12, 0, 0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    parts.append(_new_mesh_obj("Rotor_Tmp", bm_rot, mats["rotor"]))

    wheel_obj = join_objects(parts, "Wheel_Tmp")

    bm_cal = bmesh.new()
    bmesh.ops.create_cube(bm_cal, size=1.0)
    cal_r = r_rim * 0.52
    for v in bm_cal.verts:
        v.co.x = v.co.x * (w * 0.22) + sign * (w * 0.14)
        v.co.y = v.co.y * (r_rim * 0.25) + (cal_r * 0.85)
        v.co.z = v.co.z * (r_rim * 0.36) + (cal_r * 0.30)
    bmesh.ops.bevel(bm_cal, geom=list(bm_cal.edges), offset=0.008, segments=2, affect="EDGES")
    caliper_obj = _new_mesh_obj("Caliper_Tmp", bm_cal, mats["caliper"])

    return wheel_obj, caliper_obj


# ---------------------------------------------------------------------------
# Sculpted Plan-Wrapped Bodywork + Curved C1 Greenhouse + Detailed Fascia
# ---------------------------------------------------------------------------

def build_body_and_greenhouse(
    bp: VehicleBlueprint,
    mats: dict[str, bpy.types.Material],
) -> tuple[list[bpy.types.Object], list[bpy.types.Object], list[bpy.types.Object]]:
    """Build sculpted, model-distinct Ford bodywork, curved glass greenhouse & multi-element lamps."""
    L = bp.length_m
    W2 = bp.width_m * 0.5
    H = bp.height_m

    y_front = -L * 0.5
    y_rear = L * 0.5
    y_ax_f = y_front + bp.front_overhang_m
    y_ax_r = y_ax_f + bp.wheelbase_m
    z_hub = bp.wheel_radius_m
    r_arch = bp.wheel_radius_m * 1.16

    z_sill = bp.z_sill_curve or [(0.0, 0.22), (0.10, 0.20), (0.25, 0.18), (0.75, 0.18), (0.90, 0.21), (1.0, 0.27)]
    z_belt = bp.z_belt_curve or [(0.0, 0.58), (0.12, 0.72), (0.28, 0.83), (0.65, 0.88), (0.92, 0.96), (1.0, 0.98)]
    z_hood = bp.z_hood_curve or [
        (0.0, 0.58), (0.10, 0.73), (0.25, 0.84),
        (bp.greenhouse_u_a_top, H), (bp.greenhouse_u_c_top, H * 0.97), (bp.greenhouse_u_end, 0.99), (1.0, 0.96)
    ]
    w_belt = bp.w_belt_curve or [(0.0, 0.88), (0.08, 0.97), (0.22, 1.00), (0.78, 1.00), (0.94, 0.95), (1.0, 0.86)]
    w_sill = bp.w_sill_curve or [(0.0, 0.84), (0.10, 0.95), (0.24, 0.99), (0.78, 0.99), (0.92, 0.94), (1.0, 0.82)]

    nose_curve_len = 0.145 if bp.body_type not in ("van", "pickup") else 0.082
    tail_curve_len = 0.105 if bp.body_type not in ("van", "pickup", "lav") else 0.055

    def plan_wrap_y(u_val: float, x_frac: float) -> float:
        xf2 = x_frac * x_frac
        if u_val < 0.26:
            t = max(0.0, 1.0 - u_val / 0.26)
            return nose_curve_len * (t ** 1.35) * xf2
        if u_val > 0.76:
            t = max(0.0, (u_val - 0.76) / 0.24)
            return -tail_curve_len * (t ** 1.35) * xf2
        return 0.0

    # Sample longitudinal stations with high density around nose, wheel arches, cowl & tail
    raw_u = (
        [i / 54.0 for i in range(55)]
        + [0.005, 0.012, 0.022, 0.036, 0.055, 0.945, 0.965, 0.980, 0.992]
        + [max(0.0, min(1.0, (y - y_front) / L)) for y in (
            y_ax_f - r_arch, y_ax_f - r_arch * 0.76, y_ax_f, y_ax_f + r_arch * 0.76, y_ax_f + r_arch,
            y_ax_r - r_arch, y_ax_r - r_arch * 0.76, y_ax_r, y_ax_r + r_arch * 0.76, y_ax_r + r_arch,
        )]
    )
    if bp.trunk_step_u is not None:
        raw_u.extend([bp.trunk_step_u - 0.015, bp.trunk_step_u, bp.trunk_step_u + 0.015])
    clean_u = []
    for u in sorted(set(raw_u)):
        if not clean_u or u - clean_u[-1] >= 0.005:
            clean_u.append(u)
    clean_u[-1] = 1.0

    # 1. Sculpted 12-point Half-Shell Bodywork (hood ridges, fender flares, door scallop, arch cutouts)
    bm_body = bmesh.new()
    half_rings: list[list[bmesh.types.BMVert]] = []

    for u in clean_u:
        y = y_front + u * L
        wb = eval_curve(w_belt, u) * W2
        ws = eval_curve(w_sill, u) * W2
        zb = eval_curve(z_belt, u)
        zs = eval_curve(z_sill, u)

        # Muscular rear quarter haunches (Puma / Streetka)
        if bp.rear_haunch_swell > 0.0 and u > 0.56:
            t_hq = math.sin(math.pi * min(1.0, (u - 0.56) / 0.42))
            wb += bp.rear_haunch_swell * t_hq
            ws += bp.rear_haunch_swell * 0.65 * t_hq

        # Fender flare lateral bulge around axles for sporty planted stance
        arch_flare_x = 0.0
        for y_ax in (y_ax_f, y_ax_r):
            dy = abs(y - y_ax)
            if dy < r_arch * 1.18:
                arch_flare_x = max(arch_flare_x, 0.026 * math.cos(0.5 * math.pi * dy / (r_arch * 1.18)))

        # Hood power-dome character ridges on forward bonnet
        ridge_z = 0.0
        if bp.has_hood_creases and 0.03 < u <= bp.greenhouse_u_start:
            t_hd = math.sin(math.pi * (u - 0.03) / max(0.05, bp.greenhouse_u_start - 0.03))
            ridge_z = 0.017 * t_hd

        if u <= bp.greenhouse_u_start:
            zh_center = eval_curve(z_hood, u)
            zh_side = max(zb + 0.006, zh_center - 0.034)
        elif bp.pickup_bed_start_y is not None and y >= bp.pickup_bed_start_y + 0.05 and u <= 0.96:
            zh_center = zs + 0.24
            zh_side = zs + 0.26
        elif bp.open_roadster and bp.greenhouse_u_start < u < bp.greenhouse_u_c_top:
            zh_center = zs + 0.22
            zh_side = zs + 0.25
        elif u >= bp.greenhouse_u_end:
            zh_center = eval_curve(z_hood, u)
            zh_side = max(zb + 0.004, zh_center - 0.020)
        else:
            # Recessed cabin well floor so interior seats, dashboard, console, and footwell remain completely open.
            zh_center = max(zs + 0.10, 0.26)
            zh_side = max(zs + 0.14, 0.30)

        # Wheel-arch circular cutout projection
        zs_eff = zs
        arch_cut = False
        for y_ax in (y_ax_f, y_ax_r):
            dy = y - y_ax
            if abs(dy) < r_arch * 0.985:
                z_circle = z_hub + math.sqrt(max(0.0, r_arch * r_arch - dy * dy))
                if z_circle > zs_eff:
                    zs_eff = min(z_circle, zb - 0.052)
                    arch_cut = True

        # Smooth front nose & rear bumper aero curvature
        y_bumper_crown = 0.0
        if u < 0.032:
            y_bumper_crown = -0.060 * (1.0 - u / 0.032) ** 1.3
        elif u > 0.968:
            y_bumper_crown = +0.048 * ((u - 0.968) / 0.032) ** 1.3

        # Door sculpting: sharp shoulder swell -> concave door scallop -> lower rocker crest
        is_door_zone = (y_front + bp.front_overhang_m + r_arch * 0.8 < y < y_ax_r - r_arch * 0.8)
        scallop = bp.side_scallop_depth if (is_door_zone and not arch_cut) else 0.006

        z_upper_door = zs_eff + (zb - zs_eff) * 0.72
        z_mid_door = zs_eff + (zb - zs_eff) * 0.44
        z_lower_door = zs_eff + (zb - zs_eff) * 0.19

        wb_f = wb + arch_flare_x * 0.55
        ws_f = ws + arch_flare_x * 0.40
        w_shoulder = max(wb_f, ws_f) + 0.032
        w_scallop = max(wb_f, ws_f) + 0.022 - scallop
        w_crest = max(wb_f, ws_f) + 0.026

        # 12-point half-shell transverse profile
        ring_specs = [
            (0.00, 0.00, zh_center + ridge_z * 0.45, 0.35),
            (0.24, wb_f * 0.24, zh_center + ridge_z * 0.35 - 0.004, 0.42),
            (0.46, wb_f * 0.46, zh_center + ridge_z * 0.95 - 0.006, 0.48),
            (0.72, wb_f * 0.72, 0.48 * zh_center + 0.52 * zh_side + 0.004, 0.56),
            (0.95, wb_f * 0.95, zb + 0.015, 0.68),
            (1.00, wb_f, zb, 0.86),
            (1.03, w_shoulder, z_upper_door, 1.00),
            (0.98, w_scallop, z_mid_door, 0.92),
            (1.02, w_crest, z_lower_door, 0.76),
            (0.96, ws_f if arch_cut else ws_f * 0.97, zs_eff + 0.018, 0.48),
            (0.80, ws_f * 0.76, max(0.14, zs_eff - 0.018), 0.22),
            (0.35, ws_f * 0.30, max(0.14, zs_eff - 0.022), 0.12),
            (0.00, 0.00, max(0.14, zs_eff - 0.022), 0.12),
        ]
        ring = []
        for xf, vx, vz, b_factor in ring_specs:
            vy = y + plan_wrap_y(u, min(1.0, xf)) + y_bumper_crown * b_factor
            ring.append(bm_body.verts.new((vx, vy, vz)))
        half_rings.append(ring)

    n_prof = len(half_rings[0])
    for i in range(len(half_rings) - 1):
        r0, r1 = half_rings[i], half_rings[i + 1]
        for j in range(n_prof - 1):
            bm_body.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))

    def cap_nose(end_ring: list[bmesh.types.BMVert], y_tip_delta: float, is_front: bool) -> float:
        tip_pts = []
        apex_y = end_ring[0].co.y + y_tip_delta * 0.88
        for idx in range(n_prof):
            v0 = end_ring[idx]
            vx = v0.co.x * 0.35 if idx > 0 else 0.0
            vy = 0.55 * apex_y + 0.45 * (v0.co.y + y_tip_delta * 0.55)
            vz = v0.co.z
            tip_pts.append(bm_body.verts.new((vx, vy, vz)))
        for j in range(n_prof - 1):
            if is_front:
                bm_body.faces.new((end_ring[j], tip_pts[j], tip_pts[j + 1], end_ring[j + 1]))
            else:
                bm_body.faces.new((end_ring[j], end_ring[j + 1], tip_pts[j + 1], tip_pts[j]))
        center_z = 0.52 * end_ring[5].co.z + 0.48 * end_ring[9].co.z
        center_tip = bm_body.verts.new((0.0, apex_y, center_z))
        for j in range(n_prof - 1):
            if is_front:
                bm_body.faces.new((tip_pts[j], center_tip, tip_pts[j + 1]))
            else:
                bm_body.faces.new((tip_pts[j], tip_pts[j + 1], center_tip))
        return apex_y

    _nose_apex_y: float = cap_nose(half_rings[0], -0.058 if bp.body_type not in ("van", "pickup") else -0.032, is_front=True)
    _tail_apex_y: float = cap_nose(half_rings[-1], +0.042 if bp.body_type not in ("van", "pickup") else +0.020, is_front=False)

    orig_geom = bm_body.verts[:] + bm_body.edges[:] + bm_body.faces[:]
    bmesh.ops.mirror(bm_body, geom=orig_geom, matrix=Matrix.Scale(-1.0, 4, (1, 0, 0)), merge_dist=0.002)
    bmesh.ops.remove_doubles(bm_body, verts=bm_body.verts[:], dist=0.002)

    body_obj = _new_mesh_obj("Body_Shell_Main", bm_body, mats["paint"], smooth=True)
    chassis_parts: list[bpy.types.Object] = [body_obj]

    u_start = bp.greenhouse_u_start
    u_a = bp.greenhouse_u_a_top
    u_c = bp.greenhouse_u_c_top
    u_end = bp.greenhouse_u_end
    w_roof2 = W2 * bp.roof_width_ratio

    # Pickup open cargo bed liner + cab gap seam + sports bar + tubular side steps (Ranger T6)
    if bp.pickup_bed_start_y is not None:
        bed_y0 = bp.pickup_bed_start_y + 0.07
        bed_y1 = y_rear - 0.07
        bm_bed = bmesh.new()
        bmesh.ops.create_cube(bm_bed, size=1.0)
        for v in bm_bed.verts:
            v.co.x *= bp.width_m * 0.72
            v.co.y = (0.5 * (bed_y0 + bed_y1)) + v.co.y * (bed_y1 - bed_y0)
            v.co.z = (eval_curve(z_belt, 0.8) - 0.16) + v.co.z * 0.24
        # Visible dark gap notch separating crew cab from cargo bed box!
        u_gap = (bp.pickup_bed_start_y - y_front) / L
        for sx in (-1.0, 1.0):
            bmesh.ops.create_cube(
                bm_bed, size=1.0,
                matrix=Matrix.Translation((sx * eval_curve(w_belt, u_gap) * W2 * 0.99, bp.pickup_bed_start_y, eval_curve(z_belt, u_gap) - 0.26))
                @ Matrix.Diagonal((0.04, 0.032, 0.56, 1.0))
            )
        chassis_parts.append(_new_mesh_obj("Pickup_Bed_Liner", bm_bed, mats["trim_matte"], smooth=False))

        bm_bar = bmesh.new()
        b_y = bp.pickup_bed_start_y + 0.11
        b_x = W2 * 0.74
        b_z0 = eval_curve(z_belt, 0.7)
        b_z1 = H - 0.04
        for sx in (-1.0, 1.0):
            bmesh.ops.create_cone(
                bm_bar, cap_ends=True, segments=14, radius1=0.034, radius2=0.034, depth=b_z1 - b_z0,
                matrix=Matrix.Translation((sx * b_x, b_y, 0.5 * (b_z0 + b_z1)))
            )
            bmesh.ops.create_cone(
                bm_bar, cap_ends=True, segments=12, radius1=0.028, radius2=0.028, depth=0.68,
                matrix=Matrix.Translation((sx * b_x, b_y + 0.26, 0.5 * (b_z0 + b_z1)))
                @ Matrix.Rotation(math.radians(-42), 4, "X")
            )
        bmesh.ops.create_cone(
            bm_bar, cap_ends=True, segments=14, radius1=0.034, radius2=0.034, depth=2.0 * b_x,
            matrix=Matrix.Translation((0.0, b_y, b_z1)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
        )
        chassis_parts.append(_new_mesh_obj("Pickup_SportsBar", bm_bar, mats["chrome"], smooth=True))

    if bp.has_side_steps:
        bm_step = bmesh.new()
        step_len = max(0.8, bp.wheelbase_m - 2.1 * r_arch)
        y_step = 0.5 * (y_ax_f + y_ax_r)
        z_step = eval_curve(z_sill, 0.5) - 0.035
        for sx in (-1.0, 1.0):
            bmesh.ops.create_cube(
                bm_step, size=1.0,
                matrix=Matrix.Translation((sx * (W2 + 0.045), y_step, z_step))
                @ Matrix.Diagonal((0.11, step_len, 0.032, 1.0))
            )
        chassis_parts.append(_new_mesh_obj("Pickup_SideSteps", bm_step, mats["trim_matte"], smooth=False))

    # 2. Wheelhouse Inner Liners + Bold Beveled Arch Flares + Rocker Trim + SUV Cladding + Dark Underbody
    for side_idx, y_ax in enumerate((y_ax_f, y_ax_r)):
        for sx in (-1.0, 1.0):
            bm_wl = bmesh.new()
            n_arc = 24
            prev_pair = None
            for i in range(n_arc + 1):
                ang = math.radians(-10.0 + (200.0 * i) / n_arc)
                cy = y_ax - r_arch * math.cos(ang)
                cz = max(0.16, z_hub + r_arch * math.sin(ang))
                vx_out = sx * (bp.track_half_m + bp.tire_width_m * 0.54)
                vx_in = sx * (bp.track_half_m - bp.tire_width_m * 0.85)
                v1 = bm_wl.verts.new((vx_out, cy, cz))
                v2 = bm_wl.verts.new((vx_in, cy, cz))
                if prev_pair is not None:
                    bm_wl.faces.new((prev_pair[0], prev_pair[1], v2, v1))
                prev_pair = (v1, v2)
            chassis_parts.append(_new_mesh_obj(f"WheelLiner_{side_idx}_{int(sx)}", bm_wl, mats["underbody"], smooth=True))

            bm_fl = bmesh.new()
            flare_mat = mats["trim_matte"] if (bp.has_suv_cladding or bp.body_type in ("suv", "pickup", "lav", "van")) else mats["paint"]
            prev_pair = None
            for i in range(n_arc + 1):
                ang = math.radians(-6.0 + (192.0 * i) / n_arc)
                r_in = r_arch * 0.985
                r_ex = r_arch * (1.075 if (bp.has_suv_cladding or bp.body_type in ("suv", "pickup")) else 1.04)
                u_pt = max(0.0, min(1.0, (y_ax - r_arch * math.cos(ang) - y_front) / L))
                x_base = sx * (eval_curve(w_belt, u_pt) * W2 + 0.022)
                v1 = bm_fl.verts.new((x_base + sx * 0.020, y_ax - r_in * math.cos(ang), max(0.16, z_hub + r_in * math.sin(ang))))
                v2 = bm_fl.verts.new((x_base - sx * 0.002, y_ax - r_ex * math.cos(ang), max(0.16, z_hub + r_ex * math.sin(ang))))
                if prev_pair is not None:
                    bm_fl.faces.new((prev_pair[0], prev_pair[1], v2, v1))
                prev_pair = (v1, v2)
            chassis_parts.append(_new_mesh_obj(f"ArchFlare_{side_idx}_{int(sx)}", bm_fl, flare_mat, smooth=True))

    bm_rk = bmesh.new()
    for sx in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_rk, size=1.0,
            matrix=Matrix.Translation((sx * W2 * 0.95, 0.5 * (y_ax_f + y_ax_r), eval_curve(z_sill, 0.5)))
            @ Matrix.Diagonal((0.085, max(0.6, bp.wheelbase_m - 2.02 * r_arch), 0.068 if bp.has_suv_cladding else 0.048, 1.0))
        )
    chassis_parts.append(_new_mesh_obj("Side_Skirts", bm_rk, mats["trim_matte"], smooth=False))

    bm_ub = bmesh.new()
    bmesh.ops.create_cube(bm_ub, size=1.0)
    for v in bm_ub.verts:
        v.co.x *= bp.width_m * 0.66
        v.co.y *= L * 0.80
        v.co.z = 0.145 + v.co.z * 0.028
    chassis_parts.append(_new_mesh_obj("Underbody_Floor", bm_ub, mats["underbody"], smooth=False))

    # 3. Detailed Dark Interior Cabin: Deep Floor Well + Contoured Dashboard Binnacle + Dual Gauges + Infotainment + Bucket Seats & Headrests
    bm_cab = bmesh.new()
    cab_y0 = y_front + (u_start + 0.02) * L
    cab_y1 = y_front + ((u_c - 0.03) if bp.open_roadster else (u_end - 0.02)) * L
    bmesh.ops.create_cube(bm_cab, size=1.0)
    for v in bm_cab.verts:
        v.co.x *= bp.width_m * (0.76 if bp.open_roadster else 0.84)
        v.co.y = 0.5 * (cab_y0 + cab_y1) + v.co.y * (cab_y1 - cab_y0)
        v.co.z = 0.29 + v.co.z * 0.18
    # Inner door cards & sills
    for sx in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_cab, size=1.0,
            matrix=Matrix.Translation((sx * W2 * 0.78, 0.5 * (cab_y0 + cab_y1), 0.58))
            @ Matrix.Diagonal((0.06, cab_y1 - cab_y0, 0.42, 1.0))
        )
    dash_y = y_front + (u_start + 0.11) * L
    dash_z = eval_curve(z_belt, u_start + 0.06) + 0.02
    bmesh.ops.create_cube(
        bm_cab, size=1.0,
        matrix=Matrix.Translation((0.0, dash_y, dash_z)) @ Matrix.Diagonal((bp.width_m * 0.78, 0.34, 0.24, 1.0))
    )
    # Driver instrument binnacle dome, center console tunnel, gear stalk & rearview mirror
    bmesh.ops.create_cube(
        bm_cab, size=1.0,
        matrix=Matrix.Translation((W2 * 0.34, dash_y + 0.02, dash_z + 0.12)) @ Matrix.Diagonal((0.34, 0.22, 0.11, 1.0))
    )
    bmesh.ops.create_cube(
        bm_cab, size=1.0,
        matrix=Matrix.Translation((0.0, dash_y + 0.40, 0.44)) @ Matrix.Diagonal((0.20, 0.74, 0.18, 1.0))
    )
    bmesh.ops.create_cone(
        bm_cab, cap_ends=True, segments=12, radius1=0.018, radius2=0.026, depth=0.13,
        matrix=Matrix.Translation((0.0, dash_y + 0.32, 0.56)) @ Matrix.Rotation(math.radians(-10), 4, "X")
    )
    if not bp.open_roadster:
        bmesh.ops.create_cube(
            bm_cab, size=1.0,
            matrix=Matrix.Translation((0.0, y_front + u_a * L + 0.06, H - 0.14))
            @ Matrix.Diagonal((0.18, 0.03, 0.048, 1.0))
        )
    chassis_parts.append(_new_mesh_obj("Interior_Tub", bm_cab, mats["interior"], smooth=True))

    bm_scr = bmesh.new()
    bmesh.ops.create_cube(
        bm_scr, size=1.0,
        matrix=Matrix.Translation((0.0, dash_y + 0.09, dash_z + 0.14)) @ Matrix.Diagonal((0.21, 0.022, 0.125, 1.0))
    )
    chassis_parts.append(_new_mesh_obj("Interior_Screen", bm_scr, mats["screen_ui"], smooth=False))

    bm_gauges = bmesh.new()
    for gx_off in (-0.072, 0.072):
        bmesh.ops.create_cone(
            bm_gauges, cap_ends=True, segments=20, radius1=0.044, radius2=0.044, depth=0.012,
            matrix=Matrix.Translation((W2 * 0.34 + gx_off, dash_y + 0.132, dash_z + 0.115)) @ Matrix.Rotation(math.radians(82), 4, "X")
        )
    chassis_parts.append(_new_mesh_obj("Interior_Dash_Gauges", bm_gauges, mats["dash_gauges"], smooth=True))

    bm_seats = bmesh.new()
    seat_rows = [y_front + (u_start + 0.25) * L]
    if not bp.open_roadster:
        seat_rows.append(y_front + (u_start + 0.48) * L)
    for sy in seat_rows:
        for sx in (-1.0, 1.0):
            sx_pos = sx * W2 * 0.33
            # Horizontal lower seat squab cushion
            bmesh.ops.create_cube(
                bm_seats, size=1.0,
                matrix=Matrix.Translation((sx_pos, sy - 0.06, 0.47)) @ Matrix.Diagonal((0.40, 0.38, 0.11, 1.0))
            )
            bm_one = bmesh.new()
            bmesh.ops.create_cube(bm_one, size=1.0)
            for v in bm_one.verts:
                v.co.x = sx_pos + v.co.x * 0.39
                v.co.y = sy + 0.12 + v.co.y * 0.12
                v.co.z = 0.72 + v.co.z * 0.42
            bmesh.ops.bevel(bm_one, geom=list(bm_one.edges), offset=0.02, segments=2, affect="EDGES")
            bmesh.ops.rotate(bm_one, verts=bm_one.verts, cent=(sx_pos, sy + 0.10, 0.54), matrix=Matrix.Rotation(math.radians(-16), 3, "X"))
            for v in bm_one.verts:
                bm_seats.verts.new(v.co)
            bm_seats.verts.ensure_lookup_table()
            base_idx = len(bm_seats.verts) - len(bm_one.verts)
            for f in bm_one.faces:
                bm_seats.faces.new([bm_seats.verts[base_idx + vv.index] for vv in f.verts])
            bm_one.free()
            bmesh.ops.create_cube(
                bm_seats, size=1.0,
                matrix=Matrix.Translation((sx_pos, sy + 0.17, 0.99 if not bp.open_roadster else 0.92))
                @ Matrix.Diagonal((0.18, 0.08, 0.14, 1.0))
            )
    chassis_parts.append(_new_mesh_obj("Interior_Seats", bm_seats, mats["interior_trim"], smooth=True))

    bm_sw = bmesh.new()
    # Place sport 3-spoke steering wheel cleanly rearward of dashboard face (dash_y + 0.17) and inline with gauge binnacle
    sw_pos = Vector((W2 * 0.34, dash_y + 0.245, dash_z + 0.082))
    sw_r = 0.162
    rim_segs = 24
    tube_segs = 8
    tube_r = 0.017
    rim_rings = []
    for i in range(rim_segs):
        a = (2.0 * math.pi * i) / rim_segs
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(tube_segs):
            ta = (2.0 * math.pi * j) / tube_segs
            rad = sw_r + tube_r * math.cos(ta)
            y_t = tube_r * math.sin(ta)
            p = Matrix.Rotation(math.radians(66), 3, "X") @ Vector((rad * ca, y_t, rad * sa))
            ring.append(bm_sw.verts.new(p + sw_pos))
        rim_rings.append(ring)
    for i in range(rim_segs):
        ni = (i + 1) % rim_segs
        for j in range(tube_segs):
            nj = (j + 1) % tube_segs
            bm_sw.faces.new((rim_rings[i][j], rim_rings[ni][j], rim_rings[ni][nj], rim_rings[i][nj]))
    # 3 spokes connecting rim to horn hub
    for sp_ang, sp_len in [(0.0, sw_r * 0.86), (math.pi, sw_r * 0.86), (-math.pi * 0.5, sw_r * 0.86)]:
        sp_center = Vector((math.cos(sp_ang) * sp_len * 0.5, 0.0, math.sin(sp_ang) * sp_len * 0.5))
        bmesh.ops.create_cube(
            bm_sw,
            size=1.0,
            matrix=Matrix.Translation(sw_pos)
            @ Matrix.Rotation(math.radians(66), 4, "X")
            @ Matrix.Translation(sp_center)
            @ Matrix.Rotation(-sp_ang, 4, "Y")
            @ Matrix.Diagonal((sp_len, 0.022, 0.032, 1.0)),
        )
    # Center airbag hub & steering column stalk into dash
    bmesh.ops.create_cone(
        bm_sw, cap_ends=True, segments=16, radius1=0.052, radius2=0.040, depth=0.18,
        matrix=Matrix.Translation(sw_pos) @ Matrix.Rotation(math.radians(66), 4, "X") @ Matrix.Translation((0, 0, -0.075))
    )
    sw_obj = _new_mesh_obj("SteeringWheel", bm_sw, mats["interior"], smooth=True)

    # 4. C1-Smooth Curved Greenhouse + Cylindrical Wrap-Around Windshield + Flush Pillars
    if bp.open_roadster:
        y_ws0 = y_front + u_start * L
        y_ws1 = y_front + u_a * L
        z_ws0 = eval_curve(z_belt, u_start)
        z_ws1 = H - 0.015
        wb0 = eval_curve(w_belt, u_start) * W2 * 0.92
        wr1 = w_roof2 * 0.96
        bm_gl = bmesh.new()
        ws_cols = 9
        gl_bot, gl_top = [], []
        for ci in range(ws_cols):
            f = -1.0 + 2.0 * ci / (ws_cols - 1)
            bow_bot = 0.085 * (f * f)
            bow_top = 0.045 * (f * f)
            gl_bot.append(bm_gl.verts.new((f * wb0, y_ws0 + bow_bot, z_ws0)))
            gl_top.append(bm_gl.verts.new((f * wr1, y_ws1 + bow_top, z_ws1 + 0.015 * (1.0 - f * f))))
        for ci in range(ws_cols - 1):
            bm_gl.faces.new((gl_top[ci], gl_top[ci + 1], gl_bot[ci + 1], gl_bot[ci]))
        chassis_parts.append(_new_mesh_obj("Roadster_Windshield", bm_gl, mats["glass"], smooth=True))

        bm_fr = bmesh.new()
        for sx in (-1.0, 1.0):
            p0 = Vector((sx * wb0, y_ws0 + 0.085, z_ws0))
            p1 = Vector((sx * wr1, y_ws1 + 0.045, z_ws1))
            mid = 0.5 * (p0 + p1)
            dvec = p1 - p0
            bmesh.ops.create_cube(
                bm_fr, size=1.0,
                matrix=Matrix.Translation(mid) @ dvec.to_track_quat("Z", "Y").to_matrix().to_4x4()
                @ Matrix.Diagonal((0.052, 0.052, dvec.length + 0.02, 1.0))
            )
            hy = y_front + (u_a + 0.24) * L
            hz = eval_curve(z_belt, u_a + 0.22) - 0.02
            hoop_rings = []
            for a_i in range(15):
                ang = math.pi * a_i / 14.0
                cx = sx * W2 * 0.36 + 0.145 * math.cos(ang)
                cz = hz + 0.21 * math.sin(ang)
                nx, nz = math.cos(ang), math.sin(ang)
                ring_h = []
                for ti in range(10):
                    ta = 2.0 * math.pi * ti / 10.0
                    rad = 0.024
                    ring_h.append(bm_fr.verts.new((cx + rad * math.cos(ta) * nx, hy + rad * math.sin(ta), cz + rad * math.cos(ta) * nz)))
                hoop_rings.append(ring_h)
            for ri in range(len(hoop_rings) - 1):
                r0, r1 = hoop_rings[ri], hoop_rings[ri + 1]
                for ti in range(10):
                    nti = (ti + 1) % 10
                    bm_fr.faces.new((r0[ti], r1[ti], r1[nti], r0[nti]))
        # Curved top windshield header rail
        for ci in range(ws_cols - 1):
            f0 = -1.0 + 2.0 * ci / (ws_cols - 1)
            f1 = -1.0 + 2.0 * (ci + 1) / (ws_cols - 1)
            q0 = Vector((f0 * wr1, y_ws1 + 0.045 * (f0 * f0), z_ws1 + 0.015 * (1.0 - f0 * f0)))
            q1 = Vector((f1 * wr1, y_ws1 + 0.045 * (f1 * f1), z_ws1 + 0.015 * (1.0 - f1 * f1)))
            qd = q1 - q0
            bmesh.ops.create_cube(
                bm_fr, size=1.0,
                matrix=Matrix.Translation(0.5 * (q0 + q1)) @ qd.to_track_quat("Z", "Y").to_matrix().to_4x4()
                @ Matrix.Diagonal((0.055, 0.050, qd.length + 0.015, 1.0))
            )
        chassis_parts.append(_new_mesh_obj("Roadster_Frame", bm_fr, mats["chrome"], smooth=True))

        # Twin painted speedster tonneau cowls behind roll hoops!
        bm_hump = bmesh.new()
        hy_c = y_front + (u_a + 0.34) * L
        hz_c = eval_curve(z_belt, u_a + 0.34) + 0.02
        for sx in (-1.0, 1.0):
            bmesh.ops.create_icosphere(
                bm_hump, subdivisions=2, radius=1.0,
                matrix=Matrix.Translation((sx * W2 * 0.36, hy_c, hz_c)) @ Matrix.Diagonal((0.20, 0.34, 0.085, 1.0))
            )
        chassis_parts.append(_new_mesh_obj("Roadster_Speedster_Cowls", bm_hump, mats["paint"], smooth=True))
    else:
        steps_gh = 32
        gh_u = [u_start + (i / steps_gh) * (u_end - u_start) for i in range(steps_gh + 1)]

        def roof_z(u_val: float) -> float:
            zb0 = eval_curve(z_belt, u_start)
            zb1 = eval_curve(z_belt, u_end)
            z_roof_peak = H
            z_rear_cant = H * (0.985 if bp.body_type in ("mpv", "van", "lav", "pickup") else 0.955)
            # Smooth Hermite/cosine transition across A-pillar -> Crown -> C-pillar
            if u_val < u_a:
                s = _smoothstep(u_start, u_a, u_val)
                t_lin = (u_val - u_start) / max(1e-4, u_a - u_start)
                return zb0 + (z_roof_peak - zb0) * (0.35 * t_lin + 0.65 * s)
            if u_val > u_c:
                s = _smoothstep(u_c, u_end, u_val)
                t_lin = (u_val - u_c) / max(1e-4, u_end - u_c)
                return z_rear_cant + (zb1 - z_rear_cant) * (0.45 * t_lin + 0.55 * s)
            t = (u_val - u_a) / max(1e-4, u_c - u_a)
            arc = math.sin(math.pi * t) * (0.012 if bp.body_type not in ("van", "pickup") else 0.005)
            return z_roof_peak - (z_roof_peak - z_rear_cant) * _smoothstep(u_a, u_c, u_val) + arc

        def roof_w(u_val: float) -> float:
            wb = eval_curve(w_belt, u_val) * W2
            if u_val < u_a:
                s = _smoothstep(u_start, u_a, u_val)
                return wb * (0.94 + (bp.roof_width_ratio - 0.94) * s)
            if u_val > u_c:
                s = _smoothstep(u_c, u_end, u_val)
                return wb * (bp.roof_width_ratio + (0.91 - bp.roof_width_ratio) * s)
            return wb * bp.roof_width_ratio

        # 9-point curved side-tumblehome & front/rear bow greenhouse glazing
        bm_gl = bmesh.new()
        gl_rings = []
        bow_amp = 0.085 if bp.body_type not in ("van", "pickup") else 0.048
        for u_val in gh_u:
            y = y_front + u_val * L
            zb = eval_curve(z_belt, u_val) + 0.006
            zr = roof_z(u_val) - 0.018
            wb = eval_curve(w_belt, u_val) * W2 * 0.955
            wr = roof_w(u_val) * 0.965
            # Tumblehome camber mid-glass bows gracefully outward!
            w_mid = 0.52 * wb + 0.48 * wr + 0.032
            z_mid = 0.52 * zb + 0.48 * zr
            # Longitudinal plan bow at windshield & rear window so glass wraps horizontally cleanly
            if u_val < u_a:
                f_bow = bow_amp * (1.0 - _smoothstep(u_start, u_a, u_val) * 0.55)
            elif u_val > u_c:
                f_bow = -bow_amp * 0.72 * (0.45 + 0.55 * _smoothstep(u_c, u_end, u_val))
            else:
                f_bow = 0.0

            gl_rings.append([
                bm_gl.verts.new((-wb, y + f_bow * 0.92, zb)),
                bm_gl.verts.new((-w_mid, y + f_bow * 0.85, z_mid)),
                bm_gl.verts.new((-wr, y + f_bow * 0.72, zr)),
                bm_gl.verts.new((-wr * 0.52, y + f_bow * 0.25, zr + 0.016)),
                bm_gl.verts.new((0.0, y, zr + 0.022)),
                bm_gl.verts.new((wr * 0.52, y + f_bow * 0.25, zr + 0.016)),
                bm_gl.verts.new((wr, y + f_bow * 0.72, zr)),
                bm_gl.verts.new((w_mid, y + f_bow * 0.85, z_mid)),
                bm_gl.verts.new((wb, y + f_bow * 0.92, zb)),
            ])
        for i in range(len(gl_rings) - 1):
            r0, r1 = gl_rings[i], gl_rings[i + 1]
            for j in range(8):
                bm_gl.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
        chassis_parts.append(_new_mesh_obj("Greenhouse_Glass", bm_gl, mats["glass"], smooth=True))

        # Sculpted C1 Curved Roof Panel + Dark Headliner
        bm_roof = bmesh.new()
        bm_headliner = bmesh.new()
        roof_rings = []
        hl_rings = []
        r_steps = 16
        for i in range(r_steps + 1):
            u_val = u_a - 0.015 + ((u_c + 0.015) - (u_a - 0.015)) * (i / r_steps)
            y = y_front + u_val * L
            zr = roof_z(u_val)
            wr = roof_w(u_val)
            roof_rings.append([
                bm_roof.verts.new((-wr * 1.01, y, zr - 0.022)),
                bm_roof.verts.new((-wr * 0.86, y, zr + 0.004)),
                bm_roof.verts.new((-wr * 0.45, y, zr + 0.020)),
                bm_roof.verts.new((0.0, y, zr + 0.026)),
                bm_roof.verts.new((wr * 0.45, y, zr + 0.020)),
                bm_roof.verts.new((wr * 0.86, y, zr + 0.004)),
                bm_roof.verts.new((wr * 1.01, y, zr - 0.022)),
            ])
            hl_rings.append([
                bm_headliner.verts.new((-wr * 0.94, y, zr - 0.026)),
                bm_headliner.verts.new((0.0, y, zr - 0.012)),
                bm_headliner.verts.new((wr * 0.94, y, zr - 0.026)),
            ])
        for i in range(len(roof_rings) - 1):
            r0, r1 = roof_rings[i], roof_rings[i + 1]
            for j in range(6):
                bm_roof.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
            h0, h1 = hl_rings[i], hl_rings[i + 1]
            for j in range(2):
                bm_headliner.faces.new((h0[j], h0[j + 1], h1[j + 1], h1[j]))
        chassis_parts.append(_new_mesh_obj("Roof_Panel", bm_roof, mats["paint"], smooth=True))
        chassis_parts.append(_new_mesh_obj("Roof_Headliner", bm_headliner, mats["interior"], smooth=True))

        # Flush Integrated Curved A-Pillar, C/D-Pillar, Cant Rails, Satin B/C Pillars & Belt Trim
        bm_pil_paint = bmesh.new()
        bm_pil_black = bmesh.new()
        bm_pil_chrome = bmesh.new()

        def add_flush_strip(bm_t: bmesh.types.BMesh, pts_seq: list[Vector], thickness: float, depth: float) -> None:
            for k in range(len(pts_seq) - 1):
                p0, p1 = pts_seq[k], pts_seq[k + 1]
                d = p1 - p0
                if d.length > 1e-4:
                    bmesh.ops.create_cube(
                        bm_t, size=1.0,
                        matrix=Matrix.Translation(0.5 * (p0 + p1)) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
                        @ Matrix.Diagonal((thickness, depth, d.length + 0.012, 1.0))
                    )

        for sx in (-1.0, 1.0):
            # Curved A-pillar strip following glass edge cleanly!
            a_pts = []
            for k in range(7):
                u_v = u_start + (u_a - u_start) * (k / 6.0)
                y_v = y_front + u_v * L + bow_amp * (1.0 - _smoothstep(u_start, u_a, u_v) * 0.55) * 0.84
                wb_v = eval_curve(w_belt, u_v) * W2 * 0.96
                wr_v = roof_w(u_v) * 0.98
                s = _smoothstep(u_start, u_a, u_v)
                a_pts.append(Vector((sx * (wb_v * (1 - s) + wr_v * s), y_v, roof_z(u_v) - 0.008)))
            add_flush_strip(bm_pil_paint, a_pts, 0.044, 0.056)

            # Curved C/D pillar strip
            c_pts = []
            for k in range(7):
                u_v = u_c + (u_end - u_c) * (k / 6.0)
                y_v = y_front + u_v * L - bow_amp * 0.72 * (0.45 + 0.55 * _smoothstep(u_c, u_end, u_v)) * 0.84
                wb_v = eval_curve(w_belt, u_v) * W2 * 0.945
                wr_v = roof_w(u_v) * 0.955
                s = _smoothstep(u_c, u_end, u_v)
                c_pts.append(Vector((sx * (wr_v * (1 - s) + wb_v * s), y_v, roof_z(u_v) - 0.008)))
            add_flush_strip(bm_pil_paint, c_pts, 0.032, 0.088)

            # Flush curved roof cant-rail bridging A-top to C-top
            cant_pts = []
            for k in range(7):
                u_v = u_a + (u_c - u_a) * (k / 6.0)
                cant_pts.append(Vector((sx * roof_w(u_v) * 0.985, y_front + u_v * L, roof_z(u_v) - 0.012)))
            add_flush_strip(bm_pil_paint, cant_pts, 0.044, 0.044)

            # Flush Satin-Black B & C vertical window dividers bowing gently with glass tumblehome!
            for u_p in bp.pillar_u_stops:
                if u_a < u_p < u_c - 0.025:
                    y_p = y_front + u_p * L
                    zb_p = eval_curve(z_belt, u_p)
                    zr_p = roof_z(u_p) - 0.012
                    wb_p = eval_curve(w_belt, u_p) * W2 * 0.962
                    wr_p = roof_w(u_p) * 0.972
                    w_mid_p = 0.52 * wb_p + 0.48 * wr_p + 0.033
                    z_mid_p = 0.52 * zb_p + 0.48 * zr_p
                    add_flush_strip(bm_pil_black, [
                        Vector((sx * wb_p, y_p, zb_p)),
                        Vector((sx * w_mid_p, y_p, z_mid_p)),
                        Vector((sx * wr_p, y_p, zr_p)),
                    ], 0.022, 0.068)

            # Beltline window seal molding (Chrome or Gloss Black)
            belt_pts = []
            for k in range(8):
                u_v = (u_start + 0.03) + ((u_end - 0.02) - (u_start + 0.03)) * (k / 7.0)
                belt_pts.append(Vector((sx * eval_curve(w_belt, u_v) * W2 * 0.965, y_front + u_v * L, eval_curve(z_belt, u_v) + 0.004)))
            add_flush_strip(bm_pil_chrome if bp.has_chrome_window_trim else bm_pil_black, belt_pts, 0.024, 0.022)

        chassis_parts.append(_new_mesh_obj("Body_Pillars", bm_pil_paint, mats["paint"], smooth=True))
        chassis_parts.append(_new_mesh_obj("Trim_Pillars_Black", bm_pil_black, mats["trim_gloss"], smooth=True))
        if bp.has_chrome_window_trim:
            chassis_parts.append(_new_mesh_obj("Trim_Window_Chrome", bm_pil_chrome, mats["chrome"], smooth=True))

        if bp.has_roof_rails:
            bm_rr = bmesh.new()
            u_r0 = u_a + 0.05
            u_r1 = u_c - 0.04
            for sx in (-1.0, 1.0):
                p0 = Vector((sx * roof_w(u_r0) * 0.84, y_front + u_r0 * L, roof_z(u_r0) + 0.028))
                p1 = Vector((sx * roof_w(u_r1) * 0.84, y_front + u_r1 * L, roof_z(u_r1) + 0.024))
                add_flush_strip(bm_rr, [p0, 0.5 * (p0 + p1) + Vector((0, 0, 0.008)), p1], 0.030, 0.036)
                for u_st in (u_r0 + 0.02, 0.5 * (u_r0 + u_r1), u_r1 - 0.02):
                    ps = Vector((sx * roof_w(u_st) * 0.84, y_front + u_st * L, roof_z(u_st) + 0.006))
                    add_flush_strip(bm_rr, [ps, ps + Vector((0, 0, 0.022))], 0.028, 0.050)
            chassis_parts.append(_new_mesh_obj("Roof_Rails", bm_rr, mats["alloy"], smooth=True))

        if bp.has_rear_spoiler:
            bm_spoil = bmesh.new()
            bmesh.ops.create_cube(bm_spoil, size=1.0)
            y_sp = y_front + u_c * L + 0.08
            z_sp = roof_z(u_c) + 0.005
            for v in bm_spoil.verts:
                v.co.x *= roof_w(u_c) * 1.96
                v.co.y = y_sp + v.co.y * 0.22
                v.co.z = z_sp + v.co.z * 0.034 + (0.018 if v.co.y > y_sp else 0.0)
            chassis_parts.append(_new_mesh_obj("Rear_Spoiler", bm_spoil, mats["paint"], smooth=True))

        if bp.has_roof_antenna:
            bm_ant = bmesh.new()
            y_ant = y_front + (u_c - 0.08) * L
            z_ant = roof_z(u_c - 0.08) + 0.024
            bmesh.ops.create_cone(
                bm_ant, cap_ends=True, segments=6, radius1=0.028, radius2=0.008, depth=0.065,
                matrix=Matrix.Translation((0.0, y_ant, z_ant + 0.02)) @ Matrix.Diagonal((0.45, 1.35, 1.0, 1.0))
                @ Matrix.Rotation(math.radians(-18), 4, "X")
            )
            chassis_parts.append(_new_mesh_obj("Roof_SharkFin", bm_ant, mats["trim_gloss"], smooth=True))

    # 5. Sculpted Wing Mirrors + Turn Indicator Strip + Door Handles + 3D Door Shut-Line Seams + Sliding Rails
    bm_mir_cap = bmesh.new()
    bm_mir_arm = bmesh.new()
    u_mir = min(bp.greenhouse_u_start + 0.13, 0.44)
    y_mir = y_front + u_mir * L
    z_mir = eval_curve(z_belt, u_mir) + 0.042
    w_mir_base = eval_curve(w_belt, u_mir) * W2
    for sx in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_mir_arm, size=1.0,
            matrix=Matrix.Translation((sx * (w_mir_base + 0.045), y_mir, z_mir - 0.022))
            @ Matrix.Diagonal((0.11, 0.046, 0.028, 1.0))
        )
        bmesh.ops.create_icosphere(
            bm_mir_cap, subdivisions=2, radius=1.0,
            matrix=Matrix.Translation((sx * (w_mir_base + 0.098), y_mir + 0.015, z_mir + 0.015))
            @ Matrix.Diagonal((0.088, 0.072, 0.056, 1.0))
        )
    chassis_parts.append(_new_mesh_obj("Mirror_Caps", bm_mir_cap, mats["paint"], smooth=True))
    chassis_parts.append(_new_mesh_obj("Mirror_Arms", bm_mir_arm, mats["trim_matte"], smooth=True))

    bm_han = bmesh.new()
    bm_seams = bmesh.new()
    handle_u_list = [bp.pillar_u_stops[0] - 0.045]
    if bp.side_window_bays >= 3 and not bp.open_roadster:
        rear_han_u = (bp.pillar_u_stops[0] + 0.04) if bp.has_sliding_door_track else (
            bp.pillar_u_stops[1] - 0.045 if len(bp.pillar_u_stops) > 1 else bp.pillar_u_stops[0] + 0.14
        )
        handle_u_list.append(rear_han_u)
    for u_h in handle_u_list:
        yh = y_front + u_h * L
        zh = eval_curve(z_belt, u_h) - 0.095
        xh = eval_curve(w_belt, u_h) * W2 + 0.032
        for sx in (-1.0, 1.0):
            bmesh.ops.create_cube(
                bm_han, size=1.0,
                matrix=Matrix.Translation((sx * xh, yh, zh)) @ Matrix.Diagonal((0.024, 0.155, 0.028, 1.0))
            )
    # Recessed 3D door panel shut-line cuts (A-fender seam, B-pillar door seam, rear quarter seam)
    seam_u_list = [bp.greenhouse_u_start + 0.05, bp.pillar_u_stops[0]]
    if len(bp.pillar_u_stops) > 1 and not bp.open_roadster:
        seam_u_list.append(bp.pillar_u_stops[1] + 0.02)
    for u_s in seam_u_list:
        ys = y_front + u_s * L
        zb_s = eval_curve(z_belt, u_s)
        zs_s = eval_curve(z_sill, u_s) + 0.06
        xs = eval_curve(w_belt, u_s) * W2 + 0.028
        for sx in (-1.0, 1.0):
            bmesh.ops.create_cube(
                bm_seams, size=1.0,
                matrix=Matrix.Translation((sx * xs, ys, 0.5 * (zb_s + zs_s)))
                @ Matrix.Diagonal((0.008, 0.009, max(0.25, zb_s - zs_s), 1.0))
            )
    chassis_parts.append(_new_mesh_obj("Door_Handles", bm_han, mats["paint"], smooth=True))
    chassis_parts.append(_new_mesh_obj("Door_Seams", bm_seams, mats["trim_matte"], smooth=False))

    if bp.has_sliding_door_track:
        bm_tr = bmesh.new()
        y0, y1 = bp.sliding_door_y_range
        u_mid_t = ((0.5 * (y0 + y1)) - y_front) / L
        z_t = eval_curve(z_belt, u_mid_t) - 0.055
        for sx in (-1.0, 1.0):
            x_t = eval_curve(w_belt, u_mid_t) * W2 + 0.032
            bmesh.ops.create_cube(
                bm_tr, size=1.0,
                matrix=Matrix.Translation((sx * x_t, 0.5 * (y0 + y1), z_t))
                @ Matrix.Diagonal((0.016, y1 - y0, 0.022, 1.0))
            )
        chassis_parts.append(_new_mesh_obj("Sliding_Door_Track", bm_tr, mats["trim_matte"], smooth=False))

    # 6. Curved Multi-Column Front Grille, Lower Air Dam, Fog-Lamp Intakes, Skid Plates, Badges & UK Plates
    y_nose_tip = _nose_apex_y - 0.008
    z_f_belt = eval_curve(z_belt, 0.0)
    z_f_sill = eval_curve(z_sill, 0.0)
    w_f_half = eval_curve(w_belt, 0.0) * W2
    g_z = z_f_sill + (z_f_belt - z_f_sill) * (0.58 if bp.grille_style != "3bar_chrome" else 0.62)
    g_w = w_f_half * (1.04 if bp.grille_style in ("hex", "wide_trap") else 1.00)
    g_h = max(0.16, min(z_f_belt - z_f_sill - 0.06, (z_f_belt - z_f_sill) * (0.44 if bp.grille_style != "van_octa" else 0.58)))

    def grille_y(px: float) -> float:
        return y_nose_tip - 0.004 + 0.095 * (abs(px) / max(0.2, g_w * 0.5)) ** 1.75

    bm_gframe = bmesh.new()
    bm_gmesh = bmesh.new()

    # Build 11-column curved grille polygon so it wraps around the sculpted bumper curvature cleanly!
    top_hw = g_w * (0.42 if bp.grille_style == "hex" else 0.46)
    bot_hw = g_w * (0.34 if bp.grille_style in ("hex", "wide_trap") else 0.42)
    n_cols = 10
    top_f, bot_f, top_b, bot_b = [], [], [], []
    for ci in range(n_cols + 1):
        f = -1.0 + 2.0 * ci / n_cols
        px_t = f * top_hw
        px_b = f * bot_hw
        pz_t = g_z + g_h * 0.46 - 0.015 * (f * f)
        pz_b = g_z - g_h * 0.46 + 0.015 * (f * f)
        top_f.append(bm_gmesh.verts.new((px_t, grille_y(px_t), pz_t)))
        bot_f.append(bm_gmesh.verts.new((px_b, grille_y(px_b), pz_b)))
        top_b.append(bm_gmesh.verts.new((px_t * 0.94, grille_y(px_t) + 0.055, pz_t)))
        bot_b.append(bm_gmesh.verts.new((px_b * 0.94, grille_y(px_b) + 0.055, pz_b)))
    for ci in range(n_cols):
        bm_gmesh.faces.new((top_f[ci], bot_f[ci], bot_f[ci + 1], top_f[ci + 1]))
        bm_gmesh.faces.new((top_f[ci], top_b[ci], top_b[ci + 1], top_f[ci + 1]))
        bm_gmesh.faces.new((bot_f[ci], bot_f[ci + 1], bot_b[ci + 1], bot_b[ci]))
    bm_gmesh.faces.new((top_f[0], top_b[0], bot_b[0], bot_f[0]))
    bm_gmesh.faces.new((top_f[-1], bot_f[-1], bot_b[-1], top_b[-1]))

    frame_mat = mats["chrome"] if bp.grille_style in ("hex", "3bar_chrome", "van_octa") else mats["trim_gloss"]
    # Curved bezel along top, bottom, and angled side edges
    for ci in range(n_cols):
        for z_top_flag, hw_cur, z_c in ((True, top_hw, g_z + g_h * 0.46), (False, bot_hw, g_z - g_h * 0.46)):
            f0 = -1.0 + 2.0 * ci / n_cols
            f1 = -1.0 + 2.0 * (ci + 1) / n_cols
            p0 = Vector((f0 * hw_cur, grille_y(f0 * hw_cur) - 0.005, z_c + (-0.015 if z_top_flag else 0.015) * (f0 * f0)))
            p1 = Vector((f1 * hw_cur, grille_y(f1 * hw_cur) - 0.005, z_c + (-0.015 if z_top_flag else 0.015) * (f1 * f1)))
            d = p1 - p0
            bmesh.ops.create_cube(
                bm_gframe, size=1.0,
                matrix=Matrix.Translation(0.5 * (p0 + p1)) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
                @ Matrix.Diagonal((0.018, 0.018, d.length + 0.008, 1.0))
            )
    for sx in (-1.0, 1.0):
        pt = Vector((sx * top_hw, grille_y(sx * top_hw) - 0.005, g_z + g_h * 0.44))
        pb = Vector((sx * bot_hw, grille_y(sx * bot_hw) - 0.005, g_z - g_h * 0.44))
        ds = pb - pt
        bmesh.ops.create_cube(
            bm_gframe, size=1.0,
            matrix=Matrix.Translation(0.5 * (pt + pb)) @ ds.to_track_quat("Z", "Y").to_matrix().to_4x4()
            @ Matrix.Diagonal((0.018, 0.018, ds.length + 0.010, 1.0))
        )
    # Horizontal chrome/gloss grille slats conforming to grille curve
    n_bars = 3 if bp.grille_style in ("3bar_chrome", "van_octa") else 2
    for bi in range(n_bars):
        t_b = (bi + 1) / (n_bars + 1)
        bz = (g_z - g_h * 0.42) + t_b * (g_h * 0.84)
        bw_h = bot_hw + t_b * (top_hw - bot_hw)
        for ci in range(n_cols):
            f0 = -1.0 + 2.0 * ci / n_cols
            f1 = -1.0 + 2.0 * (ci + 1) / n_cols
            q0 = Vector((f0 * bw_h, grille_y(f0 * bw_h) - 0.004, bz))
            q1 = Vector((f1 * bw_h, grille_y(f1 * bw_h) - 0.004, bz))
            qd = q1 - q0
            bmesh.ops.create_cube(
                bm_gframe, size=1.0,
                matrix=Matrix.Translation(0.5 * (q0 + q1)) @ qd.to_track_quat("Z", "Y").to_matrix().to_4x4()
                @ Matrix.Diagonal((0.020 if bp.grille_style == "3bar_chrome" else 0.011, 0.014, qd.length + 0.005, 1.0))
            )

    # Lower air dam & sculpted chin splitter
    bmesh.ops.create_cube(
        bm_gmesh, size=1.0,
        matrix=Matrix.Translation((0, y_nose_tip + 0.068, z_f_sill + 0.044)) @ Matrix.Diagonal((w_f_half * 1.00, 0.058, 0.056, 1.0))
    )
    chassis_parts.append(_new_mesh_obj("Front_Grille_Frame", bm_gframe, frame_mat, smooth=True))
    chassis_parts.append(_new_mesh_obj("Front_Grille_Mesh", bm_gmesh, mats["grille"], smooth=True))

    # Fog-Lamp Corner Air Curtains & Chrome Bezel Rings + Projector Optix
    if bp.has_fog_cheeks:
        bm_fog_h = bmesh.new()
        bm_fog_r = bmesh.new()
        bm_fog_l = bmesh.new()
        for sx in (-1.0, 1.0):
            fx = sx * w_f_half * 0.72
            fy = y_front + plan_wrap_y(0.0, 0.72) - 0.054
            fz = z_f_sill + (z_f_belt - z_f_sill) * 0.28
            rot_y = Matrix.Rotation(sx * math.radians(-22), 4, "Z")
            bmesh.ops.create_cube(
                bm_fog_h, size=1.0,
                matrix=Matrix.Translation((fx, fy, fz)) @ rot_y @ Matrix.Diagonal((0.18, 0.045, 0.095, 1.0))
            )
            bmesh.ops.create_cone(
                bm_fog_r, cap_ends=True, segments=16, radius1=0.036, radius2=0.036, depth=0.022,
                matrix=Matrix.Translation((fx, fy - 0.018, fz)) @ rot_y @ Matrix.Rotation(math.pi * 0.5, 4, "X")
            )
            bmesh.ops.create_icosphere(
                bm_fog_l, subdivisions=1, radius=0.024,
                matrix=Matrix.Translation((fx, fy - 0.024, fz))
            )
        chassis_parts.append(_new_mesh_obj("Fog_Housings", bm_fog_h, mats["trim_gloss"], smooth=True))
        chassis_parts.append(_new_mesh_obj("Fog_Chrome_Bezels", bm_fog_r, mats["chrome"], smooth=True))
        chassis_parts.append(_new_mesh_obj("Fog_Projectors", bm_fog_l, mats["headlight_led"], smooth=True))

    # Brushed Silver SUV/Pickup Front & Rear Skid Plates
    y_tail_tip = _tail_apex_y + 0.006
    if bp.has_skid_plates:
        bm_sk = bmesh.new()
        bmesh.ops.create_cube(
            bm_sk, size=1.0,
            matrix=Matrix.Translation((0, y_nose_tip + 0.042, z_f_sill + 0.018))
            @ Matrix.Rotation(math.radians(24), 4, "X") @ Matrix.Diagonal((w_f_half * 0.92, 0.070, 0.038, 1.0))
        )
        bmesh.ops.create_cube(
            bm_sk, size=1.0,
            matrix=Matrix.Translation((0, y_tail_tip - 0.025, eval_curve(z_sill, 1.0) + 0.032))
            @ Matrix.Diagonal((eval_curve(w_belt, 1.0) * W2 * 1.02, 0.065, 0.068, 1.0))
        )
        chassis_parts.append(_new_mesh_obj("Skid_Plates", bm_sk, mats["skid_silver"], smooth=True))

    # Front & Rear Ford Blue Oval Badges
    bm_badge = bmesh.new()
    badge_z_f = min(z_f_belt - 0.012, g_z + g_h * 0.56)
    bmesh.ops.create_icosphere(
        bm_badge, subdivisions=2, radius=1.0,
        matrix=Matrix.Translation((0, grille_y(0.0) - 0.010, badge_z_f)) @ Matrix.Diagonal((0.064, 0.014, 0.027, 1.0))
    )
    bmesh.ops.create_icosphere(
        bm_badge, subdivisions=2, radius=1.0,
        matrix=Matrix.Translation((0, y_tail_tip + 0.004, eval_curve(z_belt, 1.0) - 0.06)) @ Matrix.Diagonal((0.058, 0.014, 0.024, 1.0))
    )
    chassis_parts.append(_new_mesh_obj("Ford_Badges", bm_badge, mats["badge_blue"], smooth=True))

    # UK Plates
    bm_pf = bmesh.new()
    bmesh.ops.create_cube(bm_pf, size=1.0, matrix=Matrix.Translation((0, grille_y(0.0) - 0.008, max(z_f_sill + 0.105, g_z - g_h * 0.52))) @ Matrix.Diagonal((0.42, 0.014, 0.082, 1.0)))
    bm_pr = bmesh.new()
    bmesh.ops.create_cube(bm_pr, size=1.0, matrix=Matrix.Translation((0, y_tail_tip + 0.004, eval_curve(z_sill, 1.0) + 0.22)) @ Matrix.Diagonal((0.44, 0.014, 0.088, 1.0)))
    chassis_parts.append(_new_mesh_obj("Plate_Front", bm_pf, mats["plate_front"], smooth=False))
    chassis_parts.append(_new_mesh_obj("Plate_Rear", bm_pr, mats["plate_rear"], smooth=False))

    # Rear Lower Valance Diffuser & Exhaust Tips
    bm_diff = bmesh.new()
    bmesh.ops.create_cube(
        bm_diff, size=1.0,
        matrix=Matrix.Translation((0, y_tail_tip - 0.028, eval_curve(z_sill, 1.0) + 0.02))
        @ Matrix.Diagonal((eval_curve(w_belt, 1.0) * W2 * 1.48, 0.055, 0.065, 1.0))
    )
    chassis_parts.append(_new_mesh_obj("Rear_Diffuser", bm_diff, mats["trim_matte"], smooth=False))

    bm_ex = bmesh.new()
    z_ex = eval_curve(z_sill, 1.0) - 0.008
    ex_xs = (-W2 * 0.56, W2 * 0.56) if bp.has_dual_exhaust else (-W2 * 0.46,)
    for ex in ex_xs:
        bmesh.ops.create_cone(
            bm_ex, cap_ends=True, segments=16, radius1=0.042, radius2=0.042, depth=0.14,
            matrix=Matrix.Translation((ex, y_tail_tip - 0.04, z_ex)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
        )
    chassis_parts.append(_new_mesh_obj("Exhaust_Tips", bm_ex, mats["chrome"], smooth=True))

    # 7. Multi-Element Curved Corner Headlights + Clear Lens + Split Contoured Taillights
    hl_parts: list[bpy.types.Object] = []
    tl_parts: list[bpy.types.Object] = []

    bm_hl_housing = bmesh.new()
    bm_hl_chrome = bmesh.new()
    bm_hl_lens = bmesh.new()
    bm_hl_led = bmesh.new()

    is_puma_hi = bp.headlight_style == "puma_high"
    is_round = bp.headlight_style == "round90"
    u_hl = 0.075 if is_puma_hi else 0.008
    hl_z = eval_curve(z_belt, u_hl) + (0.045 if is_puma_hi else (-0.035 if bp.body_type in ("van", "pickup") else -0.015))
    hl_x_in = w_f_half * (0.58 if is_puma_hi else 0.46)
    hl_x_out = eval_curve(w_belt, 0.055) * W2 * (0.95 if is_puma_hi else 0.995)
    hl_y_in = y_nose_tip + 0.14 if is_puma_hi else (y_front + plan_wrap_y(0.0, 0.46) - 0.052)
    hl_y_out = y_front + (0.14 if is_puma_hi else 0.048) * L + plan_wrap_y(0.048, 0.97) - 0.034
    h_lamp = 0.125 if bp.headlight_style == "transit_tall" else (0.105 if is_puma_hi else 0.080)

    for sx in (-1.0, 1.0):
        if is_puma_hi:
            # Signature raised Porsche/Puma teardrop oval fender-top headlamp pod!
            p_c = Vector((sx * 0.5 * (hl_x_in + hl_x_out), 0.5 * (hl_y_in + hl_y_out), hl_z))
            bmesh.ops.create_icosphere(
                bm_hl_housing, subdivisions=2, radius=1.0,
                matrix=Matrix.Translation(p_c + Vector((0, 0.02, 0))) @ Matrix.Diagonal((0.15, 0.24, 0.085, 1.0))
            )
            bmesh.ops.create_icosphere(
                bm_hl_lens, subdivisions=2, radius=1.0,
                matrix=Matrix.Translation(p_c + Vector((0, -0.01, 0.015))) @ Matrix.Diagonal((0.135, 0.21, 0.070, 1.0))
            )
            bmesh.ops.create_icosphere(
                bm_hl_led, subdivisions=1, radius=0.042,
                matrix=Matrix.Translation(p_c + Vector((0, -0.04, 0.012)))
            )
        elif is_round:
            p_c = Vector((sx * 0.54 * (hl_x_in + hl_x_out), y_front + 0.018 * L + plan_wrap_y(0.018, 0.72) - 0.015, hl_z + 0.02))
            bmesh.ops.create_icosphere(
                bm_hl_housing, subdivisions=2, radius=1.0,
                matrix=Matrix.Translation(p_c) @ Matrix.Diagonal((0.115, 0.125, 0.075, 1.0))
            )
            bmesh.ops.create_cone(
                bm_hl_chrome, cap_ends=True, segments=16, radius1=0.045, radius2=0.045, depth=0.025,
                matrix=Matrix.Translation(p_c + Vector((0, -0.055, 0))) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
            )
            bmesh.ops.create_icosphere(
                bm_hl_led, subdivisions=1, radius=0.032,
                matrix=Matrix.Translation(p_c + Vector((0, -0.068, 0)))
            )
        else:
            # 5-segment curved wrap-around corner headlight pod + dual projector rings + LED DRL blade!
            p_in = Vector((sx * hl_x_in, hl_y_in, hl_z - 0.010))
            p_out = Vector((sx * hl_x_out, hl_y_out, hl_z + 0.028))
            mid = 0.5 * (p_in + p_out) + Vector((sx * 0.015, -0.028, 0.0))
            pts_hl = []
            for k in range(5):
                t = k / 4.0
                q = p_in.lerp(p_out, t)
                q.y = p_in.y * ((1.0 - t) ** 2) + mid.y * (2.0 * t * (1.0 - t)) + p_out.y * (t ** 2)
                pts_hl.append(q)
            for k in range(4):
                a, b = pts_hl[k], pts_hl[k + 1]
                d = b - a
                rm = d.to_track_quat("X", "Z").to_matrix().to_4x4() if sx > 0 else (-d).to_track_quat("X", "Z").to_matrix().to_4x4()
                bmesh.ops.create_cube(
                    bm_hl_housing, size=1.0,
                    matrix=Matrix.Translation(0.5 * (a + b) + Vector((0, 0.014, 0))) @ rm
                    @ Matrix.Diagonal((d.length + 0.01, 0.068, h_lamp, 1.0))
                )
                bmesh.ops.create_cube(
                    bm_hl_lens, size=1.0,
                    matrix=Matrix.Translation(0.5 * (a + b) + Vector((0, -0.016, 0))) @ rm
                    @ Matrix.Diagonal((d.length + 0.008, 0.018, h_lamp * 0.88, 1.0))
                )
                bmesh.ops.create_cube(
                    bm_hl_led, size=1.0,
                    matrix=Matrix.Translation(0.5 * (a + b) + Vector((sx * 0.004, -0.022, -h_lamp * 0.28))) @ rm
                    @ Matrix.Diagonal((d.length * 0.96, 0.016, 0.016, 1.0))
                )
            for pr_p in (0.5 * (pts_hl[1] + pts_hl[2]), 0.5 * (pts_hl[2] + pts_hl[3])):
                pr_p = pr_p + Vector((0, -0.022, 0.004))
                bmesh.ops.create_cone(
                    bm_hl_chrome, cap_ends=True, segments=14, radius1=0.026, radius2=0.026, depth=0.022,
                    matrix=Matrix.Translation(pr_p) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
                )
                bmesh.ops.create_icosphere(
                    bm_hl_led, subdivisions=1, radius=0.019,
                    matrix=Matrix.Translation(pr_p + Vector((0, -0.012, 0)))
                )

    chassis_parts.append(_new_mesh_obj("Headlamp_Housings", bm_hl_housing, mats["trim_gloss"], smooth=True))
    chassis_parts.append(_new_mesh_obj("Headlamp_Reflectors", bm_hl_chrome, mats["chrome"], smooth=True))
    chassis_parts.append(_new_mesh_obj("Headlamp_ClearLenses", bm_hl_lens, mats["glass_clear"], smooth=True))
    hl_parts.append(_new_mesh_obj("Light_Headlights_LED", bm_hl_led, mats["headlight_led"], smooth=True))

    # Multi-element Split Contoured Rear Taillights
    bm_tl_housing = bmesh.new()
    bm_tl_led = bmesh.new()
    z_r_belt = eval_curve(z_belt, 1.0)
    w_r_half = eval_curve(w_belt, 1.0) * W2
    for sx in (-1.0, 1.0):
        if bp.taillight_style == "vert_pillar" and bp.pickup_bed_start_y is None:
            bmesh.ops.create_cube(
                bm_tl_housing, size=1.0,
                matrix=Matrix.Translation((sx * w_r_half * 0.89, y_tail_tip - 0.036, z_r_belt + 0.03))
                @ Matrix.Diagonal((0.115, 0.085, 0.27, 1.0))
            )
            bmesh.ops.create_cube(
                bm_tl_led, size=1.0,
                matrix=Matrix.Translation((sx * w_r_half * 0.90, y_tail_tip - 0.022, z_r_belt + 0.03))
                @ Matrix.Diagonal((0.088, 0.062, 0.23, 1.0))
            )
        elif bp.taillight_style == "vert_pillar" and bp.pickup_bed_start_y is not None:
            bmesh.ops.create_cube(
                bm_tl_housing, size=1.0,
                matrix=Matrix.Translation((sx * w_r_half * 0.89, y_tail_tip - 0.036, z_r_belt - 0.14))
                @ Matrix.Diagonal((0.115, 0.085, 0.22, 1.0))
            )
            bmesh.ops.create_cube(
                bm_tl_led, size=1.0,
                matrix=Matrix.Translation((sx * w_r_half * 0.90, y_tail_tip - 0.022, z_r_belt - 0.14))
                @ Matrix.Diagonal((0.088, 0.062, 0.18, 1.0))
            )
        elif bp.taillight_style == "oval_ring":
            for rx_off, rz_off in ((-0.042, -0.085), (0.048, -0.075)):
                p_o = Vector((sx * (w_r_half * 0.72 + rx_off), y_tail_tip - 0.012, z_r_belt + rz_off))
                bmesh.ops.create_icosphere(
                    bm_tl_housing, subdivisions=2, radius=0.052,
                    matrix=Matrix.Translation(p_o) @ Matrix.Diagonal((1.0, 0.50, 1.0, 1.0))
                )
                bmesh.ops.create_icosphere(
                    bm_tl_led, subdivisions=2, radius=0.042,
                    matrix=Matrix.Translation(p_o + Vector((0, 0.010, 0))) @ Matrix.Diagonal((1.0, 0.50, 1.0, 1.0))
                )
        else:
            p_t0 = Vector((sx * w_r_half * 0.38, y_tail_tip - 0.010, z_r_belt - 0.070))
            p_t1 = Vector((sx * w_r_half * 0.94, y_tail_tip - 0.090, z_r_belt - 0.036))
            dt = p_t1 - p_t0
            rm = dt.to_track_quat("X", "Z").to_matrix().to_4x4() if sx > 0 else (-dt).to_track_quat("X", "Z").to_matrix().to_4x4()
            bmesh.ops.create_cube(
                bm_tl_housing, size=1.0,
                matrix=Matrix.Translation(0.5 * (p_t0 + p_t1) - Vector((0, 0.008, 0))) @ rm @ Matrix.Diagonal((dt.length + 0.016, 0.065, 0.095, 1.0))
            )
            bmesh.ops.create_cube(
                bm_tl_led, size=1.0,
                matrix=Matrix.Translation(0.5 * (p_t0 + p_t1)) @ rm @ Matrix.Diagonal((dt.length * 0.92, 0.058, 0.074, 1.0))
            )
    chassis_parts.append(_new_mesh_obj("Taillamp_Housings", bm_tl_housing, mats["trim_gloss"], smooth=True))
    tl_parts.append(_new_mesh_obj("Light_Taillights_LED", bm_tl_led, mats["taillight_brake"], smooth=True))

    chassis_parts.append(sw_obj)
    return chassis_parts, hl_parts, tl_parts


# ---------------------------------------------------------------------------
# Complete Vehicle Assembly + Standardized Pivot Hierarchy
# ---------------------------------------------------------------------------

def make_pivot(name: str, loc: Vector) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.2
    bpy.context.scene.collection.objects.link(empty)
    empty.location = loc
    return empty


def build_vehicle_from_blueprint(bp: VehicleBlueprint, out_glb_path: str) -> dict:
    """Build a complete clean-room Ford vehicle GLB with standard Three.js rig."""
    reset_scene()
    mats = create_material_library(bp.paint_rgb)

    chassis_parts, hl_parts, tl_parts = build_body_and_greenhouse(bp, mats)
    sw_obj = next((o for o in chassis_parts if o.name == "SteeringWheel"), None)
    body_meshes = [o for o in chassis_parts if o.name != "SteeringWheel"]
    body_obj = join_objects(body_meshes, "Body_Chassis")
    if body_obj is not None:
        es = body_obj.modifiers.new("CrispCreases", type="EDGE_SPLIT")
        es.split_angle = math.radians(40.0)
        bpy.context.view_layer.objects.active = body_obj
        bpy.ops.object.modifier_apply(modifier=es.name)
    join_objects(hl_parts, "Light_Headlights")
    join_objects(tl_parts, "Light_Taillights")

    y_front = -bp.length_m * 0.5
    y_ax_f = y_front + bp.front_overhang_m
    y_ax_r = y_ax_f + bp.wheelbase_m
    z_hub = bp.wheel_radius_m

    wheel_coords = {
        "FL": (Vector((-bp.track_half_m, y_ax_f, z_hub)), True, True),
        "FR": (Vector((bp.track_half_m, y_ax_f, z_hub)), False, True),
        "RL": (Vector((-bp.track_half_m, y_ax_r, z_hub)), True, False),
        "RR": (Vector((bp.track_half_m, y_ax_r, z_hub)), False, False),
    }

    wheel_meta = {}
    for q, (center, is_left, is_front) in wheel_coords.items():
        w_obj, c_obj = build_wheel_assembly(bp, mats, is_left=is_left)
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
            "radius_m": round(bp.wheel_radius_m, 4),
        }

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
        "slug": bp.slug,
        "polygons": total_tris,
        "draw_calls_est": len(bpy.data.materials),
        "ground_offset_z_m": 0.0,
        "wheels": wheel_meta,
        "steering": True,
        "lights": ["Light_Headlights", "Light_Taillights"],
        "paintable": True,
    }
