// engine.js — The Fourth Quarter 3D · night-sim engine
// Pure logic, no three.js. Drives arrivals, tickets, prep, revenue, mood,
// and the Mules game beats. The 3D layer consumes events; tests run in node.

export const MENU = {
  wings:  { id:"wings",  name:"Wing Basket",   price:9,  kind:"food",  prep:[14,22] },
  burger: { id:"burger", name:"Smash Burger",  price:11, kind:"food",  prep:[16,26] },
  nachos: { id:"nachos", name:"Loaded Nachos", price:8,  kind:"food",  prep:[10,18] },
  fries:  { id:"fries",  name:"Basket o' Fries", price:5, kind:"food", prep:[8,14]  },
  beer:   { id:"beer",   name:"Draft Beer",    price:6,  kind:"drink", prep:[4,7]   },
  soda:   { id:"soda",   name:"Soda",          price:3,  kind:"drink", prep:[3,5]   },
};
export const FOOD  = Object.values(MENU).filter(m => m.kind === "food").map(m => m.id);
export const DRINK = Object.values(MENU).filter(m => m.kind === "drink").map(m => m.id);

// share of the night's arrivals per hour, 5 PM → 1 AM
export const HOUR_W = [0.07, 0.11, 0.15, 0.17, 0.17, 0.15, 0.11, 0.07];

export const PATIENCE = 55;      // seconds a patron waits on a ticket before walking
export const BOSS_TIP = 2;       // flat extra tip when the owner delivers
export const BOSS_MOOD = 0.012;  // room-mood bump per boss delivery
// The regulars drift in over hours 1-3 (the 2D build's `i % 3 === h - 1`),
// the i-th name on the list due at the hour below. Never hour 0: the doors
// have just opened, and never the rush.
export const REGULAR_HOURS = [1, 2, 3];
// league.js's MULES, which this file cannot import (league.js imports it).
// smoke-regulars.mjs holds the two equal.
export const HOME_TEAM = "FVM";
export const SNUB_MOOD = 0.02;   // a regular finds their usual 86'd: the room hears about it
// The night's moments (events.js) fire at hour boundaries in this range,
// inclusive: never as the doors open, never in last call's hour. The same
// pair as events.js's EVENT_HOURS; smoke-events.mjs holds the two equal.
export const EVENT_HOURS = [1, 6];
// The fourth quarter starts two thirds of the way through hour 5: the game
// runs from kickoff at hour 2 to the whistle at hour 6, and the screens give
// the first third of hour 5 to halftime (main.js updateBroadcast). AU03's
// swell plays on it.
export const Q4_AT = 5 + 2 / 3;
// A dead screen on a game night thins the walk-ins and the next round to
// 70%; dead sound to 85%. The 2D build only docked mood — "fewer folks stick
// around" was a line, not a number. Here it is a number.
export const TV_BROKEN_DRAW = 0.7;
export const SOUND_BROKEN_DRAW = 0.85;

export function hourName(h) {
  const hh = 17 + h;
  const d = ((hh - 1) % 12) + 1;
  return `${d} ${hh >= 24 || hh < 12 ? "AM" : "PM"}`;
}

let _seedState = null;
export function seed(n) { _seedState = n >>> 0; }
/** One mulberry32 step: the next state and the value in [0, 1) it yields.
 *  Exported so league.js rolls its results off the same generator, stepped
 *  over the league's own saved state rather than this module's. */
