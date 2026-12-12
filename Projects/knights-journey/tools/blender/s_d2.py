"""S-D2: The Group Practice Rail. Set: training-yard. Light: day. Lens: table.

Camera close to the south fence of the ring, just inside it, looking east
along the top rail. Sharp in the foreground: an iron hoof pick hooked on
the rail and a braided hank of black horsehair tied with red-brown wool
draped over it. Behind, going soft: leather halters hung in a row along
the rail, a stiff brush and a curry comb on the next post top, a bench
leaning on the fence with a bucket. To the left the sand of the ring is
churned with overlapping hoofprints; far off, two horses, small and soft.

    blender -b --factory-startup -P scripts/s_d2.py -- --preview
    blender -b --factory-startup -P scripts/s_d2.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import training_yard as TY

EXPOSURE = -1.3
RAIL_Y = -TY.RY + 0.09
RAIL_TOP = 1.205
HERO = Vector((-1.45, RAIL_Y, RAIL_TOP))
CAM = (-2.15, RAIL_Y - 0.62, 1.42)
TARGET = (1.6, RAIL_Y + 2.2, 0.45)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    TY.build()
    # the hoof pick hooked over the rail by its ring, hanging on the ring side
    hp = sc.hoof_pick("HoofPick")
    hp.location = (HERO.x, RAIL_Y - 0.05, RAIL_TOP - 0.01)
    hp.rotation_euler = (0, 0, math.radians(200))
    # the braid laid over the rail, ends falling either side
    br = sc.braid("Braid", L=0.34, salt=420)
    br.location = (HERO.x - 0.26, RAIL_Y - 0.01, RAIL_TOP - 0.004)
    br.rotation_euler = (0, 0, math.radians(8))
    # halters in a row along the rail beyond the near post
    for k in range(4):
        hl = sc.halter("Halter%d" % k, salt=421 + k)
        hl.location = (-0.75 + k * 0.42, RAIL_Y - 0.05, RAIL_TOP)
    # brush and curry comb on the post top at x = 1.18
    posts = [p for p in TY.fence_posts() if abs(p[1] + TY.RY) < 0.01]
    px = min((p[0] for p in posts if p[0] > 1.6), key=lambda x: x)
    bs = sc.brush("Brush")
    bs.location = (px, -TY.RY, 1.45)
    bs.rotation_euler = (0, 0, math.radians(15))
    cc = sc.curry_comb("Curry")
    cc.location = (px + 0.05, -TY.RY + 0.03, 1.45 + 0.075)
    cc.rotation_euler = (0, 0, math.radians(-40))
    # a bench leaning on the fence with a bucket beside it
    bn = KD.bench("Bench", length=1.4, salt=426)
    bn.location = (px + 1.4, -TY.RY + 0.45, 0)
    bn.rotation_euler = (math.radians(-18), 0, 0)
    bk = KD.bucket("Bucket", salt=427)
    bk.location = (px + 0.55, -TY.RY + 0.5, 0)
    # churned sand: many crossing tracks
    r = C.rng(428)
    for k in range(9):
        y0 = -TY.RY + r.uniform(0.6, 4.5)
        path = [(-TY.RX + 1.0, y0), (-4.0, y0 + r.uniform(-1, 1)), (2.0, y0 + r.uniform(-1, 1)), (TY.RX - 1.0, y0 + r.uniform(-1, 1))]
        sc.hoof_prints("Tracks%d" % k, path, mat=C.M("packed_earth", scale=0.9, val=0.3), spacing=0.8, salt=429 + k,
                       scatter=0.05, z=0.004)
    # two horses far off in the ring
    for k, (x, y, rz, coat) in enumerate(((10.0, 6.5, 200, "bay"), (12.0, 3.5, 160, "black"))):
        hs = KF.horse("FarHorse%d" % k, coat=coat, height=1.55, head_down=0.3 * k)
        hs.location = (x, y, 0)
        hs.rotation_euler = (0, 0, math.radians(rz))
    C.light("day", sun_turn=210.0, photo=False, elev=38.0)
    C.haze(0.0015, (0.85, 0.88, 0.95), 0.4)
    return C.camera("table", CAM, TARGET, focus=(Vector(CAM) - (HERO + Vector((-0.12, 0, 0)))).length, fstop=2.8)


def main():
    C.parse_args()
    build()
    C.save_still("D2")
    C.write_log("s_d2")


main()
