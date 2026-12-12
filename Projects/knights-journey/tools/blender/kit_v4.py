"""Batch 5 helpers for G2, G6, G7, G8, G10, H1 and H3: through-stone walls
with openings and arches, paving, wheels, a handcart, a wheelbarrow, hay
trusses, a twig broom, a turned mug, ring mail on any surface, a tool ring,
a hung cloak, a wooden chess knight."""
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_props as KP
import kit_v3 as V3
import sc


def boxes(name, items, mat, fn=None):
    """Plain boxes [(centre, half)] in one mesh, through fn."""
    u = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
    q = np.array([(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    V = np.concatenate([u * np.array(h, float) + np.array(c, float) for c, h in items])
    F = np.concatenate([q + 8 * i for i in range(len(items))])
    return sc.mesh_np(name, fn(V) if fn else V, F, mat)


def wall(name, fn, u0, u1, z0, z1, holes=(), mat=None, mortar=(0.11, 0.10, 0.09), depth=0.4, salt=0, **kw):
    """A wall of through-stones, so every opening has stone reveals, with
    mortar standing a little behind the faces. fn as from V3.plane_fn."""
    V3.blocks(name, V3.lay(u0, u1, z0, z1, holes, depth=depth, salt=salt, **kw), mat or V3.rock(), fn, salt=salt + 1)
    us = sorted({u0, u1} | {x for h in holes for x in (h[0], h[2]) if u0 < x < u1})
    zs = sorted({z0, z1} | {x for h in holes for x in (h[1], h[3]) if z0 < x < z1})
    it = []
    for a, b in zip(us, us[1:]):
        for c, d in zip(zs, zs[1:]):
            m = ((a + b) / 2, (c + d) / 2)
            if any(h[0] < m[0] < h[2] and h[1] < m[1] < h[3] for h in holes):
                continue
            e = [0.02 if any(abs(x - h[i]) < 1e-6 and h[1] < m[1] < h[3] for h in holes) else -0.001 for x, i in ((a, 2), (b, 0))]
            g = [0.02 if any(abs(x - h[i]) < 1e-6 and h[0] < m[0] < h[2] for h in holes) else -0.001 for x, i in ((c, 3), (d, 1))]
            A, B, Z, D = a + e[0], b - e[1], c + g[0], d - g[1]
            it.append((((A + B) / 2, depth / 2, (Z + D) / 2), ((B - A) / 2, depth / 2 - 0.018, (D - Z) / 2)))
    return boxes(name + "_mortar", it, C.M("mortar", colour=mortar), fn)


def arch(name, fn, uc, zs, R, thick=0.26, depth=0.44, n=11, mat=None, salt=0, proud=0.02):
    """Voussoirs of a round arch, springing at height zs, centred at uc."""
    w = math.pi * R / n

    def bend(P):
        a, r = P[:, 0] / R, R + P[:, 2] * 1.0
        # widen each stone with the radius, so the joints stay even
        return fn(np.stack([uc - r * np.cos(a), P[:, 1], zs + r * np.sin(a)], -1))
    it = [(((k + 0.5) * w, depth / 2 - proud, thick / 2), (w / 2 - 0.004, depth / 2, thick / 2)) for k in range(n)]
    return V3.blocks(name, it, mat or V3.rock(val=1.1, vary=0.25), bend, salt=salt, r=0.012)


def paving(name, x0, x1, y0, y1, mat=None, salt=0, row=(0.36, 0.52), run=(0.42, 0.8)):
    V3.blocks(name, [((c[0], c[2], -0.045 + 0.003 * ((i * 7) % 3 - 1)), (h[0], h[2], 0.045)) for i, (c, h) in
                     enumerate(V3.lay(x0, x1, y0, y1, row=row, run=run, salt=salt))], mat or V3.rock(vary=0.25), salt=salt + 1, rough=0.004, r=0.012)
    C.box_mesh(name + "_bed", (x1 - x0, y1 - y0, 0.05), ((x0 + x1) / 2, (y0 + y1) / 2, -0.035), C.M("mortar", colour=(0.14, 0.13, 0.11)))


def wheel(name, R=0.34, n=8, t=0.05):
    """A spoked cart wheel in the XZ plane, hub at the origin."""
    oak, fe = C.M("oak", age="worn", scale=1.5), C.M("iron", kind="forged")
    p = [C.lathe(name + "_rim", [(R - 0.055, -t / 2), (R, -t / 2), (R, t / 2), (R - 0.055, t / 2), (R - 0.055, -t / 2)], 48, oak, False),
         C.lathe(name + "_tyre", [(R, -t / 2), (R + 0.008, -t / 2), (R + 0.008, t / 2), (R, t / 2)], 48, fe, False),
         C.lathe(name + "_hub", [(0, -0.08), (0.04, -0.08), (0.06, 0), (0.04, 0.08), (0, 0.08)], 20, oak, True)]
    for k in range(n):
        a = 2 * math.pi * k / n
        p.append(KP.wire("%s_sp%d" % (name, k), [(0.04 * math.cos(a), 0.04 * math.sin(a), 0), ((R - 0.04) * math.cos(a), (R - 0.04) * math.sin(a), 0)], 0.016, oak, smooth=False))
    g = KP.group(name, p)
    g.rotation_euler = (math.pi / 2, 0, 0)
    return g


def _beam(name, a, b, w, mat):
    o = KP.wire(name, [a, b], w, mat, smooth=False, bevel_res=2)
    return o


def handcart(name="Handcart", L=1.15, W=0.66, R=0.36):
    """A two-wheeled handcart along X, handles toward +X, standing on its
    prop legs. Wheels touch z = 0 at x = 0."""
    oak = C.M("oak", age="worn", scale=1.4)
    z = R + 0.06
    p = []
    for k in range(5):
        b = C.box_mesh("%s_bed%d" % (name, k), (L, W / 5 - 0.008, 0.028), (0.08, -W / 2 + (k + 0.5) * W / 5, z), oak)
        C.bevel(b, 0.004)
        p.append(b)
    for s in (-1, 1):
        for j in range(2):
            b = C.box_mesh("%s_side%d%d" % (name, s, j), (L, 0.024, 0.115), (0.08, s * W / 2, z + 0.09 + j * 0.125), oak)
            C.bevel(b, 0.004)
            p.append(b)
        for x in (-0.42, 0.08, 0.58):
            p.append(C.box_mesh("%s_stake%d_%d" % (name, s, int(x * 100)), (0.04, 0.035, 0.34), (x, s * (W / 2 + 0.026), z + 0.13), oak))
        p.append(_beam("%s_shaft%d" % (name, s), (-0.5, s * (W / 2 - 0.05), z - 0.035), (1.28, s * (W / 2 - 0.05), z + 0.03), 0.026, oak))
        p.append(_beam("%s_leg%d" % (name, s), (0.60, s * (W / 2 - 0.05), z), (0.66, s * (W / 2 - 0.05), 0.0), 0.022, oak))
        w = wheel("%s_wh%d" % (name, s), R)
        w.location = (0, s * (W / 2 + 0.10), R + 0.008)
        p.append(w)
    for j in range(2):
        p.append(C.box_mesh("%s_front%d" % (name, j), (0.024, W, 0.115), (-0.48, 0, z + 0.09 + j * 0.125), oak))
    p.append(_beam(name + "_axle", (0, -W / 2 - 0.15, R), (0, W / 2 + 0.15, R), 0.022, oak))
    p.append(_beam(name + "_grip", (1.24, -W / 2 + 0.02, z + 0.028), (1.24, W / 2 - 0.02, z + 0.028), 0.018, oak))
    return KP.group(name, p)


def barrow(name="Barrow"):
    """A plank wheelbarrow, its one wheel at -X, handles at +X."""
    oak = C.M("oak", age="worn", scale=1.4)
    R, p = 0.21, []
    for s in (-1, 1):
        p.append(_beam("%s_shaft%d" % (name, s), (-0.72, s * 0.13, R), (0.95, s * 0.29, 0.50), 0.026, oak))
        p.append(_beam("%s_leg%d" % (name, s), (0.36, s * 0.25, 0.40), (0.42, s * 0.27, 0.0), 0.024, oak))
        b = C.box_mesh("%s_side%d" % (name, s), (0.84, 0.024, 0.26), (0, 0, 0), oak)
        b.location = (0.02, s * 0.29, 0.50)
        b.rotation_euler = (math.radians(-16 * s), math.radians(-9), 0)
        p.append(b)
    b = C.box_mesh(name + "_bed", (0.86, 0.52, 0.026), (0, 0, 0), oak)
    b.location = (0.02, 0, 0.375)
    b.rotation_euler = (0, math.radians(-9), 0)
    p.append(b)
    f = C.box_mesh(name + "_front", (0.026, 0.54, 0.28), (0, 0, 0), oak)
    f.location = (-0.42, 0, 0.44)
    f.rotation_euler = (0, math.radians(-14), 0)
    p.append(f)
    w = wheel(name + "_wh", R, n=6, t=0.045)
    w.location = (-0.68, 0, R + 0.008)
    p += [w, _beam(name + "_axle", (-0.68, -0.15, R), (-0.68, 0.15, R), 0.016, oak)]
    return KP.group(name, p)


def truss(name, size=(0.85, 0.45, 0.38), salt=0, n=2600):
    """A cut truss of hay bound with two hay-rope bands; base on z = 0."""
    x, y, z = size
    core = C.box_mesh(name + "_core", (x * 0.97, y * 0.95, z * 0.95), (0, 0, z / 2), C.M("mortar", colour=(0.34, 0.24, 0.10)))
    C.bevel(core, 0.06, 4)
    KP.displace(core, 0.03, 0.08, salt=salt, levels=3)
    r, paths = C.rng(salt), []
    for _ in range(n * 2):                               # stalks packed lengthwise over every face
        f, u, t = r.randint(0, 4), r.uniform(-1, 1), r.uniform(-1, 1)
        L, dv, b = r.uniform(0.05, 0.20), r.uniform(-0.05, 0.05), r.uniform(0.0, 0.014)
        if f < 2:
            o, d = Vector((u * x / 2, (1 if f else -1) * (y / 2 + b), z / 2 + t * z / 2)), Vector((L, 0, dv))
        elif f < 4:
            o, d = Vector((u * x / 2, t * y / 2, z + b)), Vector((L, dv, 0))
        else:
            o, d = Vector(((1 if u > 0 else -1) * x / 2, t * y / 2, r.uniform(0.02, 1) * z)), Vector(((1 if u > 0 else -1) * L * 0.25, dv * 0.6, dv * 0.5))
        paths.append([tuple(o - d / 2), tuple(o + Vector((0, 0, r.uniform(-0.004, 0.008)))), tuple(o + d / 2)])
    h = KD.strands(name + "_hay", paths, 0.0017, C.M("straw"), 0.0012)
    p = [core, h]
    for s in (-1, 1):
        q = [(s * x * 0.24, (y / 2 + 0.012) * cy, z / 2 + (z / 2 + 0.012) * cz) for cy, cz in
             ((-1, -0.7), (-1, 0.7), (-0.75, 1), (0.75, 1), (1, 0.7), (1, -0.7), (0.75, -1), (-0.75, -1))]
        p.append(KP.wire("%s_band%d" % (name, s), q, 0.009, C.M("rope"), cyclic=True))
    return KP.group(name, p)


def broom(name="Broom", L=1.35, salt=0):
    """A twig besom, head down on z = 0, shaft along +Z."""
    r = C.rng(salt)
    sh = KP.wire(name + "_shaft", [(0, 0, 0.30), (0.008, 0.004, 0.8), (0, 0, L)], 0.014, C.M("oak", age="worn", scale=2.0))
    paths = []
    for _ in range(420):
        a, q = r.uniform(0, 6.283), math.sqrt(r.uniform(0, 1))
        b = 0.085 * q * r.uniform(0.8, 1.15)
        paths.append([(0.026 * q * math.cos(a), 0.026 * q * math.sin(a), 0.50 - r.uniform(0, 0.04)), (0.030 * q * math.cos(a), 0.028 * q * math.sin(a), 0.36),
                      (0.65 * b * math.cos(a), 0.5 * b * math.sin(a), 0.15), (b * math.cos(a), 0.7 * b * math.sin(a), r.uniform(0.0, 0.05))])
    tw = KD.strands(name + "_twigs", paths, 0.0021, C.M("straw"), radius_tip=0.0009)
    p = [sh, tw]
    for z in (0.46, 0.40, 0.34):
        p.append(KP.wire("%s_tie%d" % (name, int(z * 100)), [(0.034 * math.cos(t / 14 * 6.283), 0.033 * math.sin(t / 14 * 6.283), z) for t in range(14)], 0.004, C.M("rope"), cyclic=True))
    return KP.group(name, p)


def mug(name="Mug", R=0.043, H=0.115, water=True, drops=0, salt=0):
    """A turned wooden mug with two withy bands and a bent handle toward
    +X; water near the brim; drops = beads of water on its side."""
    wd = C.M("oak", age="worn", scale=4.0)
    b = C.lathe(name + "_body", [(0, 0), (R * 0.98, 0), (R * 1.04, 0.006), (R * 0.98, H * 0.5), (R, H - 0.004), (R - 0.003, H), (R - 0.007, H - 0.003), (R - 0.009, 0.012), (0, 0.010)], 64, wd, True)
    p = [b]
    for z in (0.18, 0.80):
        rr = R * 1.015
        p.append(C.lathe("%s_band%d" % (name, int(z * 100)), [(rr - 0.002, H * z - 0.006), (rr + 0.0015, H * z - 0.005), (rr + 0.0015, H * z + 0.005), (rr - 0.002, H * z + 0.006)], 64,
                         C.M("oak", age="dark", scale=4.0), True))
    p.append(KP.strip(name + "_handle", KP.catmull([Vector(q) for q in ((R - 0.002, 0, H * 0.82), (R + 0.028, 0, H * 0.80), (R + 0.036, 0, H * 0.48), (R + 0.018, 0, H * 0.22), (R - 0.001, 0, H * 0.20))], 7), 0.017, 0.007, wd, up=(0, 1, 0)))
    if water:
        w = C.lathe(name + "_water", [(0, H * 0.88), (R - 0.0075, H * 0.88), (R - 0.0075, H * 0.80), (0, H * 0.80)], 48, C.M("water"), True)
        p.append(w)
    r = C.rng(salt)
    for k in range(drops):
        a, z = r.uniform(3.4, 6.0), r.uniform(0.05, 0.95) * H
        q = r.uniform(0.0010, 0.0026)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.0, location=((R + 0.0005) * math.cos(a), (R + 0.0005) * math.sin(a), z))
        o = bpy.context.object
        o.name = "%s_drop%d" % (name, k)
        o.scale = (q, q, q * r.uniform(1.0, 1.7))
        o.data.materials.append(C.M("water"))
        o.data.shade_smooth()
        p.append(o)
    return KP.group(name, p)


def ring_mail(name, place, inside, u0, u1, v0, v1, ring=0.0062, salt=0):
    """Mail, every ring modelled, over a surface place(u, v) -> (n, 3), with
    v running down it; inside(u, v) says where there is mail."""
    px, pz = ring * 1.46, ring * 1.12
    nu, nv = int((u1 - u0) / px), int((v1 - v0) / pz)
    jj, ii = np.meshgrid(np.arange(nu), np.arange(nv))
    u, v, row = (u0 + (jj + 0.5 * (ii % 2)) * px).ravel(), (v0 + ii * pz).ravel(), ii.ravel()
    k = inside(u, v)
    u, v, row = u[k], v[k], row[k]
    S, T, w, e = 10, 4, ring * 0.21, 0.003
    th, ph = np.arange(S) / S * 2 * np.pi, np.arange(T) / T * 2 * np.pi
    tx = ((ring + w * np.cos(ph))[None, :] * np.cos(th)[:, None]).ravel()
    tz = ((ring + w * np.cos(ph))[None, :] * np.sin(th)[:, None]).ravel()
    ty = np.tile(w * np.sin(ph), S)
    q = np.array([[s * T + t, ((s + 1) % S) * T + t, ((s + 1) % S) * T + (t + 1) % T, s * T + (t + 1) % T] for s in range(S) for t in range(T)])
    P = place(u, v)
    du, dv = place(u + e, v) - P, P - place(u, v + e)
    du /= np.maximum(np.linalg.norm(du, axis=1, keepdims=True), 1e-9)
    dv /= np.maximum(np.linalg.norm(dv, axis=1, keepdims=True), 1e-9)
    nrm = np.cross(du, dv)
    lean = np.where(row % 2 == 0, 0.62, -0.62) + np.random.default_rng(salt).normal(0, 0.07, len(u))
    up = dv * np.cos(lean)[:, None] + nrm * np.sin(lean)[:, None]
    nn = nrm * np.cos(lean)[:, None] - dv * np.sin(lean)[:, None]
    V = P[:, None, :] + du[:, None, :] * tx[None, :, None] + up[:, None, :] * tz[None, :, None] + nn[:, None, :] * ty[None, :, None]
    F = (q[None] + (np.arange(len(u)) * S * T)[:, None, None]).reshape(-1, 4)
    return sc.mesh_np(name, V.reshape(-1, 3), F, C.M("steel", kind="dull"))


def tool_ring(name="ToolRing", R=0.085):
    """A big iron ring hanging from the origin with a hammer, a pick, an awl
    and a hoof knife strung on it by leather loops. Front faces -Y."""
    fe, st = C.M("iron", kind="forged"), C.M("steel", kind="dull")
    ash = C.M("oak", age="worn", scale=3.0)
    th = C.M("tack", tint=(0.28, 0.15, 0.07))
    p = [KP.wire(name + "_ring", [(R * math.sin(a), 0, -R + R * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 40)[:-1]], 0.0055, fe, cyclic=True)]
    for k, (kind, a, L) in enumerate((("hammer", -52, 0.25), ("pick", -18, 0.29), ("awl", 16, 0.12), ("knife", 48, 0.13))):
        a_ = math.radians(a)
        top = Vector((R * math.sin(a_), 0, -R - R * math.cos(a_)))
        q = []
        q.append(KP.wire("%s_loop%d" % (name, k), [(0.010 * math.cos(t), 0.004, 0.002 + 0.020 * math.sin(t)) for t in np.linspace(0, 6.283, 13)[:-1]], 0.0022, th, cyclic=True))
        hd = C.lathe("%s_haft%d" % (name, k), [(0, -0.015), (0.010, -0.018), (0.012, -L * 0.4), (0.010, -L), (0, -L)], 18, ash, True)
        q.append(hd)
        if kind == "hammer":
            b = C.box_mesh(name + "_ham", (0.105, 0.030, 0.030), (0.004, 0, -L + 0.004), st)
            C.bevel(b, 0.005)
            q.append(b)
        elif kind == "pick":
            q.append(KP.wire(name + "_pick", [(-0.085, 0, -L - 0.022), (-0.04, 0, -L + 0.002), (0, 0, -L + 0.008), (0.045, 0, -L + 0.002), (0.085, 0, -L - 0.024)], 0.010, st, taper=[0.15, 0.8, 1.2, 0.8, 0.25]))
        elif kind == "awl":
            q.append(KP.wire(name + "_awl", [(0, 0, -L + 0.01), (0, 0, -L - 0.085)], 0.0045, st, taper=[1.0, 0.15]))
        else:
            q.append(KP.strip(name + "_knife", KP.catmull([Vector(x) for x in ((0, 0, -L + 0.01), (0.002, 0, -L - 0.05), (0.012, 0, -L - 0.085), (0.034, 0, -L - 0.092), (0.040, 0, -L - 0.074))], 6), 0.018, 0.0025, st, up=(0, 1, 0)))
        g = KP.group("%s_t%d" % (name, k), q)
        g.location = top
        g.rotation_euler = (math.radians(3 * (k % 2)), math.radians(-a * 0.22), 0)
        p.append(g)
    return KP.group(name, p)


def cloak(name, loc, facing=0.0, colour=(0.045, 0.015, 0.011), L=1.42, spread=1.0, hooded=True, skew=0.0, prof=(0.02, 0.05, 0.085, 0.13, 0.22, 0.30)):
    """A hooded wool cloak hung by its collar from a point, hanging toward
    local +Y, the pointed hood falling down over the gathers."""
    wool = C.M("wool", colour=colour, scale=4.0)

    def body(x, y):
        t = y + 0.5
        w = spread * float(np.interp(t, [0, 0.04, 0.12, 0.25, 0.6, 1.0], prof))
        a, m = x * math.pi * 1.25, min(1.0, t * 2.2)
        f = 1 + m * (0.22 * math.sin(a * 7 + 0.6) + 0.07 * math.sin(a * 13 + 2))
        return (w * f * math.sin(a) * 1.1, 0.02 + w * 0.55 * f * (1 + math.cos(a)) * 0.8, -L * t * (1 + skew * x) + 0.02 - 0.012 * m * math.sin(a * 7))

    def hood(x, y):
        t = y + 0.5
        w = 0.135 * (1 - t) ** 0.55 * (0.55 + 0.45 * min(1, t * 5))
        yy = 0.02 + float(np.interp(t, [0, 0.35, 1], [0.05, 0.215, 0.20])) * (0.6 + 0.4 * spread)
        return (2 * x * w, yy - 0.07 * (2 * x) ** 2 * (1 - 0.5 * t) + 0.008 * math.sin(x * 14 + t * 5), -0.05 - 0.40 * t)
    for tag, f, nx, ny in (("", body, 90, 70), ("Hood", hood, 30, 36))[:2 if hooded else 1]:
        o = KP.sheet(name + tag, 1.0, 1.0, nx, ny, wool, f, thick=0.005)
        o.location = loc
        o.rotation_euler = (0, 0, facing)


def chess_knight(name="Knight", H=0.095):
    """A small plain wooden chess knight: turned foot, carved horse's head
    in profile along X."""
    wd = C.M("oak", age="worn", scale=6.0)
    ft = C.lathe(name + "_foot", [(0, 0), (0.021, 0), (0.022, 0.006), (0.017, 0.011), (0.018, 0.016), (0.012, 0.022), (0, 0.022)], 40, wd, True)
    out = [(-0.014, 0.020), (0.013, 0.020), (0.011, 0.032), (0.006, 0.042), (0.010, 0.048), (0.020, 0.046), (0.027, 0.048), (0.028, 0.055), (0.022, 0.064), (0.012, 0.076),
           (0.006, 0.082), (0.003, 0.092), (-0.002, 0.083), (-0.012, 0.074), (-0.018, 0.060), (-0.019, 0.044), (-0.016, 0.030)]
    n = len(out)
    v = [(x, s * 0.0085, z) for s in (-1, 1) for x, z in out]
    o = C.mesh_object(name + "_head", v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], wd)
    C.bevel(o, 0.0035, 3)
    g = KP.group(name, [ft, o])
    g.scale = (H / 0.092,) * 3
    return g


def smooth_horse(ob, voxel=0.011, rounds=14):
    """Melt the joints of kit_figures.horse into one smooth hide."""
    m = ob.modifiers.new("Melt", "REMESH")
    m.mode, m.voxel_size, m.use_smooth_shade = "VOXEL", voxel, True
    s = ob.modifiers.new("Ease", "SMOOTH")
    s.factor, s.iterations = 0.6, rounds
    return ob


def _loft(secs, flat=True, n=28):
    """Closed tube through sections (x, y, z, a, b). flat: rings lie in XY
    (legs; a across, b along); otherwise in YZ (body; a across, b up)."""
    v, f = [], []
    for x, y, z, a, b in secs:
        for k in range(n):
            t = 2 * math.pi * k / n
            v.append((x + b * math.sin(t), y + a * math.cos(t), z) if flat else (x, y + a * math.cos(t), z + b * math.sin(t)))
    for i in range(len(secs) - 1):
        f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    m = (len(secs) - 1) * n
    return v, f + [tuple(range(n))[::-1], tuple(range(m, m + n))]


def horse_behind(name="Horse", coat="black", height=1.5, salt=5, lift=0.6):
    """A horse meant to be seen from behind, facing +X, head down at a
    manger: lofted croup, gaskins and hocks melted into one hide, and a full
    tail carried a little away from the body (lift)."""
    parts = [_loft([(-.605, 0, .85, .035, .045), (-.585, 0, .845, .10, .10), (-.54, 0, .835, .150, .150), (-.47, 0, .83, .180, .185), (-.38, 0, .835, .195, .200), (-.25, 0, .82, .190, .205), (-.05, 0, .785, .210, .235),
                    (.15, 0, .775, .205, .240), (.32, 0, .80, .170, .225), (.45, 0, .80, .130, .185), (.54, 0, .80, .06, .10)], False),
             _loft([(.40, 0, .86, .07, .15), (.55, 0, .86, .065, .13), (.70, 0, .76, .055, .11), (.82, 0, .63, .05, .10), (.92, 0, .50, .05, .09), (.99, 0, .38, .035, .06)], False)]
    for s in (-1, 1):
        o = 0.035 if s > 0 else 0.0                       # off hind a little forward
        parts.append(_loft([(-.40, s * .085, .88, .08, .12), (-.43, s * .100, .76, .098, .150), (-.455, s * .108, .65, .086, .128), (-.475 + o * .4, s * .108, .55, .062, .092), (-.505 + o * .7, s * .105, .46, .043, .063),
                            (-.540 + o, s * .102, .385, .037, .052), (-.535 + o, s * .102, .33, .033, .042), (-.515 + o, s * .102, .25, .025, .031), (-.505 + o, s * .102, .16, .024, .029), (-.50 + o, s * .102, .105, .030, .034),
                            (-.478 + o, s * .102, .062, .026, .029), (-.462 + o, s * .102, .038, .036, .042), (-.448 + o, s * .102, .0, .043, .053)]))
        parts.append(_loft([(.37, s * .085, .78, .06, .11), (.39, s * .095, .58, .046, .064), (.40, s * .10, .44, .036, .042), (.40, s * .10, .33, .036, .038), (.41, s * .10, .20, .023, .027), (.42, s * .10, .10, .029, .031),
                            (.445, s * .10, .045, .032, .038), (.455, s * .10, .0, .044, .05)]))
    V, F = [], []
    for v, f in parts:
        F += [tuple(i + len(V) for i in q) for q in f]
        V += v
    ob = C.mesh_object(name, V, F, C.M("horse", coat=coat), True)
    m = ob.modifiers.new("Melt", "REMESH")
    m.mode, m.voxel_size, m.use_smooth_shade = "VOXEL", 0.0075, True
    e = ob.modifiers.new("Ease", "SMOOTH")
    e.factor, e.iterations = 0.6, 22
    r, paths, root = C.rng(salt), [], Vector((-0.590, 0, 0.885))
    for _ in range(1500):
        g = r.uniform(0, 6.283)
        p = root + Vector((r.uniform(-.008, .012), 0.020 * math.cos(g), 0.016 * math.sin(g)))
        L, sw, sp = r.uniform(0.50, 0.66), r.uniform(-.045, .045), r.uniform(-.02, .02)
        paths.append([tuple(p), tuple(p + Vector((-.045 - .03 * lift, sw * .25, .022 * lift))), tuple(p + Vector((-.085 - .05 * lift + sp * .4, sw * .7, -.10))),
                      tuple(p + Vector((-.095 - .05 * lift + sp, sw * 1.2, -L * .55))), tuple(p + Vector((-.085 - .03 * lift + sp, sw * 1.1, -L)))])
    t = KD.strands(name + "_tail", paths, 0.0016, C.M("horsehair", coat=coat), radius_tip=0.0005)
    t.parent = ob
    ob.scale = (height,) * 3
    return ob


def hay_net(name, loc, R=0.24, salt=0, drop=0.5):
    """A rope net full of hay hanging from a line at loc."""
    x, y, z = loc
    h = KD.hay_bundle(name + "_hay", size=(R * 1.75, R * 1.75, R * 2.3), n=1800, mat=C.M("straw"), salt=salt)
    h.location = (0, 0, -R * 1.15)
    c = C.lathe(name + "_core", [(0, -R * 1.2), (R * 0.7, -R * 0.95), (R * 0.95, -R * 0.2), (R * 0.7, R * 0.7), (R * 0.2, R * 1.2), (0, R * 1.25)], 24, C.M("mortar", colour=(0.30, 0.21, 0.09)), True, jitter=0.1, salt=salt)
    p = [h, c]
    rp = C.M("rope")
    for s in (-1, 1):
        for k in range(9):
            q = []
            for t in np.linspace(0, 1, 16):
                a = 2 * math.pi * k / 9 + s * t * 2.4
                rr = R * 1.06 * math.sin(math.pi * (0.06 + 0.90 * t)) ** 0.7
                q.append((rr * math.cos(a), rr * math.sin(a), R * 1.35 - t * R * 2.65))
            p.append(KP.wire("%s_n%d_%d" % (name, s, k), q, 0.0045, rp))
    g = KP.group(name, p)
    g.location = (x, y, z - drop)
    g.rotation_euler = (math.radians(5), math.radians(-7), 0)
    KP.wire(name + "_line", [(x, y, z), (x + 0.015, y, z - drop + R * 1.3)], 0.007, rp)
    return g
