"""Second-round upgrades for the batch 4 and 5 scenes: timber-framed
cottages with thick thatch, real flames, scanned plants and trees, a proper
saddle. Nothing here changes a scene unless it calls install(), so scenes
already approved render exactly as before.
"""
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_models as KM
import kit_props as KP
import sc

_PIECES = {}
C.RESET_HOOKS.append(_PIECES.clear)


def install():
    """Swap the weak shared parts for the better ones in this run only."""
    from sets import new_b4 as N
    from sets import village_edge as VE
    C.flame_mesh = flame
    C.LIBRARY["oak"] = oak
    C.LIBRARY["meadow"] = meadow
    N.cottage = cottage
    VE.cottage = lambda loc: cottage("Cott", loc)
    VE.treeline = lambda: woods(-85, 85, 88, 112, 70, (9, 15), 560)
    sc.saddle = saddle


# ---- materials --------------------------------------------------------------
def oak(age="worn", scale=1.0):
    """The dark oak came out purple; this one is a warm smoke brown."""
    if age != "dark":
        return _OAK(age, scale)
    b = C._NB("oak_dark2")
    b.pbr("rough_wood", scale=scale, tint=(0.80, 0.56, 0.36), val=0.50, sat=0.75, nor_strength=0.9, rough_add=0.08)
    return b.m


_OAK = C.LIBRARY["oak"]


def meadow(green=(0.040, 0.066, 0.016), straw=(0.13, 0.105, 0.04)):
    """Grazed turf from a distance: patches of green and dry stalk over a
    blade-scale noise, dark enough not to wash out in full sun."""
    b = C._NB("meadow2")
    vec = b.coords(1.0)
    big, mid, fine = b.noise(vec, 0.35, 5, 0.6), b.noise(vec, 3.0, 6, 0.65), b.noise(vec, 55.0, 4, 0.7)
    c1 = b.ramp(big.outputs["Fac"], green, tuple(0.45 * g + 0.55 * s for g, s in zip(green, straw)), 0.35, 0.70)
    c2 = b.ramp(mid.outputs["Fac"], (0.55, 0.55, 0.55), (1.25, 1.25, 1.2), 0.3, 0.7)
    c3 = b.ramp(fine.outputs["Fac"], (0.45, 0.45, 0.42), (1.5, 1.5, 1.4), 0.32, 0.68)
    nt = b.m.node_tree
    prev = c1.outputs[0]
    for c in (c2, c3):
        m = nt.nodes.new("ShaderNodeMix")
        m.data_type, m.blend_type = "RGBA", "MULTIPLY"
        m.inputs[0].default_value = 1.0
        nt.links.new(prev, m.inputs[6])
        nt.links.new(c.outputs[0], m.inputs[7])
        prev = m.outputs[2]
    b.link(prev, b.bsdf.inputs["Base Color"])
    bp = nt.nodes.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 0.8, 0.03
    nt.links.new(fine.outputs["Fac"], bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.85, Specular_IOR_Level=0.2)
    return b.m


