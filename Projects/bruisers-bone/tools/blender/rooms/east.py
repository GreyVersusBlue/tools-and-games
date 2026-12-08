import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
PREVIEW = "--preview" in sys.argv
reset(res=(1600, 900), samples=110)
world_hdri("school_quad", 1.0, rot=40)
W, D, H = 5.0, 10.5, 3.0
navy = hall(W, D, H, left_turn=(7.6, 9.8))
cam = camera((0.2, -1.6, 1.6), (-0.1, D, 1.35), lens=18)
L, R = 90, -90; lw, rw = -W / 2, W / 2
tag("door_lounge", door("DoorLounge", "TEACHERS' LOUNGE", (lw, 2.2, 0), L, plate_text_size=0.06))
tag("door_art", door("DoorArt", "ART", (lw, 4.4, 0), L, plate_text_size=0.09, slab=flat("ArtDoor", (0.7, 0.25, 0.12), rough=0.4)))
tag("door_music", door("DoorMusic", "MUSIC", (lw, 6.4, 0), L, plate_text_size=0.085))
tag("door_science", door("DoorSci", "SCIENCE LAB", (rw, 2.4, 0), R, plate_text_size=0.07))
tag("door_nurse", door("DoorNurse", "NURSE", (rw, 4.9, 0), R, plate_text_size=0.09))
tag("door_boiler", door("DoorBoiler", "BOILER ROOM", (0.9, D, 0), 0, dark=True, plate_text_size=0.075))
sheet("Authorized", "authorized.png", 0.42, 0.3, (0.9, D - 0.06, 1.3), 0)
# lockers (right wall, far section) with the sticker locker
lk = lockers("LockE", 12, (rw, 8.2, 0), R, color=(0.12, 0.2, 0.36), number0=1131)
# locker index 7 = 1138; local x of that door
x7 = -12 * 0.305 / 2 + 0.305 * 7.5
for nm, img, w, h, dx, z, t in [("St1", "st_naps.png", 0.18, 0.1, 0.0, 1.35, 8), ("St2", "st_star.png", 0.08, 0.08, -0.06, 1.15, 0), ("St3", "st_dog.png", 0.19, 0.07, 0.02, 1.55, -5)]:
    s = plane("Lk" + nm, w, h, (x7 + dx, -0.02, z), image_mat(os.path.join(TEX, img), rough=0.4), parent=lk); s.rotation_euler[1] = math.radians(t)
x3 = -12 * 0.305 / 2 + 0.305 * 3.5
plane("LkSci", 0.25, 0.11, (x3, -0.02, 1.4), image_mat(os.path.join(TEX, "st_sci.png"), rough=0.4), parent=lk)
tag("lockers", lk)
fa = import_ph("fire_alarm", (0, 0, 0), height=0.2); fe = G("FA", (rw - 0.02, 6.1, 1.3), R); fa.parent = fe
tag("fire_alarm", fe)
wf = import_ph("WetFloorSign_01", (0.75, 3.6, 0), rot=200, height=0.62)
tag("wet_floor", wf)
tag("trash", trash_can("Trash", (-1.95, 3.3, 0)))
hs = hanging_sign("SignWest", "hall_west_sign.png", (-1.7, 7.4, 2.5), rot=0)
tag("to_west", hs)
picture("ArtWork1", "kid_art1.png", 0.6, 0.45, (lw + 0.01, 3.3, 1.75), L, frame=0.02, frame_mat=flat("FrameRed", (0.6, 0.08, 0.05), rough=0.4))
picture("ArtWork2", "kid_art2.png", 0.6, 0.45, (lw + 0.01, 5.35, 1.75), L, frame=0.02, frame_mat=flat("FrameBlue", (0.08, 0.2, 0.6), rough=0.4))
sheet("ScienceFair", "science_fair.png", 0.42, 0.55, (rw - 0.01, 3.7, 1.7), R)
exit_sign("Exit1", (0.9, D - 0.01, 2.35), 0)
wall_clock("Clock", (rw, 3.7, 2.5), R)
sheet("Spirit2", "go_bulldogs.png", 1.6, 0.45, (-1.0, D - 0.01, 1.85), 0)
render("east", preview=PREVIEW)
