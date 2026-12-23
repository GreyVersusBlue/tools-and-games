# The Glutmas Audit

A point-and-click holiday comedy about economics, for adults. You are a junior
auditor with five days to rule on whether a snowbound town may keep a holiday it
cannot afford. Not tied to any class.

On the board since 2026-12-22, with all its art in.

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
| `css/phone.css` | The phone layout, loaded after `style.css`. Upright: a picture that slides sideways, the text, the buttons. Sideways: the text beside the picture. The page never scrolls during play. |
| `app.webmanifest` | Lets a phone add the game to its home screen. No service worker, so nothing is cached past an update. |
| `js/hotspots.js` | Where each object is in each picture, in percent. |
| `js/art.js`, `js/cues.js` | Generated lists of the pictures and music that exist. A missing picture shows a placeholder and stays playable. |
| `tools/make-art.py` | Full-size PNGs to WebP; cuts faces from the character sheets and ornaments from their grids. |
| `tools/compose.py` | The whole score: one waltz in 23 arrangements, to mp3. |
| `tools/check-script.mjs` | Every ornament, clue and ending can be reached; with a file name, also writes a readable script. |
| Saves | `glutmas-audit-save` and `glutmas-audit-settings`. Never change either key (#36). |
| `test/smoke.mjs` | Words, files, hotspots, and thirteen whole audits played through the rules, each step surviving a save and reload. In Site CI. |
| `test/browser.mjs` | A whole audit clicked through in Chromium on a desktop, a phone upright, a phone sideways and a small phone; real touch swipes and taps; the secret ending; and every hotspot hit. `SHOTS=<folder>` saves pictures. In Site CI. |

## Clicking and reading (Devon's notes, 2026-12-22)

- With a mouse, an item's text opens on a card beside it and goes when the mouse
  leaves. On a touchscreen it goes in the panel.
- The panel has one height and Continue has one corner, with no other button
  ever put there, so clicking through never needs aim or overshoots.
- Every clickable item is something the picture shows. `smoke.mjs` fails on one
  with no place in the picture.

## Adding pictures

`python3 tools/make-art.py <folder>`, then add the picture to `js/hotspots.js`
(smoke fails until you do) and look at it with `SHOTS`. Ornament sheets also need
six measured boxes in `CROPS`.
