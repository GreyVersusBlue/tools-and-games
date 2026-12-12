"""Reports for batch 5, first half: G2, G6, G7, G8, G10, H1, H3 (plain Python):
    python scripts/_reports_b5a.py
Reuses the writer in _reports_b3.py. Does not write inputs.json; it prints
the used_by entries that need adding."""
import json
import os

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "_reports_b3.py"), encoding="utf-8").read()
exec(src[:src.rindex("\nmain()")])

R = {
 "G2": ("A dark horse seen from behind in its stall, head down out of sight at the manger. A horn lantern on the post by the far door rims its back in "
   "amber and catches the straw. A bridle hangs on the near post, a bucket of oats stands in the passage, and the yard beyond the door is dusk blue.",
   "The halter on its peg is a bridle here. The hay net is cut by the left edge and hangs still. The horse's coat is smooth, with no separate hairs, and "
   "looks dark grey where the light catches it. The near edge is straw more than plain dark floor."),
 "G6": ("A forged rail of three hooks on an oak post beside the door: a mail coif with every ring modelled, a sword hung by its belt in a scuffed scabbard, and "
   "a big iron ring with a hammer, pick, awl and hoof knife. A wool cloak is folded over a wall rail, a boot jack hangs on its nail, and a wall "
   "torch lights everything from the left.",
   "The gear is on three hooks and not one, so each piece can be read. The floor is out of frame at this height, so the bottom band is dark wall, and the "
   "tip of the scabbard is cropped. The soot on the stones is above the frame. The nicks in the grip are too small to see. The cloak was changed after the fourth "
   "preview, because it looked like a hooded figure; I checked the new one in the final."),
 "G7": ("A wooden mug of water on a worn stone mounting block, sharp, with the yard soft behind it: bound trusses of hay, a barrow, the stable doors open on the "
   "dark, long golden light, and a small dark horse by the paddock fence.",
   "The coil of rope is hidden below the frame. The mug is in the shade of the low sun, so the drops on its side are hard to see, and so is the water "
   "in it. The hay is in tied trusses, because square bales are far too late for 1350. The barrow's load barely shows over its side."),
 "G8": ("Five mismatched stools drawn up round one end of a long scrubbed table, with wooden mugs, a clay jug, a basket of carrots and apples, and a board with "
   "floury handprints. Daylight falls across the floor, and the wide hearth glows behind under copper pans.",
   "The windows are out of frame, so only their light shows. The ladles and herbs are small and high up. The camera is a little above table height, "
   "to show the ring of stools. The table and stools are greyer than scrubbed oak should be. The ladles were turned the right way up after the fourth preview."),
 "G10": ("The messenger's courtyard: a doorstep with the fine arcs of the broom still in the dust, a twig broom against the wall, a handcart with two sacks parked "
   "square to the wall, a pot of herbs on a ledge, a stone well and an arched passage. Warm sun on the upper wall, shade below.",
   "The pail on its rope is hidden past the right edge, so the well shows only its post, beam and rim. The broom leans beside the door, not on its frame. "
   "The marks on the paving are stronger than those on the step."),
 "H1": ("The worn leather messenger bag on damp cobbles, its strap trailing, sharp in the first warm light. Behind it are five unlit torches in a row along the wall "
   "and one just lit at the end, with cold moonlight on the stones, an arch at the left and crates at the right.",
   "The unlit torches are soft and close in colour to the wall. The lit flame is near the top of the frame and blurred, so it reads as a glow. The yard is brighter "
   "than a true moonlit night, so the bag and cobbles can be read."),
 "H3": ("The dim kitchen, with a low arched window, its shutters back, and a horn lantern burning on the deep stone sill beside a small carved chess knight. Outside are "
   "a blue dusk and a festival cart. Loaves on wooden platters, copper pots and a warm glow from the hearth fill the room.",
   "The hearth itself is out of frame on the left, so only its glow shows. The cart is mostly hidden behind the sill. The sky is early dusk and fairly light. "
   "A few joints in the wall under the window catch the light as thin bright lines. The knight is small enough to miss at a glance."),
}
inputs = json.load(open(os.path.join(ROOT, "inputs.json")))
before = {x["name"]: list(x["used_by"]) for x in inputs}
by = {x["name"]: x for x in inputs}
for sid, (built, issues) in R.items():
    d = load(os.path.join(LOGS, "s_%s-final.json" % sid.lower()))
    sv = next(x for x in d["saves"] if x["name"] == sid)
    write("S-" + sid, "S-" + sid, built, issues, sorted(set(textures(d["images"])) | set(d["models"])), by, sid, sv["seconds"],
          (sv["quality"], sv["bytes"], sv["out"]), 300 * 1024)
for n, x in by.items():
    new = sorted(set(x["used_by"]) - set(before[n]))
    if new:
        print("ADD used_by", n, new)
