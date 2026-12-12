"""Second-pass helpers for E13, E15, F2, F14, F18 and F20: walls laid from
individually modelled stones, a plain medallion, blunt steel practice
swords, a hung bridle, coloured light, a pool of water."""
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_props as KP
import sc


def rock(tint=(1.0, 0.95, 0.86), scale=0.9, val=1.0, wet=0.0, vary=0.45, name="rockv"):
    """Tooled stone (rock_face scan, flattened in colour), each modelled
    block a little lighter or darker than the next. wet darkens it and lays
    a patchy film of water over it."""
    key = ("_v3rock", tint, scale, val, wet, vary)
    if key in C._MATS:
        return C._MATS[key]
    b = C._NB(name)
    b.pbr("rock_face", scale=scale, tint=tint, sat=0.35, val=val, nor_strength=0.9, rough_add=0.0)
    nt = b.m.node_tree
    L, N = nt.links.new, nt.nodes.new
    base = b.bsdf.inputs["Base Color"].links[0].from_socket
    geo = N("ShaderNodeNewGeometry")
    mr = N("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = (1 - vary) * (1 - 0.45 * wet), 1 - 0.45 * wet
    L(geo.outputs["Random Per Island"], mr.inputs["Value"])
    mx = N("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    L(base, mx.inputs[6])
    L(mr.outputs["Result"], mx.inputs[7])
    L(mx.outputs[2], b.bsdf.inputs["Base Color"])
    if wet:
        nz = b.noise(b.coords(1.0), 2.2, 4, 0.6)
        rr = N("ShaderNodeMapRange")
        rr.inputs["From Min"].default_value, rr.inputs["From Max"].default_value = 0.36, 0.52
        rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = 0.60, 0.07
        L(nz.outputs["Fac"], rr.inputs["Value"])
        L(rr.outputs["Result"], b.bsdf.inputs["Roughness"])
    C._MATS[key] = b.m
    return b.m


def _unit(n=7):
    g = np.linspace(-1, 1, n)
    pts, faces = [], []
    for ax in range(3):
        for s in (-1, 1):
            o = len(pts)
            for a in g:
                for b in g:
                    p = [0, 0, 0]
                    p[ax], p[(ax + 1) % 3], p[(ax + 2) % 3] = s, a, b
                    pts.append(p)
            for i in range(n - 1):
                for j in range(n - 1):
                    q = [o + i * n + j, o + (i + 1) * n + j, o + (i + 1) * n + j + 1, o + i * n + j + 1]
                    faces.append(q if s > 0 else q[::-1])
    P = np.round(np.array(pts, float), 6)
    U, inv = np.unique(P, axis=0, return_inverse=True)
    return U, inv.reshape(-1)[np.array(faces)]


_U, _F = _unit()


def blocks(name, items, mat, fn=None, rough=0.006, r=0.012, salt=0):
    """items = [(centre, half-size)] in a local frame; every one becomes a
    rounded, uneven stone. fn maps (n,3) local points to world points."""
    rng = np.random.default_rng(salt)
    V, F, off = [], [], 0
    for c, h in items:
        h = np.array(h, float)
        rr = min(r, h.min() * 0.8) * rng.uniform(0.7, 1.2)
        p = _U * h
        inn = np.clip(p, -(h - rr), h - rr)
        d = p - inn
        d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
        p = inn + d * rr
        ph = rng.uniform(0, 6.28, 9)
        k = rng.uniform(14, 34, 9)
        nz = sum(np.sin(p[:, i % 3] * k[i] + p[:, (i + 1) % 3] * k[(i + 3) % 9] + ph[i]) for i in range(9)) / 3.2
        p = p + d * (nz * rough)[:, None] + np.array(c, float)
        V.append(p)
        F.append(_F + off)
        off += len(p)
    V = np.concatenate(V)
    if fn is not None:
        V = fn(V)
    return sc.mesh_np(name, V, np.concatenate(F), mat)


def lay(u0, u1, z0, z1, holes=(), row=(0.15, 0.26), run=(0.22, 0.52), depth=0.10, proud=0.010, gap=0.0035, salt=0):
    """Lay coursed stones over a wall face: u across, v = depth (the face is
    v = 0, toward the viewer is negative), z up. holes = (u0, z0, u1, z1)."""
    r = C.rng(salt)
    cuts = sorted({z0, z1} | {z for h in holes for z in (h[1], h[3]) if z0 < z < z1})
    out = []
    for a, b in zip(cuts, cuts[1:]):
        n = max(1, round((b - a) / (sum(row) / 2)))
        w = [r.uniform(*row) for _ in range(n)]
        zz = [a]
        for x in w:
            zz.append(zz[-1] + x * (b - a) / sum(w))
        for za, zb in zip(zz, zz[1:]):
            segs = [(u0, u1)]
            for h in holes:
                if h[1] < (za + zb) / 2 < h[3]:
                    segs = [s for (p, q) in segs for s in ((p, min(q, h[0])), (max(p, h[2]), q)) if s[1] - s[0] > 0.02]
            for p, q in segs:
                u = p
                while u < q - 1e-6:
                    L = r.uniform(*run)
                    if q - (u + L) < run[0] * 0.6:
                        L = q - u
                    out.append(((u + L / 2, depth / 2 - proud - r.uniform(0, 0.014), (za + zb) / 2),
                                (L / 2 - gap, depth / 2, (zb - za) / 2 - gap)))
                    u += L
    return out


def plane_fn(origin, udir, inward):
    """Map for a flat wall: u runs along udir, v along inward (away from the
    viewer)."""
    o, a, b = (np.array(x, float) for x in (origin, udir, inward))

    def fn(P):
        return o + P[:, :1] * a + P[:, 1:2] * b + P[:, 2:3] * np.array([0, 0, 1.0])
    return fn


def ring_fn(cx, cy, R):
    """Map for the inside of a round well: u is arc length at radius R."""
    def fn(P):
        a, rr = P[:, 0] / R, R + P[:, 1]
        return np.stack([cx + rr * np.cos(a), cy + rr * np.sin(a), P[:, 2]], -1)
    return fn


def medal(name="Medal", R=0.034):
    """A plain round silver medallion: raised rim, smooth slightly domed
    field, no device at all; a small loop at the top. Faces -Y, centred."""
    ag = C.M("silver", tarnish=0.0)
    d = C.lathe(name + "_disc", [(0, 0.0075), (R * 0.3, 0.0071), (R * 0.6, 0.0055), (R * 0.84, 0.0028), (R * 0.88, 0.0038), (R * 0.96, 0.0038), (R, 0.0025), (R, -0.002), (0, -0.002)],
                72, ag, True)
    d.rotation_euler = (math.pi / 2, 0, 0)
    lp = KP.wire(name + "_loop", [(0.0, 0.006 * math.cos(a), R + 0.004 + 0.007 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 16)[:-1]], 0.0015, ag, cyclic=True)
    return KP.group(name, [d, lp])


def steel_blunt(name, L=0.82):
    """A steel practice sword lying flat along +X: parallel edges, square
    thick rim, rounded blunt end, plain cross and disc pommel."""
    st, fe = C.M("steel", kind="polished"), C.M("iron", kind="forged")
    o = [(0, -0.024), (L - 0.03, -0.019)] + [(L - 0.03 + 0.019 * math.cos(a), 0.019 * math.sin(a)) for a in np.linspace(-1.3, 1.3, 9)] + [(L - 0.03, 0.019), (0, 0.024)]
    n = len(o)
    v = [(x, y, 0.003) for x, y in o] + [(x, y, 0.009) for x, y in o]
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    bl = C.mesh_object(name + "_blade", v, f, st)
    C.bevel(bl, 0.0012)
    fl = C.box_mesh(name + "_fuller", (L * 0.55, 0.008, 0.0006), (L * 0.28, 0, 0.0092), C.M("dark", colour=(0.10, 0.10, 0.10)))
    g = C.box_mesh(name + "_guard", (0.022, 0.19, 0.018), (-0.011, 0, 0.009), fe)
    C.bevel(g, 0.004)
    gr = KP.wire(name + "_grip", [(-0.02, 0, 0.012), (-0.12, 0, 0.012)], 0.013, C.M("tack", tint=(0.30, 0.16, 0.08)))
    pm = C.lathe(name + "_pommel", [(0, -0.009), (0.022, -0.009), (0.027, 0), (0.022, 0.009), (0, 0.009)], 24, fe, True)
    pm.location = (-0.145, 0, 0.012)
    return KP.group(name, [bl, fl, g, gr, pm])


def bridle(name="Bridle"):
    """A headstall and reins hanging from a point at the origin (looped over
    a saddle's pommel), in the XZ plane facing -Y: straps with brass
    buckles, a ring bit."""
    lea, br, fe = C.M("worn_leather", tint=(0.30, 0.13, 0.05)), C.M("brass"), C.M("iron", kind="forged")
    P = []

    def st(tag, pts, w=0.020):
        P.append(KP.strip("%s_%s" % (name, tag), KP.catmull([Vector(p) for p in pts], 6), w, 0.0035, lea, up=(0, 1, 0)))
    st("crownL", [(0.0, 0.0, 0.0), (-0.055, -0.012, -0.05), (-0.075, -0.018, -0.17), (-0.06, -0.02, -0.33)])
    st("crownR", [(0.0, 0.0, 0.0), (0.055, -0.016, -0.05), (0.085, -0.022, -0.16), (0.075, -0.024, -0.31)])
    st("brow", [(-0.070, -0.022, -0.11), (0.0, -0.04, -0.135), (0.078, -0.026, -0.10)])
    st("nose", [(-0.068, -0.024, -0.25), (0.0, -0.046, -0.285), (0.083, -0.028, -0.235)], 0.026)
    st("reinA", [(-0.06, -0.03, -0.35), (-0.10, -0.05, -0.50), (0.02, -0.055, -0.60), (0.15, -0.04, -0.42), (0.11, -0.02, -0.14), (0.02, 0.0, 0.006)], 0.017)
    st("reinB", [(0.075, -0.034, -0.33), (0.07, -0.06, -0.47), (0.17, -0.06, -0.55), (0.21, -0.04, -0.36), (0.13, -0.02, -0.10), (0.03, 0.0, 0.008)], 0.017)
    for k, (x, z) in enumerate(((-0.075, -0.17), (0.084, -0.17), (-0.066, -0.26), (0.08, -0.245))):
        P.append(KP.wire("%s_bk%d" % (name, k), [(x - 0.016, -0.034, z - 0.013), (x + 0.016, -0.034, z - 0.013), (x + 0.016, -0.034, z + 0.013), (x - 0.016, -0.034, z + 0.013)],
                         0.0028, br, cyclic=True))
    for k, (x, z) in enumerate(((-0.06, -0.345), (0.076, -0.325))):
        P.append(KP.wire("%s_ring%d" % (name, k), [(x + 0.024 * math.cos(a), -0.03, z + 0.024 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 20)[:-1]], 0.0032, fe, cyclic=True))
    P.append(KP.wire(name + "_bit", [(-0.06, -0.03, -0.345), (0.008, -0.036, -0.352), (0.076, -0.03, -0.325)], 0.005, fe))
    return KP.group(name, P)


def rainbow_spot(name, loc, aim, energy, width=0.20, length=0.55, roll=0.0):
    """Red, gold and green light thrown on whatever it meets: a spot lamp
    with a band of colour across it, soft at every edge."""
    ob = sc.spot(name, loc, aim, energy, (1, 1, 1), angle=70.0, blend=0.0, soft=0.004)
    ob = ob or bpy.data.objects[name]
    ld = ob.data
    ld.use_nodes = True
    nt = ld.node_tree
    N, L = nt.nodes.new, nt.links.new
    em = next(n for n in nt.nodes if n.type == "EMISSION")
    tc, sp = N("ShaderNodeTexCoord"), N("ShaderNodeSeparateXYZ")
    L(tc.outputs["Normal"], sp.inputs[0])

    def div(s, d, half):
        m = N("ShaderNodeMath")
        m.operation = "DIVIDE"
        L(sp.outputs[s], m.inputs[0])
        L(sp.outputs[d], m.inputs[1])
        r = N("ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = -half, half
        L(m.outputs[0], r.inputs["Value"])
        return r.outputs["Result"]
    c = N("ShaderNodeValToRGB")
    e = c.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0, 0, 0, 1)
    e[1].position, e[1].color = 1.0, (0, 0, 0, 1)
    for p, col in ((0.14, (1.0, 0.02, 0.01)), (0.36, (1.0, 0.16, 0.0)), (0.55, (1.0, 0.62, 0.02)), (0.80, (0.03, 0.75, 0.10))):
        x = e.new(p)
        x.color = (*col, 1)
    L(div("X", "Z", width), c.inputs[0])
    f = N("ShaderNodeValToRGB")
    g = f.color_ramp.elements
    f.color_ramp.interpolation = "EASE"
    g[0].position, g[0].color = 0.0, (0, 0, 0, 1)
    g[1].position, g[1].color = 1.0, (0, 0, 0, 1)
    for p in (0.25, 0.7):
        g.new(p).color = (1, 1, 1, 1)
    L(div("Y", "Z", length), f.inputs[0])
    m = N("ShaderNodeMix")
    m.data_type, m.blend_type = "RGBA", "MULTIPLY"
    m.inputs[0].default_value = 1.0
    L(c.outputs[0], m.inputs[6])
    L(f.outputs[0], m.inputs[7])
    L(m.outputs[2], em.inputs["Color"])
    ob.rotation_euler.rotate_axis("Z", math.radians(roll))
    return ob


def wet_film(name, loc, rx, ry, salt=0):
    """A shallow pool of clear water with an uneven edge."""
    r = C.rng(salt)
    n, ph = 48, r.uniform(0, 6)
    v = [(0, 0, 0.004)]
    for k in range(n):
        a = 2 * math.pi * k / n
        w = 1 + 0.16 * math.sin(3 * a + ph) + 0.09 * math.sin(5 * a + 2 * ph)
        v.append((rx * w * math.cos(a), ry * w * math.sin(a), 0.002))
    o = C.mesh_object(name, v, [(0, k + 1, (k + 1) % n + 1) for k in range(n)], C.M("water"), True)
    o.location = loc
    return o
