"""Headless Blender 5.3 GLB geometry, PBR material, texture, grounding & studio render auditor.

Usage:
  blender.exe -b --python scripts/inspect_glb_blender.py -- frontend/public/assets/vehicles --render
"""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

PAINT_INCLUDE_RE = re.compile(
    r"paint|carpaint|lacquer|clearcoat|bodywork|body_paint|car_body|exterior|\bbody\d*\b",
    re.IGNORECASE,
)
PAINT_EXCLUDE_RE = re.compile(
    r"tire|tyre|wheel|rim|alloy|glass|window|windshield|interior|seat|dash|chrome|brake|caliper|light|lamp|lens|emblem|badge|logo|rubber|grille|plate|underbody|exhaust|mirror|shadow|ground|black_trim|plastic",
    re.IGNORECASE,
)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def inspect_and_render(glb_path: Path, render_dir: Path | None, all_angles: bool = False) -> dict:
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total_verts = sum(len(o.data.vertices) for o in meshes)
    total_polys = sum(len(o.data.polygons) for o in meshes)
    total_tris = sum(sum(max(1, len(p.vertices) - 2) for p in o.data.polygons) for o in meshes)

    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in meshes:
        mat = obj.matrix_world
        for corner in obj.bound_box:
            wc = mat @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    dims = (max_v - min_v) if meshes else Vector((0.0, 0.0, 0.0))
    mat_names = sorted({m.name for m in bpy.data.materials if m})
    paint_matches = [
        n for n in mat_names if PAINT_INCLUDE_RE.search(n) and not PAINT_EXCLUDE_RE.search(n)
    ]
    textures = [
        {"name": img.name, "size": [img.size[0], img.size[1]], "channels": img.channels}
        for img in bpy.data.images
        if img.size[0] > 0
    ]

    render_png: str | None = None
    extra_renders: dict[str, str] = {}
    if render_dir is not None and meshes:
        abs_render_dir = render_dir.resolve()
        abs_render_dir.mkdir(parents=True, exist_ok=True)
        out_png = abs_render_dir / f"{glb_path.stem}_blender.png"
        render_studio_shot(meshes, min_v, max_v, out_png, all_angles=all_angles)
        try:
            render_png = str(out_png.relative_to(Path.cwd().resolve())).replace("\\", "/")
        except ValueError:
            render_png = str(out_png).replace("\\", "/")
        if all_angles:
            for ang in ("front", "rear", "side", "overhead"):
                p_ang = abs_render_dir / f"{glb_path.stem}_{ang}.png"
                try:
                    extra_renders[ang] = str(p_ang.relative_to(Path.cwd().resolve())).replace("\\", "/")
                except ValueError:
                    extra_renders[ang] = str(p_ang).replace("\\", "/")

    return {
        "file": glb_path.name,
        "bytes": glb_path.stat().st_size,
        "mesh_count": len(meshes),
        "vertices": total_verts,
        "polygons": total_polys,
        "estimated_tris": total_tris,
        "bbox_m": {"x": round(dims.x, 3), "y": round(dims.y, 3), "z": round(dims.z, 3)},
        "ground_offset_z_m": round(min_v.z, 4) if meshes else 0.0,
        "material_count": len(mat_names),
        "materials": mat_names[:30],
        "paint_tint_candidates": paint_matches,
        "texture_count": len(textures),
        "textures": textures[:20],
        "render_png": render_png,
        "multi_angle_renders": extra_renders if extra_renders else None,
    }


