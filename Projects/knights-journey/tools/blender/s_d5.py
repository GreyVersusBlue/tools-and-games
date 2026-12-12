"""S-D5: Five Places in the Kitchen. Set: kitchen. Light: day. Lens: wide.

The castle kitchen: a stone room x 0..10, y 0..7, ceiling 4.2 under oak
beams. A long scrubbed oak table runs down the middle (along X), laid with
five matching work places, each a board, a knife, an earthen bowl of
herbs or cut roots and a dusting of flour. At the far end of the table a
finished roast joint, golden brown on a pewter platter. Copper and iron
pots hang from the beams. A great stone hearth fills the east wall, a
cauldron simmering over the fire with steam rising. Two open shutters in
the south wall let in shafts of sunlight across the table.

    blender -b --factory-startup -P scripts/s_d5.py -- --preview
    blender -b --factory-startup -P scripts/s_d5.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

EXPOSURE = 0.3
X0, X1, Y0, Y1, H = 0.0, 10.0, 0.0, 7.0, 4.2
TX, TY, TH, TL = 4.6, 3.6, 0.82, 5.4
CAM = (2.3, 6.55, 2.55)
TARGET = (5.6, 2.6, 0.75)
T = 0.6


def walls(stone):
    C.box_mesh("Floor", (X1 + 2 * T, Y1 + 2 * T, 0.1), (X1 / 2, Y1 / 2, -0.05), C.M("flagstone", scale=0.5, val=0.85))
    C.box_mesh("Ceil", (X1 + 2 * T, Y1 + 2 * T, 0.1), (X1 / 2, Y1 / 2, H + 0.05), C.M("planks", kind="old", scale=0.5, val=0.5))
    C.box_mesh("WallN", (X1 + 2 * T, T, H), (X1 / 2, Y1 + T / 2, H / 2), stone)
    C.box_mesh("WallW", (T, Y1, H), (-T / 2, Y1 / 2, H / 2), stone)
    C.box_mesh("WallE", (T, Y1, H), (X1 + T / 2, Y1 / 2, H / 2), stone)
    # south wall with two windows
    pieces = []
    xs = [0.0, 2.6, 3.8, 6.0, 7.2, X1]
    for k in range(len(xs) - 1):
        a, b = xs[k], xs[k + 1]
        if k in (1, 3):     # window bays
            C.box_mesh("WinBelow%d" % k, (b - a, T, 1.4), ((a + b) / 2, -T / 2, 0.7), stone)
            C.box_mesh("WinAbove%d" % k, (b - a, T, H - 2.9), ((a + b) / 2, -T / 2, (H + 2.9) / 2), stone)
            for s, x in ((-1, a), (1, b)):
                sh = KD.shutter("Shut%d_%d" % (k, s), (b - a) / 2, 1.5)
                sh.location = (x, -T - 0.05, 1.4)
                if s < 0:
                    sh.scale.x = -1
        else:
            C.box_mesh("WallS%d" % k, (b - a, T, H), ((a + b) / 2, -T / 2, H / 2), stone)
    oak = C.M("oak", age="dark")
    for k in range(6):
        C.box_mesh("Beam%d" % k, (0.26, Y1, 0.3), (0.9 + k * 1.65, Y1 / 2, H - 0.15), oak)
    return oak


def hearth():
    st = C.M("limestone", scale=0.3, val=0.75)
    C.box_mesh("HearthBack", (0.3, 3.0, 2.2), (X1 - 0.15, 3.6, 1.1), C.M("limestone", scale=0.3, val=0.35))
    for s in (-1, 1):
        C.box_mesh("HearthJamb%d" % s, (0.9, 0.5, 2.2), (X1 - 0.45, 3.6 + s * 1.75, 1.1), st)
    C.box_mesh("HearthLintel", (0.95, 4.0, 0.5), (X1 - 0.47, 3.6, 2.45), st)
    C.mesh_object("Hood", [(X1 - 0.95, 1.6, 2.7), (X1 - 0.95, 5.6, 2.7), (X1, 5.0, H), (X1, 2.2, H)], [(0, 1, 2, 3)], st)
    # fire and logs
    for k in range(4):
        lg = KP.wire("Log%d" % k, [(X1 - 0.8, 3.0 + k * 0.3, 0.08), (X1 - 0.3, 3.2 + k * 0.25, 0.12)], 0.06, C.M("bark"))
    for k in range(5):
        C.flame_mesh("Flame%d" % k, (X1 - 0.5 + 0.06 * (k % 2), 3.15 + k * 0.18, 0.12), height=0.22 + 0.06 * (k % 3), width=0.05, strength=5.0)
    C.fire_light("Fire", (X1 - 0.55, 3.6, 0.4), 250.0, 0.3, (1.0, 0.48, 0.16))
    # cauldron on a chain
    pot = C.lathe("Cauldron", [(0, 0), (0.18, 0.02), (0.30, 0.15), (0.32, 0.32), (0.28, 0.45), (0.30, 0.47), (0.27, 0.47), (0, 0.44)],
                  40, C.M("iron", kind="forged"), True)
    pot.location = (X1 - 0.55, 3.6, 0.55)
    C.box_mesh("Broth", (0.48, 0.48, 0.01), (X1 - 0.55, 3.6, 0.98), C.M("water", deep=(0.12, 0.07, 0.03), murk=0.8))
    KP.wire("Chain", [(X1 - 0.55, 3.6, 1.02), (X1 - 0.55, 3.6, 2.3)], 0.012, C.M("iron"))
    # steam: a soft volume plume above the pot
    stm = C.lathe("Steam", [(0, 0), (0.2, 0.0), (0.28, 0.4), (0.38, 1.0), (0.2, 1.4), (0, 1.5)], 24, None, True)
    stm.location = (X1 - 0.6, 3.55, 1.0)
    m = bpy.data.materials.new("SteamVol")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Density"].default_value = 0.5
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 4.0
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.45, 0.7
    mr.inputs["To Max"].default_value = 0.6
    nt.links.new(nz.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], vol.inputs["Density"])
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    stm.data.materials.append(m)


def place(k, x):
    """One work place at table x: board, knife, bowl, flour."""
    r = C.rng(500 + k)
    y = TY - 0.22
    bd = C.box_mesh("Board%d" % k, (0.42, 0.28, 0.025), (x, y, TH + 0.0125), C.M("oak", age="new", scale=3.0))
    C.bevel(bd, 0.006)
    kn = KP.arming_sword  # (not used; knives are built below)
    blade = C.box_mesh("Knife%d" % k, (0.18, 0.025, 0.003), (x + 0.05, y - 0.19, TH + 0.003), C.M("steel", kind="dull"))
    hd = C.box_mesh("KnifeH%d" % k, (0.10, 0.02, 0.016), (x - 0.09, y - 0.19, TH + 0.008), C.M("oak", age="dark", scale=4.0))
    bw = C.lathe("Bowl%d" % k, [(0, 0), (0.05, 0), (0.09, 0.03), (0.10, 0.07), (0.093, 0.07), (0.08, 0.035), (0, 0.01)], 28,
                 C.M("clay", colour=(0.55, 0.33, 0.20)), True)
    bw.location = (x + 0.05, y + 0.32, TH)
    # what's in the bowl: herbs on even places, cut roots on odd ones
    if k % 2 == 0:
        h = KP.dried_herb_bundle("Herbs%d" % k)
        h.location = (x + 0.05, y + 0.32, TH + 0.05)
        h.scale = (0.6, 0.6, 0.6)
    else:
        for j in range(4):
            c = KD.carrot("Root%d_%d" % (k, j), L=0.06, salt=510 + k * 5 + j)
            c.location = (x + 0.03 + 0.02 * j, y + 0.30 + r.uniform(-0.02, 0.02), TH + 0.05)
            c.rotation_euler = (0, 0, r.uniform(0, 6))
    # a half-done task on the board: a turnip and its slices, or a carrot
    tp = KD.turnip("BoardTurnip%d" % k, R=0.035, salt=520 + k)
    tp.location = (x - 0.08, y, TH + 0.025)
    KD.crumbs("Flour%d" % k, (x + 0.05, y + 0.05, 0), (0.45, 0.4), n=180, kind="salt", salt=530 + k, z=TH)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    stone = C.M("limestone", scale=0.45, val=0.9)
    oak = walls(stone)
    hearth()
    tb = KD.table("Table", L=TL, W=1.0, H=TH, salt=499)
    tb.location = (TX, TY, 0)
    for k in range(5):
        place(k, TX - TL / 2 + 0.55 + k * 0.95)
    # the roast at the far end of the table
    pl = C.lathe("Platter", [(0, 0), (0.2, 0), (0.24, 0.02), (0.22, 0.022), (0, 0.006)], 40, C.M("pewter"), True)
    px = TX + TL / 2 - 0.35
    pl.location = (px, TY, TH)
    rj = C.lathe("Roast", [(0, 0), (0.14, 0), (0.15, 0.06), (0.11, 0.11), (0, 0.13)], 32, C.M("bread", colour=(0.40, 0.17, 0.05)), True)
    rj.scale = (1.35, 1.0, 1.0)
    rj.location = (px, TY, TH + 0.01)
    KP.displace(rj, 0.008, 0.05, salt=540, levels=1)
    bn = KD.bone("RoastBone", L=0.12, salt=541)
    bn.location = (px + 0.2, TY, TH + 0.06)
    # pots hanging from the beams
    r = C.rng(542)
    for k in range(7):
        x = 1.6 + k * 1.1
        copper = k % 2 == 0
        mat = C.M("bronze", tarnish=0.25) if copper else C.M("iron", kind="forged")
        R = r.uniform(0.11, 0.18)
        pt = C.lathe("Pot%d" % k, [(0, 0), (R * 0.9, 0), (R, R * 0.8), (R * 0.95, R * 1.1), (0, R * 1.05)], 32, mat, True)
        y = Y1 / 2 + (0.5 if k % 2 else -0.4)
        z = H - 1.5 - r.uniform(0, 0.35)
        pt.location = (x, y, z)
        hk = KD.hook("PotHook%d" % k)
        hk.location = (x, y, H - 0.3)
        KP.wire("PotWire%d" % k, [(x, y, z + R * 1.05), (x, y, H - 0.3)], 0.006, C.M("iron"))
    C.light("day", sun_turn=195.0, photo=False, elev=32.0)
    for k, (a, b) in enumerate(((2.6, 3.8), (6.0, 7.2))):
        sc.area("WinSky%d" % k, ((a + b) / 2, -0.1, 2.15), ((a + b) / 2, 3.0, 0.8), 120.0, (0.85, 0.92, 1.0), (b - a, 1.5))
    sc.room_haze(0.022, (0.95, 0.9, 0.82), 0.6, X0, X1, Y0, Y1, H)
    return C.camera("wide", CAM, TARGET, focus=5.0, fstop=5.6)


def main():
    C.parse_args()
    build()
    C.save_still("D5")
    C.write_log("s_d5")


main()
