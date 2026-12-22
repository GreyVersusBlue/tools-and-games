# Closing Time

A browser-based real estate agent career sim. You start as a Rookie Agent in Alder Falls with a fresh license and no reputation, and build a career across two intertwined modes: representing buyers and representing sellers. Grounded, a little wry, systems-rich.

## Run it

No build step. Static files only.

- **GitHub Pages:** push the repo, enable Pages, done.
- **Locally:** `python3 -m http.server` in the repo root, then open http://localhost:8000. (Opening `index.html` directly from disk won't work — the engine loads `/data` via `fetch`.)

Saves persist in `localStorage` (`closingTime.save.v1`) through the shared
[`assets/js/gvb-save.js`](../../assets/js/README.md). "New career" in the footer wipes the save;
**Export save / Import save**, also in the footer, write a career to a `.json` file and read one
back, so it survives a cleared browser or moves between machines. A browser that blocks storage
falls back to memory for the session and says so.

**A finished year is filed in the hall** (`closingTime.hall`, the second member of a gvb-save
namespace whose first member is the career key above, unchanged). The day a career closes at
336, its frozen scorecard goes on the wall under the career's `careerId`, once; "New career"
wipes the desk and leaves the hall. The **Hall** tab on the desk lists every year newest first,
marks the best on each count, and has its own **Export hall / Import hall**, and an import
merges by career id rather than replacing. A career abandoned before day 336 has no scorecard
and gets no row: the hall is a hall of years, not of attempts. A career that finished before the
hall existed is filed the first time it loads, under an id derived from its bytes, so loading it
twice files it once.

**Sound** (synthesized, no files; `js/audio.js`): news makes a sound by its log class (milestone, bad, rep, xp), a signed deal plays keys and a stamp, End day turns a page, and a burst plays one cue. The footer's **Mute** button (beside Export save) silences it and is remembered under `closingTime.sound`; sound starts on, and nothing is made until the first press. Tests: `node tools/audio.mjs` (Node) and `node tools/audio-browser.mjs` (page).

A save that fails to parse, or parses into something that isn't a career, is refused: you land on
the brokerage-choice screen with Import still available, rather than booting on it. Everything
that loads goes through `repairCareer()` in `js/state.js`, which fills in fields added to the game
since the save was written **and content added to `data/` since** — a listing added last week has
no entry in a career started last month, and the MLS board reads that entry for every listing.
The reverse direction is handled too: content **removed** from `data/` while a save still
references it gets its orphaned `listingsState` / `market.nb` / `knowledge` entries dropped, since
`calendar.js` ages every listing by id and throws on one with no content file left.

## How to play (short version)

