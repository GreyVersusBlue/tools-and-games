"""Sets new in batch 4: tournament field, library, great hall, village
square, chapel. Each build() makes the bare set and returns positions.

tournament_field(): open grass outside the castle. The tilting lists run
  along X at y = 0 (a long plank barrier, x -40..40). Timber stands on the
  north side (y 14..20), striped pavilions on the south (y -16..-24) and
  along the far east end, pennant poles everywhere. Trampled grass and a
  sand strip along the lists.
library(): a small stone library x 0..6, y 0..5, ceiling 3.4, with a deep
  arched window in the north wall (x 2.4..3.6, z 0.9..2.5), shelves on the
  east and west walls, a slanted reading desk returned by desk().
great_hall(): a long hall x 0..24, y 0..10, roof beams at 7; the high table
  on a dais at the east end; two long trestle tables down the hall; the
  hearth on the south wall at x 12; tapestries; shuttered windows high in
  the north wall.
village(): a square of packed earth round a stone well at the origin, a
  ring of thatched cottages with shuttered windows, lanes between them, a
  post mill on a rise far to the north.
chapel(): a small stone chapel x 0..10, y 0..6, ceiling 5, an altar at the
  east end on a step, a small window in the east wall with open shutters,
  plain benches, a round arch and a heavy door at the west end.
"""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

WIND = (1, 0, 0)          # scenes may turn it before building the field
PENNANT_COLS = [(0.05, 0.12, 0.42), (0.50, 0.10, 0.06), (0.62, 0.48, 0.10), (0.10, 0.30, 0.12), (0.45, 0.42, 0.38)]


def pennant(name, base, h=6.0, col=(0.05, 0.12, 0.42), wind=None, L=3.0, limp=False, salt=0, W=0.8, z0=0.0):
    """A timber pole with a plain swallow-tailed pennant of one colour
    streaming downwind (or hanging limp). No devices."""
    oak = C.M("oak", age="worn")
    bx, by = base
    pole = KP.wire(name + "_pole", [(bx, by, 0), (bx, by, h)], 0.05, oak)
    r = C.rng(salt)
    ph = r.uniform(0, 6)
    w = Vector(wind or WIND).normalized()

    def fn(x, y):
        t = (x + L / 2) / L                       # 0 at the pole, 1 at the tail
        if limp:
            return (0.03 * math.sin(t * 6 + ph), (y + 0.0) * (1 - 0.4 * t), -t * L * 0.9)
        wav = 0.12 * t * math.sin(t * 9 + ph)
        return (t * L, y * (1 - 0.55 * t), wav)
    fl = KP.sheet(name + "_flag", L, W, 24, 6, C.M("painted_cloth", colour=col), fn, thick=0.004)
    ang = math.atan2(w.y, w.x)
    fl.rotation_euler = (math.radians(90), 0, ang) if not limp else (0, 0, ang)
    fl.location = (bx, by, h - W * 0.6)
    if not limp:
        fl.rotation_euler = (math.radians(90), 0, ang)
    g = KP.group(name, [pole, fl])
    g.location.z = z0
    return g


def pavilion(name, loc, r=2.4, h=3.2, cols=((0.62, 0.55, 0.42), (0.05, 0.12, 0.42)), stripes=12, salt=0):
    """A round striped pavilion: a cylinder wall with alternating vertical
    stripes and a cone roof, a pole and plain pennant on top."""
    x, y = loc
    parts = []
    for k in range(stripes):
        a0, a1 = 2 * math.pi * k / stripes, 2 * math.pi * (k + 1) / stripes
        col = cols[k % 2]
        m = C.M("canvas", colour=col)
        vs = [(x + r * math.cos(a0), y + r * math.sin(a0), 0), (x + r * math.cos(a1), y + r * math.sin(a1), 0),
              (x + r * math.cos(a1), y + r * math.sin(a1), h * 0.55), (x + r * math.cos(a0), y + r * math.sin(a0), h * 0.55),
              (x, y, h)]
        parts.append(C.mesh_object("%s_w%d" % (name, k), vs[:4], [(0, 1, 2, 3)], m))
        parts.append(C.mesh_object("%s_r%d" % (name, k), [vs[3], vs[2], vs[4]], [(0, 1, 2)], m))
    parts.append(pennant(name + "_pen", (x, y), h + 1.4, cols[1], salt=salt))
    return parts


