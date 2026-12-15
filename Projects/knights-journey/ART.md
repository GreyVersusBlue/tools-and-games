# Knight's Journey: the art list

Version 1, 2026-12-10. For a Claude Code session on Devon's Windows machine,
which has Blender and a real GPU. This file is the whole brief: the session
needs nothing else. It follows the same rules as Merchant's `ART.md`, so a
session that has done Merchant's art already knows the method.

**How to start a session:** "Read Projects/knights-journey/ART.md and do
batch 1." Then batch 2, 3, 4, 5. Batch 1 is a test of the look. Stop after it
and show Devon the pictures before going on.

**What comes back:** the folder described in section 5, dropped into the
Huginn Inbox as `knights-journey-art/`. A session on Huginn copies the WebP
files into `Projects/knights-journey/art/`, runs
`node Projects/knights-journey/tools/art-manifest.mjs`, and the game picks the
pictures up. Until a picture exists, its slot shows a drawn placeholder, so
batches can land one at a time.

Every picture must come from a script that gives the same picture twice. The
story may still change, and a correction should cost one command.

---

## 1. The game, in four lines

Knight's Journey is a browser choose-your-own-adventure for 7th graders. A
twelve-year-old boy arrives at Blackthorn Castle, a fictional English-style
castle around 1250 to 1350, and works toward knighthood through the stables,
the kitchen or the messengers. There are 72 scenes and 20 endings, and along
the way the player collects 40 props into a satchel. Each scene shows one wide
picture above its text; each prop shows as a small object picture.

## 2. Rules for every picture

### 2.1 The look

- **Realistic, rendered with Cycles on the GPU.** Real materials, real light,
  depth of field where a lens would give it. Not low-poly, not stylised. The
  Merchant pictures are the reference for the finish.
- **Three kinds of picture only.** Scene stills (a place at the moment of the
  story, wide or close), prop cutouts (one object on transparency), and the
  interface set in 4.3.
- **No faces. None, anywhere, at any size.** A scene shows the place and the
  objects of its moment, as if the reader had just stepped away: the dropped
  rope, the door ajar, the candle still burning. A person may appear only as
  a small cloaked or hooded figure seen from behind or against the light, no
  taller than 8% of the picture's height, with no face geometry modelled.
- **Horses, never as a portrait.** A horse in a stall from the side or behind
  in low light, a hoof and fetlock, a dark shape at the far end of a yard, a
  silhouette in a doorway. No horse head filling the frame.
- **No readable writing in any script.** Paper and parchment carry faint,
  soft, illegible lines. No signs, no lettering, no legible pages, no
  heraldry: banners and pennants are plain colours or simple stripes.
- **Calm bottom band.** The text panel overlaps the bottom 10% of every scene
  still. Keep that band plain and darker: floor, ground, a table edge in
  shadow. Keep the subject in the middle of the frame.
- **School-appropriate.** No blood, no injuries, no weapon pointed at
  anyone. A fight is shown by its setup or its aftermath.
- **One family.** Every picture uses the shared setup in `common.py` (2.3):
  the same colour transform, light presets, lenses and materials. A picture
  that needs something new adds it to `common.py`.
- **Nothing later than 1350 and nothing from the Americas.** No glass panes
  in ordinary windows (shutters, horn or open), no printed books, no clocks,
  no gunpowder, no full plate armour (mail, padded jacks and simple helms are
  right; a single breastplate as a keepsake object is allowed), no potatoes,
  tomatoes, maize or chillies, no tea or coffee.

### 2.2 The machine and the commands

- Check `blender --version` first and use the 5.2 install. Pin the version at
  the top of `common.py` and make every script refuse a different
  major.minor.
- Headless only: `blender -b --factory-startup -P scripts/<script>.py -- <options>`
- `--factory-startup` clears the GPU setting, so `common.py` turns the GPU on
  itself (OptiX, else CUDA, else HIP) and prints a loud warning if none is
  found.
- Every script takes `-- --preview` (quarter size, 64 samples) and
  `-- --final`. Fixed seeds everywhere.
- Paths built with `os.path.join` from the script's own location. No
  absolute paths, no drive letters.

### 2.3 `common.py`, the sets and the kits (build these first)

`scripts/common.py` holds the version check, argument parsing, a scene reset,
one seeded random source, Cycles setup (GPU, adaptive sampling, final 512
samples with OpenImageDenoise, preview 64), the AgX view transform with one
contrast look chosen in batch 1 and never changed, and:

- **Light presets by name:** `dawn`, `day`, `late` (golden late afternoon),
  `dusk`, `night-torch` (torch and candle light, warm, deep shadow), `moon`,
  `overcast`, `rain`.
- **Lenses by name:** `wide` 24 mm, `normal` 40 mm, `table` 50 mm with a
  shallow depth of field, `long` 85 mm.
- **Materials by name:** rough-cut limestone, mortar, oak (new, worn, dark
  with age), straw, hay, thatch, packed earth, mud, wet cobbles, iron (forged,
  rusted), steel (polished, dull), brass, pewter, silver, gold, leather
  (tack, worn strap), linen, wool, rope, parchment, wax (red seal, beeswax
  candle), clay (glazed, unglazed), bread crust, flour, ash, horse coat
  (bay, black), plain painted cloth for pennants.
- `save_still(name)` and `save_cutout(name, size)` (2.4).

**The sets.** Scenes reuse sixteen places, each built once as a module in
`scripts/sets/` and dressed per scene: `courtyard`, `stables`,
`training-yard`, `kitchen`, `storeroom`, `messenger-ways`, `tower-room`,
`steward-office`, `great-hall`, `chapel`, `village`, `village-edge`,
`forest-edge`, `tournament-field`, `armory`, `library`. A scene entry names
its set. If an entry names a set not on this list, build it the same way.

**The kits.** `kit_props.py` models every prop in 4.2 once, so the same
object appears in its scene still and in its cutout. `kit_dressing.py` holds
the small things sets share: barrels, sacks, baskets, buckets, stools,
benches, candles and holders, torches in brackets, hanging pots, saddles and
bridles on pegs, hay forks, practice posts, straw targets. `kit_figures.py`
holds one cloaked figure and one horse, low detail, with a guard that refuses
to place a figure taller than 8% of the frame.

### 2.4 Sizes and formats

| Kind | Master (stays on Windows) | Shipped (goes in `out/`) |
|---|---|---|
| Scene still | PNG 2560 x 1440 | WebP 1600 x 900, 300 KB or less |
| Title still | PNG 2560 x 1440 | WebP 1920 x 1080, 400 KB or less |
| Prop cutout | PNG 1536 x 1536 with alpha | WebP 768 x 768 with alpha, 120 KB or less |
| Icon | PNG 512 x 512 with alpha | WebP 128 x 128 with alpha, 20 KB or less |

- Make the shipped file from the master inside Blender, so no other program
  is needed. For stills, start at WebP quality 82 and step down to no lower
  than 72; if it still does not fit, say so in the report.
- Cutouts render with a transparent film and a shadow catcher, so each
  carries its own soft contact shadow. The game shows them on a cream
  parchment square, so test the edge against `#f3e8d0`.
- File names are exactly the ones in the entries: `scenes/<ID>.webp`,
  `props/<id>.webp`, `ui/<name>.webp`. The game finds pictures by name and
  `art-manifest.mjs` rejects a name it does not expect.

### 2.5 Inputs from outside

- **CC0 only.** Poly Haven and ambientCG for textures, HDRIs and small prop
  models. Nothing with any other licence, no AI-generated images.
- Record every input in `inputs.json`: name, library, licence, file name, and
  which pictures use it. Downloads stay on Windows in `inputs/`.

### 2.6 How to work on one picture

1. Read its entry, and read its scene in `Projects/knights-journey/js/story.js`
   (search for `"<ID>":`) when the entry leaves a detail open. The entry wins
   where they differ on what to show; the scene wins on facts.
2. Render `--preview`. **Open the preview and look at it.**
3. Check it against the entry's "Check" list and against 2.1. Fix what fails.
4. At most four rounds of preview and fix. Then stop on that picture, write
   what is wrong in its report, and move on.
5. Render `--final`. Look at the final too.
6. Write `reports/<id>.md`: what you built, what you could not get right,
   every outside input, and the render time.

## 3. Batches

| Batch | Pictures | Then |
|---|---|---|
| 1. The look test | U00 (look test), U01 (title), S-START, S-B1, S-B2, S-B3, and props `worn-travel-bag`, `broken-lead-rope`, `golden-ladle`, `silver-medallion` | **Stop. Show Devon.** Deliver. |
| 2. The satchel | the other 36 props, U02 and U03 (icons) | Deliver |
| 3. Chapters C and D | S-C1 to S-D12 | Deliver |
| 4. Chapter E and the F scenes | S-E1 to S-F21 | Deliver |
| 5. Chapters G and H | S-G1 to S-H4 | Deliver |

Batch 1 sets the look for everything after it, the way Merchant's did: the
four places (courtyard, stables, kitchen, messenger ways) and four objects of
different materials (leather, rope, gold, silver).

## 4. The pictures

### 4.1 Scenes (72)

One still per scene, in story order. Each entry names its set (2.3), light preset and lens.

#### S-START. The Gate at Morning

- **File:** `scenes/START.webp` (still)
- **Moment:** The new boy has just been led through the "massive wooden gates" into the "bustling courtyard" where three doors wait for his choice.
- **Set:** courtyard · **Light:** day · **Lens:** wide
- **Picture:** Camera stands just inside the open gatehouse arch at knee height, looking across the cobbled courtyard. The oak gates stand open behind and to the sides, the sun catching steel helmets on the wall walk far above. Three doorways are visible at the far side, each hinting at a path: a stable door with hay at its sill, a kitchen door with a thread of smoke above it, a stair arch with a leather satchel hung on a peg. Calm, hopeful, bright morning.
- **In it:** worn leather travel bag set down on the cobbles in the lower middle; open iron-studded oak gates; steel helmets glinting on the wall walk; stable door with hay spilling out; kitchen door with smoke from the chimney; leather messenger satchel on a peg by the stair arch; a few straw wisps and puddle-free cobbles
- **Not in it:** no faces or close people (guards on the wall are tiny dark helmets only, under 8% of frame); no readable signs or heraldry on the gate; no glass windows; no banners with devices.
- **Check:** the travel bag reads as small and worn and sits in the middle band, not the bottom strip; all three doorways are distinguishable by their props; helmets are plain steel, not plate armour.

#### S-B1. The Snapped Rope

- **File:** `scenes/B1.webp` (still)
- **Moment:** The stallion has charged in from the merchant's wagon train with "the broken lead rope tangled around its leg", and the courtyard has just scattered.
- **Set:** courtyard · **Light:** late · **Lens:** normal
- **Picture:** Camera low, near the cobbles, looking across the courtyard toward the gate. In the near middle ground a snapped lead rope lies in a loose curl, one frayed end toward the camera. Far down the yard a dark horse shape stands blurred in the golden late light, near a merchant's wagon at the gate. Dropped things show everyone fled: a tipped bucket, scattered hay. Tense stillness.
- **In it:** frayed hemp lead rope, snapped, lying on cobbles; overturned wooden bucket with a spill of water darkening the stones; scattered hay; a loaded merchant's wagon with canvas cover near the gate; a stable-hand's pitchfork dropped against a wall; a dark horse silhouette far away, out of focus
- **Not in it:** no horse close-up or visible eyes; no people in the frame; no one hurt or hoofprints on anyone; no lettering on the wagon; no heraldic banners.
- **Check:** the rope reads clearly as snapped with a frayed end in the sharp foreground; the stallion is only a distant dark shape, never a portrait; the bottom strip is plain cobble.

#### S-B2. Salt and Boot Prints

- **File:** `scenes/B2.webp` (still)
- **Moment:** While taking inventory the boy sees "fresh boot prints in the scattered salt" by a barrel of salted pork "much emptier than it should be".
- **Set:** storeroom · **Light:** dusk · **Lens:** table
- **Picture:** Camera close and high above the stone floor, looking down-and-forward at a trail of small boot prints crossing spilled white salt toward the dim corner of the room. An open barrel sits at the edge of the frame, its pork pieces sunk low. A last orange slit of dusk light enters from a narrow window and rakes across the salt, making every print sharp. Quiet, slightly uneasy.
- **In it:** scattered coarse salt on a flagstone floor with fresh small boot prints; open oak barrel with its salted pork well below the rim and a dark brine line; a wooden lid leaning against it; hanging garlic or onion braids; sacks stacked against the far wall; a narrow unglazed window slit with the shutter open
- **Not in it:** the child is NOT shown; no faces; no readable marks on barrels or sacks; no glass in the window slit.
- **Check:** the boot prints are crisp, small, and lead toward a dark corner; the barrel level plainly looks low; the bottom of the frame is plain floor in shadow.

#### S-B3. The Second Parchment

- **File:** `scenes/B3.webp` (still)
- **Moment:** At sunset the boy takes a sealed message and notices "a second piece of parchment stuck to the back, partially hidden" with charcoal writing.
- **Set:** messenger-ways · **Light:** late · **Lens:** table
- **Picture:** Camera at sill height in a narrow stone corridor. On a deep window ledge in the middle of the frame lies a folded, wax-sealed parchment; a smaller scrap sticks out from behind it, covered in faint smudged charcoal lines. Low gold sun comes through the open shutterless slit and lights the wax and the grit on the stone; the long corridor recedes soft and dim behind with a hanging tapestry just visible.
- **In it:** folded parchment sealed with a plain red wax blob (no device); a second smaller parchment scrap, creased, with illegible charcoal smears; rough stone window ledge; open window slit with a wooden shutter folded back; a worn stone floor and a spiral of stair curving up in the background; a hanging tapestry of a woodland scene, threads indistinct
- **Not in it:** no readable writing, no clear letters or symbols on the scrap; no glass in the window; no people; no heraldry in the tapestry or seal.
- **Check:** the hidden scrap is clearly a separate smaller piece sticking out behind the sealed one; the charcoal reads as marks, not words; the tapestry is only a soft background.