def flame_mat(strength):
    """Yellow-white low in the flame, orange higher, thinning to nothing at
    the tip and at the edges."""
    m = bpy.data.materials.new("flame2")
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out, tc, sp = N("ShaderNodeOutputMaterial"), N("ShaderNodeTexCoord"), N("ShaderNodeSeparateXYZ")
    L(tc.outputs["Generated"], sp.inputs[0])
    rp = N("ShaderNodeValToRGB")
    e = rp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (1.0, 0.36, 0.06, 1)
    e[1].position, e[1].color = 1.0, (0.85, 0.10, 0.01, 1)
    for p, c in ((0.22, (1.0, 0.62, 0.20, 1)), (0.55, (1.0, 0.34, 0.05, 1))):
        e.new(p).color = c
    L(sp.outputs["Z"], rp.inputs[0])
    em = N("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    L(rp.outputs[0], em.inputs["Color"])
    lw = N("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    fade = N("ShaderNodeMapRange")
    fade.inputs["From Min"].default_value, fade.inputs["From Max"].default_value = 0.55, 1.0
    fade.inputs["To Min"].default_value, fade.inputs["To Max"].default_value = 0.0, 0.75
    L(sp.outputs["Z"], fade.inputs["Value"])
    mx = N("ShaderNodeMath")
    mx.operation = "MAXIMUM"
    L(lw.outputs["Facing"], mx.inputs[0])
    L(fade.outputs["Result"], mx.inputs[1])
    tr, ms = N("ShaderNodeBsdfTransparent"), N("ShaderNodeMixShader")
    L(mx.outputs[0], ms.inputs[0])
    L(em.outputs[0], ms.inputs[1])
    L(tr.outputs[0], ms.inputs[2])
    L(ms.outputs[0], out.inputs["Surface"])
    return m


def _tongue(name, h, w, mat, lean, ph, flat=0.6):
    S, R = 14, 16
    t = np.linspace(0, 1, R)
    rad = w * np.sin(np.pi * np.clip(t, 0, 1) ** 0.62) ** 0.85 * (1 - 0.35 * t)
    th = np.arange(S) / S * 2 * np.pi
    sway = w * 0.9 * t ** 1.5 * np.sin(t * 4.6 + ph)
    V = np.zeros((R, S, 3))
    V[..., 0] = rad[:, None] * np.cos(th) + (sway + lean * h * t ** 1.4)[:, None]
    V[..., 1] = rad[:, None] * np.sin(th) * flat
    V[..., 2] = (t * h)[:, None]
    F = [(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(R - 1) for i in range(S)]
    return sc.mesh_np(name, V.reshape(-1, 3), np.array(F), mat)


def flame(name, loc, height=0.035, width=0.012, strength=30.0, colour=None):
    """Same call as C.flame_mesh. Small ones (candles) are one leaf; larger
    ones are a cluster of licking tongues."""
    r = C.rng(sum(map(ord, name)))
    mat = flame_mat(max(2.5, min(strength, 14.0)))
    n = 1 if height < 0.07 else (5 if height < 0.35 else 11)
    parts = []
    for k in range(n):
        f = 1.0 if k == 0 else r.uniform(0.35, 0.85)
        o = _tongue("%s_t%d" % (name, k), height * f, width * (1.0 if n == 1 else 0.62) * (0.7 + 0.3 * f), mat,
                    0.0 if n == 1 else r.uniform(-0.25, 0.25), r.uniform(0, 6.28))
        if k:
            o.location = (r.uniform(-1, 1) * width, r.uniform(-1, 1) * width * 0.7, 0)
        o.rotation_euler = (0, 0, 0 if n == 1 else r.uniform(0, 3.14))
        o.visible_shadow = False
        parts.append(o)
    g = KP.group(name, parts)
    g.location = loc
    return g


# ---- scanned pieces ---------------------------------------------------------
def piece(tid, i, loc, rot_z=0.0, scale=1.0, tilt=(0.0, 0.0)):
    """One object out of a model file that lays several variants in a row."""
    if tid not in _PIECES:
        obs = sorted((o for o in KM.load(tid).objects if o.type == "MESH"), key=lambda o: o.name)
        cs = []
        for o in obs:
            c = bpy.data.collections.new("P_" + o.name)
            q = o.copy()
            q.parent = None
            q.matrix_world = o.matrix_world
            q.location = (0, 0, 0)
            c.objects.link(q)
            cs.append(c)
        _PIECES[tid] = cs
    cs = _PIECES[tid]
    e = bpy.data.objects.new("P_" + tid, None)
    e.instance_type, e.instance_collection = "COLLECTION", cs[i % len(cs)]
    C.link(e)
    e.location, e.rotation_euler, e.scale = loc, (tilt[0], tilt[1], rot_z), (scale,) * 3
    return e


def strew(tid, n, pick, salt=0, scale=(0.8, 1.3), z=lambda x, y: 0.0):
    """n random pieces of tid; pick(r) returns (x, y) or None to skip."""
    r = C.rng(salt)
    for _ in range(n):
        p = pick(r)
        if p:
            piece(tid, r.randrange(99) if hasattr(r, "randrange") else int(r.uniform(0, 99)),
                  (p[0], p[1], z(*p) - 0.01), r.uniform(0, 6.28), r.uniform(*scale))


def tree(loc, h=9.0, kind=0, rot=0.0):
    tid = ("island_tree_01", "island_tree_02", "tree_small_02", "island_tree_03")[kind % 4]
    return KM.place(tid, loc, rot, h / KM.size(tid).z)


def hedge(name, pts, h=1.3, w=0.9, salt=0, colour=(0.06, 0.12, 0.035)):
    """A cut hedge along pts: a twiggy dark core dressed in loose leaves."""
    fol = C.M("foliage", colour=tuple(c * 0.5 for c in colour))
    r = C.rng(salt)
    k = 0
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        for i in range(max(1, int(L / 0.8))):
            p = a.lerp(b, (i + 0.5) / max(1, int(L / 0.8)))
            hh = h * r.uniform(0.85, 1.12)
            o = C.box_mesh("%s_%d" % (name, k), (1.1, w, hh), (0, 0, hh / 2), fol)
            KP.displace(o, 0.22, 0.5, salt=salt + k, levels=3)
            o.location = (p.x, p.y, 0)
            o.rotation_euler = (0, 0, math.atan2((b - a).y, (b - a).x))
            k += 1
    sc.leafy(name + "_", per=2600, size=0.045, colour=colour, salt=salt)


# ---- cottage ----------------------------------------------------------------
def cottage(name, loc, rz=0.0, w=6.0, d=4.0, h=2.2, lit=False):
    """Same axes as N.cottage (door on the -Y face). Crooked oak frame with
    limewashed daub between, rubble footing, deep thatch to low eaves."""
    r = C.rng(sum(map(ord, name)))
    daub = C.M("plaster", scale=0.5, tint=r.choice([(0.80, 0.72, 0.58), (0.74, 0.68, 0.56), (0.82, 0.70, 0.52)]))
    wood, dark = C.M("oak", age="dark", scale=1.3), C.M("dark")
    stone = C.M("limestone", scale=0.25, val=0.7)
    rise = d * 0.62
    P = []

    def add(o, bev=0.0, dis=0.0):
        if bev:
            C.bevel(o, bev)
        if dis:
            KP.displace(o, dis, 0.5, salt=len(P) + r.randrange(999) if hasattr(r, "randrange") else len(P), levels=3)
        P.append(o)
        return o

    def beam(a, b, t=0.15, out=0.0):
        a, b = Vector(a), Vector(b)
        v = b - a
        o = C.box_mesh("%s_bm%d" % (name, len(P)), (t * r.uniform(0.85, 1.2), 0.12, v.length), (0, 0, v.length / 2), wood)
        C.bevel(o, 0.015)
        KP.displace(o, 0.03, 0.6, salt=len(P), levels=3)
        o.location = a
        o.rotation_euler = (0, math.atan2(v.x, v.z), 0) if abs(v.y) < 1e-4 else (-math.atan2(v.y, v.z), 0, 0)
        P.append(o)

    add(C.box_mesh(name + "_foot", (w + 0.12, d + 0.12, 0.35), (0, 0, 0.17), stone), 0.03, 0.05)
    # walls, left open where the door and windows are
    dx0, dx1 = -w * 0.28 - 0.48, -w * 0.28 + 0.48
    wins = [(w * 0.08, w * 0.08 + 0.62), (w * 0.31, w * 0.31 + 0.62)]
    yf = -d / 2
    xs = [-w / 2, dx0, dx1, wins[0][0], wins[0][1], wins[1][0], wins[1][1], w / 2]
    for k in (0, 2, 4, 6):
        add(C.box_mesh("%s_f%d" % (name, k), (xs[k + 1] - xs[k], 0.2, h), ((xs[k] + xs[k + 1]) / 2, yf + 0.1, h / 2), daub))
    add(C.box_mesh(name + "_over", (dx1 - dx0, 0.2, h - 1.75), ((dx0 + dx1) / 2, yf + 0.1, (h + 1.75) / 2), daub))
    for a, b in wins:
        add(C.box_mesh("%s_sl%d" % (name, len(P)), (b - a, 0.2, 1.0), ((a + b) / 2, yf + 0.1, 0.5), daub))
        add(C.box_mesh("%s_hd%d" % (name, len(P)), (b - a, 0.2, h - 1.6), ((a + b) / 2, yf + 0.1, (h + 1.6) / 2), daub))
    add(C.box_mesh(name + "_bk", (w, 0.2, h), (0, d / 2 - 0.1, h / 2), daub))
    for s in (-1, 1):
        add(C.box_mesh("%s_s%d" % (name, s), (0.2, d, h), (s * (w / 2 - 0.1), 0, h / 2), daub))
        g = [(s * w / 2, -d / 2, h), (s * w / 2, d / 2, h), (s * w / 2, 0, h + rise)]
        add(C.mesh_object("%s_g%d" % (name, s), g, [(0, 1, 2) if s > 0 else (2, 1, 0)], daub))
    inner = sc.glow_mat((1.0, 0.33, 0.07), 0.35) if lit else dark
    add(C.box_mesh(name + "_in", (w - 0.5, 0.02, h - 0.1), (0, yf + 0.5, h / 2), inner if lit else dark))
    # frame
    yo = yf - 0.03
    for x in (-w / 2 + 0.08, dx0 - 0.07, dx1 + 0.07, w * 0.02, wins[0][1] + 0.07, w / 2 - 0.08):
        beam((x + r.uniform(-0.03, 0.03), yo, 0.3), (x + r.uniform(-0.04, 0.04), yo, h))
    for z in (0.36, h - 0.05):
        beam((-w / 2, yo, z), (w / 2, yo, z + r.uniform(-0.03, 0.03)), 0.17)
    beam((dx1 + 0.1, yo, 1.2), (w / 2, yo, 1.2 - 0.3), 0.11) if False else None
    beam((-w / 2 + 0.1, yo, 1.35), (dx0 - 0.1, yo, h - 0.1), 0.12)
    for a, b in wins:
        beam((a - 0.1, yo, 0.97), (b + 0.1, yo, 0.97), 0.11)
        beam((a - 0.1, yo, 1.64), (b + 0.1, yo, 1.64), 0.11)
        sh = sc.rough_boards("%s_sh%d" % (name, len(P)), b - a, 0.62, 0.03, salt=len(P), straps=0)
        ajar = lit and a == wins[0][0]
        sh.location, sh.rotation_euler = (a, yf + 0.02, 1.0), (0, 0, math.radians(-115 if ajar else r.uniform(-9, -2)))
        P.append(sh)
    for s in (-1, 1):
        x = s * (w / 2 + 0.03)
        for y in (-d / 2 + 0.08, 0, d / 2 - 0.08):
            beam((x, y, 0.3), (x, y, h + (rise * 0.95 if y == 0 else 0)))
        for z in (0.36, h):
            beam((x, -d / 2, z), (x, d / 2 + 0.001, z + 0.0005), 0.16)
    door = sc.rough_boards(name + "_door", dx1 - dx0, 1.74, 0.045, salt=len(P) + 7, straps=2)
    door.location = (dx0, yf + 0.09, 0.0)
    P.append(door)
    # thatch: one thick rounded skin over the ridge, shaggy at the eaves
    nx, ny = 70, 60
    ov, ev, th = 0.38, 0.55, 0.36
    u = np.linspace(-1, 1, ny)
    half = d / 2 + ev
    sl = rise / (d / 2)
    sag = r.uniform(0.06, 0.14)
    rows = []
    rr = np.random.default_rng(sum(map(ord, name)))
    for xx in np.linspace(-1, 1, nx):
        X = xx * (w / 2 + ov)
        Y = u * half
        Z = h + rise + 0.1 - np.sqrt((Y * sl) ** 2 + 0.05) + 0.22 - sag * (1 - xx * xx)
        Z = Z + 0.05 * np.sin(X * 1.7 + u * 3) + rr.normal(0, 0.012, ny)
        Z[[0, -1]] += rr.normal(0, 0.035, 2)
        rows.append(np.stack([np.full(ny, X + rr.normal(0, 0.015)), Y, Z], -1))
    V = np.concatenate(rows)
    F = np.array([(i * ny + j, (i + 1) * ny + j, (i + 1) * ny + j + 1, i * ny + j + 1) for i in range(nx - 1) for j in range(ny - 1)])
    roof = sc.mesh_np(name + "_thatch", V, F, C.M("thatch", scale=0.45))
    uv = roof.data.uv_layers.new(name="UVMap")
    li = np.zeros(len(roof.data.loops), dtype=np.int32)
    roof.data.loops.foreach_get("vertex_index", li)
    run = np.abs(V[:, 1]) * math.hypot(1, sl)
    uv.data.foreach_set("uv", np.stack([V[li, 0], run[li]], -1).astype(np.float32).ravel())
    so = roof.modifiers.new("thick", "SOLIDIFY")
    so.thickness, so.offset = th, -1.0
    P.append(roof)
    # loose reed ends at the eaves and a laced ridge roll
    ends, rng = [], np.random.default_rng(len(P))
    for s in (-1, 1):
        for x in rng.uniform(-w / 2 - ov, w / 2 + ov, 900):
            y0 = s * (half - 0.05)
            z0 = h + rise + 0.32 - math.sqrt((half * sl) ** 2 + 0.05) - rng.uniform(0.0, th)
            ends.append([(x, y0, z0), (x + rng.normal(0, 0.02), y0 + s * rng.uniform(0.05, 0.14), z0 - rng.uniform(0.04, 0.13))])
    P.append(KD.strands(name + "_reed", ends, 0.004, C.M("straw", colour=(0.42, 0.34, 0.19))))
    zr = h + rise + 0.12
    P.append(KP.wire(name + "_ridge", [(x, 0, zr - sag * (1 - (x / (w / 2 + ov)) ** 2)) for x in np.linspace(-w / 2 - ov, w / 2 + ov, 12)], 0.13,
                     C.M("thatch", scale=0.45)))
    g = KP.group(name, P)
    g.location = (loc[0], loc[1], 0)
    g.rotation_euler = (0, 0, rz)
    return g


# ---- saddle -----------------------------------------------------------------
def saddle(name="Saddle", salt=0, stirrups=True):
    """A medieval war-style riding saddle, seat along +X on a rail at z = 0:
    upright curved pommel and cantle boards, dished padded seat, broad
    skirts, girth, stirrup leathers with iron stirrups."""
    lea = C.M("worn_leather", tint=(0.34, 0.17, 0.07))
    dk = C.M("worn_leather", tint=(0.20, 0.10, 0.045))
    iron = C.M("iron", kind="forged")
    P = []

    def arch(x, y0):                                    # back of the horse at x
        return 0.05 - 0.55 * max(0.0, abs(y0) - 0.07) ** 1.15 * 1.9

    def seat(x, y):
        t = x / 0.24
        return (x, y, 0.075 + 0.06 * t * t + 0.5 * (arch(x, y) - 0.05) + 0.02 * math.cos(y * 12))
    P.append(KP.sheet(name + "_seat", 0.46, 0.30, 24, 24, lea, seat, thick=0.045))

    def skirt(x, y):
        a = abs(y)
        s = math.copysign(1, y)
        drop = max(0.0, a - 0.08)
        wid = 1.0 - 0.35 * (drop / 0.42) ** 2
        return (x * wid, s * (min(a, 0.08) + drop * 0.42), 0.045 - drop * 0.9)
    P.append(KP.sheet(name + "_skirt", 0.56, 1.0, 20, 44, dk, skirt, thick=0.008))
    for x, hh, ww, lean in ((0.235, 0.20, 0.17, 0.30), (-0.245, 0.25, 0.21, -0.38)):
        n, vs = 18, []
        for side in (-0.016, 0.016):
            for k in range(n + 1):
                a = math.pi * k / n
                yy, zz = ww * math.cos(a), hh * math.sin(a) ** 0.7
                vs.append((x + side + lean * zz + (0.06 if x < 0 else -0.04) * (yy / ww) ** 2, yy, 0.02 + zz - 0.10 * (abs(yy) / ww) ** 2))
        m = n + 1
        f = [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(k, m + k, m + k + 1, k + 1) for k in range(n)] + [(0, n, 2 * n + 1, m)]
        o = C.mesh_object("%s_bow%d" % (name, int(x * 100)), vs, f, lea)
        C.bevel(o, 0.009, 3)
        P.append(o)
        P.append(KP.wire("%s_roll%d" % (name, int(x * 100)), [((vs[k][0] + vs[m + k][0]) / 2, vs[k][1], vs[k][2]) for k in range(1, n)], 0.013, dk))
    for s in (-1, 1):
        P.append(KP.strip("%s_girth%d" % (name, s), [(-0.05, s * 0.2, -0.16), (-0.05, s * 0.25, -0.38), (-0.06, s * 0.2, -0.62)], 0.055, 0.006, lea, up=(1, 0, 0)))
        if stirrups:
            P += stirrup("%s_st%d" % (name, s), s)
    return KP.group(name, P)


def stirrup(name, s, drop=0.50, holes=0, tail=0.0):
    """One stirrup leather and iron on side s of a saddle() at the origin.
    holes punches a row in the leather; tail leaves that much spare strap
    hanging free beside it."""
    lea = C.M("worn_leather", tint=(0.36, 0.18, 0.075))
    iron = C.M("iron", kind="forged")
    y = s * 0.262
    top = [(0.03, s * 0.13, 0.03), (0.03, s * 0.205, -0.13), (0.035, y, -0.26)]
    P = [KP.strip(name + "_lea", top + [(0.035, y, -drop)], 0.036, 0.005, lea, up=(1, 0, 0))]
    arc = [(0.035 + 0.062 * math.cos(a), y, -drop - 0.085 + 0.085 * math.sin(a)) for a in np.linspace(-0.15, math.pi + 0.15, 18)]
    P.append(KP.wire(name + "_iron", arc, 0.0065, iron))
    b = C.box_mesh(name + "_tread", (0.135, 0.04, 0.009), (0.035, y, -drop - 0.098), iron)
    C.bevel(b, 0.003)
    P.append(b)
    dk = C.M("dark", colour=(0.004, 0.003, 0.002))

    def dot(x, yy, z):
        h = C.lathe("%s_h%d" % (name, len(P)), [(0, 0), (0.0042, 0), (0.0042, 0.0012), (0, 0.0012)], 12, dk)
        h.rotation_euler = (math.pi / 2, 0, 0)
        h.location = (x, yy + (0.0006 if s < 0 else 0), z)
        P.append(h)
    if tail:
        tp = [(0.085, y + s * 0.004, -0.16), (0.092, y + s * 0.012, -0.28), (0.105, y + s * 0.02, -0.16 - tail * 0.7), (0.125, y + s * 0.03, -0.16 - tail)]
        P.append(KP.strip(name + "_tail", tp, 0.034, 0.004, lea, up=(1, 0, 0.12)))
        bk = KP.buckle(name + "_bk", w=0.05, h=0.04, r=0.0035, mat="iron")
        bk.location = (0.06, y + s * 0.008, -0.165)
        P.append(bk)
        q = KP.catmull([Vector(v) for v in tp], 6)
        for k in range(3, len(q) - 2, 2):
            dot(q[k].x, q[k].y + s * 0.0035, q[k].z)
    for k in range(holes):
        dot(0.035, y + s * 0.0035, -0.27 - k * 0.028)
    return P


# ---- horse leg --------------------------------------------------------------
def horse_leg(name, path, coat="bay", hoof_dir=(0.5, 0, -0.86), feather=True, white=False):
    """The lower foreleg of a horse, close enough to look at: loft of rings
    down path = [(x, z, rx, ry)], then a horn hoof along hoof_dir. Lies in
    the X-Z plane, toe toward +X."""
    S = 28
    t = np.linspace(0, 1, len(path))
    P = np.array(path, float)
    tt = np.linspace(0, 1, 60)
    Q = np.stack([np.interp(tt, t, P[:, k]) for k in range(4)], -1)
    for _ in range(2):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    d = np.gradient(Q[:, :2], axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.stack([-d[:, 1], d[:, 0]], -1)
    th = np.arange(S) / S * 2 * np.pi
    V = np.zeros((60, S, 3))
    c, si = np.cos(th), np.sin(th)
    # a ridge down the back for the tendon
    back = 1 + 0.16 * np.exp(-((th - np.pi) / 0.5) ** 2)
    V[..., 0] = Q[:, None, 0] + n[:, None, 0] * Q[:, None, 2] * c * back
    V[..., 2] = Q[:, None, 1] + n[:, None, 1] * Q[:, None, 2] * c * back
    V[..., 1] = Q[:, None, 3] * si
    F = [(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(59) for i in range(S)]
    parts = [sc.mesh_np(name + "_leg", V.reshape(-1, 3), np.array(F), C.M("horse", coat=coat))]
    # hoof: slanted truncated cone, flat sole
    e = Vector((Q[-1, 0], 0, Q[-1, 1]))
    ax = Vector(hoof_dir).normalized()
    fwd = Vector((-ax.z, 0, ax.x))
    rings, m = [], 32
    for u, r0, sh in ((-0.012, 0.047, 0.0), (0.0, 0.052, 0.002), (0.03, 0.056, 0.008), (0.065, 0.063, 0.02), (0.078, 0.064, 0.024), (0.08, 0.058, 0.023)):
        for k in range(m):
            a = 2 * math.pi * k / m
            fx = math.cos(a)
            r1 = r0 * (1.0 if fx > -0.6 else 1.0 - 0.18 * (-fx - 0.6) / 0.4)
            rings.append(tuple(e + ax * u + fwd * (r1 * fx * 1.12 + sh) + Vector((0, r1 * math.sin(a), 0))))
    nr = len(rings) // m
    f = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(nr - 1) for i in range(m)]
    hf = C.mesh_object(name + "_hoof", rings, f + [tuple(range((nr - 1) * m, nr * m))], C.M("bark", colour=(0.085, 0.068, 0.052)), True)
    C.bevel(hf, 0.002)
    parts.append(hf)
    # short hair along the coronet and a little feather behind the fetlock
    r = np.random.default_rng(sum(map(ord, name)))
    hair = []
    for k in range(900):
        a = r.uniform(0, 2 * np.pi)
        p = e + fwd * (0.050 * math.cos(a) * 1.12) + Vector((0, 0.050 * math.sin(a), 0)) + ax * r.uniform(-0.02, 0.0)
        o = (fwd * math.cos(a) + Vector((0, math.sin(a), 0))) * 0.006
        hair.append([tuple(p), tuple(p + ax * r.uniform(0.010, 0.022) + o)])
    if feather:
        j = int(np.argmax(Q[30:, 2])) + 30
        b = Vector((Q[j, 0], 0, Q[j, 1])) - Vector((n[j, 0], 0, n[j, 1])) * Q[j, 2]
        dn = Vector((d[j, 0], 0, d[j, 1]))
        for k in range(500):
            p = b + Vector((0, r.normal(0, 0.014), 0)) + dn * r.uniform(-0.02, 0.025)
            q = p + dn * r.uniform(0.025, 0.055) - Vector((n[j, 0], 0, n[j, 1])) * r.uniform(0.004, 0.02)
            hair.append([tuple(p), tuple((p + q) / 2 - Vector((n[j, 0], 0, n[j, 1])) * 0.004), tuple(q)])
    parts.append(KD.strands(name + "_hair", hair, 0.0006, C.M("horsehair", coat=coat)))
    return KP.group(name, parts)


# ---- wide ground and woods --------------------------------------------------
def woods(x0, x1, y0, y1, n, h=(8, 13), salt=0, z=0.0):
    """A belt of scanned trees; far ones cost nothing (instances)."""
    r = C.rng(salt)
    for k in range(n):
        tree((r.uniform(x0, x1), r.uniform(y0, y1), z - 0.1), r.uniform(*h), k % 4, r.uniform(0, 6.28))


def verge(region, n, salt=0, flowers=0.0, avoid=None, scale=(0.9, 1.6)):
    """Grass tufts, with a share of real wild flowers, over (x0,x1,y0,y1)."""
    r = C.rng(salt)
    x0, x1, y0, y1 = region
    for k in range(n):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        if avoid and avoid(x, y):
            continue
        u = r.uniform(0, 1)
        tid = "dandelion_01" if u < flowers * 0.5 else ("celandine_01" if u < flowers else ("grass_medium_02" if u < 0.6 else "grass_medium_01"))
        piece(tid, int(r.uniform(0, 99)), (x, y, -0.01), r.uniform(0, 6.28), r.uniform(*scale))


# ---- sleeping dog, loose grain, tree stump ----------------------------------
def dog(name, loc, rz=0.0, colour=(0.16, 0.10, 0.055), scale=1.15):
    """A village dog curled asleep, nose to tail: overlapping masses fused
    into one skin, with a short rough coat."""
    bits = [((0.00, 0.02, 0.13), (0.27, 0.17, 0.13), 10), ((-0.17, -0.02, 0.13), (0.14, 0.15, 0.13), 0), ((0.17, 0.0, 0.14), (0.13, 0.14, 0.13), 0),
            ((0.22, -0.13, 0.10), (0.085, 0.10, 0.075), 0), ((0.13, -0.21, 0.085), (0.085, 0.066, 0.062), 12), ((0.045, -0.225, 0.066), (0.055, 0.033, 0.030), 8),
            ((-0.13, -0.15, 0.05), (0.13, 0.045, 0.04), -10), ((0.07, -0.13, 0.035), (0.16, 0.035, 0.03), 6), ((-0.02, -0.20, 0.028), (0.07, 0.028, 0.024), 0)]
    bm = None
    objs = []
    for k, (c, r, a) in enumerate(bits):
        o = C.lathe("%s_m%d" % (name, k), [(math.sin(t), -math.cos(t)) for t in np.linspace(0, math.pi, 14)], 20, None, True)
        o.scale, o.location, o.rotation_euler = r, c, (0, 0, math.radians(a))
        objs.append(o)
    tail = KP.wire(name + "_tail", [(-0.28, -0.05, 0.07), (-0.27, -0.16, 0.045), (-0.17, -0.245, 0.035), (-0.05, -0.275, 0.03)], 0.026, C.M("bark"), taper=[1.2, 1.1, 0.9, 0.5])
    ears = []
    for s in (-1, 1):
        e = C.lathe("%s_ear%d" % (name, s), [(math.sin(t), -math.cos(t)) for t in np.linspace(0, math.pi, 10)], 12, None, True)
        e.scale, e.location, e.rotation_euler = (0.042, 0.012, 0.03), (0.165, -0.21 + s * 0.052, 0.115), (math.radians(s * 35), 0, math.radians(30))
        ears.append(e)
    allo = objs + [tail] + ears
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in allo:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    b = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    b.name = name
    C.add_mod(b, "REMESH", mode="VOXEL", voxel_size=0.008, use_smooth_shade=True)
    C.add_mod(b, "SMOOTH", factor=0.5, iterations=6)
    C.apply_all(b)
    b.data.materials.clear()
    b.data.materials.append(C.M("wool", colour=colour))
    r = np.random.default_rng(sum(map(ord, name)))
    me = b.data
    n = len(me.vertices)
    co, no = np.zeros(n * 3), np.zeros(n * 3)
    me.vertices.foreach_get("co", co)
    me.vertices.foreach_get("normal", no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    pick = r.integers(0, n, 16000)
    flow = np.cross(no[pick], [0, 0, 1.0]) * 0.8 + np.array([0, 0, -0.35])
    d = no[pick] * 0.35 + flow + r.normal(0, 0.22, (len(pick), 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    L = r.uniform(0.010, 0.022, len(pick))[:, None]
    P = [[tuple(a), tuple(c)] for a, c in zip(co[pick], co[pick] + d * L)]
    fur = KD.strands(name + "_fur", P, 0.0007, C.M("wool", colour=tuple(c * 1.25 for c in colour)))
    g = KP.group(name + "G", [b, fur])
    g.location, g.rotation_euler, g.scale = loc, (0, 0, rz), (scale,) * 3
    return g


def grain(name, pts, size=0.0033, colour=(0.46, 0.30, 0.12), salt=0):
    """Real kernels: pts is an (n, 3) array of resting places."""
    r = np.random.default_rng(salt)
    pts = np.asarray(pts, float)
    S, R = 7, 5
    u = np.linspace(0, math.pi, R)
    th = np.arange(S) / S * 2 * np.pi
    base = np.stack([np.repeat(-np.cos(u), S) * size * 1.9, (np.sin(u)[:, None] * np.cos(th)).ravel() * size, (np.sin(u)[:, None] * np.sin(th)).ravel() * size * 0.9], -1)
    q = np.array([(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(R - 1) for i in range(S)])
    n = len(pts)
    a, t = r.uniform(0, 2 * np.pi, n), r.normal(0, 0.25, n)
    ca, sa, ct, st = np.cos(a), np.sin(a), np.cos(t), np.sin(t)
    k = r.uniform(0.8, 1.2, n)[:, None]
    x = base[None, :, 0] * ct[:, None] - base[None, :, 2] * st[:, None]
    z = base[None, :, 0] * st[:, None] + base[None, :, 2] * ct[:, None]
    y = np.broadcast_to(base[None, :, 1], x.shape)
    V = np.stack([(x * ca[:, None] - y * sa[:, None]) * k + pts[:, None, 0], (x * sa[:, None] + y * ca[:, None]) * k + pts[:, None, 1], z * k + pts[:, None, 2] + size * 0.7], -1)
    F = (q[None] + (np.arange(n) * R * S)[:, None, None]).reshape(-1, 4)
    return sc.mesh_np(name, V.reshape(-1, 3), F, C.M("straw", colour=colour, var=0.35))


def stump(name, R=0.36, H=0.55, salt=0):
    """An old sawn oak stump: ridged bark, spreading root flare, a grey cut
    face with growth rings and a drying split. Centre at the origin."""
    rng = np.random.default_rng(salt)
    S, T = 260, 60
    th = np.arange(S) / S * 2 * np.pi
    t = np.linspace(0, 1, T)
    lob = sum(a * np.cos(k * th + p) for k, a, p in ((2, .05, 1.0), (3, .05, 2.2), (5, .035, .4), (7, .02, 4.0)))
    ridge = 0.032 * (np.abs(np.sin(th * 17 + 1.5 * np.sin(th * 5))) ** 0.6 - 0.6)
    V = np.zeros((T, S, 3))
    for j in range(T):
        f = 0.42 * np.exp(-t[j] * 6.5) * (1 + 1.6 * lob / 0.1 * 0.35)
        wob = 0.35 * np.sin(t[j] * 9 + th * 3)
        r = R * (1 + lob * (1.1 - t[j] * 0.5) + f + ridge * (1 + 0.5 * np.sin(t[j] * 23 + th * 11 + wob)))
        V[j] = np.stack([r * np.cos(th), r * np.sin(th), np.full(S, t[j] * H)], -1)
    V[..., :2] += rng.normal(0, 0.0012, V[..., :2].shape)
    F = [(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(T - 1) for i in range(S)]
    side = sc.mesh_np(name + "_side", V.reshape(-1, 3), np.array(F), C._tex_mat("stump_bark", "bark_brown_02", 1.7, (0.80, 0.74, 0.68), 0.7, 0.62, 1.6))
    # cut face as concentric rings, a wedge opened by the split
    Q = 50
    top = V[-1]
    W = np.zeros((Q, S, 3))
    for j in range(Q):
        u = 0.004 + 0.996 * j / (Q - 1)
        W[j] = top * np.array([u, u, 1.0])
        W[j, :, 2] += 0.0016 * math.sin(j * 2.1) + 0.003 * np.sin(th * 3 + j * 0.05) - 0.004 * u ** 8
        ang = np.abs(((th - 0.7 + np.pi) % (2 * np.pi)) - np.pi)
        W[j, :, 2] -= 0.035 * u * np.exp(-(ang * (0.15 + u) / 0.028) ** 2)
    G = [(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(Q - 1) for i in range(S)]
    m = C._NB("stump_top")
    vec = m.coords(1.0)
    nt = m.m.node_tree
    ln = nt.nodes.new("ShaderNodeVectorMath")
    ln.operation = "LENGTH"
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1, 1.12, 0)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], ln.inputs[0])
    nz = m.noise(vec, 7.0, 5, 0.6)
    ma = nt.nodes.new("ShaderNodeMath")
    ma.operation = "MULTIPLY_ADD"
    ma.inputs[1].default_value = 420.0
    nt.links.new(ln.outputs["Value"], ma.inputs[0])
    mb = nt.nodes.new("ShaderNodeMath")
    mb.operation = "MULTIPLY"
    mb.inputs[1].default_value = 9.0
    nt.links.new(nz.outputs["Fac"], mb.inputs[0])
    nt.links.new(mb.outputs[0], ma.inputs[2])
    sn = nt.nodes.new("ShaderNodeMath")
    sn.operation = "SINE"
    nt.links.new(ma.outputs[0], sn.inputs[0])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -1.0
    nt.links.new(sn.outputs[0], mr.inputs["Value"])
    c = m.ramp(mr.outputs["Result"], (0.07, 0.050, 0.032), (0.20, 0.15, 0.10), 0.1, 0.8)
    c2 = m.ramp(nz.outputs["Fac"], (0.45, 0.45, 0.48), (1.15, 1.1, 1.0), 0.3, 0.7)
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    nt.links.new(c.outputs[0], mx.inputs[6])
    nt.links.new(c2.outputs[0], mx.inputs[7])
    m.link(mx.outputs[2], m.bsdf.inputs["Base Color"])
    m.set(Roughness=0.85)
    face = sc.mesh_np(name + "_face", W.reshape(-1, 3), np.array(G), m.m)
    return KP.group(name, [side, face])
