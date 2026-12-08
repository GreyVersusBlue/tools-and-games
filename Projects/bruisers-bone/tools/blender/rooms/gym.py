import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv
reset(res=(1600, 900), samples=110)
world_hdri("school_quad", 0.8, rot=0)
W, D, H = 16.0, 11.0, 7.0
floor = pbr("oak_wood_planks", 1.4, rough_mul=0.35, name="GymFloor")
bpy.data.materials["GymFloor"].node_tree.nodes["Principled BSDF"].inputs["Coat Weight"].default_value = 0.7
wall = pbr("concrete_block_wall", 1.8, tint=(0.9, 0.85, 0.72), tint_mix=0.5, bump=0.6, name="GymBlock")
ceil = flat("GymDeck", (0.35, 0.35, 0.36), rough=0.7, metal=0.3)
room_shell(W, D, H, floor, wall, ceil)
cam = camera((0.0, -2.2, 1.65), (0.0, D, 2.6), lens=18)
# court lines
line = flat("CourtLine", (0.85, 0.85, 0.82), rough=0.3)
box("Mid", (0.06, D + 2, 0.002), (0, D / 2 - 1, 0), line)
me = bpy.data.meshes.new("Circle"); bm = bmesh.new(); bmesh.ops.create_circle(bm, segments=64, radius=1.8); bm.to_mesh(me); bm.free()
cr = bpy.data.objects.new("CenterCircle", me); bpy.context.collection.objects.link(cr); cr.location = (0, 4.5, 0.002)
cr.modifiers.new("sk", "SKIN")
for v in me.skin_vertices[0].data: v.radius = (0.03, 0.001)
me.materials.append(line)
box("Baseline", (W, 0.06, 0.002), (0, 9.4, 0), line)
box("Key", (3.6, 0.06, 0.002), (5.2, 6.0, 0), line)
# lower wall band
navy = flat("Navy", (0.008, 0.02, 0.06), rough=0.4)
box("Band", (W, 0.015, 2.0), (0, D - 0.008, 0), navy)
for sx in (-1, 1): box("BandS", (0.015, D + 3, 2.0), (sx * (W / 2 - 0.008), D / 2 - 1.5, 0), navy)
# trusses + rafters
steel = flat("TrussSteel", (0.3, 0.32, 0.34), rough=0.5, metal=0.7)
for y in (1.0, 4.5, 8.0):
    box("TrussTop", (W, 0.12, 0.12), (0, y, H - 0.3), steel)
    box("TrussBot", (W, 0.1, 0.1), (0, y, H - 1.3), steel)
    for k in range(17):
        x = -W / 2 + k
        box("TrussWeb", (0.05, 0.05, 1.15), (x, y, H - 1.3), steel, rot=(0, 25 if k % 2 else -25, 0))
for k in range(6):
    box("Purlin", (0.08, D + 3, 0.15), (-W / 2 + 1.5 + k * 2.6, D / 2 - 1.5, H - 0.32), steel)
for i in range(3):
    for j in range(3):
        x, y = -5 + i * 5, 1.5 + j * 3.5
        cyl("HighBay", 0.25, 0.25, (x, y, H - 1.9), flat("Lamp", (0.6, 0.6, 0.6), rough=0.3, metal=0.8), r2=0.12)
        box("HBglow", (0.4, 0.4, 0.005), (x, y, H - 1.91), flat("HBEmit", (1, 1, 1), emit=(1, 0.97, 0.9), emit_strength=8))
        area("HB", (x, y, H - 1.95), (0.6, 0.6), 650, (1, 0.96, 0.88), shape="DISK")
