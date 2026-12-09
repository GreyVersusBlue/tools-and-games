import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv
reset(res=(1600, 900), samples=140)
world_hdri("rogland_clear_night", 0.55, rot=20)
grass = pbr("leafy_grass", 1.5, rough_mul=1.0, name="Grass")
floor_plane("Ground", -30, 30, -5, 40, 0, grass)
cam = camera((0.0, -1.8, 1.25), (0.0, 6, 1.05), lens=26)
moon = sun("Moon", (40, 0, 160), energy=0.25, color=(0.6, 0.7, 1.0), angle=0.6)
# fence behind
fw = pbr("wood_plank_wall", 1.0, hue_shift=(0.5, 0.7, 0.5), name="FenceWood")
for k in range(-20, 21):
    box("Picket", (0.12, 0.03, 1.5), (k * 0.15, 7.0, 0), fw)
box("FenceRail", (6.5, 0.04, 0.08), (0, 6.98, 1.1), fw); box("FenceRail2", (6.5, 0.04, 0.08), (0, 6.98, 0.35), fw)
# school building behind the fence (blocks the hills)
bw = pbr("brick_wall_02", 1.4, hue_shift=(0.5, 0.8, 0.45), name="SchoolBrick")
box("SchoolWall", (80, 0.5, 6.0), (0, 30.0, 0), bw)
for i in range(-6, 7):
    lit = (i in (-3, 2, 5))
    box(f"SWin{i}", (1.4, 0.05, 1.2), (i * 3.0, 29.74, 3.4), flat("SWinLit" if lit else "SWinDark", (0.9, 0.75, 0.4) if lit else (0.02, 0.03, 0.05), rough=0.1, emit=(1, 0.75, 0.4) if lit else None, emit_strength=3 if lit else 0))
for x in (-14, -7.5, 8, 15):
    sphere("Tree", 2.0, (x, 22, 3.0), flat("TreeDark", (0.02, 0.05, 0.02), rough=0.9), scale=(1, 1, 1.4))
    cyl("Trunk", 0.18, 2.0, (x, 22, 0), flat("TrunkDark", (0.05, 0.03, 0.02), rough=0.9))
# doghouse
dh = G("Doghouse", (0.0, 3.6, 0), 0)
red = pbr("wood_plank_wall", 0.8, tint=(0.55, 0.08, 0.05), tint_mix=0.6, name="DHRed")
w, d, h = 1.4, 1.2, 0.95
box("DH_floor", (w + 0.1, d + 0.1, 0.1), (0, 0, 0), flat("DHBase", (0.2, 0.15, 0.1), rough=0.8), parent=dh)
wall_with_holes("DH_front", "x", -d / 2 - 0.05, -w / 2, w / 2, 0.1, h, 0.05, red, holes=[(-0.27, 0.27, 0.1, 0.72)])
for o in [o for o in bpy.data.objects if o.name.startswith("DH_front")]: o.parent = dh
box("DH_back", (w, 0.05, h - 0.1), (0, d / 2 - 0.025, 0.1), red, parent=dh)
for sx in (-1, 1): box("DH_side", (0.05, d, h - 0.1), (sx * (w / 2 - 0.025), 0, 0.1), red, parent=dh)
me = bpy.data.meshes.new("Gable")
me.from_pydata([(-w / 2, 0, 0), (w / 2, 0, 0), (0, 0, 0.55)], [], [(0, 1, 2)])
for y in (-d / 2 - 0.05, d / 2):
    gb = bpy.data.objects.new("DH_gable", me.copy()); bpy.context.collection.objects.link(gb); gb.parent = dh; gb.location = (0, y, h)
    gb.data.materials.append(red); gb.modifiers.new("s", "SOLIDIFY").thickness = 0.05
roofm = pbr("roof_tiles", 0.6, hue_shift=(0.5, 0.3, 0.35), name="DHRoof")
for sx in (-1, 1):
    r = box("DH_roof", (0.95, d + 0.35, 0.04), (sx * 0.36, -0.03, h + 0.24), roofm, rot=(0, sx * 37, 0), parent=dh)
