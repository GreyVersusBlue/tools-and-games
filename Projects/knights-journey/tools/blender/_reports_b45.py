"""Reports and inputs.json for batch 4 (30 scenes) and batch 5 (7 scenes)
(plain Python): python scripts/_reports_b45.py
Reuses the writer in _reports_b3.py. Also records the inputs of the scenes
reported by _reports_redo_b4.py and _reports_b5a.py (run those after this)."""
import json
import os

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "_reports_b3.py"), encoding="utf-8").read()
exec(src[:src.rindex("\nmain()")])

REDO = ("This is a second rework pass. The first version had used its four preview rounds and did not come up to the mark, so the scene was "
        "reworked and previewed %s more. ")
NEW = "Previewed %s before the final. "
W = {1: "once", 2: "twice", 3: "three times", 4: "four times"}

B4 = {
 "E1": (3, "A thick parchment scroll tied with a plain ribbon lies sharp on a split oak rail. Past it the sanded list and its long timber barrier run away to a treeline, with tiered stands and bunting on the left, plain striped pavilions on the right and a row of plain pennants. The trees and grass are scanned models.",
   "The grass at the near edge is in separate tufts and could be thicker. The gate is only its top rail. The pavilions are a little toy-like at full size."),
 "E2": (4, "The training ring from above its corner in low gold sun. Crossing loops of churned tracks weave between the practice posts, with a red and a blue wool ribbon dropped near the camera, garlanded rails, long fence shadows and three tiny horses at the far end.",
   "At this distance the tracks read as churned bands more than single hoofprints. The stool by the rail is out of frame. The dust haze is light, because more of it hid the pattern."),
 "E3": (3, "A worn leather saddle on a rough oak rail, close and soft-lit. The stirrup leather hangs from its buckle with a row of punched holes, the reins loop over the cantle with a polished patch, and the yard, fence and mounting block are out of focus behind.",
   "The stirrup is cut by the bottom of the frame. The fresh holes are small at game size. The leather punch is lost in the blur, and the bucket of water is out of frame."),
 "E4": (4, "The empty courtyard in hard noon sun: draped stands both sides, four plain pennants over the north wall, and a bench with a polished open helm, an oak wreath and a sheathed sword, with a blank round shield leaning on it. A saddle sits on a rail at the right.",
   "The bench is small and low in the frame, so the shield just touches the bottom band. The stone is pale in this light. The petals on the cobbles are barely visible."),
 "E5": (3, "A stable aisle at dawn, seen from straw level. One horse stands at rest with a hoof lifted calmly, and only the legs show. A block with an oil pot, hoof pick and rag is beside it. Behind are rough oak half-doors, a horn lantern, a mail shirt on its stand, a saddle and two dark shapes far down the aisle.",
   "The coat is smooth, with no separate hairs. The mail is in shadow and reads as dark cloth at a glance. The saddle hangs on the wall more than on a visible rack. I changed the hoof from glossy to dull after the last preview and checked it in the final only."),
 "E6": (1, "The kitchen lit by one fire. The long table runs to the hearth with round loaves and bowls along it, the pot hangs black against the glowing stone, and everything else drops into shadow.",
   "Only two or three of the six stools can be seen, and they do not make a circle. The ladle is hard to find. The loaves are whole, not torn."),
 "E7": (2, "A plain gold ladle leans from its bowl on a dark oak shelf, catching a bar of low sun, with its shadow on rough plaster. A corked spice jar stands behind and a folded blue sash lies in front, soft.",
   "The empty second work place, the stool and the copper pot are out of frame, so the loneliness has to come from the shelf alone. The ladle's handle has a strong curve."),
 "E8": (3, "The village square under a cloudy moon. Barrel-lid shields lean on the stone well, staves and forks lie across a cart, and timber-framed cottages with deep thatch stand shuttered behind, with a post mill on its hill. A dog sleeps curled on the earth near the camera.",
   "The second dog is mostly cut off at the right edge. The sleeping dog could pass for a mound for a moment. The herbs on the well edge are too small to see. The sky is a rich blue, brighter than real moonlight."),
 "E9": (2, "The same square at night with iron torch poles burning. A trestle table carries round loaves, a jug, wooden cups, a grain sack and the tied proposal scroll, ringed by plain benches, with the well and dark cottages behind.",
   "The mill cannot be seen against the night sky. The ground is strongly orange near the torches. The scroll is small."),
 "E10": (1, "The steward's desk against the light: a large drawn map, quill and inkpot, red wax and a brass seal, tied scrolls, and a stack of very large ledgers, with an open shuttered window and battlements beyond.",
   "The ledgers are dark, so their leather and brass corners hardly show. The light is paler than amber."),
 "E11": (2, "A library corner at dusk. An open manuscript with faint lines lies on a slanted desk under an open shuttered window, with long tree shadows outside. A candle on the side table lights wax tablets and the rolled plan.",
   "The shelves are in deep shadow at the right edge, so the gap in the books is not visible. The stool is out of frame. The ground outside is very orange."),
 "E12": (1, "A bare stone room in flat grey light from one tall slit. An oak table holds a map, coded notes, a candle stub and a plain open helm, with two stools facing each other and two cloaks on pegs.",
   "The cloaks hang in stiff, regular folds. The spiral stair arch is out of frame. The notes are small."),
 "E14": (1, "The great hall by candlelight: two long tables of beeswax candles run to a high table with its own row, a wide hearth burns on the right, and beams and plain woodland hangings fade into the dark.",
   "The medallion lies on the high table but is far too small to see from here. There are dozens of candles, not hundreds. The hangings are soft patches of green with no clear scene."),
 "F1": (3, "A plain blue silk bow hangs from the first post of the list barrier, sharp, with the rail, sanded ring and pavilions melting into gold dawn mist behind.",
   "The stands are lost in the mist and the distant horse cannot be made out. The silk is smooth, with no dew. The hoofprints are faint."),
 "F3": (4, "The raked ring from above in late sun. One set of tracks loops between the practice posts and a wider set sweeps past them, with long post shadows, a saddle on a rail, a mounting block and two dark horses close together at the far fence.",
   "The second saddle and the buckets are out of frame or too small. The horses stand upright and stiff. The two sets of tracks differ in shape more than in colour."),
 "F4": (1, "A straight steel sword with a corded grip and plain cross lies on the bench, its edge catching the light, with a whetstone beside it and an anvil and forge glow out of focus behind.",
   "The blade is seen almost edge-on, so there is less brushed steel than the brief wants. The vice, tongs and filings are hidden in shadow or blur."),
 "F5": (1, "One candle on a rough table lights a drawn coast and rivers with no lettering. Around it are a clay jar, a wooden spoon, an unstrung bow, a tied herb bundle and a horseshoe.",
   "The bow, herbs and horseshoe are dark. The map lies thicker than real parchment. The manuscripts are out of the light."),
 "F6": (2, "A wooden mug with a worn plank grain stands alone on a barrel-top table, sharp. Behind it are the well with tools leaned on it, a trestle with loaves and bowls, warm shutters and a lantern pole in blue dusk.",
   "The foam line on the rim is thin and only just visible. The mug's grain is coarse for its size. The child's cap shows only as a red patch."),
 "F7": (4, "A rutted field lane under a cloudy moon with the five-bar gate swung open against its post. A burlap sack has spilled a little grain in the mud, a wattle hurdle runs off to the left, one cottage window is lit, and mist lies before the dark trees and mill.",
   "The open gate is mostly edge-on and partly out of frame, so you read it from the two posts and the rope hinges. The broken staff is only a sliver at the right. The mill was not asked for."),
 "F8": (2, "A willow basket of round loaves and cheese sits on an old oak stump with ridged bark, beside a sheathed sword laid flat. The lane curves away past a hedgerow and wildflowers to a small ox cart, with a green cloak over the fence.",
   "The split in the stump and its moss are hidden by the basket or below the frame. The ox is a horse-shaped stand-in, very small. The loaves are smooth and pale in the sun."),
 "F9": (3, "Looking out of a dim storehouse. A heavy plank bin stands with its lid propped, a thinning line of real grain runs to the doorway, and a frayed rope and flattened sack lie on the earth floor. The village well and a thatched cottage are outside in flat grey light.",
   "You see only a little way down into the bin. The hen is very simple and reads by shape alone. The wheel ruts are faint."),
 "F10": (3, "The gatehouse square-on from across the courtyard under a blue sky. A red and a blue plain pennant stream the same way above the battlements, with a raised portcullis in the arch, arrow slits, a plank door and a few doves.",
   "The trough is too low to notice and the straw is a pale patch. The stone is pale. The sky was repainted after the third preview."),
 "F11": (1, "A desk buried in open ledgers, loose sheets and tied scrolls round one low candle, with a quill and inkpot at the end and a bead counting board at the left.",
   "The spilled scroll tubes on the floor and the stool are out of frame. The counting board is partly cropped."),
 "F12": (2, "A bare steel sword with a plain wooden grip lies across two oak trestles in a cold stone chapel. A shaft of dusty dawn light falls through to the floor behind, between plain benches and an unlit candle stand.",
   "The camera stands at the altar looking back, so the altar and its cloth are not in the picture. The blade is seen at a low angle and looks thin. The gold of the dawn is mostly on the door."),
 "F13": (2, "Four odd stools, one tipped over, round a crate with a horn lantern, four mugs and a crust. Slumped flour sacks line the wall and barrels stand in the dark.",
   "The hams and the chalk marks are lost in the shadows. The light is strongly orange, so the flour sacks look brown."),
 "F15": (2, "A mail shirt and a polished helm on a T-shaped stand in the great hall, every ring modelled. A bar of cold moonlight crosses the floor with the stand's long shadow in it, and embers glow in the hearth.",
   "The shadow runs away from the camera, so it is long but does not dominate the way the brief asks. The hangings show as dull squares."),
 "F16": (2, "A small silver balance faces the camera with both pans level, in a bar of window light on an oak desk. A stoppered clay jug, a pewter cup, a ribboned scroll and a quill stand around it.",
   "The wine in the cup cannot be seen from this height. I turned the scales to face the camera after the first preview of this pass."),
 "F17": (2, "A cracked bronze mirror lies on a bench pulled away from a long trestle table with crumbs, a bowl and a tipped wooden cup, in flat grey light on rushes.",
   "The mirror shows an even pale tone, so it reads as polished metal more than as a reflection of the sky. The crack is cleaner than a real one. The hearth, hangings and shutters are out of frame."),
 "F19": (1, "A folded letter with a blank red seal and a plain silver medallion on a leather cord lie on a worn desk, with a spare candle behind, against a rough stone wall in soft grey light.",
   "The pinned maps, stool and floor mat are out of frame. Only the bottom edge of the window shows."),
 "F21": (2, "A wall of oak pigeonholes full of rolled messages at dusk, with a sealed letter, a flint and an unlit horn lantern on the table below. Through the half-open slit one small lamp glows far off.",
   "The far lamp is at the very top of the frame and easy to miss. The bag on its hook, the stool and the straw are out of frame."),
}
B5 = {
 "G1": (4, "Cobble level in the torchlit courtyard. A bitten, browned apple core lies between individually modelled stones, with a ring of pressed straw, a coil of rope and petals beyond it. Torches burn on the far range, and a small black horse stands in the lit stable doorway.",
   "The gate arch is behind the camera, because the stable and the gate are at opposite ends of the yard. The core is small and its skin a little glossy. The straw ring reads as a scattered band from this low. The petals are tiny."),
 "G3": (3, "A plain steel sword stands point-down in the raked sand beside a practice post, with a wooden practice sword leaning on the next one. A curved scrape crosses the foreground, and fence, trees and a mauve and gold dusk are behind.",
   "The footprints are out of frame or too shallow to see. There is a belt of trees, not one lone tree. The cross stands against trees, not open sky."),
 "G4": (3, "A round butt of coiled straw rope on an A-frame, weeds at its foot and cobwebs on one leg, with an unstrung bow leaning on a weathered rail, an empty quiver on the post and a bright sword by the next. Flat grey light, a bare tree at the edge.",
   "The sword and bow are slim at this distance, so the contrast between them is quiet. The cobwebs only show at full size. The worn path is a hard-edged dark strip. The bow was made 1.8 m long, as a longbow."),
 "G5": (4, "A dry-stone wall built stone by stone runs away in late sun. On its capstones are half a torn loaf, a tied roll of clean linen bandage, leather gloves, a wooden bowl and a satchel. Beyond are stooks of wheat in a cut field and thatched roofs with a thread of smoke.",
   "The loaf and bandage are small in a 24 mm view. The smoke is thin and slightly striped. The village is plain at this distance. There is no moss on the wall, because the scanned moss did not hold up close."),
 "G9": (2, "A huge oak with deep fissured bark stands at the right in moonlight, with a leather messenger bag at its roots and a path of fallen leaves running past ferns into blue mist. Far off, a tower on a hill shows one point of lantern light.",
   "The path is faint. The acorns can only be picked out at full size. The trees behind are olive-like scans, standing in for oaks. Patches of sky are bluer than a real night. I moved the tower lamp clear of the leaves after the last preview and checked it in the final only; it looks paler than lantern gold."),
 "H2": (3, "A thick root arches over the path with a signal cord wound round it and knotted, and a leather messenger bag caught beside it. An unlit lantern lies in wet leaves, and grey dawn mist hangs between the trunks behind.",
   "The mill is only a square shape in the mist and could be missed. The bag's flap is shut, not open. The bootprints are mostly hidden by leaves, and the mud looks damp more than wet."),
 "H4": (2, "The courtyard crowded with harvest: wheat stacks, a crooked wagon heaped with sheaves, hay blocks and more carts at the edges. A plain gold cloth hangs across the kitchen window with lantern light showing at its edges, under garlands of wheat.",
   "The glow round the banner is so faint it can hardly be seen. The turnip and apple carts and the well are cropped or hidden. The gatehouse is behind the camera. The yard is in open shade, so the rich low shadows are mostly on the tower."),
}
# scenes reported elsewhere, whose inputs are recorded here
OTHER = "D3 D4 D9 D11 E13 E15 F2 F14 F18 F20 G2 G6 G7 G8 G10 H1 H3".split()
UI = {"U02": ["brown_leather", "rough_wood"]}


