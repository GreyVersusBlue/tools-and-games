"""Reports and inputs.json for the final redo round: S-E5, S-F14, S-G1
(plain Python): python scripts/_reports_final.py. Run after the other
report scripts; it replaces their text for these three."""
import json
import os

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "_reports_b3.py"), encoding="utf-8").read()
exec(src[:src.rindex("\nmain()")])

NOTE = "Final redo round, rebuilt after review and previewed four times. "
S = {
 "E5": ("A hoof check close up, on the 50 mm lens instead of the normal one. One lifted hoof hangs in the near ground with its sole half turned to the camera, so the pale sole, the rim of the wall and the dark V of the frog all show. The coat is about 170,000 separate short hairs lying down a chestnut leg, with longer hair over the heel and a pale feather off the fetlock. An iron hoof pick and a leather oil pot sit on a worn block, with loose hay all round and the standing hoof and lantern soft behind.",
        "The saddle, the mail shirt and the far horses from the brief are out of frame at this distance, and so is the rag. The horn lantern glows pink. The frog is simpler than a real one. The light is more soft grey than blue dawn. I reshaped the heel after the fourth preview and checked it in the final only."),
 "F14": ("The redone crystal medallion from the prop set leans on a rolled scroll on the worn window sill, facing the sun: round silver, a ring of beading, the small faceted crystal in its claw bezel, and a fine chain trailing over the stone. The old prism and its painted rainbow are gone. The colour is worked out from the model: sunlight is traced through the crystal's facets, once each for red, gold and green, and the flecks appear where that light really lands on the sill.",
         "The flecks are brightened well beyond real life and the colours spread a little wider than real quartz would, or they would be too faint to see. They cross the bottom strip, which the brief wanted plain. There is no window arch or shutter in frame, and the desk and shelves behind are very dark. The medallion is built a quarter larger than the prop. The chain was shortened a little after the fourth preview."),
 "G1": ("The same torchlit courtyard with new paving. Every stone is fist to two-fist size and shaped to fit its neighbours, with worn, fairly flat tops at uneven heights, mud in the joints and broken straw trodden into it. The bitten apple core lies on the stones, with the pressed-straw ring, the rope coil and the horse in the lit stable doorway beyond.",
        "The gate arch is still behind the camera. The core is small and its skin a little glossy. The pressed ring reads as a band of straw from this low."),
}


def part_of(name, by):
    if name in by:
        return name
    c = [k for k in by if name.startswith(k)]
    return max(c, key=len) if c else name


p = os.path.join(ROOT, "inputs.json")
inputs = json.load(open(p))
by = {x["name"]: x for x in inputs}
for x in inputs:
    x["used_by"] = [u for u in x["used_by"] if u not in S]
for sid, (built, issues) in S.items():
    d = load(os.path.join(LOGS, "s_%s-final.json" % sid.lower()))
    tex = sorted({part_of(t, by) for t in set(textures(d["images"])) | set(d.get("models") or [])} - {"Glints"})
    sv = next(x for x in d["saves"] if x["name"] == sid)
    write("S-" + sid, "S-" + sid, NOTE + built, issues, tex, by, sid, sv["seconds"], (sv["quality"], sv["bytes"], sv["out"]), 300 * 1024)
json.dump(inputs, open(p, "w"), indent=1)