export function mulberry32(state) {
  state = ((state | 0) + 0x6D2B79F5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { state, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}
function rnd() {
  if (_seedState === null) return Math.random();
  // deterministic runs for tests
  const r = mulberry32(_seedState);
  _seedState = r.state;
  return r.value;
}
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[Math.floor(rnd() * a.length)];

let _tid = 0;

export class NightEngine {
  /**
   * @param {object} opts
   *  crowdTarget  — patrons expected over the whole night
   *  gameNight    — Mules game on the screens tonight
   *  hourLenSec   — real seconds per sim hour at 1× speed
   *  seats        — venue seat cap (spawns pause when full)
   *  stock        — {itemId: servings}; mutated as tickets fire. Omit for infinite.
   *  promo        — 'none'|'wingnight'|'happyhour'|'watchparty'
   *  foodMult     — cook prep-speed multiplier; 0 = kitchen's closed (no cook on shift)
   *  drinkMult    — bartender prep-speed multiplier; 0.55 default = servers cover the taps, badly
   *  plateMult    — shelf-price multiplier for food, from the supply house's sourcing (1 if omitted)
   *  home         — the Mules are at home tonight (league.js says; a coin flip if omitted)
   *  winProb      — chance the Mules win tonight's game (league.js's odds; 0.55 if omitted)
   *  regulars     — campaign.js's regularsIn(): who is in tonight. Each comes
   *                 through the door as a spawn of its own during hours 1-3,
   *                 counted in `inBar` and `arrivals` like anyone else, so the
   *                 seat cap and the crowd number keep agreeing with the room.
   *  moments      — the night's event cards (events.js), handed in as three
   *                 things so this file stays import-free: `budget` (how many
   *                 may fire tonight), `view()` (the books' half of the card
   *                 view: rep, buzz, the roster, the season), and `roll(view)`
   *                 (the picker: null or a card). The engine asks at every
   *                 hour boundary in EVENT_HOURS with no moment pending, keeps
   *                 the pending one, resolves it, and spends its effects. Omit
   *                 for a night with no moments in it.
   */
  constructor(opts = {}) {
    // `?? default` is not enough for the numbers: it only catches null and
    // undefined, and every one of these arrives as campaign arithmetic. A NaN
    // crowdTarget — which is what `forecast()` returns if the campaign's day is
    // ever off the calendar — makes `spawnDebt` NaN, so `while (spawnDebt >= 1)`
    // is never true and the whole eight-hour night runs with nobody in it and
    // nothing logged. Falling back to the default plays a night instead.
    this.crowdTarget = fin(opts.crowdTarget, 46);
    this.gameNight   = opts.gameNight ?? true;
    this.hourLenSec  = Math.max(1, fin(opts.hourLenSec, 45));
    this.seats       = Math.max(1, Math.floor(fin(opts.seats, 30)));
    this.stock       = opts.stock ?? null;
    this.promo       = opts.promo ?? "none";
    // These three are roleMult()/beerMult() output. foodMult 0 is meaningful —
    // it's "no cook on shift, kitchen's closed" — so the floor is 0, not 1.
    this.foodMult    = Math.max(0, fin(opts.foodMult, 1));
    this.drinkMult   = Math.max(0, fin(opts.drinkMult, 1));
    this.beerMult    = Math.max(0, fin(opts.beerMult, 1));
    // the supply house's sourcing (supply.js): what a plate of food sells for
    this.plateMult   = Math.max(0, fin(opts.plateMult, 1));

    this.t = 0;                 // sim seconds elapsed
    this.hour = 0;              // 0..8
    this.done = false;
    this.mood = 0.7;            // 0..1 room mood
    this.revenue = 0; this.tips = 0;
    this.served = 0; this.walkouts = 0; this.bossServes = 0; this.crafted = 0;
    // bodies through the door tonight, counted at the spawn rather than derived:
    // `served` counts orders and `walkouts` counts people, so their sum is not a
    // headcount. campaign.js's regular-minting gate reads this one.
    this.arrivals = 0;
    this.inBar = 0;             // agents currently seated/entering (3D layer maintains)
    this.spawnDebt = 0;         // fractional arrivals accumulator
    this.tickets = [];          // {id, patronId, itemId, kind, placedAt, readyAt, state:'prep'|'ready'|'carried'|'done'|'dead', claimedBy}
    // the coin is flipped whether or not `home` is given, so a seeded run's
    // draw sequence is the same either way
    const coin = ri(0, 1) === 1;
    this.game = { started: false, finished: false, win: null, home: opts.home ?? coin };
    this.winProb = clamp(fin(opts.winProb, 0.55));
    this.log = [];
    this.queued = [];           // events raised between updates (a snub), handed out on the next
    // The floor's own record of the regulars, which the books read at close:
    // who is due when, who is still at the door because the room was full,
    // who got the usual, who found it 86'd, and whose first round was on the
    // house. Ids only — campaign.js owns the people.
    this.regulars = Array.isArray(opts.regulars) ? opts.regulars.filter(r => r && typeof r === "object" && r.id != null) : [];
    this.regularQueue = [];        // due, and waiting on a stool
    this.regularsSeated = [];      // ids, in the order they came through the door
    this.snubbed = new Set();      // ids whose usual was gone when they ordered
    this.comped = new Set();       // ids whose first round the boss comped
    // The night's moments (Phase 8). One pending at a time; the sim runs on
    // underneath it. Effects land here as they resolve — cash into the take,
    // mood and stock onto the floor now — and the rest is carried to the
    // books as a record: rep, buzz, loyalty and staff move at settlement,
    // never here, because campaign.js owns those numbers (#213).
    const mo = opts.moments && typeof opts.moments === "object" ? opts.moments : null;
    this.momentBudget = mo ? Math.max(0, Math.floor(fin(mo.budget, 0))) : 0;
    this.momentView = mo && typeof mo.view === "function" ? mo.view : () => ({});
    this.momentRoll = mo && typeof mo.roll === "function" ? mo.roll : () => null;
    this.moment = null;            // { event, openedAt, hour } while one waits on the boss
    this.moments = [];             // resolved tonight: { id, choice, auto, hour }
    this.flags = { tapBroken: false, tvBroken: false, soundBroken: false, goldLapsed: false };
    this.eventNet = 0;             // signed dollars the moments moved, in the take
    this.eventRep = 0; this.eventBuzz = 0; this.eventLoyalty = {};
    this.eventAccount = 0;         // signed dollars of standing with the supply house, for the books
    this.staffChanges = [];        // { name, wage } raises and { name, quit: true } walkouts, for the books
    this.wager = 0;                // dollars on the Mules tonight; settled at the final
  }

  logLine(txt, cls) { this.log.push({ t: this.t, hour: Math.min(7, this.hour), txt, cls }); return { type: "log", txt, cls }; }

  /** Advance the sim by dt seconds. Returns an array of events for the 3D layer. */
  update(dt) {
    if (this.done) return [];
    const ev = this.queued.splice(0);
    const prevHour = this.hour;
    this.t += dt;
    this.hour = Math.min(8, Math.floor(this.t / this.hourLenSec));

    if (this.hour !== prevHour) {
      if (this.hour >= 8) {
        this.done = true;
        // an unanswered moment does not hold the doors: it goes the way the
        // first option goes, and the record says nobody chose it
        if (this.moment) ev.push(...this.resolveMoment(0, true));
        ev.push({ type: "lastCall" }, this.logLine("Last call. Lights up, tabs out.", "hl"));
        return ev;
      }
      ev.push({ type: "hour", hour: this.hour, label: hourName(this.hour) });
      // the regulars due this hour join the door's queue; they take a stool
      // below, through the same gate as everyone else. Every hour between
      // the last update and this one is walked, so a clock that jumps (the
      // dev menu's skip, a test's warp) still brings in the ones it passed.
      for (let h = prevHour + 1; h <= this.hour; h++) {
        const slot = REGULAR_HOURS.indexOf(h);
        if (slot < 0) continue;
        for (let i = 0; i < this.regulars.length; i++) if (i % REGULAR_HOURS.length === slot) this.regularQueue.push(this.regulars[i]);
      }
      // Mules game beats
      if (this.gameNight && this.hour === 2 && !this.game.started) {
        this.game.started = true;
        ev.push({ type: "kickoff" }, this.logLine("Kickoff! Every head turns to the screens.", "ev"));
      }
      if (this.gameNight && this.hour === 6 && !this.game.finished) {
        this.game.finished = true;
        this.game.win = rnd() < this.winProb;
        this.mood = clamp(this.mood + (this.game.win ? 0.14 : -0.12));
        ev.push({ type: "final", win: this.game.win },
          this.logLine(this.game.win
            ? "FINAL: Mules win! The room ERUPTS."
            : "FINAL: Mules drop it. Tabs close early tonight.", this.game.win ? "g" : "b"));
        if (this.wager > 0) {
          this.eventNet += this.game.win ? this.wager : -this.wager;
          ev.push(this.logLine(this.game.win
            ? `Vic pays up. $${this.wager} out from under the register, and the story is yours.`
            : `Vic collects. $${this.wager} walks out the door in Sharks teal.`, this.game.win ? "g" : "b"));
        }
      }
      // the hour's moment, once the last one is answered: every hour between
      // the last update and this one gets its roll, so a warped clock does
      // not skip the hours it passed — but only one card can wait at a time
      for (let h = prevHour + 1; h <= this.hour && !this.moment; h++) {
        if (h < EVENT_HOURS[0] || h > EVENT_HOURS[1]) continue;
        const card = this.momentRoll(this.view(h));
        if (card) ev.push(...this.openMoment(card));
      }
    }

    // the fourth quarter, once, on a game night between kickoff and the
    // whistle; a clock warped past the whistle's hour skips it, whether or not
    // the whistle itself was blown (a jump from hour 5 to 7, the dev menu's
    // skip to close, passes hour 6 without the final). No draw is taken.
    if (this.gameNight && this.game.started && !this.game.finished && !this.game.q4
      && this.t >= Q4_AT * this.hourLenSec && this.t < 6 * this.hourLenSec) {
      this.game.q4 = true;
      ev.push({ type: "fourthQuarter" });
    }

    // arrivals — expected per second this hour, accrued into a debt counter
    if (this.hour < 8) {
      // a regular at the door goes in ahead of the walk-ins, and only when
      // there is a stool: a full room holds them at the door, it does not
      // stand them beside the seat cap
      while (this.regularQueue.length && this.inBar < this.seats) {
        const r = this.regularQueue.shift();
        this.inBar++; this.arrivals++;
        this.regularsSeated.push(r.id);
        ev.push({ type: "spawn", mulesFan: r.team === HOME_TEAM, regular: r });
      }
      const perSec = (this.crowdTarget * HOUR_W[this.hour]) / this.hourLenSec;
      this.spawnDebt += perSec * dt * (0.85 + rnd() * 0.3) * this.drawMult();
      while (this.spawnDebt >= 1) {
        this.spawnDebt -= 1;
        if (this.inBar < this.seats) {
          this.inBar++; this.arrivals++;
          ev.push({ type: "spawn", mulesFan: this.gameNight && rnd() < 0.55 });
        } // full room: they see the line out the door and keep walking — no event
      }
    }

    // kitchen & bar prep
    for (const tk of this.tickets) {
      if (tk.state === "prep" && this.t >= tk.readyAt) {
        tk.state = "ready";
        ev.push({ type: "ready", ticket: tk });
      }
      if ((tk.state === "prep" || tk.state === "ready") && this.t - tk.placedAt > PATIENCE) {
        tk.state = "dead"; // patron gave up — 3D layer decides the walkout
        ev.push({ type: "impatient", ticket: tk });
      }
    }
    return ev;
  }

  inStock(itemId) {
    if (MENU[itemId].kind === "food" && this.foodMult <= 0) return false; // no cook = kitchen's closed
    if (itemId === "beer" && this.flags.tapBroken) return false;          // the line to the kegs is dead
    return !this.stock || (this.stock[itemId] || 0) > 0;
  }

  // ---------- the night's moments (Phase 8) ----------
  /** How the night's flags thin the room. A dead screen on a game night
   *  loses the walk-ins who came for it; dead sound costs less. Read by the
   *  arrival stream and by roundChance(). */
  drawMult() {
    let m = 1;
    if (this.flags.tvBroken && this.gameNight) m *= TV_BROKEN_DRAW;
    if (this.flags.soundBroken) m *= SOUND_BROKEN_DRAW;
    return m;
  }
  /** The chance a patron who just finished orders another round — the
   *  floor's number, kept here so the night's flags reach it. */
  roundChance() {
    return (this.gameNight && !this.game.finished ? 0.72 : 0.45) * this.drawMult();
  }
  /** The card view, live: the books' half from the caller, the floor's half
   *  from here. `hour` may be given for a roll at a boundary the clock
   *  jumped over. */
  view(hour = this.hour) {
    return {
      ...this.momentView(),
      hour, crowd: this.inBar, crowdTarget: this.crowdTarget, mood: this.mood,
      stock: this.stock || {}, gameNight: this.gameNight, gameDone: this.game.finished,
      flags: { ...this.flags }, wager: this.wager,
      fired: this.moments.map(m => m.id).concat(this.moment ? [this.moment.event.id] : []),
      budget: this.momentBudget,
    };
  }
  /** A card fires: it waits on the floor until the boss answers it or the
   *  night ends. One at a time; a second card while one waits is refused. */
  openMoment(card) {
    if (this.moment || !card || !card.id || !Array.isArray(card.choices) || !card.choices.length) return [];
    this.moment = { event: card, openedAt: this.t, hour: this.hour };
    return [{ type: "moment", event: card }, this.logLine(`⚠ ${card.title}!`, "ev")];
  }
  /** The boss answers. `idx` off the table is the first option — which is
   *  also what last call does, with `auto` set so the record says so. The
   *  choice's effects apply here, once; the returned events carry the
   *  choice's line and whatever the floor has to act on. Returns [] when
   *  nothing was waiting. */
  resolveMoment(idx, auto = false) {
    const m = this.moment;
    if (!m) return [];
    this.moment = null;
    const card = m.event;
    const i = Number.isInteger(idx) && idx >= 0 && idx < card.choices.length ? idx : 0;
    const out = card.choices[i].resolve(this.view(), rnd) || {};
    const fx = Array.isArray(out.fx) ? out.fx : [];
    this.moments.push({ id: card.id, choice: i, auto: !!auto, hour: Math.min(7, this.hour), fx });
    const ev = [{ type: "momentClosed", event: card, choice: i, auto: !!auto }];
    if (out.line) ev.push(this.logLine(out.line, out.cls || "hl"));
    ev.push(...this.applyEffects(fx));
    return ev;
  }
  /** Spend a list of effects (events.js's EFFECT_KINDS). What the floor has
   *  to see — bodies leaving, a staffer walking — comes back as events;
   *  what the books settle is accumulated for summary(). */
  applyEffects(fx) {
    const ev = [];
    for (const f of fx || []) {
      if (!f || typeof f !== "object") continue;
      if (Number.isFinite(f.cash)) this.eventNet += f.cash;
      if (Number.isFinite(f.mood)) this.mood = clamp(this.mood + f.mood);
      if (Number.isFinite(f.crowd) && f.crowd < 0) { const n = Math.min(this.inBar, Math.round(-f.crowd)); if (n > 0) ev.push({ type: "clearOut", n }); }
      if (Number.isFinite(f.crowdPct) && f.crowdPct < 0) { const n = Math.min(this.inBar, Math.round(this.inBar * -f.crowdPct)); if (n > 0) ev.push({ type: "clearOut", n }); }
      if (f.stock && typeof f.stock === "object" && this.stock) {
        for (const id in f.stock) if (id in MENU && Number.isFinite(f.stock[id])) this.stock[id] = Math.max(0, (this.stock[id] || 0) + f.stock[id]);
      }
      if (Number.isFinite(f.rep)) this.eventRep += f.rep;
      if (Number.isFinite(f.buzz)) this.eventBuzz += f.buzz;
      if (Number.isFinite(f.account)) this.eventAccount += f.account;
      if (Number.isFinite(f.loyalty) && Array.isArray(f.who)) for (const id of f.who) this.eventLoyalty[id] = (this.eventLoyalty[id] || 0) + f.loyalty;
      if (typeof f.flag === "string" && f.flag in this.flags) this.flags[f.flag] = true;
      if (f.staff && typeof f.staff === "object" && typeof f.staff.name === "string" && Number.isFinite(f.staff.wage)) this.staffChanges.push({ name: f.staff.name, wage: f.staff.wage });
      if (typeof f.staffQuit === "string") { this.staffChanges.push({ name: f.staffQuit, quit: true }); ev.push({ type: "staffQuits", name: f.staffQuit }); }
      if (Number.isFinite(f.wager) && f.wager > 0) this.wager += f.wager;
    }
    return ev;
  }

  /** Tonight's shelf price for an item, given the promo and current hour. */
  price(itemId) {
    const item = MENU[itemId];
    let p = item.price;
    if (this.promo === "wingnight" && itemId === "wings") p *= 0.6;
    if (this.promo === "happyhour" && item.kind === "drink" && this.hour < 2) p *= 0.75;
    if (itemId === "beer") p *= this.beerMult;
    // premium sourcing, until "The Good Stuff Ran Out" is cooked around
    if (item.kind === "food" && !this.flags.goldLapsed) p *= this.plateMult;
    return Math.round(p * 100) / 100;
  }

  /** A seated patron decides what they want. Registers a prep ticket.
   *  Consumes a serving from stock; returns null if the item is 86'd.
   *  `regularId` marks a regular's ticket; `comped` opens it at $0. */
  placeTicket(patronId, itemId, { regularId = null, comped = false } = {}) {
    if (!this.inStock(itemId)) return null;
    if (this.stock) this.stock[itemId]--;
    const item = MENU[itemId];
    const mult = item.kind === "food" ? this.foodMult : this.drinkMult;
    const prepSec = ri(item.prep[0], item.prep[1]) / Math.max(0.2, mult);
    const tk = {
      id: ++_tid, patronId, itemId, kind: item.kind, price: this.price(itemId),
      placedAt: this.t, readyAt: this.t + prepSec,
      state: "prep", claimedBy: null, regularId, comped: false,
    };
    this.tickets.push(tk);
    if (comped) this.comp(tk.id);
    return tk;
  }

  /** A regular's first order, spelled out: the usual if the shelf has it,
   *  else what anyone else would get — and the snub is recorded, once, so
   *  the floor can say so and the books can read it. Returns the item id, or
   *  null when the shelves are bare. */
  usualFor(regular, round) {
    if (round === 0 && regular && this.inStock(regular.usual)) return regular.usual;
    if (round === 0 && regular) this.snub(regular);
    return this.chooseOrder(round);
  }
  snub(regular) {
    if (this.snubbed.has(regular.id)) return;
    this.snubbed.add(regular.id);
    this.mood = clamp(this.mood - SNUB_MOOD);
    const usual = MENU[regular.usual] ? MENU[regular.usual].name : regular.usual;
    this.queued.push(this.logLine(`${String(regular.name || "A regular").split(" ")[0]} came in for the ${usual} and you're out.`, "b"));
  }

  /** The boss puts a regular's round on the house. The ticket rings at $0;
   *  the tip is still figured on the shelf price, since the regular tips on
   *  what it would have cost. Once per regular per night — the second E is a
   *  no-op, and so is a ticket already paid for. */
  comp(ticketId) {
    const tk = this.tickets.find(t => t.id === ticketId);
    if (!tk || tk.regularId == null || tk.comped || tk.state === "done" || tk.state === "dead") return null;
    if (this.comped.has(tk.regularId)) return null;
    tk.comped = true; tk.price = 0;
    this.comped.add(tk.regularId);
    return tk;
  }

  /** Pick a plausible in-stock order for a patron; null = nothing left to sell.
   *  Game nights skew beer-heavy; Wing Night skews wings. */
  chooseOrder(round) {
    const foods = FOOD.filter(id => this.inStock(id));
    const drinks = DRINK.filter(id => this.inStock(id));
    if (!foods.length && !drinks.length) return null;
    const pickFood = () => {
      if (this.promo === "wingnight" && foods.includes("wings") && rnd() < 0.6) return "wings";
      return pick(foods);
    };
    const pickDrink = () => {
      const beerP = this.gameNight ? 0.8 : 0.65;
      if (drinks.includes("beer") && rnd() < beerP) return "beer";
      return pick(drinks.filter(d => d !== "beer").length ? drinks.filter(d => d !== "beer") : drinks);
    };
    let wantFood = round === 0 ? rnd() < (this.promo === "wingnight" ? 0.62 : 0.55)
                               : !(rnd() < (this.gameNight ? 0.82 : 0.68)) && rnd() < 0.42;
    if (this.promo === "happyhour" && this.hour < 2) wantFood = wantFood && rnd() < 0.6;
    if (wantFood && foods.length) return pickFood();
    if (drinks.length) return pickDrink();
    return foods.length ? pickFood() : null;
  }

  /** Oldest still-cooking/pouring ticket of a kind — what the player's stove/tap
   *  minigame targets. Doesn't care who (if anyone) is claimed to carry it later. */
  oldestPrep(kind) {
    const list = this.tickets.filter(t => t.state === "prep" && t.kind === kind);
    return list.length ? list.sort((a, b) => a.placedAt - b.placedAt)[0] : null;
  }

  /** Player worked a ticket by hand at the stove/tap. A clean hit finishes it
   *  right now (flagged for a small tip bonus on delivery); a miss still shaves
   *  real time off it — showing up and trying beats standing around. */
  workTicket(ticketId, hit) {
    const tk = this.tickets.find(t => t.id === ticketId);
    if (!tk || tk.state !== "prep") return null;
    if (hit) { tk.readyAt = this.t; tk.playerCrafted = true; }
    else tk.readyAt = Math.max(this.t + 1, tk.readyAt - 6);
    return tk;
  }

  claim(ticketId, carrierId) {
    const tk = this.tickets.find(t => t.id === ticketId);
    if (!tk || tk.state !== "ready" || tk.claimedBy) return null;
    tk.claimedBy = carrierId; tk.state = "carried";
    return tk;
  }

  /** Carrier hands the order to its patron. */
  deliver(ticketId, byBoss = false) {
    const tk = this.tickets.find(t => t.id === ticketId);
    if (!tk || tk.state !== "carried") return null;
    tk.state = "done";
    const item = MENU[tk.itemId];
    const shelfPrice = tk.price ?? this.price(tk.itemId);
    const tipBase = tk.comped ? this.price(tk.itemId) : shelfPrice;
    const waited = this.t - tk.placedAt;
    const speedFactor = clamp(1 - waited / (PATIENCE * 1.4), 0.1, 1); // fast service tips better
    let tip = Math.round(tipBase * (0.12 + 0.13 * speedFactor) * this.mood * 100) / 100;
    if (tk.playerCrafted) { tip += 0.75; this.crafted++; }
    if (byBoss) { tip += BOSS_TIP; this.bossServes++; this.mood = clamp(this.mood + BOSS_MOOD); }
    this.revenue += shelfPrice; this.tips += tip; this.served++;
    this.mood = clamp(this.mood + 0.004);
    return { item, price: shelfPrice, tip, byBoss, waited };
  }

  /** Patron storms out (dead ticket, or no seat found). */
  walkout(patronId) {
    this.walkouts++; this.inBar = Math.max(0, this.inBar - 1);
    this.tickets.forEach(t => { if (t.patronId === patronId && (t.state === "prep" || t.state === "ready")) t.state = "dead"; });
    this.mood = clamp(this.mood - 0.03);
  }

  /** Patron finishes up and heads home happy. */
  depart() { this.inBar = Math.max(0, this.inBar - 1); }

  readyUnclaimed(kind) {
    return this.tickets.filter(t => t.state === "ready" && !t.claimedBy && (!kind || t.kind === kind));
  }

  summary() {
    const totalSeen = this.served + this.walkouts;
    return {
      revenue: Math.round(this.revenue), tips: Math.round(this.tips * 100) / 100,
      served: this.served, walkouts: this.walkouts, bossServes: this.bossServes, crafted: this.crafted,
      arrivals: this.arrivals,
      // the floor's word on the regulars, ids only; campaign.js reads `comped`
      // at settlement and the box score reads the rest
      regularsSeated: this.regularsSeated.slice(), snubbed: [...this.snubbed], comped: [...this.comped],
      serviceRate: totalSeen ? Math.round(100 * this.served / (this.served + this.walkouts)) : 100,
      mood: this.mood, game: this.game,
      // the night's moments: what they moved in the till tonight (already in
      // `total`) and what the books move at settlement
      moments: {
        net: Math.round(this.eventNet), rep: this.eventRep, buzz: this.eventBuzz, account: this.eventAccount,
        loyalty: { ...this.eventLoyalty }, staff: this.staffChanges.map(x => ({ ...x })),
        flags: { ...this.flags }, wager: this.wager,
        resolved: this.moments.map(m => ({ id: m.id, choice: m.choice, auto: m.auto, hour: m.hour })),
      },
      total: Math.round(this.revenue + this.tips + this.eventNet),
    };
  }
}

export function clamp(v, lo = 0, hi = 1) { return Math.max(lo, Math.min(hi, v)); }

/** A finite number, or the fallback. `campaign.js` has the same helper and the
 *  same reason for it — see the note above `repairCampaign()`. */
export function fin(v, fallback) { return Number.isFinite(v) ? v : fallback; }
