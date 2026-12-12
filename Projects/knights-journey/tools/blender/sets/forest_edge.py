"""Set: the forest edge (batch 5, S-G9 and S-H2). Leaf mould over a gently
uneven floor, a faint trodden path, scanned trees, ferns, roots and litter,
and one huge old oak built for the close view. +Y runs away from the camera
into the wood.
"""
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_models as KM
import kit_props as KP
import kit_v2 as V2
import sc


def height(x, y, path=None):
    z = 0.10 * np.sin(x * 0.55 + 0.8) * np.sin(y * 0.41) + 0.045 * np.sin(x * 1.7 + y * 0.9) + 0.02 * np.sin(x * 4.1 - y * 3.3)
    if path is not None:
        d = np.abs(x - path(y))
        z = z * np.clip(d / 1.4, 0.25, 1) - 0.06 * np.exp(-(d / 0.5) ** 2)
    return z


def floor(path=None, x0=-30.0, x1=30.0, y0=-6.0, y1=60.0, mud=0.0):
    """Leaf-mould ground, denser near the camera, the path worn to bare
    earth through a vertex mask."""
    nx, ny = 420, 520
    u = np.linspace(-1, 1, nx)
    x = (x0 + x1) / 2 + (x1 - x0) / 2 * np.sign(u) * np.abs(u) ** 1.9
    y = y0 + (y1 - y0) * np.linspace(0, 1, ny) ** 1.9
    X, Y = np.meshgrid(x, y)
    Z = height(X, Y, path)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    F = np.array([(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)])
    leaf = C._tex_mat("leaf_mould", "leaves_forest_ground", 0.55, (0.95, 0.85, 0.75), 0.85, 0.75, 1.4)
    ob = sc.mesh_np("ForestFloor", V, F, leaf)
    if path is not None:
        nt = leaf.node_tree
        bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        col = bs.inputs["Base Color"].links[0].from_socket
        at = nt.nodes.new("ShaderNodeAttribute")
        at.attribute_name = "path"
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        mx.inputs[7].default_value = (0.045, 0.032, 0.022, 1)
        nt.links.new(at.outputs["Fac"], mx.inputs[0])
        nt.links.new(col, mx.inputs[6])
        nt.links.new(mx.outputs[2], bs.inputs["Base Color"])
        rng = np.random.default_rng(4)
        d = np.abs(X - path(Y)) + 0.12 * np.sin(Y * 5 + X * 3) + rng.normal(0, 0.05, X.shape)
        m = np.clip(1.0 - (d - 0.30) / 0.35, 0, 1) * (0.75 + 0.25 * mud)
        a = ob.data.attributes.new("path", "FLOAT", "POINT")
        a.data.foreach_set("value", m.ravel().astype(np.float32))
    return ob