- Each day has **4 action slots** (●). Showings, intakes, schmoozing, offer paperwork each cost one; an **open house consumes the whole day** and can only run on weekends. Bank-side milestones (appraisal, financing) only land on weekdays.
- **Buyer mode:** meet a client → browse the MLS Board with their "client lens" on (live fit score) → show houses → ask the listing agent pointed questions (2 per showing) or order a $450 inspection → disclose what you know (or don't — see reputation) → write an offer → negotiate with a named rival agent → survive inspection/appraisal/financing contingencies → close.
- **Seller mode:** take the listing → walkthrough, recommend repairs and disclosures, pick staging/photos, set a price against the modeled value → go live → interest accrues daily → NPC agents submit offers with deadlines → advise your seller (who has their own hidden psychology) → host open houses → close from the other side of the table.
- **Commercial mode** opens at Broker-Track (level 4), and a building is not a bigger house. Its value is its income — net operating income over a cap rate — and the ask is not an input to that at all, so an overpriced building says so on the flyer. Its problems are dollars off the price rather than a haircut, its buyers are investors with a required yield rather than a wish list, and its lender asks one question: does the net income cover the debt 1.20 times. That test is arithmetic, not a die roll, and every number in it is on the setup sheet from the first day.
- **Hidden information is the game.** Clients have hidden preferences/dealbreakers that surface through viewings, the right questions, and schmoozing. Listings have hidden issues in three severity tiers (cosmetic / moderate / dealbreaker), discovered visibly, by question topic, or only via inspection. Sitting on a disclosure-required issue you knew about will eventually detonate.
- **Reputation** (word of mouth) is separate from **XP** (career ladder). Satisfied closings generate **referrals** — new clients who name the past client that sent them. Rivals poach, brokerages recruit, rates drift, neighborhoods trend, and your **local market knowledge** per neighborhood sharpens your valuations and negotiating odds.
- **The career ends at day 336** — four 84-day seasons, one year. `endDay()` freezes a scorecard (closings, volume, referrals, final reputation, the ladder rung reached) instead of starting a 337th day; "End day" becomes "Career complete." The scorecard modal has **Start a new career**, **See the hall** and "Keep browsing the desk" — the footer's "New career" still does the same thing later, but the ending no longer leaves the only way forward as a control the player has to go find, and it says which number the year got in the hall.
- **The Ledger's filter (Everything / Money / Reputation / one client)** matches an exact `recId` stamped on the log line, not a substring of the client's display name. A real, already-live case this closes: a referral's own intro line names the referrer verbatim ("They mention Deb..."), which a name-substring filter would have wrongly surfaced under the referrer's own filtered view.

## Architecture

```
index.html
assets/fonts/        the three families, vendored — see that folder's README
css/style.css
js/
  main.js            bootstrap: load content, resume or start, mount the save bar
  data.js            content loader (manifest-driven)
  state.js           game state, the gvb-save namespace (career + hall, validate/repair), career ladder, RNG
  ui.js              all rendering + interaction flows
  engine/
    calendar.js      day advancement, milestones, deadlines, weekly ticks
    market.js        rates, seasons, neighborhood drift, valuation
    clients.js       intake, fit scoring, hidden-pref reveals, patience, referrals
    deals.js         buyer-side: viewings, offers, NPC negotiation, contingencies, closing
    financing.js     the four buyer financing types and what each one costs
    escalation.js    multi-offer fields: clauses, the resolution rule, highest and best
    commercial.js    the commercial tier: NOI, cap rates, DSCR, the investor's ceiling
    seller.js        listing-side: prep, marketing, NPC offers, open houses, closing
    offering.js      a building's listing: rent roll, memorandum, opinion of value, investor tour, due diligence
    events.js        data-driven event system (weighted draws + effect handlers)
    marketFacade.js  re-exports for the UI
data/                ALL game content — see schemas below
DESIGN-seller-commercial.md   the listing side of the commercial tier: the design it was built from (#1009 to #1011)
tools/
  seed_data.py       regenerates the initial content set (optional; JSON is hand-editable)
  smoke.mjs          headless engine + save test: node tools/smoke.mjs
  browser.mjs        the listing side of the commercial tier in the real page (port 8178)
  sweep.mjs          seeded sweeps of a building's listing on the shipped tick: node tools/sweep.mjs
  autopilot.mjs      a seeded career played day 1 to 336 through endDay(): node tools/autopilot.mjs
```

**The contract:** adding content never requires touching engine code. Add a JSON file under the right `/data` subfolder, list its path in `data/manifest.json`, reload. (GitHub Pages can't list directories, hence the manifest.)

---

## Content schemas

Every file has a unique `id` matching its filename.

### `data/neighborhoods/*.json`

| field | meaning |
|---|---|
| `name`, `vibe`, `identity` | display; identity is flavor (starter / established / up-and-coming / luxury / urban / waterfront-mixed) |
| `basePriceIndex` | relative price level (unused directly; documentation of intent) |
| `priceTrend` | mean weekly drift of the neighborhood price multiplier (e.g. `0.011` ≈ +1.1%/wk) |
| `trendVolatility` | weekly noise around the trend |
| `schoolQuality` | 1–5, flavor + future hooks |
| `buyerDemand` | base demand multiplier feeding `marketHeat` |
| `amenities` | display tags |
| `knowledgeNotes` | strings surfaced one-by-one as the player's local knowledge in this neighborhood levels up (index = knowledge level − 1) |

### `data/listings/*.json`

| field | meaning |
|---|---|
| `address`, `beds`, `baths`, `sqft`, `blurb`, `features[]` | display + matching. `features` strings are matched verbatim by client `mustFeatures` and hidden-pref triggers — reuse existing wording where possible |
| `neighborhood` | neighborhood id |
| `tier` | `starter` / `mid` / `luxury` — gated by career level |
| `price` | ask price at game start |
| `daysOnMarket` | starting DOM; high DOM makes listing agents flexible and triggers price cuts |
| `condition` | 0–1; feeds true-value model (ask ≠ value; the gap is where deals live) |
| `listingAgentId` | NPC agent id — determines negotiation style and dialogue |
| `commercial` | commercial listings only, and the thing that makes them one — see below. `tier: "commercial"` without this block is not a commercial listing to any check in the game |
| `hiddenIssues[]` | see below |

**`commercial` block** — the income model. `price` above is still the ask, but nothing
in the valuation reads it, and neither does `condition`:

| field | meaning |
|---|---|
| `assetType` | display: `retail strip` / `light industrial` / `apartment building` / `mixed-use` |
| `units` | doors. Shown where a house shows bedrooms |
| `grossRent` | annual rent at the leases in place today |
| `vacancy` | 0–1, physical vacancy. `NOI = grossRent × (1 − vacancy) − opex` |
| `opex` | annual operating expenses the landlord carries |
| `marketCap` | the cap rate this asset class trades at here, at the anchor rate of 6.4%. The game moves it: `+50 bp per point of headline rate`, `−20 bp per 10% of neighborhood index`, `+100 bp × rollPct`, clamped to 4.5%–14% |
| `rollPct` | 0–1, the share of the rent roll whose lease expires inside the year. Widens the cap rate, and costs fit |
| `rentRoll` | one line of flavor under the blurb |

**hiddenIssues entries:**

| field | meaning |
|---|---|
| `desc` | shown when discovered |
| `discovery` | `visible` (revealed on any tour) / `question` (revealed only by asking the matching `topic` during a showing) / `inspection` (revealed by paid pre-inspection or the under-contract inspection milestone) |
| `topic` | question category: `roof`, `water`, `electrical`, `hvac`, `foundation`, `pests`, `permits`, `sewer`, `hoa`, `neighbors` |
| `severity` | `cosmetic` / `moderate` / `dealbreaker` |
| `repairCost` | drives credits, repair pricing, and client reactions |
| `disclosureRequired` | if the player knows it and doesn't tell the client before it surfaces, reputation and satisfaction take a hit |

### `data/clients/*.json`

| field | meaning |
|---|---|
| `name`, `archetype`, `intro` | display; `intro` is the intake vignette |
| `type` | `buyer` or `seller` |
| `tier` | gates when they can appear (career level) |
| `budget` | buyers only; may be raised by a `stretchBudget` reveal |
| `financing` | buyers only, **optional** — `cash` / `conventional` / `fha` / `va` / `commercial`. Omit it and `engine/financing.js` derives one from `tier`, deterministically from the client id (never `rand()`). Name it when the client's own text already says so, the way `cl_0004`'s notes read "Cash." A `commercial`-tier buyer only ever draws `commercial` or `cash`: FHA and VA are residential loan programs and cannot be used on a building |
| `patience` | starting patience; decays every other idle day, −1 per mismatched showing; at 0 they walk |
| `statedReqs` | buyers: `minBeds`, `mustFeatures[]` (verbatim listing-feature strings), `neighborhoods[]`, `notes`. Commercial buyers add `minCap`, the yield they said they need, which is most of their fit score and the whole of their price ceiling (`NOI ÷ minCap`, less the capital you found). Sellers: just `notes` |
| `referredBy` | usually `null`; the engine fills it at runtime for referral chains |
| `hiddenPrefs[]` | see below |
| `sellerListing` | sellers only: the home they're selling — `address`, `neighborhood`, `tier`, `baseValue`, `condition`, `beds/baths/sqft`, `features[]`, `issues[]` (same shape as listing `hiddenIssues`) |

**hiddenPrefs entries** — the hidden-information dialogue system:

| field | meaning |
|---|---|
| `desc` | shown when revealed |
| `type` | `stretchBudget` / `secretMustHave` / `secretDealbreaker` / `realMotive` |
| `revealOn` | `{trigger, value}` — `feature` (a viewed listing has this feature string), `topic` (player asked this question topic), `issueSeverity` (an issue of this severity was uncovered with them), `schmooze` (revealed at Nth schmooze) |
| `data` | type-specific payload. Recognized keys: `newBudget` (stretchBudget); `fitBonus`, `targetListing`, `quirkBonus`, `ignoresIssues` (secretMustHave); `topic` (secretDealbreaker: −40 fit for listings with issues on that topic); `honestyWeight` (multiplies satisfaction from disclosure), `patienceBonus`, `deadlineDay`; seller psychology: `floorPct`, `familyFloor`, `sentimentDiscount`, `teardownAversion`, `carryingCostPerWeek`, `disclosureConflict` |

### `data/agents/*.json`

| field | meaning |
|---|---|
| `name`, `bio`, `brokerageId`, `rivalryFlag` | display/flavor |
| `negotiationStyle` | flavor label; also keyed by seller-mode offer generation and by `escalation.js:HB_STYLE`, which is how each agent answers a highest-and-best call (`lowballer`, `by-the-book`, `charmer`, `stonewall`, `shark`, `mentor`). A new style needs a row in that map or it falls back to `by-the-book`. |
| `tolerance` | how far under ask they'll accept (0.02 = tough, 0.06 = soft) |
| `counterAggression` | 0–1; how close to ask their counters land, and how hard they resist credits |
| `dirtyTricks` | the gate on escalation clauses (`escalation.js:clauseFor` returns null without it) plus poaching flavor. Only Chuck and Denny carry it, so only they write clauses. |
| `dialogueHooks` | `{greeting[], counter[], accept[], reject[]}` — quoted verbatim in negotiations |

### `data/brokerages/*.json`

| field | meaning |
|---|---|
| `name`, `pitch`, `personality` | display |
| `commissionSplit` | your share of the 3% side commission |
| `reputationRequirement` | minimum rep to switch in via the Office screen |
| `recruits`, `recruitRepThreshold`, `signingBonus` | recruitment-event behavior |
| `perks[]` | strings pattern-matched by the engine: `"free lead"` → Monday lead; `"reputation floor"` → rep floor of 10; `"photo tier"` → +1 free photo tier on listings |

### `data/events/*.json`

| field | meaning |
|---|---|
| `name`, `text` | display |
| `mode` | `buyer` / `seller` / `either` |
| `phase` | when it's rolled: `any` (daily), `weekly` (Mondays), `underContract`, `offerPending`, `openHouse` |
| `weight` | relative draw weight among eligible events |
| `minDay`, `maxDay`, `minRep`, `minLevel` | eligibility gates (all optional) |
| `effect` | `{handler, ...params}` — reusable handlers implemented once in `engine/events.js`: `appraisalGap`, `financingWobble`, `inspectionSurprise`, `competingOffer`, `coldFeet`, `poachAttempt`, `brokerageRecruit`, `rateShift`, `neighborhoodBuzz`, `deadlineSqueeze`, `patienceShift`, `openHouseLowball`, `bonusReferral` |

New events are pure JSON composed from these handlers. New handler = one function added to the `HANDLERS` map.

---

## Design notes for future expansion

- **Feature strings are an implicit vocabulary.** Client `mustFeatures` and `revealOn: feature` triggers match listing `features` verbatim. Check existing listings before inventing new wording.
- **The value model:** a listing's *ask* is the seller's opinion; `trueValue` = ask × condition adjustment × neighborhood drift. Appraisals anchor between contract price and modeled value. Player-side seller listings use `baseValue` instead of ask.
- **Priority-tested slice:** the buyer loop, seller loop, open houses, events, brokerages, market drift, referrals, and career ladder are all live. Per-client financing, multi-offer escalation wars, the hall of past careers and the commercial tier have all shipped. **The "next layers" list is finished.** The one item the tier left for a later round, the seller side, has shipped too (below).
- **The commercial tier shipped** (`engine/commercial.js`, and one line in `LEVELS`). Four
  buildings, three investors, and a model that shares nothing with the residential one but the
  screens it renders on. Three decisions hold it up. **A building is priced by its income and
  the ask is not an input** — `trueValue()` on a commercial listing reads neither `price` nor
  `condition`, so 401 Clocktower Sq asks $640,000 against a modeled $446,886 and the flyer says
  so out loud. **Deferred capital is a line item, not a haircut**: a house's problems move
  value through `condition` as a percentage, a building's come off in dollars, which is what
  makes a $46,000 roof worth a question. **A commercial financing milestone is a calculation,
  not a roll**: the bank sizes at 1.20x debt service coverage on a 70% loan, 25-year
  amortization, at the headline rate plus 75 bp, and that branch touches `rand()` zero times.
  212 Ferry St does not finance at its own ask — $1,085,489 does — and the offer screen says
  that before the offer is written rather than eighteen days later. Two walls sit on every
  commercial buyer, their yield (`NOI ÷ minCap`) and their money, and which one binds is a fact
  about the building: Nadia Brost's yield stops her at $1,045,120 on Ferry St and her
  chequebook stops her at $1,250,000 on Ironworks. Commercial pays 2% a side against a house's
  3%, on numbers three times the size, and closes for 200 XP.
- **The seller side of the commercial tier shipped** (#1009 to #1011, on Devon's answers CT-1 to
  CT-12 of 2026-10-21, #1008). At Broker-Track the intake queue can hand you the owner of a
  building: 14 Tannery Row (light industrial, an honest owner 4.8% over), 330 Courthouse Row
  (mixed-use, a trustee 27.1% over) and 58 Mill Race Rd (twelve apartments, a partner who will
  not sign under 93%). Offers are written on the packet and closings happen on the building:
  the rent roll (2 actions, lands in 5 days, required before going live), the condition report
  ($1,800), the opinion of value (1 action, moves what the seller expects), putting items in the
  packet or curing them (the seller's money, days in prep), the memorandum ($0, $900, $2,800,
  which sets which of three investor kinds see it) and the investor tour (2 actions, a weekday,
  once a week, on a memorandum: interest +2.0 and +0.5 a tier, and one question from the room).
  Due diligence and the bank are arithmetic; a seller refuses to sign under their floor.
  [`DESIGN-seller-commercial.md`](DESIGN-seller-commercial.md) has the walk-through and the
  arithmetic. **Measured on the shipped code** (`node tools/sweep.mjs`, 1,000 listings a row): a
  memorandum at packet value draws an offer worth taking in a median 20 days (a house: 11), and
  a building listing makes 0.90 of a house listing's gross per day a client slot is held on a
  memorandum, 1.06 on a data room. `node tools/autopilot.mjs` plays whole careers: a careful
  player reaches Broker-Track on a median day 215 (20 of 20 careers, days 171 to 289), and 17 of
  20 close at least one building before day 336. Nobody has played it by hand.
- **The hall of past careers shipped** (`state.js`, the second half of it). `createNamespace({
  prefix: "closingTime." })` holds two members: `save.v1`, the career, at the key it has always
  had, and `hall`, one array of frozen scorecards. `enrollFinishedCareer()` is idempotent on
  `careerId` and is called from `finishCareer()` the day the year closes and from `loadSave()` on
  every later visit, so a career that ended before the hall existed is filed the first time it
  loads. `repairHall()` drops junk rows and duplicated ids and renumbers; `mergeHall()` is the
  import path and appends what this hall lacks in the order it was recorded. Anything new on a
  hall row belongs in `hallEntryFor()` and `repairHall()` the same day.
- **Multi-offer escalation wars shipped** (`engine/escalation.js`). Two halves over one
  arithmetic. An escalation clause is `{cap, increment}` on the offer — "I beat any competing
  offer by the increment, up to the cap" — and **it resolves against the highest *submitted*
  price in the field, never against another clause's escalated result.** That rule is a
  decision, not a derivation: escalating against results is a mutual recursion whose only
  termination is both caps, which is a pair of numbers neither buyer agreed to face. Three
  playable consequences fall out of it — a clause never pays more than one increment over the
  runner-up's paper, a straight number above a cap beats the clause outright, and two clauses in
  one field do not pump each other. The other half is **highest and best**: one call per
  listing, two days, every buyer's agent raises, stands pat, or walks by `negotiationStyle`,
  and `by-the-book` strips a clause rather than writing one, which is what makes the call an
  answer to somebody else's clause. Measured over 400 seeded fields: the top number moves a
  median **+2.38%**, 16.6% of offers withdraw, and the room empties entirely **2.5%** of the
  time on a two-offer field against **0%** on a five-offer one. `resolveField()` is pure and
  both sides call it — the player's own clause fires on the same arithmetic, and costs the
  same information it buys, because `agentRespond()` counters at a cap it can read.
- **Per-client financing shipped** (`engine/financing.js`). A buyer is `cash`, `conventional`,
  `fha` or `va`, and it changes five things: how strong the offer reads to the NPC listing
  agent (on the same 0.015-per-term scale as a waived contingency), the soonest it can close,
  whether an appraisal and a financing milestone are scheduled at all, the fall-through roll at
  that milestone, and whether the appraiser reviews condition as well as value. Measured on
  `ls_0001`: cash is taken down to $144,750 where FHA stops at $155,000, on an ask of $168,000.
  The type is the client's, not a field on the offer form — you write the offer your buyer can
  write.
- **Adding content to a live career is now safe, and wasn't.** `repairCareer()` backfills
  `listingsState`, `market.nb` and `knowledge` for anything in `data/` the save has never heard
  of. Before that, adding a listing threw on the MLS board for every existing player, and adding
  a neighborhood left it permanently out of the weekly market drift. Anything else you add to `S`
  belongs in `repairCareer()` the same day you add it — especially if arithmetic touches it.
- **A client file added to `data/` reaches a career already under way** (#956). `repairCareer()`
  puts every client the save has never heard of (in none of `clientQueue`, `usedClients` and the
  book) on the end of the queue, lowest rung first and then by id. Not shuffled in: repair runs on
  every load and may not draw from `rand()`, and the front of the queue is who intake hands over
  next. Before this a career older than a client file never met that client.
- **Four doors hand out a client and one function gates them**: intake, a happy client's referral,
  the Monday lead and Ruth's call all ask `inReach()` in `engine/clients.js`. Ruth's call was
  written without the gate and sent a Rookie Agent buyers above the rung; a fifth door calls
  `inReach()` or the suite fails on a second copy of the rule.
- **Removing content from a live career is safe now too.** `repairCareer()` also drops any
  `listingsState` / `market.nb` / `knowledge` entry whose id no longer has a matching file in
  `data/`. Without that, `calendar.js`'s daily aging loop — `for (const id in S.listingsState)`,
  reading `DB.listings[id].address` on a price cut or an off-market roll — throws the first time
  that loop reaches an id whose content file is gone.
- **A deal mid-contract on deleted content is voided, and the rule is written down** (#861).
  The purge above covers state keyed BY a content id; this covers state that POINTS AT one.
  `repairCareer()` drops a deal whose listing, other agent, or client record is gone, drops a
  client record whose file is gone (and its ids out of `clientQueue` / `usedClients`), drops a
  player listing whose seller is gone, drops offers naming a missing agent, and takes the
  schedule items, pending choices and `rec.dealId` with them. What the player is left holding:
  - **Nothing is paid and nothing is charged.** No commission, XP or closing for a sale that
    cannot happen, and none of the reputation or satisfaction `killDeal()` and
    `failSellerDeal()` take for a collapse, because nobody caused this one.
  - **The client is released and told.** A buyer goes back to looking with the patience they
    had. A seller whose buyers' agent was deleted goes back to `live` with the interest the
    listing had. Each gets one Ledger line filed under their own `recId`, written once.
  - **A deal that already ended leaves silently.** A closing on a listing deleted later keeps
    its commission and its place in `stats`; only an offer or contract still on the table gets
    a line.
  - **A choice in the queue stays only if every id on it resolves**: `dealId`, `plId`, `recId`,
    `agentId`, `clientId`, `brokerageId`. `ui.js` reads straight through all of them.
  A listing left flagged `underContract` with no deal behind it goes back on the market,
  only when no deal in any stage references it.
  **Convention: delete a listing or a client file whenever the content calls for it, and an
  agent once no listing in `data/` names them; a save under contract on it loses the deal and
  nothing else.**
- **A file that names an id nothing has is a content error, and the loader leaves it out**
  (#879). `dropBrokenContent()` in `js/data.js` runs once at the end of `loadAll()`: a listing
  whose `listingAgentId` or `neighborhood` is not in `data/` is dropped, a seller whose house
  stands in a missing neighborhood is dropped with it, a buyer loses the missing area from
  their list, and an event whose handler names a missing agent or brokerage is dropped. Each
  one is a line in the console naming the file and the id, and the page shows one toast with
  the count. A save that had a deal on a dropped listing meets `repairCareer()` as a listing
  that is gone, so it takes #861's void. Before this the MLS board rendered no cards at all
  (`ui.js` reads `DB.agents[l.listingAgentId].name` on every flyer), and a contract on such a
  listing closed and paid. `tools/smoke.mjs` runs the same pass over `data/` before anything
  else and exits 1 on any line, along with: every file the manifest names exists and parses,
  no path listed twice, no id used twice, every file in a folder is on the manifest, every
  agent's brokerage exists. **A file the manifest names and that is not there still stops the
  page** ("Failed to load data/..."); the suite is what catches that one.
- **`log(text, cls, kind, recId)`'s fourth argument tags a line as belonging to one client.** Any
  new call site that's about a specific client should pass that client's `rec.recId` — it's what
  the Ledger's per-client filter matches on. Leave it `undefined` for anything not about one client
  (a market-rate shift, a weekly announcement, a brokerage recruitment offer).
- `tools/smoke.mjs` is a fast regression check: `node tools/smoke.mjs` should end with
  `SMOKE OK: <n> passed`, and exits non-zero on any miss. It covers the buyer loop, the seller
  loop, 40 days of calendar, the whole save path (corrupt blobs refused, legacy saves
  repaired, export re-imported, the version stamp), the hall (filed once, kept across a wipe,
  merged on import, the two members' files refusing each other) and the commercial tier (the
  ladder gate on all three doors clients come through, the income model, the loan constant
  amortized rather than re-derived, and the two assertions that the sizing branch consumes no
  randomness), and what a contract on deleted content leaves behind (no payout, no
  penalty, one line under the client's name), the content check with a doctored copy of `data/` for each thing it can say (#879), and the seller side of the commercial tier (#1009 to #1011, with the seeded sweeps and 20 autopilot careers as bands that fail the build). 725 assertions. It is blind to the wiring by design —
  `cd Tools/board-check && npm run games closing-time` drives the real page.