#### S-C1. The Rope Comes Free

- **File:** `scenes/C1.webp` (still)
- **Moment:** The rope is off and "the stallion lets out a soft snort and lowers its head" in the quiet courtyard.
- **Set:** courtyard · **Light:** day · **Lens:** long
- **Picture:** Camera is far back at one side of the courtyard with an 85mm compression, looking across a calm open space. In the sharp foreground the freed rope lies in a loose heap on clean cobbles. At the far end a dark horse stands in profile in soft light, head lowered, tiny and out of focus. The air is still and the light clear; the mood is relief.
- **In it:** untangled lead rope in a loose pile in the sharp foreground; pale cobbles with a few scuffs; a dark horse with head lowered, seen far off as a soft silhouette; a stable wall with an open half-door in mid distance; a hay bale against a wall; a wooden post with a water trough
- **Not in it:** no face, no eye, no close horse; no Cedric or boy shown; no blood or injury marks on the leg; no lettering.
- **Check:** the rope is clearly lying slack and free, not tangled; the horse reads as calm (lowered head) while remaining a distant dark shape; the foreground-to-far depth of field is obvious.

#### S-C2. Rubbing Down the Stallion

- **File:** `scenes/C2.webp` (still)
- **Moment:** After the stable hands freed the horse, "you help rub down the now-calm stallion" while a knight looks on from the practice yard.
- **Set:** stables · **Light:** late · **Lens:** normal
- **Picture:** Camera stands in the aisle at the far end of a row of stalls, looking at a black horse seen from behind and slightly side-on in the dim stall, its hindquarters and tail in rim light from low sun through the stable door. Foreground shows a bucket, wet cloth and brushes on the straw. Through the open stable door on the right the training yard glows gold with a distant tiny hooded figure by the fence post. Peaceful, tired.
- **In it:** black horse's hindquarters and tail in shadow, standing relaxed; damp rubbing cloth draped over a stall rail; wooden bucket of water; stiff brush and curry comb lying on straw; hay net hung from a hook; open stable door showing the gold-lit training yard; a small cloaked figure at the far fence (under 8% of frame, back to camera)
- **Not in it:** no horse head or eye visible; no faces; no readable marks on tack; no injury, cut or bandage on the leg.
- **Check:** the horse is seen only from behind and reads as calm; the rubbing cloth and brushes tell the story in the foreground; the far figure is tiny, hooded, and seen from behind.

#### S-C3. The Loose Brick

- **File:** `scenes/C3.webp` (still)
- **Moment:** Marta finds "a small gap in the stone wall where a loose brick has been removed, creating a hidden passage to the outside".
- **Set:** storeroom · **Light:** day · **Lens:** table
- **Picture:** Camera close to the base of a stone wall, level with the gap. One block is pulled out and set aside on the floor; through the hole a bright wedge of daylight and green grass streams in, laying a glowing shape across the salted floor. Dim barrels and shelves recede on either side. The mood is the quiet click of a mystery being solved.
- **In it:** a dark rectangular gap in a rough stone wall with bright daylight and grass beyond; the removed stone block lying on the floor with a few crumbs of mortar; a few breadcrumbs and salt grains near the hole; oak barrels and shelves in shadow; a coiled rope on a hook; hanging dried herbs
- **Not in it:** the thief is NOT shown, only the loose brick and crumbs; no faces; no readable marks; no glass; no people.
- **Check:** the gap reads clearly as a missing block that opens to the outside; the daylight beam is the brightest thing in the frame; crumbs lead toward the hole.

#### S-C4. The Bundle on the Barrel

- **File:** `scenes/C4.webp` (still)
- **Moment:** The boy has gathered "leftover bread and vegetables" for the girl and "you hear footsteps approaching the storage room".
- **Set:** storeroom · **Light:** night-torch · **Lens:** table
- **Picture:** Camera at tabletop height on a barrel lid, with a cloth bundle of bread loaves, carrots and onions and a strip of salted meat set out, glowing in the warm light of a small lantern. Behind, a doorway to the passage lies in darkness with a faint torch glow growing on the stones, hinting at footsteps. Intimate and tense.
- **In it:** round dark-crusted loaves and heel-ends of bread on a linen cloth; carrots, turnips and onions; a strip of salted pork; a horn-sided lantern or tallow candle in a pewter holder; oak barrel lid as table; open doorway to a dark stone passage with a faint orange torch-glow on the wall; sacks in shadow
- **Not in it:** no girl and no child shown; no faces; no readable marks; no glass in the lantern (horn panes only); no tomatoes or potatoes.
- **Check:** the food is plainly period (loaves, roots, no potatoes); the lantern shows horn, not glass; the doorway glow reads as someone coming.

#### S-C5. The Note on the Sill

- **File:** `scenes/C5.webp` (still)
- **Moment:** The boy peels back the hidden message, then "glance[s] out a narrow window and spot[s] a group of unusual merchants in the courtyard".
- **Set:** messenger-ways · **Light:** dusk · **Lens:** normal
- **Picture:** Camera inside a narrow stone window embrasure, with the unfolded note and charcoal marks on the ledge in sharp focus in the lower middle. Beyond the open slit, the courtyard far below is blurred and blue, with a small cluster of dark cloaked figures by the east gate, each under 8% of the frame, backs turned. The inside wall is warm and dim; outside cools toward night.
- **In it:** unfolded parchment with faint charcoal lines and a few abstract angular marks, illegible; the main sealed message beside it; a rough stone embrasure; an open shutter of old wood; the courtyard below in soft focus with a closed wooden gate; a loaded wagon with canvas; a group of tiny cloaked figures with their backs to camera
- **Not in it:** no readable letters; no faces; no clear weapon shapes in the marks (abstract only); no glass in the window.
- **Check:** the parchment marks read as marks only; the figures are tiny, from behind, and well under 8% of the height; the east gate is identifiable as a gate in the blurred distance.

#### S-C6. Behind the Tapestry

- **File:** `scenes/C6.webp` (still)
- **Moment:** Thomas leads the boy to "a small room hidden behind a tapestry" where the steward and the captain wait.
- **Set:** steward-office · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera at the secret doorway, looking in. A heavy tapestry is pulled aside on the left, revealing a small stone room lit by a single torch in an iron bracket and a candle. A plain table holds the delivered parchment and two cups. Three stools stand around it, pushed back as if the owners just stood. Warm, close, a little conspiratorial.
- **In it:** heavy woven tapestry pulled aside (woodland hunt scene, thread-level detail only); small stone room with an iron wall torch; plain oak table with the delivered parchment and its broken wax seal; three wooden stools; two pewter cups; a candle stub in a holder; a wall shelf with scroll tubes
- **Not in it:** no people, so no steward, captain or Thomas; no readable writing on the parchment or scrolls; no heraldry in the tapestry; no glass.
- **Check:** the tapestry is clearly folded back from a doorway; three stools are readable as three waiting people; the bottom strip is plain floor in shadow.

#### S-D1. Before Dawn in the Yard

- **File:** `scenes/D1.webp` (still)
- **Moment:** "Cedric finds you already working in the stables before dawn" after weeks alone with the horses.
- **Set:** training-yard · **Light:** dawn · **Lens:** wide
- **Picture:** Camera at fence height at one end of the empty training yard, with the sky just starting to pale in a band over the wall. The sand is raked in a single neat circle where one horse has been schooled. A lone lantern hangs from a post, small and warm against blue pre-dawn. The yard feels vast and still: one person's world.
- **In it:** raked sand ring with a single set of hoofprints; wooden fence of weathered oak rails; horn lantern on a post glowing amber; practice posts standing in a line; a saddle left on a rail with a folded blanket; a dark horse silhouette in the open stable door at the far end; mist low on the ground
- **Not in it:** no faces; no person nearer than a tiny hooded shape; no readable writing; no glass in the lantern (horn only).
- **Check:** the lone lantern and single track of hoofprints convey solitude; the horse is only a far silhouette; the lower strip is plain sand.

#### S-D2. The Group Practice Rail

- **File:** `scenes/D2.webp` (still)
- **Moment:** The group learns together: "Alys knows a trick for getting horses to lift their hooves... Marcus shows you how to braid manes".
- **Set:** training-yard · **Light:** day · **Lens:** table
- **Picture:** Camera close and low at a tack rail in the yard, bright midday light. Along a weathered post sit a hoof pick, a brush, a hank of braided straw practice mane, ribbons of plain wool and a curry comb, all left by a group that has just gone to lunch. In the far soft background, four horses graze or stand at the rail, small and unfocused.
- **In it:** iron hoof pick hooked on a fence rail; a braided hank of horsehair or straw with wool ties; leather halters hung in a row; a stiff brush and curry comb on a post top; a leaning bench with a bucket; the sand yard with many overlapping hoofprints; blurred horses far away
- **Not in it:** no faces, no children close by; no readable marks on tack; no horse portrait.
- **Check:** the braid and hoof pick are the heroes in sharp focus; overlapping hoofprints suggest a busy group; the background horses stay tiny and soft.

#### S-D3. Armour on the Stand

- **File:** `scenes/D3.webp` (still)
- **Moment:** The new squire learns "to care for his armor" in Sir Roland's service before being offered the Spring Trials.
- **Set:** armory · **Light:** overcast · **Lens:** normal
- **Picture:** Camera stands a few paces back from a wooden stand holding a knight's mail shirt and simple open helm, with a polishing cloth, a tin of grease and a whetstone on a bench beside it. Cool grey window light from a high unglazed opening gives a soft sheen to the rings; a forge corner glows dull red far behind. Orderly, patient.
- **In it:** mail hauberk draped on a wooden stand, links catching a soft sheen; plain steel helm with a nasal bar on a peg; polishing cloth and a small clay pot of grease; whetstone and oil flask on a bench; leather belts hung on the wall; a forge corner with a glowing coal bed far behind; swords sheathed on a rack
- **Not in it:** no full plate armour; no faces; no heraldic shield devices; no weapons drawn or pointed; no writing.
- **Check:** the armour is mail and a simple helm, not plate; the cloth in mid-polish suggests the squire just left; the forge is dim and far.

#### S-D4. A Stable Made Ready

- **File:** `scenes/D4.webp` (still)
- **Moment:** Cedric shows a letter about "a group of untrained warhorses" and asks who will oversee their first days.
- **Set:** stables · **Light:** dusk · **Lens:** normal
- **Picture:** Camera in the long stable aisle at the evening hour, looking down a row of empty, freshly strawed stalls with their upper doors pushed open. At the near post hangs a folded parchment with faint lines pinned beside an iron lantern. An extra heavy bar has been fitted across the nearest stall. Warm orange light from the lantern, deep blue at the far end.
- **In it:** a row of empty stalls with deep clean straw; an extra iron-banded oak bar across the nearest door; folded parchment with faint illegible lines pinned to a post; horn lantern casting warm light; coiled thick lead ropes on pegs; a water trough; a hay loft ladder at the far end
- **Not in it:** no horses visible; no people; no readable writing on the letter; no glass in the lantern.
- **Check:** the stalls clearly look prepared but empty; the heavy bar suggests danger without any animal shown; the parchment lines are illegible.

#### S-D5. Five Places in the Kitchen

- **File:** `scenes/D5.webp` (still)
- **Moment:** "The kitchen buzzes with nervous energy as five students begin their preparations" for the main-course competition.
- **Set:** kitchen · **Light:** day · **Lens:** wide
- **Picture:** Camera stands near the hearth and looks along the great kitchen's long tables, shot as if everyone has stepped out for a moment. Five work spots are laid out in a row, each with a board, knife, bowl and a differently stage-set dish. Sunlight pours in from high open shutters, with steam hanging above the hearth pots. In the end spot a finished stew sits perfect in an earthen bowl.
- **In it:** five matching work spots on a long scrubbed oak table with wooden boards and knives; copper and iron pots hanging from beams; a large stone hearth with simmering cauldron and steam; earthen bowls with herbs and cut roots; flour dust on the table; shafts of sunlight from open shutters; a golden-brown roast joint on a platter
- **Not in it:** no people or faces; no readable marks; no glass in the windows; no tomatoes, potatoes, or chillies.
- **Check:** the five work stations read as five separate; the sunlight shafts are clear; the finished dish is distinct from the half-prepared ones.

#### S-D6. Leftovers, Counted

- **File:** `scenes/D6.webp` (still)
- **Moment:** Before the steward's inspection, the leftovers are tracked: "bread that's still good... vegetable trimmings... meat bones perfect for broth".
- **Set:** storeroom · **Light:** dawn · **Lens:** table
- **Picture:** Camera at tabletop level on a plain table by the storeroom window as the first pale light comes through. Three wicker baskets are neatly sorted: day-old bread, vegetable trimmings, and bones. A long stick with tally notches cut along its edge lies beside them with a bit of string. Orderly, hopeful, and watchful.
- **In it:** wicker baskets of day-old loaves; a basket of carrot tops, onion ends and cabbage leaves; a basket of clean beef bones; notched tally stick with a twist of cord; a clay jug and wooden spoon; sacks and barrels in shadow behind; a pale square of dawn light on the floor
- **Not in it:** no people; no faces; no written lists (tally notches only); no glass; no potatoes or tomatoes.
- **Check:** the three baskets are visibly sorted by kind; the tally stick reads as notches, not letters; the bottom edge is plain table in shadow.

