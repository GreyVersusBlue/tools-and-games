# Corner & Kettle tests

Five suites and an autopilot. All exit non-zero on any failure (locked
decision #13).

```
node Projects/corner-and-kettle/test/smoke-sim.mjs     664 assertions, no browser, seeded
node Projects/corner-and-kettle/test/smoke-save.mjs    278 assertions, no browser
node Projects/corner-and-kettle/test/balance.mjs       100 seeds × 30 days × 3 players, three bands and the two paces, about 7 minutes (3.5 before #1031)
node Projects/corner-and-kettle/test/smoke-sound.mjs   72 assertions, no browser
node Projects/corner-and-kettle/test/drive-save.mjs    338 checks, real browser
```

`drive-save.mjs --sound` runs its section 21 alone (16 checks, its own page
and a wiped save; AU04, #1104): no audio context before the first tap, the tap
taking one to `running` and starting the café loop, the door bell once per
customer in, the coin once per sale, the day-end fall once as the shift
closes, all spied on the page's own player (`__CK_DEBUG__.sound`); the loop
decoded by Chromium to stereo, 32 bars long within 50 ms, with a join no bigger
than the music's own 99th-percentile step; and the mute taking the music to 0,
surviving a reload through the save, and bringing it back.

`drive-save.mjs --a11y` runs its section 15 alone (31 checks, about six
seconds, its own page and a wiped save): what the page used to say by colour
alone, read off the DOM, and `prefers-reduced-motion` on the real stylesheet
(#916, #917). smoke-sim's section 18 is the same two things without a browser:
the cup in words against the sim's own ticket lines, and a rule that every
animation or transition in `index.html` has a line turning it off under the
media query. A new animation with no such line fails there.

`drive-save.mjs --focus` runs its sections 17 to 19 alone (64 checks, about
half a minute). Section 17 (21 checks) is the Menu Board keeping the keyboard on a button across a redraw, a
purchase elsewhere, an event row appearing above, Tab and Shift+Tab, and the
barista schedule toggle by Enter (#968). After each step it holds the board as
patched to a fresh build of the same rows (`__CK_DEBUG__.chalkboardHtml`), so
a patch that left a stale price or `disabled` behind fails by name. Section
18 (26 checks) does the same for the queue, the stations row and the station
tab bar (#969). Section 19 (17 checks) does it for the open station's panel
(#972), key letters included (`__CK_DEBUG__.stationsHtml`), and holds the
three things that panel has and the others do not: a timed button acts on the
cup in the station when it is clicked and keeps that cup until its bar fills,
the bar keeps its width across a redraw and empties when it fills, and the
key map read off the panel is a fresh build's.

`drive-save.mjs --guide` runs its section 20 alone (25 checks): the first-shift
guide (#1042) done cue by cue with real clicks, Skip by keyboard, back from the
Menu Board, through a reload, an export and import, New Game and an old save.
The guide's own logic with a seed, and the whole seeded shift reading the same
with it on and off, is smoke-sim's section 21; the flag in the save is
smoke-save's section 13.

`drive-save.mjs --pace` runs its section 16 alone the same way (36 checks):
the pace switch on the Menu Board (#947), by keyboard mid-shift and by mouse,
through a reload, an old save, a file out and back, and New Game. What the two
paces do to the door and the wait is smoke-sim's section 20; the field in the
save is smoke-save's section 12; and `balance.mjs` ends with both paces side
by side at three speeds of hand, with rails of their own (`checkPace`): Quiet
Corner's line is shorter in every row, its customers are served with 0.05 more
of their patience on the hardest day, that day still jams its door for a
quarter of the shift at a slow hand, and it nets less than Busy Corner while
the hands keep up. Every other batch in that file plays Busy Corner, and its
output from before the switch existed and after is the same but for the new
table.

smoke-sim stops before section 1, with a named line, if the first row of
`PACES` is not exactly the old game or a fresh shop does not open on it: every
section after was written on that row and dies of a `TypeError` otherwise.

The cup and food sheet has its own check, `node tools/blender/validate.mjs`
(290 checks, no Blender), which CI runs before the suites; smoke-sim's
section 16 and drive-save's 2b are the sheet as the game draws it.

## `balance.mjs [runs] [--verbose] [--days N]`

Plays every seed from `0x5EED` up under the three players in `autopilot.mjs`
and prints, per prestige level and per day: offered, served, left in line,
drinks against food, gross, wages, net, accuracy, best streak, reputation
delta, and the share served before patience ran out. Then the table round 3
could not reproduce (day 10 / prestige 0, day 20 / prestige 1), the barista
fumble sweep across `trained` and `grinder`, the prestige floors at levels
0 to 6 on day 30, the staff economy, word of mouth, and the loop (Phase 7):
the same twelve seeds over 60 days, never reopening against reopening once and
spending the beans well or badly. Same seeds, same numbers, every machine.

`BAND` has three batches. Two are the **patient** player: the 30-day run
(served share, net per day, accuracy) and a stress day, day 30 at prestige 5,
where patience finally does something (served share, patience left at serve).
The third is `BAND.loop` on the **shopper**, and it holds the one question a
prestige system has to answer — a reopening is never strictly worse than not
reopening, whichever way the beans are spent, both edges floored at 1.0. It is
a guard-rail against "unplayable" and "free", not a target; the comment on it
states every measured value. `--days` shorter than 30 is a quick
look and the band still runs, but the band's stated numbers are the defaults'.

Four breaks on purpose, each caught by the rail meant for it: the patience
floor halved (`stress patienceAtServe 0.666 is below the floor 0.820` — it was
0.796 before the prestige menu made a level-5 ticket longer, so the gap got
wider, not narrower), `orderIsComplete()` returning true (`run accuracy
0.087`, and the stress day's patience rail at its "free" ceiling, because a
player who serves empty cups never makes anyone wait), prices tripled (`run
netPerDay $5,119 is above the ceiling $4,000`), and `spawnFactor()`'s prestige
floor pinned at 0.6 (`loop reopenEdge 0.984 is below the floor 1.000`, with no
payback day at all). That last one is the interesting break: removing the
+5%-per-level income instead leaves the rail at 1.051, **inside** the band. A
reopening is worth it because the door opens faster, not because the tips are
bigger.

What the loop sweep prints and does not band: spending the beans well comes to
1.069 against 1.066 for wasting them, and it says out loud that it cannot tell
those apart (locked decision #147). A shopper's income is the door, the door is
the level's spawn floor, and a Legacy unlock is worth a few hundred dollars
against a $176,000 run.

Two tables print after the pace table and before the verdict line, and the
text above them is byte-identical to what it was (#1031, TG-46). **The three
recipes no player bought:** the shopper plays 30 seeds for 30 days with Cold
Brew, Nitro Cold Brew and Affogato bought by money, in the chain's order, ahead
of `DEFAULT_PRIORITY` and behind it, and the table gives each one's lines,
dollars a line, serves and earnings a day, and `edge`, the net it adds over the
variant before it (payback is its unlock cost over that). **The barista's
hand-back on a cup the player finished:** 20 seeds, 30 days, patient and eager
hands, serving at once, after 1.5 s and after 3 s. Neither is banded; the one
rail on them, `checkProbes()`, is not about balance: it fails the run if a seed
does not buy and serve all three recipes, or the watcher sees no player-finished
hand-back at 1.5 s, so a blind probe cannot print a plausible table. Broken on
purpose, each caught by the line meant for it: the watcher flagging nothing
(`the watcher is blind`), the variants dropping the recipes from the list (`was
bought in 0 of 4 runs`, plus `never served`), and the tally reading no recipe id
(`was never served` alone). The full run is about 7 minutes with them.

## `autopilot.mjs`

Three scripted players, one pair of hands each, a ticket line every
`HAND_MS` (800 ms, a stated assumption) on the station whose customer has the
least patience: **patient** serves on `orderIsComplete()`, **eager** the moment
the page's Serve button would enable, by calling the same
`sim.serveReadiness(slot).canServe` the page does (before Phase 3 that was
instantly for food, an empty plate at 40%), and **shopper** is patient hands plus a chalkboard spent by
`DEFAULT_PRIORITY` at every close. `spendBeans()` is the same walk over the
Legacy tree and `bestLayout()` picks the richest configuration the *next*
reopening allows — read before `prestige()`, while the level it is compared
against is still the old one. `purchase()` calls `sim.purchase()`, the
same purchase table the page's chalkboard uses (Phase 4; until then it was a
hand-kept mirror of the page's `doUnlock()`). `makeShop(seed,
mutate)` builds a shop and counts fumbles off the toasts; `playDay` and
`playRun` return rows, never print. `playRun`'s `reopen` option is how a run
plays the permanent layer: `layout(sim, state)` picks the configuration and
`spend(sim, state)` runs straight after `prestige()`, with the closing run's
beans on hand. Omit it and the reopening is exactly the one that existed before
layouts did, which is what keeps the older batches' numbers comparable.

Four helpers were added for the TG-46 sweeps and change nothing about a shop
they are not wrapped around: `eagerShopper()` (the shopper's chalkboard,
eager hands), `delayed(policy, ms)` (serves a cup once it has been ready for
`ms` of shift time; zero is the policy as it was), `watchRecipes(sim)` (serves,
dollars and ticket lines by recipe, off `scoreServe`) and `watchHandBacks()`
(which barista toasts came from a cup that was already complete before the
step, so were handed back, not finished by the barista, and what the player then
spent on it). They wrap `sim.advance`, `autoAssistStep` and `scoreServe` on the
returned object, which is what `playDay` calls; `js/sim.js` is untouched.

Two things about the game it had to name: nobody walks (patience only stops
the tip, and only ticks while a customer is queued, never on a station), so
"walked" is reported as *in line at close*; and the queue cap of five throttles
the door, so "offered" is what the shop could take, not what came by.

## `smoke-sim.mjs`

Drives `../js/sim.js` with `makeRng(seed)` and `advance(dtMs)`, so a
136-second shift runs in milliseconds and runs the same way twice. Fifteen sections:
the rng; a fixed seed's fixed order sequence; every recipe built by the barista
against the ticket and the scorer; the scoring curve; `advance(136000)` once
against 8,160 frames; the timers that used to be separate; baristas on the
clock; a whole day played by a one-line autopilot; prestige; a source check
over `index.html` and the five view modules that the page has no dice or clock
of its own, decides neither the tab dots nor the Serve gate, owns no rule (no
money, cup, plate, unlock, upgrade, promotion or training written outside the
sim), never saves from `renderAll()`, and that `coffee_shop_sim.html` is a
redirect stub; and the Serve gate itself (Phase 3): every ticket line's
station and `apply()`, `serveReadiness()` line by line, the button's count
against the scorer's ratio, and the empty plate; and the two tables a click
goes through (Phase 4): every purchase type refused at $0 with a reason and no
change, bought once at exactly its quoted price, the rules the old `doUnlock()`
carried in its branches, and the station buttons, including a Frappe built by
hand in either order; staff skill, training and morale (Phase 5); regulars as a
record and word of mouth's bounds (Phase 6); and the reopening layer (Phase 7):
what a run is worth in beans, the Legacy tree refused with no beans and gated on
its parent, a bean menu unlock derived rather than stored so purchase, reopen
and reload agree, the prestige menu on and off, the board discount printed and
charged as one number, the layouts and their level gate, and the kept/lost/earned
ledger checked against what the reopening then actually does. Phase 2's
`balance.mjs` builds on the autopilot here.

Two assertions in section 15 exist because the first versions of them could not
fail (#34). `META_DISCOUNT_MAX` is checked against a second sim built on a
patched content object whose discount tiers sum to 90%, because the shipped
tree sums to 20% under a 50% cap and asserting *that* is under the cap proves
nothing. And the duplicate-requirement check named the five recipes that were
already another recipe's list (#365) until each was given a line of its own
(#878). It asserts an empty list now, read off `getOrderRequirements()` for
each recipe's plain order and not off the table's fields, and the same count is
run on a menu whose Cappuccino has no cinnamon, where it has to say
"Cappuccino". One exception is pinned by name beside it: an Americano's two
shots complete a Ristretto's ticket, because the base line asks for at least
its shots.

## `smoke-sound.mjs`

`../js/sound.js` on a fake AudioContext that records every node, `connect()`
and automation call, so the assertions read the graph the module builds, not a
copy of it: nothing made before `unlock()` or while muted, every cue reaching
the destination, no square or sawtooth oscillator reaching it without a
biquad on the way (the shot is two squares, so the rule is never vacuous),
what steam, blend, the door bell, the coin and the day end are, the bell
ringing at most once per 0.5 s, `resume()` on the first gesture and the
gesture listeners staying until the context runs (a fake context refuses the
first `resume()`, as iOS can), the loop's gain pinned at 0.4, the loop's `loopEnd` at 32 bars rather than the file's
padded end, and the mute on the music bus. Then the sim's `arrive` event, one
per customer who joins the line, and the café loop as a file: an MP3, the bytes
`audio/music/levels.json` describes (SHA-256), -22 ± 1 LUFS, true peak at or
below -1 dBTP, and, where ffmpeg is on PATH, the level measured again.

Each assertion was broken once on purpose and failed by name (#34): the
shot's low-pass removed, the arrive event removed, `resume()` removed, the
player unlocked from the start, the loop end at the file's end, the mute
ignored by the cues and by the music, steam's sweep removed, the bell's upper
partial removed, `levels.json` set to -24 LUFS, a byte added to the MP3, the
bell's 0.5 s gap removed, the listeners dropped after the first tap whatever
the context's state, and `MUSIC_GAIN` put back to 1.0 (which also fails
section 21's unmute check).
Section 21 of `drive-save.mjs` the same way: the coin, the day-end fall and
the bell each unwired in `ui.js`, the mute handler's `refresh()` and its save
removed, the first-tap listener removed, and the loop length set to 31 bars.

## `smoke-save.mjs`

Drives `../js/save.js` directly under plain Node. No DOM, no dependencies.
Covers the schema: what `validate` refuses, what `migrate` reshapes, what
`repair` fills in and clamps, and the serialize/deserialize pair, plus the
permanent layer's own round trip through `toSaveData`/`applyToState` (Phase 7).

The `CATALOG` fixture at the top is a hand copy of the ids in `content.js`, and
eleven assertions check each list against the real table. Without them a new
recipe id left out of the fixture is silently dropped from every save this
suite reads, and the suite still says it passed.

Section 10 exists because of locked decision #34 — every guard-rail in `repair`
is asserted twice, once as "the repaired value is right" and once as "here is
the arithmetic that goes wrong without it". Disable a line in `repairSave` and
the failures name the bug rather than a number.

Section 17 is #913: a recipe is ordered once its own syrup and topping are on
the shelf (Mocha bought with its $35 syrup not bought is 0 of 4,000 orders, and
more than 100 once it is), a regular's favourite the shelf cannot finish
re-rolls at the door and nowhere else, a save in that state plays a shift, and
a ticket's shot count is exact for all thirteen recipes that ask for shots.
Twenty breaks of `sim.js` on purpose, each failing a line named for it; two
first killed the suite with a `TypeError` and one (a guard for a plate in
`shotsOver()`) stayed green because the guard did nothing, so it was deleted.
The day-one check ("a day-one shop offers its five recipes and no other") was
added because an offered list that ignored the menu failed only one line.

## `drive-save.mjs`

Real Chromium, real clicks, via `Tools/board-check/harness.mjs` (read-only —
same launch flags, so `requestAnimationFrame` keeps running in a window nobody
is looking at, v7 §6). Without those flags the Base and Milk progress bars never
fire their callbacks and the shift clock never advances, which reads exactly like
a broken game. It opens `/Projects/corner-and-kettle/` since Phase 4, and
section 2's offsite check reads `../index.html`, the page actually served; the
old URL is a stub.

Fifteen sections: the module script actually running, the seven vendored faces,
building and serving a drink (with the Serve cue: an
empty cup's label, S refused on it, "Serve 1/2" on a short cup, a short serve
scored at exactly 0.5, and a Frappe built by hand), the day loop through to the day-end modal, the
save round trip, export, a cleared browser restored from the file, four corrupt
files refused, a save written by the old hand-rolled writer, a hand-edited save
that used to freeze the game, New Game, the keyboard and screen-reader pass,
the station keyboard (Phase 8, section 12b: a full latte built and served with
the keyboard alone, the legend checked against the buttons' own
`aria-keyshortcuts` on three tabs, `[` and `]` moving the focus ring in the
DOM, an unlocked syrup arriving already bound, and the widest tab the game can
build — six presets plus Save Current fitting the ten-letter map while the six
deleters take none of it),
the reopen ledger and the Legacy board (Phase 7: the row's bean figure before
it is clicked, the ledger naming the till, day, upgrades, staff and reputation
it would take, cancelling changing nothing, picking a layout doing exactly what
the ledger said, a bean purchase leaving the till alone and reaching the save at
once, a reload holding both, and a digit over the ledger not reaching the
station tabs behind it), and 375×812.

The Node suite is blind to all of that. It would pass with a `<script>` tag that
never parsed.

### Two things that cost a run here

**The chalkboard slides in from off-screen.** New Game and the save bar sit
outside the viewport until `#chalkToggle` is clicked. Playwright still calls them
"visible" and then times out trying to click, which reads as a missing button.
Open the panel first.

**A Legacy button is ~3,100 px down a scroll panel.** A bare `page.click()` on
one lands on nothing and reports nothing, which is how section 14 first
"passed" a purchase that never happened. `clickInChalkboard()` scrolls the row
to the middle of the panel and then clicks it with the real mouse, so
hit-testing still applies. A panel translated off-screen *entirely* is a
different failure — "not clickable or not an Element" — and needs the toggle,
not a scroll.

**A modal the page owns must not be a `window.confirm`.** Section 14 installs a
`confirm` stub that records and refuses rather than leaving the real one in
place: with the real dialog a page that still reached for it hangs the click
until the CDP timeout, which is a five-minute protocol error instead of a named
assertion. Refusing also means such a page never opens the ledger, so both
checks say so plainly.

**A progress-bar button needs the bar's own duration, not a guessed wait.**
Section 12b asserts that pressing Steam Milk's key with no milk in the cup
steams nothing, and it passed against a `pressKey` rewritten to reach straight
past the `disabled` gate — because Steam Milk runs a 900 ms bar and the beat
waited 200 ms before declaring nothing had happened. Read the number out of
`sim.cupActionMs(action)` and wait that plus a margin. The sibling mistake is
`await waitFor(...)` with no assertion after it: a key that does nothing then
kills the process on an uncaught `TimeoutError` instead of failing a named
beat. Use `.then(() => true, () => false)` and assert the result.

**Assertions on regulars cannot be exact key matches.** `init()` rebuilds the
queue with three random orders and each has a 1-in-8 chance of minting a new
named regular, so `Object.keys(regulars) === 'Nora'` is a coin flip in a
suit. Assert `includes`, and key a regular that must be *absent* on a name the
generator never rolls (locked decision #40).

### Artifacts

Exports and the deliberately-corrupt fixtures are written to
`<tmpdir>/corner-and-kettle-test/`, outside the repo on purpose: `npm run check`
parses every `.json` in the tree, and a corrupt fixture in here reads as a broken
unit and fails a clean repo.
