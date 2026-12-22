# Blue Hour — a mountain trail

A first-person walking piece: 860 metres of switchback trail climbing a
fog-bound mountainside at blue hour, through woods crammed with trees and
wildlife, to a fire lookout that is not empty. The deliberate sibling of
`Projects/golden-hour-beach/` — blue hour is the cold dusk that follows
golden hour, and this is the walk you take after that one.

Golden Hour is a place you want to be. This is not. The trail only goes up,
the weather only gets worse the higher you get, and the one thing waiting at
the top is watching you arrive.

Open `index.html` over any static server. Click to begin; WASD walks, mouse
or arrow keys look, Esc releases the pointer. Hold E over a loose page to
read it; let go to put it down. On touch: drag to look, hold the bottom of
the screen to walk, hold the chip to read. Sound on — everything you hear
is synthesized live, including the music: a drone in D minor that surfaces
out of the wind half a minute in, thickens with the fog, sours with the
altitude, and every couple of minutes lets a lonely horn phrase fall back
down to the root.

**The ending, and a music slider** (AU24, #1126). Reaching the bench at the
trail's end is a visit to the ending: over 6 s the drone's minor third (F)
rises a semitone to F#, so D minor becomes D major, the minor 2nd and the
tritone that sour the summit fall away with it, and then one low cello-like
note (D2) sounds. It happens once per visit, not per frame, and the note never sounds twice inside 90 s; walking 20 m away
ends the visit (the drone drifts back to minor over 12 s) and walking back up
starts another. A page that starts at the lookout arrives silently. The horn
phrase is held back while the drone is resolved (its flat 2nd and flat 3rd
would grate on the major third), and a phrase already sounding is faded. Beside
the mute is a slider labelled Music (a native range input, so the arrow keys,
Home, End, PageUp and PageDown work, and only those keys stop at it, so they do not turn the camera and W and F still do their work; it gives up focus when the pointer lets go; a stored level is rounded to the step of 5). It scales the drone, the
horn and the ending's note together and nothing else, is stored under
`blue-hour.music` (guarded, like the mute's `blue-hour.muted`, which is
untouched), and at 100 is a gain of exactly 1, so the mix is what it was.
Tests: `test/audio.mjs` (Node, stub context), `test/audio-browser.mjs`
(Chromium); levels: `node tools/audio-levels.mjs`.

## What's out there

- A trail benched into the hillside, packed dirt blended into forest floor
  in the ground shader, marked by 14 blazed posts.
- ~3,800 trees in two tiers: instanced conifers in three silhouettes (one
  in ten dead standing), birches near the trail, silhouette cards where the
  fog has already flattened everything anyway. Everything with a crown
  answers the wind in the vertex shader. Eight kinds of undergrowth along
  the corridor as billboarded cutouts — ferns, shrubs, bracken, thistle,
  dead grass, saplings, deadfall sprouts, mossy rocks — and all of it moves.
- A creek with a footbridge and a waterfall just upstream of it.
- Seven cairns hidden off-trail, each one built by a keeper on their way
  down — the chip reads the name when you find one. A ranger cabin with one
  lit window and a dead radio on the sill. Deer that freeze and stare
  before they bolt, perch-hopping birds, crows over the canopy, a squirrel,
  an owl, one fox, and an elk you will only ever hear.
- Pages torn loose from the lookout log, scattered where the wind or a hand
  left them: on the trail, around the cabin, at the top. Stand over one and
  hold E and it comes up close enough to read. Nothing counts them and
  nothing remembers which ones you've seen; whether you read the whole log
  is between you and the mountain.
- A headlamp on the cabin step, still working. F switches it on, and you
  will want to think about whether that was wise: the cone is honest light,
  and everything outside it goes darker for as long as it burns.
- The weather breathes: fog density ebbs and swells on two slow overlapping
  cycles, from ~45 m visibility to ~100 m and back. Light shafts break
  through in the clear phases; fireflies come out in the thick ones. Dust
  drifts in the clear air, spray comes off the waterfall, and high enough
  up you can see your own breath.
- The climb does not get you out. Above ~50 m the fog closes rather than
  parts — the summit is the thickest air on the mountain, the light goes out
  of it, the birds stop, the wind comes up, and the woods stop pretending.
- And the woods are not honest. Branches break where nothing is. Footsteps
  that are not yours carry on downhill after yours have stopped. The birds
  go quiet all at once. Things stand between the trees at the edge of the
  fog — always facing down the mountain, never up it — and are not there
  when you look again, and they have a way of happening just where you
  weren't looking. Nothing here can hurt you, which is not the same as
  nothing being here.
- Past the fog line the woods stop being the ones doing it. The silence
  that takes the birds lower down has no birds left to take up there, so it
  takes the wind, and gives it back all at once. A branch breaking is a
  stone instead, let go somewhere above you and knocking its way down past
  you into the fog. The shape up the trail is standing up there. And the
  eyes in the trees are a light instead, far down the slope below you, a
  headlamp going the other way.
- There is somebody in the fire lookout. It is the only structure up there,
  the only thing on the mountain that implies other people, and it has
  someone standing at the rail facing whichever way you go. Look away and
  look back and it has not gone — this is the one thing here that doesn't
  deny itself. Walk to the foot of the tower and it is no longer at the
  rail. Step back out from under the tower and it is at the rail again,
  because it never left it. Nothing follows you back down.
- And you do have to come back down. The trail only goes up, but the walk
  does not: 860 m back through weather that hands the woods over to you
  again a metre at a time, past bootprints that are all still going the
  other way, with the mountain finding less and less to say the lower you
  get.

## Architecture

Same shape as Golden Hour: no build step, ES modules resolved through an
import map, three.js vendored in `libs/`, zero offsite requests, every
texture drawn into a canvas at load, every sound synthesized in Web Audio.

`libs/` holds three.js r185 (`three.module.js`, `three.core.js`) and, under
`libs/addons/` in three's own `examples/jsm/` layout (#18), GLTFLoader and the
two utils it imports (`utils/BufferGeometryUtils.js`, `utils/SkeletonUtils.js`),
r185 and unmodified. They are Blue Hour's own copies, not Golden Hour's (#17).
Nothing loads a model yet; the Blender animal pack will.

The piece saves nothing — no progress, no score, no position. The one thing
it keeps (in `localStorage`, under `blue-hour-last-walk`) is the rhythm of
your previous walk's footsteps, and what it does with that is its own
business.

`js/field.js` imports nothing — it is the mountain as arithmetic
(heightfield, trail curve, creek, and the seeded deterministic layout of
everything standing on it), and `test/smoke.mjs` checks it under bare Node:

```
node test/smoke.mjs
```

`test/gltf-loader.mjs` proves the vendored loader before any model exists to
feed it. It borrows `Tools/board-check`'s harness (so `npm ci` there first),
writes a page with `index.html`'s import map, and parses a GLB built byte by
byte in the page: one plain triangle, and one quad as a triangle strip, which
the loader can only convert through `toTrianglesDrawMode`. 15 checks, port 8162:

```
node test/gltf-loader.mjs   # after `npm ci` in Tools/board-check
```

`test/animals.mjs` (port 8166) and `test/props.mjs` (port 8168) use the same
harness to build the game's wildlife and props from the two packs in
`assets/models/`. The props suite holds every prop to the box its primitive
builder drew, and has one line per file that fails if the file is missing or
if `js/pieces.js` would load without it:

```
node test/animals.mjs
node test/props.mjs
```

`test/mute.mjs` (port 8181) holds the remembered mute (`blue-hour.muted`): it mutes,
reloads and finds the walk still muted, unmutes and reloads, and runs the same
visit with storage blocked. Same harness; no new sound, only a saved boolean:

```
node test/mute.mjs
```

`test/browser.mjs` is the other half: it serves the site, boots the real page in
real Chromium through `?debug`, and checks the things arithmetic can't see —
draw budget, the fog cycle, the climb, the cairn names, the logbook overlay,
the attention director, the headlamp, the ghost of the previous walk, every
dread beat, a genuine walk up the trail and another back down it, the promise
that nothing follows you down, the promise that nothing here ever admits you
went and looked, and actual drawing-buffer pixels from every billboard system
that once went dark silently (the steam, the mist, the
breath — see the winding-trap note in the prompt file). It needs `playwright-core` and a
Chromium on disk, neither of which the piece itself depends on:

```
npm i playwright-core
node test/browser.mjs            # CHROME=/path/to/chrome to override the binary
```

Adding `?debug` to the URL exposes `window.__bh` — the fog clock, the walker,
the dread scheduler and the renderer's draw counts. Nothing in the piece opens
those doors itself.

A note on the ending, because the code carries the scar: this piece used to
break out above the fog into bright air over a cloud sea. That never worked —
the mountain is a ramp with no peak in it, so the cloud plane sat inside the
hillside and was reachable by 2 of 30 test rays — and it was the wrong promise
anyway for a walk about being somewhere you'd rather not be. The altitude blend
now runs the other way. See `HISTORY.md`, Blue Hour session 2.

A second scar, found the first time anybody walked back DOWN and closed on
2026-09-16: above t 0.5 the trail was not benched into anything. `mountainH`
was a ramp in z alone and `trailYof` is analytic in arc length, so the
switchbacks made arc length outrun z and the bench stood proud of the hillside
on both sides — 2.5 m at mid-height, 10.9 m near the top, a causeway with the
crowns of full-height conifers level with your boots. Climbing, you never saw
it; coming down, it was the view. The hill's climb is now `hillProfile(z)`,
the trail's own height read by z (z is strictly monotone along the trail, so
that is a function), and the trail sits on the hillside everywhere by
construction: worst spot 2.1 m above both shoulders, from the ridge-and-gully
noise. Past the trail's end the profile holds the summit's height rather than
climbing on, because a slope rising behind the tower put the arrival frame's
lower half at 14.6/255. `test/smoke.mjs` holds three claims on the profile, and
`HISTORY.md` (#523 to #527) says which of the three catches what.

The profile left the top a dip: ridge noise on a flat shoulder put a ridge
40 m from the trail's end at 71.3 m, 6.3 m over it, and the ground 20 m
behind the tower rose to 70.5 m. Closed on 2026-09-24 (#607): `summitCap` in
`field.js` is a ceiling centred on the tower, gentle along the spur the last
leg climbs and falling steeply across it and behind, applied with a smooth min
so it only removes ground. Nothing within 100 m of the trail's end stands above
it now, the far side falls to 54.4 m 40 m past the tower, and the bench frame
got brighter at every facing but one (back down the trail, 20.3 to 19.4).

The rest: `terrain.js` (ground + undergrowth), `forest.js` (tree tiers),
`props.js` (built things), `creek.js` (water + spray), `atmosphere.js`
(mist, shafts, fireflies, motes, breath, steam), `wildlife.js` (everything
that is really there), `dread.js` (everything that is not), `logbook.js`
(the pages and the reading), `ghost.js` (the one thing the mountain
remembers), `audio.js` (the soundscape and the music), `controls.js`
(walking), `main.js` (the breathing fog, the headlamp and the loop).