def stand(name, x0, x1, y, depth=6.0, tiers=5, facing=-1, cloth=None):
    """Tiered timber stand along X; the seats face toward -Y (facing=-1)
    or +Y. Optional plain bunting cloth along the front rail. Returns a
    group whose origin is the world origin (rotate/move it as a whole)."""
    oak = C.M("planks", kind="weathered", scale=0.5)
    L = x1 - x0
    parts = []
    for k in range(tiers):
        yy = y - facing * (k * depth / tiers)
        parts.append(C.box_mesh("%s_tier%d" % (name, k), (L, depth / tiers, 0.12), ((x0 + x1) / 2, yy, 0.5 + k * 0.55), oak))
        parts.append(C.box_mesh("%s_riser%d" % (name, k), (L, 0.06, 0.55), ((x0 + x1) / 2, yy + facing * depth / tiers / 2, 0.25 + k * 0.55), oak))
    for j in range(int(L / 3) + 1):
        hh = 0.5 + tiers * 0.55 + 1.2
        parts.append(C.box_mesh("%s_post%d" % (name, j), (0.15, 0.15, hh), (x0 + j * 3.0, y - facing * depth, hh / 2), oak))
    if cloth:
        for j in range(int(L / 1.5)):
            col = cloth[j % len(cloth)]
            a = x0 + j * 1.5
            pts = [(a + 1.5 * t, y + facing * 0.05, 0.95 - 0.25 * math.sin(math.pi * t)) for t in [i / 8 for i in range(9)]]
            parts.append(KP.strip("%s_bunt%d" % (name, j), pts, 0.22, 0.003, C.M("painted_cloth", colour=col), up=(0, -facing, 0)))
    return KP.group(name, parts)


def tournament_field():
    C.box_mesh("Grass", (600.0, 600.0, 0.2), (0.0, 0.0, -0.1), C.M("meadow"))
    C.box_mesh("ListSand", (84.0, 9.0, 0.02), (0.0, 0.0, 0.0), C.M("packed_earth", scale=0.3, val=0.8))
    oak = C.M("oak", age="worn")
    for k in range(41):
        C.box_mesh("TiltPost%d" % k, (0.12, 0.12, 1.3), (-40 + k * 2.0, 0.0, 0.65), oak)
    C.box_mesh("TiltRail", (80.0, 0.08, 0.12), (0.0, 0.0, 1.22), oak)
    C.box_mesh("TiltBoard", (80.0, 0.04, 0.5), (0.0, 0.0, 0.7), C.M("planks", kind="weathered", scale=0.4))
    cl = [(0.05, 0.12, 0.42), (0.50, 0.10, 0.06), (0.62, 0.48, 0.10)]
    stand("StandN", -24.0, 24.0, 14.0, facing=-1, cloth=cl)
    r = C.rng(700)
    for k in range(9):
        x = -32 + k * 8.0
        pavilion("Pav%d" % k, (x + r.uniform(-1, 1), -19.0 + r.uniform(-2, 2)), r=2.2 + r.uniform(0, 0.8),
                 cols=((0.66, 0.60, 0.48), PENNANT_COLS[k % len(PENNANT_COLS)]), salt=701 + k)
    for k in range(5):
        pavilion("PavE%d" % k, (52 + r.uniform(-2, 2), -10 + k * 6.0), r=2.4, cols=((0.66, 0.60, 0.48), PENNANT_COLS[(k + 2) % 5]),
                 salt=720 + k)
    for k in range(12):
        pennant("ListPen%d" % k, (-36 + k * 6.5, 4.8), 6.0, PENNANT_COLS[k % 5], salt=730 + k)
    import kit_v2 as V2
    V2.woods(60, 150, -90, 110, 60, (9, 15), 750)
    V2.woods(-60, 100, 75, 110, 45, (9, 15), 751)
    return dict()