def render_studio_shot(meshes: list, min_v: Vector, max_v: Vector, out_png: Path, all_angles: bool = False) -> None:
    scene = bpy.context.scene
    center_xy = Vector(((min_v.x + max_v.x) * 0.5, (min_v.y + max_v.y) * 0.5, min_v.z))
    root = bpy.data.objects.new("StudioNormalizeRoot", None)
    scene.collection.objects.link(root)
    for obj in list(scene.objects):
        if obj != root and obj.parent is None:
            obj.parent = root
    root.location = -center_xy
    dims = max_v - min_v
    radius = max(1.0, max(dims.x, dims.y, dims.z) * 0.65)

    bpy.ops.mesh.primitive_plane_add(size=max(16.0, radius * 8.0), location=(0.0, 0.0, -0.002))
    floor = bpy.context.active_object
    floor_mat = bpy.data.materials.new("StudioFloorMat")
    floor_mat.use_nodes = True
    bsdf = floor_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.045, 0.095, 0.145, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.55
    floor.data.materials.append(floor_mat)

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.05, 0.11, 0.17, 1.0)
        bg.inputs[1].default_value = 0.85

    def add_light(name: str, loc: tuple[float, float, float], energy: float, size: float) -> None:
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        lobj.location = loc
        direction = Vector((0.0, 0.0, dims.z * 0.4)) - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lobj)

    add_light("KeyLight", (radius * 2.1, -radius * 1.9, radius * 2.0), 420.0 * radius, radius * 1.5)
    add_light("FillLight", (-radius * 2.2, -radius * 1.4, radius * 1.4), 190.0 * radius, radius * 2.0)
    add_light("RimLight", (-radius * 1.4, radius * 2.3, radius * 1.8), 260.0 * radius, radius * 1.4)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 45
    cam = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else engines[0]
    if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 16
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"

    shots = [(out_png, Vector((radius * 2.35, -radius * 2.45, max(0.9, dims.z * 0.5 + radius * 0.75))), Vector((0.0, 0.0, dims.z * 0.36)))]
    if all_angles:
        stem = out_png.stem.replace("_blender", "")
        shots.extend([
            (out_png.parent / f"{stem}_front.png", Vector((0.0, -radius * 2.95, dims.z * 0.44)), Vector((0.0, 0.0, dims.z * 0.38))),
            (out_png.parent / f"{stem}_rear.png", Vector((0.0, radius * 2.95, dims.z * 0.48)), Vector((0.0, 0.0, dims.z * 0.38))),
            (out_png.parent / f"{stem}_side.png", Vector((radius * 3.15, 0.0, dims.z * 0.46)), Vector((0.0, 0.0, dims.z * 0.38))),
            (out_png.parent / f"{stem}_overhead.png", Vector((0.0, -0.05, radius * 3.35)), Vector((0.0, 0.0, 0.0))),
        ])

    for idx_s, (target_path, c_loc, c_aim) in enumerate(shots):
        cam.location = c_loc
        aim = c_aim - c_loc
        up_axis = "X" if idx_s == 4 else "Y"
        cam.rotation_euler = aim.to_track_quat("-Z", up_axis).to_euler()
        scene.render.filepath = str(target_path)
        bpy.ops.render.render(write_still=True)


def parse_args(extra: list[str]) -> tuple[Path, Path | None, Path, bool, set[str] | None]:
    target_dir = Path("frontend/public/assets/vehicles")
    render_dir: Path | None = None
    audit_out = Path("assets/registry/glb_geometry_audit.json")
    all_angles = False
    only: set[str] | None = None
    i = 0
    positional: list[str] = []
    while i < len(extra):
        tok = extra[i]
        if tok == "--render":
            render_dir = Path("assets/inspection")
        elif tok == "--all-angles":
            all_angles = True
        elif tok == "--only" and i + 1 < len(extra):
            i += 1
            only = {s.strip() for s in extra[i].split(",") if s.strip()}
        elif tok == "--render-dir" and i + 1 < len(extra):
            i += 1
            render_dir = Path(extra[i])
        elif tok == "--audit-out" and i + 1 < len(extra):
            i += 1
            audit_out = Path(extra[i])
        elif not tok.startswith("-"):
            positional.append(tok)
        i += 1
    if positional:
        target_dir = Path(positional[0])
    return target_dir, render_dir, audit_out, all_angles, only


def main() -> None:
    argv = sys.argv
    extra = argv[argv.index("--") + 1 :] if "--" in argv else []
    target_dir, render_dir, audit_out, all_angles, only = parse_args(extra)
    glbs = [p for p in sorted(target_dir.glob("*.glb")) if only is None or p.stem in only]
    reports = [inspect_and_render(p, render_dir, all_angles=all_angles) for p in glbs]
    audit_out.parent.mkdir(parents=True, exist_ok=True)
    audit_out.write_text(
        json.dumps(
            {"directory": str(target_dir), "count": len(reports), "models": reports},
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"BLENDER_AUDIT_COMPLETE: {len(reports)} GLB(s) inspected -> {audit_out}")


if __name__ == "__main__":
    main()
