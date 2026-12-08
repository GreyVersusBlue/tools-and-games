import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv
reset(res=(1600, 900), samples=140)
world_hdri(None, 0.0, color=(0, 0, 0))
W, D, H = 6.0, 4.0, 2.8
floor = pbr("concrete_floor_worn_001", 1.6, tint=(0.25, 0.26, 0.28), tint_mix=0.5, name="BellFloor")
wall = pbr("metal_plate", 1.2, tint=(0.24, 0.26, 0.29), tint_mix=0.5, name="BellWall")
ceil = pbr("rough_concrete", 2.0, hue_shift=(0.5, 0.3, 0.3), name="BellCeil")
room_shell(W, D, H, floor, wall, ceil)
cam = camera((0.0, -1.5, 1.5), (0.0, D, 1.25), lens=21)
steel = flat("PanelSteel", (0.32, 0.34, 0.37), rough=0.35, metal=0.8)
dark = flat("PanelDark", (0.08, 0.09, 0.1), rough=0.4, metal=0.5)
# the big control panel
pn = G("Panel", (0.0, D, 0), 0)
box("P_body", (2.6, 0.6, 2.2), (0, -0.3, 0), steel, bevel=0.02, parent=pn)
box("P_face", (2.4, 0.02, 1.6), (0, -0.61, 0.45), dark, parent=pn)
plane("P_sign", 2.0, 0.43, (0, -0.625, 1.85), image_mat(os.path.join(TEX, "do_not_ring.png"), emit=0.4, alpha=False), parent=pn)
random.seed(3)
for i in range(12):
    for j in range(3):
        c = random.choice([(1, 0.1, 0.05), (0.1, 1, 0.2), (1, 0.7, 0.1)])
        on = random.random() < 0.5
        box(f"P_led{i}{j}", (0.03, 0.01, 0.03), (-1.05 + i * 0.19, -0.625, 0.65 + j * 0.12), flat(f"Led{c}{on}", c, rough=0.3, emit=c, emit_strength=8 if on else 0.2), parent=pn)
for i in range(6):
    cyl(f"P_sw{i}", 0.025, 0.04, (-0.9 + i * 0.36, -0.62, 1.25), M()["chrome"], rot=(90, 0, 0), parent=pn)
    box(f"P_tog{i}", (0.012, 0.06, 0.012), (-0.9 + i * 0.36, -0.67, 1.27), M()["chrome"], rot=(-30, 0, 0), parent=pn)
# THE BIG BELL BUTTON on a pedestal
bt = G("BigButton", (0.0, 2.3, 0), 0)
cyl("BB_ped", 0.22, 1.0, (0, 0, 0), flat("Yellow", (0.85, 0.65, 0.05), rough=0.4), parent=bt)
for k in range(8): box(f"BB_stripe{k}", (0.46, 0.46, 0.06), (0, 0, 0.05 + k * 0.12), dark, rot=(0, 0, 45), parent=bt) if False else None
cyl("BB_collar", 0.2, 0.06, (0, 0, 1.0), dark, parent=bt)
sphere("BB_cap", 0.17, (0, 0, 1.06), flat("BigRed", (0.75, 0.03, 0.02), rough=0.15, coat=0.8), scale=(1, 1, 0.55), parent=bt)
point("BB_glow", (0, -0.2, 1.4), 25, (1, 0.25, 0.15), radius=0.1)
tag("bell_button", bt)
# monitor (left)
mon = G("BellMon", (-W / 2, 3.0, 1.1), 90)
box("BM_box", (0.7, 0.1, 0.55), (0, -0.05, 0), dark, parent=mon)
plane("BM_scr", 0.62, 0.46, (0, -0.102, 0.275), image_mat(os.path.join(TEX, "bell_monitor.png"), emit=1.2, alpha=False), parent=mon)
# printout taped on right wall
po = G("Printout", (W / 2, 2.2, 1.45), -90)
plane("PO_sheet", 0.32, 0.42, (0, -0.004, 0), image_mat(os.path.join(TEX, "bell_printout.png"), alpha=False, rough=0.7), parent=po)
for sx in (-1, 1): plane("PO_tape", 0.07, 0.025, (sx * 0.13, -0.006, 0.2), flat("Tape", (0.9, 0.88, 0.75), rough=0.4, alpha=0.7), parent=po)
tag("printout", po)
# old radio on a crate (left front)
box("RadioTable", (0.8, 0.5, 0.7), (-1.7, 1.5, 0), flat("PanelDark", (0.08, 0.09, 0.1), rough=0.4, metal=0.5))
rd = import_ph("vintage_radio_transceiver", (-1.7, 1.5, 0.7), rot=20, width=0.5)
tag("radio", rd)
# a real mechanical bell on the wall + conduit
bl = G("WallBell", (1.8, D, 2.2), 0)
cyl("Bell_cup", 0.05, 0.12, (0, -0.15, -0.12), flat("BellBrass", (0.85, 0.62, 0.28), rough=0.25, metal=1.0), r2=0.2, rot=(90, 0, 0), parent=bl) if False else None
sphere("Bell_dome", 0.18, (0, -0.12, 0), flat("BellBrass", (0.85, 0.62, 0.28), rough=0.25, metal=1.0), scale=(1, 0.5, 1), parent=bl)
for k in range(4): pipe(f"Conduit{k}", (-W / 2, D - 0.08 - k * 0.07, 2.55 - k * 0.05), (W / 2, D - 0.08 - k * 0.07, 2.55 - k * 0.05), 0.02, dark)
cg = import_ph("caged_hanging_light", (0, 1.6, H - 0.5), height=0.5)
point("Bulb", (0, 1.6, H - 0.5), 70, (1, 0.8, 0.55), radius=0.03)
area("Fill", (0, -1.0, 2.4), (3, 1.5), 15, (0.6, 0.7, 1.0), rot=(-30, 0, 0))
render("bellroom", preview=PREVIEW)
