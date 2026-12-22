# The Fourth Quarter — Feature Wishlist

**Status: all nine phases have shipped. This project has no ranked row left.**
Phase 9 closed the arc on 2026-09-08: the night you can lose, the landlord's
three strikes, and an eviction that drops you a rung instead of ending the run.
What is left is under "What is left of TG-25" in the standing backlog. The
supply houses shipped on 2026-10-06 (#905), the rota the same day (#908) and
the dated shelf with its walk-in the same day (#909) and season terms, the
season that moves rent and wages, the same day (#911). **That is the whole
back office: Q24's arc is complete.** What TG-25 has left is the sound and
the texture pop, and neither is ranked. The mix was levelled by
measurement on 2026-10-10 (#942) and Devon heard it on 2026-10-21 (#1008):
"Done: sounds fine". The texture pop was looked at in a GPU window the same
day: "Done: looks fine".
Three rounds shipped the
day phase, the venue ladder, the shared save system and spoilage; Phase 5 put
the suites in CI; Phase 1 made the room a description (`js/layout.js`, pure,
with `test/smoke-layout.mjs`); Phase 2's first increment authored the other
three rooms — 30, 44, 58 and 76 seats up the ladder, every one validated
before a mesh exists; **Phase 3 gave everything that walks a nav grid and a
planner**, so no patron and no server walks through a four-top any more;
**Phase 2's second increment made a room more than one rectangle**, and
Midtown now has a back room off its east wall that a patron has to find a
doorway to get into; **its third and last increment gave the flagship a
mezzanine**, the first floor in the project that is not at `y = 0`, and
everything that walks a y read off the floor under it. Four suites are green
as of this file — `node test/smoke-campaign.mjs` 216 passed,
`node test/smoke-engine.mjs` 190 passed, `node test/smoke-layout.mjs` 188
passed, `node test/smoke-nav.mjs` 129 passed — and the hand-run
`node tools/browser-check.mjs` 145 passed in Chromium. Round 3's site-wide
`npm run games` reported 146 checks, 0 failed across three independent runs
on a real-Chrome environment, including this project's own 45-check Real
Estate beat. Arc one is closed: Phases 1 through 5 have all shipped. The
first open phase is **Phase 6 — The league has a season**, named model
**Claude Fable 5.1**, size 2+. What follows is nine phases across two arcs,
the conventions three rounds learned the hard way, and the backlog nobody
has claimed.

## What it is

A first-person sports-bar management sim at
`Projects/fourth-quarter/index.html`. No build step, no dependencies beyond a
vendored three.js (`libs/three.module.js`, r160, 1.27 MB), nothing to install.
It does need to be **served** — ES modules plus an import map, so `file://`
gets you nothing; `python3 -m http.server 8000` from the project folder is
enough.

The loop is a day and a night. By day the room sits empty in flat daylight and
you walk between six glowing rings — Stock, Crew, Theme, Upgrades, Real Estate
and the Door — press E, and manage in a DOM panel. By night eight sim hours run
at 45 real seconds an hour: patrons walk in, take a stool, order, wait
`PATIENCE` seconds and walk out if you blow it. Servers fetch and deliver; you
can beat them to it for a flat $2 boss tip, and you can work the stove or the
taps on a timing bar to finish a ticket early. The bar lives inside a MAFA
season (`js/league.js`, Phase 6): once a week the Mules play, the TVs carry
the real opponent and the standings at halftime, and the result the room
sees is the one the standings keep. At last call a box score settles wages,
rent, theme cost and upgrade upkeep, rots 15% of the food on the shelf, and
writes tomorrow's ledger.

What it is not: a campaign. The 2D original next door
(`Projects/The-Fourth-Quarter.html`, 1,956 lines — **deliberately kept live as
the board's archive card and not yours to touch, merge or clean up**, locked
decision #2) has ten sprints of systems this build has mostly never had:
regulars with loyalty, a rival bar with a buzz number, three distributors,
ads, reputation, and 21 mid-night event cards with real choices. The 14-week
MAFA season with playoffs, an off-season and eight named teams is the one of
them that has been ported (Phase 6). The 3D build has the *floor* the 2D
build never had and roughly a third of its books. It also has no way to
lose: cash goes red and stays red. The venue ladder is the sharpest version of
that gap — four tiers, one-way leases at $0 / $5,500 / $15,000 / $34,000, each
with more `buzzMult` and more rent, and every one the same 30-seat room,
because `buildWorld()` takes a venue argument and ignores it. Round 2 made that
honest rather than fixing it (`VENUES[].seats` is 30 four times over with a
comment saying why). Honest is not built.

## The architecture that is there

- **`js/engine.js` (275)** — the night sim. Arrivals accrued into a
  `spawnDebt` against `HOUR_W`, tickets through `prep → ready → carried →
  done`, prep multipliers, promo pricing, stock consumption, mood, the Mules
  game beats. `update(dt)` returns events and knows nothing about who draws
  them. Zero imports.
- **`js/league.js` (319)** — the MAFA season, pure. Eight `TEAMS`, a
  double round-robin dealt by the circle method off a seed, the calendar as
  arithmetic (`seasonOf`, `weekOf`, `phaseOf`, `dateOf`: 14 regular weeks,
  two bracket weeks, 14 dark nights, 126 days a season), `records()` and
  `standings()` derived from the results every call, `stakes()` for the
  Mules against the bracket line, `tonight()` naming what is on the screens
  and what it is worth at the door (`CROWD`), and two writers: `syncLeague()`
  holding the invariant and `settleLeagueNight()` playing tonight with the
  engine's result. Imports `mulberry32` from engine.js, nothing else.
- **`js/events.js` (375)** — the night's moments, pure, zero imports. The
  2D build's event cards (19 of 21; the two about distributors wait for
  that arc, #215) with their `when`/`cd`/`weight` shape, `eligible()` over
  the save's `eventCd` and tonight's `fired` list, `pickWeighted()`,
  `rollMoment()` (hours 1-6, a nightly budget off the chaos roll, then a 40%
  coin), and `resolveChoice()` returning `{ fx, line, cls }` — effects as
  data the engine spends (`EFFECT_KINDS`). **`test/smoke-events.mjs`
  (121 assertions)** holds the table, the picker over 10,000 draws, the
  engine's spending and the books' settlement.
- **`js/campaign.js` (538)** — the books between nights: stock, `VENUES`,
  `UPGRADES`, `PROMOS`, `ROLES`, payroll, `settleNight()`,
  `settleDarkNight()`, `applySpoilage()`, `repairCampaign()`, the save slot,
  and the three questions it asks league.js: `tonight()`, `isGameNight()`,
  `mulesWinProb()`. Imports `MENU`/`FOOD` from engine.js, the league from
  league.js and `createSaveSlot` from `../../../assets/js/gvb-save.js`,
  nothing else. Also pure — the tests hand it a plain object as storage.
- **`test/smoke-campaign.mjs` (567 lines, 241 assertions)**,
  **`test/smoke-league.mjs` (233 lines, 84 assertions)** and
  **`test/smoke-engine.mjs` (172 lines, 194 assertions)** — Node only, no
  runner, no dependency: a `pass`/`fail` counter and an `ok()`.
- **`js/layout.js` (794)** — a room as data, pure, zero imports. One
  description per venue tier (`LAYOUTS`: the Corner Tap, the Fieldhouse,
  Midtown, the flagship): room, kitchen, doorways with their corridor band,
  windows, bar, tables, fit-out blocks by `kind` (prep, stove, crate), TV
  mounts by wall, pendants, and every stand-point including the camera spawn,
  the idle-server line and the cook line. Derives `seatsFor()`,
  `collidersFor()` as plain `{min,max}` boxes, `inBounds()`, `walkable()`,
  `tvMount()`, `cookSpot()`, `crewHome()`, `unreachable()` (a flood fill from
  the door on a 0.25 m grid) and `validate()` — the walkability invariant
  plus reachability, station spacing and wall-mounted TVs. It also holds the
  **nav grid and the planner**: the same 0.25 m lattice with every collider
  inflated by `WALKER_R` (0.25 m), A* over eight neighbours with no corner
  cutting, a string-pull that collapses a clear run to its two endpoints, and
  `pathBetween()` / `pathToward()` / `reachableSeats()` / `navProblems()` on
  top. **`test/smoke-layout.mjs` (103 assertions)** compares the Corner Tap's
  derivation against `test/fixtures/corner-tap.json`, dumped from the old
  `world.js` in Chromium before this file existed, and pins every room on the
  ladder; **`test/smoke-nav.mjs` (89 assertions)** holds the planner.
- **`js/world.js` (405)** — the room in meshes, built from a description.
  `buildWorld(scene, venueId)` adopts `layoutFor(venueId)`: refills the
  exported `seats[]`/`colliders[]` (`THREE.Box3` at the boundary), aims the
  exported stand-point `Vector3`s, then draws walls, bar, tables, every
  fit-out block by kind, the TVs where `tvMount()` says, the pendants, and
  two light rigs whose shadow cameras cover the floor. Floor, ceiling and wall
  UVs are scaled by room size so one shared texture keeps one texel density
  across four rooms. `inBounds()` delegates to layout.js. The neon, door
  frame, corkboard and kitchen shelf are derived from the description's door,
  promo and kitchen rather than authored.
- **`js/textures.js` (115)** — the registry of nine texture sets keyed by
  surface, pure: `pickTier()` decides 1k or 2k from device pixel ratio,
  texture limit, backing-store width, `saveData` and a `?tex=` override, and
  `texturePath()` names the file at a tier. `test/smoke-textures.mjs` holds
  the rule and checks all 54 files are on disk.
- **`js/materials.js` (105)** — the loader: one `LoadingManager` counting
  every fetch for the start overlay's line, ARM maps wired to three material
  slots each, a 404 falling back to a placeholder colour, a material cached
  per surface so three rebuilds load each file once.
- **`js/patrons.js` (350)** — `Patron`/`Server` state machines, the meshes,
  and `Route`: a queue of waypoints from the nav grid, replanned when the
  target moves 0.6 m, walked leg by leg with `stepToward()`.
  **`js/player.js` (215)** — hand-rolled pointer-lock camera, collision,
  pick-up/deliver, the timing bar. **`js/day.js` (348)** — six station rings and
  every management panel. **`js/main.js` (477)** — loop, HUD, box score,
  broadcast theatre, the save bar mounted three times, `rebuildVenue()`.
  **`js/dev.js` (120)** and **`js/audio.js` (141)** — the backquote cheat menu;
  twelve one-shots and three loops with a mute toggle.

The load-bearing habit is **pure module plus its suite**: three files hold
every number the game decides, they import no three.js, and 598 assertions sit
on them. Everything visual is downstream, and `tools/browser-check.mjs` is the
one hand-run check that looks at it — 89 assertions, four of which step a
patron to every fourth stool in every room at a fixed dt and measure how far
inside the furniture it ever got.

Where it still breaks down: `freeSeat()` picks uniformly at random among the
stools with a route, so the room fills in no particular order, and a server
picks the oldest ready ticket regardless of how far it has to carry it.

## Conventions a new builder must know

- **A new pure module ships with its suite in the same phase.** No exceptions.
  `node test/smoke-engine.mjs` and `node test/smoke-campaign.mjs`, run from
  inside `Projects/fourth-quarter`, are the whole test story — no runner, no
  `package.json`, no dependency. Add assertions to those files or add a third
  `smoke-*.mjs` in the same shape.
- **Verify a guard-rail by reintroducing the bug it guards** (locked decision
  #34). Round 3 set `SPOILAGE_RATE` to `0`, watched exactly three of seven new
  assertions fail, restored it, watched 203 pass. Do that, and write down which
  assertions failed.
- **Anything that decides a number goes in `engine.js`, `campaign.js` or
  `layout.js`.** All three import cleanly under plain Node. The moment a rule needs `document` or
  `THREE` it is in the wrong file — pass the answer down as an event or a
  return value, the way `update(dt)` already does.
- **Never change the storage key** (locked decision #36). It is `fq3d-save`,
  and saves written by builds with no version stamp at all still load.
- **`migrate` is for version drift; `repair` is for every load** (locked
  decision #37). New fields get their default in `repairCampaign()`, never in a
  migration; collections are normalised before the loops that iterate them.
  The comments in that function are the session-8 audit's write-up of what each
  missing field actually did.
- **Nothing here touches `localStorage` directly, including `main.js`.**
  `campaignSlot()` owns it through `../../../assets/js/gvb-save.js` — imported
  relatively, because the tests resolve the same specifier under Node.
  `gvb-save.js` is not yours to edit; a missing hook goes in the notes file as
  an exact signature.
- **Staff are matched by name.** `hire()` and `fire()` take a name string, and
  `repairCampaign()` numbers unnamed staff `Staffer 1`, `Staffer 2` rather than
  inventing names, precisely so two of them can never collide.
- **`?? default` is not enough for a number that arrives from arithmetic.**
  Every numeric option in `NightEngine`'s constructor goes through `fin()`: a
  NaN `crowdTarget` makes `spawnDebt` NaN, makes `while (spawnDebt >= 1)` never
  true, and plays a silent eight-hour night with nobody in it. Use
  `fin()`/`num()`, and mean it where a floor of 0 is meaningful (`foodMult: 0`
  is "no cook on shift", not "unset").
- **Direct `camera.rotation` writes do not work here** (locked decision #35).
  `player.js` keeps its own `yaw`/`pitch` and rewrites `camera.rotation` every
  frame, so a raw write is gone within ~16 ms. Use `lookAt`, and script this
  page from `Tools/board-check` with `walkTo({ steer: 'lookAt', sens })`
  (locked decisions #55, #56), never the default `aimAt()`.
- **Before deciding a steering fix is broken, check whether pointer lock is
  held** (locked decision #56). `player.js`'s mousemove handler is gated on
  `this.locked`, which only a canvas click ever sets — and `dev.js`'s `open()`
  and `day.js`'s `interact()` both call `document.exitPointerLock()` and never
  re-acquire it. A dispatched mousemove after either is correctly ignored,
  silently. `await p.click('canvas')` first.
- **`buildWorld()` clears `seats` and `colliders` at the top, every call.** A
  signed lease, a dev warp and "New Game" all call it again on the same page
  load; without the reset each rebuild stacked another room's worth of seats
  and collision boxes at the same coordinates. Any new module-level array in
  `world.js` inherits that obligation.
- **`day.rebuildStations()` is the hook a new floor plan has to notice.**
  `rebuildVenue()` has always called it; it reads as a no-op today only because
  every tier is the same metres.
- **The 3D layer owns occupancy; the engine owns the cap.** `beginNight()`
  passes `seats: seats.length` from world.js, never `VENUES[].seats`, so the
  arrival gate cannot drift from the room a player can see.
- **Zero offsite requests, no build step, one vendored three.js per project**
  (locked decisions #17, #18, #19). A texture pipeline or a loader addon is a
  checked-in artifact produced offline, never a runtime fetch.
- **Assert against the DOM for what just happened, against the save only for
  what a reload has to survive** (#39); a real-time assertion failing under a
  software-rendered Linux Chromium is inconclusive (#53).

## Questions for Devon

The prompt file's own block is closed — spoilage answered it. These are what
the phases below would need answered.

1. ~~**Should the ladder be physically bigger?** Four tiers, $0 to $34,000, one
   30-seat room, and `buildWorld()` ignores the venue it is handed. Phases 1-3
   are the largest single piece of work in this file. Round 2's honest-30-seats
   fix means nothing currently lies, so this is a want, not a fix.~~ Answered
   yes by locked #185 (BACKLOG.md's struck Q22) and built: 30, 44, 58 and 76
   seats up the ladder (Phases 1 to 3, all SHIPPED below).
2. ~~**Should there be a way to lose?** Cash goes negative, turns red, and
   nothing else happens. Options that fit what exists: a bankruptcy threshold,
   a lease that can be lost (a downgrade rather than a game over), a bank that
   stops lending. Round 3 declined to invent one unprompted and was right to.~~
   Answered by locked #219 and #220 (BACKLOG.md's struck Q23): the losable
   lease, three missed nights in a row. Built in Phase 9 (SHIPPED).
3. ~~**How much of the 2D campaign is actually wanted?**~~ Answered by Devon
   on 2026-10-05 (HISTORY.md #902): all of it. Phases 6-9 ported the league,
   the regulars and the rival, the event cards and the losable lease; the
   distributors and their two event cards shipped on 2026-10-06 (#905) and
   staff as a simulated system the same day (#908), and per-lot shelf life
   with the walk-in the same day (#909), and a season that moves rent and
   wages the same day (#911). Nothing of the 2D build's back office is left
   to port. "What is left of TG-25", below, has what remains.
4. ~~**Is 66 MB of texture on first paint acceptable?**~~ Answered by Phase 4
   on 2026-09-07 (HISTORY.md #201): no. A first visit now downloads 5.08 MB of
   1k JPEG; the 2k originals stay in place for `?tex=2k` and for a Retina-class
   screen with a GPU that can hold them. Devon can widen or narrow
   `pickTier()`'s rule; the numbers it was set from are in the README. Devon's
   own answer on 2026-10-05 (#902) was "cut it", which is this.
5. ~~**Has `SPOILAGE_RATE = 0.15` actually been played yet?**~~ Answered by
   Devon on 2026-10-05 (#902): keep it for now. `test/smoke-settle.mjs` pins
   2,400 settled nights at this rate, so changing it re-pins that file. It
   is still 0.15 and still what an undated shelf pays (#909); a campaign that
   dates its shelf stops paying it.

## The standing backlog

Open and unclaimed. Pull from here for a phase, and add here rather than
starting a new list.

**What is left of TG-25** (the audit's line for this project; its first
increment shipped on 2026-10-06 as #898, #900 and #901, its second the
same day as #905, the supply houses, its third as #908, the rota, and its
fourth as #909, the dated shelf, and its fifth as #911, season terms, which
closed item 3). In the order to take it, each a session of its own: the
sound, then the texture pop.

1. **The sound.** **Music shipped on 2026-12-20 (AU03, TG-111, #1108)**:
   three original pieces under `audio/music/` (the day's bar band, the
   night's TV bed, the fourth quarter's swell) on a music bus with a 3 s
   crossfade and a duck under the stingers; nobody has heard it. **Footsteps shipped on
   2026-11-06 (TG-37, #1032)**: two CC0 wood takes by TinyWorlds under
   `audio/sfx/footsteps/`, played for the walking crowd through `walk.js`'s
   `Footfalls` (nearest 3, 6 a second, 9 m earshot); nobody has heard them.
   **Six takes and the player's own steps shipped on 2026-12-21 (AU28,
   #1129)**: four takes derived from the two recordings, no take twice running
   for any walker or the player, the player's steps at a lower level; nobody has
   heard them. Not done: variation by floor.
   **The cheer and the groan's OGG shipped on 2026-11-04 (TG-36)**: a Mules
   win plays `crowd-cheer.ogg` ("Well Done" by qubodup, CC0) after the
   whistle, level with the groan, and the groan is `crowd-groan.ogg`, so
   every file is OGG now. Nobody has heard the cheer. Vendored CC0 only, with
   each file's source and licence in `audio/SOURCES.md`. It cannot be judged
   without speakers.
   **The mix was levelled on 2026-10-10 (#942)** after Devon's "Sound levels
   are a bit all over the place, crowd is loud" of 2026-10-07: a trim per
   sound in `audio.js`, the seven cues within 1.1 dB of each other where they
   were 19.6 apart, the crowd's three sounds each 12 to 13 dB down,
   `test/smoke-mix.mjs` (111 then; 122 with the cheer, 135 with the footsteps) holding it. The README's "The mix" has the
   table. **It wanted Devon's ears again, and has them (below)**, and what to
   turn if it is wrong is the `TRIM` table and the bands in that suite.
   **Heard: Devon, 2026-10-21 (#1008), FQ-mix: "Done: sounds fine".** The
   levelled mix stands as shipped (crowd 12 to 13 dB down); nothing to turn. A new
   sound needs a trim, a role in the suite and
   `node tools/measure-audio.mjs` run where a decoder is, or CI is red (the
   music has its own: `MUSIC_TRIM` and `node tools/music/make-music.mjs`).
   **Web Audio, MP3 siblings, a saved mute and a volume slider shipped on
   2026-12-19 (AU02, #1095)**; nobody has heard it. Nothing of the sound that
   was listed is left but a listen (ML-88).
2. **The texture pop, and a 512 px tier.** A texture that lands after "Take
   the Floor" still pops in, and the 1k tier is one size for every surface.
   The order-of-magnitude cut itself is done (#201, #622); this is what Devon's
   "cut it" has left. It changes how the game looks, so it wants before-and-after
   sizes and a GPU window. **The look in a GPU window is done by Devon's
   report, 2026-10-21 (#1008), FQ-tex: "Done: looks fine".** He gave no
   numbers. The pop after "Take the Floor" is closed as looked at and fine;
   the 512 px tier half of this item he did not speak to, and stays as
   written.
3. ~~**The back office** (Q24, all of it), a session each, in this order.~~
   **Complete on 2026-10-06**: all four systems below have shipped, each off
   until the player turns it on, and a campaign that turns none of them on is
   the game as it was. What each left open is small and is under it.
   - ~~The three distributors, bulk pricing and par levels, with the two
     event cards about them.~~ Shipped 2026-10-06 (#905): `js/supply.js`,
     the Stock panel, `test/smoke-supply.mjs` (113). A campaign at County
     Line is the game as it was. Left open by it, and small: nothing has
     been played by a person, so whether Cask & Carton's $110 a week and Gold
     Standard's 8% are the right size is not known (for a bot that sells all
     it stocks both beat County Line in every room; `plateMult` in
     `supply.js` is the number to turn); there are no delivery days and no
     reliability number, on purpose; "Truck Breaks Down" still says "the
     distributor's driver" rather than the house's name.
   - ~~Staff as a simulated system: hire, schedule, skill growth, fatigue,
     poaching by the rival.~~ Shipped 2026-10-06 (#908): `js/staff.js`, the
     rota in the Crew panel, `test/smoke-staff.mjs` (116). Designed here,
     not ported: the 2D build has a staffer as a role, a skill and a wage
     and nothing more. A campaign that never posts the rota is the game as
     it was. Left open by it, and small: nothing has been played by a
     person, and the season bot serves a ticket the moment it is ready, so
     a faster cook is worth nothing to it and every rota it ran lost to no
     rota ($2,924 a season covered, $4,069 not, $6,131 neglected, at the
     Corner Tap). Whether a level's $20 raise (`LEVEL_RAISE`) is the right
     size against a night a person serves is the number to turn. There is
     no wage paid for a night off, no overtime, no training spend, and the
     rota cannot be taken down, on purpose. The "Poaching Call" card is
     unchanged apart from seeing only who is on shift; its raise is 15 of
     morale under a rota.
   - ~~Per-lot shelf life in days, and the Commercial Walk-In that adds
     two.~~ Shipped 2026-10-06 (#909): `js/shelf.js`, "The Shelf" in the
     Stock panel, `test/smoke-shelf.mjs` (131). Off until the shelf is dated,
     and dating it is one way. A campaign that never dates it is the game as
     it was: `SPOILAGE_RATE` is 0.15 (Q26) and `test/smoke-settle.mjs`'s pin
     did not move, which is not what this item said would happen. It said
     the lots would replace the flat rate and change every stock read;
     instead `c.stock` is still the count, the lots are the same servings
     with dates on, and `reconcile()` keeps the two agreeing, so the engine
     did not change. A close is the flat rate or the dates, never both.
     The inspector reads the dates on a dated shelf (the 2D build's rule)
     and the overstock rule on an undated one. Left open by it, and small:
     nothing has been played by a person. For the season bot, which stocks
     to a par and sells nearly all of it, dates are worth $674 a season at
     the Corner Tap ($722.70 of rot against ten wings), and the walk-in is
     $2,764 spent for nothing; buying three times the food it needs, dates
     still beat the flat rate ($3,440 lost against $5,032) and the walk-in
     pays for itself at the flagship ($4,971 lost without it, $978 with,
     $1,223 ahead). Whether a free, one-way switch that a careful player
     always wants should cost something is the call to make after a played
     week; `SHELF` and `WALKIN` in `shelf.js` are the numbers to turn. There
     is no lot shown on the 3D shelf, no "use first" choice (oldest always
     sells first), no price cut on last-night food, and Gold Standard's
     food keeps no longer than anyone's, on purpose. Stock a card gives and
     stock sold in the same night would be netted (no card gives stock
     today). The walk-in is not in `UPGRADES`: adding a sixth id there moves
     `smoke-settle.mjs`'s pin through the scramble's draws.
   - ~~A season that moves rent and wages.~~ Shipped 2026-10-06 (#911):
     `js/season.js`, "Season Terms" in the Real Estate panel,
     `test/smoke-season.mjs` (91). Off until the terms are signed, and
     signing is one way. Month to month is the game as it was: rent is the
     room's number and a wage the staffer's, for ever, both settle pins are
     unmoved, and 180 seeded seasons hash the same on the old tree and the
     new, at 98 nights and at 300. The 2D build's creep (rent 10 points a
     season to 60 over, wages 6 to 40 over) was every campaign's; here it is
     the cost of a deal, because a switch that only costs is a switch nobody
     turns on. Signing buys rent 10% under the room's for the season it is
     signed in and 75% of the season's rent through every off-season
     fortnight. A season is the league's 126 nights, counted from the one the
     terms were signed in. The player sees it coming three ways: the Real
     Estate card's three dated rents, a row on the Tonight panel, and a
     week's notice in the ticker and on the door before either date. How it
     meets the other three: under a rota a night off is the raised wage not
     paid and a level's $20 is raised with the rest; no price and no footfall
     moves, so an order's quote at all three houses, the par sheet and a
     lot's date read the same on terms and off them, and the supply account
     and the walk-in's power are not on the terms. Left open by it, and
     small: nothing has been played by a person. Same seed at the Corner Tap,
     signing on day one is $1,736 ahead at the end of season 1, $1,106 ahead
     after two and $1,750 behind after three ($7,084 after four); at the
     flagship $4,088, $3,990 and $182 behind. A campaign has to run past
     night 252 before the terms cost anything, and the bot banks about
     $44,000 over a season's 126 nights at the Corner Tap, so nothing here
     can hurt it;
     whether a break this small is worth a signature to a person, and
     whether the creep should start sooner, is the call to make after a
     played season. `SIGN_BREAK`, `RENT_STEP`, `WAGE_STEP` and `OFF_RENT` in
     `season.js` are the numbers to turn. There is no footfall or price by
     season, no raise the crew notices (morale does not read it), no way off
     the terms, and an eviction does not end them, on purpose. The Real
     Estate panel's dark-night screen does not show the card.

Not looked at in that increment, because each needs a GPU window and a pair
of eyes: whether bodies giving way to each other reads well on the floor,
whether `FOOT_RATE` (1.2) is the right stride over the stair's kerb, and what
it is like to be the boss the room walks round.

**The room**
- `floorYAt()` is single-valued: one floor per (x, z), so the ground under
  the flagship's mezzanine is closed and panelled rather than walkable. A
  deck high enough to walk under (2.2 m up, under a taller ceiling) would
  need two floors at one point, which is the nav grid keyed by (x, z),
  `levelOpen()`, the sweep and the player's slide all growing a level, and
  none of them wants to. Not needed until a room is authored that needs it.
- A walker's y follows the floor at `FOOT_RATE`, 1.2 m of rise per metre
  walked (#901), so the stair's low side is about four strides and not one
  frame's pop. The player's camera is not on that rule: `player.js`'s
  `slide()` still reads y straight off the floor, and stepping the same kerb
  is a 15 cm jump of the view. Nothing animates a step; if a walk cycle ever
  lands, the kerb is the place to spend it.
- `STEP_H` (0.18) and `MAX_SLOPE` (0.75) are one pair of numbers for every
  walker and the player alike. A wheeled thing, if one is ever authored,
  wants a `STEP_H` of 0.
- The doorway band's overhang is a flat 0.5 m either side of the shared wall
  (`DOOR_REACH` in `layout.js`), which covers every walker radius the game
  uses and would stop covering one at 0.5 m. It is a constant because no
  caller passes a radius that large; if one ever does, derive it from `r`
  rather than raising the number.
- Midtown's shadow cameras now span 32.15 m of x against the hall's 26 m,
  because the box covers every rectangle and the back room is 6 m of it plus
  9.5 m of dead ground beside the kitchen. At the same 1024² map that is
  3.1 cm per texel where it was 2.5. Nothing looks wrong; a per-rectangle
  shadow pass or a tighter box that skips dead ground is the fix if it ever
  does.
- Bodies give way to each other since #900 (`separate()` in `js/walk.js`),
  and four things about it are open. The boss is walked round but is not
  stopped by anybody: `player.js` still slides against the furniture alone, so
  the player walks through a guest. Past the south wall there is no floor, so
  two leavers on the 1.5 m to `DOOR_OUT` still merge. A body shoved for 1.2 s
  walks through whatever is in its way, which a crowded floor needs one to
  three times in two minutes. And a shoved body does not plan again: it walks
  on to the corner it was heading for, which measured the same as replanning
  on eight floors but is not proved for a room nobody has authored yet.
- The nav grid is rebuilt from scratch per room and memoised per
  `(description, radius)` pair, and `navProblems()` runs inside `validate()`,
  which makes `smoke-layout.mjs` do the work twice. Nothing is slow enough to
  care yet: the flagship's grid is 113×95 = 10,735 cells and costs 1.2 ms to
  build, a typical plan is 0.45 ms, the worst plan measured (flagship, corner
  to corner) is 3.9 ms, `reachableSeats()` on a cold grid is 12 ms once per
  venue build, and `smoke-nav.mjs` runs in 0.74 s. A server chasing a walking
  patron replans about 2.6 times a second, which is the only thing here that
  happens every night rather than once.
- The Corner Tap's five probe points in `tools/browser-check.mjs` are the
  Corner Tap's; the other rooms are checked for seats, colliders, stand-points,
  spawn, rings and a stepped walk to every fourth stool, but not for
  `inBounds()` at named coordinates.
- Nothing is ever occluded: three TVs, five pendants and a key light render
  every frame regardless of where you stand.

**Assets**
- ~~The 2k originals are still 66 MiB on disk.~~ Re-encoded at q88 (4:4:4
  for normals) by `Tools/board-check/asset-pipeline.mjs`, recipe
  `fourth-quarter-textures`, on 2026-09-24: 69,218,191 bytes to 22,965,335,
  the worst channel 6.14 RMSE against the download at 2048, and a Retina
  laptop fully textured in 13.45 s at 20 Mbps instead of 30.86 (#622). The 1k
  tier is the same recipe now, byte for byte what `tools/make-textures.mjs`
  wrote. KTX2/basis is still not measured — no encoder offline.
- The 1k tier is one size for every surface. A 512 tier for phones, or a
  per-surface size (the leather and the table top repeat 1×1 and could go
  smaller), has not been looked at.
- The loading line is on the start overlay only; a texture that lands after
  "Take the Floor" still pops in. Nothing gates the button on the manager.

**The books**
- No league, season, standings, playoffs or off-season. `gameNight` is
  `weekday() in ["Thu","Sun"]` and the result is a coin flip weighted 0.55.
- No regulars, rival bar, reputation, ads, distributors, bulk pricing or par
  levels. (All but the ads have shipped since: Phase 7, and #905.)
- Spoilage is a flat 15% of the shelf; the 2D build tracks per-lot shelf life
  in days and lets a Commercial Walk-In add two. The 3D `UPGRADES` table has
  five entries and no walk-in. (Shipped since: #909. The walk-in is the
  dated shelf's own gear, not a sixth upgrade.)
- No fail state of any kind.

**The night**
- No mid-night events. The 2D build has 21 with real choices.
- A season does not move the economy. The 2D build nudges rent 10% and wages
  6% a season, capped; here season 2 costs what season 1 did. Phase 9's
  difficulty curve is where it belongs. (Shipped since: #911, as season
  terms a bar signs. Month to month, season 2 still costs what season 1
  did.)
- The Mules' game is on the local screens whoever they play; the 2D build's
  League Pass, which gates other teams' games, was not ported, so every
  league night is a 1.15× night. `CROWD` in `league.js` is the table.
- Standings tie-break on wins, losses, then id. No head-to-head, no points
  differential (there are no points; the score on the TV is theatre).
- The halftime standings screen and the corkboard table have been looked at
  in headless Chromium at 1280×800 only, through the state they draw from
  rather than the pixels.
- A patron's whole personality is a shirt colour and a Mules-fan flag, and a
  Mules win's cheer (TG-36) has not been heard by anyone.

**Tooling**
- No CI workflow. `school-generator-ci.yml` is the only per-project job in
  `.github/workflows`; both suites already `process.exit(fail ? 1 : 0)`, so
  nothing stands between them and a runner but the YAML.
- `dev.js` cannot force a weekday, a crowd size, or a scripted night — every
  headed test walks the calendar with `+1 day`.

## Arc one — the room the ladder promises

Three rounds built a business you play in one room. Arc one stops there being
one room: a floor plan becomes data, four tiers become four real plans, the
people on the floor learn that a wall is a thing, and it ends on the two chores
that make the rest safe to ship. The phases are **ranked by impact and the
order is the recommendation**; 1 and 2 are a pair, and 3 is what makes 2
playable rather than embarrassing.

**Model convention for this project: run a phase on Claude Opus 5 unless it is
a new pure model layer with invariants that fail silently, or a refactor of
untested entangled code** — those run on Claude Fable 5.1, and each phase says
which and why in one clause. A phase is *finished* only when its branch has
become a pull request, that pull request has merged to main with CI green, and
the closing report names the **next open phase's number and its named model**.

## Phase 1 — The room is a description — **SHIPPED**

**`buildWorld(scene, campaign.venue)` had taken a venue argument since session
one, and the function signature was `buildWorld(scene)`.**

Everything about the Corner Tap was a literal inside 363 lines of untested
scene-building, so nothing could ask that file a question — which is why
`day.js` kept its own copy of the station coordinates. This phase separated
describing a room from building one, and put the derived facts behind a pure
module.

- [x] **`js/layout.js`, pure, with `test/smoke-layout.mjs`.** A room is data:
  `{ id, room, kitchen, wallT, doorways[], windows[], bar, tables[], fitout[],
  stations }`. The module derives `seatsFor()`, `collidersFor()` as plain
  `{min,max}` boxes with no `THREE.Box3`, `inBounds(desc, x, z, r)`,
  `walkable()`, `standPointsFor()` and `validate()`. No three.js import
  anywhere in it. 55 assertions.
- [x] **The Corner Tap became the first description.** Today's numbers
  transcribed exactly, `DOORWAY` x∈[2.1,3.7] and the corridor band z∈(-6,-4.8)
  included. The check is not a re-implementation: before `layout.js` existed,
  the old `world.js` was booted in Chromium and its 30 seats, 11 `Box3`
  colliders, nine stand-points and `inBounds()` on a 0.25 m grid (69×73 =
  5,037 samples) were dumped to `test/fixtures/corner-tap.json`. The suite
  compares the derivation to that file: same seats in the same order, every
  box edge within 1e-6 (the rotated crate's AABB included), zero grid samples
  differing. After the rewrite the same dump from the new `world.js` diffed
  against the fixture at zero.
- [x] **`world.js` builds from a description.** `adoptLayout(desc)` refills
  `seats`/`colliders` (converting to `THREE.Box3` at the boundary) and re-aims
  the exported stand-point `Vector3`s; `buildWorld(scene, venueId)` calls it
  first and draws the rest from the same object. `addSeat()` and
  `blockCollider()` are gone. **`day.js` reads its six ring positions from
  `currentLayout().stations`**, and `rebuildStations()` re-reads them.
- [x] **A walkability invariant, asserted.** `validate(desc)`: every seat's
  approach and every stand-point inside `inBounds()` and outside every
  collider, the door inside the room and the exit outside it, each doorway's
  centre line walkable from the room into the kitchen 5 cm at a time, and each
  doorway within the kitchen's span. Asserted for every description in
  `LAYOUTS`.
- [x] **Reintroduced the bug**, five ways, each failing at the assertion whose
  comment claims it: a table on stool 1's approach — `cornerTap validates:
  seat 1 (bar) approach (-5.6, -2.4) is not walkable` (and the tap station,
  which the same table covers); the doorway a metre east — 16 corridor samples
  disagree with the fixture; `blockBox` ignoring rotation — crate2's two edges;
  tables before stools — 30 seats out of order; the corridor band dropped from
  `inBounds` — 8 samples and every description's doorway "does not join the
  room to the kitchen".
- [x] **`tools/browser-check.mjs`**, hand-run, 25 checks in real Chromium: the
  page's `seats`, `colliders`, stand-points and `inBounds()` are the derived
  ones on boot, after "New Game (wipe save)" and after a dev warp, with no
  page error. It caught the phase's one real bug: the first `day.js` draft
  keyed the door and real-estate stations as `ring: "doorRing"` and the
  constructor then assigned the torus mesh to `st.ring`, so the first rebuild
  threw `Cannot read properties of undefined (reading 'x')` with all 448 Node
  assertions green.

*Leaned on:* `world.js`, `day.js`. *Save:* none. *Model:* **Claude Fable 5.1**.
*Left as literals in `world.js`:* TV, pendant, corkboard, neon and kitchen
shelf positions, relative to `ROOM` — none has a collider or a stand-point.

## Phase 2 — Four rooms, one ladder — **SHIPPED**

**Thirty-four thousand dollars buys you the same six four-tops.**

The ladder is real — a Real Estate desk, a cash gate, one-way leases, dark
nights, rent that scales — and the payoff is a bigger multiplier on a number.
With phase 1's format in hand this is authoring: four descriptions, each with
the fit-out its `VENUES` blurb already promises. The Fieldhouse's second stove,
Midtown's three-tap wall and the flagship's three stoves are all written down
and none of them exist.

**Shipped in three increments (PRs #170, #174 and #176).** What each did:

- [x] **Three of the four descriptions.** `FIELDHOUSE` (20×13 m, 8 stools,
  9 four-tops, 2 stoves, 4 taps, 44 seats), `MIDTOWN` (24×15 m, 10 stools,
  12 four-tops, 2 preps and 2 stoves, a 6-tap draft wall, 58 seats) and
  `FLAGSHIP` (28×18 m, 12 stools, 16 four-tops, 3 preps and 3 stoves, 8
  taps, 76 seats), each the same plan as the Corner Tap — bar west, kitchen
  east behind the north wall, door mid-south — so no wall stands between the
  door and a stool before Phase 3 gives NPCs a path.
- [x] **Midtown's second room (increment 2).** A description holds more than
  one floor rectangle now: `annexes` is a list of them, each with its own
  ceiling height and the hall wall it opens through, and `areasOf()` is what
  `inBounds()`, `unreachable()`, `navGrid()` and the shadow cameras read
  instead of naming the hall and the kitchen by hand (#194). The doorway band
  through the shared wall is derived, not authored (#195), the wall is drawn
  from `wallSegments()` as spans and a header rather than one plane, and the
  north wall stays the kitchen's (#196). Midtown's back room is 6×8 m under a
  3.2 m ceiling off the east wall, with three four-tops **moved** into it
  rather than added, so the ladder is still 30 / 44 / 58 / 76 (#197).
- [x] **The flagship's mezzanine (increment 3).** A description carries
  `mezzanines`: raised rectangles inside the hall, each with a deck height
  and a stair rectangle that climbs to it, kept out of `annexes` because an
  annex is behind a wall and a mezzanine overlooks the room (#198).
  `floorYAt(desc, x, z)` is the one place the floor stops being 0, and
  seats, colliders, stand-points, the crew's homes and the cook line carry
  the floor under them. One step rule — a riser (`STEP_H`) or `MAX_SLOPE`
  per metre, whichever is more, over both halves of a span — is the rail,
  the panelling under the deck and the stair's sides, applied at the body's
  radius by `inBounds()` and by the grid's neighbours, the sweep, the
  string-pull and `nearestCell()` alike (#199). Every walker and the
  player's eye read their y off the floor after every step (#200). The deck
  is 1.6 m over the hall's south-east corner up a 2.6 m stair beside the
  door; the three four-tops that stood on that corner moved up, so the
  ladder is still 76 (#197). *Reintroduced the bug*, 21 ways, listed in
  `HISTORY.md`'s entry; the two that taught something were the rule
  compared per sample (A* took a diagonal onto the stair's side that the
  string-pull refused) and a 0.25 m `STEP_H` (a server popped 22 cm in one
  frame).
- [x] **`VENUES[].seats` is derived.** `seatsFor(LAYOUTS[id]).length`, so the
  Real Estate card and `beginNight()`'s cap read the same list. 30, 44, 58,
  76, asserted monotonic in both suites.
- [x] **Stations, lights and TVs follow the room.** Six rings per description
  (Phase 1), `rebuildStations()` moving them (asserted in Chromium for every
  rung), `stations.spawn` replacing the camera literal, `stations.crewHome`
  and `stations.cooks` replacing `main.js`'s idle-server spread and cook line
  (the old cook line put a cook inside the Fieldhouse's prep counter), TVs as
  `{ wall, at, y }` derived through `tvMount()`, pendants as a list. The
  neon, door frame, corkboard and kitchen shelf derive from the door, promo
  station and kitchen. Every fit-out block carries a `kind`, so a room's
  stove count is its description's and nothing in `world.js`.
- [x] **The upgrade table has its tier gates back.** `UPGRADES[].tier` (the
  2D build's: Premium Screens and the Craft Tap Wall need the Fieldhouse),
  `upgradeGate(c, id)` names the room, `buyUpgrade()` refuses with it, and the
  panel disables the button and says which room. The gate is on buying, not
  owning (#187).
- [x] **The suite pins every room.** Phase 1's invariant across all four,
  plus a flood fill from the door on a 0.25 m grid that reports every seat
  approach, station, idle-server spot and cook spot it cannot reach; seat
  count, stoves, taps and floor area monotonic up the ladder; no two
  proximity stations within 1.6 m; every TV on a wall that exists, within its
  span, below the ceiling; every pendant inside the room. *Reintroduced the
  bug:* a crate across each room's doorway leaves every kitchen point walkable
  and unreachable, and only the sweep sees it (six problems, `station stove
  cannot be reached from the door` first); a flagship table walled in on four
  sides has four unreachable seats; the sweep deleted from `validate()` fails
  those five assertions and nothing else; the spacing check deleted fails the
  one assertion that names it; the gate deleted from `buyUpgrade()` fails four
  in `smoke-campaign.mjs`, the first reading `the gate refuses the sale by
  name (undefined)`. One break that did *not* fail is on record: a Fieldhouse
  table at (2.9, −5.0) looked like a doorway block and was not — its box
  stops 1 cm short of the corridor mouth — and the suite was right to pass.
- [x] **`tools/browser-check.mjs`** grew to 58 checks: after the flagship
  warp it warps to the Fieldhouse, Midtown and back to the Corner Tap, and at
  every rung asserts the seats, colliders and stand-points are the derived
  ones, the camera sits on `stations.spawn` at 1.62 m, and the six rings sit
  on their stations. `main.js` exposes `window.__fq = { camera, day, player }`
  for it and nothing else reads it.

- [x] **The suite pins the second rectangle too (increment 2).**
  `smoke-layout.mjs` 103 → 140 and `smoke-nav.mjs` 89 → 103: the hall's east
  wall as three spans with the header in the middle, the back room's ceiling
  under the hall's, twelve stools behind a doorway that every route from the
  door crosses inside the gap, and a crate in that gap taking exactly those
  twelve out of the offer and nothing else. `tools/browser-check.mjs` 89 → 105
  measures what `world.js` actually built: the annex floor and its own
  ceiling, every east-wall span half a thickness outside the room, the Corner
  Tap's east wall still the single plane it always was, pendants hanging off
  the ceiling they are under, both shadow cameras reaching the far wall, and a
  server carrying a ticket from the pass through the doorway to the back
  room's furthest stool at 0.000 m of penetration.

*Leans on:* phase 1's `layout.js`, `campaign.js`'s `VENUES`, `day.js`.
*Save:* none — `c.venue` already selects the room. *Model:* **Claude Opus 5**
named; increment 1 worked under Claude Fable 5.1, increment 2 under Claude
Opus 5, increment 3 under Claude Fable 5.1.

## Phase 3 — Feet that find the door — **SHIPPED**

**Patrons walked through the tables, and in one open room nobody noticed.**

`stepToward()` moved a mesh along the straight line to its target and consulted
nothing. There were colliders; the player collided with them; no NPC ever had.
Phase 2's rooms were kept to one rectangle each for exactly this reason.

- [x] **A nav grid in `layout.js`.** `navGrid(desc, r)` rasterises the floor on
  `unreachable()`'s 0.25 m lattice with every collider inflated by `WALKER_R`
  (0.25 m — a patron mesh is a 0.2 m cylinder), memoised per description and
  radius. A* over eight neighbours, a diagonal refused unless both its
  orthogonals are open, then a string-pull that drops every waypoint the walker
  can already see past: a straight shot across open floor comes back as exactly
  its two endpoints, asserted. `pathBetween(desc, from, to)` is the wishlist's
  name for it; `pathToward()` is the same planner with the honest answer.
- [x] **`Patron` and `Server` follow a path.** `Route` in `patrons.js` holds
  the queue, `aim()` replans when the target has moved 0.6 m (a server chasing
  a patron who has not sat down yet), and `step()` walks each leg with
  `stepToward()`, spilling what is left of a step into the next leg so a corner
  does not cost a frame. Both classes face their current waypoint rather than
  their target.
- [x] **A failed path is a real answer.** `world.js` hangs `reachable` on every
  seat from `reachableSeats(desc)`, and `freeSeat()` refuses to offer a false.
  `pathToward()` never returns nothing: when the floor does not join the two
  points it reports `complete: false` and a route to the nearest point it does
  reach, so a patron with no route to the door leaves by the nearest exit
  instead of standing on the floor all night. A patron whose stool goes
  unreachable mid-walk hands the stool back and leaves (`strand()`).
- [x] **The pathological cases, in the suite.** `test/smoke-nav.mjs`, 89
  assertions: a path into a walled-off region is null; a path from inside a
  table's box is a leg out and then a route; every stool in every room has a
  route from the door and from both passes; the flood and the planner agree on
  every stool; 200 seeded random pairs per room all return a finite route from
  the point asked for, and no middle leg of any of them is inside the
  furniture. `navProblems(desc)` is folded into `validate()`, so a new floor
  plan is authored against the walker and not only against the geometry.
- [x] **Reintroduce the bug.** Five breaks, each caught by the assertion whose
  comment claims it, from a green baseline of 598 Node assertions: the collider
  inflation deleted (12 fail, the route shaves a four-top by 0.088 m); the
  diagonal corner rule deleted (3 fail, the random-pair clearance in three
  rooms); the string-pull deleted (2 fail, the straight shot comes back as 11
  points); `complete` forced true (5 fail, every "no route" assertion); the nav
  check dropped from `validate()` (1 fail). In the browser, `Patron` put back
  on `stepToward()` fails the four walk checks at 0.66–0.74 m of penetration —
  a body through the middle of a table.

*Leans on:* phase 1's `layout.js`, `patrons.js`, `world.js`'s colliders.
*Save:* none. *Model:* **Claude Fable 5.1** named; worked under Claude Opus 5.

## Phase 4 — The texture diet — **SHIPPED**

**A first visit downloads 66 megabytes of JPEG to look at a bar.**

`textures/` is 27 files and 69,218,191 bytes, all nine sets used by
`buildWorld()`, so all 27 land on the first room whether you play a night or
not. Frame rate is fine and measured (round 1, real headed Chrome, 1320×800:
median 6.9-7.0 ms, p95 21.1 ms at 29 patrons) — this is a *load* and
GPU-memory cost, and neither has ever been measured. The constraint shaping the
whole phase: zero offsite requests, no build step, so every byte is a file
checked in here and produced offline.

- [x] **A resolution tier chosen at load.** `js/textures.js` is the registry
  and the rule: `pickTier()` takes the `?tex=` override, then `saveData`, then
  dpr ≥ 2 with `maxTextureSize` ≥ 8192 and a backing store ≥ 2560 px wide for
  2k, and 1k for everything else (#201). `materials.js` chooses once, in
  `initTextures()` before the first `mat()`, and fetches
  `textures/<key>/1k/<slug>_<map>_1k.jpg`. The 404 fallback is untouched.
- [x] **The 1k set, generated offline and checked in.** `tools/make-textures.mjs`
  (sharp, Lanczos-3, mozjpeg): 27 files, 5,076,840 bytes against 69,218,191,
  13.6×. (Retired into `Tools/board-check/asset-pipeline.mjs` on
  2026-09-24, #622; the README has the command.)
- [x] **Normal maps as JPEG, where it showed.** The damage was 4:2:0 chroma
  subsampling on the tangent channels, not the container. Measured on a 1024²
  reference: 4:4:4 at q88 takes the plaster normal's R error from 6.92 to 5.11
  RMSE for 363 KB against 190 KB; WebP q88 sat between on both axes and would
  have been a second format; KTX2 was not measured — no encoder offline, and a
  700 KB transcoder before the first texture (#202). Normals are 4:4:4 q88,
  everything else 4:2:0 q85.
- [x] **A loading state.** One `THREE.LoadingManager` behind the
  `TextureLoader`; the start overlay's last line counts to `27 / 27 at 1k —
  ready.` and names the missing ones if any 404. `window.__fq.textures` is
  the same status for scripts.
- [x] **Measured.** `tools/measure-load.mjs`, CDP-throttled, per tier, exits
  non-zero if a tier fails or 1k is not 5× lighter: at 20 Mbps, 1k is 4.85 MB
  on the wire and fully textured at 5.02 s; 2k is 66.02 MB and 30.86 s. First
  rAF 0.10–0.11 s either way; 158 meshes, 9,878 triangles in the Corner Tap,
  by a `window.__fq.scene` traverse and not a `render` hook.
- [x] **Reintroduced the bugs.** Seven, each caught by the assertion whose
  comment claims it: a 1k file deleted (1 fails), the dpr rule inverted (3),
  `saveData` ignored (1); in the browser, the loader taking 2k regardless (4),
  the `TextureLoader` built without the manager (3), `mat()`'s cache deleted
  (3), the line's arithmetic changed (1). The cache break taught one thing:
  the first draft counted requests on the wire and stayed green at 741 loads,
  because Chromium's memory cache answers a repeated URL without a request.
  The assertion now reads the manager's count and says why (#147).

*Leans on:* `materials.js`, `index.html`'s start overlay, the README's texture
table. *Save:* none — a chosen tier is a per-device fact, not campaign state.
*Model:* **Claude Opus 5** — asset conversion and a load-time heuristic, both
verifiable by looking. *Shipped 2026-09-07 under Claude Fable 5.1.*

## Phase 5 — The suite runs on every pull request — **SHIPPED**

**393 assertions that run when somebody remembers to run them.**

`.github/workflows/` has one per-project job and it belongs to the school
generator. This project's tests are the cheapest CI in the repo — no browser,
no dependency, two `node` invocations, and both already
`process.exit(fail ? 1 : 0)`, so the only missing piece is the YAML. "Merged
with CI green" is currently a promise nothing checks.

- [x] **`.github/workflows/fourth-quarter-ci.yml`.** Node 22, path-filtered
  on `Projects/fourth-quarter/**` and the workflow file, on pull requests and
  pushes to main, one `concurrency` group. `smoke-engine` and `smoke-campaign`
  are two named steps, so a failure names which one.
- [x] **A third step that runs whatever else is in `test/*.mjs`**, one process
  per file, skipping the two above; a suite a later phase adds runs from its
  first commit and fails the job naming the file.
- [x] **Reintroduce the bug.** `ok` in `smoke-engine.mjs` made to fail every
  assertion: exit 1. Restored, and the loop over the other files exited 0. The
  path filter fires on this phase's own PR because this file changed in it.

*Leans on:* `test/*.mjs`, `.github/workflows/school-generator-ci.yml` as the
worked example. *Save:* none. *Model:* **Claude Opus 5** — test wiring around
an existing pattern.

## Arc two — the season

Arc one builds the place; arc two builds the reason to keep opening it. A MAFA
season the bar lives inside, regulars who notice whether you stocked their
usual, a rival across town, nights that interrupt you with a decision, and
finally a way to lose the whole thing. The 2D original is the reference for all
four — 1,956 lines of working, balanced systems — which makes this porting with
judgement rather than design from scratch. **Read it; do not copy it.** Its
numbers were balanced for a click-through night, and this game has a floor you
walk. Same terms as arc one: **Claude Opus 5 unless the phase is a new pure
model layer with silent failure modes or a save shape everything downstream
inherits**, every phase names its model, and finished means merged with CI
green and a closing report naming the next phase and its model.

## Phase 6 — The league has a season — **SHIPPED**

**"Game night" was `weekday() in ["Thu","Sun"]` and the result was a coin flip.**

The TVs ran a fake broadcast, the Mules won 55% of the time, and nothing
remembered. The 2D build runs 14 weeks across eight named teams, seeds a
four-team bracket, plays semifinals Thursday and Sunday, crowns a champion,
goes dark for an off-season and starts again with rent and wages nudged up.
That is the biggest source of "why is tonight different from last Tuesday"
available for free, and it is the spine the next three phases hang off.

- [x] **`js/league.js`, pure, with `test/smoke-league.mjs` (84).** Eight
  teams, a double round-robin dealt off a seed, `records()` and
  `standings()` derived from the results on every call, `phaseOf()` /
  `weekOf()` / `seasonOf()` as arithmetic on the day number, and results
  rolled off the engine's own `mulberry32` stepped over the league's saved
  state (#203, #204). The 2D build's `S.league.week` pointer and stored `w` /
  `l` counters were not ported: a pointer can drift from the calendar and a
  counter from the results, and neither can here.
- [x] **A season in the save, additive.** `c.league` written by
  `newCampaign()` off a random seed, rebuilt in `repairCampaign()` off a seed
  that is the day when it is missing or fails `validLeague()`, and in either
  case `syncLeague()`d to the campaign's day — a day-40 save from before the
  league existed loads into week 5 of season 1 with its 22 results behind it.
  Key and version unchanged (#36, #37).
- [x] **The calendar reads the fixture list.** `isGameNight()` is "the Mules
  play tonight"; `forecast()` reads `tonight(c).crowd`, a table that puts the
  final over a semi over the Sharks over a plain game over a game the Mules
  are already eliminated from, with the other three games of the week on the
  screens for less (#205). The Mules' night rotates Thursday, Sunday, Sunday,
  Monday.
- [x] **The broadcast agrees with the league.** `drawBroadcast()` prints the
  real opponent, the pregame line says home or away, the standings are on
  every screen for the first third of the hour after Q2, and the Theme panel
  at the corkboard carries the table with the Mules' row lit, this week's
  four fixtures with tonight's marked, the champion and past champions. The
  result is the engine's at the league's odds (`winProb`, 0.53 home ± four
  points a game of streak) and `settleNight()` writes it into the fixture
  list, so the TV, the box score and the standings hold one result (#204).
  The box score's game line names the opponent and the score, and says so
  when it was a semi or the final.
- [x] **The suite pins the shape.** A full season is exactly 14 regular weeks,
  every team at 14 played, the semis seeded 2 v 3 Thursday and 1 v 4 Sunday
  from the top four, the final the Sunday after between the two winners with
  the higher seed hosting, a champion written to history once, a finite
  off-season, and season 2 opening on a Monday with fresh fixtures; two
  leagues seeded the same are byte-identical at day 200 and different seeds
  are not; the invariant holds after a jump to season 4 and after a walk back
  to day 50; the `stakes()` boundaries are rigged and tested on both sides.
- [x] **Reintroduced the bugs.** Fifteen in Node, each caught by the
  assertion whose comment claims it, from a green baseline: the bracket's
  week read off the calendar's season rather than the stored one (2 fail),
  the settling flag ignored (1), bracket games counting in the standings
  (1), "eliminated" and "clinched" each off by one (1 each), the rivalry
  branch gone (2 across two suites), the Mules always on Thursday (4), the
  weekday rule back in `isGameNight()` (2), `forecast()` back on 1.5 (1),
  repair not syncing (3), the engine's result dropped at settlement (1), the
  engine ignoring `winProb` (1), the champion never written to history (6),
  the seeds the bottom four (1). One more, `playGame()` marking a game played
  before rolling it, is caught by both suites dying of a `TypeError` in
  `records()` rather than by an assertion; the exit code is non-zero and the
  stack names the line, and it is recorded here because #34 says to say so.
  In the browser, four: `main.js` dropping the league's odds (1), the
  halftime screen never shown (1), the Mules' row not lit (1), the broadcast
  naming the old Sharks whoever plays (1). The third of those also tripped
  the two halftime assertions once, because the harness read the broadcast
  400 ms after moving the clock while a site-wide check was running beside
  it; every wait in that group is now on the state the loop writes, with a
  15 s ceiling that fails the assertion rather than the run.

*Leans on:* `campaign.js`'s calendar, `engine.js`'s game beats, `world.js`'s
`drawBroadcast`, `day.js`'s Theme panel. *Save:* additive `league` record,
defaulted in `repairCampaign()`. *Model:* **Claude Fable 5.1** — a new pure
model layer plus a save shape every later phase reads, where a wrong bracket
stays silent for fourteen in-game weeks. *Shipped 2026-09-08 under Claude
Fable 5.1, in one session: sized 2+, and every bullet closed, so the row is
closed rather than left open for an increment that has nothing to do.*

## Phase 7 — Regulars, and the bar across town

**Shipped in two increments. The books remember you (increment 1), and a
regular is a person on the floor (increment 2).**

Increment 1 built `js/regulars.js` and wired it through `campaign.js`: named
regulars with a usual, a team and a loyalty number, reputation as one number
0-100 in the score bug, and The End Zone across town as a buzz that drifts
against it. Who is in tonight is a pure function of the day (#207), the
day-one forecast is unchanged (#208), the rival has no panel and a floored
drag (#209), a regular at zero is remembered for six names and can be won back
as themselves (#210), and a dark night costs standing (#211).

Increment 2 put them on the floor: a regular comes through the door as a
spawn from the engine's own arrival stream during hours 1-3, through the same
seat gate as a walk-in (#212); wears a nameplate, takes a stool at the bar and
orders the usual, or is snubbed once on the floor when the shelf is bare; and
the boss can walk up and put the first round on the house — $0 on the ticket,
the tip on the shelf price, four loyalty at close (#214). The floor reports
three id lists at close and the books read the one only the floor can know
(#213). `HISTORY.md`'s two Phase 7 entries have the whole of it.

- [x] **Regulars in `campaign.js`, ported not copied.** A cap that grows with
  the tier (3, 5, 7, 9), the show roll weighted by loyalty, by whether their
  team is on tonight and by reputation, loyalty moving on service rate, room
  mood and stock-outs.
- [x] **A regular is a person on the floor.** A named patron mesh with a
  nameplate, a stool at the bar, the usual pre-filled on the ticket, and the
  first round on the house at the press of E. `patrons.js` takes a `regular`
  on the Patron constructor; `beginNight()` hands `regularsIn()` to the
  engine, and the arrival stream is where they come from, so the seat cap and
  the crowd number stay honest.
- [x] **Reputation, one number, honest about what it does.** Applicant
  quality, crowd multiplier and regular retention, all three, and it is in the
  score bug beside cash.
- [x] **The rival bar.** Buzz drifting nightly against `rep`, crowd drag when
  it outruns you, and one line in the day ticker. No rival panel. Both records
  additive in the save, defaulted in `repairCampaign()`.
- [x] **The suite covers the drift, and the floor.** `test/smoke-regulars.mjs`
  (98), `smoke-engine.mjs` (223), and `tools/browser-check.mjs` 162 → 193.

*Leans on:* phase 6's league (a regular's team plays in it), `campaign.js`,
`patrons.js`. *Save:* additive `regulars`, `regularsLost`, `rep` and `rival`,
all in; nothing new for increment 2. *Model:* **Claude Opus 5** — a port from
a working, balanced reference onto an established save pattern, with a suite
around it.

## Phase 8 — The night has moments

**Shipped 2026-09-08 under Claude Fable 5.1 (PR #187), in one session.**

**Eight sim hours, and the only thing that ever interrupts you is a ticket.**

The 2D build has 21 event cards with conditions, cooldowns and weights: the tap
line blows, a screen dies with the game on, the health inspector walks in
during the rush, the rival owner offers you $500 to give up the title fight.
In a click-through night they are a dialog. Here they can be a person walking
through the door and standing in front of you, which is the whole argument for
the 3D build existing.

- [x] **`js/events.js`, pure, with its suite.** Nineteen cards ported with
  the `when`/`cd`/`weight` shape intact; the two about distributors were not
  on the table, because a card whose condition names a system this build
  does not have is a card that never fires (#215). They came back with the
  supply houses on 2026-10-06 (#905), so the table is all 21. `eligible()` respects the
  save's cooldowns, tonight's fired list and every `when`; `rollMoment()` is
  the 2D build's hour roll (hours 1-6, a budget of 0-3 off the chaos roll, a
  40% coin, then a weighted pick); `resolveChoice()` returns effects as data
  and writes nothing. `test/smoke-events.mjs`, 121 assertions.
- [x] **Effects the engine already understands.** `EFFECT_KINDS` names
  twelve: cash into the night's take (`eventNet`, in `summary().total`),
  mood and stock onto the floor now, `crowd`/`crowdPct` as a `clearOut`
  event the floor acts on, rep, loyalty and buzz carried to the books, three
  night flags (`tapBroken` 86s the beer, `tvBroken` thins a game night's
  draw and the next round to 70%, `soundBroken` to 85%), a raise, a walkout
  (`staffQuits` event now, off the payroll at settlement), and a wager
  settled at the final. The two things the 2D build only said in a line
  ("fewer folks stick around") are numbers here (#217).
- [x] **A moment on the floor, not a modal.** `js/moments.js`: a card is a
  person who walks in from the door to the card's stand-point (a light coat,
  a nameplate, the boss's marker cone in event red) or a lit prop there (the
  tap, the screen); a floor ring marks it either way. In reach, the prompt
  names the card and E opens its choices as the management panel. The sim
  keeps running underneath; Esc walks away and the card keeps waiting; last
  call resolves it to its first option and the box score says nobody
  answered (#216). Cooldowns survive the night in the additive `eventCd`
  record, written at settlement from the floor's `resolved` list, so the
  inspector cannot come three nights running.
- [x] **The suite pins the picker.** Nothing fires on cooldown, fired
  twice, at hour 0 or 7, or past the budget; every card's share of 10,000
  seeded draws is its weight's share within 1.5 points; every choice's
  effects apply exactly once and a second answer applies nothing; an
  unresolved moment at last call resolves to its first option, marked
  `auto`. In the browser (`tools/browser-check.mjs`, 193 → 224): the
  inspector in from the door with a nameplate, walking to the kitchen pass;
  the prompt; the panel with the sim advancing under it; the answer's $200
  and 5 rep in the engine's ledger and the cash on the score bug; the tap as
  a prop that 86s a full keg; the rowdy fans clearing six bodies off the
  seats without a walkout; the legend left hanging and resolved at close;
  four cooldowns in the save.
- [x] **Reintroduced the bugs (#34).** Sixteen in Node, each caught by the
  assertion whose comment claims it: the cooldown dropped (4 fail), the
  fired-tonight check dropped (2), the hours ignored (1), the budget ignored
  (3), the weighted pick gone uniform (2), a moment answerable twice (4),
  last call leaving one hanging (2), cash dropped (5), `tapBroken` ignored
  (1), the wager never settled (2), the roll asked while a card waits (1),
  a dead screen drawing a full room (3), cooldowns never written (2), the
  quitter off the payroll before wages (6), the card's rep never landing
  (1), repair skipping `eventCd` (1). The last-call break first crashed the
  suite on `moments[0]` rather than failing it; two lines guard the length
  now. Five in the browser, listed in `HISTORY.md`.

*Leans on:* phases 6 and 7 (half the conditions reference the season, the rival
and the regulars), `engine.js`, `day.js`'s panel. *Save:* additive `eventCd`
map. *Model:* **Claude Opus 5** — a content table and floor wiring over an
event pipeline that already exists. *Worked under Claude Fable 5.1.*

## Phase 9 — A night you can lose — **SHIPPED**

**Shipped 2026-09-08 under Claude Opus 5 (PR pending), in one session. This
closes the last open Fourth Quarter phase.**

**The cash number turned red and then stayed red, forever, and you kept
playing.**

Spoilage answered "why is day 40 harder than day 4." Nothing answered "and then
what." `settleNight()` will happily take cash to negative ten thousand and roll
tomorrow's applicants. This is the still-open half of README roadmap item 2,
and it is deliberately last: it needs the season to have stakes, the rival to
apply pressure, and the events to be able to sink you.

- [x] **A loss condition, and the question answered.** Q23 had been raised
  three times and blocked four rounds; locked **#219** answers it. A night
  whose books close below `LEASE_FLOOR` ($0, the number the HUD already turns
  red on) is a missed night, and `LEASE_STRIKES` of them in a row takes the
  lease. One night back in the black clears the count outright — a landlord
  counting consecutive misses, not a ledger of every bad night in the run.
  The warning lands on strikes 1 and 2, in the ticker, on the box score's
  Lease section and on the Tonight panel before the night that could spend it;
  the eviction lands on 3. Dark nights count, which is the one way a venue
  move can bankrupt you mid-move.
- [x] **A recovery arc, not a game over** (#220). `evictLease()` walks
  `VENUE_ORDER` backward through the same list `moveVenue()` walks forward:
  the smaller room's move-in nights come due (at least one, because moving
  *out* is a move and the Corner Tap's own count is zero), gear the smaller
  room has no wall for comes off with its upkeep, the regulars over the
  smaller cap stop coming through the same `pruneToVenueCap()` a load uses,
  and the debt is written off against the seized deposit — the till floors at
  `RECOVERY_CASH` ($300) rather than reopening at minus eleven hundred and
  evicting again three nights later. Only an eviction from the Corner Tap sets
  `failed`, because there is no rung below it.
- [x] **The books stopped pretending** (#221). One `billsFor(c)` returns
  wages, rent, upkeep and their total; both settlements spend it. A theme
  stays out of it on purpose — an optional spend on an open night, and a
  closed night cannot buy one.
- [x] **A real ending screen.** The box score grows a Lease section on any
  night the landlord had something to say, and a Run section when the run is
  over: nights survived, best night, lifetime net, furthest you got,
  evictions, reputation and the roster at the end. `runSummary()` reads
  `stats.bestTier`, the high-water rung rather than the current room, so a run
  that climbed to the flagship and got evicted back still says the flagship.
  The one campaign-eraser in the game lives on that screen, and only there —
  the save bar's "start over" is still off all three of its mounts, because a
  run that has failed is the one case that argument does not cover. Reloading
  into a failed save finds the same numbers on the door's own panel.
- [x] **`strikes`, `failed`, `stats.bestTier` and `stats.evictions` are
  additive** (#222), defaulted in `repairCampaign()`; a count past the limit
  clamps rather than evicting on load, only a literal `true` is a failed run,
  and `bestTier` is floored at the room the save is actually in. No key
  change, no version bump (#36).
- [x] **Reintroduced the bug, seventeen times** (#34), each break caught by
  the assertion whose text claims it. Three of them first left the suite
  green and the assertions were rewritten until they did not: the threshold
  raised above starting cash was caught only by a check on the constant, the
  move-out night's `Math.max(1, ...)` was invisible on a rung whose own count
  is already 1, and a dropped upkeep line was invisible on a campaign with no
  gear installed — which is exactly how two hand-written copies of a sum stay
  wrong for a phase.

*Counts:* `test/smoke-campaign.mjs` 241 → 293, Node total 1,274 → 1,326;
`tools/browser-check.mjs` 224 → 261.

*Left:* nothing of this phase. Sized 1; closed in one session. Everything
under "What this leaves for a later arc" below is still open, and this project
has no ranked phases left.

## Blender assets (from 2026-09-25; B1 shipped in PR #454, B3 in PR #459, B4 in PR #463)

Blender-made assets rank above everything else (HISTORY.md #642). The plan
every Blender row shares, including where Blender runs and what `common.py`,
`budget.json` and `validate.mjs` are, is [`BACKLOG.md`, "Blender assets: the common plan"](../../BACKLOG.md#blender-assets-the-common-plan).
A row gated `blender` runs on huginn or Devon's Windows machine, and one gated `blender-gpu` on the Windows machine only (#707); a session without
`blender` on PATH skips it and takes the next row.

**B1. The pipeline. Shipped 2026-09-28, PR #454** (#686 to #688; rank 3, ¼, Opus 5.5,
gate `blender`). `tools/blender/` holds The Fourth Quarter's own copy of Blue
Hour's `common.py`, `validate.mjs` and `.gitignore` as they stood at 0038881
(#643), pinned to Blender 5.2 (5.2.2 LTS, the Steam install), with `bar.py`
(the pack script, the wooden crate its sample) and `budget.json`.
`validate.mjs` runs in `.github/workflows/fourth-quarter-ci.yml` on its own
line, 19 checks, and `test/gltf-loader.mjs` loads every model `budget.json`
names (15 to 23 checks). The crate is `models/bar/crate-wood.glb`: 240
triangles, 19,836 bytes, box 0.550 x 0.500 x 0.550 m against the `crateWood`
block's 0.55 x 0.5 x 0.55, one `flat-crateWood` material, colour `#5a4632`
in the vertices. Three runs, one hash. Run from this folder:

```
blender -b --factory-startup -P tools/blender/bar.py -- [item ...]
node tools/blender/validate.mjs
```

**The style sheet**, as decided. `budget.json` holds every number:

| Class | Members | Triangles | Bytes | Longest side |
| --- | --- | --- | --- | --- |
| `fixture` | stove, prep, crate, stool, table | 1,500 | 200,192 | 2.6 m |
| `counter` | counter pieces, kick, shelves, sill | 800 | 110,592 | 2.5 m |
| `bottle` | back-bar bottles, cans | 150 | 27,392 | 0.5 m |
| `frame` | cork board and frame, TV frame, door frame | 300 | 46,592 | 2.5 m |

- **Scale.** Every piece is built in metres at the box `js/world.js` gives
  what it replaces, at the Corner Tap's numbers, and held to 10% per axis. The
  fit-out's `w`, `h`, `d` are the same in all four rooms, so the wiring row's
  scale of `f.w`, `f.h`, `f.d` over the file's box is 1 wherever a room keeps
  them, and a piece shows at its true size with no scale at all. Colliders stay
  derived from the description; nothing is measured off a mesh. The counter is
  still two end pieces and a middle that repeats or stretches to
  `desc.bar.len`, which is B3's to build.
- **Frame.** Origin at the centre of the base, `y = 0` the floor. The front
  faces +Z in the file: glTF's own front, and the side a fit-out block at
  `rotY` 0 shows the room (the stove's burners, the counter's customer face),
  so `f.rotY` goes on as it is, with no half turn. A wall-hung piece faces +Z
  and takes its wall's `ry`.
- **Materials.** Every material is one of two kinds, and `validate.mjs`
  fails anything else. A key of `MATS` in `js/textures.js` (`barTop`, `metal`,
  `leather` and the rest) is a slot the game fills with its own tiered `mat()`
  by name; it carries `MATS`'s placeholder colour, roughness and metalness,
  and UVs box-projected so each side of the piece's box spans 0 to 1, as the
  `BoxGeometry` the repeats were tuned on does. `flat-<what>` is what
  `flat(0x...)` makes: white, the colour in `COLOR_0`, roughness and
  metalness as the `flat()` call gave them, which r160's GLTFLoader loads as a
  `MeshStandardMaterial` with `vertexColors` on and the wiring row leaves
  alone. The two kinds never share an object: the exporter writes `COLOR_0`
  on every primitive of a mesh once one material reads it, so a scratch stool
  with a leather top and a flat leg on one mesh gave the leather a white
  vertex colour. `common.mesh_object()` refuses the mix.
- **Palette.** 18 named colours, every `flat()` colour `js/world.js` draws the
  pack's pieces with: the wooden crate, the cans, the kick, five bottles, the
  tap, the cork, its frame, three notes, the door frame, the TV frame, the
  stool leg and the table leg. The burners are `glow()`, an emissive, and are
  not in it; how a model carries one is B3's call.
- **Triangles** as the table. **Bytes** are triangles x 128 + 8 KiB, the worst
  case of a flat-shaded triangle carrying its own three vertices (position,
  normal and float colour, 40 bytes each) and three 16-bit indices, plus the
  JSON chunk. **Longest side** is a sanity bound: the prep is 2.4 m, the door
  frame 2.3.
- **Textures: none** in any file. A keyed slot's texture is the game's, one
  set from the `fourth-quarter-textures` recipe (#622).

**What cost time, for B3.** Blender 5.2.2's exporter only looks through Base
Color for a colour attribute when `export_image_format` is not `NONE`
(`io_scene_gltf2`'s `__gather_base_color_factor`): with `NONE` the crate came
out 0.8 grey with no `COLOR_0` and a warning that its vertex colour was
unused. `common.py` exports with `AUTO`, and no material holds an image to
write. The crate is byte-stable with or without `canonical()` (boxes come out
of `create_cube` in a stable order), but #652 keeps it for the cylinders.

**B2. The GLTFLoader. Shipped 2026-09-25, PR #422.** GLTFLoader and
BufferGeometryUtils vendored unmodified from three@0.160.0 into `libs/addons/`
(#18's layout), byte for byte against the pack (#19) and against Bell to Bell's
copies. r160's loader names no SkeletonUtils. `test/gltf-loader.mjs`, port
8163, 15 checks, run by `fourth-quarter-ci.yml`'s `test/*.mjs` loop, which now
installs `Tools/board-check`. Since B1 it also loads every model
`budget.json` names.

**B3. The bar pack. Shipped 2026-09-28, PR #459** (#689, #690; rank 2, ½,
Opus 5.5, gate `blender`). `bar.py` writes 22 files to `models/bar/`, every
one inside 10% of the `world.js` box it replaces and every one through
`validate.mjs` (400 checks) and `test/gltf-loader.mjs` (170):

| File | Replaces | Material | Triangles |
| --- | --- | --- | --- |
| `crate-wood` | the `crateWood` block (B1's sample, unchanged) | `flat-crateWood` | 240 |
| `stove` | the `stove` block, not its burners | `metal` | 204 |
| `prep` | the `prep` block | `metal` | 84 |
| `crate` | the `crate` block | `metal` | 96 |
| `counter-mid` | one metre of the bar's `barLen` block | `barTop` | 60 |
| `counter-end` | the bar's end, 0.5 m, closed side +X | `barTop` | 72 |
| `kick` | one metre of the kick | `flat-kick` | 24 |
| `shelf-back` | one metre of the back-bar shelf | `barTop` | 24 |
| `shelf-kitchen` | one metre of the dry-goods shelf | `barTop` | 24 |
| `sill` | the pass sill at the Corner Tap's 1.9 m | `barTop` | 36 |
| `bottle-green`, `-amber`, `-violet`, `-blue`, `-gold` | one back-bar bottle each, five shapes | `flat-bottle` | 112 |
| `tap` | a tap handle | `flat-tap` | 84 |
| `can` | a dry-goods can | `flat-can` | 108 |
| `corkboard` | the cork, its frame and the five notes | `flat-cork` | 120 |
| `tv-frame` | a TV's frame, not its screen or light | `flat-tvFrame` | 72 |
| `door-frame` | the front door's frame, not its glow | `flat-doorFrame` | 60 |
| `stool` | `stool()`: a `leather` cushion, a flat steel child | both | 212 |
| `table` | `table4()`: a `tableTop` top, a flat pedestal child | both | 192 |

Three runs, one hash for all 22; `crate-wood.glb` is byte-identical to B1's,
because a new item goes at the end of `ITEMS` and no seed moves. Two calls
the rows needed:

- **The burners stay the game's** (#689). They are `glow()`, an emissive, and
  a model's colour is never emissive here, so `world.js` keeps drawing the
  four discs at `f.h + 0.01`. The stove's grates sit under their spots, their
  tops at the block's 0.95.
- **Anything `world.js` sizes from the room is a unit piece** (#690). The
  counter is two `counter-end`s (the west one mirrored, `scale.x = -1`)
  and `desc.bar.len - 1` metres of `counter-mid`; the kick and both shelves
  are one-metre pieces; the sill is built at 1.9 m. B4 repeats or stretches
  each along x. A middle carries no stile at its edges, so a run of them
  shows no doubled joint.

**What the wiring row needs to know.** Every file's origin is the centre of
its base, so a piece `world.js` centres on `y` goes in at `y - h / 2`. The
stool's leg starts 1 cm up in `stool()` and the file stands on 0, so its
box is 0.755 m to `world.js`'s 0.745. A wall piece (corkboard, TV frame,
door frame) faces +Z and takes its wall's `ry`: the corkboard and the door
frame are on the south wall, so `Math.PI`. The TV's screen plane still goes
0.05 in front of the frame's centre, 1 cm clear of its bezel. The notes are
seeded now, not `Math.random()` per build.

**B4. Wiring the bar. Shipped 2026-09-28, PR #463** (#695 to #697; rank 1, ½, Opus 5.5,
no gate). `js/pieces.js` loads all 22 files at the top of `world.js`, and
every fixture and stick of furniture is built from them: the fit-out blocks
at `f.w`, `f.h`, `f.d` over the file's box, the counter as two ends (the
west one mirrored) and a run of middles, the kick and both shelves as runs of
one-metre pieces, as many as divide the run most nearly (#696). A keyed part
wears the game's own `mat(key)`, put on at build time so `pickTier()` still
chooses the textures (#695); `mat()` names its material for its key. The
burners, walls, floors, joinery and lights are still the game's own.
`test/bar.mjs` (180, port 8169) fails a line a piece when a file is gone and
holds every piece to 2 cm of where the primitive builders stood in all four
rooms, from `test/fixtures/bar-builders.json` (#697).
`tools/browser-check.mjs` (261) finds the stools and tables by name, and
`npm run games fourth-quarter` is 45 of 45.

**What is left.** Nothing in this pack. The loaded geometry is shared and
never disposed, so a room rebuild adds meshes but no geometry, where the
primitives made new geometry every time and never disposed it either.

## What this leaves for a later arc

- ~~**Distributors, bulk pricing and par levels.**~~ Shipped 2026-10-06
  (#905). The 2D build's sprint 9: three supply houses that cut both ways,
  threshold discounts, loyalty spend. It is all in the Stock panel, which was
  already the busiest screen in the game and is busier.
- ~~**Staff as a simulated system.**~~ Shipped 2026-10-06 (#908). Hire,
  schedule, skill growth, fatigue, poaching by the rival, all behind a rota
  that is off until it is posted. It is in the Crew panel.
- ~~**Per-lot shelf life.**~~ Shipped 2026-10-06 (#909). Dated lots, the 2D
  build's nights, the Commercial Walk-In, behind a shelf that is undated
  until it is dated. It is in the Stock panel.
- ~~**A season that moves rent and wages.**~~ Shipped 2026-10-06 (#911). The
  2D build's creep, behind season terms that are month to month until they
  are signed. It is in the Real Estate panel. With it the back office is all
  here.
- **A performance pass.** Deliberately not phased: round 1 measured this in
  real headed Chrome (median 6.9-7.0 ms empty and at 29 patrons, p95 7.4 and
  21.1 ms, 24.6k triangles at peak) and the prompt file says not to re-measure.
  Phase 2's bigger rooms are the thing that could change that answer — measure
  then, by round 1's method, and only if a hitch shows up in play.
- **Mobile.** Documented unsupported on purpose, in the README, and that
  paragraph is a decision rather than a gap. Pointer lock plus WASD plus a
  timing bar is not a touch game; a touch version is a different project.
