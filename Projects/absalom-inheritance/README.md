# The Absalom Inheritance

An isometric CRPG on PF2e Remaster rules. Played at
[`/Projects/absalom_inheritance.html`](../absalom_inheritance.html) — that file is the shell
(chrome, CSS, element ids) and everything else lives here.

**The URL did not move.** The board links to `/Projects/absalom_inheritance.html` and so does
anyone's bookmark, so the page stayed where it was and only its insides changed. No board edit
was needed.

## Layout

```
absalom-inheritance/
  content/packs.json          the manifest: which adventures ship, and which one boots
  content/vault.json          the adventure: map, creatures, commands, items, lore, tuning
  content/proving-ground.json a second, deliberately tiny one — one room, one build, one golem
  content-authoring-guide.md  how to write another one
  js/rules.js                 PF2e math. Pure, RNG injected.
  js/world.js                 grid, line of sight and line of effect, A* with rules-legal diagonals
  js/templates.js             cone, burst and emanation, as grid squares. Pure, terrain-free.
  js/conditions.js            the condition catalogue, the two funnels, the tick. Pure, RNG-free.
  js/ai.js                    one creature's turn, decided. Pure: a view in, a choice out.
  js/content.js               load and validate a pack; refuse a broken one
  js/game.js                  the run: state, turns, the reaction bus, commands. Headless.
  js/save.js                  the gvb-save slot, and repair
  js/render.js                isometric canvas renderer, drawing frames from the two sprite sheets
  assets/sprites/             tiles.png and figures.png with their atlases, rendered in Blender
  tools/blender/              the sheets' pipeline: common.py, tiles.py, figures.py, budget.json,
                              and validate.mjs, the style sheet as a check (Node, no Blender)
  js/sound.js                 the sound bank: events to cues, synthesized in the browser, one mute
  js/ui.js                    panels, log, modals, keyboard, save bar
  js/main.js                  boot and wiring
  test/smoke.mjs              1,404 assertions
  test/balance.mjs            Monte Carlo playthroughs; reports per encounter and per area, and exits
                              non-zero out of band, on content nothing reaches, on drift from the baseline,
                              or when its second driver (breaks line of sight) settles no fight, in the
                              batch or in any one room of a full batch; --wear 25 adds a report-only
                              table of a hit-and-hide driver with the settling heal on and off
  test/baseline.json          the numbers the last commit measured, rewritten with --write-baseline
  test/autopilot.mjs          a competent player, shared by both suites
  test/sound.mjs              the sound bank under Node: the event-to-cue table, a recorded run replayed
                              through it, a fake AudioContext, the mute, blocked storage, no Web Audio
  test/sound-browser.mjs      the same on the real page: a live run's events reach their cues, the first
                              press resumes the context, the mute survives a reload
  tools/render-cues.mjs       every cue rendered offline, peaks and loudness measured (not a build step)
  test/browser.mjs            the surface, in headless Chromium: the hint bar, the log's colours,
                              the build's own colours on the heir, a keyboard that answers when it refuses,
                              four picker cards stacking to one column at 375px, a per-build
                              satchel in the inventory panel, the second buff's ring and
                              readout, ?pack= opening the second adventure off the same page,
                              and a sprite sheet that will not load stopping the boot
```

`rules.js`, `world.js`, `templates.js`, `conditions.js`, `ai.js`, `content.js`, `game.js` and `save.js` run under plain Node with no DOM.
That is what makes the two suites possible, and it is why nothing in the rules waits on a timer:
animation is `ui.js`'s problem, and a throttled or interrupted animation cannot desynchronise the
game from its own state.

## Running the tests

```
node Projects/absalom-inheritance/test/smoke.mjs
node Projects/absalom-inheritance/test/balance.mjs 2000
```

Both exit non-zero on failure. `balance.mjs` fails if the adventure stops being winnable, which
is not hypothetical — the build this replaced could not be finished on any seed. It runs and
reports every build in `pcOptions` separately, and fails if any one of them is out of band.

It reports more than a win rate. Every batch prints a row per encounter (how often it happens,
how long it lasts, what it deals and takes, and what share of all runs died in it), a row per
area, every reaction and condition by who and which, and one build × area matrix at the end. The
band is 45 points wide and cannot see a 3-point regression, so the numbers are also frozen in
`test/baseline.json` and compared every run:

