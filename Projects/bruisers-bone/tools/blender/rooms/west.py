import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv

reset(res=(1600, 900), samples=110)
world_hdri("school_quad", 1.0, rot=40)
W, D, H = 5.0, 10.5, 3.0
floor = tex_mat("VCTHall", "vct_hall.png", scale=1.22, rough=0.2, rough_png="vct_hall_rough.png", rough_mul=0.45, coat=0.6)
wall = pbr("concrete_block_wall", 1.6, tint=(0.8, 0.76, 0.64), tint_mix=0.55, bump=0.6, name="HallBlock")
ceil = tex_mat("Ceil", "ceiling_tile.png", scale=1.2, rough=0.9, bump_png="ceiling_tile_bump.png", bump=0.15)
room_shell(W, D, H, floor, wall, ceil, right_holes=[(7.4, 9.6, 0, 2.6)])
floor_plane("TurnFloor", 2.5, 9, 7.2, 9.8, 0, floor)
floor_plane("TurnCeil", 2.5, 9, 7.2, 9.8, H, ceil, flip=True)
box("TurnWallA", (6.5, 0.2, H), (5.75, 7.2, 0), wall)
box("TurnWallB", (6.5, 0.2, H), (5.75, 9.8, 0), wall)
box("TurnEnd", (0.2, 2.8, H), (9.1, 8.5, 0), wall)
area("TurnLight", (5.0, 8.5, H - 0.05), (1.2, 1.2), 90, (1, 0.97, 0.92))
lockers("LockTurn", 8, (6.0, 9.8, 0), 180, color=(0.12, 0.2, 0.36), number0=1201)
navy = flat("Navy", (0.008, 0.02, 0.06), rough=0.4)
gold = flat("GoldPaint", (0.75, 0.52, 0.12), rough=0.4)
for sx in (-1, 1):
    x = sx * (W / 2 - 0.004)
    box("Stripe", (0.012, D + 3, 0.16), (x, D / 2 - 1.5, 1.22), navy)
    box("StripeG", (0.013, D + 3, 0.03), (x, D / 2 - 1.5, 1.4), gold)
box("StripeB", (W, 0.012, 0.16), (0, D - 0.006, 1.22), navy)
box("StripeBG", (W, 0.013, 0.03), (0, D - 0.007, 1.4), gold)
baseboards(W, D)
fluorescent_grid(W, D, H, nx=2, ny=4, energy=55, y0=0.0)

cam = camera((-0.2, -1.6, 1.6), (0.1, D, 1.35), lens=18)

L, R = 90, -90   # door rotations for left / right walls
lw, rw = -W / 2, W / 2
tag("door_office", door("DoorOffice", "MAIN OFFICE", (lw, 2.4, 0), L, plate_text_size=0.075))
tag("door_cafeteria", door("DoorCaf", "CAFETERIA", (lw, 6.3, 0), L, w=1.8, double=True, plate_text_size=0.08))
tag("door_library", door("DoorLib", "LIBRARY", (rw, 2.6, 0), R, plate_text_size=0.075))
tag("door_gym", door("DoorGym", "GYMNASIUM", (-1.0, D, 0), 0, w=1.9, plate_text_size=0.09, double=True, slab=flat("GymDoor", (0.06, 0.12, 0.26), rough=0.35, metal=0.4)))

# trophy case (left wall)
tc = G("Trophy", (1.35, D, 0), 0)
wood = M()["darkwood"]
box("TC_base", (1.8, 0.48, 0.75), (0, -0.24, 0), wood, parent=tc)
box("TC_top", (1.8, 0.48, 0.12), (0, -0.24, 2.05), wood, parent=tc)
box("TC_back", (1.8, 0.03, 1.3), (0, -0.015, 0.75), flat("TCBack", (0.6, 0.08, 0.06), rough=0.8), parent=tc)
for sx in (-1, 1): box("TC_side", (0.05, 0.48, 1.3), (sx * 0.875, -0.24, 0.75), wood, parent=tc)
for z in (1.15, 1.6):
    box("TC_shelf", (1.7, 0.4, 0.012), (0, -0.22, z), flat("ShelfGlass", (0.9, 0.95, 0.95), rough=0.02, transmission=1.0), parent=tc)
fg = box("TC_glass", (1.75, 0.01, 1.3), (0, -0.47, 0.75), flat("CaseGlass", (0.96, 0.98, 0.98), rough=0.0, transmission=1.0, ior=1.2), parent=tc)
fg.visible_shadow = False
for i, x in enumerate((-0.6, -0.2, 0.25, 0.6)): cup(f"cup{i}", (x, -0.25, 0.751), s=1.4 + (i % 2) * 0.6, parent=tc)
for i, x in enumerate((-0.55, -0.15, 0.2, 0.55)): figure_trophy(f"fig{i}", (x, -0.22, 1.162), s=1.3, parent=tc)
for i, x in enumerate((-0.5, 0.0, 0.5)): cup(f"cupb{i}", (x, -0.2, 1.612), s=1.8 if i == 1 else 1.2, parent=tc)
plane("TC_banner", 1.2, 0.15, (0, -0.035, 1.95), flat("TCBanner", (0.85, 0.65, 0.2), rough=0.4, metal=0.7), parent=tc)
text("TC_txt", "BULLDOG PRIDE", (0, -0.038, 1.95), size=0.09, mat=navy, font=FONT_SANS_BOLD, parent=tc)
point("TC_light", (0, 0, 0), 12, (1, 0.9, 0.75)).parent = tc
bpy.data.objects["TC_light"].location = (0, -0.25, 2.0)
tag("trophy", tc)

# bulletin board (right wall)
bb = corkboard("Bulletin", 1.5, 1.0, (rw, 4.4, 1.2), R, sheets=[
    ("lost_bone.png", 0.32, 0.42, -0.45, 0.0, 4), ("chess_club.png", 0.28, 0.36, -0.02, 0.18, -3),
    ("ladle_note.png", 0.24, 0.2, 0.4, 0.25, 6), ("bake_sale.png", 0.28, 0.36, 0.38, -0.2, -2),
    ("readathon.png", 0.22, 0.29, 0.02, -0.25, 3)])
tag("bulletin", bb)
tag("fountain", water_fountain("Fountain", (rw, 6.2, 0), R))

# other dressing
lockers("LockL", 7, (lw, 8.9, 0), L, color=(0.12, 0.2, 0.36), number0=1101)
picture("Banner", "spirit_banner.png", 2.3, 0.51, (-1.0, D - 0.005, 2.62), 0, frame=0)
sheet("NoRun", "no_running.png", 0.4, 0.4, (lw + 0.01, 4.2, 1.75), L)
exit_sign("Exit1", (-1.0, D - 0.01, 2.25), 0)
ws = sheet("SignEast", "hall_east.png", 1.1, 0.32, (1.7, 7.0, 2.5), 0)
box("SignEastBox", (1.14, 0.02, 0.36), (1.7, 7.01, 2.32), navy)
for sx in (-0.35, 0.35): cyl("SignChain", 0.004, 0.32, (1.7 + sx * 1.3, 7.01, 2.68), M()["steel"])
tag("to_east", ws, bpy.data.objects["SignEastBox"])
clk = wall_clock("Clock", (lw, 4.2, 2.45), L)
fa = import_ph("fire_alarm", (0, 0, 0), height=0.16); fe = G("FA", (rw - 0.02, 5.6, 1.25), R); fa.parent = fe
trash_can("Trash", (2.15, 6.85, 0))

render("west", preview=PREVIEW)