#### S-D7. Dry Fields and a Basket

- **File:** `scenes/D7.webp` (still)
- **Moment:** "The drought has made everything harder, with failed crops and closed mills", and Sarah brings word of bandits one gray morning.
- **Set:** village-edge · **Light:** overcast · **Lens:** wide
- **Picture:** Camera at the village fence line looking out across failed, cracked fields toward a stilled windmill under a flat grey sky. A cloth-covered basket of bread sits on a fence post in the foreground, left by a hand that has gone. Woods are a dark band at the horizon. Quiet, worried, dry.
- **In it:** cloth-covered wicker basket on a split-rail fence post; dry cracked earth with brittle yellow stalks; a wooden post windmill with its sails still; a thatched cottage roof at the edge; a dirt lane with dry ruts; a dark treeline beyond; grey cloud
- **Not in it:** no bandits; no faces; no people; no readable marks; no potatoes or maize in the fields (wheat or barley only).
- **Check:** the dry crop and still mill clearly say drought and closed mill; the basket is the nearest, sharpest object; the lower strip is plain dirt.

#### S-D8. The Steward's Window

- **File:** `scenes/D8.webp` (still)
- **Moment:** The steward offers the boy a place, gesturing "to the busy courtyard below" from his office.
- **Set:** steward-office · **Light:** day · **Lens:** normal
- **Picture:** Camera inside the steward's office behind the broad oak desk, looking toward an open window with wooden shutters thrown wide onto the courtyard far below. The desk holds a heavy ledger, a seal on a chain, a stick of wax and two scrolls; shelves of rolled scrolls fill the wall at the side. Clean daylight, tidy and weighty.
- **In it:** heavy oak desk with a leather-bound ledger left open to ruled lines of illegible text; brass seal matrix and a stick of red wax; goose quill in an inkpot; rolled scrolls on wall shelves; open wooden shutters with courtyard rooftops beyond; a plain wooden chair pushed back; an iron candlestick
- **Not in it:** no readable writing in the ledger; no faces; no people; no glass in the window; no crest on the seal.
- **Check:** the ledger lines are illegible scribbles; the open shutters (no glass) show the courtyard small and distant; the desk edge fills the bottom strip.

#### S-D9. Crates in the Dusk

- **File:** `scenes/D9.webp` (still)
- **Moment:** The boy overhears the false merchants whisper "The east gate... two nights from now... weapons ready" and backs away.
- **Set:** messenger-ways · **Light:** dusk · **Lens:** long
- **Picture:** Camera is tucked in a stone archway of the small messenger courtyard, with an 85mm lens compressing the view toward a shadowed corner where heavy sealed crates sit stacked beside the guard tower stair. The nearest crate's rope knots are sharp; the corner behind is dim blue, a lantern burning low. Mood is suspicious, secret.
- **In it:** stacked wooden crates bound with rope and wax-blobbed seals; a low-burning horn lantern on a crate; the foot of a stone guard-tower stair; a barred door; a cloak left on a crate (empty, no wearer); a leather satchel dropped on cobbles; deep dusk sky above the wall
- **Not in it:** no merchants, no faces; no weapon visible in the crates; no markings or letters on the crates; no glass in the lantern.
- **Check:** the crates look unusually heavy and sealed; the cloak is clearly empty; the dusk is blue and quiet.

#### S-D10. The Hidden Planning Room

- **File:** `scenes/D10.webp` (still)
- **Moment:** Thomas leads the boy to a hidden room where "Maps and documents cover the tables" and the plotters will be trapped.
- **Set:** tower-room · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera at a doorway looking into a stone room, lit by iron wall torches and a candelabra. Two long tables are heaped with maps and papers weighed down by stones and a dagger sheathed in a belt. A narrow window slit shows night outside. The room is crowded with objects but empty of people, like a meeting just adjourned.
- **In it:** two long wooden tables covered in hand-drawn maps with faint lines and symbol-like marks; river stones and an iron key holding map corners; the guard captain's helmet (simple open helm) on a stool; iron wall torches; a candelabra of beeswax candles; leather cloaks on pegs; a narrow window slit with the shutter open
- **Not in it:** no readable text on maps; no faces; no people; no drawn weapons; no glass.
- **Check:** the maps clearly look like maps with only illegible marks; the helm is simple and open; the room feels recently vacated.

#### S-D11. The Messenger's Satchel

- **File:** `scenes/D11.webp` (still)
- **Moment:** "Take bold action and try to catch the spy tonight" or plan carefully, with Thomas saying "We could wait, plan more carefully".
- **Set:** messenger-ways · **Light:** moon · **Lens:** normal
- **Picture:** Camera at the mouth of a dark stone passage, looking out through an arch at the small messenger courtyard silvered by moonlight. A worn leather satchel hangs on a peg in the near foreground, strap swinging slightly, beside a bench left in shadow. The far wall and a dark doorway wait in blue shadow. A quiet moment before a decision.
- **In it:** leather satchel with a buckled flap on an iron peg; a worn wooden bench; cobbles wet with moon-glint; an arch of dressed stone; a small tree or barrel in the courtyard; a distant guard tower silhouette; a folded fake message with blank wax on the bench
- **Not in it:** no spy and no Thomas shown; no faces; no readable writing; no lit windows with glass.
- **Check:** the satchel is the hero and sharp; the moonlight is cool and blue, with no warm torches; the courtyard is empty.

#### S-D12. The Sealing Table

- **File:** `scenes/D12.webp` (still)
- **Moment:** Thomas teaches "the proper way to handle everything from simple notes to royal proclamations" as you practice "proper scroll-sealing techniques".
- **Set:** messenger-ways · **Light:** day · **Lens:** table
- **Picture:** Camera at tabletop level at the messenger's common-room bench in daylight. A rolled scroll tied with a ribbon is half sealed with warm red wax; a pewter seal lies beside it with a candle for melting. Behind, wooden pigeonholes of rolled messages recede in soft focus. Calm and diligent.
- **In it:** rolled parchment tied with plain ribbon; a melted wax blob on its tie; a pewter seal matrix (no readable device); lit beeswax candle in a holder; a stick of red wax; wooden pigeonhole shelves of rolled scrolls; a quill in an inkpot
- **Not in it:** no readable writing; no crest on the seal; no faces or people; no glass.
- **Check:** the wax is soft and glossy, still shaping; the pigeonholes are blurred; the seal shows only abstract blur.

#### S-E1. The Tournament Gate

- **File:** `scenes/E1.webp` (still)
- **Moment:** "Banners snap in the wind" as the tournament arrives and the boy holds "a tournament entry scroll, the parchment thick and official-looking".
- **Set:** tournament-field · **Light:** day · **Lens:** wide
- **Picture:** Camera at the training yard's gate, looking out across a bright tournament field. Colourful pavilions and wooden stands fill the horizon with pennants in plain solid colours snapping in wind. The tilting lists run down the middle in a long fence. On the gate post in the near middle, a thick scroll with a ribbon lies on the rail.
- **In it:** thick rolled parchment scroll tied with a ribbon on a gate rail; striped pavilions in plain solid colours; wooden spectator stands; long wooden list fence; plain coloured pennants streaming; trampled grass and sand; the gate in rough timber
- **Not in it:** no heraldry, devices or lettering on any pennants or pavilions; no faces; no crowd; no riders closer than tiny specks.
- **Check:** pennants are solid plain colours only; the scroll is the sharp foreground focal point; the field is bright and open.

#### S-E2. The Weaving Pattern

- **File:** `scenes/E2.webp` (still)
- **Moment:** After the display, "Horses and riders move as one unit, weaving complex patterns" and a group celebrates in "a dusty yard".
- **Set:** training-yard · **Light:** late · **Lens:** wide
- **Picture:** Camera raised on a fence, looking down at the display yard in warm low sun. The dust and sand are patterned with beautiful interlacing curves of hoofprints, with a bright dust haze at the far end. A few dropped ribbons and a stool near the rail show where the group gathered. Joyful, golden.
- **In it:** sand marked with interlacing curved hoofprint tracks; golden dust haze in the air; plain wool ribbons dropped on the ground; wooden fence of rails with garlands of greenery; a stool by the rail; tiny blurred horse silhouettes at the far end; long shadows
- **Not in it:** no faces; no readable banners; no crowd close up; no riders closer than 8% of frame height.
- **Check:** the hoofprint weaving reads as a deliberate pattern; the light is golden and warm; the bottom is plain sand.

#### S-E3. The Stirrups Adjusted

- **File:** `scenes/E3.webp` (still)
- **Moment:** The supporter quietly fixes small things: he notices "how young Piers tends to grip the reins too tightly" and helps "a younger student adjust their stirrups".
- **Set:** training-yard · **Light:** overcast · **Lens:** table
- **Picture:** Camera sits at saddle-rack height beside the practice yard rail in soft, flat grey light, looking across a saddle whose stirrup leathers have just been shortened, the spare strap-end still hanging. The reins lie draped over the pommel, dark and shiny where nervous hands have gripped one spot. Beyond, out of focus, a second saddle on a rail and the empty sand yard fade to grey, with a plain pennant of solid colour hanging limp over the far gate. Patient, modest, helpful.
- **In it:** leather saddle with iron stirrups, leathers freshly pulled up several holes; reins with a darkened, polished worn patch at one point; a leather punch and a spare strap on the rail; a wooden mounting block; a bucket of water; a second saddle and a hoof pick blurred in the background; weathered oak fence rails
- **Not in it:** no horse in the shot; no faces; no riders; no readable marks or brands on the leather; no heraldry on the pennant.
- **Check:** the worn dark patch on the reins is plainly visible; the newly punched holes on the stirrup leather read as freshly adjusted; the light is soft and shadowless with the bottom strip plain sand or timber.

#### S-E4. The Courtyard After the Trials

- **File:** `scenes/E4.webp` (still)
- **Moment:** At the Spring Trials "the courtyard erupts in cheers" and the squire is declared "worthy of knighthood", as banners snap in the breeze.
- **Set:** courtyard · **Light:** day · **Lens:** wide
- **Picture:** Camera stands at the centre of the swept courtyard, low and wide, on a crisp clear morning. Tiered wooden stands run along both sides hung with plain-coloured bunting, and tall solid-coloured banners snap above the walls. In the middle ground a bench in the waiting area holds a polished open helm, a blank shield, a sheathed sword laid flat and a wreath of green leaves, as if the squire has just stepped away. Bright, ceremonial, proud.
- **In it:** tiered timber stands draped in solid-colour bunting; tall plain banners streaming in the wind; polished steel open helm on a bench; a blank round wooden shield; a sheathed sword laid flat; a wreath of oak leaves; a groomed horse's saddle and blanket on a rail; clean swept cobbles with a few petals
- **Not in it:** no crowd and no faces (the stands are empty, perhaps a few tiny dots far up top); no drawn sword; no heraldry on shield or banners; no plate armour; no lettering.
- **Check:** the shield and banners are totally blank and plain; the sword is sheathed and flat on the bench; the empty stands and bunting convey celebration without any person; the bottom strip is plain cobble.

#### S-E5. A Quiet Hoof Check

- **File:** `scenes/E5.webp` (still)
- **Moment:** The squire learns in quiet dawn hours, "expertly check[ing] his mount's hooves" while Sir Roland teaches battle strategy "using the way horses move in herds".
- **Set:** stables · **Light:** dawn · **Lens:** normal
- **Picture:** Camera low at the end of a stall in cool, pale dawn light, looking at a horse's lower foreleg, fetlock and a raised hoof from the side, held at rest. An iron hoof pick lies on a wooden block beside it. Behind, a saddle waits on its rack and Sir Roland's mail shirt hangs on a stand, glowing faintly in the first light through a high unglazed opening. Peaceful, disciplined, a lesson in the quiet.
- **In it:** a horse's lower foreleg, fetlock and hoof, seen from the side only; iron hoof pick on a wooden block; deep straw bedding; leather saddle on a rack; mail shirt on a stand; a burned-low horn lantern; a leather hoof-oil pot and a rag; a dim herd of horse silhouettes far down the aisle
- **Not in it:** no horse head, eye or portrait; no people; no injury; no lettering; no glass in the opening.
- **Check:** the hoof is clean, healthy and raised in a calm way; the horse is only a leg and hoof with the rest in shadow; the dawn colour is cool blue with a touch of gold; plain straw in the bottom strip.

#### S-E6. One Pot on the Hearth

- **File:** `scenes/E6.webp` (still)
- **Moment:** "The kitchen is quiet except for one pot simmering on the hearth", where the competitors sit "tearing bread and passing the ladle".
- **Set:** kitchen · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera sits across a long kitchen table late at night, looking toward the great hearth where one iron pot simmers over orange coals while everything else is dark. In the foreground, earthen bowls, torn heels of bread and a wooden ladle lie on the scrubbed boards, with stools drawn into a rough circle as if everyone just left. Warm, communal, and quiet, with a faint reflection on hanging copper.
- **In it:** iron pot simmering on a hearth with glowing coals and a wisp of steam; earthen bowls half-eaten; torn crusty bread on a board; a wooden ladle laid across the pot rim; six mismatched stools pulled into a circle; hanging copper pots catching the glow; a broom and flour sack against the wall; dark beams above
- **Not in it:** no people or faces; no golden ladle, sash or any prize; no readable marks; no tomatoes, potatoes or chillies in the stew.
- **Check:** only one pot is lit and the rest of the room is in shadow; the circle of stools and torn bread clearly say shared meal; no trophy anywhere in frame.

