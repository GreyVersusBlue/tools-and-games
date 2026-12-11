"""Set: the messenger ways, a narrow stone corridor high in the castle.

Plan (metres): the corridor runs east from its west end wall, x -0.9..7,
y -0.9..0.9, floor of worn flagstones at z = 0, a beamed timber ceiling
at 3.0. The west end wall (x -2.1..-0.9) is the thick outer wall: a deep
window embrasure is cut through it, its ledge at sill height (0.95),
splayed from a 1.2 m mouth to a 0.24 m unglazed slit at the outer face.
A board shutter is folded back flat against the north reveal. A woodland
tapestry hangs on the north wall a few metres along; the corridor ends in
a round arch onto a newel stair that curves up out of sight.

Seen from the embrasure the whole corridor recedes straight ahead, and a
low west sun through the slit lays a long bar of light down its floor.
"""
import math

import bmesh
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD

X0, XE, Y0, Y1, H = -0.9, 7.0, -0.9, 0.9, 3.0
WALL_OUT = -2.1                  # outer face of the west end wall
LEDGE_Z = 0.95
MOUTH = (-0.6, 0.6, 2.35)        # mouth y0, y1, head z (inner face)
SLIT = (-0.12, 0.12, 1.14, 1.95)  # slit y0, y1, sill z, head z (outer face)
ARCH = (1.2, 1.7)                # end arch span, springing z
TAPESTRY = (2.3, 3.5, 0.95, 2.45)  # x0, x1, z0, z1 on the north wall


