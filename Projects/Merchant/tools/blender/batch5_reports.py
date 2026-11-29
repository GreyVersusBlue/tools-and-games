"""Write the per-picture reports for batch 5 (reports/<file>.md) and, with
--summary, reports/batch-5.md. Plain Python (no Blender):

    python scripts/batch5_reports.py            # the per-picture reports
    python scripts/batch5_reports.py --summary  # batch-5.md, run LAST
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "out")
REPORTS = os.path.join(ROOT, "reports")
LOGS = os.path.join(ROOT, "masters", "logs")


def webp_size(path):
    """Width and height of a WebP file, read from its header."""
    with open(path, "rb") as f:
        d = f.read(40)
    kind = d[12:16]
    if kind == b"VP8X":
        w = 1 + int.from_bytes(d[24:27], "little")
        h = 1 + int.from_bytes(d[27:30], "little")
    elif kind == b"VP8L":
        b = int.from_bytes(d[21:25], "little")
        w, h = (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
    else:
        w, h = struct.unpack("<HH", d[26:30])
        w, h = w & 0x3FFF, h & 0x3FFF
    return w, h


def timings():
    t, gpu, blender = {}, None, None
    for fn in ("a01-night-final.json", "a09-final.json", "a10-final.json", "a15-incense-final.json",
               "a16-batch5-final.json"):
        rec = json.load(open(os.path.join(LOGS, fn)))
        gpu, blender = rec["gpu"], rec["blender"]
        for s in rec["saves"]:
            t[s["name"]] = (s["seconds"], s["quality"])
    return t, gpu, blender


LIMIT = {"still": 400 * 1024, "good": 120 * 1024, "object": 150 * 1024}

# name: (kind, wanted size, requests, report body)
PICS = {
"desk-night": ("still", (1920, 1080), "21", """\
**Script:** `scripts/a01_desk.py -- --final --light night` (A02).

## What changed
The batch 2 night desk let the lamp's pool burn out to white over about 5% of the table's empty middle, because the lamp's nozzle (and so its flame) pointed into the middle and the lamp burned at 30 W.

- **The lamp is turned round on its own spot.** Its body stays exactly where it is by day and at dusk; only its heading changes (200 to -15 degrees), so the nozzle and flame now point out to the table's right edge. The brightest spot on the table (measured on a blurred copy) is at 0.83, 0.37 of the frame, outside the safe area 0.22, 0.19, 0.56, 0.62.
- **The flame burns lower,** 4.5 W instead of 30, with a large dim warm bounce light (3 W) over the right of the table so the pool fades into warm dark rather than black.
- **Moonlight through the lattice is stronger and lower** (the moon preset at 10 times strength and 22 degrees instead of 38), so a soft cold diamond pattern from the window screen lies across the ledger and the middle of the table. That keeps the winter desk from looking flat, and it echoes the dusk desk's lattice shadows.

## Measured in the shipped file (safe area only)
| | night (batch 5) | dusk | night (batch 2) |
|---|---|---|---|
| mean luminance | 48.8 | 75.0 | 88.0 |
| pixels at 250 or more | 0.008% | 0.32% | 6.4% |

The bare wood in the middle has no clipped pixel at all. The 0.008% are pinpoint glints on the brass inkwell and weights at the top edge and on the rim of the lamp's glaze, which sit just inside the safe rectangle. The middle reads like the dusk desk, darker, and dark text on a pale card stays easy to read.

## Changes from the brief
- A02 says that laid over A01 nothing has moved. At night the lamp is now turned (not moved): request 21 allowed moving it, and turning it on the spot was the smallest change that put the flame outside the middle. Day and dusk are untouched.

## Outside inputs
Same as A01 (see `inputs.json`). None new.
"""),
"mountain-pass": ("still", (1920, 1080), "15, 20", """\
**Script:** `scripts/a09_pass.py -- --final` (A09), rebuilt.

## What changed
The batch 3 camera stood low on a narrow valley floor between 380 m walls, which bent the slopes into a funnel and made the track curl. The scene is rebuilt:

- **Lens:** the `wide` lens (24 mm) the other wide views use, as request 20 and the batch note ask. The camera stands 16 m up on the right-hand side of a broad U-shaped valley, looking to the notch, so the walls fall away to both sides instead of closing in.
- **The track** enters at the lower left and runs to the notch with one gentle S-bend in the middle distance (no loops).
- **The notch** is a low saddle between the two walls, with a far ridge behind.
- **The walls** are broken by buttresses and gullies where snow lodges in streaks, lower toward the notch.
- **The lower third** is plain drifted snow with nothing in it (its brightness varies by less than 2 levels).
- **The animals** (request 15): far up the track, three one-humped camels, three mules, one two-humped camel and three walkers, loaded, all dark shapes. They show as a short string of shapes on the bend at about 360 to 420 m. All pass the 5% guard by a wide margin.
- **Snowfall:** flakes are now soft round dots (they were visible squares). This is a change to `kit_terrain.flakes` (UVs on each flake) and the `snowflake` material in `common.py`; only A09 uses them.
- Also the stone cairn beside the track and the stone shelter with smoke.

## Changes from the brief
- ART v2's A09 entry still says `normal`. Request 20 says to use the `wide` lens, so I used `wide`. The funnel came from where the camera stood, not from the lens: the batch 3 script already used the 40 mm `normal` lens.
- The lower third is calm and plain but not darker than the sky. Under flat overcast light, snow facing the sky can't be put in shadow without inventing a light, so I left it plain.
- I took five rounds of preview and fix (one over ART's four): the first final showed the caravan stacked into a single dot, so I bent the track and brought the caravan nearer.

## Not right yet
- The caravan is small: a short string of dark shapes, readable but tiny.
- The few large boulders are reddish scans and look slightly warm against the grey snow.

## Outside inputs
Poly Haven (CC0): snow_field_puresky (sky), rock_face (rock), snow_02 (snow on the shelter and cairn), namaqualand_boulder_02/03/05 (boulders). All were already downloaded; `inputs.json` `used_by` lists updated.
"""),
"caravanserai-night": ("still", (1920, 1080), "19", """\
**Script:** `scripts/a10_caravanserai.py -- --final` (A10).

## What changed
- **The moonlit sky:** the world is now the CC0 sky photo qwantani_moonrise (Poly Haven), dimmed and tinted blue, so the roofline stands against a deep blue night sky with stars. The moon lamp is kept for the raking cold light and the shadows.
- **The arcades read:** the exposure is up a little (1.6 to 1.9) and the sky's light fills the galleries, so both floors of pointed arches, the cell doors and the warm lamps in the bays are clear.
- **No flat grey slab:** the slab in the lower right was the moonlit court floor in an untextured material. The court is now paved with worn stone (a new `court_paving` material in `common.py`: the sea-worn sandstone scan, darkened, with broad dusty patches). The moonlit part shows its paving; the rest of the lower third is dark, plain stone.
- The gate's ablaq courses are toned down from near white to a stone colour.

Mean luminance of the frame went from near black to about 35 of 255. The lower third stays dark and calm for text.

## Not right yet
- The kneeling camels and the figures round the fire are small dark lumps; they read as shapes, not as camels and people.
- The gate block is a plain striped mass above the roofline; it could use a cornice.

## Outside inputs
Poly Haven (CC0): qwantani_moonrise_puresky (sky, newly in use), large_sandstone_blocks (walls, ablaq), seaworn_sandstone_brick (court paving), weathered_planks (gate leaves). See `inputs.json`.
"""),
"good-incense": ("good", (768, 768), "3", """\
**Script:** `scripts/a15_goods.py -- --final --good incense` (A15).

## What changed
Request 3: good incense is "thick, white and clean"; yellow is old or badly kept.

- **A bowl of whitish resin lumps:** milky, cloudy tears with a dry, matt bloom (a new `resin_white` material). They are irregular tears in two sizes, not even beads (the batch 2 lumps read as chickpeas).
- **A few yellowed:** about one lump in seven keeps the old amber resin material.
- **Beside a small brass burner:** the footed brass burner with its pierced dome and flat handle, unchanged.
- The bowl is a darker clay so the white resin stands out, and no lump pokes through the bowl's wall any more.

Same rig as the other ten goods (camera, light, scale), so the set still matches.

## Outside inputs
None.
"""),
"letter-sealed": ("object", (600, 300), "5, 14", """\
**Script:** `scripts/a16_objects.py -- --final --obj letter-sealed` (A16).

## What changed
- **Exactly 600 x 300 px** (request 5). The frame is now padded to the exact shipped aspect around the object and its shadow, so the packet keeps its own shape.
- **Tied with thread, no seal** (request 14: the seal is optional). The batch 2 ink rosette is gone.
- **An address written upside down in a few illegible lines:** three short lines of soft, broken ink strokes (a new `ink_strokes` helper in `kit_props.py` and a `soft_ink` material in `common.py`). Arabic-script lines run right to left and sit flush right; turned upside down they sit flush left with ragged right ends, near the top edge, and that is how they are laid. The strokes are gentle waves only, with no turns or loops, so no letter shape can form. The thread passes over them.

## Outside inputs
Poly Haven (CC0): hessian_380 (thread). See `inputs.json`.
"""),
"letter-open": ("object", (900, 1200), "5", """\
**Script:** `scripts/a16_objects.py -- --final --obj letter-open` (A16).

## What changed
Only the size (request 5): exactly 900 x 1200 px. The sheet is 16.2 x 22.2 cm so it nearly fills the 3:4 frame; the frame is padded to the exact aspect. The paper, fold lines and faint illegible ink on the upper two thirds are as before.

## Outside inputs
None.
"""),
"sheet-blank": ("object", (1200, 1600), "5", """\
**Script:** `scripts/a16_objects.py -- --final --obj sheet-blank` (A16).

## What changed
Only the size (request 5): exactly 1200 x 1600 px, with the frame padded to the exact aspect. The sheet stays pale and even with fold lines and no ink, so dark text over it is easy to read.

## Outside inputs
None.
"""),
"contract": ("object", (600, 1200), "5, 13", """\
**Script:** `scripts/a16_objects.py -- --final --obj contract` (A16).

## What changed
- **Exactly 600 x 1200 px** (request 5), with the frame padded to the exact aspect.
- **No stamps** (request 13). At the foot there are four short, soft strokes of ink in a row, each unreadable, standing for the witnesses' signatures. Each is a wavering pen line with a shorter stroke under part of it, partly see-through and patchy where the reed ran dry (the same `ink_strokes` helper and `soft_ink` material as the sealed letter). Waves only, no loops, so no letter can be read.
- The faint illegible lines above are as before.

## Outside inputs
None.
"""),
"ledger-open": ("object", (1600, 1000), "5", """\
**Script:** `scripts/a16_objects.py -- --final --obj ledger-open` (A16).

## What changed
Only the size (request 5): exactly 1600 x 1000 px, with the frame padded to the exact aspect. The ledger itself (bound, open flat, faintly ruled, mostly empty) is unchanged.

## Outside inputs
Poly Haven (CC0): brown_leather (cover). See `inputs.json`.
"""),
"seal-5": ("object", (256, 256), "18", """\
**Script:** `scripts/a16_objects.py -- --final --obj seal-5` (A16). Device `leaves` in `kit_props.device`.

## What changed
Request 18: the crescent of leaves read as a capital C with a dot inside it. It is now plainly leaves: **seven separate pointed leaves round a wide arc open at the top**, like the two branches of a laurel. Each leaf leans out from the arc and points up toward the gap. No stem joins them and **there is no dot** in the middle. The same pressed clay and raised relief as the other seven.

A first try with six small leaves on a shallow arc read like a smile at 48 px; with no face allowed anywhere I dropped it for the wider, larger laurel.

## Check at 48 px
Checked on a contact sheet beside seals 1 to 8 at 48 px (and at 128). It reads as a sprig of leaves and is easy to tell from the palm leaf (3), the ring of dots (4) and the rosette (8).

## Outside inputs
None.
"""),
}

HOUSE_TXT = {
    "seal-house-spice": ("a curving pepper vine: a stem with three pointed leaves and a hanging cluster of round berries",
                         "At 48 px it reads as a sprig with berries; it is the busiest of the three."),
    "seal-house-cloth": ("a swatch of woven cloth: three bands each way passing over and under inside a square border",
                         "At 48 px it reads as a woven square, clearly unlike the lozenge (6)."),
    "seal-house-newcomer": ("a seed with a young shoot and two first leaves opening from it",
                            "At 48 px it reads as a small sprout."),
}
for name, (dev, note) in HOUSE_TXT.items():
    PICS[name] = ("object", (256, 256), "22", """\
**Script:** `scripts/a16_objects.py -- --final --obj %s` (A16). New in batch 5.

## What it is
A house seal for the new-game screen (request 22), in the agents' seal style: pressed clay, a raised rim, a raised device. The device is %s. No letters, no faces.

**Distinct from the agents' seals:** every house seal carries a ring of twenty small raised beads inside its rim, and its device is a little smaller to make room. None of the eight agents' seals has the ring, so a house seal is told apart at a glance, as well as by its device.

## Check at 48 px
%s Checked on a contact sheet beside the eight agents' seals.

## Outside inputs
None.
""" % (name, dev, note))

MARK_TXT = {
    "mark-clerk": "a reed pen laid across a squat round inkwell (the pen has a cut nib and a node)",
    "mark-broker": "a balance: a post on a foot, a beam, and two pans hanging on cords",
    "mark-neighbour": "a door under a pointed arch, its upper panel a lattice, with a latch",
    "mark-accounts": "an open ledger: two pages with ruled lines and nothing written",
}
for name, dev in MARK_TXT.items():
    PICS[name] = ("object", (256, 256), "23", """\
**Script:** `scripts/a16_objects.py -- --final --obj %s` (A16). New in batch 5.

## What it is
A mark for papers that come from no agent (request 23), in the seals' style: pressed clay, a raised rim, a raised device. The device is %s. No letters, no faces, no numerals. Marks have no bead ring, so they sit with the agents' seals rather than the houses'.

## Check at 48 px
Checked on a contact sheet beside the seals: the four marks read as a pen and pot, a scale, a door and a book, and are told apart from each other and from the seals.

## Outside inputs
None.
""" % (name, dev))


def per_picture():
    t, gpu, blender = timings()
    os.makedirs(REPORTS, exist_ok=True)
    for name, (kind, want, reqs, body) in PICS.items():
        p = os.path.join(OUT, name + ".webp")
        w, h = webp_size(p)
        n = os.path.getsize(p)
        assert (w, h) == want, (name, w, h)
        assert n <= LIMIT[kind], (name, n)
        sec, q = t[name]
        txt = "# %s (batch 5)\n\n**File:** `out/%s.webp`, %d x %d px, %d bytes (limit %d), WebP quality %d. **Requests met:** %s.\n\n%s\n## Render time\nFinal render (512 samples, adaptive, OpenImageDenoise) on the GPU (%s, %s), Blender %s: %.0f s.\n" % (
            name, name, w, h, n, LIMIT[kind], q, reqs, body, gpu["type"], ", ".join(gpu["devices"]), blender, sec)
        open(os.path.join(REPORTS, name + ".md"), "w", encoding="utf-8").write(txt)
        print("wrote", name)


def summary():
    t, gpu, blender = timings()
    rows = []
    for name, (kind, want, reqs, body) in PICS.items():
        p = os.path.join(OUT, name + ".webp")
        w, h = webp_size(p)
        rows.append("| `out/%s.webp` | %d x %d | %d | %s |" % (name, w, h, os.path.getsize(p), reqs))
    txt = """# Merchant art: batch 5

Made 2026-11-27 from ART.md version 2 and REQUESTS.md (requests 3, 5, 13, 14, 15, 18 to 23). Every file is a remake or a new piece asked for in the batch; nothing else was redone, and `good-paper.webp` was not made (the copy from batch 2 is left as it was; request 4 drops it from the game).

**Blender:** %s (Steam build), headless with `--factory-startup`. **GPU:** %s on %s. ART asks for 5.2; this machine has only the Steam copy, which updated to 5.3 before batch 1, so the scripts stay pinned to 5.3 as in every earlier batch. Rerun the whole batch with `sh scripts/render_batch5.sh`.

## Files
| File | Pixels | Bytes | Requests |
|---|---|---|---|
%s

All sizes are exact, and every file is under its byte ceiling in ART 2.4 (stills 400 KB, the good 120 KB, objects 150 KB), at WebP quality 82. Seals and marks carry alpha.

## Checks
- **desk-night (21):** the lamp's brightest spot is at 0.83, 0.37, outside the safe area 0.22, 0.19, 0.56, 0.62. In the safe area no pixel of bare wood clips (0.008%% of the area, all pinpoint glints on the brass inkwell, weights and lamp glaze at its top edge). Mean luminance in the middle: 48.8, against 75.0 for dusk. Cold lattice moonlight across the table keeps the winter desk from looking flat.
- **mountain-pass (15, 20):** `wide` lens, broad valley, track from the lower left, plain lower third; mostly one-humped camels and mules with one two-humped.
- **caravanserai-night (19):** moonlit sky photo (qwantani_moonrise), arcades readable, the flat slab replaced by textured paving.
- **good-incense (3):** whitish resin lumps, a few yellowed, beside a small brass burner.
- **papers (5, 13, 14):** exact sizes; the sealed letter is tied with thread, with no seal, and an illegible upside-down address; the contract has four soft unreadable ink strokes at the foot and no stamps.
- **seal-5 (18):** seven separate pointed leaves on an arc open upward, no dot; checked at 48 px beside seals 1 to 8.
- **house seals (22) and marks (23):** the same clay style; house seals carry a bead ring so they are distinct from the agents' seals; all checked at 48 px.
- 2.1 holds throughout: no faces, no readable writing, nothing after 1350.

## Changes from the brief, and why
- **desk-night:** the lamp is turned on its own spot (heading 200 to -15 degrees), not moved; day and dusk are untouched. That is a small break with A02's "nothing has moved", which request 21 allows.
- **mountain-pass lens:** ART v2 A09 says `normal`; request 20 says `wide`, so `wide` it is. The old funnel came from the camera position (it already used `normal`).
- **mountain-pass lower third:** calm and plain, but not darker than the sky. Flat overcast light gives snow no shadow to sit in.
- **mountain-pass rounds:** five preview and fix rounds, one over ART 2.6's four, to make the caravan read as more than one dot.
- **seal-5:** a laurel of seven leaves rather than six on a shallow arc, which read like a smile at 48 px.
- **house seals:** a ring of beads marks them as houses (my choice; request 22 asks only that they be distinct).

## Failed checks
None failed. Weak points, in each picture's report: the pass caravan is tiny; the caravanserai's camels and fire-side figures are small dark lumps; the spice house seal is the busiest device at 48 px.

## Shared code changed
`common.py` (new materials `court_paving`, `resin_white`, `soft_ink`; round `snowflake`), `kit_props.py` (devices `leaves`, `pepper_vine`, `weave`, `sprout`, `pen_inkwell`, `balance`, `lattice_door`, `open_book`; `clay_seal(beads=)`; `ink_strokes`; seal 5 now uses `leaves`), `kit_terrain.py` (flake UVs; `rock_snow_mat(drift=, snow_col=)`). The changes are additive or limited to A09, A10 and A16, so earlier pictures render as before, except that `a16_objects.py --obj all` now gives the batch 5 papers and seal 5.

## Outside inputs
None new. qwantani_moonrise_puresky (A10) and snow_field_puresky (A09) were already downloaded and are now in use; `inputs.json` `used_by` lists are updated. All CC0 (Poly Haven).
""" % (blender, gpu["type"], ", ".join(gpu["devices"]), "\n".join(rows))
    open(os.path.join(REPORTS, "batch-5.md"), "w", encoding="utf-8").write(txt)
    print("wrote batch-5.md")


if __name__ == "__main__":
    summary() if "--summary" in sys.argv else per_picture()
