import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv
reset(res=(1600, 900), samples=110)
world_hdri("school_quad", 1.1, rot=330)
W, D, H = 8.0, 6.0, 3.1
floor = tex_mat("VCTOffice", "vct_office.png", scale=1.22, rough=0.25, rough_png="vct_office_rough.png", rough_mul=0.5, coat=0.4)
wall = pbr("concrete_block_wall", 1.6, tint=(0.78, 0.88, 0.84), tint_mix=0.5, bump=0.6, name="SciBlock")
ceil = tex_mat("Ceil", "ceiling_tile.png", scale=1.2, rough=0.9, bump_png="ceiling_tile_bump.png", bump=0.15)
room_shell(W, D, H, floor, wall, ceil)
baseboards(W, D)
fluorescent_grid(W, D, H, nx=2, ny=2, energy=50, y0=0.0)
cam = camera((0.0, -1.7, 1.6), (0.0, D, 1.2), lens=20)
# teacher's lab bench across the room, Pell behind it
lab_bench("Bench", (-0.4, 2.6, 0), 0, L=3.4)
pl = cutout("Pell", "pell-1.png", 1.12, (-1.5, 3.2, 0.62))
tag("pell", pl)
mc = import_ph("vintage_microscope", (-0.65, 2.55, 0.895), rot=200, height=0.42)
tag("microscope", mc)
bk = beaker("Beaker", (0.15, 2.5, 0.895), r=0.055, h=0.16, liquid=(0.2, 0.95, 0.35), glow=2.0, bubbles=16)
pt = point("BeakerGlow", (0.15, 2.4, 1.05), 4, (0.3, 1.0, 0.4), radius=0.04)
tag("beaker", bk)
beaker("Beaker2", (0.32, 2.65, 0.895), r=0.035, h=0.12, liquid=(0.2, 0.4, 0.95), glow=0.8, bubbles=0)
import_ph("bunsen_burner", (-0.2, 2.75, 0.895), height=0.18)
import_ph("chemistry_set", (-2.0, 2.7, 0.895), rot=10, width=0.5) if os.path.exists(os.path.join(PH, "model", "chemistry_set")) else None
# specimen jar with a squirrel in it (jar stays; squirrel leaves)
jar = G("Jar", (0.95, 2.55, 0.895), -10)
jm = bpy.data.materials.new("JarGlassSee"); jm.use_nodes = True; jn = jm.node_tree; jn.nodes.clear()
_o = jn.nodes.new("ShaderNodeOutputMaterial"); _t = jn.nodes.new("ShaderNodeBsdfTransparent"); _g = jn.nodes.new("ShaderNodeBsdfGlossy"); _g.inputs["Roughness"].default_value = 0.03
_m = jn.nodes.new("ShaderNodeMixShader"); _m.inputs[0].default_value = 0.12
jn.links.new(_t.outputs[0], _m.inputs[1]); jn.links.new(_g.outputs[0], _m.inputs[2]); jn.links.new(_m.outputs[0], _o.inputs["Surface"])
# a transparent shader (not refraction) so the cryptomatte pass sees the squirrel through the glass
jg = cyl("Jar_glass", 0.13, 0.36, (0, 0, 0), jm, parent=jar, verts=40)
jg.modifiers.new("sol", "SOLIDIFY").thickness = 0.003; jg.visible_shadow = False
cyl("Jar_lid", 0.135, 0.035, (0, 0, 0.36), M()["brushed"], parent=jar, verts=40)
plane("Jar_lab", 0.16, 0.085, (0, -0.132, 0.06), image_mat(os.path.join(TEX, "specimen.png"), alpha=False), parent=jar)
sq = cutout("SquirrelSci", "squirrel-1.png", 0.27, (0.95, 2.57, 0.9))
tag("squirrel_sci", sq, overlay=True)
tag("jar", jar)
# periodic table
pt_ = picture("Periodic", "periodic.png", 1.75, 1.12, (-1.6, D - 0.005, 1.95), 0, frame=0.02)
tag("periodic", pt_)
picture("Goggles", "goggles.png", 0.45, 0.58, (0.75, D - 0.005, 1.6), 0, frame=0)
# fossil display (right)
fs = G("Fossil", (2.6, 3.4, 0), -20)
box("F_plinth", (0.7, 0.7, 0.9), (0, 0, 0), flat("Plinth", (0.15, 0.15, 0.16), rough=0.4), parent=fs)
plane("F_plaque", 0.42, 0.13, (0, -0.352, 0.75), image_mat(os.path.join(TEX, "fossil_plaque.png"), alpha=False), parent=fs)
bone = flat("FossilBone", (0.36, 0.27, 0.17), rough=0.85)
fb = G("F_bone", (0, 0, 0.92)); fb.parent = fs; fb.rotation_euler = (math.radians(0), math.radians(-72), 0)
cyl("F_shaft", 0.07, 0.95, (0, 0, 0), bone, parent=fb, r2=0.06)
sphere("F_head", 0.13, (0.02, 0, 1.0), bone, scale=(1.0, 0.9, 0.8), parent=fb)
for sx in (-1, 1): sphere("F_cond", 0.11, (sx * 0.07, 0, -0.03), bone, scale=(0.9, 1.0, 0.8), parent=fb)
for k in range(3): cyl(f"F_post{k}", 0.012, 0.25, ((-0.25 + 0.25 * k), 0, 0.9), M()["brushed"], parent=fs)
tag("fossil", fs)
# back counter with sink, fume hood, student benches
lab_bench("BackBench", (2.0, D - 0.4, 0), 0, L=3.0)
box("FumeHood", (1.4, 0.7, 1.3), (-0.9 + 4.2, D - 0.4, 0.9), flat("Hood", (0.85, 0.86, 0.84), rough=0.3)) if False else None
for x in (-2.5, 1.6):
    lab_bench(f"SB{x}", (x, 4.5, 0), 0, L=1.8, d=0.7)
    for k in (-0.4, 0.4): import_ph("metal_stool_01", (x + k, 3.95, 0), height=0.62)
import_ph("industrial_microscope", (2.2, D - 0.4, 0.895), rot=180, height=0.35)
ex = door("DoorSExit", "", (-W / 2, 1.0, 0), 90, plate=False)
tag("exit_east", ex)
wall_clock("ClockS", (2.2, D, 2.5), 0)
render("science", preview=PREVIEW)
