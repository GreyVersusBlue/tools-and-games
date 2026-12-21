# Knight's Journey

A choose-your-own-adventure for 7th graders: a twelve-year-old arrives at
Blackthorn Castle and works toward knighthood. 72 scenes, 20 endings, 40 props
to collect. Devon's story; the prose is canon and is not edited here.

## Where things live

| File | What it is |
|---|---|
| `js/story.js` | **Generated.** The story and props, exported from the canon repo (below). Never edit by hand. |
| `js/engine.js` | The rules with no DOM: begin, choose, undo, props, endings, `repair`. |
| `js/main.js` | The page. Save key `knights-journey-save` through `assets/js/gvb-save.js`; never change the key (#36). |
| `js/art.js` | **Generated** by `tools/art-manifest.mjs`: which pictures exist under `art/`. |
| `art/scenes/`, `art/props/`, `art/ui/` | The Blender renders, as WebP. Empty slots show a drawn placeholder. |
| `ART.md` | The art brief for the Windows Blender session. |
| `tools/blender/` | The scripts that made the renders (Blender 5.3, pinned in `common.py`) and `inputs.json` (every outside input, all Poly Haven CC0). Re-render on Windows with `render_batch1.sh` and its successors. |
| `map.html` | The teacher map: every scene as a card in chapter columns, with the choices drawn between them, a reading panel, the shortest route to any scene, the 20 endings, and a print layout. Deliberately not linked from the game (spoilers); `noindex`. Route logic in `js/graph.js`. |
| `art/thumbs/` | **Generated** 320x180 scene thumbnails for the map. Run `python3 -I tools/make-thumbs.py` after replacing any scene. |
| `js/drama.js` | Which scenes are timed (and their cautious fallback), which feel dangerous, the chapter-card lines, and each ending's tone for its sting. Hand-written; the story text is not touched. |
| `js/sound.js` | Heartbeat, wax seal, candle-out, page turn, prop sparkle and the three ending stings (victory, bittersweet, sad), synthesised with Web Audio; and the music, which crossfades between the calm and danger arrangements on the scenes `drama.js` tags dangerous and fades out under an ending's sting. Off by default (D2); nothing is made before the first click or key press. |
| `audio/music/` | `journey.mp3` (48 bars of 3/4, 72 bpm, 120 s) and `journey-danger.mp3` (the same tune at 60 bpm, 144 s), each -22 LUFS, 128 kbps; `levels.json` is what `tools/music/render.py` measured (the loop join on the decoded MP3). |
| `tools/music/` | `journey.py` composes both pieces note by note (`--notes` prints every bar) and writes the `.mid` files; `render.py` renders them with FluidR3_GM, cuts the loops and encodes the MP3s. WAVs stay in `~/.cache/`. |
| `tools/render-cues.mjs` | Renders every synthesised cue offline in Chromium to WAV and prints its peak. |
| `js/mystery.js` | The six clue props on the Mystery Board; the three `key` ones must match the secret gate in the canon repo's `game/gates.json`. |
| `charter.html` | The printable Knight's Charter, built from the player's own save. |
| Saves | `knights-journey-save` (the journey, satchel, book, Iron Oath seals) and `knights-journey-settings` (sound, timers, oath, charter name). Never change either key (#36). |
| `test/smoke.mjs` | Story graph, props and rules. In Site CI. |
| `test/sound.mjs` | Every ending's sting (`drama.js`'s `ENDING_TONE`), each cue's voices, the music files against `levels.json`. In Site CI. |
| `test/browser.mjs` | The page in Chromium, sound included: each cue on its event, the danger crossfade, the heartbeat's spectrum, the setting kept on reload. In Site CI. |

## Changing the story

The canon is the separate local repo `~/projects/knights-journey` on Huginn
(scenes as Markdown, the branch table, `game/props.json`). Edit there, then:

```
cd ~/projects/knights-journey
python3 -I tools/export_story.py <this folder>/js/story.js
node <this folder>/test/smoke.mjs
```

The exporter refuses to write if any scene's choices disagree with the branch
table, so a broken link cannot reach the game.

## Adding art

Drop renders into `art/` under the names `ART.md` gives, then run
`node tools/art-manifest.mjs`. It rewrites `js/art.js`, prints how many slots
are still empty, and fails on a file name the game does not expect.