def oak(name, loc, R=0.95, H=7.0, salt=0):
    """A huge old oak: fluted, burred trunk with deep fissured bark, root
    buttresses running out over the ground, and heavy limbs out of frame."""
    rng = np.random.default_rng(salt)
    S, T = 420, 220
    th = np.arange(S) / S * 2 * np.pi
    t = np.linspace(0, 1, T) ** 1.4
    roots = [(a, rng.uniform(0.8, 1.35), rng.uniform(0.20, 0.30)) for a in np.linspace(0, 2 * np.pi, 8)[:-1] + rng.uniform(-0.25, 0.25, 7)]
    flute = sum(a * np.cos(k * th + p) for k, a, p in ((2, .06, 1.0), (3, .05, 2.2), (5, .045, .4), (7, .03, 4.0), (11, .02, 1.0)))
    V = np.zeros((T, S, 3))
    for j in range(T):
        z = t[j] * H
        base = np.zeros(S)
        for a, ln, w in roots:
            da = np.abs((th - a + np.pi) % (2 * np.pi) - np.pi)
            base += ln * np.exp(-(da / (w * (0.7 + 0.9 * z))) ** 2) * np.exp(-z / 0.26)
        tw = th * 1.0 + 0.10 * z
        fis = np.abs(np.sin(tw * 24 + 1.1 * np.sin(z * 2.1 + th * 4) + 0.5 * np.sin(z * 7 + th * 9))) ** 0.55
        fis2 = np.abs(np.sin(tw * 55 + 1.6 * np.sin(z * 9 + th * 7))) ** 0.7
        bur = 0.06 * np.exp(-((z - 1.7) / 0.35) ** 2) * np.exp(-(((th - 4.4 + np.pi) % (2 * np.pi) - np.pi) / 0.35) ** 2) * 3
        r = R * (1 + flute * (1 + 0.15 * math.sin(z * 1.3)) - 0.10 * np.clip(z / H, 0, 1)) + base + 0.050 * (fis - 0.7) + 0.018 * (fis2 - 0.6) + bur
        bend = 0.12 * math.sin(z * 0.5)
        V[j] = np.stack([r * np.cos(th) + bend, r * np.sin(th), np.full(S, z - 0.22)], -1)
    F = [(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(T - 1) for i in range(S)]
    bark = C._tex_mat("oak_bark", "bark_brown_02", 0.9, (0.85, 0.80, 0.74), 0.6, 0.65, 1.6)
    parts = [sc.mesh_np(name + "_trunk", V.reshape(-1, 3), np.array(F), bark)]
    # the surface roots run on and dive under the leaves
    for k, (a, ln, w) in enumerate(roots):
        L = ln + R
        p, b = [], a
        for i in range(9):
            q = L * 0.72 + i * 0.30
            b += rng.normal(0, 0.10)
            p.append((q * math.cos(b), q * math.sin(b), 0.13 - 0.030 * i + 0.03 * math.sin(i * 1.7 + k)))
        o = KP.wire("%s_root%d" % (name, k), [tuple(v) for v in KP.catmull([Vector(v) for v in p], 4)], 0.13, bark, taper=[1.0 - 0.75 * i / 32 for i in range(33)])
        KP.displace(o, 0.05, 0.12, salt=salt + k, levels=0)
        parts.append(o)
    for k, (a, z0, up) in enumerate(((0.4, 3.6, 0.8), (2.4, 4.3, 0.6), (3.7, 3.1, 0.45), (5.2, 4.8, 0.9))):
        p = [(0.5 * R * math.cos(a), 0.5 * R * math.sin(a), z0)]
        for i in range(1, 7):
            q = i * 0.85
            p.append((q * math.cos(a + 0.12 * i), q * math.sin(a + 0.12 * i), z0 + up * q * 0.75 + 0.2 * math.sin(i * 1.9 + k)))
        o = KP.wire("%s_limb%d" % (name, k), [tuple(v) for v in KP.catmull([Vector(v) for v in p], 4)], 0.30, bark, taper=[1.0 - 0.8 * i / 24 for i in range(25)])
        KP.displace(o, 0.08, 0.3, salt=salt + 20 + k, levels=0)
        parts.append(o)
    g = KP.group(name, parts)
    g.location = loc
    return g


def litter(region, n, path=None, salt=0):
    """Ferns, fallen sticks, bark and leaves strewn over (x0,x1,y0,y1)."""
    x0, x1, y0, y1 = region
    zf = lambda x, y: float(height(np.float64(x), np.float64(y), path))
    clear = lambda x, y: path is not None and abs(x - path(y)) < 0.75
    pk = lambda r: (lambda p: None if clear(*p) else p)((r.uniform(x0, x1), r.uniform(y0, y1)))
    import kit_b5 as B5
    r = C.rng(salt)
    for k in range(n):
        p = pk(r)
        if p:
            B5.fern("Fern%d" % k, (p[0], p[1], zf(*p)), r.uniform(0, 6.28), r.uniform(0.55, 1.05), k)
    V2.strew("grass_medium_02", n, pk, salt + 1, (0.6, 1.1), zf)
    pa = lambda r: (r.uniform(x0, x1), r.uniform(y0, y1))
    V2.strew("bark_debris_01", n // 2, pa, salt + 2, (0.3, 0.7), zf)
    V2.strew("dry_branches_medium_01", n // 2, pa, salt + 3, (0.5, 1.0), zf)
    leaves(region, n * 60, path, salt + 4)


def leaves(region, n, path=None, salt=0, size=0.032, bare=0.0):
    """Loose curled oak leaves, each a small folded blade."""
    r = np.random.default_rng(salt)
    x0, x1, y0, y1 = region
    x, y = r.uniform(x0, x1, n), r.uniform(y0, y1, n)
    if path is not None and bare:
        keep = (np.abs(x - path(y)) > 0.34) | (r.uniform(0, 1, n) > bare)
        x, y = x[keep], y[keep]
        n = len(x)
    z = height(x, y, path) + r.uniform(0.004, 0.02, n)
    a, s = r.uniform(0, 2 * np.pi, n), size * r.uniform(0.6, 1.3, n)
    cu, tl = r.uniform(0.1, 0.5, n), r.normal(0, 0.35, n)
    prof = [(-1.0, 0.0), (-0.5, 0.42), (0.1, 0.55), (0.6, 0.35), (1.0, 0.0)]
    P = []
    for side in (1, -1):
        for u, w in prof:
            lx, ly, lz = u * s, side * w * s, cu * s * (w + 0.5 * u * u) + tl * u * s * 0.4
            P.append(np.stack([x + lx * np.cos(a) - ly * np.sin(a), y + lx * np.sin(a) + ly * np.cos(a), z + lz], -1))
    V = np.stack(P, 1)
    q = np.array([(0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8)])
    F = (q[None] + (np.arange(n) * 10)[:, None, None]).reshape(-1, 4)
    return sc.mesh_np("Leaves%d" % salt, V.reshape(-1, 3), F, C.M("straw", colour=(0.17, 0.095, 0.045), var=0.6))


def acorns(pts, salt=0):
    r = C.rng(salt)
    for k, (x, y, z) in enumerate(pts):
        nut = C.lathe("Acorn%d" % k, [(0, -0.013), (0.002, -0.0125), (0.0065, -0.006), (0.0075, 0.002), (0.006, 0.008), (0, 0.009)], 16, C.M("horn", colour=(0.34, 0.20, 0.07)), True)
        cup = C.lathe("ACup%d" % k, [(0.0078, 0.001), (0.0086, 0.004), (0.007, 0.010), (0.0012, 0.0125), (0.001, 0.020), (0, 0.020)], 16, C.M("bark"), True)
        g = KP.group("AcornG%d" % k, [nut, cup])
        g.location = (x, y, z + 0.008)
        g.rotation_euler = (1.4 + r.uniform(-0.3, 0.3), 0, r.uniform(0, 6.28))
        g.scale = (1.35,) * 3


def wood(n=60, x=(-26, 26), y=(9, 48), path=None, salt=0, h=(8, 14), clear=2.2):
    r = C.rng(salt)
    k = 0
    while k < n:
        a, b = r.uniform(*x), r.uniform(*y)
        if path is not None and abs(a - path(b)) < clear:
            continue
        V2.tree((a, b, -0.15), r.uniform(*h), k % 4, r.uniform(0, 6.28))
        k += 1
