import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv
reset(res=(1600, 900), samples=110)
world_hdri("school_quad", 1.4, rot=250)
W, D, H = 8.0, 6.0, 3.1
floor = pbr("concrete_floor_worn_001", 2.0, tint=(0.62, 0.56, 0.48), tint_mix=0.5, name="ArtFloor")
wall = pbr("concrete_block_wall", 1.6, tint=(0.92, 0.86, 0.72), tint_mix=0.5, bump=0.6, name="ArtBlock")
ceil = tex_mat("Ceil", "ceiling_tile.png", scale=1.2, rough=0.9, bump_png="ceiling_tile_bump.png", bump=0.15)
room_shell(W, D, H, floor, wall, ceil, back_holes=[(-0.4, 1.4, 1.0, 2.5), (1.8, 3.6, 1.0, 2.5)])
baseboards(W, D)
fluorescent_grid(W, D, H, nx=2, ny=2, energy=50, y0=0.0)
cam = camera((0.0, -1.7, 1.6), (0.0, D, 1.2), lens=20)
for i, x in enumerate((0.5, 2.7)): window(f"WinA{i}", 1.8, 1.5, (x, D, 1.0), 0, mullions=(2, 2))
sun("Sun", (50, 0, 190), energy=2.2)
# paint splats on the floor
random.seed(5)
for i in range(40):
    c = random.choice([(0.8, 0.1, 0.1), (0.1, 0.3, 0.8), (0.9, 0.75, 0.1), (0.1, 0.6, 0.2), (0.9, 0.4, 0.05)])
    cyl(f"Splat{i}", random.uniform(0.02, 0.07), 0.0015, (random.uniform(-3.5, 3.5), random.uniform(-0.5, 5.5), 0), flat(f"SplatC{c}", c, rough=0.3), verts=12).scale = (random.uniform(0.6, 1.6), 1, 1)
va = cutout("Vega", "vega-1.png", 1.6, (-1.6, 3.0, 0.08))
bin_ = box("SupplyBin", (1.0, 0.45, 0.45), (-1.6, 2.55, 0), flat("BinWood", (0.55, 0.4, 0.25), rough=0.6), bevel=0.01)
plane("BinLabel", 0.5, 0.12, (-1.6, 2.32, 0.3), image_mat(os.path.join(TEX, "supplies.png"), alpha=False))
import_ph("plastic_crate_01", (-1.75, 2.55, 0.45), rot=12, height=0.25)
for i, c in enumerate([(0.8, 0.1, 0.1), (0.1, 0.3, 0.8)]): cyl(f"Can{i}", 0.09, 0.2, (-1.3 + i * 0.25, 2.5 + i * 0.1, 0.45), flat(f"CanPaint{i}", c, rough=0.35, metal=0.4))
tag("vega", va)
es = easel("Easel", (-0.2, 3.3, 0), -15, img="painting_bruiser.png")
tag("easel", es)
# work table with the clay bone and scissors
wt = table("WorkT", 2.2, 1.0, 0.76, (1.7, 2.3, 0), 0, top=flat("ArtTable", (0.78, 0.7, 0.55), rough=0.6))
cb = clay_bone("ClayBone", (1.9, 2.25, 0.76), 20, s=1.3)
tag("clay_bone", cb)
sc_ = scissors("Scissors", (1.15, 2.1, 0.76), -30, s=1.5)
tag("scissors", sc_)
for i, c in enumerate([(0.8, 0.1, 0.1), (0.1, 0.3, 0.8), (0.9, 0.75, 0.1)]):
    cyl(f"PaintJar{i}", 0.04, 0.1, (2.4 + i * 0.1, 2.55, 0.76), flat(f"JarPaint{i}", c, rough=0.3, coat=0.4))
# squirrel posing on a stool
st = import_ph("wooden_stool_02", (0.85, 4.3, 0), rot=10, height=0.62)
sq = cutout("SquirrelArt", "squirrel-3.png", 0.3, (0.85, 4.3, 0.62))
tag("squirrel_art", sq, overlay=True)
# palette on a low cart front-left
cart = table("Cart", 0.8, 0.5, 0.6, (-2.6, 1.3, 0), 10, top=flat("CartTop", (0.5, 0.5, 0.52), rough=0.4, metal=0.5))
pl = palette("Palette", (-2.55, 1.3, 0.6), 15)
tag("palette", pl)
# walls
picture("ColorWheel", "color_wheel.png", 0.6, 0.76, (-W / 2 + 0.005, 3.0, 1.6), 90, frame=0)
for i, z in enumerate((1.95, 1.35)):
    picture(f"KidP{i}", f"kid_paint{i}.png", 0.5, 0.38, (-2.6 + i * 0.7, D - 0.005, 1.4 + 0.5 * (i % 2)), 0, frame=0)
picture("KidP2", "kid_paint2.png", 0.5, 0.38, (-1.6, D - 0.005, 1.55), 0, frame=0)
sk = box("Sink", (1.4, 0.6, 0.9), (W / 2 - 0.35, 4.6, 0), flat("SinkCab", (0.5, 0.42, 0.32), rough=0.4), rot=(0, 0, 90))
box("SinkTop", (1.45, 0.65, 0.04), (W / 2 - 0.35, 4.6, 0.9), flat("SinkSteel", (0.7, 0.7, 0.7), rough=0.25, metal=1.0), rot=(0, 0, 90))
shelf_unit("ArtShelf", 1.3, 0.4, 1.4, (-3.2, D - 0.25, 0), 0, n=3, books=True, seed=12, book_fill=0.6)
ex = door("DoorArtExit", "", (W / 2, 1.0, 0), -90, plate=False)
tag("exit_east", ex)
wall_clock("ClockA", (-W / 2, 1.6, 2.5), 90)
render("art", preview=PREVIEW)
