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
| `js/drama.js` | Which scenes are timed (and their cautious fallback), which feel dangerous, and the chapter-card lines. Hand-written; the story text is not touched. |
| `js/sound.js` | Heartbeat, wax seal and candle-out, synthesised with Web Audio. No audio files. Off by default. |
| `js/mystery.js` | The six clue props on the Mystery Board; the three `key` ones must match the secret gate in the canon repo's `game/gates.json`. |
| `js/voice.js` | Read to me: the browser's own speech, a paragraph cut into pieces of at most 220 characters (Chrome cuts long ones off). Each piece lights its paragraph or choice while spoken; a timed moment's candle waits while reading. Settings `read` (read each scene as it opens) and `slow`. |
| `js/honours.js` | The 14 honours (achievements), all worked out from the save that already exists, so old saves earn theirs on load and nothing new is stored. Listed in the Book of Endings and on the charter; a new one is announced with a toast. The secret one hides until a clue is found. |
| `js/virtues.js` | Hand-written virtue tags: 85 of the 108 choices show one or two of six virtues (courage, wisdom, loyalty, kindness, humility, honesty), keyed `FROM>TO`. Choices made only for glory or mastery are untagged. Counted over one journey's path, so nothing new is stored; a tie goes to the virtue shown last. |
| `js/crest.js` | Draws the ending screen's crest as an SVG string: the strongest virtue picks the field colour and the charge (sword, star, tower, heart, crescent, sun), the second picks the band. Gold on colour, red on silver. Also on the charter after an ending. |
| `js/questions.js` | Three questions for each of the 21 endings (what happened, connect to history, what do you think) and a short "In real castles" note, hand-written from the ending texts. Shown on the ending screen under "Think about it". |
| `worksheet.html` | A printable one-page reading response for any ending: name, class and date, the student's own route and crest when it is the ending they just reached (blank lines when not), the three questions, a crest question and the note. `?all=1` is the teacher copy of every ending's questions (linked from the teacher map, and the only view that lists the secret ending to someone who has not found it). |
| `booklet.html` | The whole story as a printable gamebook, built from `story.js` on load: a how-to page, a Satchel page to tick props on, 76 numbered sections with "turn to" choices, and a Book of Endings at the back. The secret road at section 1 opens if the three key clues are ticked. Pictures on by default (84 Letter pages; 64 without), large-print option. Teacher resource, linked from the map only. Section numbers come from `js/booklet-numbers.js`: START is 1, the rest a fixed shuffle so readers cannot peek. |
| `charter.html` | The printable Knight's Charter, built from the player's own save. |
| Saves | `knights-journey-save` (the journey, satchel, book, Iron Oath seals) and `knights-journey-settings` (sound, timers, oath, charter name). Never change either key (#36). |
| `test/smoke.mjs` | Story graph, props and rules. In Site CI. |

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
