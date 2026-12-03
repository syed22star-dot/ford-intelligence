"""High-craft procedural S550 Ford Mustang GT representative cockpit builder for Blender 5.3.

Generates a multi-material, zero-dependency representative interior aligned inside the
normalized CC BY 4.0 Mustang exterior shell (`ford-mustang.glb`, front = -Y, up = +Z):
  - Enclosing dark stitched leatherette double-brow dashboard shell + horizontal brushed aluminum spear
  - Recessed twin-barrel instrument cluster hood + chrome bezels + high-res tachometer/speedometer/LCD texture
  - Center stack turbine air vents, angled 8-inch SYNC telemetry touchscreen, HVAC rotary dials,
    red Push-Button Start, 4 metallic toggle switches, tapered pleated shifter boot + GT cue-ball knob + handbrake
  - Open downward-V 3-spoke leather/alloy Mustang steering wheel mounted on the functional `SteeringWheel` pivot
  - Inner door trim panels with bolsters, chrome pulls, embedded speaker cones, drilled alloy pedals, seats & mirror
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector


def _draw_thick_arc(
    buf: np.ndarray,
    cx: float,
    cy: float,
    r_inner: float,
    r_outer: float,
    a0_deg: float,
    a1_deg: float,
    color: tuple[float, float, float, float],
) -> None:
    h, w, _ = buf.shape
    y0 = max(0, int(cy - r_outer - 2))
    y1 = min(h, int(cy + r_outer + 3))
    x0 = max(0, int(cx - r_outer - 2))
    x1 = min(w, int(cx + r_outer + 3))
    if y1 <= y0 or x1 <= x0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    dx = xx - cx
    dy = yy - cy
    dist = np.hypot(dx, dy)
    ang = (np.degrees(np.arctan2(-dy, dx)) + 360.0) % 360.0
    if a0_deg <= a1_deg:
        ang_mask = (ang >= a0_deg) & (ang <= a1_deg)
    else:
        ang_mask = (ang >= a0_deg) | (ang <= a1_deg)
    mask = ang_mask & (dist >= r_inner) & (dist <= r_outer)
    buf[y0:y1, x0:x1][mask] = color


def _draw_segment_line(
    buf: np.ndarray,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    half_w: float,
    color: tuple[float, float, float, float],
) -> None:
    h, w, _ = buf.shape
    minx = max(0, int(min(x0, x1) - half_w - 2))
    maxx = min(w, int(max(x0, x1) + half_w + 3))
    miny = max(0, int(min(y0, y1) - half_w - 2))
    maxy = min(h, int(max(y0, y1) + half_w + 3))
    if maxy <= miny or maxx <= minx:
        return
    yy, xx = np.mgrid[miny:maxy, minx:maxx]
    vx, vy = x1 - x0, y1 - y0
    seg_len2 = max(1e-6, vx * vx + vy * vy)
    t = np.clip(((xx - x0) * vx + (yy - y0) * vy) / seg_len2, 0.0, 1.0)
    px = x0 + t * vx
    py = y0 + t * vy
    d = np.hypot(xx - px, yy - py)
    alpha = np.clip(1.0 - (d - half_w) / 1.4, 0.0, 1.0)
    mask = alpha > 0.02
    sub = buf[miny:maxy, minx:maxx]
    a = alpha[mask, None] * color[3]
    rgb = np.array(color[:3], dtype=np.float32)
    sub[mask, :3] = sub[mask, :3] * (1.0 - a) + rgb * a
    sub[mask, 3] = np.maximum(sub[mask, 3], a[:, 0])


def _draw_rect(
    buf: np.ndarray,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    color: tuple[float, float, float, float],
) -> None:
    h, w, _ = buf.shape
    buf[max(0, y0) : min(h, y1), max(0, x0) : min(w, x1)] = color


def _make_gauge_cluster_image() -> bpy.types.Image:
    w, h = 1024, 512
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.015, 0.020, 0.032, 1.0)

    yy, xx = np.mgrid[0:h, 0:w]
    vign = 1.0 - 0.42 * (((xx - w / 2) / (w * 0.55)) ** 2 + ((yy - h / 2) / (h * 0.6)) ** 2)
    buf[:, :, :3] *= np.clip(vign[:, :, None], 0.40, 1.05)

    # Center Track LCD box
    _draw_rect(buf, 404, 128, 620, 386, (0.03, 0.06, 0.11, 1.0))
    _draw_rect(buf, 406, 130, 618, 152, (0.04, 0.36, 0.50, 1.0))
    _draw_rect(buf, 418, 178, 606, 184, (0.14, 0.78, 0.90, 1.0))
    for idx, fill in enumerate([0.78, 0.62, 0.88, 0.56]):
        yb = 212 + idx * 38
        _draw_rect(buf, 424, yb, 600, yb + 12, (0.06, 0.10, 0.17, 1.0))
        _draw_rect(
            buf,
            424,
            yb,
            424 + int(176 * fill),
            yb + 12,
            (0.95, 0.32, 0.14, 1.0) if idx == 2 else (0.16, 0.84, 0.94, 1.0),
        )
    _draw_rect(buf, 424, 356, 600, 374, (0.08, 0.48, 0.58, 1.0))

    # Left Tachometer (cx=220, cy=256) and Right Speedometer (cx=804, cy=256)
    for is_tach, cx in [(True, 220.0), (False, 804.0)]:
        cy = 256.0
        _draw_thick_arc(buf, cx, cy, 170, 186, 0, 360, (0.76, 0.80, 0.88, 1.0))
        _draw_thick_arc(buf, cx, cy, 150, 169, 0, 360, (0.03, 0.04, 0.07, 1.0))
        _draw_thick_arc(buf, cx, cy, 160, 168, 315, 225, (0.18, 0.80, 0.96, 1.0))
        if is_tach:
            _draw_thick_arc(buf, cx, cy, 146, 167, 315, 18, (0.96, 0.18, 0.20, 1.0))
        n_ticks = 32 if is_tach else 36
        for i in range(n_ticks + 1):
            frac = i / n_ticks
            ang_deg = 225.0 - frac * 270.0
            rad = math.radians(ang_deg)
            is_major = i % 4 == 0
            r_out = 158.0
            r_in = 128.0 if is_major else 144.0
            tick_col = (
                (0.98, 0.24, 0.22, 1.0)
                if (is_tach and frac > 0.78)
                else (0.94, 0.97, 1.0, 1.0)
                if is_major
                else (0.48, 0.60, 0.72, 1.0)
            )
            _draw_segment_line(
                buf,
                cx + math.cos(rad) * r_in,
                cy - math.sin(rad) * r_in,
                cx + math.cos(rad) * r_out,
                cy - math.sin(rad) * r_out,
                2.4 if is_major else 1.2,
                tick_col,
            )
        needle_deg = 172.0 if is_tach else 208.0
        n_rad = math.radians(needle_deg)
        _draw_segment_line(
            buf,
            cx - math.cos(n_rad) * 18.0,
            cy + math.sin(n_rad) * 18.0,
            cx + math.cos(n_rad) * 142.0,
            cy - math.sin(n_rad) * 142.0,
            3.6,
            (1.0, 0.26, 0.16, 1.0),
        )
        _draw_thick_arc(buf, cx, cy, 0, 20, 0, 360, (0.10, 0.12, 0.17, 1.0))
        _draw_thick_arc(buf, cx, cy, 18, 22, 0, 360, (0.78, 0.82, 0.88, 1.0))

    img = bpy.data.images.new("Mustang_GaugeCluster_Tex", width=w, height=h, alpha=True)
    img.pixels.foreach_set(buf[::-1].ravel())
    img.pack()
    return img


def _make_sync_screen_image() -> bpy.types.Image:
    w, h = 1024, 640
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.02, 0.035, 0.065, 1.0)

    _draw_rect(buf, 0, 0, w, 58, (0.035, 0.065, 0.12, 1.0))
    _draw_rect(buf, 28, 18, 224, 40, (0.08, 0.56, 0.68, 1.0))
    _draw_rect(buf, 830, 18, 992, 40, (0.12, 0.20, 0.30, 1.0))

    _draw_rect(buf, 28, 80, 560, 526, (0.04, 0.07, 0.115, 1.0))
    for gx in range(64, 540, 68):
        _draw_rect(buf, gx, 94, gx + 3, 514, (0.07, 0.12, 0.18, 1.0))
    for gy in range(110, 510, 68):
        _draw_rect(buf, 42, gy, 544, gy + 3, (0.07, 0.12, 0.18, 1.0))
    _draw_segment_line(buf, 95, 455, 290, 295, 6.0, (0.12, 0.72, 0.86, 1.0))
    _draw_segment_line(buf, 290, 295, 480, 145, 6.0, (0.12, 0.72, 0.86, 1.0))
    _draw_thick_arc(buf, 290, 295, 0, 14, 0, 360, (0.96, 0.38, 0.16, 1.0))

    _draw_rect(buf, 584, 80, 996, 292, (0.04, 0.075, 0.135, 1.0))
    _draw_thick_arc(buf, 700, 188, 56, 68, 0, 240, (0.14, 0.78, 0.90, 1.0))
    _draw_thick_arc(buf, 882, 188, 56, 68, 25, 220, (0.95, 0.42, 0.18, 1.0))

    _draw_rect(buf, 584, 314, 996, 526, (0.04, 0.075, 0.135, 1.0))
    _draw_rect(buf, 610, 344, 968, 376, (0.07, 0.52, 0.62, 1.0))
    for bx, col in [
        (610, (0.18, 0.76, 0.88, 1.0)),
        (734, (0.20, 0.80, 0.54, 1.0)),
        (858, (0.92, 0.46, 0.18, 1.0)),
    ]:
        _draw_rect(buf, bx, 404, bx + 108, 496, col)

    _draw_rect(buf, 0, 552, w, h, (0.03, 0.055, 0.095, 1.0))
    for i, x0 in enumerate([64, 248, 432, 616, 800]):
        _draw_rect(buf, x0, 568, x0 + 150, 622, (0.10, 0.52, 0.64, 1.0) if i == 1 else (0.08, 0.13, 0.21, 1.0))

    img = bpy.data.images.new("Mustang_SyncScreen_Tex", width=w, height=h, alpha=True)
    img.pixels.foreach_set(buf[::-1].ravel())
    img.pack()
    return img


def _make_textured_emissive_mat(
    name: str,
    img: bpy.types.Image,
    roughness: float = 0.14,
    emission_strength: float = 0.92,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.04
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if "Emission Color" in bsdf.inputs:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    return mat


def _new_mat(
    name: str,
    color: tuple[float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.6,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def _link_obj(
    name: str,
    mesh: bpy.types.Mesh,
    mat: bpy.types.Material,
    loc: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot, "XYZ")
    mesh.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _make_box(
    name: str,
    size_xyz: tuple[float, float, float],
    mat: bpy.types.Material,
    loc: tuple[float, float, float],
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.008,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size_xyz) * 0.35), segments=2, affect="EDGES")
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _link_obj(name, mesh, mat, loc, rot)


def _make_cyl(
    name: str,
    r1: float,
    r2: float,
    depth: float,
    mat: bpy.types.Material,
    loc: tuple[float, float, float],
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    segs: int = 28,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _link_obj(name, mesh, mat, loc, rot)


def _make_ring_tube(
    name: str,
    major_r: float,
    minor_r: float,
    mat: bpy.types.Material,
    loc: tuple[float, float, float],
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    major_segs: int = 36,
    minor_segs: int = 14,
    arc_slice: tuple[float, float] | None = None,
) -> bpy.types.Object:
    bm = bmesh.new()
    a_start, a_end = arc_slice if arc_slice else (0.0, math.tau)
    is_closed = arc_slice is None
    rings = []
    steps = major_segs if is_closed else major_segs + 1
    for i in range(steps):
        ang = a_start + (a_end - a_start) * (i / major_segs)
        ca, sa = math.cos(ang), math.sin(ang)
        ring = []
        for j in range(minor_segs):
            b = math.tau * (j / minor_segs)
            cb, sb = math.cos(b), math.sin(b)
            r = major_r + minor_r * cb
            v = bm.verts.new((r * ca, minor_r * sb, r * sa))
            ring.append(v)
        rings.append(ring)
    for i in range(major_segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % major_segs] if is_closed else rings[i + 1]
        for j in range(minor_segs):
            jn = (j + 1) % minor_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    if not is_closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _link_obj(name, mesh, mat, loc, rot)


def _make_uv_plane(
    name: str,
    width: float,
    height: float,
    mat: bpy.types.Material,
    loc: tuple[float, float, float],
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    hw, hh = width * 0.5, height * 0.5
    bm = bmesh.new()
    v0 = bm.verts.new((-hw, 0.0, -hh))
    v1 = bm.verts.new((+hw, 0.0, -hh))
    v2 = bm.verts.new((+hw, 0.0, +hh))
    v3 = bm.verts.new((-hw, 0.0, +hh))
    face = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    uvs = [(1.0, 0.0), (0.0, 0.0), (0.0, 1.0), (1.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _link_obj(name, mesh, mat, loc, rot)


def build_mustang_representative_cockpit(
    steering_pivot_loc: tuple[float, float, float] = (0.4456, -0.4968, 0.9019),
) -> tuple[list[bpy.types.Object], bpy.types.Object]:
    """Build S550 Mustang representative cockpit & rigged `SteeringWheel` pivot."""
    sx = steering_pivot_loc[0]
    # Position steering hub cleanly aft (-0.452) and slightly raised (+0.916) so bottom clears lower dash cleanly
    sy = -0.452
    sz = 0.916
    parts: list[bpy.types.Object] = []

    # Linear-space deep automotive colors (dark ebony leatherette, brushed alloy, metallic chrome)
    mat_leather = _new_mat("Interior_Leather_Ebony", (0.020, 0.022, 0.028), metallic=0.04, roughness=0.72)
    mat_dash_pad = _new_mat("Interior_Dash_Charcoal", (0.024, 0.027, 0.034), metallic=0.03, roughness=0.74)
    mat_stitch = _new_mat("Interior_Stitch_Silver", (0.52, 0.56, 0.62), metallic=0.14, roughness=0.40)
    mat_red_accent = _new_mat("Interior_Accent_Crimson", (0.64, 0.05, 0.05), metallic=0.05, roughness=0.42)
    mat_alum = _new_mat("Interior_Brushed_Alum", (0.56, 0.60, 0.66), metallic=0.88, roughness=0.24)
    mat_chrome = _new_mat("Interior_Chrome_Ring", (0.84, 0.87, 0.92), metallic=0.96, roughness=0.10)
    mat_piano = _new_mat("Interior_Piano_Black", (0.012, 0.014, 0.020), metallic=0.22, roughness=0.18)
    mat_start_red = _new_mat(
        "Interior_Engine_Start", (0.76, 0.06, 0.06), metallic=0.12, roughness=0.22, emission=(0.95, 0.14, 0.14), emission_strength=0.75
    )
    mat_cyan_ambient = _new_mat(
        "Interior_MyColor_Ambient", (0.08, 0.70, 0.84), metallic=0.05, roughness=0.2, emission=(0.14, 0.84, 0.98), emission_strength=1.05
    )
    mat_cueball = _new_mat("Interior_ShiftKnob_Cue", (0.88, 0.89, 0.92), metallic=0.10, roughness=0.14)
    mat_seat_fabric = _new_mat("Interior_SportSeat_Alcantara", (0.024, 0.027, 0.034), metallic=0.02, roughness=0.82)

    gauge_img = _make_gauge_cluster_image()
    sync_img = _make_sync_screen_image()
    mat_gauge = _make_textured_emissive_mat("dash_gauges", gauge_img, roughness=0.14, emission_strength=1.18)
    mat_sync = _make_textured_emissive_mat("interior_screen", sync_img, roughness=0.12, emission_strength=1.05)

    # -------------------------------------------------------------------------
    # 1. Enclosing Dark Stitched Dual-Brow Dashboard Pad (covers stock grey slab!)
    # -------------------------------------------------------------------------
    parts.append(_make_box("Cockpit_DashUpper", (1.48, 0.14, 0.25), mat_dash_pad, (0.0, -0.605, 0.865), bevel=0.032))
    parts.append(_make_box("Cockpit_DashMidFace", (1.48, 0.13, 0.22), mat_leather, (0.0, -0.595, 0.735), bevel=0.024))
    parts.append(_make_box("Cockpit_LowerKneePad", (1.44, 0.10, 0.17), mat_dash_pad, (0.0, -0.585, 0.565), rot=(0.20, 0.0, 0.0), bevel=0.022))

    # Recessed open arched binnacle hood over the gauges (NO solid blocker covering cluster face!)
    parts.append(_make_ring_tube("Cockpit_DriverCoveArch", 0.202, 0.028, mat_dash_pad, (sx, -0.505, 0.885), rot=(-0.08, 0.0, 0.0), arc_slice=(0.12, math.pi - 0.12)))
    parts.append(_make_box("Cockpit_DriverCoveTop", (0.38, 0.09, 0.038), mat_dash_pad, (sx, -0.535, 1.045), rot=(-0.08, 0.0, 0.0), bevel=0.014))
    parts.append(_make_box("Cockpit_PassUpperBrow", (0.52, 0.12, 0.075), mat_dash_pad, (-sx, -0.560, 0.935), rot=(-0.10, 0.0, 0.0), bevel=0.024))
    # Horizontal brushed-aluminum dash trim & Mustang GT chassis plaque on passenger dash
    parts.append(_make_box("Cockpit_AlumFascia_Pass", (0.54, 0.024, 0.088), mat_alum, (-0.43, -0.518, 0.822), bevel=0.006))
    parts.append(_make_box("Cockpit_AlumFascia_Drv", (0.14, 0.024, 0.075), mat_alum, (0.64, -0.518, 0.822), bevel=0.006))
    parts.append(_make_box("Cockpit_PassBadge", (0.115, 0.012, 0.036), mat_chrome, (-0.43, -0.505, 0.822), bevel=0.004))
    parts.append(_make_box("Cockpit_DashStitch", (1.44, 0.010, 0.008), mat_stitch, (0.0, -0.514, 0.905), bevel=0.002))
    parts.append(_make_box("Cockpit_PassengerGlove", (0.46, 0.032, 0.14), mat_leather, (-0.43, -0.518, 0.655), rot=(0.14, 0.0, 0.0), bevel=0.014))

    # -------------------------------------------------------------------------
    # 2. Recessed Twin-Barrel Instrument Cluster + Glowing Gauges
    # -------------------------------------------------------------------------
    parts.append(_make_box("Cockpit_ClusterShroud", (0.39, 0.035, 0.185), mat_piano, (sx, -0.532, 0.916), rot=(0.08, 0.0, 0.0), bevel=0.012))
    parts.append(_make_uv_plane("Cockpit_ClusterFace", 0.34, 0.162, mat_gauge, (sx, -0.508, 0.916), rot=(0.08, 0.0, 0.0)))
    for gx in (sx - 0.098, sx + 0.098):
        parts.append(_make_ring_tube("Cockpit_GaugeBezel", 0.056, 0.008, mat_chrome, (gx, -0.502, 0.916), rot=(0.08, 0.0, 0.0), major_segs=32))
    # Steering column nacelle & twin stalks
    parts.append(_make_cyl("Cockpit_SteeringColumn", 0.044, 0.048, 0.11, mat_dash_pad, (sx, sy - 0.048, sz - 0.008), rot=(math.radians(74), 0.0, 0.0), segs=24))
    parts.append(_make_cyl("Cockpit_StalkLeft", 0.0065, 0.0065, 0.095, mat_piano, (sx - 0.074, sy - 0.035, sz + 0.010), rot=(0.0, math.radians(78), math.radians(10)), segs=12))
    parts.append(_make_cyl("Cockpit_StalkRight", 0.0065, 0.0065, 0.095, mat_piano, (sx + 0.074, sy - 0.035, sz + 0.010), rot=(0.0, math.radians(-78), math.radians(-10)), segs=12))

    # -------------------------------------------------------------------------
    # 3. Center Stack, Turbine Vents, 8" SYNC Display, Toggle Switches & Shifter
    # -------------------------------------------------------------------------
    parts.append(_make_box("Cockpit_CenterBezel", (0.315, 0.07, 0.44), mat_piano, (0.0, -0.506, 0.72), rot=(0.22, 0.0, 0.0), bevel=0.016))
    for vx in (-0.095, 0.0, 0.095):
        parts.append(_make_ring_tube("Cockpit_VentRing", 0.034, 0.0055, mat_chrome, (vx, -0.488, 0.876), rot=(0.16, 0.0, 0.0), major_segs=26))
        parts.append(_make_cyl("Cockpit_VentCore", 0.030, 0.030, 0.016, mat_dash_pad, (vx, -0.494, 0.876), rot=(math.radians(90) + 0.16, 0.0, 0.0), segs=24))
    parts.append(_make_box("Cockpit_SyncFrame", (0.245, 0.018, 0.155), mat_alum, (0.0, -0.474, 0.766), rot=(0.22, 0.0, 0.0), bevel=0.006))
    parts.append(_make_uv_plane("Cockpit_SyncScreen", 0.222, 0.136, mat_sync, (0.0, -0.463, 0.766), rot=(0.22, 0.0, 0.0)))
    for kx, kr in [(-0.088, 0.014), (0.088, 0.014), (-0.032, 0.012), (0.032, 0.012)]:
        parts.append(_make_cyl("Cockpit_RadioKnob", kr, kr, 0.020, mat_chrome, (kx, -0.444, 0.654), rot=(math.radians(90) + 0.22, 0.0, 0.0), segs=22))
    # Red Start Button + 4 Mustang Toggle Switches (shifted slightly forward cleanly ahead of shifter!)
    parts.append(_make_cyl("Cockpit_StartBtn", 0.013, 0.013, 0.018, mat_start_red, (-0.102, -0.432, 0.594), rot=(math.radians(74), 0.0, 0.0), segs=20))
    for tx in (-0.048, -0.016, 0.016, 0.048):
        parts.append(_make_cyl("Cockpit_Toggle", 0.005, 0.005, 0.022, mat_chrome, (tx, -0.430, 0.592), rot=(math.radians(52), 0.0, 0.0), segs=12))
        parts.append(_make_box("Cockpit_ToggleGuard", (0.012, 0.016, 0.018), mat_alum, (tx, -0.436, 0.592), bevel=0.002))

    # Full Transmission Tunnel Console + Ambient Cupholders + Tapered Pleated Boot & Cue-Ball Shifter
    parts.append(_make_box("Cockpit_TunnelBody", (0.28, 0.78, 0.22), mat_leather, (0.0, -0.09, 0.45), bevel=0.024))
    parts.append(_make_box("Cockpit_TunnelTopTrim", (0.21, 0.68, 0.025), mat_alum, (0.0, -0.10, 0.555), bevel=0.008))
    parts.append(_make_box("Cockpit_KneeBolsterL", (0.04, 0.34, 0.14), mat_leather, (-0.14, -0.32, 0.49), rot=(0.0, -0.18, 0.0), bevel=0.012))
    parts.append(_make_box("Cockpit_KneeBolsterR", (0.04, 0.34, 0.14), mat_leather, (+0.14, -0.32, 0.49), rot=(0.0, +0.18, 0.0), bevel=0.012))
    for cy in (-0.03, +0.08):
        parts.append(_make_cyl("Cockpit_CupWell", 0.035, 0.035, 0.024, mat_piano, (-0.035, cy, 0.562), segs=24))
        parts.append(_make_ring_tube("Cockpit_CupLight", 0.035, 0.0032, mat_cyan_ambient, (-0.035, cy, 0.573), rot=(math.radians(90), 0.0, 0.0), major_segs=24))
    # Chrome shifter bezel + Tapered pleated black leather boot + Chrome stalk + Cue-Ball Knob
    parts.append(_make_box("Cockpit_ShiftBezel", (0.11, 0.13, 0.016), mat_chrome, (+0.02, -0.24, 0.566), bevel=0.005))
    parts.append(_make_cyl("Cockpit_ShiftBoot", 0.050, 0.016, 0.082, mat_dash_pad, (+0.02, -0.24, 0.602), rot=(0.06, 0.0, 0.0), segs=20))
    parts.append(_make_cyl("Cockpit_ShiftStalk", 0.007, 0.007, 0.055, mat_chrome, (+0.02, -0.236, 0.648), rot=(0.06, 0.0, 0.0), segs=16))
    bm_ball = bmesh.new()
    bmesh.ops.create_uvsphere(bm_ball, u_segments=20, v_segments=14, radius=0.024)
    m_ball = bpy.data.meshes.new("Cockpit_ShiftKnob")
    bm_ball.to_mesh(m_ball)
    bm_ball.free()
    parts.append(_link_obj("Cockpit_ShiftKnob", m_ball, mat_cueball, (+0.02, -0.232, 0.676)))
    parts.append(_make_box("Cockpit_Handbrake", (0.028, 0.19, 0.032), mat_leather, (+0.085, -0.02, 0.59), rot=(-0.18, 0.0, 0.0), bevel=0.009))
    parts.append(_make_cyl("Cockpit_HandbrakeBtn", 0.009, 0.009, 0.024, mat_chrome, (+0.085, -0.115, 0.608), rot=(math.radians(90) - 0.18, 0.0, 0.0), segs=14))
    parts.append(_make_box("Cockpit_ArmrestLid", (0.24, 0.34, 0.055), mat_leather, (0.0, 0.25, 0.585), bevel=0.018))

    # -------------------------------------------------------------------------
    # 4. Contoured Door Cards (w/ Embedded Dark Speaker Mesh), Sport Seats, Pedals & Mirror
    # -------------------------------------------------------------------------
    for side in (-1.0, 1.0):
        parts.append(_make_box(f"Cockpit_DoorPanel_{side:+.0f}", (0.055, 0.94, 0.34), mat_dash_pad, (side * 0.725, -0.08, 0.60), bevel=0.018))
        parts.append(_make_box(f"Cockpit_DoorArmrest_{side:+.0f}", (0.065, 0.44, 0.055), mat_leather, (side * 0.70, -0.02, 0.575), bevel=0.014))
        parts.append(_make_box(f"Cockpit_DoorAlumHandle_{side:+.0f}", (0.025, 0.14, 0.024), mat_chrome, (side * 0.69, -0.24, 0.695), bevel=0.005))
        parts.append(_make_cyl(f"Cockpit_SpeakerCone_{side:+.0f}", 0.072, 0.072, 0.018, mat_piano, (side * 0.696, -0.34, 0.50), rot=(0.0, math.radians(90), 0.0), segs=24))
        parts.append(_make_ring_tube(f"Cockpit_SpeakerRing_{side:+.0f}", 0.076, 0.0055, mat_alum, (side * 0.692, -0.34, 0.50), rot=(0.0, 0.0, math.radians(90)), major_segs=24))
    for px in (-sx, sx):
        parts.append(_make_box("Cockpit_SeatPan", (0.42, 0.46, 0.09), mat_seat_fabric, (px, 0.02, 0.40), rot=(0.08, 0.0, 0.0), bevel=0.025))
        parts.append(_make_box("Cockpit_SeatBack", (0.38, 0.11, 0.46), mat_seat_fabric, (px, 0.25, 0.66), rot=(-0.22, 0.0, 0.0), bevel=0.032))
        parts.append(_make_box("Cockpit_SeatHeadrest", (0.21, 0.09, 0.16), mat_leather, (px, 0.30, 0.94), rot=(-0.15, 0.0, 0.0), bevel=0.026))
        for bside in (-1.0, 1.0):
            parts.append(_make_box("Cockpit_SideBolster", (0.065, 0.40, 0.085), mat_leather, (px + bside * 0.19, 0.03, 0.44), bevel=0.018))
            parts.append(_make_box("Cockpit_BackBolster", (0.065, 0.13, 0.42), mat_leather, (px + bside * 0.18, 0.225, 0.66), rot=(-0.22, 0.0, 0.0), bevel=0.018))
    for px, pw, ph in [(sx + 0.09, 0.038, 0.095), (sx - 0.005, 0.064, 0.058), (sx - 0.095, 0.050, 0.058)]:
        parts.append(_make_box("Cockpit_PedalPad", (pw, 0.014, ph), mat_alum, (px, -0.66, 0.36), rot=(0.45, 0.0, 0.0), bevel=0.004))
    parts.append(_make_cyl("Cockpit_MirrorStem", 0.010, 0.010, 0.075, mat_piano, (0.0, -0.45, 1.155), rot=(0.55, 0.0, 0.0), segs=12))
    parts.append(_make_box("Cockpit_MirrorBody", (0.195, 0.032, 0.052), mat_piano, (0.0, -0.415, 1.132), bevel=0.008))
    parts.append(_make_box("Cockpit_MirrorGlass", (0.185, 0.006, 0.042), mat_chrome, (0.0, -0.398, 1.132), bevel=0.002))

    # -------------------------------------------------------------------------
    # 5. Open Downward-V 3-Spoke Leather & Brushed-Alum Mustang Steering Wheel (`SteeringWheel`)
    # -------------------------------------------------------------------------
    wheel_parts: list[bpy.types.Object] = []
    # Tilt top edge slightly forward toward cluster (+15 deg around X), keeping bottom clear of console!
    rake = math.radians(+15.0)
    wheel_parts.append(_make_ring_tube("Wheel_RimLeather", 0.165, 0.0175, mat_leather, (0.0, 0.0, 0.0), major_segs=44, minor_segs=14))
    wheel_parts.append(
        _make_ring_tube(
            "Wheel_TopStripe",
            0.165,
            0.0185,
            mat_red_accent,
            (0.0, 0.0, 0.0),
            major_segs=8,
            minor_segs=14,
            arc_slice=(math.pi * 0.47, math.pi * 0.53),
        )
    )
    # Angled downward-V horizontal spokes (leave upper gauge binnacle 100% unobstructed!)
    wheel_parts.append(_make_box("Wheel_SpokeL", (0.115, 0.016, 0.028), mat_alum, (-0.095, -0.008, -0.014), rot=(0.0, -0.18, 0.0), bevel=0.006))
    wheel_parts.append(_make_box("Wheel_SpokeR", (0.115, 0.016, 0.028), mat_alum, (+0.095, -0.008, -0.014), rot=(0.0, +0.18, 0.0), bevel=0.006))
    wheel_parts.append(_make_box("Wheel_SpokeBot", (0.040, 0.016, 0.112), mat_alum, (0.0, -0.008, -0.092), bevel=0.006))
    wheel_parts.append(_make_box("Wheel_BtnPodL", (0.032, 0.012, 0.026), mat_piano, (-0.092, +0.002, -0.014), rot=(0.0, -0.18, 0.0), bevel=0.004))
    wheel_parts.append(_make_box("Wheel_BtnPodR", (0.032, 0.012, 0.026), mat_piano, (+0.092, +0.002, -0.014), rot=(0.0, +0.18, 0.0), bevel=0.004))
    wheel_parts.append(_make_box("Wheel_PaddleL", (0.022, 0.006, 0.064), mat_alum, (-0.124, -0.032, 0.012), bevel=0.003))
    wheel_parts.append(_make_box("Wheel_PaddleR", (0.022, 0.006, 0.064), mat_alum, (+0.124, -0.032, 0.012), bevel=0.003))
    # Slim contoured center airbag pad + chrome bezel + Pony/GT crest (no bulbous protrusion!)
    wheel_parts.append(_make_cyl("Wheel_AirbagHub", 0.056, 0.048, 0.022, mat_dash_pad, (0.0, -0.004, -0.002), rot=(math.radians(90), 0.0, 0.0), segs=24))
    wheel_parts.append(_make_ring_tube("Wheel_HubChromeRing", 0.031, 0.003, mat_chrome, (0.0, +0.008, -0.002), major_segs=24))
    wheel_parts.append(_make_box("Wheel_PonyEmblem", (0.034, 0.004, 0.015), mat_chrome, (0.0, +0.0095, -0.002), bevel=0.002))

    bpy.ops.object.select_all(action="DESELECT")
    for o in wheel_parts:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
    bpy.context.view_layer.objects.active = wheel_parts[0]
    bpy.ops.object.join()
    sw_obj = bpy.context.active_object
    sw_obj.name = "SteeringWheel"
    sw_obj.data.name = "SteeringWheel"
    sw_obj.rotation_euler = Euler((rake, 0.0, 0.0), "XYZ")
    bpy.context.view_layer.update()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    sw_obj.location = Vector((sx, sy, sz))

    return parts, sw_obj