```
node Projects/absalom-inheritance/test/balance.mjs 2000 --write-baseline
```

The batch is seeded (`0x5EED + i`), so the same code over the same run count produces the same
numbers to the decimal and the comparison is exact rather than statistical. A deliberate change
to the numbers fails here once; read the drift lines, decide they are what you meant, and rewrite
the file in the same commit.

There is a third suite, and it needs a browser. It borrows `Tools/board-check`'s harness for
the server and the launch (#880), so the one install is that folder's, and CI runs it as the
`browser` job of `.github/workflows/absalom-ci.yml`:

```
cd Tools/board-check && npm ci --ignore-scripts && cd ../..
node Projects/absalom-inheritance/test/browser.mjs
```

It serves the site root, boots the real page in headless Chromium and asserts what a player sees —
the hint bar after a stairway, the two new log colours, the chosen build's own colours on the
heir on the canvas, the sentence the keyboard says when it refuses a command (locked #39), and `?pack=`
opening the second adventure off the same HTML file under its own storage key, and a sprite
sheet that will not load stopping the boot with the reason in the hint bar. 54 checks, about
ten seconds. Nothing in it is a frame-timing assertion, so locked #53 does not apply:
this game draws on input and sits still between clicks.

To find out *why* a number moved, `--variant name={json}` patches the pack (RFC 7386 merge patch,
so `null` deletes and an array replaces) and prints the columns side by side:

```
node Projects/absalom-inheritance/test/balance.mjs 2000 \
  --variant 'brawler-keeper={"creatures":{"vault-keeper":{"ai":"brawler","abilities":null}}}'
```

That flag exists because every phase that touched balance had written the same thirty-line
throwaway script — deep-copy the pack, delete one field, re-run the batch — and then thrown it
away again.

## Sound

`js/sound.js` is a second subscriber on the engine's bus (`main.js` hands it every event beside
`ui.js`'s own). `cueFor(event)` is the whole mapping: a log line with a degree is a crit, hit, miss
or fumble (initiative and flat checks are silent), your turn is a chime, a walk is footfalls (at
most six a second), a creature's ability a spell, a condition going on or off, a death, something
waking, combat opening and closing, a stairway, the gate, a lore page turning, and the end. Every
other event (hints, `slept`, `acted`, plain log lines) makes no sound.

All of it is synthesized in the browser (no files, no music). Nothing is made before the first
press or key, which also calls `resume()`. A mute sits in the command column under End Turn;
sound starts on, and the choice is remembered under its own key, `absalom-inheritance-sound`
(the save and its key are untouched). Levels match on peak, not loudness (the wishlist's rule: every cue peaks under -3 dBFS and within 3 dB of the rest), so a short knock reads quieter than a ringing chord; hit and crit, the most frequent cues, are lifted about 2.7 dB over the others for that reason. With storage blocked or no Web Audio the game runs on, silent.
`node Projects/absalom-inheritance/test/sound.mjs` and `test/sound-browser.mjs` guard it, and
`node Projects/absalom-inheritance/tools/render-cues.mjs <dir>` renders and measures every cue.

Both also run in CI, on `.github/workflows/absalom-ci.yml`, against any commit that touches this
folder, the shell page or `assets/js/gvb-save.js`. Before that they ran in a session's terminal
and nowhere else.

## Character creation

`content/vault.json`'s `pc` (one object) is `pcOptions` (an array) — a Wizard, a Fighter, a Cleric
and a Rogue, picked on a screen shown once, before there is a save to load. `js/content.js`'s
`selectPc(pack, buildId)` resolves the chosen build's stats, satchel and command list, so every
other module still reads `content.pc` and `content.startingInventory` as if there were only one
PC. See the content-authoring guide's §3 for the schema and the save's own `buildId` migration.

**What the third and fourth builds actually cost.** The Cleric cost nothing but content: a
statline, four command ids, a satchel. The Rogue cost two new command kinds' worth of engine —
`debuff` and a `precision` rider — and both of them are content now. The picker itself was not
touched: it is built from `pcOptions` and its grid stacks by arithmetic rather than by a media
query, so four cards go to one column at 375px the way two did.

**The satchel is per build.** `startingInventory` sits on a `pcOptions` entry and falls back to
the pack's. It was pack-level for two rounds and the cost was visible the whole time: Kessa
carried Vesper's spellbook down four rooms, and a longsword Vesper has no proficiency with sat in
Vesper's bag. Isbeth carries a mace and a reliquary font and two potions rather than three,
because a rank-1 Heal is worth two and a half of them; Nim carries a shortsword, thieves' tools,
and three, because she has nothing else to spend on staying up.

**The two new heirs:**

* **Mother Isbeth Sarr, Warpriest Cleric 1** — 18 HP, AC 16, Will +7. Three rank-1 slots that are
  all one spell (the Divine Font, modelled as slots), a **Warding Litany** that is +1 AC *and* +1
  to all three saves, and a mace that is enough and no more. The build that outlasts.
* **Nim Corvale, Rogue 1** — 15 HP, AC 16, Reflex +7. **Shim the Joint** costs one action, rolls
  the target's Reflex against her class DC 17, and leaves it off-guard on a failure; every
  shortsword swing after it in the same turn lands into −2 AC and carries a second d6 of precision
  damage. The only heir whose damage depends on spending an action *not* swinging.

Four builds, four win rates over 2,000 seeded runs each: **Vesper 79.1%, Isbeth 74.4%, Kessa
69.3%, Nim 68.0%**, all inside the 45–90% band.

## Reactions

A turn has an interior. `game.js` fires `fireTrigger(event, ctx)` at three named points — before
a Strike is rolled, when somebody steps out of a square within a reactor's reach, and when damage
is resolved and about to land — and a reaction resolves *before* the action that triggered it
completes, by mutating `ctx`, which the triggering action reads back. One reaction per actor per
round, refreshed at the top of that actor's own turn and nowhere else.

Two ship. **Kessa** has **Reactive Strike** (Attack of Opportunity's Remaster name; Fighters have
it at 1st level), and so does **the Vault Keeper** — walking away from the Keeper costs you a
basalt fist. **Vesper** has **Shield Block**: while the Shield cantrip is up, its force disc soaks
5 physical damage and is destroyed doing it, which is what Player Core says. Neither asks
permission. The disc lapses at the start of your next turn either way, so declining it only wastes
it; the first reaction that is a real choice will need a prompt, and does not exist yet.

A reaction is a command of `kind: "reaction"`, with `triggers` and an `effect` of `strike` or
`reduce`, both validated as closed vocabularies. Creatures name theirs in a `reactions` array. See
the content-authoring guide's §4.

**The shipped creatures never provoke, and that is measured, not assumed — but the reason changed
in Phase 4.** A creature Strides to the *cheapest* open square beside you, and an optimal path to
the cheapest such square cannot cross another one on the way, so a creature that is *approaching*
enters your reach and never leaves it; `smoke.mjs` still asserts that over 3,032 planned Strides.
What is new is that a creature can now leave on purpose — the Reliquary Warden hits and backs off —
and it asks the bus first. Facing Kessa it Steps the five feet that triggers nothing rather than
Striding the twenty that would. So Kessa's Reactive Strike still fires 0 times in 2,000 seeded
playthroughs, and the zero is now a creature declining to feed it. See "What the creatures do".

Shield Block is the first thing in three rounds to move the two builds toward each other: the
Wizard's win rate went 53.6% → 64.5% against the Fighter's unchanged 79.8%. The condition
catalogue moved them apart again — 65.3% → 60.8% against 79.3% → 80.8% — and the reason is
legible: over 2,000 seeded runs per build the Keeper's critical fist stupefied the heir 239 times
as Vesper and 272 as Kessa, and cost Vesper 39 spells to the flat check and Kessa nothing at all.

**The zero above is the autopilot's, not the engine's, and Phase 3 found out how much that was
costing.** The policy put the disc up only with a last action at a multiple attack penalty of 8 or
worse; a level-1 wizard in reach of a construct wants it up every round. Widening that one rule
took reactions from 0.71 a run to 3.46 and the Wizard from 60.8% to 73.8% with no content change
at all. See "What the vault casts".

## Conditions

Eight of them, in `js/conditions.js`: `shielded`, `frightened`, `off-guard`, `clumsy`,
`enfeebled`, `stupefied`, `slowed` and `persistent-fire`. The module is pure and RNG-free — a bag
is an ordinary array of `{ id, value, until }` on the saved run, and persistent damage hands back
a spec for `game.js` to roll rather than rolling it, which is what keeps `balance.mjs` able to
replay a run.

**Two funnels, and nothing goes round either.** `roll(actor, kind, bonus, dc)` is the only `check(`
in `game.js`, and `damageFrom(actor, spec, source)` is the only `rollDamage(`. `smoke.mjs` reads
the file's own source, strips its comments and fails if a second of either appears, because the
failure mode is silence rather than a crash: a raw call rolls dice no condition can ever move and
nothing about the line looks wrong. The two deliberate exceptions are flat checks — the one that
ends persistent damage, the one Rousing Splash rolls to end it early, and the one stupefied
charges to Cast a Spell — because a flat check takes no modifiers at all (Player Core p.409).

**Nine modifier kinds**, one per number the engine actually rolls or sets: `attack-str`,
`attack-dex`, `damage`, `save-fort`, `save-ref`, `save-will`, `ac`, `perception` and `spell-dc`.
The splits are not decoration. Enfeebled is a Strength penalty and clumsy a Dexterity one, so a
single `attack` kind makes Vesper's finesse dagger and Kessa's longsword the same weapon; clumsy
is Reflex and stupefied is Will, so a single `save` kind makes both of them frightened with
another name. A command says which ability swings it (`"ability": "dex"` on the dagger; `str` is
the default, so no pack that predates the field had to change).

**Slowed is the one that reads the bag outside the funnel.** It moves no number: it takes actions
off the top of a turn, in `advance()` for the PC and in `creatureTurn` for a creature, both read
*after* that actor's start boundary so a condition expiring there is not still charging for it.

**Immunities are content.** A creature lists them (`"immunities": ["mental"]`), a condition
carries traits, and every construct in this pack refuses `frightened` out loud — a button that
does nothing is a bug report, and a rule the player is told is a rule they can use.

Durations tick in exactly one place, at the top of `advance()`, each bag as its own owner against
whoever's boundary it is, because "expires at the start of your next turn" can name an actor other
than the one wearing it. A condition applied by content gets its duration from the catalogue
rather than from the pack (`defaultUntil`), which is what stops a pack that forgot to write one
from stapling a −2 to the heir for the rest of the delve. Conditions are in the save additively:
`pc.conditions` and a per-creature `conditions`, repaired on every load, absent entirely from a
save with none (#36, #37).

See the content-authoring guide's §5 for `inflicts`, `ends`, `ability` and `immunities`.

## Areas: cone, burst and emanation

Three shapes, in `js/templates.js`, and it is the purest module in the project: grid squares in,
grid squares out, no world, no content, no state, no terrain. Areas are Player Core p.387.

**`coneSquares(origin, target, feet)`** is the quarter circle the rule actually names. The click
snaps to one of eight grid directions at the 22.5° octant boundary, and the shape is cut to range
by `feetBetween` — the same alternating 5/10/5 measurement every other distance in this game uses.
Two consequences are visible on the board and both are deliberate: the caster's own square is never
in her own cone, and an orthogonal cone is smaller than a diagonal one (11 squares against 12 at 15
feet). The second is the diagonal rule showing through, not an error; a shape that came out the same
size both ways would be one that had stopped measuring in feet.

**`burstSquares(centre, feet)`** spreads from a chosen square, centre included.
**`emanationSquares(origin, feet)`** spreads from you. At the one creature size this engine has —
every actor stands in a single square — those two are the same set, and `smoke.mjs` pins the
equality rather than letting two names for one shape drift apart. What differs is the targeting, and
that lives in `game.js`: a burst's centre is anywhere you have range and line of effect to, an
emanation's is always you.

**One knowing departure**, flagged the way Force Fang's is. The book measures a burst from a corner
and an emanation from the edge of your space; this engine measures square centres, because it has no
corners anywhere — targeting, line of sight and the A* all address squares — and a second coordinate
system for templates alone would be a second geometry to keep in step with the first.

**`game.templateSquares(cmd, target)` is the only caller of any of the three**, and both the
resolution and `render.js`'s aim preview read it. That is the whole reason it exists. The cone used
to be written twice: `game.js` resolved "within `coneFeet` and within ±45° of the clicked bearing",
and `render.js` previewed one from its own inline copy of the same trigonometry with the range
hardcoded to `feet > 15`. They agreed only because Breathe Fire is a 15-foot cone. A 30-foot one
would have painted one shape and burned another, and nothing would have thrown. `smoke.mjs` reads
both files' source and fails on a `Math.atan2` in either, the same drift guard the two funnels have.

## Line of sight, line of effect

They are two questions now and the gate is what separates them. `blocksSight(x, y)` takes no gate
argument at all: the gate is a portcullis, and the two empty seal-recesses flanking it are meant to
be read from this side. `blocksEffect(x, y, gateOpen)` is the one that stops at a shut gate, and
`hasLoE` is what every area and every unerring spell filters through. So the heir can see the Vault
Keeper's chamber through the bars and cannot put a Force Fang into it.

`world.reachableFrom(ox, oy, squares, gateOpen)` is the only place a shape meets terrain: on the
grid, not inside a solid, line of effect from the origin. It is why the four wall blocks flanking the
pillars now throw a shadow across a cone, the same way they already broke a sentinel's line of sight.

## What the vault casts

Vesper carries all three shapes. **Breathe Fire** is the 15-foot cone, unchanged. **Ember Burst**
is a 10-foot burst placed anywhere within 30 feet and spends a rank-1 slot; **Warding Pulse** is a
one-action 10-foot emanation cantrip. Both are this pack's own spells rather than book ones, said so
in their notes, and both exist because a template kind with no command is a kind nobody plays.

The numbers were measured, not chosen. Over 2,000 seeded runs per build:

| | wizard | fighter | reactions per run |
| --- | --- | --- | --- |
| before this phase | 60.8% | 80.8% | 0.71 |
| both new spells in the pack, both never cast | 60.8% | 80.8% | 0.71 |
| the disc rule widened, old kit | 73.8% | 80.8% | 3.46 |
| shipped | 82.8% | 80.8% | 2.15 |

**The second row is the finding worth keeping.** Both new spells validated at load, appeared in the
command list, and were cast zero times — the win rate came back bit-identical to the build before
them, to every decimal. That is the third time in two phases this project has shipped content
nothing reaches, so `balance.mjs` counts casts per command now and **exits non-zero when a build's
command is never cast at all**. A note that only prints is a note that gets scrolled past (#13).

**The third row is not content at all**, and the split matters. Getting the pulse to fire displaced
Shield, and Shield Block went with it: 4,143 casts and 0.71 reactions a run became 0 and 0.00. The
same guard caught that on the same run. The fix is a policy that was too narrow to begin with —
`autopilot.mjs` gave the last action of a melee turn to the disc only at a multiple attack penalty
of 8 or worse, where a level-1 wizard with a construct in reach wants the disc up every round
whatever her MAP is. Widening it is worth 13 points on its own, against 9 for the two new spells.
**The heir was always this survivable; the harness had been playing her badly.**

Warding Pulse costs one action because the turn holds three: Strike, ring, disc. At two actions
there is no room for the disc and Shield goes back to being a thing the policy owns and never uses.
It rolls a flat 1d4 because 1d4+2 measures 86.7% against a band ceiling of 90%.

Kessa's number does not move at any row, because she has no spells and got none. That left the two
builds within a point of each other, which the phase below opened back up from the other side.

## What the creatures do

**`js/ai.js` is `chooseAction(view)` and nothing else.** A view in, a choice out: no world, no RNG,
no state, nothing it can mutate. Every fact it ranks was measured first by `game.js`'s `situation()`
— is the heir in reach, does a retreat leg exist, would Striding it provoke, how many squares would
this template catch and how many of its own are standing in them — and the turn then walks *that*
plan rather than planning a second time. Two copies of the cone once agreed only because Breathe
Fire is 15 feet; a policy with its own geometry would be the same bug with a longer fuse.

Three policies, one pack field, `ai`, absent meaning `brawler`:

| | who | what it does |
| --- | --- | --- |
| `brawler` | both Shattered Sentinels | if adjacent, Strike; else Stride. The strategy every creature played before this phase, kept as the default so a pack written before it needs no edit. |
| `skirmisher` | the Reliquary Warden | Strike once, then get out of reach and stay out for the rest of the turn. |
| `caster` | the Vault Keeper | open with an area ability the heir is standing in and its own escort is not; otherwise punch. |

**A skirmisher only leaves when leaving is free**, and how it leaves depends on who it is facing.
Against Vesper it Strides the full 20 feet. Against Kessa it Steps 5 — a Step triggers nothing
(Player Core p.418), and Kessa is holding Reactive Strike. It works that out by asking the reaction
bus: `provokedBy()` builds the bus's own ctx and calls `reactionBlocked()` for every square of the
walk, so it cannot drift from what the bus would actually do. With no Step available and a Stride
that would provoke, it stands and fights.

**The Keeper's Gravel Wave is the engine's first template thrown *at* the heir.** 2 actions, a
15-foot cone from the creature's square, 2d6 bludgeoning, basic Reflex, off-guard on a critical
failure, once per encounter. Its DC is **16, written on the command**, not the heir's spell DC of
17: a construct has none to borrow, and a stupefied Vesper must not make a floor easier to dodge.
An area command now carries either `spell` or its own `dc`, and refuses to carry both (#157, which
amends #152). No build lists the command, so no heir can cast it — a creature reads its abilities
out of the pack's whole command list, exactly as it reads its reactions.

Measured over 2,000 seeded runs per build, with the two causes separated:

| | wizard | fighter |
| --- | --- | --- |
| before that phase | 82.8% | 80.8% |
| the skirmisher alone | 82.8% | 81.2% |
| the Keeper's cone alone | 81.2% | 74.7% |
| after that phase | 81.4% | 75.1% |
| shipped, with the undercroft | **79.5%** | **69.3%** |

**Hit and run measured neutral.** The action the warden spends backing off costs it about what it
costs her; what it changes is the shape of the fight, not who wins it — the median wizard encounter
runs 14.3 rounds before and 15.2 after. All of the movement is the cone, and it lands twice as hard
on Kessa, who has no disc to soak it and a point less of both AC and Reflex.

**Kessa's Reactive Strike still fires zero times in 2,000 runs, and now that is a decision rather
than an absence.** Nothing could leave her reach before, because `planApproach` cannot walk out of
one. Something can now, and takes the Step instead.

## Three rooms, and two adventures

The vault, the mason's undercroft, and the reliquary, in that order, one way. The undercroft is
the third area and it is the phase's own proof: adding it was a diff to `content/vault.json` and
the authoring guide, and nothing else. One legend, one grid, one placement of a creature that
already existed, one lore pillar, and two squares repointed.

It is darker than the vault — `visionFeet` and `noticeFeet` are 20 there, written in the room's
own `tuning` rather than the pack's — and that is not atmosphere. Its one fight is **optional**:
the route from the arrival square to the stairway out never comes within notice range of the
sentinel with a line of sight to it, and stepping into the west doorway does. At the vault's 30 ft
it would wake on the way past, and the choice would not exist. `test/smoke.mjs` asserts that
square by square.

The reward for taking the fight is the mason's mark, a pillar carrying `restore: ["hp","slots",
"focus"]` — the same three keys the gate's seal-release has always had, on a `lore` entry.
Measured with `--variant`, it is worth **+5.2 points of win rate to the wizard and +1.4 to the
fighter**, against a fight that costs them 4.5 and 6.3. The mark is a caster's boon and Kessa
should walk past it; the autopilot never does, which is why the shipped numbers are a floor.

`content/packs.json` is the manifest. `?pack=proving-ground` opens the other adventure off the
same HTML file: one room, one build, one straw golem, its own storage key. Nothing in `js/` names
an id belonging to either pack. See the guide's §13.

## The save

Storage key **`absalom-inheritance-save-v1`**, schema version 1. Locked decision #36: that key is
permanent — and it belongs to the pack that has always written to it. There is more than one pack
now, and a second adventure gets `absalom-inheritance-save-v1:<packId>` rather than sharing the
slot, because one key would mean opening the proving ground overwrites a vault run the first time
the autosave ticks. A save whose `packId` names a different adventure is refused outright, with a
sentence the save bar shows instead of an empty character picker.

Persistence is through the shared `assets/js/gvb-save.js`, so the game gets localStorage, export
to a file, import back, a memory fallback where storage is blocked, and one implementation of
"refuse to load garbage". The save bar is in the left panel rather than behind a title screen, so
exporting mid-delve does not mean reloading the page.

What survives a reload: which build was chosen, position, HP, spell slots, focus, every creature's
HP and whether it is awake, which pillars have been read, whether the gate is open, the fog-of-war
memory as a 484 character bitfield, the satchel, the last 60 log lines, and the run statistics
(which grew a `reactions` count, repaired to 0 on a save written before reactions existed).
A save with no `buildId` at all predates character creation and migrates onto `pcOptions[0]` — the
one build that existed when every such save was written.

What does not: the initiative order, or anyone's reaction. Both live on the runtime `turn`
object — a reaction is spent inside a turn, and a save restored mid-encounter re-rolls initiative
anyway. A save restored mid-encounter re-rolls it. Rebuilding a
half-finished round is more machinery than it is worth, and a player who reloads to escape a bad
initiative could equally reload to escape a bad damage roll — that is inherent to autosaving a
dice game in a browser, not something this design introduced.

`repair` runs on every accepted load and fills in or clamps every field from content, including
ones that cannot be missing today. That is deliberate: the version where they *can* be missing is
the whole reason the hook exists.

## Rules notes

Proficiency is level + rank. Degrees of success step on a natural 1 or 20. Diagonals cost
5/10/5 and the A* carries diagonal parity in its node key so path costs are exact. MAP is −4/−8
for the agile dagger and −5/−10 otherwise. Basic saves scale none/half/full/double.

Two knowing departures, both flagged in `content/vault.json`:

* **Force Fang** is a Magus focus spell (Secrets of Magic), not a wizard one. Kept from the
  original design spec.
* **Templates measure square centres**, where the book measures from a corner of a square or the
  edge of your space. See "Areas" above for why, and for what the cone actually is now.

Seven conditions in this pack are hung off rolls the book leaves bare, and all of them are
flagged in `content/vault.json` and measured rather than guessed: a critical dagger leaves a
construct clumsy, a critical longsword leaves it enfeebled, Force Fang slows whatever it hits,
Shim the Joint leaves a failed Reflex save off-guard, a critical sentinel fist leaves the heir
off-guard, a critical Basalt Fist leaves her frightened *and* stupefied, and the Reliquary
Warden's fist is fire that can set her alight. A condition system nothing in the adventure
applies is a system nobody plays.

Three more knowing departures, all this pack's own and all flagged in the file: **Ember Burst**
and **Warding Pulse** are its own rank-1 and cantrip rather than lifted from a book, and so is
**Shim the Joint** — Feint would have been Deception against Perception, and the three things in
this vault are masonry with no mind to mislead. **Warded** is likewise the pack's: a status bonus
where the Shield cantrip's disc is a circumstance one, which is why both can stand at once.

## Accessibility

The whole adventure is finishable without a pointer. Arrow keys or WASD move a cursor, Enter acts
on it, Tab cycles between creatures, unread pillars and the casket, number keys fire commands, `E`
ends the turn, `I` opens the satchel, `Escape` cancels an armed command or closes a modal. A
reaction has no number key, because there is nothing to press: its row shows whether it is still
up and the bus fires it. Items
move with the arrow keys and discard with Delete. A live region announces what the cursor is over.

Below 900px the three columns become one stack with a tab bar. The board gets the full viewport
width; the whole 22×22 map fits at 375px.

## The sprite sheets

The board is drawn from two sheets in `assets/sprites/`, rendered headless in Blender 5.2 by
`tools/blender/` (WISHLIST.md B1 to B4, shipped; HISTORY.md #799 to #802). The style sheet:

- **Projection.** An orthographic camera down 30 degrees along the board's diagonal, so a
  square is a diamond twice as wide as it is tall, as `isoX`/`isoY` draw it. 112 frame pixels
  a square (`tw` 56 on a 2x screen); every frame is 116 wide, anchored on the square's centre.
- **Scale.** Every solid is held to the box `render.js`'s `SOLIDS` gives it, within 10%:
  the prism it replaced, so the bars, pips, eyes and gems placed over it still land.
- **Palette.** Every colour is a `PALETTE` entry read through `spec.mjs`. A three-face
  emission light puts a face square to an axis at exactly its top, left or right colour (#799);
  a thing with one colour takes its sides at the wall's ratios (#800).
- **The heir is a mask** (#801): red, green and blue for the build's top, left and right,
  tinted at draw time by `tint()`, so a pack with new colours needs no new render.
- **No textures**; at most 4,000 triangles a frame. Cycles on the CPU, 64 samples, seed 0, no
  denoiser: a rerun is byte-identical on one machine, so one sheet comes from one machine.

```
cd Projects/absalom-inheritance
blender -b --factory-startup -t 4 -P tools/blender/tiles.py
blender -b --factory-startup -t 4 -P tools/blender/figures.py
node tools/blender/validate.mjs
```
