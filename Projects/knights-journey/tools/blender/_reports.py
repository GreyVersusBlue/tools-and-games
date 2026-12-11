"""Write reports/<id>.md for a batch of props and icons, and add each
picture to inputs.json's used_by. Plain Python, not Blender.

    python scripts/_reports.py masters/logs/final-props-b2.txt [more logs]

Per-picture textures come from the per-prop preview logs
(masters/logs/props-<id>-preview.json), because a batch final log lumps
every image of the run together. Render seconds and shipped sizes come
from the final console logs (the "SHIPPED" lines) and the final JSON.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGS = os.path.join(ROOT, "masters", "logs")
TEX = re.compile(r"^(.*?)_(diff|nor|nor_gl|rough|disp|arm|ao|spec|bump|metal)_\dk\.(jpg|png|exr)$")

RENDER_NOTE = ("Built in Blender 5.3 (Steam). ART.md asks for 5.2, but Steam has already moved this "
               "machine to 5.3, so every script is pinned to 5.3 and refuses anything else. Cycles on "
               "the GPU (OptiX, RTX 3070 Ti), AgX Medium High Contrast, fixed seeds, 512 samples for the final.")

NONE = "None worth flagging."

# id: (title, what I built, what I couldn't get right)
TEXT = {
 "sealed-message-scroll": ("Sealed message scroll",
  "The same folded parchment packet as in S-B3, sealed with a plain red wax blob and tied once with "
  "twine, with the small creased charcoal scrap tucked behind it. Lit like the other props so it sits on "
  "the parchment UI.",
  "ART.md calls it a rolled scroll. I kept S-B3's folded packet instead so the inventory icon matches the "
  "approved still the player has just seen. One line in props.py swaps it for a rolled scroll if you'd rather."),
 "coded-charcoal-note": ("Coded charcoal note",
  "A small torn scrap of rough parchment with creases and a few short charcoal strokes: marks, not "
  "letters, so nothing reads as writing.",
  "This shares its model with the scrap in S-B3. I thinned its strokes for the close-up and took out a "
  "triangle smudge. S-B3 was not re-rendered, so the scrap in that still has the older, heavier marks. "
  "At scene size the difference doesn't show."),
 "neighboring-castle-letter": ('Neighboring castle letter',
  'Heavy, yellower parchment folded into a packet, the top flap folded down with a lifted edge and creases, and a blue wax seal across the flap edge broken in two, so it reads as opened.',
  'The seal is plain, with no device on it, per the no-heraldry rule.'),
 "captains-map": ("Captain's map",
  'A large aged parchment unrolled flat, its corners held by smooth stones, the edges between them lifting a little. Faint brown ink shows a winding river, hills drawn as rows of humps, a little castle with corner towers, trees as tiny rings and a dotted track. No lettering.',
  'None worth flagging.'),
 "royal-proclamation-scroll": ('Royal proclamation scroll',
  'A long, tightly rolled scroll of pale parchment tied at its middle with a gold ribbon and a wax seal pressed over the knot. It is the grandest paper in the set.',
  'The seal is plain wax with no crown or device, per the no-heraldry rule.'),
 "tournament-entry-scroll": ('Tournament entry scroll',
  'A shorter rolled scroll tied at its middle with green cord and a wax seal over the knot, so it reads as an entry form rather than a decree.',
  'None worth flagging.'),
 "coded-journal": ('Coded journal',
  'A small, thick journal in soft dark brown leather, worn at the corners, with a long leather tie wound round it once and its end lying loose. Ink stains on the cover, grubby page edges.',
  'None worth flagging.'),
 "strategy-book": ('Strategy book',
  'A big leather-over-boards book with four raised bands on a worn spine, brass corner pieces and a strip of faded red cloth as a bookmark.',
  'No title or tooling on the cover, per the no-writing rule. I moved the bookmark to the tail end so it shows from this angle.'),
 "wax-schedule-tablet": ('Wax schedule tablet',
  'A worn oak frame around a recess of dark wax scratched with plain ruled lines and a grid of boxes, some ticked, and a wooden stylus with a bone point and a flat smoothing end lying beside it.',
  'The marks are ruled lines and ticks, kept well away from anything letter-like.'),
 "captured-spy-letters": ('Captured spy letters',
  'Four small folded letters of different sizes and tones, stacked a little askew and tied both ways with string knotted on top. Their seals are broken: red, dark red and black-green.',
  'None worth flagging.'),
 "salted-pork-keg": ('Salted pork keg',
  'A small oak keg with two forged iron hoops, half empty. Meat shows through the salt well below the rim, the three-board lid is knocked ajar and resting tilted on the rim, and white salt is crusted round the rim and spilled at its foot.',
  'None worth flagging.'),
 "loose-wall-brick": ('Loose wall brick',
  'One rough-cut grey-brown building stone the size of a large brick, corners knocked off, faces pitted, with crumbs of old lime mortar still stuck to its bed and one end.',
  'ART.md says brick, but the castle walls are stone, so it is a brick-sized stone. Fired brick would also be fine for 1350 if you want it redder.'),
 "salted-meat-bundle": ('Salted meat bundle',
  'A lump of salted pork wrapped in stained linen, the corners gathered at the top, twisted and tied with string, the four cloth corners standing up like ears.',
  'None worth flagging.'),
 "armor-polishing-cloth": ('Armor polishing cloth',
  'A square of grey wool folded in four and crumpled from use, with dark blotches of metal polish worked in and the corners worn thin and fraying.',
  'None worth flagging.'),
 "day-old-bread-basket": ('Day-old bread basket',
  'A shallow oval basket of peeled willow woven round upright stakes with a thick twisted rim. Inside are three round loaves gone a little dry, with cracked crusts, and a linen napkin tucked down one side.',
  'None worth flagging.'),
 "dried-herb-bundle": ('Dried herb bundle',
  'Broad grey-green sage and fine thyme tied together with several turns of kitchen string, stems cut square at one end and a loop of string for hanging. Each leaf varies a little in colour.',
  'None worth flagging.'),
 "miller-flour-sack": ('Miller flour sack',
  'A white linen flour sack tied at the neck with cord, soft and a little slumped, dusted with flour, with a small spill of flour at its foot.',
  'None worth flagging.'),
 "grain-sack": ('Grain sack',
  'A rough burlap sack, half full and slumped over, tied with cord, dark with damp and mud at the bottom, with a few loose grains of wheat spilled at its foot.',
  'None worth flagging.'),
 "embroidered-saddle-blanket": ('Embroidered saddle blanket',
  'A heavy woollen saddle blanket folded in four, deep blue with a cream border carrying a repeating stepped zigzag.',
  'No lettering and no devices: the pattern is a plain zigzag.'),
 "winners-ribbon": ("Winner's ribbon",
  'A first-place rosette of deep blue silk: an outer ring of pleats, a smaller raised inner ring, a gilded centre boss and two long tails with notched ends.',
  "ART.md asks for a rosette, which is a later style of prize. A plain knotted ribbon would fit 1350 better, so I'm flagging the rosette as a judgment call. No lettering."),
 "show-bridle": ('Show bridle',
  'A clean dark brown bridle laid out flat: crownpiece, cheekpieces with polished brass buckles, a braided browband, a smooth noseband, a jointed snaffle bit with its rings, and the reins looped below. There is no horse, just the tack.',
  'None worth flagging.'),
 "iron-stirrup": ('Iron stirrup',
  'A worn forged iron stirrup standing on its ridged tread, with a rounded-arch frame and the brown stirrup leather threaded through the top slot, folded over and falling behind it onto the ground with a rusty buckle.',
  'None worth flagging.'),
 "squires-helm": ("Squire's helm",
  'A bright steel helm of the early 1300s standing on its rim: a rounded crown with a slight point at the back, a closed visor hinged at the temples with an eye slit and rows of breathing holes, a leather lining band, and a small plume of red feathers in a brass holder on top.',
  'Nothing is inside it and the visor is closed, so there is no face.'),
 "barrel-lid-shield": ('Barrel-lid shield',
  'A round shield made from a barrel lid, lying face down to show how it was made: five rough oak boards, two battens nailed across, a riveted leather handle strap between them, and an iron hoop beaten round the scuffed, dented edge.',
  'I laid it face down so the improvised build shows. Face up it would just be a plain round of planks.'),
 "village-square-torch": ('Village square torch',
  'A burnt-out torch: a straight ash stick, the head a fat wrap of oil-soaked rag bound round in a spiral, blackened and charred, with scorch climbing the wood below and a twine grip near the foot.',
  'None worth flagging.'),
 "steward-seal-stamp": ("Steward's seal stamp",
  'A brass seal matrix lying on its side with its face turned to the viewer, carved with a raised ring, a ring of beads and a six-petalled rosette, on a bell-shaped body with a short dark wooden handle. Beside it is a dab of red wax pressed with the same pattern.',
  'The pattern is plain on purpose: no letters and no device.'),
 "villagers-quarterstaff": ("Villager's quarterstaff",
  'A long straight ash staff, as tall as a man, with a pale smooth grip worn by hands in the middle, darker grubby ends, and a few dents and nicks.',
  'A staff is long and thin, so at icon size it is mostly a diagonal line. That is the shape of the object, but if the UI slot is square, a cropped close-up of the grip might read better.'),
 "pewter-cider-cup": ('Pewter cider cup',
  'A heavy grey pewter cup with a low foot, a broad body with a slight waist, a thickened lip and a wide strap handle. It has a soft shine and a few small dents.',
  'None worth flagging.'),
 "knights-sword": ("Knight's sword",
  'A plain steel arming sword of the 1300s lying flat: a straight blade with a fuller, a straight iron crossguard, a grip bound in leather cord and a wheel pommel. Satin steel with some wear, no engraving.',
  'None worth flagging.'),
 "crystal-prism-medallion": ('Crystal prism medallion',
  'A triangular prism of clear rock crystal in a thin silver wire frame with a loop on top, on a fine dark chain lying in a loose loop. A soft fan of split colours lies on the ground beside it.',
  "The colour fan is a painted glow, not real caustics, which came out noisy in Cycles and didn't read at icon size. At small sizes the prism can look a little like a glass trough."),
 "polished-breastplate": ('Polished breastplate',
  'A bright steel breastplate standing on its lower edge: a rounded front swelling at the chest, a soft ridge down the middle, a deep neck opening and cut-away arm holes with rolled edges, leather straps at the shoulders and waist, and dull dark metal inside.',
  'The outline leans a little toward a vest. It could be rounder at the belly. A one-piece globular breastplate is also right at the late edge of 1350.'),
 "silver-scales": ('Silver scales',
  'A small pair of polished silver balance scales: a round foot, a slim turned column, a beam with an upright pointer, and two shallow pans on three fine chains each, perfectly level.',
  'None worth flagging.'),
 "polished-blade": ('Polished blade',
  'The same arming sword with a mirror polish and a round pommel, so it reads as the finer of the two.',
  'None worth flagging.'),
 "forge-tongs": ('Forge tongs',
  'Long black iron tongs lying flat: two arms riveted where they cross, long reins spreading apart at the ends, short heavy flat jaws, soot-stained and hammer-marked.',
  'None worth flagging.'),
 "signal-lantern": ('Signal lantern',
  'A small square iron lantern with a base tray, four corner posts, a hinged front door, a pierced pyramid roof with a ring handle, and panes of thin scraped horn glowing amber from the candle stub inside. Sooty and lightly rusted.',
  'ART.md asks for glass panels. Glazed lanterns come after 1350, so the panes are horn, which glows amber rather than clear.'),
 "chess-piece-medallion": ('Chess piece medallion',
  'A round bronze disc, hand-struck and softly worn, with a raised border, a ring of pellets and a chess knight in low relief, hung by a bent loop on a dark red ribbon lying in a loose loop.',
  "The knight is a carved playing piece on its round base, not a horse-head portrait. The ribbon loop is a little prominent, and the bronze reads paler than I'd like."),
 "icon-satchel": ("U02 Satchel icon",
  "The worn travel bag from batch 1, with its strap arched over the top, lit from upper left and framed "
  "square for a 128 px inventory slot.",
  "Tested at 18, 20 and 24 px on #2b1f16. The bag body and arched strap hold up as a silhouette at 18 px. "
  "The buckle detail is gone at that size, as expected."),
 "icon-book": ("U03 Book icon",
  "A closed book with a red cover, a pale page edge and a red wax seal dot, seen from three-quarters above.",
  "Tested at 18, 20 and 24 px on #2b1f16. At 18 px it reads as a red block with a pale page line and a dot. "
  "I used a matte key light so the cover doesn't flare pink."),
}


def textures(images):
    out = set()
    for i in images:
        m = TEX.match(i)
        if m:
            out.add(m.group(1))
    return sorted(out)


def preview_images(pid):
    names = glob.glob(os.path.join(LOGS, "props-%s-preview.json" % pid))
    if not names and pid.startswith("icon-"):
        names = glob.glob(os.path.join(LOGS, "ui_icons-%s-preview.json" % pid[5:]))
    if not names and pid == "icon-satchel":      # the batch 1 bag, same model and materials
        names = glob.glob(os.path.join(LOGS, "props-worn-travel-bag-preview.json"))
    if not names:
        return None
    with open(names[0]) as f:
        return json.load(f).get("images", [])


def parse_console(path):
    """name -> (seconds, q, bytes, path)."""
    shipped, secs = {}, {}
    for line in open(path, encoding="utf-8", errors="replace"):
        m = re.search(r"SHIPPED (.+?)\s+\d+x\d+\s+q=(\d+)\s+(\d+) bytes", line)
        if m:
            p = m.group(1)
            name = os.path.splitext(os.path.basename(p))[0]
            shipped[name] = (int(m.group(2)), int(m.group(3)), p)
    return shipped


def final_seconds():
    out = {}
    for j in glob.glob(os.path.join(LOGS, "*-final.json")):
        with open(j) as f:
            d = json.load(f)
        for s in d.get("saves", []):
            out[s["name"]] = s.get("seconds", 0)
    return out


def main():
    shipped = {}
    for p in sys.argv[1:]:
        shipped.update(parse_console(p))
    secs = final_seconds()
    with open(os.path.join(ROOT, "inputs.json")) as f:
        inputs = json.load(f)
    by_name = {x["name"]: x for x in inputs}
    for pid, (title, built, issues) in TEXT.items():
        if pid not in shipped:
            print("not shipped yet:", pid)
            continue
        imgs = preview_images(pid) or []
        tex = textures(imgs)
        lines = []
        for t in tex:
            e = by_name.get(t)
            if e is None:
                print("WARNING %s uses %s, not in inputs.json" % (pid, t))
                continue
            lines.append("- %s (%s, %s)" % (t, e["library"], e["licence"]))
            if pid not in e["used_by"]:
                e["used_by"] = sorted(e["used_by"] + [pid])
        q, n, path = shipped[pid]
        rel = os.path.relpath(path, ROOT).replace("\\", "/") if os.path.isabs(path) else path
        lim = 20000 if pid.startswith("icon-") else 120000
        body = ["# %s" % pid if not pid.startswith("icon-") else "# %s" % title, "",
                "## What I built", "", built, "",
                "## What I couldn't get right", "", issues, "",
                "## Outside inputs", "",
                "\n".join(lines) if lines else "None: everything is procedural.", "",
                "## Render", "", RENDER_NOTE, "",
                "- `%s`: rendered in %d s; shipped as `%s`, WebP quality %d, %d KB (%s)" % (
                    pid, round(secs.get(pid, 0)), rel, q, round(n / 1024),
                    "within the size limit" if n <= lim else "OVER the size limit"), ""]
        rid = {"icon-satchel": "U02", "icon-book": "U03"}.get(pid, pid)
        with open(os.path.join(ROOT, "reports", rid + ".md"), "w", encoding="utf-8") as f:
            f.write("\n".join(body))
    with open(os.path.join(ROOT, "inputs.json"), "w") as f:
        json.dump(inputs, f, indent=1)
    print("reports written")


main()
