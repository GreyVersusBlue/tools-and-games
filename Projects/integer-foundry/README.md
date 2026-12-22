# Integer Foundry

The game is still one page: `Projects/integer-foundry.html`. The URL has not
changed and nothing on the board needs touching.

What lives here is the part of it that is worth testing without a browser, plus
the fonts it used to hotlink.

```
integer-foundry/
  fonts/          six woff2 + three OFL licences + README (114 KB)
  js/targets.js   reachable-range arithmetic and the order generator
  js/state.js     state shape, validate, repair, the gvb-save slot
  js/audio.js     the sound: synthesized cues, the pitch map, the opt-in switch (AU22)
  test/           four suites and one capture script
```

## Why anything moved out of the HTML at all

Two reasons, and neither is tidiness.

`targets.js` exists because the sink used to be able to ask for a number the
board could not produce, and fixing that means the generator has to know what a
board can build. That calculation is a shortest-path search over the integers —
pure arithmetic, no DOM — and a game whose whole engine is an IIFE inside one HTML
file cannot test arithmetic without launching a browser.

`state.js` exists for the same reason applied to the loader. `repair` and
`validate` are the parts of a save system that earn their keep, and they earn it
against blobs you would never produce by playing.

The page imports both. It does **not** re-implement the tile arithmetic: the `op`
functions in `TILE_DEFS` and the mergers' `combine` come from `targets.js`, so the solver that promises an
order is fillable and the simulator that carries the packet cannot disagree.

## Running the tests

```
node Projects/integer-foundry/test/smoke-targets.mjs
node Projects/integer-foundry/test/browser.mjs
node Projects/integer-foundry/test/audio.mjs
node Projects/integer-foundry/test/audio-browser.mjs
```

Both exit non-zero on failure. `smoke-targets.mjs` is plain Node — 175 checks
over the reachable-range maths, the order generator, when an order's cost is
the loud number and the sentence that says it (#920), `repair`, the slot, and
300 seeded careers a buying order in which no standing order ever leaves its
share of the floor (#873). It takes about 15 seconds, nearly all of it those
careers. `browser.mjs` drives the real page through `Tools/board-check`'s
harness — 90 checks over the vendored fonts, the save bar, autosave latency,
export/import, an unfillable order being caught on load, building a line to
whatever the sink asks for, a 290 built through three one-line mergers (#681),
a second sink cutting an order rolled for the whole floor (#873), the loud cost
on the tile and the sentence under the floor at both sizes (#920), a save from
the pre-`gvb-save` build, and the grid at 375x812.

`npm run games integer-foundry` in `Tools/board-check` still owns "the production
line works". Nothing here duplicates it.

`capture-legacy-save.mjs` wrote `test/fixtures/legacy-save-v0.json` off the build
that existed before session 8. Do not regenerate that file — being written by the
old code is the entire point of it.

## Sound (AU22)

Off until the player presses **Sound** in the top bar (`aria-pressed`, label
never changes). The press is the gesture that makes the AudioContext and calls
`resume()`; the choice is stored under `integer-foundry-sound-v1` through guarded
storage, and a reload that finds it on waits for the first click or key before
making the context. With it off no context exists and `tick()` does nothing extra.

`js/audio.js` is synthesized in the browser, no files: a place tick, a soft
blocked buzz (the two blocked placements), a bell chime for a filled order, and
purchase and Meltdown stings. The chime's pitch is the delivered value mapped by
`log2(1 + |value|)` onto twelve steps of the C pentatonic scale (a negative value
an octave lower, anything huge or odd on the top note), so any value lands on a
pleasant note. Chimes are throttled on real time to at most four a second, extras
dropped and never queued, at every speed and when a hidden tab catches up. A
loaded save, offline progress and a hidden tab play nothing. Peaks: the four
one-shot cues at -4 dBFS, the chime at -13. `test/audio.mjs` measures them in
plain Node; `test/audio-browser.mjs` runs the real page with a fake context.
