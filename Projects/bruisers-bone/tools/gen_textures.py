"""Procedural school textures + all printed signs (system python + PIL)."""
import os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageOps
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures")
F = "/usr/share/fonts/truetype/"
def font(name, size):
    p = {"sans": "liberation/LiberationSans-Regular.ttf", "bold": "liberation/LiberationSans-Bold.ttf",
         "narrow": "liberation/LiberationSansNarrow-Bold.ttf", "serif": "liberation/LiberationSerif-Bold.ttf",
         "serifr": "liberation/LiberationSerif-Regular.ttf", "mono": "liberation/LiberationMono-Bold.ttf",
         "hand": "ubuntu/Ubuntu-MI.ttf", "dv": "dejavu/DejaVuSans-BoldOblique.ttf", "chalk": "ubuntu/Ubuntu-M.ttf", "lato": "lato/Lato-Black.ttf"}[name]
    full = F + p
    if not os.path.exists(full):
        import glob; c = glob.glob(F + "**/" + os.path.basename(p), recursive=True)
        full = c[0] if c else F + "dejavu/DejaVuSans-Bold.ttf"
    return ImageFont.truetype(full, size)
def noise(w, h, sigma=40, blur=0):
    n = Image.effect_noise((w, h), sigma)
    return n.filter(ImageFilter.GaussianBlur(blur)) if blur else n
def save(im, name): im.save(os.path.join(OUT, name)); print(name, im.size)
random.seed(7)