box("DH_ridge", (0.08, d + 0.37, 0.06), (0, -0.03, h + 0.53), flat("Ridge", (0.1, 0.08, 0.07), rough=0.6), parent=dh)
box("DH_dark", (0.53, 0.02, 0.6), (0, -d / 2 + 0.05, 0.1), flat("DHInside", (0.01, 0.008, 0.006), rough=1.0), parent=dh)
plane("DH_sign", 0.5, 0.13, (0, -d / 2 - 0.08, h - 0.08), image_mat(os.path.join(TEX, "doghouse_sign.png"), alpha=False), parent=dh)
tag("doghouse", dh)
# lantern + warm glow
lt = import_ph("Lantern_01", (-1.05, 3.0, 0), height=0.4)
point("LanternLight", (-1.05, 3.0, 0.22), 9, (1.0, 0.65, 0.3), radius=0.05)
# glowing paw prints
paw = image_mat(os.path.join(TEX, "paw.png"), emit=6.0, name="PawGlow")
pm = bpy.data.materials["PawGlow"]; pb = pm.node_tree.nodes["Principled BSDF"]
pb.inputs["Emission Color"].default_value = (0.55, 1.0, 0.45, 1)
for o in pm.node_tree.links:
    if o.to_socket == pb.inputs["Emission Color"]: pm.node_tree.links.remove(o)
for k in range(9):
    x = 0.35 * math.sin(k * 0.9) + (0.12 if k % 2 else -0.12)
    y = 0.2 + k * 0.32
    p = plane(f"Paw{k}", 0.1, 0.1, (x, y, 0.012), paw, rot=(0, 0, 0)); p.rotation_euler = (0, 0, math.radians(180 + 10 * math.sin(k)))
    p.visible_shadow = False
# props
bowl = G("Bowl", (-0.85, 2.0, 0), 0)
cyl("Bowl_b", 0.13, 0.07, (0, 0, 0), M()["brushed"], r2=0.1, parent=bowl, verts=40)
cyl("Bowl_kib", 0.1, 0.05, (0, 0, 0.015), flat("Kibble", (0.4, 0.22, 0.1), rough=0.8), parent=bowl, verts=24)
lb = plane("Bowl_lab", 0.18, 0.04, (0, -0.122, 0.035), image_mat(os.path.join(TEX, "bowl_label.png"), alpha=False), parent=bowl); lb.rotation_euler[0] = math.radians(90 + 12)
tag("bowl", bowl)
dy = G("Diary", (0.95, 2.1, 0.0), 25)
box("Diary_b", (0.2, 0.27, 0.04), (0, 0, 0), flat("DiaryLeather", (0.35, 0.1, 0.08), rough=0.6), bevel=0.006, parent=dy)
plane("Diary_c", 0.19, 0.25, (0, 0, 0.041), image_mat(os.path.join(TEX, "diary_cover.png"), alpha=False), rot=(0, 0, 0), parent=dy)
tag("diary", dy)
tb = G("Tennis", (1.25, 3.0, 0), 0)
tm = flat("TennisBall", (0.75, 0.88, 0.12), rough=0.95)
random.seed(4)
for i in range(18):
    lvl = 0 if i < 10 else (1 if i < 15 else 2)
    sphere(f"TB{i}", 0.034, (random.uniform(-0.16, 0.16) * (1 - lvl * 0.35), random.uniform(-0.12, 0.12) * (1 - lvl * 0.35), 0.034 + lvl * 0.055), tm, parent=tb, segs=16)
tag("tennis", tb)
# shooting star
st = G("Star", (-5.0, 45.0, 13.0), 0)
sphere("StarCore", 0.35, (0, 0, 0), flat("StarGlow", (1, 1, 1), emit=(1, 0.95, 0.8), emit_strength=60), parent=st)
trail = cyl("StarTrail", 0.16, 6.0, (0, 0, 0), flat("Trail", (1, 1, 1), emit=(0.8, 0.85, 1.0), emit_strength=6, alpha=0.5), r2=0.0, rot=(0, -110, 0), parent=st)
tag("star", st)
import_ph("fern_02", (-1.6, 4.4, 0), height=0.7)
import_ph("fern_02", (1.7, 4.8, 0), rot=90, height=0.8)
render("doghouse", preview=PREVIEW)
