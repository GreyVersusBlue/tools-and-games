"""A09 a mountain pass in snow: a broad high valley between rock walls, a
narrow track coming in from the lower left and climbing to a notch in the
ridge. Deep snow, a stone cairn, a small rough stone shelter with smoke; far
up the track a few loaded animals and walkers as small dark shapes.
Overcast turning to snow.

    blender -b --factory-startup -P scripts/a09_pass.py -- --preview

Batch 5 rebuild (requests 15 and 20):
- the `wide` lens, as the other wide views use, from a little height on the
  valley side, so the two slopes no longer bend into a funnel and the track
  does not curl (the batch 3 camera stood on a narrow floor between 380 m
  walls, which made the funnel even on the 40 mm lens);
- the track enters at the lower left and leads to the notch;
- the lower third is plain drifted snow with nothing in it;
- the animals are mostly one-humped camels and mules, with one two-humped.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C          # noqa: E402
import kit_figures as F     # noqa: E402
import kit_props as P       # noqa: E402
import kit_terrain as T     # noqa: E402
import kit_models as KM     # noqa: E402
import numpy as np          # noqa: E402

NOTCH_Y = 1700.0
NOTCH_Z = 240.0
CAM = (14.0, -40.0)          # on the right-hand valley side, a little up
CAM_EYE = 16.0
LOOK_AT = (-10.0, NOTCH_Y, NOTCH_Z - 40.0)
EXPOSURE = -0.65


def track_x(Y):
    """The track: from the lower left it bends gently to the valley's middle
    and on up to the notch. No loops."""
    Y = np.asarray(Y, dtype=float)
    # a gentle S in the middle distance so the caravan strings out across the
    # frame instead of stacking up behind itself
    return (-34.0 * np.exp(-np.maximum(Y, 0) / 260.0)
            + 26.0 * np.sin((Y - 150.0) / 260.0) * np.exp(-np.maximum(Y, 0) / 1400.0) - 6.0)


def valley_x(Y):
    return 8.0 * np.sin(np.asarray(Y, dtype=float) / 400.0) - 6.0


def floor_z(Y):
    t = np.clip(Y / NOTCH_Y, 0, 1)
    return NOTCH_Z * t ** 1.5 - np.maximum(Y - NOTCH_Y, 0) * 0.30


def pass_fn(X, Y):
    t = np.clip(Y / NOTCH_Y, 0, 1)
    floor = floor_z(Y)
    dx = np.abs(X - valley_x(Y))
    # a broad U: a wide snow floor, then slopes that steepen into rock walls
    half = 330.0 - 170.0 * t ** 1.2
    u = np.clip((dx - half * 0.40) / (half * 2.2), 0, 1)
    # walls are lower toward the notch, so the notch is a saddle, not a slot
    tall = 430.0 * (1.0 - 0.30 * t ** 2)
    walls = tall * (u * u * (3 - 2 * u)) ** 1.1
    # the ridgeline: peaks and saddles along each side
    crest = 1.0 + 0.45 * T.fbm(X * 0.6, Y, 650.0, 3, 97)
    # buttresses and gullies cut into the walls, so snow lodges in streaks
    rough = (150.0 * T.ridged(X, Y * 0.7, 230.0, 6, 91) + 30.0 * T.ridged(X, Y, 50.0, 4, 93)) * u ** 0.8
    # soft drifts on the floor (low, broad, never lumps in the foreground)
    drifts = 2.5 * T.fbm(X, Y, 60.0, 3, 92) * (1 - u)
    groove = -0.35 * np.exp(-((X - track_x(Y)) / 1.5) ** 2)
    # the far ridge across the head of the valley, with the notch cut in it
    b = np.clip((Y - NOTCH_Y - 120.0) / 500.0, 0, 1)
    gap = np.clip((np.abs(X - float(track_x(NOTCH_Y))) - 25.0) / 260.0, 0, 1)
    back = 420.0 * (b * b * (3 - 2 * b)) * (0.12 + 0.88 * gap ** 0.8) * (1 + 0.3 * T.fbm(X, Y, 300.0, 3, 98))
    return floor + walls * crest + rough + drifts + groove + back


def hut(name, x, y, z, rock):
    """A small rough stone shelter, half buried in drifts, smoke from the
    roof."""
    parts = []
    w, d, h = 5.0, 4.0, 2.4
    parts.append(P.block(name + "_walls", (w, d, h), rock, chip=0.5, salt=901))
    roof = P.block(name + "_roof", (w + 0.6, d + 0.6, 0.45), rock, chip=0.15, salt=902)
    roof.location.z = h - 0.1
    parts.append(roof)
    snow = P.block(name + "_snowcap", (w + 0.7, d + 0.7, 0.35), C.M("snow_ground"), chip=0.3, salt=903)
    snow.location.z = h + 0.3
    parts.append(snow)
    # drift banked against the walls
    bank = P.heap(name + "_bank", 3.6, 1.3, mat=C.M("snow_ground"), salt=904)
    bank.location = (1.2, 1.0, 0.0)
    parts.append(bank)
    door = C.box_mesh(name + "_door", (0.9, 0.1, 1.4), (0.8, -d / 2 - 0.02, 0.7), C.M("dark", colour=(0.02, 0.018, 0.015)))
    parts.append(door)
    g = P.group(name, parts, (x, y, z - 0.4), math.radians(-18))
    T.smoke(name + "_smoke", (x - 1.0, y + 0.5, z + h + 0.5), height=20.0, width=4.0, drift=(8.0, 3.0),
            density=1.2, colour=(0.42, 0.42, 0.44))
    return g


def cairn(name, x, y, z, rock):
    """A traveller's cairn: a rough cone of piled stones, snow lodged on top."""
    r = C.rng(931)
    k = 0
    for lvl, (n, rad, s0) in enumerate(((9, 0.75, 0.55), (6, 0.5, 0.45), (4, 0.28, 0.38), (1, 0.0, 0.32))):
        for i in range(n):
            a = 2 * math.pi * i / n + r.uniform(-0.3, 0.3)
            b = P.block("%s_%d" % (name, k), (s0 * r.uniform(0.9, 1.4), s0 * r.uniform(0.8, 1.1), s0 * 0.75), rock,
                        chip=0.1, salt=940 + k)
            b.location = (x + math.cos(a) * rad, y + math.sin(a) * rad, z - 0.1 + lvl * 0.36)
            b.rotation_euler = (r.uniform(-0.25, 0.25), r.uniform(-0.25, 0.25), r.uniform(0, 3))
            k += 1
    cap = P.heap(name + "_snow", 0.32, 0.14, mat=C.M("snow_ground"), salt=949)
    cap.location = (x, y, z + 1.35)


