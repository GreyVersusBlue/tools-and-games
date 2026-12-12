"""Reports for the six batch 4 scenes reworked a second time (plain Python):
    python scripts/_reports_redo_b4.py
Reuses the writer in _reports_b3.py. Does not write inputs.json; it prints
the used_by entries that need adding or taking away."""
import json
import os

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "_reports_b3.py"), encoding="utf-8").read()
exec(src[:src.rindex("\nmain()")])

NOTE = ("This is a second rework pass. The first version had used its four preview rounds and did not come up to the mark, so the scene was "
        "rebuilt and previewed %s more times. ")
R = {
 "E13": (3, "The camera now faces the niche almost front-on. A tallow candle in a pewter dish stands on a folded sheet of parchment; the near "
   "half hangs over the edge of the sill with rows of code marks, and the rest is folded away under the dish. To the right the corridor runs "
   "back into the dark past the satchel on its peg. The stones are modelled one by one.",
   "The studded door at the end of the corridor is ajar but stands mostly out of sight behind the corner, so you see the lamplit gap more than "
   "the door. The code marks are dashes and ticks, clearer than the faint lines the brief asks for. The candlelight turns the pewter brassy."),
 "E15": (2, "A door faced with the same stones as the wall, its edge toothed like the courses, stands swung out from a dark passage. Worn steps "
   "climb away inside, and a thin shaft of dusty daylight falls across them. A plain worn satchel hangs on an iron peg, with an empty torch "
   "bracket on the other side and cobwebs in the corner.",
   "The steps go up and not down, because climbing steps can be seen through the opening. The slit itself is out of sight; only its light shows. "
   "The door is seen nearly edge-on. One joint beside the opening is wide and shows pale mortar."),
 "F2": (7, "A worn leather saddle sits on a rough oak stand, with a brass-buckled bridle looped over its pommel, sharp against a soft background. "
   "Behind it are the rough board stalls, one open with a dark rump and tail inside, straw, and an upturned bucket with the brush and hoof "
   "pick. The far doorway is bright with a grey day, pale tents and plain pennants.",
   "The hay fork is out of frame. Only a little of the horse shows, above the back of the saddle. The near floor is strewn with straw where the "
   "brief wants swept flagstone. The tents are nearer and larger than 'tiny'. The last change, the horse's dark coat, came after the final preview."),
 "F14": (2, "Back on the 50 mm lens the brief asks for. The camera looks in over the worn sill, where a cut rock-crystal prism with a silver cord "
   "stands in the sun. Beyond it, soft, red, gold and green light spills over the flagstones and the leg of a sloped desk with a closed "
   "manuscript, with shelves of rolled scrolls behind.",
   "The prism stands on end, which reads much better than lying flat. The window is not in the picture, so neither the arch nor the shutters "
   "show. The coloured light comes from a hidden lamp and is not traced through the crystal, so I could keep it to the three colours asked for. The "
   "scrolls are soft enough to look like jars at a glance."),
 "F18": (6, "A plain silver medallion on a leather cord hangs from an iron peg in an oak post, close to the camera in the first sun. Past it are a "
   "rack of wooden practice swords with two spears, and a bench with three blunt steel practice swords laid flat, beside a whetstone and rag. A "
   "bucket with a cloth over its rim stands on the swept floor, and a broom leans by the wall.",
   "The whetstone and rag are on the bench, not the floor, and are small. The steel blades lie at a low angle and look dark. With its plain rim "
   "the medallion could pass for a small dish at a glance. The door is behind the camera, so only its sunlight shows."),
 "F20": (4, "The stair is rebuilt as a true newel stair. Worn steps with rain in their hollows climb and curve round the central pillar to a "
   "plank door standing ajar, with lamplight behind it. Grey light comes from an arrow slit, an iron hand rope follows the wall, and a "
   "hooded wool cloak drips on a wooden peg over a wet floor.",
   "The oil lamp in its niche is small and unlit, so the door stays the only warm light. The rain outside the slit is hard to see at this size. "
   "The top of the door is cut by the frame. The wet stone shows as puddles more than an all-over sheen."),
}
inputs = json.load(open(os.path.join(ROOT, "inputs.json")))
before = {x["name"]: list(x["used_by"]) for x in inputs}
by = {x["name"]: x for x in inputs}
for sid, (n, built, issues) in R.items():
    d = load(os.path.join(LOGS, "s_%s-final.json" % sid.lower()))
    sv = next(x for x in d["saves"] if x["name"] == sid)
    tex = sorted(set(textures(d["images"])) | set(d["models"]))
    write("S-" + sid, "S-" + sid, NOTE % {2: "two", 3: "three", 4: "four", 6: "six", 7: "seven"}[n] + built, issues, tex, by, sid, sv["seconds"], (sv["quality"], sv["bytes"], sv["out"]), 300 * 1024)
    for name, u in before.items():
        if sid in u and name not in tex:
            print("REMOVE used_by", name, sid)
for n, x in by.items():
    new = sorted(set(x["used_by"]) - set(before[n]))
    if new:
        print("ADD used_by", n, new)
