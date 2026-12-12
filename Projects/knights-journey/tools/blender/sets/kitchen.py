"""Set: the castle kitchen (from S-D5). Stone room x 0..10, y 0..7, ceiling
4.2, beams; window bays in the south wall at x 2.6..3.8 and 6.0..7.2
(z 1.4..2.9), shutters open outside; the great hearth on the east wall
(x 9.1..10, y 1.85..5.35) with a cauldron on a chain."""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

X0, X1, Y0, Y1, H = 0.0, 10.0, 0.0, 7.0, 4.2
T = 0.6
WINDOWS = ((2.6, 3.8), (6.0, 7.2))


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


def pots(salt=542, n=7):
    r = C.rng(salt)
    for k in range(n):
        x = 1.6 + k * 1.1
        mat = C.M("bronze", tarnish=0.25) if k % 2 == 0 else C.M("iron", kind="forged")
        R = r.uniform(0.11, 0.18)
        pt = C.lathe("Pot%d" % k, [(0, 0), (R * 0.9, 0), (R, R * 0.8), (R * 0.95, R * 1.1), (0, R * 1.05)], 32, mat, True)
        y = Y1 / 2 + (0.5 if k % 2 else -0.4)
        z = H - 1.5 - r.uniform(0, 0.35)
        pt.location = (x, y, z)
        KD.hook("PotHook%d" % k).location = (x, y, H - 0.3)
        KP.wire("PotWire%d" % k, [(x, y, z + R * 1.05), (x, y, H - 0.3)], 0.006, C.M("iron"))


def build(fire=250.0, steam=True):
    stone = C.M("limestone", scale=0.45, val=0.9)
    walls(stone)
    hearth()
    if fire != 250.0:
        bpy.data.objects["Fire"].data.energy = fire
    if not steam:
        sc.drop("Steam")
    pots()
