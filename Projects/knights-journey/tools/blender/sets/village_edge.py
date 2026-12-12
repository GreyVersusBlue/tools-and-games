"""Set: the village edge (from S-D7). Dry fields, a dirt lane along a
split-rail fence at x = 1.2 running north from y = 3, a post mill at
(14, 34), a cottage at (-9, 14), a treeline at y ~95."""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

def cracked_earth():
    m = C.M("packed_earth", scale=0.5, val=1.15)
    g = C.box_mesh("Field", (300.0, 300.0, 0.2), (0.0, 120.0, -0.1), m)
    # crack lines: voronoi edges in the bump of a copy of the material
    m2 = m.copy()
    m2.name = "CrackedEarth"
    nt = m2.node_tree
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vo = nt.nodes.new("ShaderNodeTexVoronoi")
    vo.feature = "DISTANCE_TO_EDGE"
    vo.inputs["Scale"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], vo.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.0, 0.035
    nt.links.new(vo.outputs["Distance"], mr.inputs["Value"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    bump.inputs["Distance"].default_value = 0.01
    nt.links.new(mr.outputs["Result"], bump.inputs["Height"])
    old = bs.inputs["Normal"].links[0].from_socket if bs.inputs["Normal"].links else None
    if old:
        nt.links.new(old, bump.inputs["Normal"])
    nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    # darken the cracks
    col = bs.inputs["Base Color"].links[0].from_socket if bs.inputs["Base Color"].links else None
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.inputs[6].default_value = (0.05, 0.04, 0.03, 1)
    if col:
        nt.links.new(col, mx.inputs[7])
    else:
        mx.inputs[7].default_value = (0.45, 0.36, 0.24, 1)
    nt.links.new(mr.outputs["Result"], mx.inputs[0])
    nt.links.new(mx.outputs[2], bs.inputs["Base Color"])
    g.data.materials[0] = m2


def stalks(name, x0, x1, y0, y1, n, salt):
    r = C.rng(salt)
    paths = []
    for k in range(n):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        h = r.uniform(0.2, 0.5)
        lean = r.uniform(-0.12, 0.12)
        paths.append([(x, y, 0), (x + lean * 0.5, y + r.uniform(-0.03, 0.03), h * 0.6), (x + lean, y + lean * 0.3, h)])
    return KD.strands(name, paths, 0.0025, C.M("straw", colour=(0.78, 0.66, 0.38)), 0.0012)


def split_rail_fence(x0, x1, y, salt=0):
    oak = C.M("oak", age="worn", scale=1.2)
    r = C.rng(salt)
    n = int((x1 - x0) / 2.6)
    for k in range(n + 1):
        x = x0 + k * 2.6
        p = C.box_mesh("SFPost%d" % k, (0.16, 0.14, 1.25), (x, y, 0.62), oak)
        KP.displace(p, 0.01, 0.4, salt=salt + k, levels=1)
        if k < n:
            for z in (0.45, 0.95):
                rl = C.box_mesh("SFRail%d_%d" % (k, int(z * 100)), (2.75, 0.10, 0.09), (x + 1.3, y + r.uniform(-0.02, 0.02), z + r.uniform(-0.03, 0.03)), oak)
                rl.rotation_euler = (0, math.radians(r.uniform(-2, 2)), 0)


def windmill(loc):
    """A post mill: a timber body on a central post with a raking ladder,
    four lattice sails still."""
    planks = C.M("planks", kind="weathered", scale=0.5)
    oak = C.M("oak", age="dark")
    x, y = loc
    C.box_mesh("MillTrestle", (3.0, 3.0, 2.2), (x, y, 1.1), C.M("limestone", scale=0.5, val=0.8))
    C.box_mesh("MillPost", (0.5, 0.5, 2.0), (x, y, 3.0), oak)
    C.box_mesh("MillBody", (3.0, 4.0, 4.5), (x, y, 6.0), planks)
    C.mesh_object("MillRoof", [(x - 1.6, y - 2.1, 8.25), (x + 1.6, y - 2.1, 8.25), (x + 1.6, y + 2.1, 8.25), (x - 1.6, y + 2.1, 8.25),
                               (x, y - 2.1, 9.4), (x, y + 2.1, 9.4)], [(0, 1, 4), (3, 2, 5), (0, 4, 5, 3), (1, 2, 5, 4)], planks)
    KP.wire("MillLadder", [(x, y + 2.0, 4.2), (x, y + 6.0, 0.0)], 0.06, oak)
    hub = Vector((x, y - 2.3, 7.0))
    for k in range(4):
        a = math.radians(30 + k * 90)
        d = Vector((math.cos(a), 0, math.sin(a)))
        KP.wire("Stock%d" % k, [tuple(hub), tuple(hub + d * 6.0)], 0.08, oak)
        side = Vector((-d.z, 0, d.x))
        for j in range(8):
            t = 1.4 + j * 0.6
            KP.wire("Bar%d_%d" % (k, j), [tuple(hub + d * t), tuple(hub + d * t + side * 1.0)], 0.03, oak)
        KP.wire("Edge%d" % k, [tuple(hub + d * 1.4 + side * 1.0), tuple(hub + d * 6.0 + side * 1.0)], 0.035, oak)


def cottage(loc):
    x, y = loc
    C.box_mesh("CottWall", (6.0, 4.0, 2.2), (x, y, 1.1), C.M("plaster", scale=0.5, tint=(0.80, 0.74, 0.62)))
    C.mesh_object("CottRoof", [(x - 3.4, y - 2.5, 2.0), (x + 3.4, y - 2.5, 2.0), (x + 3.4, y, 4.6), (x - 3.4, y, 4.6),
                               (x - 3.4, y + 2.5, 2.0), (x + 3.4, y + 2.5, 2.0)], [(0, 1, 2, 3), (3, 2, 5, 4)], C.M("thatch"))


def treeline():
    fol = C.M("foliage", colour=(0.05, 0.08, 0.03))
    r = C.rng(560)
    for k in range(60):
        x = -80 + k * 3.0 + r.uniform(-1, 1)
        y = 95 + r.uniform(-6, 6)
        s = r.uniform(3.0, 6.0)
        b = C.box_mesh("Tree%d" % k, (s, s, s * 1.3), (x, y, s * 0.6), fol)
        KP.displace(b, s * 0.25, s * 0.4, salt=561 + k, levels=2)


def lane():
    C.box_mesh("Lane", (3.0, 120.0, 0.02), (-1.2, 60.0, 0.0), C.M("packed_earth", scale=0.3, val=0.95))
    for s in (-1, 1):
        C.box_mesh("Rut%d" % s, (0.18, 120.0, 0.012), (-1.2 + s * 0.7, 60.0, 0.009), C.M("packed_earth", scale=0.3, val=0.6))


def fence(x=1.2, y0=3.0, n=25, salt=551):
    oak = C.M("oak", age="worn", scale=1.2)
    r = C.rng(salt)
    for k in range(n):
        y = y0 + k * 2.6
        p = C.box_mesh("SFPost%d" % k, (0.15, 0.16, 1.2), (x, y, 0.6), oak)
        C.bevel(p, 0.012)
        for z in (0.45, 0.92):
            C.box_mesh("SFRail%d_%d" % (k, int(z * 100)), (0.09, 2.75, 0.10), (x + 0.02, y + 1.3, z + r.uniform(-0.03, 0.03)), oak)


def build(dry=True, crop=True):
    cracked_earth() if dry else C.box_mesh("Field", (300.0, 300.0, 0.2), (0.0, 120.0, -0.1), C.M("meadow"))
    lane()
    fence()
    if crop:
        stalks("Barley", 1.8, 26.0, 1.0, 70.0, 7000, 553)
    windmill((14.0, 34.0))
    cottage((-9.0, 14.0))
    treeline()
