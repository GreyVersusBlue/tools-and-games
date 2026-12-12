"""Kit for the final redo round: fitted cobbles in mud, a horse's foot close
up (hoof, sole, frog, strand hair, feather), a fine chain along any path,
and the light a faceted stone really throws on a flat surface."""
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C
import sc


# ---- cobbles ----------------------------------------------------------------
def fitted_cobbles(name, x0, x1, y0, y1, pitch=0.085, salt=0, joint=0.0045, top=0.026, mud=0.010, tint=(0.30, 0.28, 0.255)):
    """Fist to two-fist stones set tight: every outline is the stone's own
    cell of a weighted Voronoi diagram, pulled in by the joint and rounded.
    Worn flat-ish tops, uneven heights, mud between them."""
    r = np.random.default_rng(salt)
    dy = pitch * 0.87
    nx, ny = int((x1 - x0) / pitch), int((y1 - y0) / dy)
    J, I = np.meshgrid(np.arange(nx), np.arange(ny))
    px = x0 + (J + 0.5 * (I % 2)) * pitch + r.normal(0, pitch * 0.17, J.shape)
    py = y0 + I * dy + r.normal(0, pitch * 0.17, J.shape)
    w = (pitch * r.uniform(0.0, 0.62, J.shape)) ** 2
    S = 24
    th = np.arange(S) / S * 2 * np.pi
    R = np.full(J.shape + (S,), pitch * 1.2)
    for a in range(-3, 4):
        for b in range(-3, 4):
            if a == 0 and b == 0:
                continue
            ii, jj = I + a, J + b
            ok = (ii >= 0) & (ii < ny) & (jj >= 0) & (jj < nx)
            ii, jj = np.clip(ii, 0, ny - 1), np.clip(jj, 0, nx - 1)
            ex, ey = px[ii, jj] - px, py[ii, jj] - py
            d = np.hypot(ex, ey) + 1e-9
            m = (d * d + w - w[ii, jj]) / (2 * d)
            cs = (ex[..., None] * np.cos(th) + ey[..., None] * np.sin(th)) / d[..., None]
            t = np.where(cs > 0.05, np.maximum(m, 0.0)[..., None] / np.maximum(cs, 0.05), 9.0)
            R = np.where(ok[..., None], np.minimum(R, t), R)
    R = R.reshape(-1, S)
    px, py = px.ravel(), py.ravel()
    keep = R.min(1) > pitch * 0.16
    R, px, py = R[keep], px[keep], py[keep]
    n = len(px)
    # round the corners, then open the joint
    for _ in range(2):
        R = np.minimum(R, (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4)
    R = np.maximum(R - joint * r.uniform(0.6, 1.8, n)[:, None], 0.004) * (1 + r.normal(0, 0.012, R.shape))
    prof = [(0.97, -0.9), (1.0, -0.1), (0.985, 0.30), (0.93, 0.60), (0.82, 0.82), (0.62, 0.94), (0.34, 1.0)]
    K = len(prof)
    hz = r.uniform(0.013, 0.021, n)
    z0 = top - hz + r.normal(0, 0.0028, n)
    tx, ty = r.normal(0, 0.07, n), r.normal(0, 0.07, n)
    V = np.zeros((n, K * S + 1, 3))
    c, s = np.cos(th), np.sin(th)
    ph = r.uniform(0, 6.28, (n, 4))

    def lump(x, y):
        return 0.0016 * (np.sin(x * 95 + ph[:, :1]) * np.sin(y * 88 + ph[:, 1:2]) + 0.6 * np.sin(x * 190 + y * 130 + ph[:, 2:3]))

    for k, (q, z) in enumerate(prof):
        lx, ly = R * c * q, R * s * q
        V[:, k * S:(k + 1) * S, 0] = px[:, None] + lx
        V[:, k * S:(k + 1) * S, 1] = py[:, None] + ly
        V[:, k * S:(k + 1) * S, 2] = z0[:, None] + hz[:, None] * z + tx[:, None] * lx + ty[:, None] * ly + (lump(lx, ly) if z > 0.2 else 0)
    V[:, -1] = np.stack([px, py, z0 + hz * 1.02 + lump(np.zeros((n, 1)), np.zeros((n, 1)))[:, 0]], -1)
    q = np.array([(k * S + i, k * S + (i + 1) % S, (k + 1) * S + (i + 1) % S, (k + 1) * S + i) for k in range(K - 1) for i in range(S)]
                 + [((K - 1) * S + i, (K - 1) * S + i + 1, (K - 1) * S + (i + 2) % S, K * S) for i in range(0, S, 2)])
    F = (q[None] + (np.arange(n) * (K * S + 1))[:, None, None]).reshape(-1, 4)
    b = C._NB(name)
    nt = b.m.node_tree
    L, N = nt.links.new, nt.nodes.new
    b.pbr("rock_face", scale=2.6, tint=(0.94, 0.98, 1.04), sat=0.25, val=1.5, nor_strength=0.7, rough_add=0.05)
    base = b.bsdf.inputs["Base Color"].links[0].from_socket
    geo = N("ShaderNodeNewGeometry")
    rp = N("ShaderNodeValToRGB")
    e = rp.color_ramp.elements
    e[0].color, e[1].color = (0.50, 0.47, 0.44, 1), (1.15, 1.10, 1.02, 1)
    for p, col in ((0.35, (0.74, 0.66, 0.56, 1)), (0.6, (0.66, 0.68, 0.70, 1)), (0.8, (0.92, 0.82, 0.70, 1))):
        e.new(p).color = col
    L(geo.outputs["Random Per Island"], rp.inputs[0])
    mx = N("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    L(base, mx.inputs[6])
    L(rp.outputs[0], mx.inputs[7])
    # mud wiped up the flanks
    tc, sp = N("ShaderNodeTexCoord"), N("ShaderNodeSeparateXYZ")
    L(tc.outputs["Object"], sp.inputs[0])
    nz = b.noise(b.coords(1.0), 30.0, 5, 0.6)
    add = b.math("ADD", sp.outputs[2], b.math("MULTIPLY", b.math("SUBTRACT", nz.outputs["Fac"], 0.5), 0.022))
    mr = N("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = mud - 0.001, mud + 0.005
    L(add, mr.inputs["Value"])
    m2 = N("ShaderNodeMix")
    m2.data_type = "RGBA"
    L(mr.outputs["Result"], m2.inputs[0])
    m2.inputs[6].default_value = (0.050, 0.034, 0.021, 1)
    L(mx.outputs[2], m2.inputs[7])
    L(m2.outputs[2], b.bsdf.inputs["Base Color"])
    ob = sc.mesh_np(name, V.reshape(-1, 3), F, b.m)
    # the mud bed itself, lumpy
    g = 0.02
    mxn, myn = int((x1 - x0) / g), int((y1 - y0) / g)
    gx, gy = np.meshgrid(np.linspace(x0, x1, mxn), np.linspace(y0, y1, myn))
    gz = mud + 0.0025 * np.sin(gx * 37 + 2 * np.sin(gy * 23)) * np.sin(gy * 41 + 1.7) + r.normal(0, 0.0009, gx.shape)
    idx = np.arange(mxn * myn).reshape(myn, mxn)
    Fq = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    sc.mesh_np(name + "_mud", np.stack([gx, gy, gz], -1).reshape(-1, 3), Fq, C.M("mud"))
    return ob


# ---- hair -------------------------------------------------------------------
def strands_np(name, P, r0, r1, mat):
    """P: (n, k, 3) strands, all the same length; quick for 100k+."""
    n, k = P.shape[:2]
    cv = bpy.data.hair_curves.new(name)
    cv.add_curves([k] * n)
    cv.attributes["position"].data.foreach_set("vector", P.reshape(-1, 3).astype(np.float32).ravel())
    ra = cv.attributes.get("radius") or cv.attributes.new("radius", "FLOAT", "POINT")
    ra.data.foreach_set("value", np.tile(np.linspace(r0, r1, k), n).astype(np.float32))
    ob = bpy.data.objects.new(name, cv)
    C.link(ob)
    cv.materials.append(mat)
    return ob


def hair_mat(name, colour, vary=0.25, rough=0.42):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    h = nt.nodes.new("ShaderNodeBsdfHairPrincipled")
    h.parametrization = "COLOR"
    h.inputs["Roughness"].default_value = rough
    h.inputs["Radial Roughness"].default_value = 0.55
    info = nt.nodes.new("ShaderNodeHairInfo")
    rp = nt.nodes.new("ShaderNodeValToRGB")
    rp.color_ramp.elements[0].color = (*[c * (1 - vary) for c in colour], 1)
    rp.color_ramp.elements[1].color = (*[min(1, c * (1 + vary)) for c in colour], 1)
    nt.links.new(info.outputs["Random"], rp.inputs[0])
    nt.links.new(rp.outputs[0], h.inputs["Color"])
    nt.links.new(h.outputs[0], out.inputs["Surface"])
    return m


def _nrm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---- a horse's foot ---------------------------------------------------------
def _horn():
    b = C._NB("hoof_horn")
    nt = b.m.node_tree
    L, N = nt.links.new, nt.nodes.new
    at = N("ShaderNodeAttribute")
    at.attribute_name = "uvh"
    sp = N("ShaderNodeSeparateXYZ")
    L(at.outputs["Vector"], sp.inputs[0])
    cmb = N("ShaderNodeCombineXYZ")
    L(b.math("MULTIPLY", sp.outputs[0], 26.0), cmb.inputs[0])
    L(b.math("MULTIPLY", sp.outputs[1], 0.9), cmb.inputs[1])
    st = b.noise(cmb.outputs[0], 3.0, 5, 0.6)
    c2 = N("ShaderNodeCombineXYZ")
    L(b.math("MULTIPLY", sp.outputs[0], 1.2), c2.inputs[0])
    L(b.math("MULTIPLY", sp.outputs[1], 7.0), c2.inputs[1])
    rg = b.noise(c2.outputs[0], 2.0, 3, 0.5)
    f = b.math("ADD", b.math("MULTIPLY", st.outputs["Fac"], 0.65), b.math("MULTIPLY", rg.outputs["Fac"], 0.35))
    c = b.ramp(f, (0.060, 0.046, 0.034), (0.30, 0.235, 0.160), 0.36, 0.66)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    bp = N("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 0.5, 0.0012
    L(f, bp.inputs["Height"])
    L(bp.outputs["Normal"], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.5, Coat_Weight=0.08, Coat_Roughness=0.35)
    return b.m


def _sole():
    b = C._NB("hoof_sole")
    nt = b.m.node_tree
    L, N = nt.links.new, nt.nodes.new
    at = N("ShaderNodeAttribute")
    at.attribute_name = "col"
    nz = b.noise(b.coords(1.0), 130.0, 6, 0.65)
    mr = N("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.45, 1.5
    L(nz.outputs["Fac"], mr.inputs["Value"])
    mx = N("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    L(at.outputs["Color"], mx.inputs[6])
    L(mr.outputs["Result"], mx.inputs[7])
    L(mx.outputs[2], b.bsdf.inputs["Base Color"])
    bp = N("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 0.8, 0.0016
    L(nz.outputs["Fac"], bp.inputs["Height"])
    L(bp.outputs["Normal"], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.85)
    return b.m


def _outline(a):
    """Ground outline of the hoof, toe at +X: round toe, narrower heels with
    the notch between the bulbs."""
    c, s = np.cos(a), np.sin(a)
    x = 0.069 * c
    y = 0.063 * s * (1 - 0.10 * np.clip(-c, 0, 1) ** 2)
    back = np.exp(-((np.abs(a) - np.pi) / 0.22) ** 2)
    return np.stack([x + 0.021 * back, y], -1)


def horse_foot(name, o, ez, toe, cannon, coat=(0.25, 0.098, 0.040), feather=(0.62, 0.46, 0.28), n_hair=170000, n_feather=5200, cannon_len=0.40, salt=0,
               down=(0, 0, -1)):
    """o: world centre of the sole. ez: from the sole up into the leg. toe:
    toward the toe. cannon: world direction of the cannon bone above the
    fetlock. Hair lies down the leg; the feather hangs along `down`."""
    r = np.random.default_rng(salt)
    o = np.array(o, float)
    ez = _nrm(np.array(ez, float))
    ex = np.array(toe, float)
    ex = _nrm(ex - ez * (ex @ ez))
    ey = np.cross(ez, ex)
    M = np.stack([ex, ey, ez])

    def W(p):
        return o + np.asarray(p) @ M

    # wall
    A, T = 96, 40
    a = np.linspace(-np.pi, np.pi, A, endpoint=False)
    g = _outline(a)
    k = (np.cos(a) + 1) / 2
    h = 0.024 + 0.042 * k
    sh = np.stack([-h * 0.78 * (0.35 + 0.65 * k), np.zeros(A)], -1)
    pin = np.stack([np.where(np.cos(a) > 0, 0, 0.006 * np.cos(a)), -(0.17 + 0.12 * (1 - k)) * g[:, 1]], -1)
    V, uv = [], []
    for j in range(T):
        t = j / (T - 1)
        ring = 0.0006 * np.sin(t * 46 + 0.8 * np.sin(a * 2)) * (0.4 + 0.6 * t)
        flare = 1 + 0.02 * (1 - t) ** 2
        out = _nrm(g)
        p = g * flare + sh * t + pin * t + out * ring[:, None]
        if j == T - 1:
            p = p - out * 0.003
        V.append(np.concatenate([p, (h * t)[:, None]], -1))
        uv.append(np.stack([a / np.pi, np.full(A, t), np.zeros(A)], -1))
    V = np.concatenate(V)
    F = np.array([(j * A + i, j * A + (i + 1) % A, (j + 1) * A + (i + 1) % A, (j + 1) * A + i) for j in range(T - 1) for i in range(A)])
    wall = sc.mesh_np(name + "_wall", W(V), F, _horn())
    at = wall.data.attributes.new("uvh", "FLOAT_VECTOR", "POINT")
    at.data.foreach_set("vector", np.concatenate(uv).astype(np.float32).ravel())
    # sole, white line, frog with its cleft
    Q = 64
    rho = np.linspace(1.02, 0.0, Q)
    P = (_outline(a)[None] * rho[:, None, None]).reshape(-1, 2)
    rr = np.repeat(rho, A)
    x, y = P[:, 0], P[:, 1]
    up = np.clip((0.90 - rr) / 0.05, 0, 1)
    up = up * up * (3 - 2 * up)
    z = 0.0075 * up + 0.004 * np.clip(1 - rr / 0.85, 0, 1) * up
    half = np.clip(0.026 * (0.028 - x) / 0.085, 0, 0.030)
    d = half - np.abs(y)
    fr = np.clip(d / 0.005, 0, 1) * (x > -0.064)
    side = np.exp(-(d / 0.0042) ** 2) * np.clip(half / 0.014, 0, 1) * up
    cleft = np.exp(-(y / 0.0032) ** 2) * np.clip((0.004 - x) / 0.02, 0, 1) * fr
    z = z * (1 - fr) + (0.0012 - 0.0022 * np.clip(d / 0.012, 0, 1)) * fr + 0.0055 * side * (1 - fr * 0.5) + 0.0030 * cleft
    z += r.normal(0, 0.0003, len(z)) * up
    z[rr > 1.0] = 0.002
    col = np.zeros((len(x), 4))
    col[:] = (0.30, 0.235, 0.165, 1)
    col[(rr > 0.90)] = (0.17, 0.13, 0.095, 1)
    col[(rr > 0.865) & (rr < 0.905)] = (0.58, 0.49, 0.35, 1)
    col[fr > 0.4] = (0.20, 0.165, 0.135, 1)
    dirt = np.clip(side * 0.75 + cleft * 0.7, 0, 0.75)[:, None]
    col = col * (1 - dirt) + np.array([0.045, 0.030, 0.018, 1]) * dirt
    Fs = np.array([(j * A + i, (j + 1) * A + i, (j + 1) * A + (i + 1) % A, j * A + (i + 1) % A) for j in range(Q - 1) for i in range(A)])
    so = sc.mesh_np(name + "_sole", W(np.stack([x, y, z], -1)), Fs, _sole())
    at = so.data.attributes.new("col", "FLOAT_COLOR", "POINT")
    at.data.foreach_set("color", col.astype(np.float32).ravel())
    # the two bulbs of the heel, closing the wall behind
    bv, bf, off = [], [], 0
    uu, vv = np.meshgrid(np.linspace(0.01, np.pi - 0.01, 24), np.arange(32) / 32 * 2 * np.pi, indexing="ij")
    ball = np.stack([np.sin(uu) * np.cos(vv), np.sin(uu) * np.sin(vv), np.cos(uu)], -1).reshape(-1, 3)
    bq = np.array([(i * 32 + j, i * 32 + (j + 1) % 32, (i + 1) * 32 + (j + 1) % 32, (i + 1) * 32 + j) for i in range(23) for j in range(32)])
    for c_, h_ in (((-0.048, 0.019, 0.0255), (0.026, 0.023, 0.008)), ((-0.048, -0.019, 0.0255), (0.026, 0.023, 0.008)), ((-0.042, 0.0, 0.029), (0.034, 0.038, 0.011))):
        bv.append(ball * h_ + np.array(c_))
        bf.append(bq + off)
        off += len(ball)
    bm_ = C._NB(name + "_bulb")
    nb = bm_.noise(bm_.coords(1.0), 60.0, 5, 0.6)
    cb = bm_.ramp(nb.outputs["Fac"], (0.055, 0.038, 0.028), (0.16, 0.11, 0.078), 0.35, 0.7)
    bm_.link(cb.outputs[0], bm_.bsdf.inputs["Base Color"])
    bm_.set(Roughness=0.75)
    bulbs = sc.mesh_np(name + "_bulbs", W(np.concatenate(bv)), np.concatenate(bf), bm_.m)
    # the leg: coronet, pastern, fetlock, cannon
    cn = _nrm(np.array(cannon, float))
    cor = W([-0.036, 0, 0.044])
    pa = _nrm(np.array([-0.56, 0, 0.83]) @ M)
    f0 = cor + pa * 0.105
    key = [cor - pa * 0.012, cor, cor + pa * 0.045, f0, f0 + _nrm(pa * 0.35 + cn) * 0.045, f0 + _nrm(pa * 0.35 + cn) * 0.045 + cn * 0.06,
           f0 + _nrm(pa * 0.35 + cn) * 0.045 + cn * cannon_len]
    # radii: front to back, side to side
    rad = np.array([(0.046, 0.049), (0.048, 0.050), (0.037, 0.040), (0.049, 0.043), (0.046, 0.039), (0.036, 0.030), (0.037, 0.029)])
    key = np.array(key)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(key, axis=0), axis=1))])
    N_, S = 110, 48
    u = np.linspace(0, L[-1], N_)
    Pc = np.stack([np.interp(u, L, key[:, i]) for i in range(3)], -1)
    Rd = np.stack([np.interp(u, L, rad[:, i]) for i in range(2)], -1)
    for _ in range(14):
        Pc[1:-1] = (Pc[:-2] + 2 * Pc[1:-1] + Pc[2:]) / 4
        Rd[1:-1] = (Rd[:-2] + 2 * Rd[1:-1] + Rd[2:]) / 4
    tg = _nrm(np.gradient(Pc, axis=0))
    fw = _nrm(ex - tg * (tg @ ex)[:, None])
    sd = np.cross(tg, fw)
    th = np.arange(S) / S * 2 * np.pi

    def surf(ui, t):
        """ui: float index along the leg; t: angle (0 front, pi back)"""
        i = np.clip(ui.astype(int), 0, N_ - 2)
        f = (ui - i)[:, None]
        mix = lambda X: X[i] * (1 - f) + X[i + 1] * f
        pc, rd, fwd, sde, tt = mix(Pc), mix(Rd), _nrm(mix(fw)), _nrm(mix(sd)), _nrm(mix(tg))
        tendon = 1 + 0.17 * np.exp(-((np.abs(t) - np.pi) / 0.55) ** 2)
        n = fwd * np.cos(t)[:, None] * rd[:, 1:2] + sde * np.sin(t)[:, None] * rd[:, :1]
        p = pc + fwd * (np.cos(t) * rd[:, 0] * tendon)[:, None] + sde * (np.sin(t) * rd[:, 1])[:, None]
        return p, _nrm(n), tt

    uu, tt_ = np.meshgrid(np.arange(N_, dtype=float), th, indexing="ij")
    tt_ = (tt_ + np.pi) % (2 * np.pi) - np.pi
    p, _, _ = surf(uu.ravel() * 0.9999, tt_.ravel())
    Fl = np.array([(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(N_ - 1) for i in range(S)])
    skin = C._NB(name + "_skin")
    skin.set(Base_Color=tuple(c * 0.55 for c in coat), Roughness=0.8)
    parts = [wall, so, bulbs, sc.mesh_np(name + "_leg", p, Fl, skin.m)]
    # coat: short hair lying down the leg, swirling a little in patches
    ui, t = r.uniform(1, N_ - 1.01, n_hair), r.uniform(-np.pi, np.pi, n_hair)
    p, n, d = surf(ui, t)
    swirl = 0.22 * np.sin(ui * 0.21 + 2 * np.sin(t * 2)) + r.normal(0, 0.10, n_hair)
    lie = _nrm(-d + np.cross(n, d) * swirl[:, None] + n * r.uniform(0.10, 0.26, n_hair)[:, None])
    Ln = r.uniform(0.007, 0.0135, n_hair)[:, None]
    H = np.stack([p - n * 0.0004, p + lie * Ln * 0.55, p + lie * Ln - n * Ln * 0.10], 1)
    parts.append(strands_np(name + "_coat", H, 0.00017, 0.00006, hair_mat(name + "_coatm", coat)))
    # longer fringe over the coronet
    nc = 9000
    ui, t = r.uniform(2.0, 13.0, nc), r.uniform(-np.pi, np.pi, nc)
    p, n, d = surf(ui, t)
    lie = _nrm(-d + n * r.uniform(0.15, 0.5, nc)[:, None] + r.normal(0, 0.10, (nc, 3)))
    Ln = r.uniform(0.014, 0.026, nc)[:, None]
    H = np.stack([p, p + lie * Ln * 0.5, p + _nrm(lie - n * 0.25) * Ln], 1)
    mid = tuple((a_ + b_) / 2 for a_, b_ in zip(coat, feather))
    parts.append(strands_np(name + "_fringe", H, 0.00018, 0.00006, hair_mat(name + "_fringem", mid)))
    # the heel: longer hair falling from the back of the pastern over the bulbs
    nh = 9000
    ui, t = r.uniform(3.0, 17.0, nh), np.pi + r.normal(0, 0.75, nh)
    t = (t + np.pi) % (2 * np.pi) - np.pi
    p, n, d = surf(ui, t)
    lie = _nrm(-d + n * r.uniform(0.28, 0.50, nh)[:, None] + r.normal(0, 0.09, (nh, 3)))
    Ln = (0.016 + (ui - 3) / 14 * 0.040) * r.uniform(0.75, 1.1, nh)
    H = [p]
    for j in range(5):
        H.append(H[-1] + lie * (Ln / 5)[:, None])
        lie = _nrm(lie - n * 0.13)
    parts.append(strands_np(name + "_heel", np.stack(H, 1), 0.00019, 0.00007, hair_mat(name + "_heelm", mid)))
    # feather: long locks off the back of the fetlock and pastern
    dn = _nrm(np.array(down, float))
    nl = 110
    li, lt = r.uniform(14, 52, nl), np.pi + r.normal(0, 0.62, nl)
    per = n_feather // nl
    ui = np.repeat(li, per) + r.normal(0, 1.1, nl * per)
    t = np.repeat(lt, per) + r.normal(0, 0.10, nl * per)
    t = (t + np.pi) % (2 * np.pi) - np.pi
    p, n, d = surf(np.clip(ui, 1, N_ - 2), t)
    Ln = np.repeat(r.uniform(0.045, 0.085, nl), per) * r.uniform(0.7, 1.05, nl * per)
    bend = np.repeat(r.normal(0, 0.22, (nl, 3)), per, 0) + r.normal(0, 0.05, (nl * per, 3))
    v, q, pts = _nrm(-d * 0.8 + n * 0.55 + bend * 0.5), p.copy(), [p]
    for j in range(7):
        q = q + v * (Ln / 7)[:, None]
        v = _nrm(v + dn * 0.34 + bend * 0.10)
        pts.append(q)
    G = np.stack(pts, 1)
    # draw each lock together toward its tip
    GL = G.reshape(nl, per, 8, 3)
    pull = np.linspace(0, 0.55, 8)[None, None, :, None]
    GL = GL * (1 - pull) + GL.mean(1, keepdims=True) * pull
    parts.append(strands_np(name + "_feather", GL.reshape(-1, 8, 3), 0.00019, 0.00007, hair_mat(name + "_featherm", feather)))
    return parts


# ---- chain ------------------------------------------------------------------
def chain(name, pts, mat, pitch=0.0030, wire=0.00036, size=1.0):
    """Fine oval links along a path, turn and turn about."""
    import kit_props as KP
    path = [Vector(p) for p in KP.catmull([Vector(p) for p in pts], 24)]
    P = np.array(path)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    n = int(L[-1] / pitch)
    s = (np.arange(n) + 0.5) * pitch
    ctr = np.stack([np.interp(s, L, P[:, i]) for i in range(3)], -1)
    tg = _nrm(np.gradient(ctr, axis=0))
    up0 = np.tile(np.array([0.0, 0.0, 1.0]), (n, 1))
    sd = np.cross(up0, tg)
    bad = np.linalg.norm(sd, axis=1) < 0.15
    sd[bad] = np.array([1.0, 0, 0])
    sd = _nrm(sd - tg * (sd * tg).sum(1, keepdims=True))
    up = np.cross(tg, sd)
    A, B = 18, 6
    ta, tb = np.arange(A) / A * 2 * np.pi, np.arange(B) / B * 2 * np.pi
    V = []
    for k in range(n):
        a1 = sd[k] if k % 2 == 0 else (sd[k] * 0.5 + up[k] * 0.87)
        a2 = np.cross(tg[k], a1)
        lx, ly = pitch * 0.74 * size, pitch * 0.42 * size
        c = ctr[k] + tg[k] * (lx * np.cos(ta))[:, None] + a1 * (ly * np.sin(ta))[:, None]
        out = _nrm(tg[k] * (np.cos(ta) / lx)[:, None] + a1 * (np.sin(ta) / ly)[:, None])
        V.append((c[:, None] + wire * (out[:, None] * np.cos(tb)[None, :, None] + a2 * np.sin(tb)[None, :, None])).reshape(-1, 3))
    f = np.array([(i * B + j, ((i + 1) % A) * B + j, ((i + 1) % A) * B + (j + 1) % B, i * B + (j + 1) % B) for i in range(A) for j in range(B)])
    return sc.mesh_np(name, np.concatenate(V), (f[None] + (np.arange(n) * A * B)[:, None, None]).reshape(-1, 4), mat)


# ---- the light a cut stone throws -------------------------------------------
def gem_glints(gem, sun, z, box, res=1400, n=3000000, salt=0, bands=((1.515, (1.0, 0.10, 0.04)), (1.545, (0.95, 0.62, 0.08)), (1.575, (0.10, 0.85, 0.18)))):
    """Trace sunlight through the modelled facets of `gem` (convex, its back
    set in silver) and gather what lands on the plane z inside box = (x0,
    x1, y0, y1). One pass per colour with its own refractive index. Returns
    an (res_y, res, 3) array: light relative to direct sun."""
    r = np.random.default_rng(salt)
    bpy.context.view_layer.update()
    me, mw = gem.data, np.array(gem.matrix_world)
    v = np.array([x.co for x in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
    cen = v.mean(0)
    pl = []
    for f in me.polygons:
        q = v[list(f.vertices)]
        nn = _nrm(mw[:3, :3] @ np.array(f.normal))  # uniform scale only
        if nn @ (q[0] - cen) < 0:
            nn = -nn
        pl.append((nn, (q @ nn).max()))
    Nn, D = np.array([p[0] for p in pl]), np.array([p[1] for p in pl])
    axis = mw[:3, 2] / np.linalg.norm(mw[:3, 2])
    front = Nn @ axis > 0.05
    s = np.array(sun, float) / np.linalg.norm(sun)
    e1 = _nrm(np.cross(s, [0, 0, 1.0]))
    e2 = np.cross(s, e1)
    rad = np.linalg.norm(v - cen, axis=1).max()
    ry = int(res * (box[3] - box[2]) / (box[1] - box[0]))
    out = np.zeros((ry, res, 3))
    texel = (box[1] - box[0]) / res * (box[3] - box[2]) / ry
    for ior, col in bands:
        a, b = r.uniform(-rad, rad, n), r.uniform(-rad, rad, n)
        p = cen + s * rad * 3 + e1 * a[:, None] + e2 * b[:, None]
        d = _nrm(-s + r.normal(0, 0.0045, (n, 3)))
        E = np.full(n, (2 * rad) ** 2 / n / texel)
        # entry
        den = d @ Nn.T
        tt = (D - p @ Nn.T) / den
        tin = np.where(den < 0, tt, -9).max(1)
        kin = np.where(den < 0, tt, -9).argmax(1)
        tex = np.where(den > 0, tt, 9).min(1)
        hit = (tin < tex) & front[kin]
        p, d, E, k = (p + d * tin[:, None])[hit], d[hit], E[hit], kin[hit]
        nn = Nn[k]
        ci = -(d * nn).sum(1)

        def land(p, d, e):
            ok = d[:, 2] < -1e-4
            q = p[ok] + d[ok] * ((z - p[ok, 2]) / d[ok, 2])[:, None]
            ix = ((q[:, 0] - box[0]) / (box[1] - box[0]) * res).astype(int)
            iy = ((q[:, 1] - box[2]) / (box[3] - box[2]) * ry).astype(int)
            m = (ix >= 0) & (ix < res) & (iy >= 0) & (iy < ry)
            h = np.bincount(iy[m] * res + ix[m], e[ok][m], res * ry).reshape(ry, res)
            return h[..., None] * np.array(col)

        def fres(c1, n1, n2):
            s2 = (n1 / n2) ** 2 * (1 - c1 ** 2)
            tir = s2 >= 1
            c2 = np.sqrt(np.clip(1 - s2, 0, 1))
            R = (((n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2)) ** 2 + ((n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1)) ** 2) / 2
            return np.where(tir, 1.0, R), c2
        R, c2 = fres(ci, 1.0, ior)
        out += land(p, d + 2 * ci[:, None] * nn, E * R)
        d = _nrm(d / ior + (ci / ior - c2)[:, None] * nn)
        E = E * (1 - R)
        for _ in range(9):
            den = d @ Nn.T
            t = np.where(den > 1e-9, (D - p @ Nn.T) / np.where(den > 1e-9, den, 1), 9.0)
            k = t.argmin(1)
            p = p + d * np.maximum(t.min(1), 0)[:, None]
            nn, ci = Nn[k], (d * Nn[k]).sum(1)
            R, c2 = fres(ci, ior, 1.0)
            fr = front[k]
            go = fr & (R < 1)
            do = _nrm(d[go] * ior + (c2[go] - ior * ci[go])[:, None] * nn[go])
            out += land(p[go], do, E[go] * (1 - R[go]))
            E = np.where(fr, E * R, E * np.maximum(R, 0.88))
            d = _nrm(d - 2 * ci[:, None] * nn)
            live = E > E.max() * 0.004
            p, d, E = p[live], d[live], E[live]
    print("GLINTS max %.2f mean %.4f lit>0.2 %.4f" % (out.max(), out.mean(), (out.max(-1) > 0.2).mean()))
    return out


def light_map(mat, img_arr, box, strength, name="Glints"):
    """Add gathered light to a material: the surface colour times the map,
    as emission, placed by object X and Y."""
    h, w = img_arr.shape[:2]
    top = max(1e-6, img_arr.max())
    im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = img_arr
    im.pixels.foreach_set(px.ravel())
    im.pack()
    nt = mat.node_tree
    N, L = nt.nodes.new, nt.links.new
    bs = next(x for x in nt.nodes if x.type == "BSDF_PRINCIPLED")
    tc, mp, tx = N("ShaderNodeTexCoord"), N("ShaderNodeMapping"), N("ShaderNodeTexImage")
    sx, sy = 1 / (box[1] - box[0]), 1 / (box[3] - box[2])
    mp.inputs["Scale"].default_value = (sx, sy, 1)
    mp.inputs["Location"].default_value = (-box[0] * sx, -box[2] * sy, 0)
    tx.image, tx.extension = im, "CLIP"
    L(tc.outputs["Object"], mp.inputs[0])
    L(mp.outputs[0], tx.inputs[0])
    mx = N("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    L(bs.inputs["Base Color"].links[0].from_socket, mx.inputs[6])
    L(tx.outputs[0], mx.inputs[7])
    L(mx.outputs[2], bs.inputs["Emission Color"])
    bs.inputs["Emission Strength"].default_value = strength
    return top
