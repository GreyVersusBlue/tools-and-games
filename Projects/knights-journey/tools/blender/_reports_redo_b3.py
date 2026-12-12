"""Reports for the four batch 3 redos and the U02 icon (plain Python):
    python scripts/_reports_redo_b3.py
Reuses the writer in _reports_b3.py. Does not write inputs.json; it prints
the used_by entries that need adding."""
import copy
import json
import os

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "_reports_b3.py"), encoding="utf-8").read()
exec(src[:src.rindex("\nmain()")])

R = {
 "D3": ("s_d3", "Redone after Devon's batch 3 review. The mail hauberk now hangs flat on a wooden cross-stand with the bar through its "
   "sleeves, so it reads as a shirt of armour and not a figure. Every ring is modelled, in leaning rows over a dark lining, with a "
   "leather-bound neck. Behind it an oak rack holds six wooden practice swords, hilts up, and three spears. The nasal helm hangs on a "
   "peg, two belts hang by their buckles, the bench has the cloth, grease and oil flask, and the forge glows in the far corner.",
   "The swords on the rack are wooden practice ones, as the review asked, so the brief's sheathed swords are gone. The rings are a "
   "little larger than real ones, or they would blur to grey at 1600 px. The belts are partly hidden by the sleeve, the whetstone is "
   "hard to pick out, and the bed of coals looks pale."),
 "D4": ("s_d4", "Redone after Devon's batch 3 review. The stable is now lit by horn lanterns, warm near the camera and falling into shadow "
   "down the aisle. The stall fronts are rough oak boards of uneven width, each with a true half-door: the lower leaf shut on tapered "
   "wrought-iron strap hinges, the upper leaf folded back. The iron-banded bar, pinned letter, rope coils, trough and loft ladder are kept.",
   "The brief's deep blue at the far end is now only a glint on the trough and at the door, because the review asked for warm light. The "
   "straw in the stalls is hidden behind the shut lower doors. Two soft glows in the haze come from fill lights, not from lanterns you can "
   "see. The letter is bright and cut by the left edge."),
 "D9": ("s_d9", "Redone after Devon's batch 3 review, with the normal lens. The dusk sky is now a soft gradient with cloud, above a lower "
   "wall. Roped and sealed crates stand at the foot of the tower stair, beside the barred door. A dark red cloak is thrown over the front "
   "crate and pools on the ground, and the satchel lies on the cobbles, both lit by the horn lantern. The cobbles are individually modelled.",
   "The purple blocks were a fault in my haze, which was hiding the sky. The courtyard wall is 2.9 m here and not its usual 7 m, or no sky "
   "would show. Only two gaps of sky are in frame, so the cloud is faint. I changed the cloak from near black to dark red so it would read. "
   "The barred door's boards look newer than the stone. The last change, a small tilt of the camera, came after the fourth preview."),
 "D11": ("s_d11", "Rebuilt after Devon's batch 3 review, closer to the original brief. The camera is inside the dark stone passage, looking "
   "out through the dressed arch at the moonlit courtyard. Moonlight falls through the arch onto the passage wall, where the satchel hangs "
   "from its peg above the worn bench. The cobbles are individually modelled, mixed in size and damp without acting as a mirror. The sky has "
   "broken cloud, and the arch has quoins and voussoirs.",
   "The folded message is on the bench but falls outside the frame, and only the end of the bench shows. The barrel and the tree are hidden "
   "too. The far wall is plain and dark. The sky is fairly bright for night. The satchel is larger and paler than the prop so it stands out "
   "in moonlight. The last changes, to the satchel's place, size and colour, came after the fourth preview."),
}
inputs = json.load(open(os.path.join(ROOT, "inputs.json")))
before = {x["name"]: list(x["used_by"]) for x in inputs}
by = {x["name"]: x for x in inputs}
for sid, (script, built, issues) in R.items():
    d = load(os.path.join(LOGS, "%s-final.json" % script))
    sv = next(x for x in d["saves"] if x["name"] == sid)
    write("S-" + sid, "S-" + sid, built, issues, textures(d["images"]), by, sid, sv["seconds"], (sv["quality"], sv["bytes"], sv["out"]), 300 * 1024)
d = load(os.path.join(LOGS, "ui_icons-satchel-final.json"))
sv = d["saves"][0]
write("U02", "U02 Satchel icon",
      "The worn travel bag, reworked after Devon's batch 3 review: deep chestnut leather, a darker flap over a lighter body, a lower and much "
      "thicker strap so the bag fills more of the square, and an oversized bone toggle.",
      "Tested at 18, 20 and 24 px on #2b1f16 beside the old icon. The bag, strap, flap line and toggle all hold at 18 px. The leather is richer "
      "and deeper in colour, but I kept it clearly lighter than the bar, because a truly dark leather would vanish against it.",
      textures(d["images"]), by, "U02", sv["seconds"], (sv["quality"], sv["bytes"], sv["out"]), 10 ** 9)
for n, x in by.items():
    new = sorted(set(x["used_by"]) - set(before[n]))
    if new:
        print("ADD used_by", n, new)