#### S-E7. The Golden Ladle

- **File:** `scenes/E7.webp` (still)
- **Moment:** "The golden ladle gleams on your shelf, but somehow its shine doesn't seem as bright" as the winner pulls away from the other cooks.
- **Set:** kitchen · **Light:** late · **Lens:** table
- **Picture:** Camera close to a wall shelf in a quiet corner of the kitchen at the end of the day. The golden ladle leans against the stone with the plain blue winner's sash folded beside it, glinting in thin low sun, while the room behind is emptier and softer. A table in the blur holds an unfinished elaborate dish for visiting knights and a little pottery jar of spice that nobody shares. Lonely, proud, uneasy.
- **In it:** polished gold-coloured ladle on a wooden shelf; folded plain blue sash; pottery spice jar with a cork; bundle of dried herbs; a table with an elaborately arranged unfinished plate in the blur; a stool pushed away from a second work place; a hanging copper pot
- **Not in it:** no people or faces; no engraving, lettering or crest on the ladle or sash; no heraldic devices.
- **Check:** the ladle is clearly gold but blank; the sash is a solid blue with no pattern; the empty second work place and stool convey the loneliness.

#### S-E8. The Village Before the Night

- **File:** `scenes/E8.webp` (still)
- **Moment:** The villagers have made "simple shields from barrel lids" and use "farming tools" and staves, waiting in the dark as the bandits "reach the center of the village".
- **Set:** village · **Light:** moon · **Lens:** wide
- **Picture:** Camera stands at the lane mouth looking onto the empty village square under pale moon, with long soft shadows. Round barrel-lid shields lean against a stone well, wooden staves and hay forks rest in a cart, and dark lanes open between thatched cottages where the villagers will hide. A few sleeping dogs curl by a hedge, and a mill silhouette stands far back. Tense, quiet, expectant.
- **In it:** round plain barrel-lid shields with their iron hoops leaning on a stone well; long wooden staves; hay forks and flails across a cart; thatched cottages with shuttered windows; sleeping dogs on the grass; packed dirt with moon-glint; a dark post mill on the hill; a bundle of herbs left on the well edge
- **Not in it:** no bandits and no villagers, so no faces; no weapon pointed or drawn; no swords; no heraldry on the shields; no glass in windows; no lettering.
- **Check:** shields read as improvised barrel lids; the square is empty and silent; the light is cool moon without torches; the bottom strip is plain dark earth.

#### S-E9. Torches in the Square

- **File:** `scenes/E9.webp` (still)
- **Moment:** "Torches light the area" for the peaceful meeting, where you "made sure everyone can see there are no weapons".
- **Set:** village · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera at the edge of the square looking at a plain trestle table at its centre, set with loaves of bread, a grain sack and a clay jug, ringed by iron-poled torches burning on the packed earth. A ring of benches stands waiting around it, and the dark cottages and the miller's door are just visible beyond. Warm light pools on the food while the edges fall dark; nobody is yet there, and nothing is raised in anger.
- **In it:** trestle table with round loaves and a grain sack; clay jug with wooden cups; iron torch poles burning; a ring of simple benches; thatched cottages beyond; a stone well; a rolled-up parchment proposal tied with cord on the table; the dark mill outline
- **Not in it:** no people, so no Red Jack or villagers; no weapons anywhere in frame; no readable writing on the proposal; no glass.
- **Check:** the food is laid out openly and no weapon appears anywhere; torches are real flames in warm orange; the proposal scroll's lines are illegible.

#### S-E10. The Map on the Desk

- **File:** `scenes/E10.webp` (still)
- **Moment:** "Steward Morris... spread[s] a map across his desk" before the northern lords' visit, as the boy learns "the special seals" and "huge leather-bound books".
- **Set:** steward-office · **Light:** late · **Lens:** normal
- **Picture:** Camera at visitor's chair height across the steward's desk in warm late sun. A large hand-drawn map with faint illegible lines is spread out and weighed down by an inkpot and a brass seal, with a stack of huge leather-bound ledgers at the side. An empty chair is pushed back and open shutters let amber light across the wood. Weighty, warm, serious.
- **In it:** large hand-drawn map with faint illegible lines; brass seal matrix and sticks of red wax; inkpot with a quill; a stack of huge leather-bound ledgers with brass corners; a wooden chair pushed back; shelves of scroll tubes; open wooden shutters (no glass); a small bundle of trade-agreement scrolls tied with ribbon
- **Not in it:** no readable text on map or ledgers; no faces or people; no glass; no heraldry on seals.
- **Check:** the map lines are illegible; the ledgers read as huge and leather-bound; the amber light is warm and low; the desk edge fills the bottom strip.

#### S-E11. A Night in the Library

- **File:** `scenes/E11.webp` (still)
- **Moment:** After declining the steward, "evenings studying in the library" end with a worry about "someone has been stealing weapons from the armory".
- **Set:** library · **Light:** dusk · **Lens:** normal
- **Picture:** Camera across a small stone library reading desk toward a deep unglazed window with open shutters, blue dusk outside. On the desk lie a bound manuscript with faint illegible lines, a single candle burning, and a rolled rough sketch of the castle's corridors. A stool is pushed back. On the far shelf, hand-copied volumes lean in rows beside an empty gap. Studious, still, a little uneasy.
- **In it:** heavy bound manuscript with illegible faint lines on a slanted reading desk; a lit candle in a pewter holder; wax-tablet and stylus; shelves of hand-copied books bound in leather with one gap; a rolled hand-sketched castle plan; a wooden stool pushed back; an open shuttered window with dusk outside
- **Not in it:** no people or faces; no readable pages or titles; no printed books; no glass in the window; no armory weapons shown.
- **Check:** pages show only illegible lines; there is no glass; the unusual gap on the shelf and the sketch hint at a puzzle.

#### S-E12. The Captain's Room

- **File:** `scenes/E12.webp` (still)
- **Moment:** After telling everything, "the captain asks finally, 'You understand what this means?'" as the boy names guards and servants.
- **Set:** tower-room · **Light:** overcast · **Lens:** wide
- **Picture:** Camera from the stair arch looking across a high round stone room in cool grey light from tall unglazed window slits. A large table holds a hand-drawn map and the boy's notes in a rough code, with a candle gone to a stub. Two stools stand facing each other across it, and cloaks hang on pegs. Serious, weighty and quiet.
- **In it:** large oak table with a hand-drawn map with faint marks; the boy's coded notes with illegible tick-marks and symbols; a burned-down candle stub; two stools facing each other; cloaks hanging on wall pegs; a captain's open helm on the table; tall window slits with open shutters; a spiral stair arch
- **Not in it:** no people or faces; no readable text; no glass; no drawn weapons.
- **Check:** notes are clearly illegible code; the two stools suggest a hard conversation; light is flat grey and the bottom strip is plain stone floor.

#### S-E13. Half a Truth

- **File:** `scenes/E13.webp` (still)
- **Moment:** "Some truths are like arrows - once released, you can't take them back", and a guard says "Sometimes half a truth can be more dangerous than a lie."
- **Set:** messenger-ways · **Light:** night-torch · **Lens:** table
- **Picture:** Camera close on a stone wall niche in a dim corridor where a folded sheet of parchment sits half tucked under a candle holder. One half shows faint code lines and the other half is folded under, hiding the rest. A single candle lights the stone and drips wax; the corridor beyond recedes dark with an iron-studded door ajar. Secretive, conflicted.
- **In it:** folded parchment half hidden under a candle holder; faint illegible code lines on the visible half; pewter candle holder with a lit tallow candle and drips; a rough stone niche; a narrow corridor receding into shadow; an iron-studded door ajar; a leather messenger satchel hung on a peg
- **Not in it:** no people or faces; no readable text; no glass; no full-opened note.
- **Check:** the parchment is plainly half hidden; the lines are illegible; the candle is the main light source and the corridor is dark.

#### S-E14. The Silver Medallion

- **File:** `scenes/E14.webp` (still)
- **Moment:** "The great hall glows with hundreds of candles" as "the silver medallion of service" is placed around the boy's neck.
- **Set:** great-hall · **Light:** night-torch · **Lens:** wide
- **Picture:** Camera at the entrance end of the great hall looking down between long tables set with hundreds of candles, toward the raised high table where a silver medallion on a ribbon rests on a cushion. The walls are hung with tapestries of woodland scenes, and the big hearth glows at the side. The hall is empty after the feast, warm and grand with a still dignity.
- **In it:** hundreds of burning beeswax candles on long trestle tables; a silver medallion on a plain ribbon lying on a velvet cushion on the high table; tapestries with woodland hunting scenes; a large stone hearth with a fire; rush-strewn flagstone floor; timber roof beams; pewter cups and bread trenchers left on the tables
- **Not in it:** no people or faces; no heraldic devices on the medallion, tapestries or banners; no readable text; no glass in the windows.
- **Check:** the medallion is silver and blank with no engraved device; the candles are a visible multitude; the hall is empty; the bottom strip is plain floor.

#### S-E15. The Secret Passage

- **File:** `scenes/E15.webp` (still)
- **Moment:** Thomas shows "a secret passage" and says "Some of our best messengers are the ones nobody notices."
- **Set:** messenger-ways · **Light:** day · **Lens:** long
- **Picture:** Camera in a narrow stone corridor with an 85mm lens, looking toward a section of wall where a stone door stands ajar, revealing a dark passage with a thin shaft of daylight from a slit. A plain leather messenger satchel hangs on a peg nearby, worn smooth. Quiet, secret, humble.
- **In it:** a stone door ajar in the wall; a dark passage beyond with worn steps; a shaft of daylight from a slit; a worn leather satchel on an iron peg; an unlit iron torch bracket; cobwebs in a corner; dust in the light shaft
- **Not in it:** no people or faces; no readable text; no glass; no lit torches.
- **Check:** the door reads as a hidden door with a dark passage behind; the shaft of light shows dust; the satchel is humble and unmarked.

#### S-F1. Winner's Ribbon at the Lists

- **File:** `scenes/F1.webp` (still)
- **Moment:** The tournament is won and "you've won first place" with Shadow, but the winner's ribbon is all that is left to show it at first light.
- **Set:** tournament-field · **Light:** dawn · **Lens:** long
- **Picture:** Camera low at the end of the wooden barrier rail, 85mm, looking along the rail into the empty riding ring. A plain blue ribbon hangs from a rail post in sharp focus at left of centre while the empty stands, pavilions and ring soften into pale morning mist. Low sun comes from the far side, rimming the ribbon and the dew on the rail. The bottom band is trodden pale sand.
- **In it:** a plain blue silk winner's ribbon with a short tail, slightly dew-damp; weathered oak barrier rail with iron nails; raked sand ring with a single line of hoofprints; empty timber stands with plain unmarked cloth awnings; a plain coloured pennant hanging limp on a pavilion pole; low ground mist; a dark horse shape standing very small at the far end of the ring, side-on, no detail
- **Not in it:** faces, a close horse portrait, crowd, writing or heraldry on ribbon or pennants, trophy cups, medals with lettering
- **Check:** Ribbon is plain with no text or device; the horse is a distant silhouette only; the bottom 10% is calm sand.

#### S-F2. The Saddle Left on Its Stand

- **File:** `scenes/F2.webp` (still)
- **Moment:** You tell Cedric "I don't think I'm ready for this" and walk away from the competition, back to "your quiet mornings in the stables."
- **Set:** stables · **Light:** overcast · **Lens:** table
- **Picture:** Camera at saddle height in the aisle, 50mm, shallow focus on a polished saddle on a wooden stand that has clearly been abandoned before the tournament, with a bridle looped over its pommel. Behind it, the aisle runs back out of focus to a bright doorway where a grey day shows the distant tournament pavilions as pale blurs. Soft flat light, quiet mood. Foreground floor is swept dark flagstone.
- **In it:** a worn leather saddle on a rough oak stand; a bridle with brass buckles looped over it; a hoof pick and a brush on an upturned bucket; straw in the aisle; a stall door half open with a dark horse rump visible in shadow; a bright doorway showing tiny plain pennants far off; a hay fork leaning on the wall
- **Not in it:** faces, any person, readable lettering on tack or sacks, a horse close up, tournament crowd
- **Check:** The saddle is the clear subject with real leather grain; the horse in the stall is only a dark side or rump shape; pennants are plain.

#### S-F3. Two Groups, One Yard

- **File:** `scenes/F3.webp` (still)
- **Moment:** Alys's group offers to "train together," and the yard shows the two teams' marks already overlapping before "the feast is only days away."
- **Set:** training-yard · **Light:** late · **Lens:** long
- **Picture:** Camera at fence height looking diagonally across the sandy yard, 85mm compressed so the practice posts stack up in rows. Golden late sun rakes across the sand showing two different sets of hoofprint curves, one tight patterns, one wide loops, crossing in the middle. Two heaps of gear sit on opposite fence rails. Far end: two dark horses standing side by side, seen from behind, tiny.
- **In it:** raked sand with overlapping curved hoofprint tracks; row of weathered wooden practice posts; a split-rail fence with two saddles hung on separate rails; a pile of water buckets and a coil of lunge rope; a wooden mounting block; two dark horses far away standing close together, rear view; long shadows of the posts
- **Not in it:** faces, riders close up, writing or heraldry on gear, tournament stands, banners
- **Check:** The two sets of tracks are visibly different and cross; horses are tiny and unlit from behind; no people larger than a speck.

