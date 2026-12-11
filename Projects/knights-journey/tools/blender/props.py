"""Prop cutouts (ART.md 4.2): one object, three-quarter view from slightly
above, on transparency with its own soft contact shadow, a soft key from
the upper left and a faint warm rim. The object fills about 70% of the
square.

    blender -b --factory-startup -P scripts/props.py -- --preview --prop worn-travel-bag
    blender -b --factory-startup -P scripts/props.py -- --final --prop all

The model comes from kit_props, the same one the scene stills use. One
script serves every prop so the lighting and framing stay identical.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

import common as C
import kit_props as KP

EXPOSURE = -0.5
FILL = 0.70          # object's larger extent as a fraction of the frame
DOWN = 32.0          # camera pitch, degrees below horizontal
HEADING = -28.0      # camera swings round to the left: three-quarter view


def _bag():
    return KP.worn_travel_bag(strap="slack")


def _rope():
    return KP.broken_lead_rope(layout="curl")


def _ladle():
    ob = KP.golden_ladle()
    # laid down as it would be: on the back of its bowl, the handle sloping
    # down to the hook. The bowl tips toward the camera and shows its depth.
    ob.rotation_euler = (0, math.radians(40), math.radians(-35))
    bpy.context.view_layer.update()
    low = min(p.z for p in _world_points(ob))
    ob.location.z -= low
    return ob


def _medallion():
    ob = KP.silver_medallion()
    ob.rotation_euler = (0, 0, math.radians(-20))
    return ob


def _lay(ob, rx=0.0, ry=0.0, rz=0.0):
    """Turn a built prop and set it back down on z = 0."""
    ob.rotation_euler = (math.radians(rx), math.radians(ry), math.radians(rz))
    bpy.context.view_layer.update()
    low = min(p.z for p in _world_points(ob))
    ob.location.z -= low
    return ob


PROPS = {
    # batch 1
    "worn-travel-bag": dict(build=_bag, heading=-30.0, down=24.0),
    "broken-lead-rope": dict(build=_rope, heading=-20.0, down=48.0),
    "golden-ladle": dict(build=_ladle, heading=-24.0, down=30.0),
    "silver-medallion": dict(build=_medallion, heading=-12.0, down=55.0),
    # batch 2: paper, books, wax
    "sealed-message-scroll": dict(exp=-1.5, build=lambda: _lay(KP.sealed_message_scroll(), rz=8), heading=-20.0, down=48.0),
    "coded-charcoal-note": dict(exp=-1.4, build=lambda: _lay(KP.charcoal_scrap(), rz=-10), heading=-14.0, down=58.0),
    "neighboring-castle-letter": dict(exp=-0.8, build=lambda: _lay(KP.folded_letter(), rz=12), heading=-22.0, down=50.0),
    "captains-map": dict(exp=-0.6, build=lambda: KP.captains_map(), heading=-18.0, down=52.0),
    "royal-proclamation-scroll": dict(exp=-0.5, 
        build=lambda: _lay(KP.rolled_scroll("RoyalScroll", L=0.30, turns=8.0, tone=(0.50, 0.42, 0.27), tie="ribbon",
                                            tie_col=(0.42, 0.26, 0.035), salt=141, tail=0.0, telescope=0.002,
                                            gap=0.0016, r_core=0.008), rz=-28), heading=-24.0, down=34.0, env=True),
    "tournament-entry-scroll": dict(exp=-0.5, 
        build=lambda: _lay(KP.rolled_scroll("EntryScroll", L=0.30, turns=9.0, tone=(0.46, 0.38, 0.24), tie="cord",
                                            tie_col=(0.10, 0.26, 0.08), seal_r=0.016, salt=151, tail=0.035,
                                            telescope=0.006, gap=0.0015, r_core=0.005), rz=-24),
        heading=-24.0, down=36.0),
    "coded-journal": dict(exp=0.0, build=lambda: _lay(KP.coded_journal(), rz=18), heading=-26.0, down=40.0),
    "strategy-book": dict(exp=-0.1, build=lambda: _lay(KP.strategy_book(), rz=20), heading=-26.0, down=36.0, env=True),
    "wax-schedule-tablet": dict(exp=-0.2, build=lambda: _lay(KP.wax_schedule_tablet(), rz=10), heading=-18.0, down=48.0),
    "captured-spy-letters": dict(exp=-0.9, build=lambda: _lay(KP.captured_spy_letters(), rz=14), heading=-22.0, down=44.0),
    # batch 2: cloth, food, containers
    "salted-pork-keg": dict(build=lambda: KP.salted_pork_keg(), heading=-26.0, down=30.0),
    "loose-wall-brick": dict(build=lambda: _lay(KP.loose_wall_brick(), rz=22), heading=-28.0, down=30.0),
    "salted-meat-bundle": dict(exp=-0.7, build=lambda: KP.salted_meat_bundle(), heading=-24.0, down=26.0),
    "armor-polishing-cloth": dict(exp=-0.3, build=lambda: _lay(KP.armor_polishing_cloth(), rz=14), heading=-20.0, down=46.0),
    "day-old-bread-basket": dict(exp=-0.5, build=lambda: KP.day_old_bread_basket(), heading=-22.0, down=38.0),
    "dried-herb-bundle": dict(exp=-0.4, build=lambda: _lay(KP.dried_herb_bundle(), rz=-30), heading=-18.0, down=48.0),
    "miller-flour-sack": dict(exp=-0.8, build=lambda: KP.miller_flour_sack(), heading=-24.0, down=22.0),
    "grain-sack": dict(exp=-0.4, build=lambda: KP.grain_sack(), heading=-24.0, down=22.0),
    "embroidered-saddle-blanket": dict(exp=-0.5, build=lambda: _lay(KP.embroidered_saddle_blanket(), rz=16), heading=-24.0,
                                       down=38.0),
    "winners-ribbon": dict(exp=-0.6, build=lambda: _lay(KP.winners_ribbon(), rz=6), heading=-10.0, down=60.0),
    # batch 2: metal, wood, leather
    "show-bridle": dict(build=lambda: KP.show_bridle(), heading=-14.0, down=52.0, env=True),
    "iron-stirrup": dict(build=lambda: KP.iron_stirrup(), heading=-32.0, down=22.0, env=True),
    "squires-helm": dict(build=lambda: KP.squires_helm(), heading=-34.0, down=16.0, env=True),
    "barrel-lid-shield": dict(build=lambda: KP.barrel_lid_shield(), heading=-22.0, down=30.0, env=True),
    "village-square-torch": dict(exp=-0.2, build=lambda: _lay(KP.village_square_torch(), rz=-40), heading=-12.0, down=44.0),
    "steward-seal-stamp": dict(build=lambda: KP.steward_seal_stamp(), heading=-20.0, down=34.0, env=True),
    "villagers-quarterstaff": dict(build=lambda: _lay(KP.villagers_quarterstaff(), rz=-40), heading=-10.0,
                                   down=50.0),
    "pewter-cider-cup": dict(build=lambda: KP.pewter_cider_cup(), heading=-28.0, down=20.0, env=True),
    "knights-sword": dict(build=lambda: _lay(KP.arming_sword("KnightsSword", polished=False), rz=-40),
                          heading=-10.0, down=52.0, env=True),
    "crystal-prism-medallion": dict(build=lambda: KP.crystal_prism_medallion(), heading=-18.0, down=40.0, env=True),
    "polished-breastplate": dict(build=lambda: KP.polished_breastplate(), heading=-26.0, down=24.0, env=True),
    "silver-scales": dict(build=lambda: KP.silver_scales(), heading=-18.0, down=12.0, env=True),
    "polished-blade": dict(build=lambda: _lay(KP.arming_sword("PolishedBlade", polished=True), rz=-40),
                           heading=-10.0, down=52.0, env=True),
    "forge-tongs": dict(build=lambda: _lay(KP.forge_tongs(), rz=-36), heading=-12.0, down=50.0, env=True),
    "signal-lantern": dict(build=lambda: KP.signal_lantern(), heading=-26.0, down=20.0, env=True),
    "chess-piece-medallion": dict(build=lambda: KP.chess_piece_medallion(), heading=-12.0, down=60.0, env=True),
}
BATCH1 = ["worn-travel-bag", "broken-lead-rope", "golden-ladle", "silver-medallion"]
BATCH2 = [k for k in PROPS if k not in BATCH1]


def _world_points(root):
    pts = []
    obs = [root] + list(root.children_recursive)
    bpy.context.view_layer.update()
    for o in obs:
        if o.type != "MESH":
            continue
        vs = list(o.data.vertices)
        for v in vs[::max(1, len(vs) // 400)]:
            pts.append(o.matrix_world @ v.co)
    return pts


def frame(root, heading, down):
    """Aim the camera so the object fills FILL of the square, centred."""
    pts = _world_points(root)
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    target = (lo + hi) / 2
    dist = (hi - lo).length * 2.2
    cam = C.tilt_camera("long", target, dist, down, heading, fstop=11.0)
    s = bpy.context.scene
    for _ in range(4):
        bpy.context.view_layer.update()
        uv = [world_to_camera_view(s, cam, p) for p in pts]
        x0, x1 = min(u.x for u in uv), max(u.x for u in uv)
        y0, y1 = min(u.y for u in uv), max(u.y for u in uv)
        ext = max(x1 - x0, y1 - y0)
        # recentre: shift the target by the offset of the projected centre
        cx, cy = (x0 + x1) / 2 - 0.5, (y0 + y1) / 2 - 0.5
        m = cam.matrix_world.to_3x3()
        right, upv = m @ Vector((1, 0, 0)), m @ Vector((0, 1, 0))
        fw = 2 * dist * math.tan(cam.data.angle / 2)
        target = target + right * cx * fw + upv * cy * fw
        dist *= ext / FILL
        bpy.data.objects.remove(cam)
        cam = C.tilt_camera("long", target, dist, down, heading, fstop=11.0)
    cam.data.dof.focus_distance = dist
    return cam


def build(pid):
    C.reset()
    P = PROPS[pid]
    C.setup_render(C.CUTOUT_MASTER, C.CUTOUT_MASTER, transparent=True, exposure=EXPOSURE + P.get("exp", 0.0))
    root = P["build"]()
    cam = frame(root, P["heading"], P["down"])
    # soft key from the upper left of the picture, faint warm rim from behind right
    cm = cam.matrix_world.to_3x3()
    left = -(cm @ Vector((1, 0, 0)))
    back = -(cm @ Vector((0, 0, -1)))
    back.z = 0
    back.normalize()
    left.z = 0
    left.normalize()
    pts = _world_points(root)
    size = max((max(p[i] for p in pts) - min(p[i] for p in pts)) for i in range(3))
    ctr = sum(pts, Vector()) / len(pts)
    key_dir = (left * 0.75 - back * 0.45 + Vector((0, 0, 1.15))).normalized()
    C.window_light(az=math.degrees(math.atan2(key_dir.x, key_dir.y)),
                   elev=math.degrees(math.asin(key_dir.z)), dist=size * 4.0,
                   size=(size * 2.4, size * 1.8), energy=70.0 * (size / 0.3) ** 2, fill=0.16,
                   fill_col=(0.90, 0.88, 0.84))
    k = bpy.data.objects["Window"]
    k.location += ctr
    rim = bpy.data.lights.new("Rim", "AREA")
    rim.size = size * 1.2
    rim.energy = 25.0 * (size / 0.3) ** 2
    rim.color = (1.0, 0.80, 0.55)
    ro = bpy.data.objects.new("Rim", rim)
    C.link(ro)
    rd = (back * 1.0 - left * 0.5 + Vector((0, 0, 0.55))).normalized()
    ro.location = ctr + rd * size * 3.0
    ro.rotation_euler = (-rd).to_track_quat("-Z", "Y").to_euler()
    C.shadow_catcher(size * 8, 0.0)
    if P.get("env"):
        studio_world()
    return cam


def studio_world(strength=0.6):
    """For polished metal: reflections need something to show, so the room
    fill becomes a soft gradient, warm-bright above the horizon, dark below,
    with a pale band at the horizon (it only shows in reflections: the film
    is transparent)."""
    w = bpy.context.scene.world
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    rp = nt.nodes.new("ShaderNodeValToRGB")
    e = rp.color_ramp.elements
    # a lit wooden floor, a bright band at the horizon (a window seen in the
    # metal), a mid-grey ceiling: metal needs both dark and light to read
    e[0].position, e[0].color = 0.40, (0.20, 0.17, 0.14, 1)
    e[1].position, e[1].color = 1.00, (0.55, 0.53, 0.50, 1)
    for pos, col in ((0.47, (0.24, 0.21, 0.17, 1)), (0.52, (1.0, 0.95, 0.86, 1)), (0.60, (0.30, 0.29, 0.27, 1))):
        m = rp.color_ramp.elements.new(pos)
        m.color = col
    # Generated Z runs -1..1 over directions: remap to 0..1
    mp = nt.nodes.new("ShaderNodeMapRange")
    mp.inputs["From Min"].default_value = -1.0
    mp.inputs["From Max"].default_value = 1.0
    nt.links.new(sep.outputs["Z"], mp.inputs["Value"])
    nt.links.new(mp.outputs[0], rp.inputs[0])
    nt.links.new(rp.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength


def main():
    a = C.parse_args(lambda p: p.add_argument("--prop", default="batch2"))
    ids = {"batch1": BATCH1, "batch2": BATCH2, "all": list(PROPS)}.get(a.prop) or a.prop.split(",")
    for pid in ids:
        build(pid)
        C.save_cutout(pid)
    C.write_log("props-" + (a.prop if a.prop in ("batch1", "batch2", "all") else a.prop.replace(",", "+")[:60]))


main()
