"""Non-destructive Blender 5.3.0 geometry reconstruction, PBR calibration, and wheel/light rigging.

Reads untouched raw downloaded Sketchfab CC BY 4.0 GLBs from `assets/vehicles/*.glb`,
applies lawful CC BY 4.0 adaptations (axis/scale normalization, ground-slab & hole fixes,
missing alloy rim synthesis, multi-material EcoSport decomposition, Focus clay PBR calibration,
and separate wheel/steer/headlight/taillight pivots), writes intermediate rigged GLBs to
`assets/vehicles-reconstructed/*.glb`, and optimizes every output into
`frontend/public/assets/vehicles/*.glb` via `scripts/optimize_glb.mjs`.
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
RAW_DIR = ROOT / "assets" / "vehicles"
RECON_DIR = ROOT / "assets" / "vehicles-reconstructed"
PUBLIC_DIR = ROOT / "frontend" / "public" / "assets" / "vehicles"
OPT_SCRIPT = ROOT / "scripts" / "optimize_glb.mjs"


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_bsdf(
    mat: bpy.types.Material,
    color: tuple[float, float, float] | None = None,
    metallic: float | None = None,
    roughness: float | None = None,
    alpha: float | None = None,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float | None = None,
) -> None:
    mat.use_nodes = True
    bsdf = None
    for n in mat.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            bsdf = n
            break
    if not bsdf:
        return
    if color is not None and not any(
        l.to_socket == bsdf.inputs["Base Color"] for l in mat.node_tree.links
    ):
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    if metallic is not None:
        bsdf.inputs["Metallic"].default_value = metallic
    if roughness is not None:
        bsdf.inputs["Roughness"].default_value = roughness
    if alpha is not None and alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
    if emission_strength is not None and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength


def get_or_create_mat(
    name: str,
    color: tuple[float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    alpha: float = 1.0,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    set_bsdf(
        mat,
        color=color,
        metallic=metallic,
        roughness=roughness,
        alpha=alpha,
        emission=emission,
        emission_strength=emission_strength,
    )
    return mat


def world_bounds(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    bpy.context.view_layer.update()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != "MESH":
            continue
        mw = o.matrix_world
        for corner in o.bound_box:
            wc = mw @ Vector(corner)
            mn.x = min(mn.x, wc.x)
            mn.y = min(mn.y, wc.y)
            mn.z = min(mn.z, wc.z)
            mx.x = max(mx.x, wc.x)
            mx.y = max(mx.y, wc.y)
            mx.z = max(mx.z, wc.z)
    return mn, mx


def bake_transforms_to_meshes(
    rot_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    target_length: float | None = None,
) -> float:
    """Apply world rotation cleanly, scale to target length (along Y), center XY at 0, ground min.z at 0."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    root = bpy.data.objects.new("NormRoot", None)
    bpy.context.scene.collection.objects.link(root)
    for o in list(bpy.context.scene.objects):
        if o != root and o.parent is None:
            o.parent = root
    root.rotation_euler = Euler(rot_euler, "XYZ")
    bpy.context.view_layer.update()

    mn, mx = world_bounds(meshes)
    cur_len = max(mx.y - mn.y, mx.x - mn.x, 1e-4)
    scale = (target_length / cur_len) if target_length else 1.0
    root.scale = (scale, scale, scale)
    bpy.context.view_layer.update()

    mn, mx = world_bounds(meshes)
    cx = (mn.x + mx.x) * 0.5
    cy = (mn.y + mx.y) * 0.5
    root.location = (-cx, -cy, -mn.z)
    bpy.context.view_layer.update()

    # Bake full world matrix into mesh vertex coordinates cleanly & remove hierarchy wrappers
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        o.data.transform(mw)
        o.data.update()
    for o in list(bpy.context.scene.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.update()
    return scale


def join_objects(objs: list[bpy.types.Object], name: str) -> bpy.types.Object | None:
    valid = [o for o in objs if o.type == "MESH" and len(o.data.polygons) > 0]
    if not valid:
        return None
    if len(valid) == 1:
        valid[0].name = name
        return valid[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined


def make_pivot(name: str, loc: Vector, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.2
    bpy.context.scene.collection.objects.link(empty)
    if parent is not None:
        empty.parent = parent
        empty.location = loc - parent.matrix_world.translation
    else:
        empty.location = loc
    return empty


def center_object_origin(obj: bpy.types.Object, pivot_world: Vector) -> None:
    """Shift mesh vertices so object local (0,0,0) sits exactly at pivot_world."""
    obj.data.transform(Matrix.Translation(-pivot_world))
    obj.data.update()


def split_left_right_to_quadrants(
    objs: list[bpy.types.Object], mid_x: float = 0.0, mid_y: float = 0.0
) -> dict[str, list[bpy.types.Object]]:
    """Split symmetric LR meshes (x<0 & x>0) cleanly by polygon centroid into FL/FR/RL/RR objects."""
    quads: dict[str, list[bpy.types.Object]] = {"FL": [], "FR": [], "RL": [], "RR": []}
    for obj in objs:
        me = obj.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        # Separate faces into whichever quadrants actually exist inside this mesh
        present = set()
        f_quad = []
        for f in bm.faces:
            c = f.calc_center_median()
            fb = "F" if c.y < mid_y else "R"
            lr = "L" if c.x < mid_x else "R"
            q = fb + lr
            present.add(q)
            f_quad.append(q)
        if len(present) == 1:
            bm.free()
            quads[next(iter(present))].append(obj)
            continue

        for q in sorted(present):
            q_bm = bm.copy()
            q_bm.faces.ensure_lookup_table()
            del_faces = [f for f, fq in zip(q_bm.faces, f_quad) if fq != q]
            if del_faces:
                bmesh.ops.delete(q_bm, geom=del_faces, context="FACES")
            if len(q_bm.faces) > 0:
                new_me = bpy.data.meshes.new(f"{obj.name}_{q}")
                q_bm.to_mesh(new_me)
                for s in obj.material_slots:
                    new_me.materials.append(s.material)
                new_obj = bpy.data.objects.new(f"{obj.name}_{q}", new_me)
                bpy.context.scene.collection.objects.link(new_obj)
                quads[q].append(new_obj)
            q_bm.free()
        bm.free()
        bpy.data.objects.remove(obj, do_unlink=True)
    return quads


def attach_rigged_wheels(
    wheel_quads: dict[str, list[bpy.types.Object]],
    caliper_quads: dict[str, list[bpy.types.Object]] | None = None,
) -> dict[str, dict]:
    """Create Steer_FL/FR -> Wheel_FL/FR + Wheel_RL/RR hierarchy centered at exact wheel hubs."""
    wheel_meta = {}
    for q in ("FL", "FR", "RL", "RR"):
        parts = [o for o in wheel_quads.get(q, []) if o.type == "MESH" and len(o.data.polygons) > 0]
        if not parts:
            continue
        mn, mx = world_bounds(parts)
        center = (mn + mx) * 0.5
        radius = round((mx.z - mn.z) * 0.5, 4)

        parent_node: bpy.types.Object | None = None
        if q in ("FL", "FR"):
            steer = make_pivot(f"Steer_{q}", center)
            parent_node = steer
            # Attach non-spinning brake caliper onto Steer_FL / Steer_FR!
            c_parts = [
                o
                for o in (caliper_quads or {}).get(q, [])
                if o.type == "MESH" and len(o.data.polygons) > 0
            ]
            if c_parts:
                cal = join_objects(c_parts, f"Caliper_{q}")
                center_object_origin(cal, center)
                cal.parent = steer
                cal.location = (0.0, 0.0, 0.0)

        wmesh = join_objects(parts, f"Wheel_{q}")
        if wmesh:
            center_object_origin(wmesh, center)
            if parent_node is not None:
                wmesh.parent = parent_node
                wmesh.location = (0.0, 0.0, 0.0)
            else:
                wmesh.location = center

        wheel_meta[q] = {
            "center": [round(center.x, 4), round(center.y, 4), round(center.z, 4)],
            "radius_m": radius,
        }
    return wheel_meta


def smooth_all_meshes() -> None:
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and len(o.data.polygons) > 0:
            for p in o.data.polygons:
                p.use_smooth = True


def reconstruct_mustang() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-mustang.glb"))
    # Front was +Y -> rotate 180° around Z so Front becomes -Y (glTF +Z), scaled to 4.78m GT coupe
    bake_transforms_to_meshes(rot_euler=(0.0, 0.0, math.pi), target_length=4.78)

    # Enhance glass & car paint subtly without changing semantic material names
    if "WindowGlass" in bpy.data.materials:
        set_bsdf(bpy.data.materials["WindowGlass"], color=(0.06, 0.09, 0.13), metallic=0.22, roughness=0.05, alpha=0.40)
    if "CarPaint2" in bpy.data.materials:
        set_bsdf(bpy.data.materials["CarPaint2"], metallic=0.86, roughness=0.20)
    if "Black_matt" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Black_matt"], color=(0.03, 0.035, 0.04), roughness=0.72)
    if "Black_Matt" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Black_Matt"], color=(0.03, 0.035, 0.04), roughness=0.65)

    wheel_objs = []
    caliper_objs = []
    headlight_objs = []
    taillight_objs = []
    steering_objs = []
    static_objs = []

    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            continue
        n = o.name
        if n.startswith("Wheel_01_LR"):
            wheel_objs.append(o)
        elif n.startswith("Caliper"):
            caliper_objs.append(o)
        elif n.startswith("Light_LED"):
            headlight_objs.append(o)
        elif n.startswith("Light_Material.003"):
            taillight_objs.append(o)
        elif n.startswith("Circle_Black_Matt"):
            steering_objs.append(o)
        else:
            static_objs.append(o)

    w_quads = split_left_right_to_quadrants(wheel_objs, mid_x=0.0, mid_y=0.0)
    c_quads = split_left_right_to_quadrants(caliper_objs, mid_x=0.0, mid_y=0.0)
    wheel_meta = attach_rigged_wheels(w_quads, {"FL": c_quads["FL"], "FR": c_quads["FR"]})

    # Rear calipers attach to static chassis
    static_objs.extend(c_quads["RL"] + c_quads["RR"])

    hl_mat = get_or_create_mat(
        "Light_Headlight_LED", (0.95, 0.98, 1.0), metallic=0.2, roughness=0.08,
        emission=(0.95, 0.98, 1.0), emission_strength=0.45
    )
    tl_mat = get_or_create_mat(
        "Light_Taillight_Brake", (0.85, 0.03, 0.04), metallic=0.15, roughness=0.12,
        emission=(0.95, 0.04, 0.05), emission_strength=0.35
    )
    for o in headlight_objs:
        o.data.materials.clear()
        o.data.materials.append(hl_mat)
    join_objects(headlight_objs, "Light_Headlights")

    for o in taillight_objs:
        o.data.materials.clear()
        o.data.materials.append(tl_mat)
    join_objects(taillight_objs, "Light_Taillights")

    if steering_objs:
        # Remove the simplified grey stock wheel mesh & mount the detailed 3-spoke Mustang steering wheel + S550 cockpit
        old_sw = join_objects(steering_objs, "_OldSteeringTemp")
        sw_center = (0.4456, -0.4968, 0.9019)
        if old_sw:
            mn, mx = world_bounds([old_sw])
            c = (mn + mx) * 0.5
            sw_center = (float(c.x), float(c.y), float(c.z))
            bpy.data.objects.remove(old_sw, do_unlink=True)
        from mustang_cockpit_builder import build_mustang_representative_cockpit

        cockpit_parts, _sw = build_mustang_representative_cockpit(steering_pivot_loc=sw_center)
        static_objs.extend(cockpit_parts)

    join_objects(static_objs, "Body_Chassis")
    smooth_all_meshes()
    return {"wheels": wheel_meta, "lights": ["Light_Headlights", "Light_Taillights"], "steering": True}


def reconstruct_focus() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-focus.glb"))
    # Front was +Y -> rotate 180° around Z so Front becomes -Y, scale to 4.36m UK hatchback
    bake_transforms_to_meshes(rot_euler=(0.0, 0.0, math.pi), target_length=4.36)

    # Write calibrated PBR materials DIRECTLY into Blender material slots (fixing flat white clay chin!)
    mat_rules = {
        "body1": ((0.76, 0.80, 0.85), 0.72, 0.20, 1.0, None, 0.0),
        "tire1": ((0.035, 0.04, 0.045), 0.03, 0.86, 1.0, None, 0.0),
        "rubber1": ((0.04, 0.045, 0.05), 0.03, 0.84, 1.0, None, 0.0),
        "rubber_trim1": ((0.04, 0.045, 0.05), 0.04, 0.82, 1.0, None, 0.0),
        "weatherstrip1": ((0.035, 0.04, 0.045), 0.04, 0.82, 1.0, None, 0.0),
        "rim1": ((0.70, 0.74, 0.79), 0.88, 0.20, 1.0, None, 0.0),
        "inner_rim1": ((0.14, 0.16, 0.19), 0.75, 0.30, 1.0, None, 0.0),
        "window1": ((0.05, 0.08, 0.12), 0.22, 0.06, 0.56, None, 0.0),
        "glass1": ((0.72, 0.80, 0.88), 0.15, 0.05, 0.28, None, 0.0),
        "glass2": ((0.06, 0.10, 0.14), 0.20, 0.08, 0.45, None, 0.0),
        "black_glass1": ((0.03, 0.05, 0.08), 0.25, 0.07, 0.86, None, 0.0),
        "chrome1": ((0.86, 0.89, 0.93), 0.96, 0.09, 1.0, None, 0.0),
        "chrome1.001": ((0.86, 0.89, 0.93), 0.96, 0.09, 1.0, None, 0.0),
        "chrome_1": ((0.86, 0.89, 0.93), 0.96, 0.09, 1.0, None, 0.0),
        "reflector1": ((0.88, 0.91, 0.95), 0.95, 0.10, 1.0, None, 0.0),
        "reflector2": ((0.88, 0.91, 0.95), 0.95, 0.10, 1.0, None, 0.0),
        "mirrorMiddle1": ((0.86, 0.89, 0.93), 0.98, 0.06, 1.0, None, 0.0),
        "detail_glass_cle1": ((0.94, 0.97, 1.0), 0.20, 0.08, 0.75, (0.94, 0.97, 1.0), 0.42),
        "reverse_light1": ((0.94, 0.97, 1.0), 0.15, 0.10, 0.90, (0.94, 0.97, 1.0), 0.25),
        "tail_light1": ((0.82, 0.025, 0.035), 0.15, 0.12, 0.92, (0.90, 0.03, 0.04), 0.35),
        "detail_glass_red1": ((0.76, 0.02, 0.03), 0.18, 0.10, 0.85, (0.85, 0.02, 0.03), 0.28),
        "emblem1": ((0.03, 0.16, 0.56), 0.55, 0.22, 1.0, None, 0.0),
        "Color_I16": ((0.86, 0.89, 0.93), 0.95, 0.10, 1.0, None, 0.0),
        "M_0132_LightGray": ((0.46, 0.49, 0.53), 0.86, 0.28, 1.0, None, 0.0),
        "M_0133_Gray": ((0.24, 0.27, 0.31), 0.72, 0.38, 1.0, None, 0.0),
        "M_0135_DarkGray": ((0.045, 0.05, 0.06), 0.10, 0.58, 1.0, None, 0.0),
        "0135_DarkGray_1": ((0.05, 0.055, 0.065), 0.15, 0.55, 1.0, None, 0.0),
        "0135_DarkGray_2": ((0.045, 0.05, 0.06), 0.15, 0.55, 1.0, None, 0.0),
        "M_0136_Charcoal": ((0.04, 0.045, 0.052), 0.10, 0.62, 1.0, None, 0.0),
        "Charcoal": ((0.04, 0.045, 0.052), 0.08, 0.65, 1.0, None, 0.0),
        "misc1": ((0.04, 0.045, 0.055), 0.12, 0.55, 1.0, None, 0.0),
        "LightGray": ((0.06, 0.07, 0.085), 0.22, 0.45, 1.0, None, 0.0),
        "plastic1": ((0.04, 0.045, 0.052), 0.08, 0.62, 1.0, None, 0.0),
        "plastic2": ((0.04, 0.045, 0.052), 0.08, 0.62, 1.0, None, 0.0),
        "bump_plastic1": ((0.05, 0.055, 0.065), 0.06, 0.68, 1.0, None, 0.0),
        "frame1": ((0.04, 0.045, 0.052), 0.12, 0.55, 1.0, None, 0.0),
        "matte_colors1": ((0.05, 0.055, 0.065), 0.08, 0.68, 1.0, None, 0.0),
        "leather1": ((0.06, 0.065, 0.075), 0.04, 0.78, 1.0, None, 0.0),
        "bump_leather1": ((0.055, 0.06, 0.07), 0.05, 0.75, 1.0, None, 0.0),
        "cloth1": ((0.08, 0.085, 0.095), 0.03, 0.85, 1.0, None, 0.0),
        "headliner1": ((0.16, 0.17, 0.19), 0.02, 0.88, 1.0, None, 0.0),
        "solid1": ((0.05, 0.055, 0.065), 0.10, 0.60, 1.0, None, 0.0),
        "Material.013": ((0.035, 0.04, 0.05), 0.35, 0.25, 1.0, None, 0.0),
        "Material.014": ((0.035, 0.04, 0.05), 0.35, 0.25, 1.0, None, 0.0),
        "Material.015": ((0.06, 0.065, 0.075), 0.05, 0.78, 1.0, None, 0.0),
        "Material.016": ((0.06, 0.065, 0.075), 0.05, 0.78, 1.0, None, 0.0),
        "Material.017": ((0.06, 0.065, 0.075), 0.05, 0.78, 1.0, None, 0.0),
        "Material.011": ((0.04, 0.045, 0.055), 0.25, 0.35, 1.0, None, 0.0),
        "Material.012": ((0.04, 0.045, 0.055), 0.25, 0.35, 1.0, None, 0.0),
    }
    for m in bpy.data.materials:
        if m.name in mat_rules:
            col, met, rgh, alp, emi, estr = mat_rules[m.name]
            set_bsdf(m, color=col, metallic=met, roughness=rgh, alpha=alp, emission=emi, emission_strength=estr)
        elif m.name.startswith("Material."):
            set_bsdf(m, color=(0.05, 0.055, 0.065), metallic=0.1, roughness=0.68)

    # Group wheels strictly from tire1, rim1, inner_rim1 + rotor discs inside each tire bounding box
    all_meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tire_boxes = []
    for o in all_meshes:
        if any(s.material and s.material.name == "tire1" for s in o.material_slots):
            mn, mx = world_bounds([o])
            tire_boxes.append((mn, mx, (mn + mx) * 0.5))

    w_quads: dict[str, list[bpy.types.Object]] = {"FL": [], "FR": [], "RL": [], "RR": []}
    hl_objs: list[bpy.types.Object] = []
    tl_objs: list[bpy.types.Object] = []
    static_objs: list[bpy.types.Object] = []

    for o in all_meshes:
        mn, mx = world_bounds([o])
        c = (mn + mx) * 0.5
        mats = {s.material.name for s in o.material_slots if s.material}
        assigned_wheel = None
        if mats & {"tire1", "rim1", "inner_rim1"}:
            fb = "F" if c.y < 0 else "R"
            lr = "L" if c.x < 0 else "R"
            assigned_wheel = fb + lr
        elif mats & {"M_0132_LightGray", "M_0133_Gray", "M_0136_Charcoal", "0135_DarkGray_1"}:
            for tmn, tmx, tc in tire_boxes:
                if abs(c.y - tc.y) < 0.35 and abs(c.x - tc.x) < 0.25 and mx.z < tmx.z + 0.05:
                    fb = "F" if tc.y < 0 else "R"
                    lr = "L" if tc.x < 0 else "R"
                    assigned_wheel = fb + lr
                    break

        if assigned_wheel:
            w_quads[assigned_wheel].append(o)
        elif mats & {"detail_glass_cle1", "reverse_light1"} and c.y < -0.5:
            hl_objs.append(o)
        elif mats & {"tail_light1", "detail_glass_red1"}:
            tl_objs.append(o)
        else:
            static_objs.append(o)

    wheel_meta = attach_rigged_wheels(w_quads)
    if hl_objs:
        join_objects(hl_objs, "Light_Headlights")
    if tl_objs:
        # After centering, rear lamp cluster lies at y > +1.70 and |x| > 0.45; remap interior red faces to dark charcoal
        dark_int = get_or_create_mat("CMAX_Interior_Charcoal", (0.05, 0.06, 0.075), metallic=0.05, roughness=0.80)
        for to in tl_objs:
            to.data.materials.append(dark_int)
            int_idx = len(to.data.materials) - 1
            for poly in to.data.polygons:
                if poly.center.y < 1.65 or abs(poly.center.x) < 0.45:
                    poly.material_index = int_idx
        join_objects(tl_objs, "Light_Taillights")
    join_objects(static_objs, "Body_Chassis")
    smooth_all_meshes()
    return {"wheels": wheel_meta, "lights": ["Light_Headlights", "Light_Taillights"], "steering": False, "front_steer": True}


def _build_alloy_wheel_assembly(
    name: str, center: Vector, outer_r: float, rim_r: float, tire_width: float, is_left: bool,
    rim_mat: bpy.types.Material, barrel_mat: bpy.types.Material, rotor_mat: bpy.types.Material,
    caliper_mat: bpy.types.Material, hub_blue_mat: bpy.types.Material
) -> bpy.types.Object:
    """Create crisp 5-twin-spoke machined alloy wheel + inner barrel + ventilated disc + Ford center cap."""
    sign = -1.0 if is_left else 1.0
    bm = bmesh.new()

    # 1. Outer lip & dark inner barrel cylinder
    def add_ring_cyl(r1: float, r2: float, x1: float, x2: float, segs: int, mat_idx: int) -> None:
        v_in1 = [bm.verts.new((x1, r1 * math.cos(2 * math.pi * i / segs), r1 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
        v_in2 = [bm.verts.new((x2, r2 * math.cos(2 * math.pi * i / segs), r2 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((v_in1[i], v_in1[j], v_in2[j], v_in2[i]))
            f.material_index = mat_idx

    # Outer metallic rim lip -> recessed inner barrel
    x_out = sign * (tire_width * 0.44)
    x_lip = sign * (tire_width * 0.36)
    x_in = -sign * (tire_width * 0.34)
    add_ring_cyl(rim_r, rim_r * 0.94, x_out, x_lip, 36, 0)
    add_ring_cyl(rim_r * 0.94, rim_r * 0.88, x_lip, x_in, 36, 1)

    # 2. Ventilated steel brake rotor recessed inside barrel
    rotor_r = rim_r * 0.72
    x_rot = sign * (tire_width * 0.05)
    c_rot = bm.verts.new((x_rot, 0.0, 0.0))
    ring_rot = [bm.verts.new((x_rot, rotor_r * math.cos(2 * math.pi * i / 32), rotor_r * math.sin(2 * math.pi * i / 32))) for i in range(32)]
    for i in range(32):
        f = bm.faces.new((c_rot, ring_rot[i], ring_rot[(i + 1) % 32]))
        f.material_index = 2

    # 3. Recessed central hub & 5 lug bosses + Ford oval center cap
    hub_r = rim_r * 0.24
    x_hub_face = sign * (tire_width * 0.41)
    cap_verts = [bm.verts.new((x_hub_face, hub_r * 0.58 * math.cos(2 * math.pi * i / 20), hub_r * 0.58 * math.sin(2 * math.pi * i / 20))) for i in range(20)]
    cap_c = bm.verts.new((x_hub_face + sign * 0.008, 0.0, 0.0))
    for i in range(20):
        f = bm.faces.new((cap_c, cap_verts[i], cap_verts[(i + 1) % 20]))
        f.material_index = 4 if is_left else 4

    # 4. 5 twin machined alloy spokes (10 slim sculpted blades radiating from hub -> rim)
    for k in range(5):
        base_ang = k * (2.0 * math.pi / 5.0)
        for delta in (-0.17, 0.17):
            ang_in = base_ang + delta * 0.95
            ang_out = base_ang + delta * 0.55
            w_in = 0.022 * rim_r / 0.22
            w_out = 0.030 * rim_r / 0.22
            p1 = Vector((x_hub_face - sign * 0.006, hub_r * math.cos(ang_in) - w_in * math.sin(ang_in), hub_r * math.sin(ang_in) + w_in * math.cos(ang_in)))
            p2 = Vector((x_hub_face - sign * 0.006, hub_r * math.cos(ang_in) + w_in * math.sin(ang_in), hub_r * math.sin(ang_in) - w_in * math.cos(ang_in)))
            p3 = Vector((x_out - sign * 0.004, (rim_r * 0.95) * math.cos(ang_out) + w_out * math.sin(ang_out), (rim_r * 0.95) * math.sin(ang_out) - w_out * math.cos(ang_out)))
            p4 = Vector((x_out - sign * 0.004, (rim_r * 0.95) * math.cos(ang_out) - w_out * math.sin(ang_out), (rim_r * 0.95) * math.sin(ang_out) + w_out * math.cos(ang_out)))
            thick = sign * -0.024
            v = [bm.verts.new(p) for p in (p1, p2, p3, p4)]
            vb = [bm.verts.new(p + Vector((thick, 0, 0))) for p in (p1, p2, p3, p4)]
            f_front = bm.faces.new(v); f_front.material_index = 0
            f_back = bm.faces.new(list(reversed(vb))); f_back.material_index = 1
            for s in range(4):
                sn = (s + 1) % 4
                fs = bm.faces.new((v[s], v[sn], vb[sn], vb[s]))
                fs.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in (rim_mat, barrel_mat, rotor_mat, caliper_mat, hub_blue_mat):
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    obj.location = (0.0, 0.0, 0.0)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.transform(Matrix.Translation(center))
    obj.data.update()
    return obj


def reconstruct_cmax() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-c-max.glb"))
    # Raw C-MAX already faces -Y; scale from 2.93m to 4.38m MPV
    bake_transforms_to_meshes(rot_euler=(0.0, 0.0, 0.0), target_length=4.38)

    # Delete opaque white flat wheel disc Object_25 completely
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and (o.name == "Object_25" or any(s.material and s.material.name == "Material.025" for s in o.material_slots)):
            bpy.data.objects.remove(o, do_unlink=True)

    # Material enhancements on C-MAX
    if "Material" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Material"], color=(0.025, 0.16, 0.24), metallic=0.72, roughness=0.20)
    if "Material.024" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Material.024"], color=(0.035, 0.04, 0.045), metallic=0.04, roughness=0.86)
    for mtrim in ("material", "Material.003", "Material.005", "Material.016", "Material.019"):
        if mtrim in bpy.data.materials:
            set_bsdf(bpy.data.materials[mtrim], color=(0.66, 0.70, 0.75), metallic=0.88, roughness=0.18)
    for gm in ("Material.012", "Material.020", "Material.022"):
        if gm in bpy.data.materials:
            set_bsdf(bpy.data.materials[gm], color=(0.04, 0.07, 0.11), metallic=0.24, roughness=0.05, alpha=0.68)
    if "Material.021" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Material.021"], color=(0.82, 0.03, 0.04), metallic=0.15, roughness=0.12, emission=(0.88, 0.04, 0.04), emission_strength=0.35)
    if "Material.010" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Material.010"], color=(0.90, 0.94, 0.98), metallic=0.35, roughness=0.10, emission=(0.95, 0.98, 1.0), emission_strength=0.30)

    rim_mat = get_or_create_mat("CMAX_Alloy_Rim", (0.76, 0.80, 0.85), metallic=0.90, roughness=0.18)
    barrel_mat = get_or_create_mat("CMAX_Barrel_Dark", (0.12, 0.14, 0.17), metallic=0.75, roughness=0.32)
    rotor_mat = get_or_create_mat("CMAX_Brake_Rotor", (0.50, 0.53, 0.58), metallic=0.90, roughness=0.26)
    cal_mat = get_or_create_mat("CMAX_Brake_Caliper", (0.22, 0.24, 0.28), metallic=0.65, roughness=0.35)
    hub_mat = get_or_create_mat("CMAX_Hub_Cap", (0.04, 0.18, 0.56), metallic=0.60, roughness=0.22)

    tire_obj = None
    hl_objs = []
    tl_objs = []
    static_objs = []
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            continue
        mats = {s.material.name for s in o.material_slots if s.material}
        if "Material.024" in mats:
            tire_obj = o
        elif "Material.010" in mats:
            hl_objs.append(o)
        elif "Material.021" in mats:
            tl_objs.append(o)
        else:
            static_objs.append(o)

    w_quads: dict[str, list[bpy.types.Object]] = {"FL": [], "FR": [], "RL": [], "RR": []}
    if tire_obj:
        # Compute tire midpoint in Y (front < mid_y, rear > mid_y) because C-MAX wasn't centered at 0 before
        mn_t, mx_t = world_bounds([tire_obj])
        mid_y = (mn_t.y + mx_t.y) * 0.5
        t_quads = split_left_right_to_quadrants([tire_obj], mid_x=0.0, mid_y=mid_y)
        for q, plist in t_quads.items():
            if not plist:
                continue
            w_quads[q].extend(plist)
            q_mn, q_mx = world_bounds(plist)
            c = (q_mn + q_mx) * 0.5
            r_outer = (q_mx.z - q_mn.z) * 0.5
            t_w = max(0.18, q_mx.x - q_mn.x)
            alloy = _build_alloy_wheel_assembly(
                f"CMAX_Alloy_{q}", c, r_outer, r_outer * 0.67, t_w, q.endswith("L"),
                rim_mat, barrel_mat, rotor_mat, cal_mat, hub_mat
            )
            w_quads[q].append(alloy)

    wheel_meta = attach_rigged_wheels(w_quads)
    if hl_objs:
        join_objects(hl_objs, "Light_Headlights")
    if tl_objs:
        # After centering, rear lamp cluster lies at y > +1.70 and |x| > 0.45; remap interior red faces to dark charcoal
        dark_int = get_or_create_mat("CMAX_Interior_Charcoal", (0.05, 0.06, 0.075), metallic=0.05, roughness=0.80)
        for to in tl_objs:
            to.data.materials.append(dark_int)
            int_idx = len(to.data.materials) - 1
            for poly in to.data.polygons:
                if poly.center.y < 1.65 or abs(poly.center.x) < 0.45:
                    poly.material_index = int_idx
        join_objects(tl_objs, "Light_Taillights")
    join_objects(static_objs, "Body_Chassis")
    smooth_all_meshes()
    return {"wheels": wheel_meta, "lights": ["Light_Headlights", "Light_Taillights"], "steering": False, "front_steer": True}


def _collect_disconnected_spatial_verts(
    bm: bmesh.types.BMesh, min_keep_verts: int, z_low_max: float | None = None, low_min_verts: int = 0
) -> list[bmesh.types.BMVert]:
    """Find disconnected 3D islands (welded across UV seams on a 2mm spatial grid) without splitting UV islands."""
    from collections import defaultdict

    bm.verts.ensure_lookup_table()
    cell_to_verts: dict[tuple[int, int, int], list[bmesh.types.BMVert]] = defaultdict(list)
    for v in bm.verts:
        cell_to_verts[(round(v.co.x * 500), round(v.co.y * 500), round(v.co.z * 500))].append(v)

    seen = [False] * len(bm.verts)
    dead: list[bmesh.types.BMVert] = []
    for i, v in enumerate(bm.verts):
        if seen[i]:
            continue
        st = [v]
        seen[i] = True
        comp: list[bmesh.types.BMVert] = []
        while st:
            cur = st.pop()
            comp.append(cur)
            for e in cur.link_edges:
                ov = e.other_vert(cur)
                if not seen[ov.index]:
                    seen[ov.index] = True
                    st.append(ov)
            k = (round(cur.co.x * 500), round(cur.co.y * 500), round(cur.co.z * 500))
            for sv in cell_to_verts[k]:
                if not seen[sv.index]:
                    seen[sv.index] = True
                    st.append(sv)
        if len(comp) < min_keep_verts or (
            z_low_max is not None and len(comp) <= low_min_verts and max(cv.co.z for cv in comp) < z_low_max
        ):
            dead.extend(comp)
    return dead


def reconstruct_galaxy() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-galaxy.glb"))
    # Normalize orientation & exact 4.82m length FIRST so every cleanup threshold is in true meters!
    bake_transforms_to_meshes(rot_euler=(math.radians(1.49), 0.0, 0.0), target_length=4.82)
    o = [x for x in bpy.context.scene.objects if x.type == "MESH"][0]

    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    z_min = min(v.co.z for v in bm.verts)

    # Identify exact circular 3D tire discs (4 corners) so zero tire tread is lost while purging 100% of
    # horizontal AND vertical/sloped asphalt shadow curtains beneath bumper/sill clearance!
    def in_galaxy_tire_disc(pt: Vector) -> bool:
        if abs(abs(pt.x) - 0.77) > 0.135:
            return False
        d_front = math.hypot(pt.y + 1.44, pt.z - 0.34)
        d_rear = math.hypot(pt.y - 1.44, pt.z - 0.34)
        near_contact_flare = pt.z < 0.056 and (min(abs(pt.y + 1.44), abs(pt.y - 1.44)) > 0.12 or abs(abs(pt.x) - 0.77) > 0.105)
        return min(d_front, d_rear) < 0.365 and not near_contact_flare

    to_del = []
    for f in bm.faces:
        fc = f.calc_center_median()
        if in_galaxy_tire_disc(fc):
            continue
        under_center_apron = abs(fc.x) < 0.68 and (
            fc.z < z_min + 0.212 or (abs(fc.y) > 1.82 and fc.z < z_min + 0.232)
        )
        is_underbody_road = (
            under_center_apron
            or (fc.z < z_min + 0.178 and abs(fc.y) < 1.98)
            or (fc.z < z_min + 0.155)
            or (fc.z < z_min + 0.185 and abs(f.normal.z) > 0.56)
            or ((abs(fc.x) > 0.89 or abs(fc.y) > 2.26) and fc.z < z_min + 0.165)
        )
        if is_underbody_road:
            to_del.append(f)
    if to_del:
        bmesh.ops.delete(bm, geom=to_del, context="FACES")

    # Purge genuine spatial floaters (like the 71-vert disconnected left-mirror shard) in one batch pass
    dead_verts = _collect_disconnected_spatial_verts(
        bm, min_keep_verts=120, z_low_max=z_min + 0.18, low_min_verts=200
    )
    if dead_verts:
        bmesh.ops.delete(bm, geom=dead_verts, context="VERTS")
    bm.to_mesh(o.data)
    bm.free()

    # Re-center XY & ground remaining tire bottoms cleanly at z = 0.000m
    bake_transforms_to_meshes(rot_euler=(0.0, 0.0, 0.0), target_length=4.82)
    if "agent_galaxy_scan" in bpy.data.materials:
        set_bsdf(bpy.data.materials["agent_galaxy_scan"], metallic=0.08, roughness=0.48)
    o.name = "Body_Scan"
    mn, mx = world_bounds([o])
    car_h = mx.z - mn.z
    # Internal dark roof headliner liner beneath tiny roof-scan pinhole so sky/floor never shows through
    liner_mat = get_or_create_mat("Matte_Headliner", (0.04, 0.045, 0.055), metallic=0.04, roughness=0.85)
    _create_curved_glaze_pane(
        "Galaxy_Interior_Headliner",
        [
            Vector((-0.44, -0.35, car_h * 0.88)),
            Vector((0.44, -0.35, car_h * 0.88)),
            Vector((-0.44, 0.65, car_h * 0.89)),
            Vector((0.44, 0.65, car_h * 0.89)),
        ],
        arch_height=0.012,
        rows=3,
        cols=4,
        mat=liner_mat,
    )
    smooth_all_meshes()
    return {"wheels": {}, "lights": [], "steering": False}


def _create_curved_glaze_pane(
    name: str, corners: list[Vector], arch_height: float, rows: int, cols: int, mat: bpy.types.Material
) -> bpy.types.Object:
    """Build smooth bilinearly interpolated curved glass sheet from 4 corners [fl, fr, rl, rr]."""
    fl, fr, rl, rr = corners
    bm = bmesh.new()
    grid = []
    for r in range(rows + 1):
        v = r / rows
        row_verts = []
        for c in range(cols + 1):
            u = c / cols
            front_pt = fl.lerp(fr, u)
            rear_pt = rl.lerp(rr, u)
            pt = front_pt.lerp(rear_pt, v)
            # Subtle crown arch across width and fore-aft curvature
            pt.z += arch_height * math.sin(math.pi * u) * (0.4 + 0.6 * math.sin(math.pi * v))
            row_verts.append(bm.verts.new(pt))
        grid.append(row_verts)
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def reconstruct_edge() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-edge.glb"))
    # Normalize orientation & exact 4.78m length FIRST so every dirt-apron threshold operates in true meters!
    bake_transforms_to_meshes(rot_euler=(math.radians(0.28), 0.0, 0.0), target_length=4.78)
    o = [x for x in bpy.context.scene.objects if x.type == "MESH"][0]

    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    z0 = min(v.co.z for v in bm.verts)

    def in_edge_tire_disc(pt: Vector) -> bool:
        if abs(abs(pt.x) - 0.84) > 0.145:
            return False
        d_front = math.hypot(pt.y + 1.44, pt.z - 0.37)
        d_rear = math.hypot(pt.y - 1.43, pt.z - 0.37)
        # Strip flat brown dirt mounds fanning around tire contact patch below 6.8cm while keeping tire curve to 0.00m
        near_contact_flare = pt.z < 0.068 and (min(abs(pt.y + 1.44), abs(pt.y - 1.43)) > 0.12 or abs(abs(pt.x) - 0.84) > 0.105)
        return min(d_front, d_rear) < 0.395 and not near_contact_flare

    to_del = []
    for f in bm.faces:
        fc = f.calc_center_median()
        if in_edge_tire_disc(fc):
            continue
        outside_car = abs(fc.x) > 0.94 or abs(fc.y) > 2.31
        under_center_apron = abs(fc.x) < 0.72 and (
            fc.z < z0 + 0.232 or (abs(fc.y) > 1.85 and fc.z < z0 + 0.275)
        )
        is_dirt_mound = (
            under_center_apron
            or (fc.z < z0 + 0.215 and abs(fc.y) < 1.95)
            or (fc.z < z0 + 0.180)
            or (fc.z < z0 + 0.220 and abs(f.normal.z) > 0.54)
            or (outside_car and fc.z < z0 + 0.19)
        )
        if is_dirt_mound:
            to_del.append(f)
    if to_del:
        bmesh.ops.delete(bm, geom=to_del, context="FACES")

    # Purge genuine spatial floaters / detached dirt islands in one O(N) batch pass (preserves UV seams)
    dead_verts = _collect_disconnected_spatial_verts(
        bm, min_keep_verts=140, z_low_max=z0 + 0.18, low_min_verts=260
    )
    if dead_verts:
        bmesh.ops.delete(bm, geom=dead_verts, context="VERTS")

    bm.to_mesh(o.data)
    bm.free()

    bake_transforms_to_meshes(rot_euler=(0.0, 0.0, 0.0), target_length=4.78)
    o.name = "Body_Scan"
    mn, mx = world_bounds([o])
    car_h = mx.z - mn.z

    # Fit smoked panoramic roof glass neatly tucked INSIDE the Polycam roof perimeter (1.58m–1.60m vs 1.64m rails)
    # so the rear roof scan gap is sealed with zero rectangular glass corners poking out onto the white exterior paint.
    glass_mat = get_or_create_mat(
        "Glass_Scan_Glaze", (0.03, 0.04, 0.065), metallic=0.28, roughness=0.10, alpha=0.96
    )
    _create_curved_glaze_pane(
        "Edge_Panoramic_Roof",
        [
            Vector((-0.49, -0.22, car_h * 0.915)),
            Vector((0.49, -0.22, car_h * 0.915)),
            Vector((-0.46, 1.24, car_h * 0.922)),
            Vector((0.46, 1.24, car_h * 0.922)),
        ],
        arch_height=0.024,
        rows=8,
        cols=8,
        mat=glass_mat,
    )
    # Dynamically hug flush front and rear studio plate plinths right over blue dealership plates
    edge_verts = o.data.vertices
    front_plate_pts = [v.co for v in edge_verts if abs(v.co.x) < 0.18 and v.co.y < -2.1 and 0.25 < v.co.z < 0.60]
    rear_plate_pts = [v.co for v in edge_verts if abs(v.co.x) < 0.18 and v.co.y > 2.0 and 0.85 < v.co.z < 1.22]
    plate_mat = get_or_create_mat("Matte_Studio_Plate", (0.04, 0.05, 0.07), metallic=0.22, roughness=0.40)

    fp_y = (min(p.y for p in front_plate_pts) - 0.014) if front_plate_pts else (mn.y + 0.04)
    fp_z = (sum(p.z for p in front_plate_pts) / len(front_plate_pts) + 0.045) if front_plate_pts else (car_h * 0.29)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, fp_y, fp_z))
    f_plate = bpy.context.active_object
    f_plate.name = "Front_Studio_Plate"
    f_plate.scale = (0.36, 0.05, 0.19)
    f_plate.data.materials.append(plate_mat)

    rp_y = (max(p.y for p in rear_plate_pts) + 0.016) if rear_plate_pts else (mx.y - 0.05)
    rp_z = (sum(p.z for p in rear_plate_pts) / len(rear_plate_pts) + 0.035) if rear_plate_pts else (car_h * 0.62)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, rp_y, rp_z))
    r_plate = bpy.context.active_object
    r_plate.name = "Rear_Studio_Plate"
    r_plate.scale = (0.37, 0.055, 0.225)
    r_plate.data.materials.append(plate_mat)

    if "Material_0" in bpy.data.materials:
        set_bsdf(bpy.data.materials["Material_0"], metallic=0.05, roughness=0.52)
    smooth_all_meshes()
    return {"wheels": {}, "lights": [], "steering": False}


def reconstruct_ecosport() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(RAW_DIR / "ford-ecosport.glb"))
    # Merge Object_2/3/4 cleanly first, level the ~0.818 deg pitch (rear z=1.47 vs front z=0.0),
    # then rotate +90° Z so -X nose becomes -Y front, scaled to 4.10m compact SUV.
    raw_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    combined = join_objects(raw_objs, "EcoSport_Merged")
    # Tilt so rear axle (+X=45.6, z=+1.47) matches front axle (-X=-57.3, z=0) -> atan2(1.473, 103.0) = +0.819 deg around Y
    bake_transforms_to_meshes(rot_euler=(0.0, math.radians(0.819), math.pi / 2.0), target_length=4.10)

    # Create crisp multi-material PBR palette (signature Canyon Copper Bronze paint + smoked automotive glass)
    mat_paint = get_or_create_mat("Car_Paint_Body", (0.58, 0.24, 0.07), metallic=0.72, roughness=0.18)
    mat_tire = get_or_create_mat("Eco_Tire_Rubber", (0.032, 0.036, 0.042), metallic=0.04, roughness=0.86)
    mat_rim = get_or_create_mat("Eco_Rim_Alloy", (0.76, 0.80, 0.86), metallic=0.92, roughness=0.15)
    mat_rotor = get_or_create_mat("Eco_Brake_Steel", (0.48, 0.52, 0.56), metallic=0.88, roughness=0.25)
    mat_caliper = get_or_create_mat("Eco_Caliper", (0.70, 0.08, 0.08), metallic=0.45, roughness=0.32)
    mat_glass = get_or_create_mat("Eco_Glass_Windows", (0.03, 0.05, 0.085), metallic=0.28, roughness=0.04, alpha=0.72)
    mat_hl = get_or_create_mat(
        "Light_Headlight_LED", (0.94, 0.97, 1.0), metallic=0.20, roughness=0.08,
        emission=(0.94, 0.97, 1.0), emission_strength=0.45
    )
    mat_tl = get_or_create_mat(
        "Light_Taillight_Brake", (0.82, 0.025, 0.035), metallic=0.15, roughness=0.12,
        emission=(0.90, 0.03, 0.04), emission_strength=0.35
    )
    mat_trim = get_or_create_mat("Eco_Trim_Matte", (0.045, 0.05, 0.058), metallic=0.08, roughness=0.64)
    mat_chrome = get_or_create_mat("Eco_Chrome", (0.86, 0.89, 0.94), metallic=0.95, roughness=0.10)
    mat_badge = get_or_create_mat("Eco_Badge_Blue", (0.03, 0.16, 0.56), metallic=0.55, roughness=0.22)
    mat_interior = get_or_create_mat("Eco_Interior_Dark", (0.055, 0.06, 0.07), metallic=0.04, roughness=0.82)

    all_mats = [mat_paint, mat_tire, mat_rim, mat_rotor, mat_caliper, mat_glass, mat_hl, mat_tl, mat_trim, mat_chrome, mat_badge, mat_interior]

    # Classify each connected topological island cleanly into material + wheel hub bucket
    me = combined.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # After normalization: inspect actual length/width to establish normalized thresholds
    xs_all = [v.co.x for v in bm.verts]
    ys_all = [v.co.y for v in bm.verts]
    zs_all = [v.co.z for v in bm.verts]
    # EcoSport dimensions after 4.10m scale: x in ~[-0.87, +0.87], y in [-2.05, +2.05] (front -2.05, rear +2.05), z in [0, 1.63]
    # Wheel axle hubs found precisely at bottom-left/right front & rear quarters!
    seen = [False] * len(bm.verts)
    islands = []
    for i, v in enumerate(bm.verts):
        if seen[i]: continue
        st = [v]; seen[i] = True
        cverts = []; cfaces = set()
        while st:
            cur = st.pop()
            cverts.append(cur)
            for f in cur.link_faces:
                cfaces.add(f)
            for e in cur.link_edges:
                ov = e.other_vert(cur)
                if not seen[ov.index]:
                    seen[ov.index] = True; st.append(ov)
        pts = [cv.co for cv in cverts]
        bmn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        bmx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        islands.append((list(cfaces), bmn, bmx, (bmn + bmx) * 0.5, bmx - bmn))

    # Detect exact 4 tire centers from large circular wheel-arch islands resting near z=0 (z_max ~ 0.55..0.68, dy ~ 0.55..0.68, dx < 0.14)
    wheel_hubs = {}
    for q, cx_s, cy_r in [("FL", -1, (-1.65, -0.95)), ("FR", 1, (-1.65, -0.95)), ("RL", -1, (0.75, 1.48)), ("RR", 1, (0.75, 1.48))]:
        cands = [
            isl for isl in islands
            if len(isl[0]) > 400
            and isl[1].z < 0.06
            and 0.50 < isl[4].y < 0.72 and 0.50 < isl[4].z < 0.72 and isl[4].x < 0.15
            and (isl[3].x * cx_s > 0.45)
            and (cy_r[0] <= isl[3].y <= cy_r[1])
        ]
        if cands:
            c = sum((isl[3] for isl in cands), Vector((0, 0, 0))) / len(cands)
            c.x = sum(isl[3].x for isl in cands) / len(cands)
            wheel_hubs[q] = (c, max(isl[4].z for isl in cands) * 0.5)

    # Create separate meshes for Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR, Headlights, Taillights, Body
    wheel_face_lists: dict[str, list[tuple[bmesh.types.BMFace, int]]] = {"FL": [], "FR": [], "RL": [], "RR": []}
    hl_faces: list[tuple[bmesh.types.BMFace, int]] = []
    tl_faces: list[tuple[bmesh.types.BMFace, int]] = []
    body_faces: list[tuple[bmesh.types.BMFace, int]] = []

    for cfaces, bmn, bmx, ctr, sz in islands:
        fc = len(cfaces)
        # 1. Check wheel hub proximity (expanded capture to catch outer tire tread shoulder flecks cleanly)
        matched_q = None
        for q, (wc, wr) in wheel_hubs.items():
            if abs(ctr.x - wc.x) < 0.22 and math.hypot(ctr.y - wc.y, ctr.z - wc.z) < wr * 1.04 and bmx.z < 0.70:
                matched_q = q
                break

        if matched_q is not None:
            wc, wr = wheel_hubs[matched_q]
            outer_r = max(abs(bmx.z - wc.z), abs(wc.z - bmn.z), abs(bmx.y - wc.y), abs(wc.y - bmn.y))
            rad = max(sz.y, sz.z) * 0.5
            # Outer radial zone (>66% of radius) OR tire tread block bits = dark tire rubber!
            if outer_r > wr * 0.66 or rad > wr * 0.68:
                mat_idx = 1  # Tire tread/sidewall outer ring
            elif sz.x < 0.015 and rad > wr * 0.36:
                mat_idx = 3  # Brake rotor disc
            elif rad < wr * 0.16 and fc < 120:
                mat_idx = 9  # Lug nut / center chrome
            else:
                mat_idx = 2  # Alloy spokes & hub
            for f in cfaces:
                wheel_face_lists[matched_q].append((f, mat_idx))
            continue

        # 2. Rear Tailgate Mounted Spare Tire + Rim + Center Oval Badge (y > 1.68, |x| < 0.36)
        if ctr.y > 1.68 and abs(ctr.x) < 0.36 and 0.45 < ctr.z < 1.25:
            if fc <= 500 and sz.x < 0.14 and abs(ctr.x) < 0.10 and ctr.y > 1.88 and 0.72 < ctr.z < 0.98:
                mat_idx = 10  # Small center Ford blue emblem only
            elif max(sz.x, sz.z) > 0.46 or bmn.y < 1.85:
                mat_idx = 1   # Full spare tire rubber outer circumference
            else:
                mat_idx = 2   # Spare alloy rim spokes/hub
            for f in cfaces:
                body_faces.append((f, mat_idx))
            continue

        # 3. Front Grille, Lower Splitter, Skid Plate & Cladding
        if (ctr.y < -1.86 and abs(ctr.x) < 0.46 and 0.20 < ctr.z < 0.78) or (
            ctr.y < -1.80 and 0.15 < ctr.z < 0.40 and abs(ctr.x) < 0.52
        ):
            if ctr.z < 0.30 and sz.x > 0.85 and ctr.y < -1.72:
                mat_idx = 9  # Satin chrome front skid insert
            else:
                mat_idx = 8  # Matte charcoal grille & intake slats
            for f in cfaces:
                body_faces.append((f, mat_idx))
            continue

        # 4. Headlights & Front Fog Lamps (outer housing = smoked polycarbonate glass/chrome, internal projectors = LED)
        if ctr.y < -1.52 and 0.30 < abs(ctr.x) < 0.72 and 0.44 < ctr.z < 0.92:
            if 0.68 < ctr.z < 0.90 and sz.x < 0.38:
                if fc <= 320 and max(sz.x, sz.z) < 0.18:
                    mat_idx = 6  # Internal LED projector / DRL element
                elif fc > 420:
                    mat_idx = 9  # Gloss silver-chrome inner reflector bowl
                else:
                    mat_idx = 5  # Smoked automotive glass lens
                for f in cfaces:
                    hl_faces.append((f, mat_idx))
            else:
                # Lower fog bezel & air curtain surrounds -> matte charcoal trim (keep only tiny circular fog bulb LED)
                is_small_fog_bulb = max(sz.x, sz.z) < 0.105 and 0.34 < ctr.z < 0.50 and abs(ctr.x) > 0.50
                for f in cfaces:
                    body_faces.append((f, 6 if is_small_fog_bulb else 8))
            continue

        # 5. Rear Taillights
        if ctr.y > 1.38 and 0.42 < abs(ctr.x) < 0.78 and 0.82 < ctr.z < 1.24 and sz.y < 0.42:
            for f in cfaces:
                tl_faces.append((f, 7))
            continue

        # 6. Windshield, Rear Window & Side Door Windows (widened forward to catch front door glass)
        is_windshield = -1.28 < ctr.y < -0.35 and abs(ctr.x) < 0.65 and 0.94 < ctr.z < 1.44 and sz.y > 0.22 and sz.x > 0.48 and bmn.z > 0.88
        is_rear_glass = 1.22 < ctr.y < 1.74 and abs(ctr.x) < 0.62 and 0.98 < ctr.z < 1.44 and sz.x > 0.48 and sz.z > 0.16
        is_side_glass = abs(ctr.x) > 0.46 and -1.12 < ctr.y < 1.50 and 0.86 < ctr.z < 1.42 and sz.x < 0.28 and sz.y > 0.16 and sz.z > 0.12
        if is_windshield or is_rear_glass or is_side_glass:
            mat_idx = 5 if not (sz.y > 0.55 and sz.x > 1.15 and ctr.z < 1.10) else 8
            for f in cfaces:
                body_faces.append((f, mat_idx))
            continue

        # 7. Roof Rails (top long slim bars) & Lower Rocker Cladding (strictly bottom skirt < 0.31m)
        is_roof_rail = bmn.z > 1.35 and sz.y > 0.80 and abs(ctr.x) > 0.42 and sz.z < 0.15
        is_lower_cladding = bmx.z < 0.31 and sz.z < 0.22 and (abs(ctr.x) > 0.62 or abs(ctr.y) > 1.55)
        if is_roof_rail:
            for f in cfaces:
                body_faces.append((f, 2))  # Satin alloy roof rails
            continue
        if is_lower_cladding:
            for f in cfaces:
                body_faces.append((f, 8))  # Matte black SUV body cladding
            continue

        # 8. Interior seats, dashboard, steering wheel strictly inside greenhouse envelope
        is_interior = abs(ctr.x) < 0.56 and -1.18 < ctr.y < 1.15 and 0.35 < ctr.z < 1.24 and sz.y < 1.40 and sz.x < 1.20
        if is_interior and not (bmx.z > 1.36 or bmn.z < 0.32 or abs(bmn.x) > 0.68 or abs(bmx.x) > 0.68):
            for f in cfaces:
                body_faces.append((f, 11))
            continue

        # 9. Exterior Body Paint Shell (Hood, Roof, Fenders, Doors, Bumper Skin, Mirror Caps)
        # Also detect front-door window glazing faces welded directly inside door-frame island (Object_3 f=1946)
        if not is_interior and fc > 200 and bmx.z > 1.25 and bmn.y < -0.1:
            for f in cfaces:
                fc_pt = f.calc_center_median()
                if (
                    abs(f.normal.x) > 0.76
                    and abs(fc_pt.x) > 0.56
                    and -0.68 < fc_pt.y < -0.08
                    and 1.03 < fc_pt.z < 1.28
                ):
                    body_faces.append((f, 5))  # Front door tinted side glass
                else:
                    body_faces.append((f, 0))
            continue
        for f in cfaces:
            body_faces.append((f, 0))

    # Build clean split meshes with per-material vertex welding so curved panels average smooth normals
    # while keeping razor-sharp crease boundaries across paint / glass / chrome / matte trim transitions!
    def build_mesh_from_face_list(mesh_name: str, face_pairs: list[tuple[bmesh.types.BMFace, int]]) -> bpy.types.Object | None:
        if not face_pairs:
            return None
        nbm = bmesh.new()
        vmap: dict[tuple[float, float, float, int], bmesh.types.BMVert] = {}
        for orig_f, mat_idx in face_pairs:
            new_verts = []
            for ov in orig_f.verts:
                vkey = (round(ov.co.x, 4), round(ov.co.y, 4), round(ov.co.z, 4), mat_idx)
                nv = vmap.get(vkey)
                if nv is None:
                    nv = nbm.verts.new(ov.co)
                    vmap[vkey] = nv
                new_verts.append(nv)
            if len(set(new_verts)) < 3:
                continue
            try:
                nf = nbm.faces.new(new_verts)
                nf.material_index = mat_idx
                nf.smooth = True
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(nbm, faces=nbm.faces)
        nme = bpy.data.meshes.new(mesh_name)
        nbm.to_mesh(nme)
        nbm.free()
        for m in all_mats:
            nme.materials.append(m)
        nobj = bpy.data.objects.new(mesh_name, nme)
        bpy.context.scene.collection.objects.link(nobj)
        # Apply Weighted Normal / Smooth-by-Angle split modifier for clean luxury automotive panel shading
        try:
            es = nobj.modifiers.new("SmoothAngleSplit", "EDGE_SPLIT")
            es.use_edge_angle = True
            es.split_angle = math.radians(42.0)
            es.use_edge_sharp = True
            bpy.context.view_layer.objects.active = nobj
            bpy.ops.object.modifier_apply(modifier="SmoothAngleSplit")
        except Exception:
            pass
        return nobj

    w_quads: dict[str, list[bpy.types.Object]] = {"FL": [], "FR": [], "RL": [], "RR": []}
    for q, flist in wheel_face_lists.items():
        wo = build_mesh_from_face_list(f"EcoSport_Wheel_{q}", flist)
        if wo:
            w_quads[q].append(wo)
    if hl_faces:
        build_mesh_from_face_list("Light_Headlights", hl_faces)
    if tl_faces:
        build_mesh_from_face_list("Light_Taillights", tl_faces)
    build_mesh_from_face_list("Body_Chassis", body_faces)
    bm.free()
    bpy.data.objects.remove(combined, do_unlink=True)

    wheel_meta = attach_rigged_wheels(w_quads)
    # Re-ground EcoSport to z=0.0000 cleanly across all top-level transforms after pitch-level + wheel pivot creation
    all_meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    e_mn, _ = world_bounds(all_meshes)
    if abs(e_mn.z) > 1e-4:
        for obj in bpy.context.scene.objects:
            if obj.parent is None:
                obj.location.z -= e_mn.z
        bpy.context.view_layer.update()
        for q, wm in wheel_meta.items():
            wm["center"][2] = round(wm["center"][2] - e_mn.z, 4)
    smooth_all_meshes()
    return {"wheels": wheel_meta, "lights": ["Light_Headlights", "Light_Taillights"], "steering": False, "front_steer": True}


HANDLERS = {
    "ford-mustang": reconstruct_mustang,
    "ford-focus": reconstruct_focus,
    "ford-c-max": reconstruct_cmax,
    "ford-galaxy": reconstruct_galaxy,
    "ford-edge": reconstruct_edge,
    "ford-ecosport": reconstruct_ecosport,
}


def main() -> None:
    RECON_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    report_path = ROOT / "assets" / "registry" / "glb_rig_reconstruction.json"
    rig_report = {}
    if report_path.exists():
        try:
            rig_report = json.loads(report_path.read_text(encoding="utf-8"))
        except Exception:
            rig_report = {}

    targets = [a for a in sys.argv[sys.argv.index("--") + 1 :]] if "--" in sys.argv else list(HANDLERS.keys())
    for slug in targets:
        if slug not in HANDLERS:
            print(f"SKIP unknown slug: {slug}")
            continue
        print(f"\n=== RECONSTRUCTING {slug} ===")
        info = HANDLERS[slug]()
        if info.get("wheels"):
            info.setdefault("front_steer", True)
        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        mn, mx = world_bounds(meshes)
        dims = mx - mn
        poly_count = sum(len(o.data.polygons) for o in meshes)
        draw_calls = sum(max(1, len({f.material_index for f in o.data.polygons})) for o in meshes)

        recon_path = RECON_DIR / f"{slug}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(recon_path),
            export_format="GLB",
            export_apply=True,
            export_yup=True,
            export_normals=True,
            export_materials="EXPORT",
            export_texcoords=True,
        )
        opt_path = PUBLIC_DIR / f"{slug}.glb"
        subprocess.run(
            ["node", str(OPT_SCRIPT), str(recon_path), str(opt_path)],
            cwd=str(ROOT),
            check=True,
        )
        rig_report[slug] = {
            "meshes": len(meshes),
            "polygons": poly_count,
            "draw_calls_est": draw_calls,
            "dims_m": [round(dims.x, 3), round(dims.y, 3), round(dims.z, 3)],
            "ground_z": round(mn.z, 4),
            "optimized_bytes": opt_path.stat().st_size,
            **info,
        }
        print(f"DONE {slug}: {rig_report[slug]}")

    report_path = ROOT / "assets" / "registry" / "glb_rig_reconstruction.json"
    report_path.write_text(json.dumps(rig_report, indent=2), encoding="utf-8")
    print("\nWrote reconstruction report ->", report_path)


if __name__ == "__main__":
    main()