#### S-F4. Ring of the Blade

- **File:** `scenes/F4.webp` (still)
- **Moment:** At Jonas's forge you can "tell a blade's quality just by its ring," and Sir Roland finds you "still practicing as the sun sets."
- **Set:** armory · **Light:** late · **Lens:** table
- **Picture:** Camera at bench height, 50mm, focusing on a plain unadorned sword lying across an oak bench with a whetstone beside it, the long blade catching a strip of golden light from a low window slit. Behind, out of focus, the forge corner glows dull orange around an anvil and hanging tongs. The mood is focused and quiet. Bottom band is dark bench edge and floor.
- **In it:** a straight steel sword with a plain leather-wrapped grip and iron crossguard; a grey whetstone with a pool of oil; a rag with oil stains; an iron anvil with scale marks; tongs and hammers on pegs; faint embers in the forge; a second blade in a vice half-finished and dull; scattered iron filings
- **Not in it:** faces, hands, anyone swinging a sword, readable marks stamped on the blade, jewels, heraldry
- **Check:** Blade shows convincing brushed steel reflections; the grip is plain; forge glow is dim and not the main light.

#### S-F5. A Table Full of Everything

- **File:** `scenes/F5.webp` (still)
- **Moment:** Your days mix archery, horses, cooking and healing, and you study "maps and battle strategies" in the evening.
- **Set:** library · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera slightly above a reading desk at 40mm, looking along the slanted desktop. The tools of different crafts are spread across it and the shelf behind: a bow, a horseshoe, a wooden spoon, a bundle of dried herbs, an unrolled map. A single candle lamp and a torch bracket glow warmly while the stone corners fall to dark. Calm and crowded, not tidy. Bottom band is the dark desk edge.
- **In it:** an unrolled map of coastline and rivers with faint illegible ink lines and no lettering; a yew short bow, unstrung, laid across the desk; an iron horseshoe; a wooden spoon and a small clay jar; a bundle of dried herbs tied with twine; a tallow candle in a pewter holder burned halfway; shelves of bound manuscripts with blank leather spines
- **Not in it:** faces, readable map labels or page text, printed books, glass window panes, a clock
- **Check:** Every item reads as a different craft; map lines are illegible; one warm light source with real falloff.

#### S-F6. A Plain Wooden Mug

- **File:** `scenes/F6.webp` (still)
- **Moment:** After the bandits leave, the elder "presses a plain wooden mug into your hands" and the village celebrates.
- **Set:** village · **Light:** dusk · **Lens:** normal
- **Picture:** Camera at table height at the edge of the village square, 40mm, a plain wooden mug on a rough barrel top in focus at centre, with the well, thatched cottages and a long trestle of bread and cups behind it in soft focus. Staffs, pitchforks and flails are leaned together against the well, tines pointing up and away, left as if celebrating. Lantern light mixes with the last blue of the sky. Bottom band is trodden earth.
- **In it:** a turned wooden mug with a thin line of foam still wet on the rim; a barrel with a plank top; a stone well with a wooden bucket; farm tools leaned against the well: staffs, a hay fork, a flail; trestle table with round loaves and wooden bowls; thatched cottages with warm lit shutters; hanging oil lanterns on poles; a child's small woollen cap left on a stool
- **Not in it:** faces, villagers, readable signs or banners, weapons held or pointed, glass in windows
- **Check:** The mug is the plain, specific hero; tools lean harmlessly with no pointing; no figures.

#### S-F7. The Gate Left Open

- **File:** `scenes/F7.webp` (still)
- **Moment:** The bandits leave with the grain, and "your heart feels heavier than the grain sacks the bandits took."
- **Set:** village-edge · **Light:** moon · **Lens:** wide
- **Picture:** Camera at knee height at the field gate, 24mm, looking out along a muddy track pressed with cart-wheel ruts and hoofprints that vanish toward dark woods. A farm gate stands wide open, a single dropped sack leaks a little grain beside it and a broken-handled staff lies in the verge. Cool moonlight edges everything silver; one distant cottage window glows warm at far left. Bottom band is plain dark ruts.
- **In it:** a wooden five-bar field gate hanging open on rope hinges; deep cart ruts and hoofprints in churned mud; one torn burlap sack with a small spill of grain; a snapped wooden staff; a hurdle fence line running off; dark treeline with a pale moon-lit mist; a single small warm window far away
- **Not in it:** faces, bandits, villagers, blood or injuries, torches in anyone's hand, writing
- **Check:** Mood is quiet loss and not violent; no weapon is pointed anywhere; the ruts lead the eye to the woods.

#### S-F8. Bread on the Stump

- **File:** `scenes/F8.webp` (still)
- **Moment:** You offer the bandits food "freely given, not taken" and later "Red Jack ... gives a small, stiff salute" across the road, so this shows the road made safe.
- **Set:** village-edge · **Light:** day · **Lens:** long
- **Picture:** Camera low beside a dirt road, 85mm, with a basket of bread and a sheathed sword laid side by side on a tree stump in sharp focus at centre. The road recedes into soft green fields and trees with a small cart on it far in the distance, bright, clear daytime. The sword lies in its scabbard, pointing nowhere. The mood is peaceful and open. Bottom band is dirt road shoulder.
- **In it:** a woven willow basket holding round loaves and a wedge of cheese; a sheathed plain sword with leather scabbard laid flat on the stump; an old split oak stump with moss; a dirt road with wheel ruts and wildflowers on the verge; a green hedgerow; a small ox cart far down the road; a worn green cloak hung over a fence post
- **Not in it:** faces, bandits or villagers, a drawn blade, writing, signs, banners
- **Check:** Sword stays sheathed and horizontal; bread and basket are the focus; the far cart is tiny and has no driver detail.

#### S-F9. The Empty Store

- **File:** `scenes/F9.webp` (still)
- **Moment:** "The villagers' winter stores, meant to last months, disappear in an hour," and "no one was hurt."
- **Set:** village · **Light:** overcast · **Lens:** table
- **Picture:** Camera low at the doorway of a village storehouse, 50mm, focus on a small last scatter of grain on swept earth beside an empty wooden grain bin. Behind, the cottage lane stretches out of focus under a flat grey morning sky. A scrap of rope and a flattened empty sack lie in the dirt. Quiet and bare. Bottom band is plain beaten earth.
- **In it:** a wooden grain bin with its lid propped open and nothing inside; a thin line of spilled grain on the earth floor; a flattened empty hessian sack; wheel ruts running out of the doorway into the lane; a coil of frayed rope; a cottage with a thatched roof soaked darker by damp; a lone hen pecking at the spilled grain far in the lane
- **Not in it:** faces, people, stencilled marks or writing on sacks, blood, weapons
- **Check:** Emptiness is clear in the bin; the light is flat and grey; the hen is small and detail-free.

#### S-F10. Two Banners in One Wind

- **File:** `scenes/F10.webp` (still)
- **Moment:** "You watch the northern and southern banners snap in the same wind above the castle gate," after the lords signed.
- **Set:** courtyard · **Light:** day · **Lens:** long
- **Picture:** Camera at the courtyard floor looking up and across at the gatehouse, 85mm, with two plain coloured pennants, one deep blue and one rust red, streaming in the same direction from poles on the battlement against bright clean sky. The gatehouse stone is warm and sunlit, with a portcullis raised. Cobbles in front are empty. Optimistic and still.
- **In it:** a stone gatehouse with crenellations; a blue plain pennant and a red plain pennant on timber poles, both blowing the same way; a raised iron-bound portcullis; arrow slits and a plank door; sunlit cobbles with straw tracks; a stone horse trough; a few doves in flight
- **Not in it:** faces, devices, crests, text or patterns on the banners, people
- **Check:** Both flags are plain solid colours with no symbols; they stream in the same direction; the bottom band is plain cobble.

#### S-F11. The Buried Desk

- **File:** `scenes/F11.webp` (still)
- **Moment:** "Your neat desk becomes buried under scrolls and documents," and you sit alone in the quiet office.
- **Set:** steward-office · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera at the corner of the desk at seat height, 40mm, looking across a desk buried under heaps of scrolls, loose parchment sheets and open ledgers with a sagging candle at the back lighting everything from low behind. Shelves of unrolled scrolls tumble in the dark behind. Crowded, tired, warm. Bottom band is dark oak desk edge.
- **In it:** stacks of parchment sheets with faint illegible lines; open ledgers with ruled columns and blurred ink; scroll tubes spilled on the floor; a quill in a dried ink pot; a tallow candle burned low with dripped wax; a wax stick and an unstamped seal blob; a stool pushed back; a wooden abacus-style counting board with beads
- **Not in it:** faces, readable numbers or words, heraldic seals, glass inkwells or glass windows
- **Check:** Parchment clutter feels real but unreadable; one candle gives warm falloff; no pen strokes are legible.

#### S-F12. The Plain Sword

- **File:** `scenes/F12.webp` (still)
- **Moment:** "You turn the new sword over in your hands. The grip is plain, with no jewels and no family crest."
- **Set:** chapel · **Light:** dawn · **Lens:** normal
- **Picture:** Camera at the height of a low stone altar step, 40mm, with a plain sword laid across two worn oak trestles at the chapel's centre in a shaft of pale dawn through a small horn-shuttered window. The nave beyond is empty with plain pews and a heavy door. Soft cool morning, a feeling of quiet completion. Bottom band is plain flagstone.
- **In it:** a plain steel sword with a simple wooden grip and bare crossguard, unmarked; two oak trestles; a stone altar with a plain linen cloth; shaft of dust-filled morning light through open shutters; a narrow wooden bench; a single unlit iron candle stand; a round stone arch and a heavy plank door ajar
- **Not in it:** faces, crests, jewels, writing, glass or stained glass windows, a crucifix with detail, people
- **Check:** Grip is truly plain and unmarked; the light is dawn blue-gold; no stained glass.

#### S-F13. The Barrels and the Stools

- **File:** `scenes/F13.webp` (still)
- **Moment:** You gather Maud, Thomas and Marcus for "your first secret meeting" and the group argues about the best way to catch the thieves.
- **Set:** storeroom · **Light:** night-torch · **Lens:** normal
- **Picture:** Camera low at the end of the storeroom, 40mm, looking at four mismatched stools drawn into a ring between stacks of barrels and sacks, with a small shuttered lantern on an upturned crate in the middle. Deep shadows climb the rafters. Someone has just left. Conspiratorial, warm, dim. Bottom band is dark flagstone.
- **In it:** four mismatched wooden stools, one knocked over; a small horn lantern with a low flame on a crate; stacked oak barrels with iron hoops; sacks of flour slumped against a wall; hams hanging from rafters; a crust of bread and four mugs left behind; a scatter of chalk lines on a barrel top (illegible)
- **Not in it:** faces, people, readable chalk marks or barrel brands, glass bottles
- **Check:** Stool ring reads as a meeting just ended; the lantern is the only light; nothing legible.

#### S-F14. A Prism on the Stone

- **File:** `scenes/F14.webp` (still)
- **Moment:** "You hold the prism up to the window and watch the light split into red, gold, and green across the stone floor."
- **Set:** library · **Light:** day · **Lens:** table
- **Picture:** Camera close and low to a stone windowsill, 50mm, with a clear rock-crystal prism resting on the sill in sharp focus, its rainbow of red, gold and green spilled over the worn stone floor and the edge of a reading desk. The window is an open arch with wooden shutters thrown back; manuscripts and shelves fade soft behind. Bright, clean and hopeful. Bottom band is plain rainbow-free stone.
- **In it:** a cut rock-crystal prism with a thin silver cord loop; a coloured light patch of red, gold and green on grey flagstones; an arched window with open wooden shutters and no glass; a sloped oak reading desk; a leather-bound manuscript lying closed; shelves of rolled scrolls; dust in the sunbeam
- **Not in it:** faces, hands, readable manuscript pages, glass window panes, a printed book
- **Check:** Prism is crystal and not glass-pane window; the colours are red, gold and green only; the sill is open air or shutters.

#### S-F15. The Polished Shadow

- **File:** `scenes/F15.webp` (still)
- **Moment:** "A knight whose armor shines on the outside but who carries darkness within," the Burdened Knight.
- **Set:** great-hall · **Light:** moon · **Lens:** wide
- **Picture:** Camera at the far end of an empty long hall at floor level, 24mm, with a polished helm and mail shirt on a wooden stand glowing silver at one side in a bar of moonlight from an open shutter while its own long shadow stretches across the floor into darkness. The high table and dying hearth fade behind. Lonely and heavy. Bottom band is plain dark floor.
- **In it:** a simple rounded steel helm polished bright; a mail shirt on a T-shaped wooden stand; one open shutter letting in a bar of moonlight; a long dark shadow of the stand on rush-strewn flagstones; benches pushed under long tables; embers in a wide stone hearth; plain tapestries hung and shadowed with no readable devices
- **Not in it:** faces, a visor with eyes, people, plate armour, writing, heraldry
- **Check:** The helm is shiny but the shadow dominates; tapestries show no devices; mood is cold blue.

#### S-F16. Scales and Wine