sq = cutout("SquirrelGym", "squirrel-4.png", 0.36, (3.6, 8.0, H - 1.2))
tag("squirrel_gym", sq, overlay=True)
# scoreboard
sb = G("Scoreboard", (0, D, 3.6), 0)
box("SB_box", (3.2, 0.25, 1.75), (0, -0.125, 0), flat("SBBlack", (0.02, 0.02, 0.025), rough=0.4), parent=sb)
plane("SB_face", 3.0, 1.6, (0, -0.252, 0.875), image_mat(os.path.join(TEX, "scoreboard.png"), emit=1.2, alpha=False), parent=sb)
tag("scoreboard", sb)
picture("GymBanner", "gym_banner.png", 3.6, 0.95, (-5.0, D - 0.02, 4.6), 0, frame=0)
picture("GymBanner2", "gym_banner2.png", 1.5, 1.0, (4.6, D - 0.02, 4.5), 0, frame=0)
# basketball hoop on the right wall
hp = G("Hoop", (W / 2, 7.0, 0), -90)
box("HP_arm", (0.1, 1.2, 0.1), (0, -0.6, 3.5), steel, parent=hp)
box("HP_board", (1.8, 0.04, 1.05), (0, -1.2, 2.9), flat("Backboard", (0.95, 0.97, 0.98), rough=0.05, transmission=0.6), parent=hp)
box("HP_sq", (0.6, 0.045, 0.45), (0, -1.21, 3.08), flat("BoardLine", (0.8, 0.2, 0.1), rough=0.4), parent=hp)
box("HP_sqi", (0.54, 0.05, 0.39), (0, -1.21, 3.11), flat("Backboard2", (0.95, 0.97, 0.98), rough=0.05), parent=hp)
me = bpy.data.meshes.new("Rim"); bm = bmesh.new(); bmesh.ops.create_circle(bm, segments=32, radius=0.23); bm.to_mesh(me); bm.free()
rim = bpy.data.objects.new("Rim", me); bpy.context.collection.objects.link(rim); rim.parent = hp; rim.location = (0, -1.47, 3.05)
rim.modifiers.new("sk", "SKIN"); rim.modifiers.new("ss", "SUBSURF")
for v in me.skin_vertices[0].data: v.radius = (0.01, 0.01)
me.materials.append(flat("RimOrange", (0.9, 0.3, 0.05), rough=0.4, metal=0.5))
cyl("Net", 0.22, 0.4, (0, -1.47, 2.65), flat("Net", (0.95, 0.95, 0.95), rough=0.8, alpha=0.6), r2=0.15, parent=hp).modifiers.new("w", "WIREFRAME").thickness = 0.008
ball = sphere("Basketball", 0.12, (W / 2 - 1.2, 6.6, 0.12), flat("BallOrange", (0.8, 0.28, 0.06), rough=0.55))
tag("hoop", hp, ball)
# climbing rope
rope = cyl("Rope", 0.025, H - 1.6, (2.2, 6.0, 0.3), flat("Rope", (0.65, 0.55, 0.38), rough=0.9), verts=12)
rope.modifiers.new("tw", "SCREW") if False else None
cyl("RopeKnot", 0.05, 0.12, (2.2, 6.0, 0.3), flat("Rope", (0.65, 0.55, 0.38), rough=0.9), verts=12)
tag("rope", rope, bpy.data.objects["RopeKnot"])
# foam ball (lumpy)
fb = sphere("FoamBall", 0.13, (-0.6, 2.6, 0.1), flat("Foam", (0.95, 0.75, 0.1), rough=0.9), scale=(1.5, 0.9, 0.75))
fb.modifiers.new("d", "DISPLACE").strength = 0.03
fb.modifiers["d"].texture = bpy.data.textures.new("lump", "CLOUDS"); fb.modifiers["d"].texture.noise_scale = 0.08
tag("foam_ball", fb)
# bleachers along left wall
bl = G("Bleachers", (-W / 2 + 1.4, 5.5, 0), 0)
bw = pbr("wood_table", 1.0, rough_mul=0.6, name="BleachWood")
for k in range(5):
    box(f"BlSeat{k}", (0.42, 7.0, 0.05), (-0.9 + k * 0.45, 0, 0.4 + k * 0.42), bw, parent=bl)
    box(f"BlRiser{k}", (0.02, 7.0, 0.42), (-1.1 + k * 0.45, 0, 0.02 + k * 0.42), flat("BlRiser", (0.15, 0.15, 0.16), rough=0.5, metal=0.6), parent=bl)
    box(f"BlStep{k}", (0.45, 7.0, 0.03), (-0.9 + k * 0.45, 0, k * 0.42), flat("BlRiser", (0.15, 0.15, 0.16), rough=0.5, metal=0.6), parent=bl)
# coach with a ball cart in front of his knees
rz = cutout("Rizzo", "rizzo-1.png", 1.55, (-2.6, 3.6, 0.32))
tag("rizzo", rz)
cart = G("BallCart", (-2.55, 3.05, 0), 0)
box("Cart_f", (1.0, 0.5, 0.06), (0, 0, 0.12), steel, parent=cart)
for sx in (-1, 1):
    for sy in (-1, 1): box("Cart_p", (0.03, 0.03, 0.6), (sx * 0.48, sy * 0.23, 0.12), steel, parent=cart)
for i in range(10):
    sphere(f"CartBall{i}", 0.12, (-0.36 + (i % 4) * 0.24, -0.1 + (i // 4) * 0.1 - 0.05, 0.32 + (i // 4) * 0.2), flat("BallOrange", (0.8, 0.28, 0.06), rough=0.55), parent=cart)
box("Cart_rail", (1.0, 0.03, 0.03), (0, -0.23, 0.7), steel, parent=cart)
ex = door("DoorGymExit", "", (-W / 2, 0.6, 0), 90, w=1.8, double=True, plate=False, slab=flat("GymDoor", (0.06, 0.12, 0.26), rough=0.35, metal=0.4))
tag("exit_west", ex)
render("gym", preview=PREVIEW)