def _prism(name, pts_bottom, z0, z1, mat):
    """Vertical prism over a polygon (list of (x, y)), from z0 to z1."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in pts_bottom]
    hi = [bm.verts.new((x, y, z1)) for x, y in pts_bottom]
    n = len(lo)
    bm.faces.new(list(reversed(lo)))
    bm.faces.new(hi)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return C.from_bmesh(name, bm, mat)


def _embrasure(stone, ledge_mat):
    """The west end wall with its splayed window embrasure, from solid
    pieces (no booleans)."""
    t = X0 - WALL_OUT
    m0, m1, mz = MOUTH
    s0, s1, sz0, sz1 = SLIT
    W0, W1 = Y0 - 0.5, Y1 + 0.5
    hole = (m0 - W0, LEDGE_Z - 0.1, m1 - W0, mz)      # the ledge slab fills the bottom of the hole
    for p in KA.wall_with_opening("WallW", W1 - W0, H, t, hole, stone, axis="Y"):
        p.location = (WALL_OUT + t / 2, W0, 0)
    _prism("RevealS", [(WALL_OUT, m0), (WALL_OUT, s0), (X0, m0)], LEDGE_Z, mz, stone)
    _prism("RevealN", [(WALL_OUT, s1), (WALL_OUT, m1), (X0, m1)], LEDGE_Z, mz, stone)
    bm = bmesh.new()
    a = [bm.verts.new(v) for v in ((WALL_OUT, m0, sz1), (WALL_OUT, m1, sz1), (X0, m1, mz), (X0, m0, mz),
                                    (WALL_OUT, m0, mz), (WALL_OUT, m1, mz))]
    bm.faces.new((a[0], a[3], a[2], a[1]))
    bm.faces.new((a[0], a[1], a[5], a[4]))
    bm.faces.new((a[4], a[5], a[2], a[3]))
    bm.faces.new((a[0], a[4], a[3]))
    bm.faces.new((a[1], a[2], a[5]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    C.from_bmesh("RevealHead", bm, stone)
    C.box_mesh("SlitSill", (0.14, s1 - s0 + 0.2, sz0 - LEDGE_Z), (WALL_OUT + 0.07, 0, (sz0 + LEDGE_Z) / 2), ledge_mat)
    C.box_mesh("Ledge", (t + 0.06, m1 - m0 + 0.02, 0.1), (WALL_OUT + (t + 0.06) / 2, 0, LEDGE_Z - 0.05), ledge_mat)


def _stair(stone, step_mat):
    """A newel stair in a round well beyond the end arch, rising clockwise
    (to the left as seen down the corridor) so its steps curve up and away."""
    cx, cy = XE + 0.6 + 1.0, 0.0
    R = 1.0
    well = C.lathe("StairWell", [(R + 0.02, -0.05), (R + 0.02, 6.0)], 48, stone, True)
    well.location = (cx, cy, 0)
    newel = C.lathe("Newel", [(0.11, 0), (0.11, 6.0)], 20, stone, True)
    newel.location = (cx, cy, 0)
    rise, sweep = 0.19, math.radians(22)
    start = math.pi + math.radians(30)  # the first step lies just inside the arch
    for i in range(24):
        a0 = start - i * sweep
        a1 = a0 - sweep
        z1 = rise * (i + 1)
        pts = [(cx + 0.1 * math.cos(a0), cy + 0.1 * math.sin(a0))]
        for k in range(5):
            a = a0 + (a1 - a0) * k / 4
            pts.append((cx + R * math.cos(a), cy + R * math.sin(a)))
        pts.append((cx + 0.1 * math.cos(a1), cy + 0.1 * math.sin(a1)))
        _prism("Step%02d" % i, pts, z1 - 0.2, z1, step_mat)
    C.box_mesh("WellLid", (2.4, 2.4, 0.2), (cx, cy, 5.0), stone)
    C.box_mesh("WellFloor", (2.4, 2.4, 0.1), (cx, cy, -0.05), C.M("flagstone", scale=0.5, val=0.7))
    return Vector((cx, cy, 0))


def _end_wall(stone):
    """The east end wall with its round arch onto the stair."""
    w, spr = ARCH
    L = (Y1 - Y0) + 1.0
    pan = KA.arched_panel("WallE", L, H, 0.6, [(L / 2, w, spr)], stone, kind="round")
    # the panel's local X turns to run along +Y; centre it on the corridor
    pan.rotation_euler = (0, 0, math.radians(90))
    pan.location = (XE + 0.3, -L / 2, 0)
    pts = KA.arch_curve(0.0, w, spr, "round", 16)
    bm = bmesh.new()
    ra = [bm.verts.new((XE, u, z)) for u, z in pts]
    rb = [bm.verts.new((XE + 0.6, u, z)) for u, z in pts]
    for i in range(len(pts) - 1):
        bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
    C.from_bmesh("ArchSoffit", bm, stone)
    for k, yy in enumerate((-w / 2, w / 2)):
        C.box_mesh("ArchJamb%d" % k, (0.6, 0.004, spr), (XE + 0.3, yy, spr / 2), stone)
    return pan


def tapestry(salt=0):
    """A woodland tapestry on the north wall: a heavy cloth hanging from an
    iron rod, gently waved, its threads indistinct."""
    x0, x1, z0, z1 = TAPESTRY
    nx, nz = 40, 30
    verts, faces = [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx
            z = z1 - (z1 - z0) * j / nz
            fall = j / nz
            y = Y1 - 0.02 - 0.025 * (0.5 + 0.5 * math.sin(i / nx * math.pi * 5)) * (0.3 + fall)
            verts.append((x, y, z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    ob = C.mesh_object("Tapestry", verts, faces, C.M("tapestry"), True)
    C.add_mod(ob, "SOLIDIFY", thickness=0.006)
    rod = C.lathe("TapRod", [(0.008, 0), (0.008, x1 - x0 + 0.1)], 12, C.M("iron"), True)
    rod.rotation_euler = (0, math.radians(90), 0)
    rod.location = (x0 - 0.05, Y1 - 0.06, z1 + 0.02)
    return ob


def build():
    stone = C.M("limestone", scale=0.5, val=1.0)
    ledge = C.M("limestone", scale=0.7, val=0.85, grime=0.0, rough_add=0.4, spec=0.12)
    floor = C.M("flagstone", scale=0.6, val=0.8)
    C.box_mesh("Floor", (XE - X0 + 0.6, Y1 - Y0 + 0.2, 0.2), ((X0 + XE) / 2 + 0.3, 0, -0.1), floor)
    C.box_mesh("Ceil", (XE - WALL_OUT, Y1 - Y0 + 0.4, 0.12), ((WALL_OUT + XE) / 2, 0, H + 0.06),
               C.M("planks", kind="old", scale=0.6, val=0.6))
    for k in range(6):
        C.box_mesh("Beam%d" % k, (0.2, Y1 - Y0, 0.22), (X0 + 0.5 + k * 1.3, 0, H - 0.11), C.M("oak", age="dark"))
    C.box_mesh("WallN", (XE - WALL_OUT + 0.6, 0.5, H), ((WALL_OUT + XE) / 2 + 0.3, Y1 + 0.25, H / 2), stone)
    C.box_mesh("WallS", (XE - WALL_OUT + 0.6, 0.5, H), ((WALL_OUT + XE) / 2 + 0.3, Y0 - 0.25, H / 2), stone)
    _embrasure(stone, ledge)
    _end_wall(stone)
    stair = _stair(stone, C.M("flagstone", scale=0.4, val=0.9))
    tapestry()
    # the shutter, folded back flat against the north reveal near the mouth
    m0, m1, mz = MOUTH
    sh = KD.shutter("Shutter", 0.5, 1.15)
    ang = math.atan2(m1 - SLIT[1], X0 - WALL_OUT)       # direction of the reveal face
    sh.rotation_euler = (0, 0, ang + math.pi)
    sh.location = (X0 - 0.04, m1 - 0.03, LEDGE_Z + 0.06)
    return dict(ledge=Vector((-1.2, 0.0, LEDGE_Z)), slit=Vector((WALL_OUT, 0, (SLIT[2] + SLIT[3]) / 2)), stair=stair)


def grit(center, size, n=400, salt=0):
    """Fine stone grit and a few crumbs of mortar on the ledge."""
    r = C.rng(salt)
    bm = bmesh.new()
    M3 = __import__("mathutils").Matrix
    for k in range(n):
        x = center[0] + r.uniform(-size[0] / 2, size[0] / 2)
        y = center[1] + r.uniform(-size[1] / 2, size[1] / 2)
        s = r.uniform(0.0004, 0.0011) * (2.5 if r.random() < 0.05 else 1.0)
        vs = bmesh.ops.create_cube(bm, size=s)["verts"]
        bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0),
                         matrix=M3.Rotation(r.uniform(0, 3), 3, Vector((r.random(), r.random(), r.random())).normalized()))
        bmesh.ops.translate(bm, verts=vs, vec=(x, y, center[2] + s * 0.3))
    return C.from_bmesh("Grit", bm, C.M("mortar", colour=(0.30, 0.27, 0.23)))