- **File:** `scenes/F16.webp` (still)
- **Moment:** The steward gives "a pair of scales made from polished silver" and you talk of truth like strong wine.
- **Set:** steward-office · **Light:** day · **Lens:** table
- **Picture:** Camera at desk level, 50mm, with a small silver balance in sharp focus on a bare oak desk in clean morning sun, the two pans level, a clay wine jug and a plain cup beside it out of focus. A window of open shutters throws a bright rectangle across the wood. The mood is balance and calm. Bottom band is dark desk edge in shadow.
- **In it:** a small polished silver balance with two level pans and a fine chain; a clay wine jug with a stoppered neck; a plain pewter cup with a little dark wine; a bright rectangle of sunlight on the desk; a rolled scroll tied with ribbon; shelves of scrolls out of focus; a quill stand
- **Not in it:** faces, hands, readable parchment, glass bottles, engraved marks on the scales
- **Check:** Pans are visibly level; metal reflects window shapes softly; no writing anywhere.

#### S-F17. The Bench Nobody Sits On

- **File:** `scenes/F17.webp` (still)
- **Moment:** "People who used to greet you warmly now turn away," and Thomas says trust "is like a mirror. Once cracked..."
- **Set:** great-hall · **Light:** overcast · **Lens:** normal
- **Picture:** Camera at bench height looking down a side wall of the empty hall, 40mm, with one bench pulled a little apart from the rest and a small cracked hand mirror of polished bronze lying on it in focus. Grey daylight enters weakly through open shutters. The hall feels cool and unwelcoming, long tables empty. Bottom band is plain floor.
- **In it:** a small round polished bronze mirror with a visible crack, lying on a bench; a bench pulled slightly away from the table; long trestle tables with scattered crumbs; tapestries faded and without devices; a stone hearth cold and dark; open shutters showing grey sky; an overturned wooden cup
- **Not in it:** faces and reflections of faces in the mirror, people, readable text, glass panes
- **Check:** The mirror shows only the blurred ceiling or sky, never a reflected person; the crack is clear; light is flat grey.

#### S-F18. The Medal on the Peg

- **File:** `scenes/F18.webp` (still)
- **Moment:** After the ceremony, you "help clean practice swords after everyone else has left" and later pin the silver medallion back on.
- **Set:** armory · **Light:** dawn · **Lens:** wide
- **Picture:** Camera at standing height in the doorway of the armory, 24mm, looking at a row of blunt wooden and cleaned steel practice swords on a rack and a round silver medallion hanging on a peg catching the first sun. Buckets, cloths and whetstones sit tidy on the floor. Fresh, orderly and bright. Bottom band is plain swept floor.
- **In it:** a rack of wooden practice swords; a few cleaned steel practice swords laid flat on a bench; a plain round silver medallion on a leather cord on an iron peg; a bucket of water with a cloth over its rim; a whetstone and an oil rag; sun rays through the open door with dust; a broom against the wall
- **Not in it:** faces, engraved lettering on the medallion, heraldry, people, blood
- **Check:** Medallion is plain with no device; swords are clearly blunt practice weapons; sunlight is gold-white.

#### S-F19. The Letter and the Medallion

- **File:** `scenes/F19.webp` (still)
- **Moment:** The captain "places a letter on his desk" and says "This isn't what we honored you for," while the medallion feels heavy.
- **Set:** tower-room · **Light:** overcast · **Lens:** normal
- **Picture:** Camera across a plain desk at seated height, 40mm, with a folded letter bearing a plain wax blob in the centre and a silver medallion lying on the desk edge nearer the camera, slightly out of focus. A tall slit window with open shutters admits grey light and the desk casts a soft shadow. Sobering and still. Bottom band is dark desk edge.
- **In it:** a folded parchment letter with faint illegible lines and a red wax seal with no impression; a plain silver medallion on a leather cord lying on the desk; an empty stool; maps pinned on the stone wall, illegible; a slit window with open wooden shutters; a spare candle in a holder; stone floor with a woven mat
- **Not in it:** faces, readable letter text, heraldic seal, people, glass
- **Check:** The letter is unreadable; the wax seal has no device; light is soft grey.

#### S-F20. The Stair to the North Tower

- **File:** `scenes/F20.webp` (still)
- **Moment:** The captain's team "meets in a small stone room at the top of the north tower," and on a rainy afternoon you notice the wagon.
- **Set:** messenger-ways · **Light:** rain · **Lens:** wide
- **Picture:** Camera at the foot of a narrow spiral stair, 24mm, looking up and along the curve where wet daylight from an arrow slit shines on the worn steps, and a plank door at the top stands ajar with a warm glow behind it. A hooded cloak hangs on a peg in the foreground. Rain streaks outside the slit; damp stone is dark. Quiet and secret. Bottom band is plain stone landing.
- **In it:** a spiral staircase of worn stone steps with a wet sheen; an iron rope handrail; an arrow slit with rain streaming down; a plank door ajar with warm lamp glow behind it; a hooded wool cloak on a wooden peg, dripping; a small pool of rainwater on the landing; an oil lamp in a niche
- **Not in it:** faces, people, readable signs on the door, glass in the slit
- **Check:** The stair clearly curves upward; wet stone looks wet; the door glow is the only warm light.

#### S-F21. Messages in the Tower

- **File:** `scenes/F21.webp` (still)
- **Moment:** "One quiet evening, while organizing messages in the tower room, you overhear two guards talking."
- **Set:** tower-room · **Light:** dusk · **Lens:** long
- **Picture:** Camera at the far side of the tower room, 85mm, looking across a wooden table with pigeonholes full of rolled messages in sharp focus against deep blue evening in a window opening. A sealed message waits on the table. The room is half dark, one lantern not yet lit. Expectant and uneasy. Bottom band is dark table edge.
- **In it:** a wall of wooden pigeonholes filled with rolled messages tied with cord; a sealed folded message on the table with a plain wax blob; an unlit lantern beside a flint; a slit window with open shutters showing blue dusk and a distant lantern at a gate; a stone floor with straw; a stool; a worn leather messenger bag hung on a hook
- **Not in it:** faces, people, readable writing on messages, heraldic seals, glass
- **Check:** The messages are blank scrolls; the faint distant gate lamp is visible; the lantern is not yet lit.

#### S-G1. The Apple Core

- **File:** `scenes/G1.webp` (still)
- **Moment:** "All twenty of you sit in a ring on the courtyard stones... One bruised apple goes around," and the horse gets the core.
- **Set:** courtyard · **Light:** night-torch · **Lens:** wide
- **Picture:** Camera low at cobble level, 24mm, with a bruised apple core on the stones in the foreground, a loose ring of flattened straw and worn marks on the cobbles around it as if twenty people just stood up. Wall torches at the far arches cast warm pools; the stable doorway holds a single dark horse silhouette in the distance. Warm, tired, happy. Bottom band is plain cobbles.
- **In it:** a half-eaten bruised apple core on dark cobbles; a ring of trampled straw and scuffed stones; coiled rope and a couple of riding crops on the ground; wall torches in iron brackets; the gate arch lit with warm light; a dark horse shape standing in the stable doorway far away; scattered petals from feast garlands
- **Not in it:** faces, a seated crowd, readable banners, horse portrait, text
- **Check:** The core is a clear small subject; the horse is tiny and dark; the ring reads as people who left.

#### S-G2. The Nervous Stall

- **File:** `scenes/G2.webp` (still)
- **Moment:** "The horses seem more nervous with so many riders moving at once," and you worry the team's gentle approach is being lost.
- **Set:** stables · **Light:** dusk · **Lens:** normal
- **Picture:** Camera at the stable aisle at hip height, 40mm, a single stall at centre with a dark horse seen from behind, head turned away toward the manger, tail slightly raised, ears blurred. A lantern at the end of the aisle gives amber light on straw and a hanging bridle. The yard outside beyond the door is blue dusk. Hushed, tense. Bottom band is dark aisle floor.
- **In it:** a horse's hindquarters in a half-lit stall; straw underfoot; a hay net swaying; a leather halter on a peg; a lantern on a hook at the aisle's end; a wooden manger; a bucket of oats; a wooden stall partition with worn rubbed boards
- **Not in it:** faces, a horse portrait, writing on stall boards, people
- **Check:** The horse is lit only from the side or behind; its head is not visible; amber light.

#### S-G3. One Slow Cut

- **File:** `scenes/G3.webp` (still)
- **Moment:** The nervous page asks to learn, and you show him "one slow cut, the first lesson Sir Roland ever gave you."
- **Set:** training-yard · **Light:** dusk · **Lens:** long
- **Picture:** Camera at sand level, 85mm, with a steel sword planted point-down in the sand beside a worn practice post and a smaller wooden sword leaning on the post waiting for the page. Beyond, the yard fence and a lone tree dissolve into purple-gold dusk. Calm, patient, bright rim light. Bottom band is plain sand.
- **In it:** a plain steel sword stuck upright in sand, hilt crossed against the sky; a small wooden practice sword leaning on a pitted practice post; a pair of footprints and a curved scrape in the sand showing a slow cut pattern; split rail fence; a wooden bucket; long soft shadows
- **Not in it:** faces, people, a fight, readable marks on the blade, heraldry
- **Check:** The sword is upright and harmless; the scrape pattern shows a slow arc; dusk glow is warm.

#### S-G4. The Unstrung Bow

- **File:** `scenes/G4.webp` (still)
- **Moment:** "You couldn't help defend the castle gate because you'd never learned to use a bow," and the archery practice you let fade.
- **Set:** training-yard · **Light:** overcast · **Lens:** normal
- **Picture:** Camera at standing height, 40mm, looking at a straw archery butt with no arrows in it and an unstrung bow leaning against a fence rail, both a little weathered from neglect. A shiny sword leans untouched in contrast near the post. Flat grey light; the yard is empty. Humbling, quiet. Bottom band is plain grass-flecked dirt.
- **In it:** a round straw archery target on a wooden stand with cobwebs and weeds at its base; an unstrung yew longbow leaning on the fence; an empty leather quiver hanging on a post; a sword leaning at the post, bright steel; a worn dirt path to the target; scruffy tufts of grass in the yard; a bare tree
- **Not in it:** faces, people, readable marks on the target, arrows pointed at anything
- **Check:** The bow and butt look neglected; the sword looks bright by comparison; no arrows are loose.

#### S-G5. Bread on the Village Wall

- **File:** `scenes/G5.webp` (still)
- **Moment:** "At dusk you sit on the village wall with a bandaged hand and a borrowed loaf of bread."
- **Set:** village-edge · **Light:** late · **Lens:** wide
- **Picture:** Camera at wall height, 24mm, looking along a low stone wall with a half-eaten loaf and a clean linen bandage roll left on the capstone in warm late light. Beyond, harvested fields with stooks of grain and the village roofs roll to a gentle golden horizon. Peaceful relief after the day. Bottom band is plain wall base and grass.
- **In it:** a half-eaten round loaf on a flat stone; a roll of clean linen bandage with a tied tail; a dry-stone wall with moss; harvest sheaves standing in fields; village thatched roofs with a thread of smoke; a borrowed wooden bowl and a leather satchel; a pair of worn leather gloves on the wall
- **Not in it:** faces, injuries, blood on the bandage, villagers, weapons
- **Check:** Bandage is clean and white; no person shown; late light is gold.

#### S-G6. The Hook by the Door

- **File:** `scenes/G6.webp` (still)
- **Moment:** "At night you hang your gear on its hook: a nicked sword, scuffed armor, a ring of small tools."
- **Set:** armory · **Light:** night-torch · **Lens:** table
- **Picture:** Camera at hook height, 50mm, with a heavy iron hook by a plank door holding a belted sword in a scuffed scabbard, a dented mail coif and a big iron ring of small tools, lit from one side by a wall torch. Everything is well used and sits in front of a plain wall. Reliable and warm. Bottom band is dark floor.
- **In it:** an iron hook on a wood post; a sheathed sword with a nicked grip and scuffed leather; a dented mail coif; a large iron ring holding a hammer, a pick, an awl and a hoof knife; a rough wool cloak; a boot jack; a stone wall with soot stains; a wall torch in a bracket
- **Not in it:** faces, any inscription, full plate armour, a drawn weapon
- **Check:** Gear is visibly worn but cared for; the lit side is warm; nothing is legible.

#### S-G7. Mug of Water at Sundown

- **File:** `scenes/G7.webp` (still)
- **Moment:** "At sundown, a tired young page hands you a mug of water," after a day of hauling.
- **Set:** stables · **Light:** late · **Lens:** normal
- **Picture:** Camera at hip height outside the stable doors, 40mm, with a wooden mug of water on a mounting block in focus, a haul-rope and half-stacked hay bales at the side, long golden light slanting across the yard. At the far end of the yard, a dark warhorse stands in silhouette by the paddock fence, tiny. Weary and satisfied. Bottom band is packed earth.
- **In it:** a wooden mug of water, droplets on its side; a worn stone mounting block; a coil of heavy rope on the ground; a wheelbarrow with hay; a stack of hay bales; stable doors open with dark inside; a horse silhouette far away; scattered straw with long shadows
- **Not in it:** faces, a page or any person larger than a speck, a horse close up, writing
- **Check:** The mug is the focus; the horse is small and unlit; the light is golden.

#### S-G8. Stools Pulled Together

- **File:** `scenes/G8.webp` (still)
- **Moment:** "I can't do this alone," and you gather Piers, Maud and others to ask for their ideas.
- **Set:** kitchen · **Light:** day · **Lens:** normal
- **Picture:** Camera at table height at one end of the long kitchen table, 40mm, with several mismatched stools pulled close together and a crowded set of mugs and a basket of carrots and apples on the table, a wide hearth glowing softly behind. Window shutters throw daylight across the planks. It looks like a meeting that has just broken up. Bottom band is dark floor and table edge.
- **In it:** five mismatched stools pulled close; a long scrubbed oak table; a basket of carrots and apples, a treat for a horse; wooden mugs and a clay jug; hanging pots and ladles; a bright hearth with a small fire; a bundle of herbs on a hook; floury handprints on a board
- **Not in it:** faces, people, readable marks, glass in windows
- **Check:** Stools form a circle of cooperation; the carrots are visible; hearth is background.