# ---- acoustic ceiling: 1024px = 1.2m x 1.2m (two 0.6x1.2 tiles)
w = 1024; im = Image.new("L", (w, w), 232)
fiss = noise(w, w, 60, 1.2); im = ImageChops.multiply(im.convert("RGB"), Image.merge("RGB", [fiss.point(lambda v: 200 + v // 5)] * 3)).convert("L")
d = ImageDraw.Draw(im)
for _ in range(2600):
    x, y = random.randrange(w), random.randrange(w); l = random.randint(2, 7)
    d.line([(x, y), (x + random.randint(-l, l), y + random.randint(-l, l))], fill=random.randint(150, 195), width=1)
im = im.convert("RGB")
d = ImageDraw.Draw(im)
for x in (0, w // 2): d.rectangle([x - 6, 0, x + 6, w], fill=(238, 238, 236))
d.rectangle([0, -6, w, 6], fill=(238, 238, 236)); d.rectangle([0, w - 6, w, w], fill=(238, 238, 236))
save(im.convert("RGB"), "ceiling_tile.png")
bump = im.convert("L").filter(ImageFilter.GaussianBlur(1)); save(bump, "ceiling_tile_bump.png")

# ---- VCT floor: 1024px = 4x4 tiles of 12in (1.22m)
def vct(name, palette, accent=None, n=4, seed=3):
    random.seed(seed); w = 1024; t = w // n
    im = Image.new("RGB", (w, w))
    for i in range(n):
        for j in range(n):
            c = random.choice(palette)
            if accent and random.random() < 0.12: c = accent
            tile = Image.new("RGB", (t, t), c)
            sp = noise(t, t, 70, 0.6).point(lambda v: 255 if v > 205 else (0 if v < 40 else 128))
            dark = Image.new("RGB", (t, t), tuple(int(x * 0.72) for x in c)); light = Image.new("RGB", (t, t), tuple(min(255, int(x * 1.12)) for x in c))
            tile = Image.composite(dark, tile, sp.point(lambda v: 255 if v == 0 else 0))
            tile = Image.composite(light, tile, sp.point(lambda v: 255 if v == 255 else 0))
            mott = noise(t, t, 30, 8).point(lambda v: 118 + v // 8)
            tile = ImageChops.multiply(tile, Image.merge("RGB", [mott] * 3)).point(lambda v: min(255, int(v * 1.95)))
            im.paste(tile, (i * t, j * t))
    d = ImageDraw.Draw(im)
    for k in range(n + 1):
        d.line([(k * t, 0), (k * t, w)], fill=(160, 152, 138), width=1); d.line([(0, k * t), (w, k * t)], fill=(160, 152, 138), width=1)
    save(im, name)
    r = Image.new("L", (w, w), 90); dd = ImageDraw.Draw(r)
    for k in range(n + 1):
        dd.line([(k * t, 0), (k * t, w)], fill=200, width=3); dd.line([(0, k * t), (w, k * t)], fill=200, width=3)
    r = ImageChops.add(r, noise(w, w, 25, 20).point(lambda v: v // 3)); save(r, name.replace(".png", "_rough.png"))
vct("vct_hall.png", [(214, 206, 188), (205, 197, 178), (220, 214, 198)], accent=(104, 118, 132), seed=3)
vct("vct_caf.png", [(222, 214, 196), (212, 204, 184), (226, 220, 204)], accent=(176, 54, 46), seed=5)
vct("vct_nurse.png", [(214, 226, 222), (196, 212, 207)], seed=9)
vct("vct_office.png", [(150, 160, 170), (165, 174, 182), (138, 148, 158)], seed=11)

# ---- cork
random.seed(2); w = 768
base = Image.new("RGB", (w, w), (176, 128, 80))
n1 = noise(w, w, 80, 0.7); n2 = noise(w, w, 60, 3)
dark = Image.new("RGB", (w, w), (110, 72, 40)); light = Image.new("RGB", (w, w), (206, 160, 108))
im = Image.composite(dark, base, n1.point(lambda v: 255 if v < 70 else 0))
im = Image.composite(light, im, n1.point(lambda v: 255 if v > 190 else 0))
im = ImageChops.multiply(im, Image.merge("RGB", [n2.point(lambda v: 190 + v // 4)] * 3)).point(lambda v: min(255, int(v * 1.25)))
save(im, "cork.png")

# ================= SIGNS / POSTERS =================
def paper(w, h, bg=(250, 248, 240), grain=6):
    im = Image.new("RGB", (w, h), bg)
    if grain:
        n = noise(w, h, 30, 1).point(lambda v: 255 - grain + (v * grain) // 255)
        im = ImageChops.multiply(im, Image.merge("RGB", [n] * 3))
    return im
def flow(im, lines, pad=0.08, top=None, gap=0.25):
    d = ImageDraw.Draw(im); W, H = im.size
    items = []
    for ln in lines:
        txt, fn, sz, col = ln[:4]; al = ln[4] if len(ln) > 4 else "c"
        f = font(fn, int(sz * H / 100))
        bb = d.multiline_textbbox((0, 0), txt, font=f, spacing=int(f.size * 0.15), align={"c": "center", "l": "left"}[al])
        items.append((txt, f, col, al, bb))
    total = sum(b[3] - b[1] for *_, b in items) + gap * sum(i[1].size for i in items[:-1])
    y = (H - total) / 2 if top is None else top * H
    for txt, f, col, al, bb in items:
        x = (W - (bb[2] - bb[0])) / 2 - bb[0] if al == "c" else pad * W
        d.multiline_text((x, y - bb[1]), txt, font=f, fill=col, spacing=int(f.size * 0.15), align={"c": "center", "l": "left"}[al])
        y += (bb[3] - bb[1]) + gap * f.size
    return im
def sign(name, w, h, lines, bg=(250, 248, 240), grain=6, border=None, **kw):
    im = paper(w, h, bg, grain)
    if border: ImageDraw.Draw(im).rectangle([border[1] // 2, border[1] // 2, w - border[1] // 2 - 1, h - border[1] // 2 - 1], outline=border[0], width=border[1])
    save(flow(im, lines, **kw), name)

SCHOOL = "MAPLE HOLLOW"
sign("lost_bone.png", 600, 780, [("LOST:", "bold", 13, (200, 20, 20)), ("BONE", "lato", 22, (200, 20, 20)),
     ("answers to “Bone”", "hand", 6.5, (40, 40, 40)), ("REWARD:\none (1) lick", "hand", 7, (40, 40, 40)), ("- Bruiser", "hand", 6, (90, 60, 30))], bg=(255, 252, 235))
sign("chess_club.png", 600, 780, [("CHESS CLUB", "bold", 10, (20, 40, 90)), ("♞ ♛ ♜", "sans", 12, (20, 20, 20)),
     ("Now with 30%\nfewer pieces\nmissing!", "bold", 6.5, (30, 30, 30)), ("Tues & Thurs\nRoom 114", "sans", 5, (60, 60, 60))], bg=(220, 236, 250))
sign("ladle_note.png", 500, 420, [("Has anyone seen\nmy LADLE??", "hand", 12, (30, 30, 120)), ("big, metal, my favorite", "hand", 7, (30, 30, 120)), ("— Dottie", "hand", 9, (30, 30, 120))], bg=(255, 246, 150))
sign("spirit_banner.png", 1800, 400, [("HOME OF THE BULLDOGS", "lato", 34, (245, 200, 80)), (SCHOOL + " MIDDLE SCHOOL", "bold", 15, (255, 255, 255))], bg=(24, 52, 92), grain=4)
sign("hall_west.png", 900, 260, [("← WEST HALL", "bold", 48, (255, 255, 255)), ("Office • Cafeteria • Library • Gym", "sans", 17, (220, 225, 235))], bg=(30, 60, 100), grain=0)
sign("hall_east.png", 900, 260, [("EAST HALL →", "bold", 48, (255, 255, 255)), ("Lounge • Art • Music • Science • Nurse", "sans", 15, (220, 225, 235))], bg=(30, 60, 100), grain=0)
sign("bake_sale.png", 600, 780, [("BAKE\nSALE", "lato", 16, (160, 60, 20)), ("Friday • Cafeteria", "bold", 6, (60, 40, 20)), ("All proceeds go to\nnew band uniforms", "sans", 4.5, (60, 40, 20)), ("(the old ones\nare plaid)", "hand", 5, (90, 60, 40))], bg=(255, 228, 196))
sign("readathon.png", 600, 780, [("READ-A-THON", "bold", 9, (255, 255, 255)), ("\U0001F4DA", "sans", 1, (0, 0, 0)), ("Goal:\n10,000 pages", "lato", 9, (255, 240, 120)), ("Current total:\n412", "bold", 6, (255, 255, 255)), ("(we believe in you)", "hand", 5, (230, 230, 255))], bg=(70, 50, 140))
sign("no_running.png", 500, 500, [("PLEASE", "bold", 12, (20, 20, 20)), ("WALK", "lato", 24, (200, 20, 20)), ("in the halls", "bold", 9, (20, 20, 20))], bg=(255, 220, 40), border=((20, 20, 20), 18), grain=2)
sign("hall_west_sign.png", 900, 260, [("← WEST HALL", "bold", 48, (255, 255, 255)), ("Office • Cafeteria • Library • Gym", "sans", 15, (220, 225, 235))], bg=(30, 60, 100), grain=0)
# locker 1138 stickers
def sticker(name, txt, fg, bg, w=360, h=200, fn="lato", sz=30, shape="round"):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if shape == "round": d.rounded_rectangle([4, 4, w - 5, h - 5], radius=h // 3, fill=bg, outline=(255, 255, 255), width=8)
    else: d.ellipse([4, 4, w - 5, h - 5], fill=bg, outline=(255, 255, 255), width=8)
    f = font(fn, int(h * sz / 100)); bb = d.multiline_textbbox((0, 0), txt, font=f, align="center")
    d.multiline_text(((w - bb[2]) / 2, (h - bb[3]) / 2 - bb[1] / 2), txt, font=f, fill=fg, align="center"); save(im, name)
sticker("st_naps.png", "I ♥ NAPS", (200, 20, 40), (255, 255, 255))
im = Image.open(os.path.join(OUT, "st_naps.png")); d = ImageDraw.Draw(im)
d.text((150, 52), "MATH", font=font("hand", 34), fill=(30, 30, 30)); d.line([(146, 74), (262, 70)], fill=(20, 20, 20), width=6)
d.text((175, 118), "NAPS", font=font("hand", 40), fill=(20, 20, 140))
im = Image.new("RGBA", (360, 200), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.rounded_rectangle([4, 4, 355, 195], radius=60, fill=(255, 255, 255), outline=(255, 255, 255), width=8)
d.text((30, 20), "I", font=font("lato", 70), fill=(20, 20, 20)); d.text((70, 14), "♥", font=font("sans", 80), fill=(210, 20, 40))
d.text((150, 22), "MATH", font=font("lato", 56), fill=(20, 20, 20)); d.line([(146, 58), (345, 52)], fill=(20, 20, 20), width=8)
d.text((165, 105), "NAPS", font=font("hand", 64), fill=(20, 20, 160)); save(im, "st_naps.png")
sticker("st_star.png", "★", (255, 210, 40), (40, 90, 200), 200, 200, "sans", 60, "circle")
sticker("st_dog.png", "BULLDOGS", (245, 200, 80), (20, 40, 80), 380, 140, "lato", 34)
sticker("st_sci.png", "DO NOT OPEN\nSCIENCE FAIR", (0, 0, 0), (255, 230, 40), 420, 180, "bold", 22)
sign("authorized.png", 420, 300, [("AUTHORIZED", "bold", 15, (255, 255, 255)), ("PERSONNEL ONLY", "bold", 12, (255, 255, 255)), ("(that means Gus)", "hand", 10, (255, 230, 230))], bg=(170, 20, 20), grain=2)
sign("science_fair.png", 420, 550, [("SCIENCE", "lato", 14, (20, 90, 40)), ("FAIR", "lato", 18, (20, 90, 40)), ("⚗", "sans", 14, (40, 40, 40)), ("Projects due\nFriday", "bold", 6, (40, 40, 40)), ("No live animals.\nThis means you,\nlocker 1134.", "hand", 5, (120, 30, 30))], bg=(235, 248, 230))
sign("go_bulldogs.png", 1600, 450, [("GO BULLDOGS!", "lato", 48, (245, 200, 80))], bg=(20, 40, 80), grain=3, border=((245, 200, 80), 20))
# kid art: crude crayon drawings
def kid_art(name, seed, title):
    random.seed(seed); im = paper(600, 450, (252, 250, 244), 4); d = ImageDraw.Draw(im)
    d.rectangle([0, 330, 600, 450], fill=(120, 190, 90)); d.ellipse([470, 30, 560, 120], fill=(255, 210, 40))
    for _ in range(6):
        x = random.randint(40, 500); d.rectangle([x, 220, x + 60, 330], fill=random.choice([(200, 60, 50), (60, 90, 200), (240, 160, 40)]))
        d.polygon([(x - 10, 220), (x + 30, 170), (x + 70, 220)], fill=(120, 60, 40))
    d.ellipse([230, 260, 330, 330], fill=(150, 150, 150)); d.ellipse([300, 240, 350, 290], fill=(150, 150, 150))
    d.text((20, 15), title, font=font("hand", 40), fill=(40, 40, 160)); save(im, name)
kid_art("kid_art1.png", 1, "my school")
kid_art("kid_art2.png", 4, "BRUISER!!")
def chalk(name, w, h, lines, **kw):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    im = flow(im, lines, **kw)
    a = im.getchannel("A"); n = noise(w, h, 90, 0.5).point(lambda v: 255 if v > 70 else 60)
    im.putalpha(ImageChops.multiply(a, n)); save(im, name)
CH = (240, 240, 230)
chalk("menu_chalk.png", 1400, 900, [("TODAY'S MENU", "chalk", 13, CH), ("★ Mystery Meat Monday ★", "hand", 10, (255, 230, 150)),
      ("(it is not Monday)", "hand", 6.5, CH), ("tater tots • corn • roll", "hand", 7, CH), ("pudding: ask Ms. Dottie", "hand", 6, (180, 230, 255))])
sign("milk_label.png", 400, 500, [("CHOCOLATE", "bold", 13, (255, 255, 255)), ("MILK", "lato", 22, (255, 255, 255)), ("\U0001F404", "sans", 1, (0, 0, 0)), ("1% lowfat", "sans", 7, (255, 240, 220))], bg=(110, 60, 30), grain=0)
sign("vend_front.png", 600, 120, [("SNACKS", "lato", 60, (255, 255, 255))], bg=(190, 30, 30), grain=0)
# gauge face
im = Image.new("RGB", (400, 400), (238, 234, 222)); d = ImageDraw.Draw(im)
import math as _m
for k in range(11):
    a = _m.radians(225 - k * 27); r0, r1 = 150, 180
    d.line([(200 + r0 * _m.cos(a), 200 - r0 * _m.sin(a)), (200 + r1 * _m.cos(a), 200 - r1 * _m.sin(a))], fill=(20, 20, 20), width=6)
d.arc([30, 30, 370, 370], -45 - 54, -45, fill=(200, 20, 20), width=14)
a = _m.radians(40); d.line([(200, 200), (200 + 150 * _m.cos(a), 200 - 150 * _m.sin(a))], fill=(180, 10, 10), width=8); d.ellipse([185, 185, 215, 215], fill=(20, 20, 20))
d.text((150, 270), "PSI", font=font("bold", 40), fill=(20, 20, 20)); save(im, "gauge.png")
sign("dno_main.png", 500, 360, [("DO NOT", "lato", 24, (20, 20, 20)), ("OPEN", "lato", 30, (190, 20, 20))], bg=(250, 248, 240), grain=8)
sign("dno_ser.png", 400, 160, [("seriously", "hand", 40, (30, 30, 30))], bg=(250, 248, 240), grain=8)
sign("dno_ok.png", 260, 110, [("ok fine", "hand", 40, (30, 30, 30))], bg=(255, 246, 150), grain=6)
sign("boiler_sticker.png", 420, 220, [("INSTALLED 1962", "bold", 20, (20, 20, 20)), ("DO NOT ASK QUESTIONS", "bold", 13, (180, 20, 20))], bg=(255, 220, 40), grain=4, border=((20, 20, 20), 10))
# employee of the month
im = paper(600, 760, (250, 246, 232), 4); d = ImageDraw.Draw(im)
d.rectangle([20, 20, 579, 739], outline=(180, 140, 40), width=10)
flow(im, [("EMPLOYEE", "serif", 7, (40, 40, 40)), ("OF THE MONTH", "serif", 5, (40, 40, 40))], top=0.04)
dog = Image.open(os.path.join(OUT, "bruiser.png")).convert("RGBA"); dog = dog.resize((460, int(460 * dog.height / dog.width)))
im.paste(dog, (70, 230), dog)
d.text((300, 600), "BRUISER", font=font("serif", 60), fill=(40, 40, 40), anchor="mm")
d.text((300, 670), "(every month)", font=font("hand", 34), fill=(90, 70, 40), anchor="mm"); save(im, "eotm.png")
sign("welcome_office.png", 1400, 300, [("WELCOME TO", "bold", 18, (255, 255, 255)), (SCHOOL + " MIDDLE SCHOOL", "lato", 22, (245, 200, 80))], bg=(24, 52, 92), grain=0)
sign("please_sign.png", 400, 240, [("ALL VISITORS", "bold", 16, (20, 20, 20)), ("PLEASE SIGN IN", "bold", 16, (180, 20, 20))], bg=(255, 255, 255), grain=2, border=((20, 20, 20), 8))
im = paper(500, 640, (252, 252, 248), 4); d = ImageDraw.Draw(im)
d.text((250, 40), "VISITOR SIGN-IN", font=font("bold", 36), fill=(20, 20, 20), anchor="mm")
for k in range(10): d.line([(20, 110 + k * 50), (480, 110 + k * 50)], fill=(150, 170, 200), width=2)
rows = [("Bruiser (dog)", "8:02", "lives here"), ("A. Squirrel", "12:41", "def. a parent"), ("Mr. Hollis", "1:15", "returned cart")]
for k, (a, b, c) in enumerate(rows):
    d.text((24, 74 + k * 50), a, font=font("hand", 26), fill=(30, 30, 120)); d.text((250, 74 + k * 50), b, font=font("hand", 26), fill=(30, 30, 120)); d.text((330, 74 + k * 50), c, font=font("hand", 24), fill=(30, 30, 120))
save(im, "signin.png")
sign("lost_found.png", 500, 220, [("LOST & FOUND", "lato", 30, (20, 20, 20)), ("claim ticket required", "bold", 13, (180, 20, 20))], bg=(255, 220, 60), grain=2)
# office monitor screen: spreadsheet look
im = Image.new("RGB", (640, 400), (245, 247, 250)); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 640, 30], fill=(30, 90, 160)); d.text((10, 5), "Attendance - Period 3", font=font("bold", 18), fill=(255, 255, 255))
for r in range(12):
    for c in range(5): d.rectangle([10 + c * 124, 40 + r * 28, 130 + c * 124, 66 + r * 28], outline=(200, 205, 215))
save(im, "screen_sheet.png")
im = paper(700, 540, (252, 248, 236), 3); d = ImageDraw.Draw(im)
d.rectangle([16, 16, 683, 523], outline=(170, 130, 40), width=12); d.rectangle([34, 34, 665, 505], outline=(170, 130, 40), width=3)
flow(im, [("CERTIFICATE", "serif", 11, (60, 40, 20)), ("of", "serifr", 6, (60, 40, 20)), ("BEING IN CHARGE", "serif", 9, (130, 30, 30)),
          ("awarded to: The Principal", "serifr", 5, (60, 40, 20)), ("(laminated for durability)", "hand", 5, (90, 70, 40))])
d.ellipse([560, 400, 650, 490], fill=(190, 30, 30)); save(im, "certificate.png")
sign("mug_text.png", 400, 220, [("I SURVIVED", "bold", 20, (30, 30, 30)), ("ANOTHER", "bold", 20, (30, 30, 30)), ("STAFF MEETING", "bold", 20, (190, 30, 30))], bg=(250, 250, 248), grain=0)
sign("herring_label.png", 300, 90, [("HERRING", "bold", 55, (20, 20, 20))], bg=(255, 255, 255), grain=0)
sign("pa_label.png", 400, 100, [("ALL CALL", "bold", 50, (230, 230, 230))], bg=(40, 40, 44), grain=0)
sign("fridge_yogurt.png", 300, 300, [("IF YOU TAKE\nMY YOGURT\nAGAIN I WILL\nFIND YOU.", "hand", 11, (20, 20, 20)), ("— K.", "hand", 11, (180, 20, 20))], bg=(255, 246, 150), grain=4)
sign("fridge_soup.png", 300, 300, [("The thing in\nthe BLUE\ncontainer is\nNOT soup.", "hand", 11, (20, 20, 120)), ("— Dr. Pell", "hand", 9, (20, 20, 120))], bg=(190, 230, 255), grain=4)
sign("fridge_grade.png", 300, 220, [("SHELVES\nBY GRADE?\nwe see you.", "hand", 14, (20, 20, 20))], bg=(255, 200, 220), grain=4)
sign("biscuit.png", 200, 200, [("For", "hand", 20, (200, 30, 90)), ("Biscuit ♥", "hand", 24, (200, 30, 90))], bg=(255, 246, 150), grain=4)
sign("wellness.png", 600, 780, [("STAFF", "bold", 9, (20, 90, 120)), ("WELLNESS", "lato", 12, (20, 90, 120)), ("CHALLENGE", "bold", 9, (20, 90, 120)), ("Drink 8 glasses of\nwater a day!", "sans", 5.5, (40, 40, 40)), ("coffee is water\nwith a plan", "hand", 6, (160, 30, 30))], bg=(225, 245, 245))
sign("potluck.png", 600, 500, [("POTLUCK", "lato", 18, (150, 60, 20)), ("Friday!", "bold", 10, (60, 40, 20)), ("Sign up below:\n1. chips (Rizzo)\n2. chips (Rizzo)\n3. ", "hand", 7, (40, 40, 40), "l")], bg=(255, 240, 210))
sign("copier_jam.png", 300, 160, [("JAMMED", "bold", 28, (180, 20, 20)), ("(again)", "hand", 18, (40, 40, 40))], bg=(255, 255, 255), grain=2)
# Sniffr laptop screen
im = Image.new("RGB", (800, 500), (255, 238, 246)); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 800, 70], fill=(255, 255, 255)); d.text((30, 14), "sniffr", font=font("lato", 40), fill=(230, 60, 140))
for i, (nm, c) in enumerate([("Biscuit, 4", (255, 214, 232)), ("Duke, 6", (216, 210, 255)), ("Pickles, 2", (210, 245, 230))]):
    x = 40 + i * 250; d.rounded_rectangle([x, 100, x + 220, 440], radius=20, fill=(255, 255, 255))
    d.ellipse([x + 50, 130, x + 170, 250], fill=c); d.text((x + 110, 290), nm, font=font("bold", 28), fill=(80, 40, 90), anchor="mm")
    d.text((x + 110, 340), "♥  ✖", font=font("sans", 36), fill=(230, 60, 140), anchor="mm")
save(im, "sniffr_screen.png")
# globe (equirectangular, blobby continents)
random.seed(11); w, h = 1024, 512
n = noise(w, h, 90, 18).point(lambda v: 255 if v > 126 else 0).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 128 else 0)
sea = Image.new("RGB", (w, h), (52, 104, 170)); land = Image.new("RGB", (w, h), (120, 150, 80))
sand = Image.new("RGB", (w, h), (196, 170, 110))
m2 = noise(w, h, 80, 10).point(lambda v: 255 if v > 140 else 0)
g = Image.composite(land, sea, n); g = Image.composite(sand, g, ImageChops.multiply(n, m2))
d = ImageDraw.Draw(g)
for k in range(1, 12): d.line([(k * w // 12, 0), (k * w // 12, h)], fill=(200, 210, 220), width=1)
for k in range(1, 6): d.line([(0, k * h // 6), (w, k * h // 6)], fill=(200, 210, 220), width=1)
save(g, "globe.png")
im = Image.new("RGB", (640, 480), (31, 122, 122)); d = ImageDraw.Draw(im)
d.rectangle([0, 440, 640, 480], fill=(192, 192, 192)); d.rectangle([4, 446, 90, 474], fill=(212, 208, 200), outline=(80, 80, 80)); d.text((14, 450), "Start", font=font("bold", 18), fill=(0, 0, 0))
for i, t in enumerate(["My Bones", "SquirrelNet", "Bugle", "Weather"]):
    d.rectangle([30, 30 + i * 90, 80, 80 + i * 90], fill=(240, 220, 120)); d.text((20, 84 + i * 90), t, font=font("sans", 16), fill=(255, 255, 255))
d.rectangle([180, 80, 600, 360], fill=(192, 192, 192), outline=(255, 255, 255)); d.rectangle([184, 84, 596, 108], fill=(0, 0, 128))
d.text((190, 86), "BulldogOS 98", font=font("bold", 18), fill=(255, 255, 255)); d.text((200, 150), "Welcome, Library User.\n\nWoof.", font=font("sans", 22), fill=(0, 0, 0))
save(im, "bulldogos.png")
sign("bones_spine.png", 300, 900, [("BONES", "lato", 18, (245, 230, 200)), ("the human\nskeleton", "serifr", 6, (240, 220, 180))], bg=(150, 20, 20), grain=6)
sign("quiet.png", 700, 260, [("QUIET PLEASE", "lato", 34, (255, 255, 255)), ("(squirrels too)", "hand", 16, (220, 230, 255))], bg=(60, 40, 110), grain=0)
sign("read_poster.png", 500, 700, [("READ", "lato", 26, (255, 210, 60)), ("it's like TV\nfor your brain", "bold", 7, (255, 255, 255))], bg=(20, 90, 130))
# colour wheel poster
im = paper(600, 760, (250, 248, 240), 3); d = ImageDraw.Draw(im)
cols = [(230, 40, 40), (240, 120, 30), (250, 200, 30), (140, 200, 40), (40, 160, 70), (30, 160, 170), (40, 90, 200), (110, 50, 170), (190, 40, 140)]
for i, c in enumerate(cols): d.pieslice([90, 160, 510, 580], i * 40 - 90, (i + 1) * 40 - 90, fill=c)
d.ellipse([230, 300, 370, 440], fill=(250, 248, 240))
d.text((300, 80), "THE COLOR WHEEL", font=font("lato", 44), fill=(40, 40, 40), anchor="mm")
d.text((300, 660), "(brown is not on it.\nstop making brown.)", font=font("hand", 30), fill=(120, 60, 30), anchor="mm", align="center"); save(im, "color_wheel.png")
# Bruiser portrait painting
random.seed(21); im = Image.new("RGB", (800, 1000), (240, 200, 120)); d = ImageDraw.Draw(im)
for _ in range(900):
    x, y = random.randint(-40, 800), random.randint(-40, 1000); c = random.choice([(240, 160, 80), (230, 120, 90), (120, 170, 210), (250, 220, 140), (200, 90, 120)])
    d.ellipse([x, y, x + random.randint(40, 120), y + random.randint(15, 45)], fill=c)
im = im.filter(ImageFilter.GaussianBlur(2))
dog = Image.open(os.path.join(OUT, "bruiser.png")).convert("RGBA"); dog = dog.resize((700, int(700 * dog.height / dog.width)))
dog = dog.filter(ImageFilter.ModeFilter(7))
im.paste(dog, (50, 330), dog)
d = ImageDraw.Draw(im); d.text((560, 940), "Vega", font=font("hand", 50), fill=(60, 30, 20)); save(im, "painting_bruiser.png")
# abstract kid paintings
for k in range(3):
    random.seed(30 + k); im = paper(500, 380, (252, 250, 244), 3); d = ImageDraw.Draw(im)
    for _ in range(14):
        x, y = random.randint(0, 460), random.randint(0, 340); c = random.choice(cols)
        d.line([(x, y), (x + random.randint(-150, 150), y + random.randint(-100, 100))], fill=c, width=random.randint(8, 22))
    save(im, f"kid_paint{k}.png")
sign("supplies.png", 500, 120, [("ART SUPPLIES", "lato", 55, (255, 255, 255))], bg=(30, 110, 160), grain=0)
chalk("music_chalk.png", 1400, 900, [("♪ Today: Scales ♪", "dv", 12, CH), ("Tomorrow: More Scales", "hand", 11, CH), ("concert Thurs — wear black", "hand", 7, (255, 230, 150))])
im = paper(500, 650, (250, 248, 240), 3); d = ImageDraw.Draw(im)
d.text((250, 50), "Ode to Nap Time", font=font("serif", 38), fill=(20, 20, 20), anchor="mm")
for st in range(5):
    y0 = 120 + st * 100
    for l in range(5): d.line([(30, y0 + l * 12), (470, y0 + l * 12)], fill=(30, 30, 30), width=2)
    d.ellipse([60, y0 + 18, 84, y0 + 34], outline=(20, 20, 20), width=3)
    d.text((100, y0 + 10), "(hold)", font=font("hand", 20), fill=(60, 60, 60))
save(im, "sheet_music.png")
# scoreboard face
im = Image.new("RGB", (1200, 640), (12, 12, 14)); d = ImageDraw.Draw(im)
d.text((600, 60), "MAPLE HOLLOW", font=font("bold", 54), fill=(240, 240, 240), anchor="mm")
for x, t, n in ((300, "BULLDOGS", "0"), (900, "SQUIRRELS", "47")):
    d.text((x, 170), t, font=font("bold", 58), fill=(255, 255, 255), anchor="mm")
    d.rectangle([x - 170, 220, x + 170, 470], fill=(30, 8, 8)); d.text((x, 345), n, font=font("mono", 210), fill=(255, 60, 30), anchor="mm")
d.text((600, 560), "PERIOD 4", font=font("bold", 46), fill=(255, 200, 40), anchor="mm"); save(im, "scoreboard.png")
sign("gym_banner.png", 1600, 420, [("GO BULLDOGS!", "lato", 50, (245, 200, 80))], bg=(20, 40, 80), grain=3)
sign("gym_banner2.png", 900, 600, [("2019", "lato", 22, (20, 40, 80)), ("PARTICIPATION", "bold", 11, (20, 40, 80)), ("CHAMPIONS", "lato", 14, (180, 30, 30)), ("(everyone)", "hand", 8, (40, 40, 40))], bg=(245, 240, 225), grain=3)
im = Image.new("RGB", (400, 1000), (252, 252, 250)); d = ImageDraw.Draw(im)
for i, (t, s) in enumerate([("B", 200), ("O  N", 120), ("E  Z  Z", 90), ("P  L  Z", 60), ("G O O D  B O Y", 34), ("p l s  f e e d", 22)]):
    d.text((200, [110, 300, 450, 570, 670, 740][i]), t, font=font("mono", s), fill=(10, 10, 10), anchor="mm")
d.line([(20, 820), (380, 820)], fill=(200, 30, 30), width=4); save(im, "eye_chart.png")
sign("bandage_box.png", 500, 320, [("ADVENTURE", "lato", 18, (255, 255, 255)), ("BANDAGES", "lato", 18, (255, 230, 80)), ("• now with dinosaurs •", "bold", 8, (255, 255, 255))], bg=(30, 130, 80), grain=0)
sign("handwash.png", 500, 650, [("WASH", "lato", 18, (20, 90, 140)), ("YOUR", "lato", 18, (20, 90, 140)), ("HANDS", "lato", 18, (20, 90, 140)), ("(20 seconds.\nsing the bark song)", "hand", 6, (60, 60, 60))], bg=(225, 240, 250))
sign("ice_label.png", 300, 200, [("COLD", "lato", 30, (255, 255, 255)), ("PACK", "bold", 22, (255, 255, 255))], bg=(40, 120, 220), grain=0)
# periodic table
syms = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe".split()
pos = [(0, 0), (17, 0), (0, 1), (1, 1)] + [(12 + i, 1) for i in range(6)] + [(0, 2), (1, 2)] + [(12 + i, 2) for i in range(6)] + [(i, 3) for i in range(18)] + [(i, 4) for i in range(18)]
im = Image.new("RGB", (1400, 900), (250, 250, 246)); d = ImageDraw.Draw(im)
d.text((700, 50), "PERIODIC TABLE OF THE ELEMENTS", font=font("bold", 44), fill=(20, 20, 20), anchor="mm")
cw, chh, x0, y0 = 72, 92, 52, 110
pal = [(255, 205, 205), (205, 225, 255), (210, 245, 210), (255, 240, 200), (230, 215, 250)]
for k, (s, (cx, cy)) in enumerate(zip(syms, pos)):
    x, y = x0 + cx * cw, y0 + cy * chh
    d.rectangle([x, y, x + cw - 4, y + chh - 4], fill=pal[(cx + cy) % 5], outline=(120, 120, 120))
    d.text((x + 6, y + 4), str(k + 1), font=font("sans", 14), fill=(60, 60, 60)); d.text((x + cw / 2 - 2, y + 52), s, font=font("bold", 30), fill=(20, 20, 20), anchor="mm")
for cy in (5, 6):
    for cx in range(18):
        x, y = x0 + cx * cw, y0 + cy * chh; d.rectangle([x, y, x + cw - 4, y + chh - 4], fill=pal[(cx + cy) % 5], outline=(120, 120, 120))
x, y = x0 + 6 * cw, y0 + 0.6 * chh
d.rectangle([x, y, x + cw * 1.4, y + chh * 1.25], outline=(200, 20, 20), width=5)
d.text((x + 10, y + 6), "Bn", font=font("hand", 54), fill=(200, 20, 20)); d.text((x + 6, y + 70), "Bonium", font=font("hand", 22), fill=(200, 20, 20))
d.text((x + cw * 1.5, y + 30), "atomic weight:\nDelicious", font=font("hand", 26), fill=(200, 20, 20)); save(im, "periodic.png")
sign("specimen.png", 300, 160, [("SPECIMEN #4", "bold", 22, (20, 20, 20)), ("(alive, annoyed)", "hand", 17, (140, 20, 20))], bg=(245, 240, 220), grain=4)
sign("goggles.png", 500, 650, [("GOGGLES", "lato", 22, (255, 255, 255)), ("ON", "lato", 34, (255, 230, 60)), ("at all times", "bold", 8, (255, 255, 255)), ("(yes, even you\nDr. Pell)", "hand", 7, (255, 220, 220))], bg=(200, 70, 20))
sign("fossil_plaque.png", 500, 160, [("TYRANNOSAURUS FEMUR", "bold", 16, (240, 230, 200)), ("(cast) — Do Not Chew", "hand", 14, (240, 200, 160))], bg=(40, 30, 20), grain=0)
sign("doghouse_sign.png", 600, 160, [("BRUISER", "lato", 60, (250, 235, 200))], bg=(60, 35, 20), grain=10)
sign("bowl_label.png", 400, 90, [("BRUISER  •  NO PUDDING", "bold", 50, (30, 30, 30))], bg=(235, 235, 230), grain=0)
sign("diary_cover.png", 300, 400, [("MY", "serif", 9, (230, 200, 120)), ("DIARY", "serif", 13, (230, 200, 120)), ("private!!!", "hand", 8, (230, 200, 120)), ("(squirrels\nKEEP OUT)", "hand", 6, (230, 160, 120))], bg=(90, 30, 25), grain=12)
# glow paw print (alpha)
im = Image.new("RGBA", (256, 256), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.ellipse([70, 110, 186, 220], fill=(255, 255, 255, 255))
for (x, y) in ((50, 60), (100, 30), (156, 30), (206, 60)): d.ellipse([x - 26, y - 28, x + 26, y + 28], fill=(255, 255, 255, 255))
im = im.filter(ImageFilter.GaussianBlur(2)); save(im, "paw.png")
sign("do_not_ring.png", 1200, 260, [("DO NOT RING", "lato", 62, (255, 255, 255))], bg=(200, 50, 35), grain=3)
im = Image.new("RGB", (640, 480), (8, 14, 8)); d = ImageDraw.Draw(im)
for i, t in enumerate(["NEXT BELL:   SOON", "LAST BELL:   EARLIER", "", "STATUS:      BELL-Y", "", "> _"]):
    d.text((30, 40 + i * 62), t, font=font("mono", 34), fill=(70, 255, 90))
save(im, "bell_monitor.png")
im = paper(500, 650, (252, 252, 248), 5); d = ImageDraw.Draw(im)
d.text((250, 40), "BELL SCHEDULE", font=font("bold", 38), fill=(20, 20, 20), anchor="mm")
for i, (t, n) in enumerate([("8:35", "ding."), ("9:05", "ding."), ("9:52", "ding."), ("10:40", "ding"), ("11:28", "ding."), ("12:02", "DING (lunch)"), ("1:30", "ding."), ("3:05", "DING!!!!!")]):
    d.text((40, 100 + i * 64), t, font=font("mono", 30), fill=(20, 20, 20)); d.text((190, 100 + i * 64), n, font=font("hand", 32), fill=(30, 30, 150))
save(im, "bell_printout.png")
sign("ticket.png", 500, 240, [("CLAIM TICKET", "bold", 16, (90, 20, 20)), ("No. 314", "lato", 30, (20, 20, 20)), ("Lost & Found • Main Office", "sans", 8, (60, 60, 60))], bg=(250, 214, 120), grain=4, border=((150, 60, 30), 10))
sign("squirrel_note.png", 360, 280, [("TY 4 the snack.", "hand", 15, (90, 50, 20)), ("— NUTZ4BONEZ", "hand", 13, (90, 50, 20)), ("See SquirrelNet\n4 details", "hand", 11, (90, 50, 20))], bg=(240, 228, 200), grain=10)