def track_strip(h, y0=-60.0):
    """The trodden track: a narrow band of packed, greyer snow following the
    groove up toward the notch. Its edges are soft (a ramp of three strips),
    not a hard line."""
    tm = C._NB("trodden")
    tm.set(Base_Color=(0.60, 0.61, 0.64), Roughness=0.9)
    ys = np.linspace(y0, NOTCH_Y, 900)
    verts, faces = [], []
    for i, y in enumerate(ys):
        x = float(track_x(y))
        w = 0.55 + 0.18 * math.sin(y / 9.0) + 0.08 * math.sin(y / 2.3)
        for s in (-1, 1):
            verts.append((x + s * w, y, h(x + s * w, y) + 0.03))
        if i:
            a = 2 * (i - 1)
            faces.append((a, a + 1, a + 3, a + 2))
    return C.mesh_object("Track", verts, faces, tm.m)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    KM.sky_photo("snow_field_puresky", sun_turn=30.0, strength=1.0)      # a photographed snowy overcast
    C.haze(0.0007, (0.80, 0.82, 0.86), 0.2, extent=5000.0, top=1400.0)
    gob, Z = T.heightfield("Pass", -1300, 1300, -120, 2600, 560, 700, pass_fn,
                           T.rock_snow_mat(slope=0.58, drift=0.35, snow_col=(0.76, 0.79, 0.84)), py=1.8)
    h = lambda x, y: T.sample(Z, gob, x, y)
    zc = h(*CAM)
    cam = C.camera("wide", (CAM[0], CAM[1], zc + CAM_EYE), LOOK_AT)
    rock = C.M("rock", scale=0.5)
    track_strip(h)
    # the cairn stands beside the track where it leaves the lower third
    cx, cy = float(track_x(150.0)) + 4.0, 150.0
    cairn("Cairn", cx, cy, h(cx, cy), rock)
    hx, hy = float(track_x(330.0)) + 26.0, 330.0
    hut("Hut", hx, hy, h(hx, hy), rock)
    # far up the track: mostly one-humped camels and mules, one two-humped,
    # a few walkers
    dark = C.M("dark", colour=(0.04, 0.035, 0.03))
    seq = ["fig", "camel1", "camel1", "mule", "fig", "camel2", "mule", "camel1", "mule", "fig"]
    for k, kind in enumerate(seq):
        y = 360.0 + k * 7.0
        x = float(track_x(y))
        hd = math.atan2(1.0, float(track_x(y + 1)) - x)
        if kind == "fig":
            ob = F.cloaked_figure("Walker%d" % k, dark, 1.7)
        elif kind == "camel1":
            ob = F.camel("Camel%d" % k, 1, dark, height=2.0, load="bales")
        elif kind == "camel2":
            ob = F.camel("Camel%d" % k, 2, dark, height=2.0, load="bales")
        else:
            ob = F.mule("Mule%d" % k, dark, 1.4)
        F.place(ob, (x, y, h(x, y) - 0.2), hd, cam)
    # boulders breaking the snow in the middle distance only (the lower
    # third stays plain)
    for i, tid in enumerate(("namaqualand_boulder_02", "namaqualand_boulder_03", "namaqualand_boulder_05")):
        KM.scatter(tid, 10, (-330, 300, 260, 1300), h, 9200 + i, scale=(2.0, 4.0),
                   avoid=lambda x, y: abs(x - valley_x(y)) < 120.0, name="Boulder%d" % i)
    T.flakes("Snowfall", cam, n=30000, near=8.0, far=220.0, size=0.016, seed=95)
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("mountain-pass")
    C.write_log("a09")


main()
