"""Write reports/S-<id>.md for the batch 3 scenes and reports/<id>.md for
the four props redone after the batch 2 review, and add each picture to
inputs.json's used_by. Plain Python, not Blender.

    python scripts/_reports_b3.py masters/logs/final-scenes-b3.txt

Textures and render seconds come from masters/logs/s_<id>-final.json (and
props-<id>-preview.json for the props); shipped sizes from the console log.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGS = os.path.join(ROOT, "masters", "logs")
TEX = re.compile(r"^(.*?)_(diff|nor|nor_gl|rough|disp|arm|ao|spec|bump|metal)_\dk\.(jpg|png|exr)$")
RENDER_NOTE = ("Built in Blender 5.3 (Steam). ART.md asks for 5.2, but Steam has already moved this machine to 5.3, "
               "so every script is pinned to 5.3 and refuses anything else. Cycles on the GPU (OptiX, RTX 3070 Ti), "
               "AgX Medium High Contrast, fixed seeds, 512 samples for the final.")

SCENES = {
 "C1": ("s_c1",
  "Long lens, low on the courtyard cobbles. The untangled lead rope lies slack in a loose curl in the sharp "
  "foreground, lit by a bar of sun. Behind it, going soft, a trough on its post, a hay bale against the wall, "
  "a bucket and scattered hay. The black horse stands far off by the stable's open half-door with its head "
  "right down, a calm dark shape. The bottom band is the shadow of the shed roof across the cobbles.",
  "The rope needed the sun on it and the bottom band needed to be dark, and the courtyard sheds wouldn't give "
  "both. So there is an invisible strip just off the left of the frame that casts the shadow across the "
  "bottom. It is honest shadow in the picture, but nothing in the set casts it. Sun elevation is the "
  "preset's; I set the sun direction to the west."),
 "C2": ("s_c2",
  "Stable aisle at the west end, looking east down the row. In the third stall, which I made an open standing "
  "stall so you can see in, the black stallion stands quiet with its quarters and tail to the aisle, rimmed "
  "by the low sun coming in through the big south door. A rubbing cloth hangs over the near stall's rail, a hay "
  "net from a hook up on the post. A wooden bucket of water, a stiff dandy brush and an iron curry comb lie on "
  "the straw in the aisle. Through the door the yard glows gold, and a tiny hooded figure stands with its back "
  "turned by the far fence (the guard checks it is under 8%).",
  "I lowered the `late` sun to 8 degrees (preset 14) so its light gets under the door lintel and onto the "
  "horse. Even so, it took an added warm spot shaped like the sun's shaft to rim the quarters. The horse "
  "reads as a back-view shape. The cloth on the near rail is soft and partly cut by the frame. The far "
  "figure is tiny: it is there, but you have to look for it."),
 "C3": ("s_c3",
  "Table lens low on the storeroom floor. A dark gap where a block is missing from the rough east wall, "
  "daylight and grass outside, and a low beam of sun coming through it across the floor. The block lies on "
  "the floor with mortar crumbs round it. Breadcrumbs and salt grains run in a trail toward the hole. Barrels "
  "and a shelf of jugs and a sack sit in shadow, with a coiled rope on a peg and hanging herb braids.",
  "The sun is set very low (elevation 8.5, preset 34) so the beam comes through the hole instead of hitting "
  "the reveal. The wall was a little bright in the last preview; I darkened its texture after that, and the "
  "final is the first time that change was seen. A soft fill from the room side keeps the barrels from "
  "going black."),
 "C4": ("s_c4",
  "Storeroom at night. A barrel lid is the table: round dark-crusted loaves and heel ends on a linen cloth, "
  "carrots, a turnip, onions and a strip of salt pork. A horn-sided lantern (horn panes, no glass) stands on a "
  "second barrel beside it. Sacks sit in shadow, and across the room an open doorway leads into a dark stone "
  "passage with an orange torch glow on its wall, as if someone is coming.",
  "I added the passage behind the doorway for this picture (`south_door` in sets/storeroom.py). The torch "
  "itself is round the corner and out of sight, so only its glow shows. The lantern is a little hotter than "
  "a real horn lantern would be, so the food reads."),
 "C5": ("s_c5",
  "From the messenger-ways embrasure at dusk, looking down at the courtyard. On the ledge, the unfolded "
  "parchment with faint charcoal marks (angular, abstract, illegible) and the sealed message beside it. The "
  "old wooden shutter stands open. Below, in soft focus: the closed east gate, a loaded wagon under canvas, "
  "and five tiny cloaked figures with their backs to the camera, lit from behind by a merchant's lantern by "
  "the gate. The guard puts each figure at 7.2 to 7.7% of the frame height.",
  "I widened the window slit (the `SLIT` setting) for this picture so the yard shows. With the brief's "
  "narrower slit it was a sliver. The sun is just below the horizon (elevation -1, preset 2.2), because at "
  "the preset height the stone reveals went orange and flat. The sealed message lies right at the edge of "
  "the frame and may be partly cut."),
 "C6": ("s_c6",
  "Standing in the dark steward's office, looking west at the doorway. The heavy woodland tapestry (greens "
  "and browns in a coarse weave, nothing figurative) has been pulled aside and gathered in folds on a pole. "
  "Through the doorway is the small stone room: an iron wall torch burning on the far wall, a plain oak table "
  "with the delivered letter and its broken red seal, a candle stub, two pewter cups and three stools set "
  "round the table. A shelf of scroll tubes is on the side wall. The office floor in front is plain boards in "
  "shadow.",
  "The letter and broken seal are on the table but small at this distance. They read as a pale packet, not "
  "clearly as a broken seal. The third stool is half hidden by the table. The tapestry needed a soft warm "
  "light from inside the office to show at all. The torch flame sits high, so mostly its glow on the wall "
  "shows."),
 "D1": ("s_d1",
  "Wide lens, low in the south-west of the training yard before sunrise. Raked sand ring with a single set of "
  "hoofprints wandering across it from the stable door. A horn lantern glows amber on its own post in front. "
  "A saddle sits on a saddle rack beside it with the folded blanket. The practice posts stand in their line "
  "and the fence runs round. In the open stable door at the far end a black horse stands as a silhouette "
  "against a dim lamp inside. Mist lies low on the ground.",
  "The saddle is on a short rack I added, not the ring fence: the fence is behind the camera in this "
  "framing. The hoofprints were invisible in the previews (a layering bug in the print mesh, now fixed). The "
  "final is the first time they appear, so they may still be faint. The blanket on the rack is small."),
 "D2": ("s_d2",
  "Table lens just outside the ring fence, looking in over the top rail. Sharp in front: an iron hoof pick "
  "hooked on the rail and a braided hank of black horsehair with red-brown wool ties and loose tufts. "
  "Leather halters hang in a row along the rail to the right, going soft. The sand inside is churned with "
  "crossing hoofprints, and two horses stand far off, small and blurred.",
  "The brush and curry comb on the post top, and the bench with its bucket, are in the set but outside "
  "this framing. The heroes needed to be this close for the shallow focus. I moved the far horses further "
  "back after the last preview so they sit lower in the frame, and the final is the first look at that. "
  "There's no grey coat in the kit, so the second horse is black."),
 "D3": ("s_d3",
  "The armory in grey daylight. A mail hauberk hangs on a wooden T-stand in front, with sleeves to the elbows, "
  "its surface a field of small irregular rings that glint. On the north wall: leather belts on pegs, a plain "
  "conical nasal helm on a peg, and sheathed swords standing in a rack. A bench to the right carries the "
  "polishing cloth with a clay pot of grease, a whetstone and an oil flask. In the far corner a forge hood "
  "over a bed of coals, dim.",
  "The mail is the weak point. Rings at their true size are smaller than a pixel at this distance, so it "
  "is a ring texture rather than modelled links. In the previews it read as grey cloth. I reworked the "
  "material in a separate test, and the final is the first time the scene has been rendered with it. The "
  "stand's shape is plain, and the forge reads as a warm glow more than a forge."),
 "D4": ("s_d4",
  "The stable aisle at dusk, looking down the row of empty stalls, each with clean straw and its upper door "
  "folded back. A heavy iron-banded oak bar has been fitted across the nearest stall. A horn lantern hangs on "
  "the near post with a folded parchment of faint lines pinned beside it. Coiled lead ropes hang on pegs along "
  "the fronts, a water trough stands by the far wall, and the loft ladder climbs at the far end, where the "
  "open door lets in the deep blue of evening.",
  "The pinned letter is small. You see a pale note on the post, not its lines. The straw inside the stalls "
  "is mostly hidden by the stall fronts from this height. The sun is just below the horizon (elevation "
  "-1.5) so only blue sky comes through the door."),
 "D5": ("s_d5",
  "High in the corner of the castle kitchen, looking across the long scrubbed table. Five matching work "
  "places run down it, each a board, a knife, an earthen bowl of herbs or cut roots, a turnip and a dusting "
  "of flour. At the hearth end a roast joint sits on a pewter platter. Copper and iron pots hang from the "
  "beams, and the big stone hearth burns under a cauldron on its chain. Sunlight comes through two open "
  "window bays in the south wall and lies in bright patches on the floor through a light haze.",
  "The steam over the cauldron is a faint volume and barely shows in the final. The roast is small at this "
  "distance; it reads as the one finished dish mostly by its place on the platter. The shutters hang open "
  "on the outside of the wall, so from in here you see the open bays rather than the shutters."),
 "D6": ("s_d6",
  "Storeroom at dawn, table lens on a work table. Three baskets sorted by kind: day-old loaves; carrot tops, "
  "onion ends and cabbage leaves; clean beef bones. A notched tally stick with a twist of cord, a clay jug "
  "and a wooden spoon. Sacks and barrels are in shadow behind. The table edge fills the bottom strip.",
  "The pale square of dawn light on the floor does not show: with the window where the set has it and the "
  "camera where the baskets read, the patch falls out of frame. I tried twice and chose the baskets. Sun "
  "elevation 9 (preset 4) so the light clears the window reveal. I nudged the aim after the last preview, "
  "and the final is the first look at that."),
 "D7": ("s_d7",
  "Wide lens at the edge of the village under grey cloud. In front, a willow basket with a cloth over it "
  "sits on a fence post. Beyond, dry cracked earth with thin brittle stalks of barley, a dirt lane with dry "
  "ruts along the split-rail fence, a wooden post windmill with its sails still, a thatched cottage at the "
  "left edge and a dark treeline. The bottom strip is the lane.",
  "The cloth on the basket is flat and pale; it reads as a cover but not as soft linen. The treeline is "
  "simple rounded masses. The cracked earth shows mainly in the lane's foreground."),
 "D8": ("s_d8",
  "From the steward's seat, across his oak desk to the open window. On the desk: a leather-bound ledger open "
  "on ruled lines of illegible scribble, the brass seal matrix with a stick of red wax, a quill in its "
  "inkpot and an iron candlestick. Scroll shelves are on the wall at the left. Through the open shutters "
  "(no glass): the courtyard roofs and the far curtain wall, small and bright. The desk edge fills the "
  "bottom strip.",
  "The pushed-back chair did not make it into the previews. I moved it after the last round and in the final it "
  "shows only as its back, at the left edge. The seal matrix is small. The desk wood came out a little red."),
 "D9": ("s_d9",
  "Long lens, low on the messenger courtyard cobbles at dusk, toward the foot of the stair that climbs the "
  "inner wall to the guard tower. Heavy crates stand stacked by the stair foot, nailed, roped both ways with "
  "a blob of wax on each knot. A horn lantern burns low on the top crate. A dark cloak lies over the front "
  "crate with nobody in it, and a leather satchel lies dropped on the cobbles. The barred door is in the "
  "tower foot at the right. The deep blue of dusk is in the light and above the wall.",
  "This was the hardest frame of the batch and it is still the weakest. With a long lens you can't get crates on the "
  "ground and the sky above a castle wall in the same picture, so I lowered the courtyard's inner wall to 2.4 m for this "
  "shot; the dusk sky now shows only as purple gaps between the merlons. The crates, lantern and barred door read. The "
  "cloak over the front crate and the dropped satchel are too dark to read, and the stair blocks at the left are heavy. "
  "I used all four previews and the last change was unpreviewed. If it needs a redo I'd go back to a normal lens."),
 "D10": ("s_d10",
  "The hidden planning room at night. Two long tables stand end to end, covered in hand-drawn maps: faint "
  "brown rivers, rows of little hill humps and small squares, all marks and no writing. River stones hold the "
  "corners and an iron key lies on one map. A candelabra of five beeswax candles burns on the far table. "
  "Three leather cloaks hang on pegs on the wall, with the open shutter of the window slit at the right. In "
  "front, the captain's plain open nasal helm sits on a stool. Two iron wall torches light the room from "
  "the sides.",
  "The torches themselves are outside this framing; their light is in the room. The key is small. The "
  "window slit shows only as its open shutter at the top right edge."),
 "D11": ("s_d11",
  "The empty messenger courtyard under a cold moon. On the wall beside the dressed stone archway, a leather "
  "satchel with a buckled flap hangs from an iron peg, sharp. Under it is a worn bench with a folded message "
  "closed with a blank wax blob. The wet cobbles catch glints of moonlight. Through the arch a distant guard "
  "tower stands against the sky. There is no warm light anywhere.",
  "The sky through the arch came out a lighter blue than I wanted for moonlight. The moon lights the wall "
  "from the east (a second moon lamp) because the brief's moonlit glints and a lit satchel pull in opposite "
  "directions. The barrel and the small tree are in the set but out of this framing. There's one bright "
  "glint near the bottom edge."),
 "D12": ("s_d12",
  "Table lens across the sealing table in the messenger-ways, looking down the corridor. In front: a rolled "
  "scroll tied with a ribbon and sealed in red, a pewter seal on its side, a stick of red wax, a lit candle "
  "in a pewter holder, a quill in its inkpot and a second scroll. Behind, going soft, a long wall of "
  "pigeonholes holding rolled scrolls.",
  "I changed the framing to look along the corridor so the pigeonholes could fall out of focus behind the "
  "table. Straight on, they sat right behind the scroll and stayed sharp. The seal is pewter, not brass "
  "(the brief allows either). The quill's vane is plain grey-brown."),
}

PROPS = {
 "wax-schedule-tablet": ("Wax schedule tablet (redo)",
  "Redone after review. A wooden two-leaf tablet (a diptych) lying open, the leaves joined at the spine by "
  "two leather thongs. Each leaf is a worn oak frame round dark wax. The wax carries faint scratched guide "
  "lines and a few short wandering strokes, with no grid, ticks, letters or symbols. A bone stylus lies "
  "beside it.",
  "The stylus is thin and pale, so at small sizes it nearly disappears against the cream. The strokes are "
  "drawn as wavy scratches; at 768 px they read as marks, not writing."),
 "winners-ribbon": ("Winner's ribbon (redo)",
  "Redone after review. A long silk favour in deep blue lying in a loose S, slightly creased and twisted, "
  "tied with a few wraps round the stem of a short laurel sprig. One end is frayed into loose threads; the "
  "other has a small tassel. No rosette, no medal.",
  "The silk reads a brighter blue than I asked for under the prop lighting, and its sheen is soft. The "
  "laurel leaves are simple shapes."),
 "polished-breastplate": ("Polished breastplate (redo)",
  "Redone after review. A single steel breastplate of the rounded 1340s form, standing three-quarter: a "
  "deep swelling chest with a central ridge, a scooped neck, scooped arm openings and rolled edges all "
  "round. Two leather straps rise from the top corners and fall away behind, with plain iron buckles and "
  "rivets.",
  "It is much brighter and rounder than the first version, but polished steel only shows what it reflects, "
  "so it reads silver-grey rather than mirror-bright. The central ridge is subtle. Lit in the same studio as "
  "the other metal props."),
 "crystal-prism-medallion": ("Crystal medallion (redo)",
  "Redone after review. A round silver medallion about 4.6 cm across, a plain raised rim and a ring of "
  "beading, with a small faceted rock crystal set in a raised bezel and held by four claws. A loop at the "
  "top runs onto a fine silver chain lying in a loose loop. The crystal throws hard glints. Nothing is "
  "painted on.",
  "The id still says prism, but the brief now asks for a set crystal, so it is no longer a prism. The "
  "glints come from the crystal's facets and dispersion in the studio light. There are no true caustics "
  "on the silver: Cycles' caustics at this size were noise."),
}


def textures(images):
    out = set()
    for i in images or []:
        m = TEX.match(i)
        if m:
            out.add(m.group(1))
    return sorted(out)


def load(path):
    try:
        with open(path) as f:
            return json.load(f)
    except OSError:
        return {}


def parse_console(path):
    shipped, times = {}, {}
    for line in open(path, encoding="utf-8", errors="replace"):
        m = re.search(r"SHIPPED (.+?)\s+\d+x\d+\s+q=(\d+)\s+(\d+) bytes", line)
        if m:
            p = m.group(1)
            shipped[os.path.splitext(os.path.basename(p))[0]] = (int(m.group(2)), int(m.group(3)), p)
        m = re.match(r"TIME (\S+) (\d+)", line)
        if m:
            times[m.group(1)] = int(m.group(2))
    return shipped, times


def write(rid, title, built, issues, tex, inputs_by, used, secs, ship, lim):
    lines = []
    for t in tex:
        e = inputs_by.get(t)
        if e is None:
            print("WARNING %s uses %s, not in inputs.json" % (rid, t))
            continue
        lines.append("- %s (%s, %s)" % (t, e["library"], e["licence"]))
        if used not in e["used_by"]:
            e["used_by"] = sorted(e["used_by"] + [used])
    q, n, path = ship
    rel = os.path.relpath(path, ROOT).replace("\\", "/") if os.path.isabs(path) else path
    body = ["# %s" % title, "", "## What I built", "", built, "", "## What I couldn't get right", "", issues, "",
            "## Outside inputs", "", "\n".join(lines) if lines else "None: everything is procedural.", "",
            "## Render", "", RENDER_NOTE, "",
            "- `%s`: rendered in %d s; shipped as `%s`, WebP quality %d, %d KB (%s)" % (
                used, round(secs), rel, q, round(n / 1024), "within the size limit" if n <= lim else "OVER the size limit"), ""]
    with open(os.path.join(ROOT, "reports", rid + ".md"), "w", encoding="utf-8") as f:
        f.write("\n".join(body))


def main():
    with open(os.path.join(ROOT, "inputs.json")) as f:
        inputs = json.load(f)
    by = {x["name"]: x for x in inputs}
    for sid, (script, built, issues) in SCENES.items():
        d = load(os.path.join(LOGS, "%s-final.json" % script))
        sv = next((x for x in d.get("saves", []) if x["name"] == sid), None)
        if sv is None:
            print("not shipped yet:", sid)
            continue
        imgs = d.get("images") or load(os.path.join(LOGS, "%s-preview.json" % script)).get("images")
        write("S-" + sid, "S-" + sid, built, issues, textures(imgs), by, sid, sv["seconds"],
              (sv["quality"], sv["bytes"], sv["out"]), 300 * 1024)
    finals = [load(f) for f in glob.glob(os.path.join(LOGS, "props-*-final.json"))]
    for pid, (title, built, issues) in PROPS.items():
        sv = None
        for d in finals:
            for x in d.get("saves", []):
                if x["name"] == pid:
                    sv = x
        if sv is None:
            print("not shipped yet:", pid)
            continue
        imgs = load(os.path.join(LOGS, "props-%s-preview.json" % pid)).get("images")
        write(pid, pid, built, issues, textures(imgs), by, pid, sv["seconds"], (sv["quality"], sv["bytes"], sv["out"]), 120000)
    with open(os.path.join(ROOT, "inputs.json"), "w") as f:
        json.dump(inputs, f, indent=1)
    print("reports written")

main()
