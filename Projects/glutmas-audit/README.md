# The Glutmas Audit

A point-and-click holiday comedy about economics, for adults. You are a junior
auditor with five days to rule on whether a snowbound town may keep a holiday it
cannot afford. Not tied to any class.

**Not finished.** The page carries `noindex` and has no board notice yet. Before
it gets one: the rest of the art, and every ornament fact source-checked
(`checked: true` in `js/collect.js`).

## How a game runs

Five days, seven visits, twelve places, so every audit misses at least five.
On Day 2 you side with one of six people; that sets the scenes on Days 3 and 4.
On Day 5 you endorse them or refuse them: twelve endings. There is a thirteenth.
Ornaments, clues and endings carry over from one audit to the next.

House rules for the text: every side gets one fair point and one roast, no
ending is a clean win, innuendo always has an innocent reading, no rhyme.

## Where things live

| File | What it is |
| --- | --- |
| `js/locations.js`, `js/story.js`, `js/collect.js` | The canon, hand-written. `@name ` at the start of a line means it is spoken. |
| `js/engine.js` | The rules with no DOM: days, visits, finds, rulings, `repair`. |
| `js/main.js`, `css/style.css` | The page. |
| `js/hotspots.js` | Where each object is in each picture, in percent. |
| `js/art.js`, `js/cues.js` | Generated lists of the pictures and music that exist. A missing picture shows a placeholder and stays playable. |
| `tools/make-art.py` | Full-size PNGs to WebP; cuts faces from the character sheets and ornaments from their grids. |
| `tools/compose.py` | The whole score: one waltz in 23 arrangements, to mp3. |
| `tools/check-script.mjs` | Every ornament, clue and ending can be reached; with a file name, also writes a readable script. |
| Saves | `glutmas-audit-save` and `glutmas-audit-settings`. Never change either key (#36). |
| `test/smoke.mjs` | Words, files, hotspots, and thirteen whole audits played through the rules, each step surviving a save and reload. In Site CI. |
| `test/browser.mjs` | A whole audit clicked through in Chromium, a phone, the secret ending, and every hotspot hit. `SHOTS=<folder>` saves pictures. In Site CI. |

## Adding pictures

`python3 tools/make-art.py <folder>`, then add the picture to `js/hotspots.js`
(smoke fails until you do) and look at it with `SHOTS`. Ornament sheets also need
six measured boxes in `CROPS`.