#### S-G9. Behind the Old Oak

- **File:** `scenes/G9.webp` (still)
- **Moment:** "You crouch behind an old oak tree near the forest's edge," and watch the lantern signal from the east tower.
- **Set:** forest-edge · **Light:** moon · **Lens:** wide
- **Picture:** Camera low at the base of a huge old oak, 24mm, looking past its gnarled roots along a faint path into mist, a tiny warm lantern glowing very far away on a tower silhouette on the hill. A leather messenger bag lies at the oak's roots. Cold moonlight, deep blacks, thick night mist. Tense. Bottom band is plain dark leaf mould.
- **In it:** a huge gnarled oak trunk with deep bark; exposed roots; a leather messenger bag at its base; a faint dirt path through ferns; layers of mist and dark woods; a tiny distant tower with a single lantern glow; scattered acorns; a few bare branches against the moon
- **Not in it:** faces, a visible spy or guard, readable writing, bright lights
- **Check:** The lantern is a distant point of light only; the oak dominates; there are no people.

#### S-G10. The Swept Doorstep

- **File:** `scenes/G10.webp` (still)
- **Moment:** "A swept doorway here, a positioned cart there, all looking perfectly ordinary," in "the messenger's quiet courtyard."
- **Set:** messenger-ways · **Light:** late · **Lens:** normal
- **Picture:** Camera at standing height in the small messenger courtyard, 40mm, with a freshly swept doorstep and a broom propped by the door in the foreground, a small handcart parked at a precise angle against the wall, and chalk-free stone all around. Warm late sun on the upper wall; the ground is in shade. Ordinary, with quiet meaning. Bottom band is plain paving.
- **In it:** a freshly swept stone doorstep with fine broom marks; a straw broom leaning on the door frame; a small wooden handcart with two sacks parked against the wall; a stone well-head; an arched passage to the corridor; a pot of herbs on a ledge; a rope with a dangling pail
- **Not in it:** faces, people, writing or chalk marks, glass windows
- **Check:** Everything looks ordinary; the broom marks on the doorstep are visible; shade fills the bottom.

#### S-H1. Torches About to Be Lit

- **File:** `scenes/H1.webp` (still)
- **Moment:** "That dark yard and the moment before the torches were lit," when "your heart was pounding. You moved anyway."
- **Set:** messenger-ways · **Light:** moon · **Lens:** long
- **Picture:** Camera at ground level in the small stone yard, 85mm, with a messenger bag in sharp focus at the centre of the cobbles, its strap trailing, and a line of unlit torches in wall brackets along the far wall with just one freshly lit flame at the end. Moon casts a cold blue wash. The first warm light touches the bag. Bottom band is dark cobbles.
- **In it:** a leather messenger bag with a trailing strap lying on cobbles; a row of five iron wall brackets with unlit pitch torches; one torch just lit, throwing orange light; a stone arch exit; cobbles damp with dew; moonlight on the wall; a stack of crates at the side
- **Not in it:** faces, people, fighters, weapons drawn, blood, readable marks
- **Check:** Only one torch is lit; the bag is the focus; the moon provides the cold fill.

#### S-H2. The Tangled Bag

- **File:** `scenes/H2.webp` (still)
- **Moment:** Your foot "catches on a root," "your carefully planned signal gets tangled in your messenger's bag," and you walk home in failure.
- **Set:** forest-edge · **Light:** dawn · **Lens:** table
- **Picture:** Camera close to the ground at 50mm, with a thick tree root arching across a muddy path and a messenger bag snagged on it, its signal cord twisted in knots around the root. Grey early dawn mist hangs between trunks behind. Cold and quiet. Bottom band is plain mud and leaves.
- **In it:** a thick oak root arched over a wet path; a leather messenger bag snagged on the root with open flap; a tangled signal cord in a knot; trampled wet leaves and bootprints in mud; a cold unlit lantern on its side; drifting ground mist; the grey outline of a ruined mill far away
- **Not in it:** faces, people, bandits, injuries, readable marks
- **Check:** The tangle is the clear story; the light is cold dawn; the mill is only a faint shape.

#### S-H3. A Lantern in the Kitchen Window

- **File:** `scenes/H3.webp` (still)
- **Moment:** "Your signal, a simple lantern being placed in the kitchen window, sets everything in motion," and "not a drop of blood spilled."
- **Set:** kitchen · **Light:** dusk · **Lens:** wide
- **Picture:** Camera inside the great kitchen at the far end, 24mm, with the low arched window as the focus: one small horn lantern burning bright on the deep stone sill, the blue dusk outside and a distant yard with festival carts. The hearth, long tables and hanging pots in the dim room are half-lit. Calm victory. Bottom band is plain stone floor.
- **In it:** a horn lantern with a steady flame on a deep stone sill; an open arched window with wooden shutters; a blue dusk sky beyond with faint cart shapes; a long kitchen table with festival loaves and wooden platters; hanging copper pots; the hearth embers; a small carved wooden chess knight on the sill by the lantern
- **Not in it:** faces, people, readable marks, glass in the window
- **Check:** The lantern is the brightest spot; the chess piece is plain wood and small; no glass.

#### S-H4. The Banner in the Way

- **File:** `scenes/H4.webp` (still)
- **Moment:** "The wagon ... gets moved," harvesters walk through the lookouts, and "even the lantern signal from the kitchen window is blocked by a banner."
- **Set:** courtyard · **Light:** late · **Lens:** wide
- **Picture:** Camera at the courtyard centre at standing height, 24mm, showing a crowded yard of harvest carts, a wagon pulled out of position and stacked sheaves, while a plain gold cloth banner hangs across a kitchen window with the faint glow of the lantern leaking round its edges. Late sun sets rich shadows. Messy and tense. Bottom band is plain cobbles.
- **In it:** several harvest carts piled with sheaves and barley and turnips; a wagon parked crooked across the lane; a plain gold cloth banner hung over a kitchen window with lantern light at its edges; festival garlands of wheat; hay bales; a stone well; the gatehouse behind
- **Not in it:** faces, people, writing or heraldry on the banner, potatoes, tomatoes, maize
- **Check:** The banner is plain; the lantern glow is faint; produce is only grain, turnips and apples.

### 4.2 Props (40)

Each is a cutout: one object, three-quarter view from slightly above, on transparency with its own soft contact shadow, lit by a soft key from the upper left and a faint warm rim. The object fills about 70% of the square. The same model appears in its scene still, so build it in `kit_props.py` first.

#### P-worn-travel-bag. Worn Travel Bag

- **File:** `props/worn-travel-bag.webp` (cutout)
- **Found in:** scene START (the game shows: "You grip the worn strap of your small travel bag and tuck it under your arm.")
- **Object:** A small satchel of scuffed brown leather with a worn strap, a plain brass buckle, and dusty creases, slightly packed.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-broken-lead-rope. Broken Lead Rope

- **File:** `props/broken-lead-rope.webp` (cutout)
- **Found in:** scene B1 (the game shows: "You coil the snapped lead rope that nearly cost the stallion his footing.")
- **Object:** A length of coarse hemp rope, tan and frayed, snapped at one end with a ragged tangle of loose fibres.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-salted-pork-keg. Salted Pork Keg

- **File:** `props/salted-pork-keg.webp` (cutout)
- **Found in:** scene B2 (the game shows: "You pat the half-empty keg whose salt was scuffed by fresh boot prints.")
- **Object:** A small oak keg bound with two iron hoops, its lid slightly ajar and white salt crusted around the rim.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-sealed-message-scroll. Sealed Message Scroll

- **File:** `props/sealed-message-scroll.webp` (cutout)
- **Found in:** scene B3 (the game shows: "You tuck away the steward's message, the second note still stuck to its back.")
- **Object:** A rolled cream parchment tied with twine and closed with a dark red wax seal, edges slightly curled.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-loose-wall-brick. Loose Wall Brick

- **File:** `props/loose-wall-brick.webp` (cutout)
- **Found in:** scene C3 (the game shows: "You slide out the loose brick that hid the thief's secret way out.")
- **Object:** A single rough grey-brown stone brick, chipped at the corners, with crumbs of old mortar clinging to it.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-salted-meat-bundle. Salted Meat Bundle

- **File:** `props/salted-meat-bundle.webp` (cutout)
- **Found in:** scene C4 (the game shows: "You hold the small bundle of salted meat meant to feed a sick little brother.")
- **Object:** A lump of salted pork wrapped in a stained linen cloth knotted at the top with a bit of string.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-coded-charcoal-note. Coded Charcoal Note

- **File:** `props/coded-charcoal-note.webp` (cutout)
- **Found in:** scene C5 (the game shows: "You smooth the hidden note: new moon, east gate, silver for silence.")
- **Object:** A small scrap of rough parchment, torn at one edge, covered in smudged charcoal scribbles and strange symbols, no readable words.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-armor-polishing-cloth. Armor Polishing Cloth

- **File:** `props/armor-polishing-cloth.webp` (cutout)
- **Found in:** scene D3 (the game shows: "You fold the soft cloth you use to make Sir Roland's armor shine.")
- **Object:** A soft square of grey wool cloth, stained with dark metal polish and worn thin at the corners.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-neighboring-castle-letter. Neighboring Castle Letter

- **File:** `props/neighboring-castle-letter.webp` (cutout)
- **Found in:** scene D4 (the game shows: "You keep the letter announcing the powerful, untrained warhorses heading your way.")
- **Object:** A folded letter of heavy parchment with a broken blue wax seal, creased and slightly smudged, no text visible.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-day-old-bread-basket. Day-Old Bread Basket

- **File:** `props/day-old-bread-basket.webp` (cutout)
- **Found in:** scene D6 (the game shows: "You carry a basket of good bread too stale for the lord's table.")
- **Object:** A shallow woven willow basket holding three slightly dry round bread loaves with cracked crusts, cloth napkin tucked in.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-coded-journal. Coded Journal

- **File:** `props/coded-journal.webp` (cutout)
- **Found in:** scene D9 (the game shows: "You flip through the journal where you track the false merchants in Thomas's code.")
- **Object:** A small thick book bound in dark brown leather with a leather tie, edges dog-eared and ink-stained, closed.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-captains-map. Captain's Map

- **File:** `props/captains-map.webp` (cutout)
- **Found in:** scene D11 (the game shows: "You unroll the captain's detailed map of the castle and the lands around it.")
- **Object:** A large aged parchment map, unrolled and weighted at the corners, with faint hand-drawn hills, a river and a castle, no lettering.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-royal-proclamation-scroll. Royal Proclamation Scroll

- **File:** `props/royal-proclamation-scroll.webp` (cutout)
- **Found in:** scene D12 (the game shows: "You hold the proclamation carefully, exactly as Thomas taught you to handle one.")
- **Object:** A tall rolled scroll of fine parchment tied with a gold-coloured ribbon and a red wax seal, crisp and unwrinkled.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-tournament-entry-scroll. Tournament Entry Scroll

- **File:** `props/tournament-entry-scroll.webp` (cutout)
- **Found in:** scene E1 (the game shows: "You keep the thick tournament entry scroll, still waiting for your answer.")
- **Object:** A thick rolled parchment tied with a green cord and a round seal of wax, official-looking, with a few small creases.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-show-bridle. Show Bridle

- **File:** `props/show-bridle.webp` (cutout)
- **Found in:** scene E2 (the game shows: "You keep the bridle from the day your riders moved as one.")
- **Object:** A clean leather horse bridle in dark brown, with a smooth noseband, polished brass buckles and a neat braided browband.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-iron-stirrup. Iron Stirrup

- **File:** `props/iron-stirrup.webp` (cutout)
- **Found in:** scene E3 (the game shows: "You keep the iron stirrup you adjusted for a nervous young rider.")
- **Object:** A single worn iron stirrup with a wide flat base, an attached brown leather strap and a rusty buckle.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-squires-helm. Squire's Helm

- **File:** `props/squires-helm.webp` (cutout)
- **Found in:** scene E4 (the game shows: "You keep the gleaming helm you polished before the Spring Trials.")
- **Object:** A bright steel helmet with a rounded crown, a hinged visor and a small plume of red feathers on top.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-dried-herb-bundle. Dried Herb Bundle

- **File:** `props/dried-herb-bundle.webp` (cutout)
- **Found in:** scene E6 (the game shows: "You tie up the herb blend that taught you cooking is about sharing.")
- **Object:** A tied bundle of dried green and grey herbs with sprigs hanging from a loop of kitchen string.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-golden-ladle. Golden Ladle

- **File:** `props/golden-ladle.webp` (cutout)
- **Found in:** scene E7 (the game shows: "You are handed the golden ladle, the traditional prize for the castle's best cook.")
- **Object:** A polished golden ladle with a deep round bowl and a long gently curved handle, shiny with a few faint scratches.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-barrel-lid-shield. Barrel-Lid Shield

- **File:** `props/barrel-lid-shield.webp` (cutout)
- **Found in:** scene E8 (the game shows: "You lift one of the simple shields the blacksmith's daughter made from a barrel lid.")
- **Object:** A round wooden shield made from a barrel lid, with rough planks, a leather handle strap and a scuffed iron rim.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-village-square-torch. Village Square Torch