def part_of(name, by):
    """Scanned models carry their own textures; credit them to the model."""
    if name in by:
        return name
    c = [k for k in by if name.startswith(k)]
    return max(c, key=len) if c else name


def inputs_of(sid, by):
    d = load(os.path.join(LOGS, "s_%s-final.json" % sid.lower()))
    imgs = d.get("images") or load(os.path.join(LOGS, "s_%s-preview.json" % sid.lower())).get("images")
    return d, sorted({part_of(t, by) for t in set(textures(imgs)) | set(d.get("models") or [])})


def run():
    p = os.path.join(ROOT, "inputs.json")
    inputs = json.load(open(p))
    by = {x["name"]: x for x in inputs}
    if "rock_face" not in by:
        e = dict(name="rock_face", library="Poly Haven", url="https://polyhaven.com/a/rock_face", licence="CC0", file="inputs/tex/rock_face/", kind="texture", used_by=[])
        inputs.append(e)
        inputs.sort(key=lambda x: x["name"])
        by["rock_face"] = e
    every = list(B4) + list(B5) + OTHER
    for x in inputs:
        x["used_by"] = [u for u in x["used_by"] if u not in every]
    for note, S in ((REDO, B4), (NEW, B5)):
        for sid, (n, built, issues) in S.items():
            d, tex = inputs_of(sid, by)
            sv = next(x for x in d["saves"] if x["name"] == sid)
            write("S-" + sid, "S-" + sid, note % W[n] + built, issues, tex, by, sid, sv["seconds"], (sv["quality"], sv["bytes"], sv["out"]), 300 * 1024)
    for sid in OTHER:
        for t in inputs_of(sid, by)[1]:
            if t in by:
                by[t]["used_by"] = sorted(set(by[t]["used_by"]) | {sid})
            else:
                print("NOT LISTED", sid, t)
    for u, ts in UI.items():
        for t in ts:
            by[t]["used_by"] = sorted(set(by[t]["used_by"]) | {u})
    json.dump(inputs, open(p, "w"), indent=1)
    print(len(inputs), "inputs;", sum(1 for x in inputs if x["used_by"]), "used")


run()
