"""Inventory icons: each item alone on a transparent background, 320px."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
OUTD = os.path.join(OUT, "items"); os.makedirs(OUTD, exist_ok=True)
def setup():
    sc = reset(res=(320, 320), samples=64)
    sc.render.film_transparent = True
    world_hdri("school_hall", 1.0)
    area("Key", (0.5, -0.6, 0.9), (0.6, 0.6), 18, rot=(50, 0, 35))
    area("Rim", (-0.6, 0.5, 0.6), (0.5, 0.5), 8, rot=(-60, 0, -130))
    return sc
def shoot(name, build, cam_d=0.5, target=(0, 0, 0.03), lens=60, height=0.35):
    setup(); build()
    camera((0, -cam_d, height), target, lens=lens)
    bpy.context.scene.render.filepath = os.path.join(OUTD, name + ".png")
    bpy.ops.render.render(write_still=True)
shoot("ladle", lambda: ladle("L", (-0.08, 0, 0.0), rot=(0, 0, 20), s=1.0), cam_d=0.55, target=(0.03, 0, 0.08), height=0.3)
def pudding():
    cyl("Cup", 0.035, 0.05, (0, 0, 0), flat("CupPlastic", (0.92, 0.9, 0.85), rough=0.3), r2=0.042)
    cyl("Lid", 0.044, 0.003, (0, 0, 0.05), flat("Foil", (0.85, 0.75, 0.4), rough=0.25, metal=1.0))
    plane("Lab", 0.06, 0.022, (0, -0.0385, 0.025), flat("PudLab", (0.4, 0.2, 0.1), rough=0.4)).rotation_euler[0] = math.radians(90 - 7)
shoot("pudding", pudding, cam_d=0.3, target=(0, 0, 0.028), height=0.17)
def acorn():
    sphere("Nut", 0.02, (0, 0, 0.022), flat("AcornNut", (0.55, 0.32, 0.12), rough=0.35, coat=0.4), scale=(1, 1, 1.3))
    sphere("Cap", 0.022, (0, 0, 0.042), pbr("rough_concrete", 0.02, tint=(0.35, 0.25, 0.15), tint_mix=0.8, name="AcornCap"), scale=(1, 1, 0.55))
    cyl("Stem", 0.003, 0.012, (0, 0, 0.052), flat("Stem", (0.3, 0.2, 0.1), rough=0.6))
shoot("acorn", acorn, cam_d=0.22, target=(0, 0, 0.03), height=0.08)
def ticket():
    p = plane("T", 0.12, 0.058, (0, 0, 0.001), image_mat(os.path.join(TEX, "ticket.png"), alpha=False, rough=0.6)); p.rotation_euler = (math.radians(0), 0, math.radians(12))
shoot("ticket", ticket, cam_d=0.12, target=(0, 0, 0), height=0.2, lens=50)
def note():
    p = plane("N", 0.09, 0.07, (0, 0, 0.001), image_mat(os.path.join(TEX, "squirrel_note.png"), alpha=False, rough=0.7)); p.rotation_euler = (0, 0, math.radians(-8))
shoot("note", note, cam_d=0.1, target=(0, 0, 0), height=0.16, lens=50)
def bone():
    b = flat("BoneWhite", (0.88, 0.84, 0.74), rough=0.5)
    cyl("Shaft", 0.018, 0.2, (-0.1, 0, 0.03), b, rot=(0, 90, 0))
    for sx in (-1, 1):
        for sy in (-1, 1): sphere("K", 0.026, (sx * 0.105, sy * 0.018, 0.03), b)
shoot("bone", bone, cam_d=0.5, target=(0, 0, 0.03), height=0.25)
print("ITEMS DONE")