- **File:** `props/village-square-torch.webp` (cutout)
- **Found in:** scene E9 (the game shows: "You carry a torch that lit the square where you spoke up for peace.")
- **Object:** A wooden torch with an oil-soaked rag head, blackened and scorched at the top, wrapped in a grip of twine.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-steward-seal-stamp. Steward's Seal Stamp

- **File:** `props/steward-seal-stamp.webp` (cutout)
- **Found in:** scene E10 (the game shows: "You press the steward's special seal, the mark of an important document.")
- **Object:** A brass seal stamp with a short turned wooden handle and a blank round face with a plain pattern, no letters, beside a small dab of red wax.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-winners-ribbon. Winner's Ribbon

- **File:** `props/winners-ribbon.webp` (cutout)
- **Found in:** scene F1 (the game shows: "You keep the first-place ribbon from the day Shadow and you flew together.")
- **Object:** A rosette-style first-place ribbon in deep blue with long trailing tails and a gold-coloured centre disk, no lettering.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-villagers-quarterstaff. Villager's Quarterstaff

- **File:** `props/villagers-quarterstaff.webp` (cutout)
- **Found in:** scene F6 (the game shows: "You keep the plain wooden staff you used to defend the village.")
- **Object:** A long straight ash wood staff, tall as a person, with a smooth grip worn pale and a few dents.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-miller-flour-sack. Miller's Flour Sack

- **File:** `props/miller-flour-sack.webp` (cutout)
- **Found in:** scene F8 (the game shows: "You carry the flour sack, the first honest payment offered to Red Jack and his men.")
- **Object:** A white linen flour sack tied at the neck with cord, lightly dusted with flour, soft and slightly slumped.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-pewter-cider-cup. Pewter Cider Cup

- **File:** `props/pewter-cider-cup.webp` (cutout)
- **Found in:** scene F10 (the game shows: "You raise the cup of cider the steward offered after the northern lords signed.")
- **Object:** A heavy grey pewter cup with a wide handle, a small foot and a soft shine, some small dents.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-knights-sword. Self-Made Knight's Sword

- **File:** `props/knights-sword.webp` (cutout)
- **Found in:** scene F12 (the game shows: "You keep the new sword given to you at your knighting after years of hard work.")
- **Object:** A plain steel arming sword with a leather-wrapped grip, a simple iron crossguard and a clean slightly scratched blade, no engraving.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-crystal-prism-medallion. Crystal Prism Medallion

- **File:** `props/crystal-prism-medallion.webp` (cutout)
- **Found in:** scene F14 (the game shows: "You hold the prism up and watch the light split into bright colors.")
- **Object:** A triangular clear crystal prism set in a thin silver frame on a dark chain, scattering rainbow light.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-polished-breastplate. Polished Breastplate

- **File:** `props/polished-breastplate.webp` (cutout)
- **Found in:** scene F15 (the game shows: "You look at the shining breastplate that hides the weight you carry.")
- **Object:** A shiny steel breastplate with a smooth rounded shape and leather straps, spotless on the outside, with a dull dark patch inside.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-silver-scales. Silver Scales

- **File:** `props/silver-scales.webp` (cutout)
- **Found in:** scene F16 (the game shows: "You balance the silver scales that stand for knowing when to speak.")
- **Object:** A small pair of polished silver balance scales, a slim central stand with two hanging pans, perfectly level.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-silver-medallion. Silver Medallion

- **File:** `props/silver-medallion.webp` (cutout)
- **Found in:** scene F18 (the game shows: "You polish the silver medallion by lamplight, though it is already bright.")
- **Object:** A round polished silver medallion with a raised border and a simple star emblem, hung on a blue ribbon, no lettering.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-grain-sack. Grain Sack

- **File:** `props/grain-sack.webp` (cutout)
- **Found in:** scene F20 (the game shows: "You keep the coarse sack that hid the crates of stolen swords.")
- **Object:** A rough burlap grain sack half-full and tied with cord, damp and muddy at the bottom, with a few loose grains.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-embroidered-saddle-blanket. Saddle Blanket

- **File:** `props/embroidered-saddle-blanket.webp` (cutout)
- **Found in:** scene G1 (the game shows: "You keep the blanket from the grand riding display where two teams became one.")
- **Object:** A folded woollen saddle blanket in blue and cream with a repeating woven border, no lettering.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-polished-blade. Polished Blade

- **File:** `props/polished-blade.webp` (cutout)
- **Found in:** scene G3 (the game shows: "You turn the mirror-bright blade that earned you the name Elite Knight.")
- **Object:** A straight steel sword with a polished mirror-like blade, a leather-wrapped hilt and a simple round pommel.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-strategy-book. Library Strategy Book

- **File:** `props/strategy-book.webp` (cutout)
- **Found in:** scene G5 (the game shows: "You close the library book of maps and battle plans, knowing all skills connect.")
- **Object:** A thick leather-bound book with a worn spine and brass corners, closed, with a loose strip of cloth as a bookmark.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-forge-tongs. Forge Tongs

- **File:** `props/forge-tongs.webp` (cutout)
- **Found in:** scene G6 (the game shows: "You hang the forge tongs on their hook, ready for any job that comes.")
- **Object:** A pair of long black iron blacksmith tongs with flat gripping jaws, soot-stained and heavy.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-wax-schedule-tablet. Wax Schedule Tablet

- **File:** `props/wax-schedule-tablet.webp` (cutout)
- **Found in:** scene G7 (the game shows: "You keep the wax tablet where you scratched out everyone's work schedule.")
- **Object:** A rectangular wooden tablet with a recessed wax surface, scratched with plain lines and boxes, and a wooden stylus beside it.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-signal-lantern. Signal Lantern

- **File:** `props/signal-lantern.webp` (cutout)
- **Found in:** scene G9 (the game shows: "You keep the lantern whose signal told you the spy was on the move.")
- **Object:** A small iron lantern with a ring handle, glass panels and a stub of candle, sooty and lightly rusted.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-captured-spy-letters. Captured Spy Letters

- **File:** `props/captured-spy-letters.webp` (cutout)
- **Found in:** scene H1 (the game shows: "You keep the spy's captured letters that exposed an even bigger plot.")
- **Object:** A small stack of folded letters tied with string, creased, with broken wax seals and no readable writing.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

#### P-chess-piece-medallion. Chess Piece Medallion

- **File:** `props/chess-piece-medallion.webp` (cutout)
- **Found in:** scene H3 (the game shows: "You turn the strategist's medallion in your fingers and remember the lantern.")
- **Object:** A round bronze medallion with a raised chess knight on its face, on a dark red ribbon, softly worn.
- **Check:** reads clearly at 88 px on cream; no lettering, marks or heraldry on it; the material looks real, not plastic.

### 4.3 The interface set

#### U00. Look test

- **File:** `look-test.webp` (still, not delivered to the game; goes in `previews/`).
- **Use:** proves `common.py`.
- **Picture:** an oak table in a stone room with one of each material from 2.3 as a small object or swatch: a coil of rope, a folded linen cloth, a strip of tack leather, a pewter cup, a brass buckle, a silver coin, a gold ring, a lump of red sealing wax, a beeswax candle, a sheet of parchment, a heel of bread, a handful of hay. Render it twice: `day` through a shuttered window, then `night-torch`.
- **Check:** metals read as metal and not plastic; parchment is not white; cloth shows weave; candlelight is warm but not orange soup; nothing blown out. Fix materials here, not later.

#### U01. Title: Blackthorn Castle

- **File:** `ui/title.webp` (title still).
- **Use:** the title screen. The game's own title text sits below the picture, not on it.
- **Picture:** Blackthorn Castle seen from the road at `dawn`, `wide` lens, from a low rise a few hundred metres off: curtain wall, a square gatehouse with its gate open, two towers, a keep behind; mist in the ditch, smoke rising straight from the kitchen chimney, a cart track leading the eye to the gate. One small cloaked figure with a travel bag walks the track toward the gate, seen from behind, under 5% of the frame height.
- **Not in it:** faces, banners with devices, glass windows, anything later than 1350.
- **Check:** reads as a real place at first light; the walking figure is the reader and is clearly small and from behind; the bottom 10% is road in shadow.

#### U02. Icon: satchel

- **File:** `ui/icon-satchel.webp` (icon).
- **Use:** the Satchel button in the top bar, shown at 18 to 24 px.
- **Object:** the `worn-travel-bag` model, front on, flap closed, strap arched above.
- **Check:** still reads as a bag at 18 px: strong silhouette, high contrast against the dark bar `#2b1f16`; no fine detail that turns to noise.

#### U03. Icon: book of endings

- **File:** `ui/icon-book.webp` (icon).
- **Use:** the Endings button, shown at 18 to 24 px.
- **Object:** a small closed book bound in dark red leather, a red wax seal on the cover, slightly open at the fore-edge so the pages show as a pale line.
- **Check:** reads as a book at 18 px against `#2b1f16`; the seal reads as a dot of red.

## 5. What to deliver

```
knights-journey-art/
  out/scenes/<ID>.webp       one per S- entry delivered
  out/props/<id>.webp        one per P- entry delivered
  out/ui/<name>.webp         title and icons
  previews/                  look-test.webp, plus a contact sheet per batch
  reports/<id>.md            one per picture (2.6)
  scripts/                   common.py, sets/, kits, one script per picture
  inputs.json                every outside input (2.5)
```

Deliver after every batch, not only at the end: the game shows each picture
the moment it lands. The scripts travel with the pictures so a Huginn session
can keep them in `Projects/knights-journey/tools/blender/` and a correction
can be re-rendered from the same script.

## 6. Batch 6: the secret chapter (added 2026-12-14)

A short secret chapter was added after batches 1 to 5. Same rules as everything above (2.1 to 2.6), same delivery folder. Scene text: search `js/story.js` for `"S1":` to `"S4":`.

| Batch | Pictures | Then |
|---|---|---|
| 6. The secret chapter | S-S1, S-S2, S-S3, S-S4, P-hidden-hand-signet | Deliver |

#### S-S1. The Clues on the Captain's Table

- **File:** `scenes/S1.webp` (still)
- **Moment:** in the north tower, the three clues are laid out and the reader points to the same tiny open-hand mark on each.
- **Set:** tower-room · **Light:** day · **Lens:** table
- **Picture:** close over the captain's map table, morning light from a slit window. Laid out in a row: the charcoal-smudged scrap, the open coded journal, a bundle of small folded letters tied with cord. Each has a tiny inked open hand in one corner, the only mark that should read clearly. A pewter cup and a candle stub at the edge.
- **In it:** the coded-charcoal-note, coded-journal and captured-spy-letters models from the props kit; captain's map under them; candle stub; pewter cup.
- **Not in it:** faces, hands of people, readable writing (the open-hand mark is the one allowed symbol).
- **Check:** the three hand marks repeat clearly enough to read as "the same mark"; the props match their cutouts.

#### S-S2. The Bait at the East Gate

- **File:** `scenes/S2.webp` (still)
- **Moment:** midnight at the east gate; a shuttered lantern flashes the old signal and nobody answers.
- **Set:** courtyard (east gate) · **Light:** moon · **Lens:** normal
- **Picture:** from low behind a stack of barrels, looking across a moonlit yard to the closed east gate. A small cloaked figure (under 8% of frame, from behind) stands by the gate holding a lantern with one shutter open, a warm slit of light on the stones. Cold blue night everywhere else.
- **In it:** barrels in the near foreground; the gate; the lantern glow; a thin moon; frost on the cobbles.
- **Not in it:** faces; any weapon drawn.
- **Check:** the warm lantern slit is the brightest thing in the frame; the figure reads as small and alone.

#### S-S3. The Accusation at the Feast

- **File:** `scenes/S3.webp` (still)
- **Moment:** the harvest feast in the great hall, the moment the reader holds up the proof.
- **Set:** great-hall · **Light:** night-torch · **Lens:** wide
- **Picture:** the long hall from the low end, tables heaped with bread, apples and roast meat, torches along the walls, the high table at the far end. In the near middle a bench, and on it a torn account-book page and a small bundle of letters, lit as if just set down. The hall is empty of people, as if everyone stood up at once: benches pushed back, a dropped cup.
- **In it:** feast food; benches knocked askew; a fallen cup; the torn page with a tiny open-hand mark; the letters.
- **Not in it:** faces; readable writing on the page apart from the hand mark.
- **Check:** the "everyone just stood up" feeling reads; the page and letters are the focus.

#### S-S4. The Shadow Knight

- **File:** `scenes/S4.webp` (still)
- **Moment:** the secret dawn knighting in the north tower; the ring on its cord.
- **Set:** tower-room · **Light:** dawn · **Lens:** table
- **Picture:** first light through the slit window across the captain's table. A sheathed sword lies across it, and beside it the hidden-hand signet on its dark leather cord. Everything else is in deep shadow.
- **In it:** sheathed sword; the signet on its cord; a single unlit candle; dust in the light.
- **Not in it:** faces; banners; any crowd.
- **Check:** quiet and private; the ring catches the dawn light.

#### P-hidden-hand-signet. Hidden Hand Signet

- **File:** `props/hidden-hand-signet.webp` (cutout)
- **Found in:** scene S4 (the game shows: "You keep Master Aldous's ring on a cord, its tiny open hand hidden under your tunic.")
- **Object:** a heavy old silver signet ring, worn smooth on the band, its flat oval face pressed with a tiny open hand (palm out, fingers together); dark tarnish in the recess; threaded on a dark leather cord. No letters or other marks.
- **Check:** the open hand reads at 88 px on cream; silver, not chrome.