def library():
    X1, Y1, H = 6.0, 5.0, 3.4
    stone = C.M("limestone", scale=0.45, val=0.9)
    KA.room(0, X1, 0, Y1, H, stone, C.M("flagstone", scale=0.5, val=0.85), C.M("planks", kind="old", scale=0.5, val=0.55),
            window=("N", 2.4, 0.9, 3.6, 2.5), thick=0.9)
    # round arch head over the window opening (fill above with a curved lintel)
    # round arch head: a slab with a semicircular hole, filling the top of the opening
    vs, fs = [], []
    n = 24
    for i in range(n + 1):
        a = math.pi * i / n
        vs.append((3.0 - 0.6 * math.cos(a), 1.9 + 0.6 * math.sin(a)))
    outer = [(2.4, 2.5), (3.6, 2.5)]
    verts = []
    for yy in (Y1, Y1 + 0.9):
        for (x, z) in vs:
            verts.append((x, yy, z))
        verts.append((3.6, yy, 2.5))
        verts.append((2.4, yy, 2.5))
    m = n + 3
    faces = []
    # front and back faces as fans from the top corners
    for off in (0, m):
        for i in range(n):
            corner = off + n + 1 if vs[i][0] >= 3.0 else off + n + 2
            faces.append((off + i, off + i + 1, corner))
        faces.append((off + n // 2, off + n + 1, off + n + 2))
    for i in range(n):
        faces.append((i, i + 1, m + i + 1, m + i))
    C.mesh_object("WinArch", verts, faces, stone)
    C.box_mesh("Outside", (200.0, 200.0, 0.2), (0.0, Y1 + 101.0, 0.0), C.M("meadow"))
    for s, x in ((-1, 2.4), (1, 3.6)):
        sh = KD.shutter("LibShut%d" % s, 0.6, 1.4)
        sh.location = (x, Y1 - 0.03, 0.95)
        sh.rotation_euler = (0, 0, math.radians(-165) if s < 0 else math.radians(165))
        if s > 0:
            sh.scale.x = -1
    r = C.rng(760)
    books = []
    for side, x in (("W", 0.2), ("E", X1 - 0.2)):
        shf = KD.shelf("Shelf" + side, w=3.6, h=2.4, d=0.34, n=6, salt=761 + (side == "E"))
        shf.location = (x, Y1 / 2, 0)
        shf.rotation_euler = (0, 0, math.radians(-90 if side == "W" else 90))
        for k in range(6):
            z = KD.shelf_z(2.4, 6, k) + 0.02
            y = Y1 / 2 - 1.7
            while y < Y1 / 2 + 1.7:
                t = r.uniform(0.035, 0.07)
                h = r.uniform(0.24, 0.34)
                if side == "E" and k == 3 and Y1 / 2 - 0.2 < y < Y1 / 2 + 0.1:
                    y += 0.3                       # the one clear gap where a volume is missing
                    continue
                if r.random() < 0.03:
                    y += 0.08
                    continue
                b = C.box_mesh("Book%s%d_%d" % (side, k, len(books)), (0.22, t, h), (x + (0.03 if side == "W" else -0.03), y + t / 2, z + h / 2),
                               C.M("tack", tint=r.choice([(0.30, 0.17, 0.09), (0.24, 0.13, 0.07), (0.36, 0.22, 0.12), (0.20, 0.14, 0.10)])))
                C.bevel(b, 0.004)
                books.append(b)
                y += t + 0.004
    return dict(X1=X1, Y1=Y1, H=H, win=(2.4, 3.6, 0.9, 2.5))


def reading_desk(name, loc, rz=0.0):
    """A slanted oak reading desk on a stand; returns (group, top_point,
    slope_deg). The slope rises toward +Y local."""
    oak = C.M("oak", age="dark", scale=1.5)
    x, y = loc
    p = [C.box_mesh(name + "_post", (0.12, 0.12, 0.95), (0, 0, 0.475), oak),
         C.box_mesh(name + "_foot", (0.6, 0.5, 0.06), (0, 0, 0.03), oak)]
    top = C.box_mesh(name + "_top", (0.8, 0.55, 0.04), (0, 0, 0), oak)
    top.rotation_euler = (math.radians(18), 0, 0)
    top.location = (0, 0, 1.02)
    p.append(top)
    p.append(C.box_mesh(name + "_lip", (0.8, 0.03, 0.04), (0, -0.27, 0.95), oak))
    g = KP.group(name, p)
    g.location = (x, y, 0)
    g.rotation_euler = (0, 0, rz)
    return g


def great_hall(hearth=True):
    X1, Y1, H = 24.0, 10.0, 6.5
    stone = C.M("limestone", scale=0.6, val=0.9)
    KA.room(0, X1, 0, Y1, H, stone, C.M("flagstone", scale=0.6, val=0.8), C.M("planks", kind="old", scale=0.4, val=0.45), thick=0.9)
    oak = C.M("oak", age="dark")
    for k in range(9):
        C.box_mesh("HBeam%d" % k, (0.35, Y1, 0.4), (1.5 + k * 2.6, Y1 / 2, H - 0.2), oak)
    # rushes on the floor
    KD.hay_scatter("Rushes", (X1 / 2, Y1 / 2, 0), 9.0, 7000, mat=C.M("straw", colour=(0.50, 0.46, 0.28)), salt=770,
                   floor=0.0, stretch=(1.3, 0.55), thick=0.0012)
    # dais and high table at the east end
    C.box_mesh("Dais", (3.0, Y1, 0.4), (X1 - 1.5, Y1 / 2, 0.2), C.M("planks", kind="old", scale=0.5, val=0.7))
    ht = KD.table("HighTable", L=6.0, W=1.0, H=0.78, salt=771)
    ht.location = (X1 - 1.6, Y1 / 2, 0.4)
    ht.rotation_euler = (0, 0, math.radians(90))
    for k, y in enumerate((3.2, 6.8)):
        tb = KD.table("LongTable%d" % k, L=14.0, W=1.0, H=0.76, salt=772 + k)
        tb.location = (10.0, y, 0)
        for s in (-1, 1):
            bn = KD.bench("LBench%d_%d" % (k, s), length=13.0, h=0.45, salt=774 + k * 2 + (s > 0))
            bn.location = (10.0, y + s * 0.75, 0)
    # tapestries on the north wall
    for k in range(4):
        def fn(x, y):
            return (x, 0.02 * math.sin(x * 9), y)
        t = KP.sheet("HTap%d" % k, 3.2, 2.4, 20, 14, C.M("tapestry"), fn, thick=0.01)
        t.location = (3.0 + k * 5.0, Y1 - 0.06, 3.4)
    # high shuttered windows on the north wall: openings by dark-blue panels
    if hearth:
        C.box_mesh("HHearthBack", (3.0, 0.4, 2.4), (12.0, 0.2, 1.2), C.M("limestone", scale=0.3, val=0.35))
        for s in (-1, 1):
            C.box_mesh("HHearthJamb%d" % s, (0.6, 1.0, 2.4), (12.0 + s * 1.8, 0.5, 1.2), stone)
        C.box_mesh("HHearthLintel", (4.2, 1.0, 0.6), (12.0, 0.5, 2.7), stone)
        C.mesh_object("HHood", [(10.0, 1.0, 3.0), (14.0, 1.0, 3.0), (13.4, 0.0, H), (10.6, 0.0, H)], [(0, 1, 2, 3)], stone)
    return dict(X1=X1, Y1=Y1, H=H)


def cottage(name, loc, rz=0.0, w=6.0, d=4.0, h=2.3, lit=False):
    x, y = loc
    wall = C.M("plaster", scale=0.5, tint=(0.80, 0.74, 0.62))
    parts = [C.box_mesh(name + "_wall", (w, d, h), (0, 0, h / 2), wall)]
    parts.append(C.mesh_object(name + "_roof", [(-w / 2 - 0.4, -d / 2 - 0.5, h - 0.1), (w / 2 + 0.4, -d / 2 - 0.5, h - 0.1), (w / 2 + 0.4, 0, h + 2.4),
                                                (-w / 2 - 0.4, 0, h + 2.4), (-w / 2 - 0.4, d / 2 + 0.5, h - 0.1), (w / 2 + 0.4, d / 2 + 0.5, h - 0.1)],
                               [(0, 1, 2, 3), (3, 2, 5, 4)], C.M("thatch")))
    parts.append(C.mesh_object(name + "_gable", [(-w / 2, -d / 2, h), (-w / 2, d / 2, h), (-w / 2, 0, h + 2.2)], [(0, 1, 2)], wall))
    parts.append(C.mesh_object(name + "_gable2", [(w / 2, -d / 2, h), (w / 2, 0, h + 2.2), (w / 2, d / 2, h)], [(0, 1, 2)], wall))
    # door and two shutters on the -Y face
    parts.append(C.box_mesh(name + "_door", (0.9, 0.06, 1.8), (-w / 4, -d / 2 - 0.02, 0.9), C.M("planks", kind="old", scale=0.6)))
    for k, sx in enumerate((0.6, 1.8)):
        parts.append(C.box_mesh("%s_shut%d" % (name, k), (0.6, 0.05, 0.6), (sx, -d / 2 - 0.02, 1.4), C.M("planks", kind="weathered", scale=0.8)))
        if lit:
            parts.append(C.box_mesh("%s_glow%d" % (name, k), (0.5, 0.02, 0.06), (sx, -d / 2 - 0.05, 1.12),
                                    C.M("flame", colour=(1.0, 0.45, 0.15), strength=0.08)))
    g = KP.group(name, parts)
    g.location = (x, y, 0)
    g.rotation_euler = (0, 0, rz)
    return g


def well(name="Well", loc=(0, 0)):
    st = C.M("limestone", scale=0.25, val=0.85)
    x, y = loc
    ring = C.lathe(name + "_ring", [(0.55, 0), (0.85, 0), (0.85, 0.8), (0.55, 0.8)], 40, st, True)
    ring.location = (x, y, 0)
    C.box_mesh(name + "_water", (1.0, 1.0, 0.02), (x, y, 0.3), C.M("water"))
    oak = C.M("oak", age="worn")
    for s in (-1, 1):
        C.box_mesh("%s_post%d" % (name, s), (0.12, 0.12, 1.9), (x + s * 0.8, y, 0.95), oak)
    KP.wire(name + "_beam", [(x - 0.9, y, 1.85), (x + 0.9, y, 1.85)], 0.06, oak)
    bk = KD.bucket(name + "_bucket", salt=780)
    bk.location = (x + 0.95, y + 0.3, 0.8)
    return ring


MILL = (6.0, 44.0, 0.0)


def _hill(n=36, m=10, R=26.0, h=3.6):
    out = []
    for j in range(m + 1):
        t = j / m
        for i in range(n):
            a = 2 * math.pi * i / n
            out.append((R * t * math.cos(a), R * t * math.sin(a), h * (0.5 + 0.5 * math.cos(math.pi * t)) - 0.05))
    return out


def _hill_faces(n=36, m=10):
    return [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(m) for i in range(n)]


def village(lit=False, mill=True):
    C.box_mesh("Ground", (400.0, 400.0, 0.2), (0.0, 0.0, -0.1), C.M("meadow"))
    C.box_mesh("Square", (26.0, 22.0, 0.02), (0.0, 0.0, 0.0), C.M("packed_earth", scale=0.3, val=0.85))
    well()
    ring = [(-11.0, 6.0, -0.6), (-6.0, 11.5, 0.15), (3.0, 12.5, -0.1), (11.0, 8.0, 0.55), (12.5, -2.0, 1.45), (9.0, -11.0, 2.6),
            (-2.0, -12.5, 3.1), (-11.5, -7.0, 3.7)]
    for k, (x, y, rz) in enumerate(ring):
        # face the well
        ang = math.atan2(-y, -x)
        cottage("Cott%d" % k, (x, y), rz=ang + math.pi / 2, lit=lit and k % 2 == 0)
    import kit_v2 as V2
    if mill:
        from sets import village_edge as VE
        hill = C.mesh_object("Hill", [(x, y, z) for x, y, z in _hill()], _hill_faces(), C.M("meadow"), True)
        hill.location = MILL
        before = set(bpy.data.objects)
        VE.windmill((0.0, 0.0))
        g = KP.group("Mill", [o for o in bpy.data.objects if o not in before and o.parent is None])
        g.location = (MILL[0], MILL[1], 3.4)
    V2.woods(-70, 70, 55, 85, 46, (8, 13), 785)
    V2.woods(-60, -28, -30, 50, 16, (7, 11), 786)
    V2.woods(28, 60, -30, 50, 16, (7, 11), 787)
    return dict(cottages=ring)


def chapel():
    X1, Y1, H = 10.0, 6.0, 5.0
    stone = C.M("limestone", scale=0.45, val=0.9)
    KA.room(0, X1, 0, Y1, H, stone, C.M("flagstone", scale=0.5, val=0.8), C.M("planks", kind="old", scale=0.5, val=0.5),
            window=("E", 2.6, 2.2, 3.4, 3.4), thick=0.9)
    for s, y in ((-1, 2.6), (1, 3.4)):
        sh = KD.shutter("ChShut%d" % s, 0.4, 1.2)
        sh.rotation_euler = (0, 0, math.radians(90 + (75 if s < 0 else -75)))
        sh.location = (X1 + 0.9, y, 2.2)
    C.box_mesh("Step", (2.2, Y1, 0.18), (X1 - 1.1, Y1 / 2, 0.09), C.M("limestone", scale=0.3, val=0.8))
    C.box_mesh("Altar", (0.9, 1.8, 1.0), (X1 - 0.7, Y1 / 2, 0.68), C.M("ashlar"))
    def fn(x, y):
        return (x, y, 0.0 if abs(x) < 0.45 else -(abs(x) - 0.45) * 1.0)
    cl = KP.sheet("AltarCloth", 1.3, 1.9, 20, 20, C.M("linen", colour=(0.72, 0.70, 0.64)), fn, thick=0.003)
    cl.location = (X1 - 0.7, Y1 / 2, 1.185)
    for k in range(4):
        for s in (-1, 1):
            bn = KD.bench("Pew%d_%d" % (k, s), length=2.0, h=0.45, salt=790 + k * 2 + (s > 0))
            bn.location = (2.0 + k * 1.4, Y1 / 2 + s * 1.6, 0)
            bn.rotation_euler = (0, 0, math.radians(90))
    door = KD.plank_door("ChDoor", 1.2, 2.3, 0.08, kind="old", straps=3, salt=799, top="round")
    door.rotation_euler = (0, 0, math.radians(90 - 35))
    door.location = (0.05, Y1 / 2 - 0.6, 0)
    return dict(X1=X1, Y1=Y1, H=H, win=(2.6, 3.4, 2.2, 3.4))
