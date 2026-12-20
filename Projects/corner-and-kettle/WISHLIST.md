# Corner & Kettle — Feature Wishlist

**Status: arc one has shipped, Phases 1 to 4; arc two has shipped too, Phases
5 to 9. There is no open phase. What is left is the "What this leaves for a
later arc" list at the bottom of this file, which is a list of candidates and
not a ranked arc. The five recipes that were another recipe's requirement list
(#365) each ask for a cup of their own since 2026-10-05 (#878).** The game lives at `Projects/corner-and-kettle/index.html`
now. The paragraph below is Phase 1's and is kept for the record.
The shop runs in Node now: `js/content.js` is the tables, `js/sim.js` is
everything that happens to them behind `createSim({content, rng, state,
notify})`, and `test/smoke-sim.mjs` (114/0) drives a seeded shift in
milliseconds. Three suites pass clean — `smoke-sim.mjs` 114/0, `smoke-save.mjs`
166/0, `drive-save.mjs` 90/0 and unchanged by Phase 1, which was the proof the
split changed nothing a player sees. The one open design item is still the
Serve gate, a question with numbers attached rather than a bug, and Phase 2 is
what makes those numbers reproducible. The project's history lives in the repo
root's `HISTORY.md`, under "Corner & Kettle, arc one" and the prompt rounds
before it.

## What it is

A real-time coffee-shop management sim at `Projects/coffee_shop_sim.html` — one
file, 2,542 lines, one URL, no build step. Customers walk into a queue with a
patience meter; you take one to a station, build the drink across seven tabbed
stations (base, milk, blend, syrup, toppings, food, presets), and serve it. A
shift is 136 real seconds (`SHIFT_MS = PHASES.length * 34000`) split into Dawn,
Morning Rush, Afternoon and Evening, each with its own spawn interval and its
own mix of simple drinks, specialty drinks and food. At the end a modal tallies
the day, wages come out, and tomorrow is harder.

Under the counter there is more shop than the counter shows. Fifteen recipes,
four foods, four milks, five syrups, five toppings, most of them locked behind
a chalkboard that is also the whole economy: menu R&D with a three-deep
prerequisite chain (`coldbrew → nitrocoldbrew → affogato`), two espresso tiers
that unlock a recipe each as a side effect, six equipment upgrades, four
ambiance upgrades, one $5,000 business upgrade gated on 80 reputation, a
two-tier loyalty program, streak insurance, station slots 2 through 4, up to
three baristas who can be promoted, trained, specialized and given the day off,
a $120 marketing campaign, and a prestige reset from day 6 that trades
everything for a permanent +5% income per level. Reputation runs 0–100 and
shows as 1–5 stars, eight named regulars keep a standing order across days, one
of four random events fires per shift, and one of seven daily modifiers (three
of the seven slots are `null`) sets the day's flavour.

What it is not: deterministic, headless, or measurable. `Math.random()` appears
eight times, two of them inside the `rand()`/`randInt()` helpers everything
else goes through; the shift advances on `requestAnimationFrame` deltas in
`gameLoop()`; patience ticks on a separate `setInterval(tickPatience, 1000)`;
station progress bars run on `performance.now()` inside `runProgress()`. Three
clocks, none injectable. Every balance claim this
project has made came out of a human or a throwaway script sitting through a
real 136-second shift, and round 1's headline — `offered 41 · served 45 · net
$2,353 · 99% accuracy` — served more customers than it was offered and has
never been reproduced.

The save layer is the one part that is already a module:
`corner-and-kettle/js/save.js`, 371 lines, on top of the shared
`assets/js/gvb-save.js`, key `cornerKettleSave_v1`, with a `repair` pass on
every load. It was split out of the HTML for exactly one reason — so a Node
test could import it. That reason has not yet been applied to anything else.

## The architecture that is there

**Phases 1 and 4 changed this; `js/README.md` is the map now.** After Phase 1
the tables were `js/content.js` (174 lines, verbatim),
the simulation is `js/sim.js` (843 lines: `makeRng`, `freshState`, `newCup`,
`createSim`), and the page's module script is 1,223 lines of rendering,
station buttons, chalkboard, `doUnlock()`, sound and save wiring. The page
builds one sim with `Math.random`, calls `sim.advance(dt)` from
`requestAnimationFrame`, and draws what `notify()` tells it to. The line numbers
below describe the file as it was when this plan was written and are kept for
the reasoning, not the addresses: what they say about *which* code was tangled
with what is still the map Phase 4 works from.

The single file, by its own `/* ---------- */` section comments: **24–503** the
stylesheet (seven vendored woff2 faces, a hand-written palette, nine layout
sections, no framework); **505–562** the markup, fifty-eight lines, because
everything else is built as HTML strings at runtime; **563–2540** one
`<script type="module">` — 1,978 lines, two imports, no other seams.

Inside that script, in order:

- **577–897, the content tables** (`RECIPES`, `FOODS`, `PHASES`,
  `BARISTA_TIERS`, the three shop-upgrade tables, `DAILY_MODIFIERS`,
  `RANDOM_EVENTS`, `STARTING_UNLOCKS` and the rest). Genuinely data-not-code
  and the file's best habit: a new recipe is one row. Interleaved with them,
  though, are the tuning functions that read `state` directly —
  `spawnFactor()`/`patienceFactor()` at 650/655, `shopTipMult()`,
  `shopSpawnFactorMult()`, `mistakeReduceFactor()` — so the tables cannot be
  imported without importing the live state object too.
- **898–917, the save wiring.** `CATALOG` is built *from* the tables above
  rather than written out again, so the ids `repairSave()` accepts cannot drift
  from the ids the game renders. The pattern the rest of the file should have
  copied and did not.
- **918–1015, utilities, WebAudio and the pixel sprite.** `beep()` synthesizes
  every sound; there is not one audio file in the project.
- **1016–1185, order generation,** where `getOrderRequirements()` (1138)
  returns the ordered `{label, check(slot)}` list that is simultaneously the
  ticket checklist, the barista's work queue and the scoring function. One
  source of "what does this order need" is why the three subsystems agree.
- **1186–1398, rendering.** `cupSvg()` draws the cup from the cup object;
  `renderQueue()`/`renderSlots()` rebuild their DOM as strings.
  `cupMatchesEnough()` (1392), four lines, is the Serve button's entire gate.
- **1399–1651, the stations.** `STATION_TAB_DEFS` is seven rows, each with a
  `needsWork(slot)` predicate driving the "still needed" dot — duplicating, in
  different words, the check inside `getOrderRequirements()`.
- **1652–1793, accept / release / serve.** `serveSlot()` (1689) is the economy
  in one 90-line function: accuracy ratio, `earned = price * (0.35 +
  0.65*ratio)`, tips, combo, regular bonus, daily modifier, critic and birthday
  bonuses, reputation, day stats, toast, sound. Money, morale and messaging all
  leave through one door.
- **1794–1911, the baristas.** `autoAssistStep()` performs one missing step per
  tick in ticket order, `baristaFumble()` breaks exactly one field,
  `orderIsComplete()` (1858) is the strict check, and `runBaristaTick()` claims
  the unclaimed slot with the least patience left and hands the finished cup to
  a human instead of serving it.
- **1912–2301, the chalkboard and the shop economy.** `renderChalkboard()`
  builds ~175 lines of HTML string per render; `doUnlock()` is 145 lines with
  one `if` per purchase type.
- **2302–2540, the day, the save, the master render, boot, and
  `window.__CK_DEBUG__`** — the hook the browser suite drives the game through.

The load-bearing habits, and where they stop. **Data-not-code holds for content
and fails for tuning:** recipes and upgrades are rows; spawn rate, patience,
tips, fumble chance and fatigue are functions that close over `state`. **One
requirements function, three consumers** — but `STATION_TAB_DEFS`' `needsWork`
and `autoAssistStep()` re-derive the same facts by hand, which is where a new
recipe field goes silently unchecked. **Pure module plus suite exists exactly
once:** `js/save.js` has 166 assertions across ten sections, section 10 written
for locked decision #34; nothing else is importable, so nothing else has a Node
test. **`renderAll()` is the only update path, and it writes to disk** — queue,
slots, seven stations and the whole chalkboard, then a synchronous
`JSON.stringify` and `localStorage.setItem`, called from every station click,
every serve and every barista step. Three senior baristas at 1.8s intervals is
roughly two full re-renders and two storage writes a second, all shift.
`gvb-save.js` ships an `autosave(getState, ms)` helper for exactly this, and
this project does not use it.

## Conventions a new builder must know

- **No build step, ever, and zero offsite requests.** Static files served by
  GitHub Pages from the repo root; plain ES modules, no bundler, no
  transpiler, no runtime npm dependency. Anything you add must run by being
  pushed. **Each project vendors its own copy** (locked decision #17): the
  seven faces under `corner-and-kettle/fonts/` are this project's own, not
  shared, and that is correct.
- **Never change the storage key** (locked decision #36). It is
  `cornerKettleSave_v1` and it stays that, whatever the schema does.
- **`migrate` is for version drift; `repair` is for every load** (locked
  decision #37). Save changes stay additive, get their assertions in
  `smoke-save.mjs`, and `repairSave()` unions loaded unlocks with
  `STARTING_UNLOCKS` so a save that lost `drip` cannot leave the order
  generator picking from an empty pool.
- **Build the catalog from the tables, never beside them.** `CATALOG` is
  derived from `RECIPES`/`FOODS`/`SYRUPS`/`TOPPINGS`/`MILKS` in the page, so
  the ids `repair` accepts cannot drift from the ids the game renders. New
  content joins that derivation or it is quietly rejected on load.
- **A check that only prints is a check that gets ignored** (locked decision
  #13). Both suites exit non-zero on any failure; a balance harness has to
  declare a band and fail outside it, the way
  `Projects/absalom-inheritance/test/balance.mjs` does with `BAND`.
- **Verify a guard-rail by reintroducing the bug it guards** (locked decision
  #34). `smoke-save.mjs`'s section 10 asserts every `repairSave` rail twice —
  once as the repaired value, once as the arithmetic that goes wrong without
  it. New rails join that section or they are not verified.
- **Assert against the DOM for anything that just happened, and against the
  save only for what a reload has to survive** (locked decision #39).
- **In `drive-save.mjs`, never write a bare `page.waitForFunction(fn, null,
  opts)`** — Playwright's shape, which puppeteer-core reads as an options
  object and throws on `.polling` (locked decision #52). Use
  `waitFor`/`wait`/`textContent` from `Tools/board-check/drive.mjs`, already
  imported there. Round 3 fixed nine instances, not the eight a single-line
  grep found.
- **A timing assertion that fails under this environment's software-rendered
  Chromium is inconclusive, not confirmed** (locked decision #53) — and every
  number this project has reported came out of a real 136-second shift, which
  is exactly the measurement that environment ruins.
- **The `<head>`'s `gvb:social:start`/`end` block is generated** (locked
  decision #31). Never hand-edit inside the markers; a wrong description is a
  request against `index.html`, which belongs to prompt 22.
- **The URL moved in Phase 4.** The game is `Projects/corner-and-kettle/`, and
  `Projects/coffee_shop_sim.html` is a 49-line stub on the Daredevil precedent
  (`noindex`, `meta refresh`, `rel=canonical`, locked decision #46). The board
  card is `index.html`'s, edited in the same PR as the move now that the
  shared-file request queue is retired (#347).
- **The cup and the plates are a sprite sheet** (#808 to #810).
  `tools/blender/cups.py` draws every layer `cupLayers` stacks (the glass in
  two halves, the liquid at two levels, ice, foam, each topping, the straw) and
  one plate per `FOODS` entry into `assets/sprites/cups.png`, its atlas
  `assets/sprites/cups.js` (`export const CUP_SHEET`), which `js/draw.js`
  imports. Rerun it from this folder with
  `blender -b --factory-startup -t 4 -P tools/blender/cups.py`, then
  `node tools/blender/validate.mjs`; a second run is byte-identical. A new food
  in `FOODS` or a new topping fails the validator and smoke-sim section 16
  until it has a frame (and an entry in `TOPPING_FRAMES`, in both `draw.js` and
  `spec.mjs`). A new milk, syrup or base needs nothing: the liquid is one grey
  frame tinted to `liquidColor(cup)`.
- **Windows is the dev machine** (v7 §7): absolute `import()` paths go through
  `pathToFileURL`, as both suites already do. **The invocations that work,
  from the repo root:**
  `node Projects/corner-and-kettle/test/smoke-sim.mjs` → 591 passed, 0 failed;
  `node Projects/corner-and-kettle/test/smoke-save.mjs` → 230 passed, 0 failed;
  `node Projects/corner-and-kettle/test/balance.mjs` → BALANCE OK, about 22 s;
  `node Projects/corner-and-kettle/test/drive-save.mjs` → 197 checks, 0 failed;
  `node assets/js/gvb-save.test.mjs` → 50 passed, when you touch the save
  layer. `npm run games` does not cover this game.

## Questions for Devon

**Answered by the Phase 3 session, locked decision #341: the cue.** The
question and its reasoning are kept below as they were asked.

**Should the Serve button require full completion, now that baristas — not the
player — are the main path to a finished cup?** The gate is
`cupMatchesEnough()` at line 1392: four lines, which check that a base exists
and, if the recipe needs milk, that some milk is poured. Not the right milk,
not the syrup, not the toppings, not the shot count. Round 3 measured both
behaviours on otherwise identical days:

| | offered | served | net | avg accuracy | reputation |
| --- | --- | --- | --- | --- | --- |
| patient (waits for `orderIsComplete()`) | 41 | 41 | $309 | 100% | 50 → 66.4 |
| eager (clicks the instant `disabled` comes off) | 43 | 43 | $77 | 46% | 50 → 19.2 |

Three answers are all real: tighten the gate to `orderIsComplete()`; keep it
loose and put a cue on the button ("still missing: syrup, whip"); or leave it
exactly as it is, because the accuracy and reputation hits already are the
consequence.

**The recommendation, for what it is worth, is the cue.** `serveSlot()` already
prices partial credit deliberately — `earned = recipe.price * (0.35 + 0.65 *
ratio)` — so serving a wrong cup for 35% of the price is a designed mechanic,
not an oversight, and a hard gate would delete the one lever a player has when
four customers are about to walk. What is actually broken is that the tradeoff
is invisible at the moment of the click: the ticket shows what is missing, the
button does not care, and round 2's hand-off change put that button in front of
every order in the game instead of only hand-built ones. Phase 3 below builds
the cue and is written so it can be swapped for the hard gate in one commit if
that is the answer instead.

**Difficulty presets, asked 2026-10-07 (TG-29); Devon answered all four the
same evening (words after each question) and they were built to his answers
on 2026-10-10 (#947): see "Difficulty presets" under "What this leaves for a
later arc".** The later-arc
line wants "the Morning Rush without the reputation stakes" and says
`spawnFactor()` and `patienceFactor()` are the only two dials that matter.
Those two move how fast the door opens and how long a customer waits; neither
is reputation. Nothing was built then, because each of these changes what the
game is:

1. How many presets, and what are they called? Two (today's game and a gentler
   one), or three with a harder one? **Devon: "two".** The names were not
   given; the session picked Busy Corner and Quiet Corner.
2. Does a gentler preset touch reputation at all (a walk-out or a wrong cup
   costing less, or nothing), or only the two dials? The line's own words ask
   for the first and name the second. **Devon: "door and patience".**
3. Does a preset change pay, tips or the beans a reopening earns? If it does
   not, the gentler shop is simply the richer one, and the loop sweep's bands
   stop describing it. **Devon: "no, as you suggest".**
4. Is it chosen once per shop (at New Game and at a reopening) or switchable
   mid-run from the Menu Board? Mid-run makes it a pause button for the rush.
   **Devon: "mid run changeable".**

What was settled without him, and is how it was built: the default is exactly
today's game, the choice is one field in the save through `repair` with an old
save loading as the default, and no storage key changed (#36).

## The standing backlog

Open and unclaimed. Add here rather than starting a new list.

**Measurement**
- ~~No seeded RNG in the page; `Math.random()` is called directly in eight places,
  so no two runs are comparable. Three uncoupled clocks.~~ Phase 1: one rng,
  one clock, `Math.random()` in the page zero times. `runProgress()` still runs
  a station's progress bar on `performance.now()`, which is a bar and not the
  game.
- ~~Round 1's `offered 41 · served 45 · net $2,353 · 99% accuracy` is
  unreproducible and internally inconsistent, and is still what every later
  round compares against. Round 3's day-10 and day-20 numbers exist only in its
  notes, from scripts that were not committed.~~ Phase 2: `test/balance.mjs`
  is the comparison now (#340).
- ~~Barista fumble chance (16% junior, 4% senior, ×0.7 trained, ×0.7 grinder) was
  judged fine analytically and never swept.~~ Phase 2 swept it: measured under
  promised everywhere, because a plain drip cannot be fumbled.

**The file**
- ~~1,978 lines in one `<script type="module">`; only the save schema is
  importable, so only the save schema has a Node test.~~ Phase 1: 1,223, and
  the sim has `smoke-sim.mjs`. Phase 4: no script left in the page; eight
  modules.
- ~~`STATION_TAB_DEFS`' `needsWork` (page) and `autoAssistStep()` (sim) re-derive
  what `getOrderRequirements()` knows — a new recipe field must be added in
  three places.~~ Phase 3: every ticket line carries its `station` and its
  `apply()`, and the dot, the button and the barista all read them (#342).
- ~~`doUnlock()` is 145 lines of `if (type === ...)`, and every branch that fails
  its affordability test falls through to `toast('Unlocked!')`: buying what you
  cannot afford says you bought it.~~ Phase 4: `PURCHASES` in `sim.js`, and a
  refusal says why (#344). ~~Training costs `300` as a bare literal in two
  places~~ (`BARISTA_TRAIN_COST` since Phase 1).
- ~~`renderAll()` writes the save synchronously on every call, barista steps
  included.~~ Phase 4: a 4 s dirty timer and immediate saves where it matters
  (#346).
- No `README.md`. ~~No `js/README.md`~~ (Phase 4). ~~`test/README.md` is
  stale~~ (current as of Phase 4).
- ~~Dead or half-wired: `state.spawnTimer` is never read;
  `spawnReplacementIfNeeded()` has an empty body; `cup._blendIce` is set by the
  blend station's "Add ice" button and read by nothing.~~ All three removed in
  Phase 1 (#331 for the button).

**Staff** — closed by Phase 5 (#348). The wage bug is fixed
(`sim.wagesDue()`), `skill: {bar, kitchen, register}` replaced `trained`/
`spec`, and morale gives fatigue a memory across days.

**Customers and prestige** — closed by Phase 6 (#349). Regulars are a record
now (`visits`, `satisfaction`, `tolerance`, `stopped`); `prestige()` keeps the
person and re-rolls the order, instead of clearing the whole list.

**Elsewhere**
- `npm run games` does not cover this game, though
  `Tools/board-check/games.mjs` already carries a `'corner-and-kettle'` entry
  at line 211 with a working `open()`. It is `play-games.mjs` that has no
  section, and that is prompt 22's file.
- Keyboard: digits 1–7 switch station tabs and `S` serves the focused station.
  Picks inside a station have no shortcuts and would need a per-tab legend,
  because the contents change per tab.

## Arc one — the instruments

Three rounds of sessions have produced one design question and no way to answer
it. Arc one builds for the person who has to decide whether a change made the
game better: a shop that can be run ten thousand times in Node with a seed, a
harness that prints what happened and fails the build when it drifts, the Serve
gate resolved with those numbers behind it, and a file split so that any of it
is possible.

Phases are **ranked by impact, and the order is the recommendation** — and here
it is also a dependency chain: the harness needs the sim importable, and the
Serve gate wants the harness. The model convention for this project: most
phases run on **Claude Opus 5**, and **Claude Fable 5.1** is named only where a
wrong answer would be silent — lifting a live simulation out of a DOM, a
measurement harness whose whole value is that its numbers are true, and a model
layer that feeds order composition. Every phase names its model. A phase is
*finished* only when its branch has become a pull request, that pull request
has merged to main with CI green, and its closing report names the **next open
phase's number and its named model**, so whoever runs the arc never has to open
this file to know which session to start.

## Phase 1 — The sim without the page

**Shipped 2026-09-13, PR #263, on Claude Fable 5.1.** The full record is
`HISTORY.md`, "Corner & Kettle, arc one", decisions #331 to #335.

- [x] **`js/content.js`.** The tables, moved verbatim, plus the sprite palette
  and `BARISTA_TRAIN_COST`. Nothing in it reads `state`, and `smoke-sim.mjs`
  checks that it never does.
- [x] **`js/sim.js`, pure, no DOM.** `createSim({content, rng, state, notify})`
  owns everything the row listed, and `scoreServe(slot)` returns `{base, tip,
  eventBonus, earned, ratio, happy, repDelta, comboBonus, regularBonus,
  shieldUsed, title}`. Also `acceptCustomer`, `releaseSlot`, `discardCup` and
  `prestige`, which were pure state and had no reason to stay.
- [x] **One clock, injected.** `sim.advance(dtMs)` pays out in `STEP_MS` steps
  with the patience tick and the served-cup clear folded in (#332, #334). The
  page calls it from rAF; the harness calls it with whatever it likes.
- [x] **One RNG, injected.** `makeRng(seed)`; the page passes `Math.random`.
  The eight direct calls are zero. Sprite colours come off the same rng (#335).
- [x] **The page becomes a caller.** `serveSlot()` keeps the toast and the
  sound; `spawnTimer` and `spawnReplacementIfNeeded()` are gone; the blend
  station's dead Add Ice button is removed (#331). The sim speaks through
  `notify()` and the page coalesces redraws to one per frame (#333).
- [x] **`test/smoke-sim.mjs`,** 114 assertions in ten sections, nine breaks on
  purpose. A one-line autopilot plays a whole day twice on one seed and gets
  the same shop; Phase 2 starts from it.
- [x] **`drive-save.mjs` unchanged and still 90/0.** Before and after, same
  environment.

*Left for later, on purpose:* `doUnlock()` and the chalkboard are still in the
page (Phase 4). `runProgress()` still times a station's progress bar on
`performance.now()`; it is a bar, not the game, and the sim does not wait on it.

## Phase 2 — `test/balance.mjs`

**Shipped 2026-09-13, on Claude Fable 5.1.** The full record is `HISTORY.md`,
"Corner & Kettle, arc one", Phase 2, decisions #336 to #340.

- [x] **`test/autopilot.mjs`.** *patient*, *eager* and *shopper* (a stated
  priority list, `DEFAULT_PRIORITY`), one pair of hands every `HAND_MS`,
  accepting in patience order. `purchase()` mirrors `doUnlock()` until Phase 4
  moves it into the sim (#339).
- [x] **`test/balance.mjs [runs]`.** 100 seeds × 30 days × three players by
  default, per day and per prestige level, `--verbose` for twelve-run detail,
  about 22 seconds. In `corner-kettle-ci.yml`.
- [x] **A declared band that fails the build.** `BAND` on two batches, the run
  and a stress day (#336), every measured value in its comment.
- [x] **Re-measured the table nobody can reproduce.** Day 10 / prestige 0:
  42.8 offered, 42.4 served, $2,126 net, 100%; day 20 / prestige 1: 46.0,
  45.9, $2,330, 100%. Round 3's counts (41/41, 46/46) are close and its dollars
  ($309, $452) are not a day's takings: 41 cups at the cheapest $30 drink is
  $1,230 before tips. Round 1's $2,353 assumed a fully-upgraded shop and is not
  this measurement either (#340).
- [x] **The two sweeps.** Fumbles measure under the promised rate at every
  setting (junior 13.4% against 16.0%, senior 3.3% against 4.0%) because a
  plain drip or americano has nothing to fumble and `baristaFumble()` returns
  false. The prestige floors never make a day unservable: level 5, the bottom
  of both, serves 96.2% of 79.9 offered on day 30, and levels 5 and 6 are the
  same day.
- [x] **Guard-rail verified by breaking it.** The patience floor halved trips
  the stress rail (0.796 against a floor of 0.82) and nothing else, which is
  the finding: on an ordinary day patience does nothing (#336). Two more
  breaks for the other rails.

*Found on the way:* nobody walks in this game, and patience ticks only in the
queue (#338); the queue cap throttles "offered" (#336).

## Phase 3 — The Serve gate, decided

**Shipped 2026-09-12, on Claude Opus 5, batched with Phase 4.** The full
record is `HISTORY.md`, "Corner & Kettle, arc one", Phase 3, decisions #341 to
#343. Q2 was answered by the session: **the cue** (#341).

- [x] **The cue.** A short cup reads `Serve 3/5`, dark amber with a gold inset,
  and its `aria-label`/`title` names every missing line off
  `getOrderRequirements()`. A cup with nothing in it is disabled and says what
  it needs first. `serveReadiness(slot)` in the sim is the one call.
- [x] **One predicate.** Every ticket line carries `station` and `apply()`; the
  tab dots are `stationsNeedingWork(slot)`, `autoAssistStep()` is the first
  unmet line's `apply()`, and the page's seven `needsWork` predicates are gone
  (#342).
- [x] **Numbers in the notes.** Patient $1,927 / 1.000 before and after (it is
  the hard gate's number); eager $1,281 / 0.590 → $1,457 / 0.719, the whole
  move being the food gate, since a script does not read a label.
- [x] **A `drive-save.mjs` beat,** plus two more: S on an empty cup, and a Frappe
  built by hand. 90 → 99.

*Found on the way:* the S key served past the disabled button; an empty plate
was servable for 40%; and a Frappe could never be completed by hand (#343), all
three fixed.

## Phase 4 — The page becomes a view

**Shipped 2026-09-12, on Claude Opus 5, in the same session as Phase 3.** A 2+
row that finished in one increment. The full record is `HISTORY.md`, "Corner &
Kettle, arc one", Phase 4, decisions #344 to #347.

- [x] **`Projects/corner-and-kettle/index.html`,** the markup and the
  stylesheet moved byte for byte (font URLs made relative), and one
  `<script type="module" src="./js/ui.js">`.
- [x] **`js/ui.js`, `js/stations.js`, `js/chalkboard.js`,** plus two leaves the
  split wanted, `js/draw.js` (sprite, cup, ticket, labels) and `js/sound.js`.
  None owns a rule, and `smoke-sim.mjs` section 10 fails if one writes money,
  a cup, a plate, an unlock, an upgrade, a promotion or training. `doUnlock()`
  is `PURCHASES` in `sim.js`, a row per kind with `cost`, `refuse` and `apply`;
  a refusal says why, and the chalkboard's `disabled` reads the same `canBuy()`
  (#344). The station buttons went the same way, `CUP_ACTIONS` (#345), which
  is how the Frappe fix got a Node test.
- [x] **`Projects/coffee_shop_sim.html` is the stub:** `noindex`, `meta
  refresh`, `rel=canonical`, the generated social block verbatim, and a comment
  saying what used to be here.
- [x] **The board, edited rather than asked** (#347). The request queue this
  line was written for is retired; `index.html`'s card, `landing.html`'s row
  and `games.mjs`'s `url` point at `Projects/corner-and-kettle/` in the same
  PR, and `social:check` reads the new page's block as current.
- [x] **`js/README.md`,** the module map, the import graph, and why
  `stations.js` and `chalkboard.js` import nothing.
- [x] **Throttle the save.** `renderAll()` marks it dirty; a 4 s timer writes it;
  serve, purchase, shift end and start, presets, mute, import and New Game write
  at once. Not `gvb-save.js`'s `autosave()`, whose flush on `pagehide` wrote a
  thrown-away shop back over a wipe and turned six browser checks red (#346).
  Measured in Chromium, three senior baristas and four busy stations for 15 s:
  13 writes before, 3 after.
- [x] **Both suites green at their existing counts.** `drive-save.mjs` 99/0
  with `PAGE` repointed and section 2 reading the new `index.html`, the one
  other line that named the old file. `balance.mjs` identical to the digit,
  with the autopilot's purchase mirror deleted (#339).

## Arc two — the shop as a business

Arc one hands over instruments; arc two spends them on what the game is short
of, which is a reason to still be playing on day 20. Today the only arc is a
chalkboard that empties, and the prestige button that resets it returns +5%
income and a harder day. The staff are two tiers and a boolean, the regulars
are a name and a standing order, and the reputation number gates one $5,000
purchase and is otherwise decoration. Each phase below turns one of those into
a system with a decision in it — and every one is a balance change, which is
why they come after `balance.mjs` and not before.

Same terms as arc one: **ranked by impact, and the order is the
recommendation**; most phases on **Claude Opus 5**, **Claude Fable 5.1** only
where a silent wrong answer is possible; a phase is finished when its PR has
merged with CI green and its closing report names the next phase and its model.
Every phase that touches the save appends to it — the key never changes (locked
decision #36), and `repairSave()` gets the new rails with their section-10
assertions (locked decision #34).

## Phase 5 — Staff who have a week

**Shipped 2026-09-13, on Claude Opus 5, batched with Phase 6 (Devon asked for
ranks 1 and 2 together). Decision #348.** You can no longer give Pip the day
off and still pay her.

`endShift()` used to sum `BARISTA_TIERS[b.level].wage` over every barista with
no `working` filter, and so did the chalkboard's "wages due" line. That was the
smallest symptom of a bigger gap: three hires, two tiers, one boolean and a
bar/kitchen switch was not a staff system, it was a speed upgrade with names.

- [x] **Fixed the wage bug first.** `sim.wagesDue()` is the one rule both
  `endShift()` and the chalkboard's preview read now, so they cannot drift
  apart; `smoke-sim.mjs` section 8 asserts a barista given the day off draws
  no wage, verified by reintroducing the unfiltered sum and watching it fail
  (#34).
- [x] **Per-station skill.** `skill: {bar, kitchen, register}` (0 or 1 today,
  kept as small integers so a level 2 has somewhere to go) raises speed
  (`SKILL_SPEED_MULT`) and cuts mistakes (`SKILL_MISTAKE_MULT`) on the matching
  group; `register` cuts across both. `effectiveSpec()` reads bar-only or
  kitchen-only training as a specialist, both or neither as a generalist, so
  the old `spec` switch is a consequence now, not a separate choice.
- [x] **Training costs a shift, not money.** `sim.purchase('train', id,
  group)` is free and sets `barista.training`; the whole shift runs at
  `TRAINING_SPEED_MULT`/`TRAINING_MISTAKE_MULT`, and `endShift()` resolves it
  into `skill[group] = 1` for whoever worked that day. `content.js`'s
  `TRAINING` table names each group; there is no bare literal.
- [x] **Morale.** Neutral at `MORALE_START` (70) — a fresh hire moves exactly
  like the old, morale-less barista did. It falls `MORALE_WORK_DROP` per day
  worked, rises `MORALE_OFF_GAIN` on a day off or `MORALE_RAISE_GAIN` on a
  raise (`raiseBarista`, priced by tier), and both `moraleSpeedMult()` and
  `moraleMistakeMult()` read it — wages are a lever with a downside now.
- [x] **A week view in the chalkboard:** a table per barista — tier, which
  groups are trained (and which is mid-training), morale, tomorrow's schedule
  (`working` holds until toggled, so it already answers "tomorrow"), and wage.
- [x] **`balance.mjs` bands for the staff economy:** `staffSweep()` plays one
  senior, three juniors and a trained specialist pair for 20 days straight (no
  reopen — `prestige()` clears every barista, which would erase the very thing
  being compared) and reports day 10 and day 20; `hireValueCheck()` bands "a
  hire is worth more than its wage by day 3" with hands parked (fumbleSweep's
  own convention), so the barista's own contribution is what's measured.

*What actually shipped, past the checklist:* `effectiveSpec()`, `skill`,
`morale` and `training` are exported off `createSim()` for testing.
`baristaIntervalMs(barista, group)` replaced the inline interval math in
`step()`'s barista loop — claiming a slot (`ensureBaristaClaim`) is now
separate from ticking it, so the clock can know which group's step is next
before deciding whether enough time has passed. `specBarista` is gone from
`PURCHASE_TYPES`; `train` and `raiseBarista` replaced it and `trainBarista`.
Save schema: `barista.spec`/`.trained` are replaced by `.skill`/`.morale`/
`.training`; `repairBarista()` migrates a legacy `trained: true` to both group
skills (the closest single mapping to what "trained" used to buy everywhere)
and does not migrate a legacy `spec` alone, since it carried no competence
bonus before — a specialisation preference is lost on an old save, not a
capability. `smoke-sim.mjs` 175 → 220, two new sections (13, 14 — the second
is Phase 6's); `smoke-save.mjs` 183/0; `drive-save.mjs` 90 → 100, two beats
fixed after the real-Chromium run caught what the Node suites could not (a
regular record's coin-flip visit count, and a legacy `food:true` regular
reading through the new `.order` wrapper). Also fixed on the way: a
Windows-CRLF-only bug in `smoke-sim.mjs` section 10's own source-scanning
regex, found because `git diff --stat` after an accidental `git checkout --`
mid-session showed it was pre-existing on `main`, not something this phase
broke.

## Phase 6 — Customers who remember

**Shipped 2026-09-13, on Claude Opus 5 (the wishlist named Claude Fable 5.1;
Devon's "ranks 1 and 2 together" folded it into the same Opus 5 session as
Phase 5). Decision #349.** Eight regulars used to have a favourite drink and
no memory of ever having been here.

`state.regulars` used to map a name straight to a standing order. It survived
days, prestige cleared it, and it held nothing else: no visit count, no record
of the morning you served them the wrong milk, no reason for the shop's
reputation to change who walks in. This phase made the queue a consequence of
how the shop has been run.

- [x] **A regular is a record, not a drink:** `{order, visits, lastDay,
  satisfaction, tolerance, stopped}`. Satisfaction moves
  `REGULAR_SATISFACTION_SERVE_GOOD`/`_BAD` off `happy` in `scoreServe()`;
  tolerance moves `REGULAR_TOLERANCE_STEP` the same way and multiplies their
  own `patienceMax`. Served badly `REGULAR_STOP_MIN_VISITS` times at or below
  `REGULAR_STOP_THRESHOLD`, they stop coming (`stopped: true`, excluded from
  `activeRegularNames()` but kept for the record); served well at or above
  `REGULAR_FRIEND_THRESHOLD`, a `REGULAR_FRIEND_CHANCE` roll mints a fresh
  regular off the day-one menu.
- [x] **Word of mouth.** `wordOfMouthSignal()` blends reputation and average
  regular satisfaction into one number in [-1, 1]; `wordOfMouthSpawnMult()`
  (the door) and `wordOfMouthRegularMult()` (the regular-chance roll) both
  read it, clamped to `[WORD_OF_MOUTH_MIN, WORD_OF_MOUTH_MAX]` — the one
  number that must not run away. `smoke-sim.mjs` section 14 pins a maximally
  good shop's regular multiplier at the ceiling and verifies the clamp by
  removing it and watching the number diverge to 1.5 (#34); `balance.mjs`'s
  `wordOfMouthSweep()` is the plain-language version, a good shop outdrawing a
  bad one.
- [x] **Order histories feed composition.** `state.salesHistory` (capped at
  `HISTORY_WINDOW`, written by `scoreServe()`) and `weightedPick()` nudge
  `generateOrderContent()`'s food and recipe picks toward whatever has
  recently sold, floor weight 1 so nothing unlocked is ever starved.
- [x] **Regulars survive prestige, their orders do not.** `prestige()` keeps
  every non-stopped regular's name, visit count and tolerance, re-rolls their
  order off the just-reset day-one menu, and resets satisfaction to the
  neutral start — the relationship itself is starting over.
- [x] **Said it in the UI:** the queue card shows a mood emoji
  (`regularMoodEmoji()` in `draw.js`) and visit count for a regular; the
  day-end modal lists new and lost regulars by name.
- [x] **`balance.mjs` bands,** and the guard-rail verified by breaking it
  (#34): see word of mouth above. A literal queue-occupancy sweep (sampling
  `state.queue.length`) turned out insensitive either way hands were parked —
  saturated almost immediately with hands off, near-empty with hands on — so
  the sweep measures `offered` per day instead, which is what
  `shopSpawnFactorMult()` actually moves.

*What actually shipped, past the checklist:* a save from before this phase
stored a regular's order content directly where `.order` is now, with no
wrapper — `repairRegularRecord()` reads `rec.order || rec`, so that old shape
still loads, wrapped with a fresh visit count. `activeRegularNames()` and
`wordOfMouthSignal()`/`wordOfMouthSpawnMult()`/`wordOfMouthRegularMult()` are
exported off `createSim()` for testing. Save schema: `regulars[name]` gained
`visits`, `lastDay`, `satisfaction`, `tolerance`, `stopped`, all clamped in
`repairRegularRecord()`.

*Leans on (both phases):* `js/sim.js`'s barista tick and order generation,
`js/save.js`'s barista and regular repair, `js/content.js`'s new tables and
constants, `js/chalkboard.js`'s Staff section, `js/draw.js`'s
`regularMoodEmoji()`, `js/ui.js`'s queue card and day-end modal.

## Phase 7 — A reopening worth doing — SHIPPED (2026-09-13, #360 to #366)

**Prestige takes your whole shop and returns five percent.** It returns rather
more than that now, and the ledger says what the trade is before you take it.

- [x] **A permanent unlock currency.** Beans, `state.meta.beans`, earned at
  every reopening from the two facts a run ends with: one per two days
  survived and one per twenty reputation at close. A day-12 close at
  reputation 70 pays 8. `META_UPGRADES` is the tree they buy — Mocha and Cold
  Brew on the menu for good, a third counter, a barista already hired, and two
  10%-off-the-board tiers. Bought once, owned in every run after, including
  the one it was bought in.
- [x] **A menu that grows across runs.** Four recipes past the fifteen, gated
  on prestige level and never on money: Cortado at 1, Espresso Tonic at 2,
  Iced Matcha Latte at 3, Vanilla Bean Frappe at 4. Every one buildable out of
  the day-one milks and syrups, and every one a requirement list the menu did
  not already have. `run netPerDay` moved $2,430 → $2,486 on the strength of
  it, and `stress patienceAtServe` 0.905 → 0.846, because a level-5 shop sells
  harder drinks.
- [x] **Shop layouts.** `SHOP_LAYOUTS`: The Corner Shop (day one, unchanged),
  The Kiosk at 1 (+2 in the queue), The Roastery at 2 (three stations and the
  Dual-Boiler installed), The Grand Café at 4 (both). Chosen at the reopening;
  content only, no new mechanic. **The queue bonus turned out to be a trade,
  not an upgrade** (#366): at level 5 a cap of 7 leaves 8.2 in line against
  6.1 and serves 64.6 against 65.3, because patience drains in the line and
  one pair of hands cannot work a longer one.
- [x] **Tell the player what they are trading.** `sim.reopenPreview()` returns
  kept, earned and lost as three lists with the actual numbers in them — the
  till, the day, the upgrade count, the staff, the recipes money bought, the
  loyalty tier, the shields, the reputation — and `#reopenOverlay` renders
  them with the layout choices. The `window.confirm` it replaced said "most
  upgrades" and named nothing.
- [x] **`balance.mjs` across the loop.** `loopSweep()` plays the same twelve
  seeds three ways — never reopening, reopening and wasting the beans,
  reopening and spending them well — and `BAND.loop` holds both edges at 1.0.
  Measured 1.069 and 1.066 over 60 days with one reopening, paying back on
  day 35 to 37.

**What the sweep found, and the band says out loud.** A reopening costs the
whole till and the whole shop at once and repays it through the level's
`spawnFactor()` floor, which is a rate: the payback is about 25 days. Two
reopenings inside 30 days never repay — 0.85 of never reopening, which is the
game this phase was written against. And **the Legacy tree is measurably
indistinguishable from wasting the beans** at one pair of hands (1.069 against
1.066): the shopper's income is set by how many customers the door lets in,
which is the level's, and an unlock worth a few hundred dollars cannot be heard
against a $176,000 run. The tree changes the first shift after a reopening;
this horizon averages that away. Not banded, per #147.

*Leaned on:* `doPrestige()` → `prestige(layoutId)`, `content.js`, Phase 2's
per-prestige reporting. *Save:* additive — `meta: {beans, unlocks}` and
`layoutId`, outside every field a reopening resets, repaired and clamped.

## Phase 8 — Both hands on the keys — SHIPPED (2026-09-13, #367 to #370)

**Digits switched tabs and `S` served; everything inside a tab needed the
mouse.** It does not now, and nothing about the map is written down twice.

- [x] **Per-tab key map,** read off `#stationsAll .actionbtn` in DOM order
  after the block renders, rather than written out a second time. Ten letters,
  `q` through `p`; `data-nokey` opts a control out and the six preset deleters
  carry it, so six presets plus Save Current all keep a key (#368). A disabled
  control keeps its key and is dimmed rather than skipped, because skipping is
  what makes the map shift under a hand that is already moving (#369).
- [x] **A legend that is always visible,** directly under the station tabs and
  above the buttons it names. It prints the array `bindKeys()` just returned,
  so legend and binding are one pass over one list. An unlock can still move a
  binding — buy Peppermint before Mocha and Mocha takes `e` when it lands —
  but never silently.
- [x] **`aria-keyshortcuts` on every bound control,** plus the key in each
  button's `title`.
- [x] **`[` and `]` move `state.focusedSlot`,** wrapping, so the last station
  is one press from the first (#370).
- [x] **`drive-save.mjs` section 12b:** a full latte built and served with the
  keyboard alone, the legend checked against the buttons on three tabs, the
  focus ring in the DOM following `[` and `]`, an unlocked syrup arriving
  already bound, and the widest tab the game can build. 135 → 156 checks.

**What `pressKey` does and does not do.** It clicks the button. The progress
bar, the sound, the toast and the refusal to fire while `disabled` are all the
click's, and none of them is restated — a `btn.disabled` check there is
unreachable, since `.click()` on a disabled button dispatches nothing (#369).

*Leaned on:* `STATION_TAB_DEFS`, `stationBlockHtml()`. *Save:* none.

## Phase 9 — Join `npm run games` — SHIPPED (2026-09-13, #371 to #373)

**The registry entry existed since Phase 4 and nothing read it.** It does now.

- [x] **The section is in `play-games.mjs`, not in a request** (#371). The
  wishlist said to write it into the notes' Shared-file requests well enough to
  apply blind, because a shared file belonged to one session then; the root
  `CLAUDE.md` retired that queue, and a shared-file edit goes in the same PR as
  the project change. So it shipped tested rather than described.
- [x] **Sixteen beats, none of them `drive-save.mjs`'s.** The cup `open()`
  pulled, read off the Base station's own hint; Phase 8's `2` switching tabs
  with the legend matching the buttons; an arbitrary ticket finished with
  `autoAssistStep()` and served with a real mouse click; `dayStats` moving by
  one; the shift clock advancing the phase; and a reload resuming the same day
  and till rather than rolling over.
- [x] **Prove it locally first** — the same beats ran green from
  `drive-save.mjs` before the shared section was written.
- [x] **Repoint the registry `url`:** done in Phase 4 (#347). The scheduling
  constraint still holds: `npm run games` opens a real visible window and
  Chrome throttles one that loses focus, so only one suite at a time.

**No port to reserve.** `play-games.mjs` runs every game on 8126, one page at a
time; `drive-save.mjs` keeps 8131.

**Nine failures in the full run are not this game's** (#373). Seven in Golden
Hour, one aborted Integer Foundry run, one in The Fourth Quarter — all of them
reproduce on `main` with this batch stashed, Golden Hour's are the class #53
calls inconclusive under a software-rendered Chromium, and `npm run games` is
outside CI on purpose (#353).

*Leaned on:* `Tools/board-check/games.mjs`, `drive-save.mjs`. *Save:* none.

## What this leaves for a later arc

- **Touch.** The suite checks that 375×812 renders; nothing checks that a
  queue card and seven station tabs are actually thumb-sized at that width.
- **Sound.** Shipped on 2026-12-19 (AU04, #1104): steam and blend are
  filtered noise, the door has a bell, a sale a coin, the day an ending, and a
  café loop plays under the mute; nobody has heard it. Left: a separate music
  switch, if the one mute turns out to be too blunt. Optional: the three
  customers a shift opens with and the critic and birthday customers an event
  brings come in without the door bell (only `spawnCustomer`'s `arrive`
  rings it). The cup and the plates
  are a Blender sheet now (#808 to #810); the customer is still the 10×14
  sprite pattern, on purpose (#808).
- **A second shop.** `franchise` costs $5,000, says "Second Location," and
  grants +10% income. There is no second location.
- **What the five reshaped recipes left** (#878, 2026-10-05; the five are
  done). Five things; the first two were closed on 2026-10-06 (#913), the
  third and what the second left on 2026-10-07 (#921), the last two are not
  started:
  - *An Americano completed a Ristretto's ticket.* Done: the shot count is
    exact, so no cheaper recipe's finished cup completes a dearer ticket. The
    cost is the one #878 named: a Latte with a second shot pulled by mistake is
    1 of 2 lines until it is dumped, and the Base tab says so. Not judged by a
    person: whether that reads as fair at the counter.
  - *Mocha could be on the menu with no mocha syrup on the shelf.* Done: it is
    not ordered until the syrup is bought, the board's row and the purchase
    toast say what to buy, and a regular whose stored favourite the shelf
    cannot finish re-rolls at the door. "Mocha on the Board" (2 beans) still
    does not include the $35 syrup, in any run, and since #921 its row says
    so ("Mocha syrup is not included: buy it on this board, each run", no
    price in it, because the wholesale unlocks move the price) and buying it
    with the syrup not on the shelf answers in the recipe row's words, at the
    board's price. No price or unlock moved. Read by no person: the row is
    about twice as long and nobody has looked at how it wraps at 375px.
  - *A barista's hands did not check the shelf.* Done (#921): a syrup or
    topping line carries `stocked()`, its `apply()` writes nothing and
    returns false when the button is not on the shelf, a barista's step
    passes over such a line for the next one it can make, and a barista lets
    go of an unfinished cup with nothing left it can make instead of
    standing at it. A cup the player finishes by hand is still handed back on
    the barista's interval, as before: a first draft let go of that at once
    and `balance.mjs` moved on the shopper's rows (reopening edge 1.063 to
    1.066), so the rule was narrowed and the sweep is line for line what it
    was. Seen there in the code, not changed: that hand-back rolls the
    barista's fumble on a cup the player made. Measured on 2026-11-06 (#1031,
    TG-46), below.
    Still unreachable in play (no order names an unbought line since #913),
    so nothing a player does changes. One line is unguarded alone:
    `autoAssistStep`'s `!== false` cannot be broken by itself, because
    `nextStep()` never hands it a line that refuses; with `stocked()`
    removed as well the suite hangs in section 15 instead of failing, which
    is what the comparison is there to stop.
  - *The sweep did not play Cold Brew, Nitro Cold Brew or Affogato.* Measured
    on 2026-11-06 (#1031, TG-46); no price, unlock or recipe moved. Written
    up below with the hand-back, from one full `balance.mjs` run (the new
    tables print after the pace table; the 215 lines before them are
    identical to the run before).
  - *Measured, #1031: the three recipes bought by money.* The shopper, 30
    seeds, 30 days, no reopening, buys the chain in order. FIRST puts it ahead
    of the whole of `DEFAULT_PRIORITY` (every seed bought all three at the
    first close, day 1); LAST puts it behind the whole list (day 5.8, 6.6 and
    7.0). Net a day: control $2,792; Cold Brew first $2,771; + Nitro $2,819;
    + Affogato $2,947; all three last $2,850 (+$59 over control). Per recipe,
    in the variant that ends the chain at it:

    | recipe | price | unlock | lines a serve | $ a line (tips in) | serves a day | earned a day | edge a day | payback |
    | --- | --- | --- | --- | --- | --- | --- | --- | --- |
    | Cold Brew | $42 | $150 | 3.78 | $16.0 | 3.11 | $188 | -$21 | never |
    | Nitro Cold Brew | $54 | $220 | 3.50 | $22.1 | 2.86 | $221 | +$48 | 4.5 d |
    | Affogato | $62 | $280 | 3.26 | $27.9 | 6.41 | $584 | +$128 | 2.2 d |

    `edge` is the net a day over the variant one step shorter in the chain,
    same seeds: what the recipe adds once the customers it replaces are
    counted, which "earned a day" is not. Price by price:
    - **Cold Brew ($150) shows no gain to this player.** It is served 3.1 times
      a day for $188, but those are customers who would have ordered something
      else at about the same price, and buying it first spends $150 ahead of
      the first hire (not isolated), so the edge is slightly negative (-$21 on $2,792, 0.8%; the
      seed spread was not measured, so read it as "no measurable gain", not
      "a loss"). The unlock is small beside a $51,000 close, so nothing is
      hurt either. $16.0 a line is the lowest on the menu, as #878 said.
    - **Nitro Cold Brew ($220) pays back in about 4.5 days.** $22.1 a line,
      above Cold Brew's: its Whipped Cream line is a $12 price step over Iced
      Coffee for one more button.
    - **Affogato ($280) pays back in about 2.2 days and is the strongest of
      the three by a wide margin:** $27.9 a line, served 6.4 times a day, twice
      Cold Brew's rate. It is a specialty order since #878 (it carries a
      syrup), so it competes only with the other specialty orders, and with
      the chain bought it is the dearest drink in a day-one shop's specialty
      pool. The chain's cheapest unlock leads to its most valuable one.
    - **The shape, recorded and left:** prices rise ($150, $220, $280) and so
      does what each returns ($0, $48, $128 a day), the right order, but the
      first rung is only a toll for the other two. If a price ever moves it is
      Cold Brew's (lower, or a step of its own the way Nitro got one).
  - *Measured, #1031: the barista's hand-back on a cup the player finished.*
    `runBaristaTick` rolls the fumble whenever the claimed cup is complete at
    the barista's interval, whoever made the last line. The shopper, 20
    seeds, 30 days, with the staff it hires, counts those rolls (a toast from a
    barista whose claimed cup was already complete before the step), at three
    speeds of Serve, since the autopilot serves the frame after a cup is ready
    and so gives the barista one 16 ms step to hand it back:

    | hand | serve after | cups a day handed back | by hand | share | fumbled a day | redo steps a day | short a day | short $ a day | net a day |
    | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
    | patient | 0 ms | 14.9 | 0.38 | 2.6% | 0.007 | 0.005 | 0 | $0 | $2,788 |
    | patient | 1500 ms | 41.4 | 26.8 | 64.6% | 0.378 | 0.348 | 0 | $0 | $2,774 |
    | patient | 3000 ms | 47.4 | 33.2 | 70.1% | 0.465 | 0.413 | 0 | $0 | $2,712 |
    | eager | 0 ms | 0.1 | 0.01 | 7.6% | 0 | 0 | 0 | $0 | $1,148 |
    | eager | 1500 ms | 30.1 | 18.6 | 62.0% | 0.232 | 0.025 | 0.095 | $1.19 | $2,408 |
    | eager | 3000 ms | 45.9 | 31.6 | 68.8% | 0.422 | 0.322 | 0.083 | $0.73 | $2,696 |

    **How often:** at the autopilot's instant Serve it is 0.4 cups a day of 15
    (2.6%), a floor, because a person takes longer than a frame. At a 1.5 s
    Serve about two thirds of everything a barista hands back is a cup the
    player had already finished, 27 a day, each with a fumble roll. Hand-backs
    rise with the delay because a cup waiting on the player holds its station
    and its barista, so there are more cups for baristas to stand at.
    **What it costs:** 0.2 to 0.5 broken cups a day. For a patient player that
    is 0.35 to 0.41 hand steps of redo a day, about 0.4% of the hand's steps,
    and no tip, since patience stops ticking on a station. For an eager player
    who serves what the button allows it is $0.7 to $1.2 a day of base price
    (tips left out, food not counted) on $2,400 to $2,700 net, under 0.05%.
    Not worth a change, and the sim's rule stays. What the sweep cannot say is
    whether a person feels a cup they finished going wrong under their hand:
    a play question, not a number. The probe is `watchHandBacks()` in
    `test/autopilot.mjs` (nothing in `js/sim.js` changed); `checkProbes()` in
    `balance.mjs` fails the run if a seed does not buy all three recipes or
    the watcher sees no player-finished hand-back at 1.5 s.
  - *The names are stand-ins.* The game has no foam, no steep time, no nitro
    tap and no ice cream, so cinnamon, cold milk, whipped cream and vanilla do
    those jobs. A Doppio with whipped cream is a doppio con panna. Each is one
    field on one row of `content.js` if a better step ever exists.
- **A Legacy tree that the loop sweep can hear.** Phase 7's is honest content
  and measurably worth about nothing to a shopper (see its entry). The lever
  with real leverage is the one the level already pulls: the door. An unlock
  that moved `spawnFactor()` or `patienceFactor()` would show up, and would
  also be a permanent multiplier stacking on a permanent multiplier, which is
  why this phase did not reach for one.
- **A tutorial.** Done on 2026-11-07 (#1042): five skippable cues on a new
  game, played by no person. See HISTORY.
- **Difficulty presets.** Done on 2026-10-10 (#947) to Devon's four answers
  of 2026-10-07, and played by no person:
  - *Two paces.* Busy Corner is the game as it was and what every save
    written before loads as. Quiet Corner multiplies the time between
    customers by 1.3 (the Quiet Day modifier's own share, about a quarter
    fewer arrivals) and each customer's patience by 1.5. They are two rows of
    `PACES` in `js/content.js`; `spawnFactor()` and `patienceFactor()` read
    the row last, outside the door's 0.25 floor. Prices, tips, reputation and
    beans are the same arithmetic on both.
  - *The switch.* A group named Pace at the top of the Menu Board, two
    buttons, changeable at any moment of a shift. It starts with the next
    customer: nobody in line is rewritten and the door's own count is kept,
    so only how long the door waits for the next one changes at once. Saved
    as one field (`pace`), carried by export and import, kept by a reopening
    and by New Game.
  - *What it costs.* Quiet Corner is the poorer shop wherever the hands keep
    up, because a slower door sells fewer cups: over days 1 to 10 with
    nothing bought it nets 23.3% less at a hand every 800 ms, 11.8% less at
    1600 ms and 2.5% less at 2400 ms. On the hardest day (day 30, prestige 5)
    the queue cap throttles both doors alike and the longer patience tips
    better, so it nets 0.9%, 4.8% and 6.5% more. `test/balance.mjs` prints
    the table and fails the build if Quiet Corner stops being gentler or the
    hardest day stops pressing on it.
  - *Left.* Nobody has played either pace since the switch went in. The
    mean line at the door is what the sweep calls pressure; whether a person
    feels 1.3 and 1.5 as gentle enough is unjudged. The board says nothing
    about the money difference. **Devon, 2026-10-21 (#1008): "Fine as is"**
    (CK-presets). Closed: the board need not say Quiet earns less, and the
    two paces stay as built.
  - *The board keeps the keyboard.* Done on 2026-10-14 (#968): the rest of
    the Menu Board was one `innerHTML` on every redraw, which is every sale,
    so a focused button was thrown away within seconds and the next Tab
    started from the top of the page. Each row now carries a `data-row` key
    and `patchRows()` in `js/chalkboard.js` updates the board in place: a
    button that makes the same purchase as before is the same element, with
    its focus, its place in the tab order and its name. `drive-save.mjs
    --focus` (section 17, 21 checks) holds it, and holds the patched board
    to a fresh build after every step. What it does not keep: a button whose
    purchase changed (a station bought, so the row offers the next one, or
    an unlock that turns into a tick) is a new element and the keyboard
    falls to the page with it, as before.
  - *The queue, the stations row and the tab bar keep it too.* Done on
    2026-10-15 (#969): `patchRows()` moved to `js/patch.js`, which imports
    nothing, and `renderQueue`, `renderSlots` and the station tab bar write
    through it. A customer is a row keyed by their id, a station by its
    number and the order on it, a tab by its id; clicks on the queue and the
    stations are read on the row. `drive-save.mjs --focus` (section 18, 26
    checks) holds each to a fresh build. A customer taken to a station, an
    order released or served, and an empty station taking an order are new
    elements, and the keyboard falls to the page with them.
  - *The open station's panel keeps it too.* Done on 2026-10-15 (#972):
    each tab's block is a `patchRows()` row, its key letters are written
    into the markup by the one `bindKeys()` before it is patched, every
    handler reads the station and its cup when clicked (a timed one keeps
    that pair until its bar fills), and a running bar's width is kept and
    written back across a redraw. `drive-save.mjs --focus` (section 19, 17
    checks) holds it to a fresh build, key letters included, and the key
    map after a 24-step scripted sequence was byte-identical before and
    after the change.
  - *Left.* Where the keyboard goes when its element does. A button whose
    purchase changed (bought, now a tick), a customer taken, an order
    released or served, a tab changed (the old block goes), and a button
    whose place in its row changed all drop the keyboard to the page: Save
    Current is one, because a saved preset is put in front of it, and so
    is any syrup or topping that an unlock puts a new one in front of.
    Moving the
    keyboard to the nearest survivor instead is a design call, not a patch.
    **Devon, 2026-10-21 (#1008): "Keep the default"** (CK-focus). Closed on
    the default as built: the keyboard falls to the page when its element
    goes, and nothing is moved to a nearest survivor.
- **Accessibility past the keyboard.** Done on 2026-10-07 (#916, #917), and
  judged by no person, with or without colour blindness:
  - *The cup.* Its picture says the base, the milk, the syrup and which
    drizzle by tint, and the shot count not at all: in grey, an oat latte with
    hazelnut syrup is 124 of 255 and one with none is 124, and the four milks
    span 124 to 135. A line under every station's cup now reads it out in the
    ticket's own phrases ("2 espresso shots · Oat Milk, steamed · Vanilla
    syrup"), and a food order's says whether anything is plated, which the
    plate's picture never did. The Blender sheet was not touched and the cup
    is drawn as before; the words are the cue. Not done: a pattern or mark in
    the picture itself, and the 22px cup in a queue bubble, which has the
    order in words on hover and in its accessible name and no other cue.
  - *The "still needed" dot* is ringed in the tab's text colour and comes with
    ", still needed" in the tab's name and on hover.
  - *The focused station* has a corner mark and `aria-current`; the open tab
    and a picked milk, syrup, topping or food are `aria-pressed`.
  - *Reduced motion.* Under `prefers-reduced-motion: reduce` all ten
    animations and transitions are off. The station's progress bar still
    fills, since it is the wait. Nothing under `js/` reads the media query.
  - *Looked at and left:* patience is a bar's width; a rating is a count of
    stars and a number; a right or wrong serve is a toast's words and the
    Serve button's text; a disabled button differs in lightness and is
    `disabled`. None of these was colour alone. Left: the regular's bar is
    copper against sage (the name badge says regular too), and nothing here
    measures contrast.
