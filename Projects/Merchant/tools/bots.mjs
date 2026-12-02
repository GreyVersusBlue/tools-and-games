// Balance bots (ARCHITECTURE 7.3): node tools/bots.mjs [--games N] [--seed S] [--bots a,b] [--house id] [--workers 3] [--length acts|full|both]
//
// Plays N seeded three-act games per bot through the engine's public surface (index.js) and
// prints a table. Exits 1 when a threshold below is breached. No browser, no clock, plain Node.
//
// Papers (MER-68): a bot answers every card and letter by the policy below (CARD POLICY); `random` takes a random
// choice that holds. They differ in what they send out:
//   careful  open legs only (no waiting), the engine's default venture (`proposePlan`, DESIGN 2.2 rule 1) on the road whose
//            estimate, once the road's risk is counted, pays the widest margin a season; one out at a time, own money
//   greedy   the engine's default venture, a fifth of its money in each, on the road whose estimate pays most dinars (half the
//            risk counted, its eye on each road wobbling by half either way), waiting allowed, any number out
//            (MER-92: both read the sheet's own estimate, `estimate`, and send what it proposes)
//   random   any destination, any good, any size
//   qirad    greedy's choice and a medium cargo, always under a qirad with partners
//
// What every bot but `random` values and refuses (MER-51): an offer is the whole round trip (goods out sold at the far
// price, the best good there bought for the way home, less what each leg's risk is expected to take), money-only
// trips included, because the Sahara has nothing the house sells; no second agent to a stop one is already bound for;
// no load above half a market's depth in one good; no stake under five times the wage bill of the road. An expedition
// still on the road at the act jump is settled off stage and counts as a trip, tagged with its route, so the table
// can give the median by direction. The four directions and their limits are DIRECTIONS and LIMITS below.
//
// Defaults: 2,000 games per bot, both lengths (the three-act length is about 22 minutes on three threads, the full years several times that; time --games 200 first), 20,000 by hand (--games 20000). Games rotate through the
// houses (--house to fix one). Seed of game i is SEED0 + i, so a run is repeatable.
// test/bots-smoke.mjs imports `playGame` and `run` and plays 200 games for CI.

import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { loadContent } from '../js/data.js';
import { newGame, openSeason, choose, paperChoices, canEndSeason, endSeason, recall, outfit, destinations, score, proposePlan, estimate, readEntry, sellHome, sellHomeQuote } from '../js/engine/index.js';
import { holds } from '../js/engine/conditions.js';
import { playedSeasons, year } from '../js/engine/calendar.js';
import { outEnd, jumpChances } from '../js/engine/routes.js';
import { truePrice, baseOf } from '../js/engine/market.js';
import { cityOf, REP_GROUPS } from '../js/engine/state.js';
import { netWealth, TRUST_BONUS_AT } from '../js/engine/score.js';
import { next } from '../js/engine/rng.js';

// ---- thresholds (the whole of the balance contract; change them here and nowhere else)
export const LIMITS = {
  routeShare: 0.60,        // no single route is greedy's most-used route in more than this share of greedy games
  brokeBySeason: 5,        // a careful player is broke (money under 0, empty warehouse, nothing on the road) by this season...
  brokeShare: 0.02,        // ...in more than this share of games
  carefulMedianAbove: 'p75', // careful's median score is above random's 75th percentile (the key names the percentile)
  cardDrawn: 0.01,         // every card of the content is drawn in at least this share of all games
  choiceTaken: 0.90,       // greedy takes no one choice more than this share of the times its card is offered
  agentsPinned: 0.50,      // careful ends the game with rep.agents at its ceiling (3) in fewer than this share of games (MER-61b, DECISIONS 2026-11-17 13:20)
  // Choices no policy can leave unsettled (MER-68). MER-69 rewrote fifteen of the sixteen so the other choice has a reason.
  // What is left is the scripted opening card, whose `go` is the one press that teaches sending an expedition (ui: outfit-first);
  // the check skips exactly this key and nothing near it.
  choiceExempt: ['first-expedition/go'],
  choiceMinOffers: 30,     // a card offered fewer times than this is not judged on its choices
  tripMedian: [0.10, 0.30],// careful's and greedy's median profit on a round trip after the wage, as a share of the house's stake. 10 to 30 percent is a design target (DECISIONS 2026-11-17 08:50), not a recorded figure; the one recorded anchor is Goitein, Letters of Medieval Jewish Traders, 1973, p. 35 note 27: profits were as a rule surprisingly low and a near doubling exceptional (so tripMedianMax)
  tripMedianMax: 1.0,      // no bot's median round trip reaches a doubling
};
// the four directions a destination belongs to (MER-51): a bot's trips are counted by where the road ends
export const DIRECTIONS = {
  mediterranean: ['venice', 'constantinople', 'tunis', 'famagusta', 'alexandria'],
  'levant-persia': ['damascus', 'aleppo', 'tabriz', 'samarkand'],
  'redsea-india': ['qus', 'quseir', 'aydhab', 'jeddah', 'aden', 'calicut', 'hormuz'],
  sahara: ['tuat', 'walata', 'gao'],
};
LIMITS.directionMin = 0.08;        // over the careful, greedy and qirad bots' trips together, each direction but the Mediterranean carries at least this share...
LIMITS.depthShare = 0.5;            // not a limit of the run: a sensible bot trades no more than this share of a market's depth in one good, which would move the price against it
LIMITS.wageBillShare = 5;           // not a limit of the run: a bot sends a stake of at least this many times the wage bill of the whole road (seasons times the agent's wage)
LIMITS.redseaMedianAtLeastMediterranean = true; // the long roads paid most (MER-51b); the rule is a comparison, so it has no number
LIMITS.carefulRank = 'A respected house';   // the score (MER-85): careful's median game ends in this rank (the words are city.json's `score.ranks`)
LIMITS.randomBelow = 2;             // ...random's median ends in one of this many lowest ranks
LIMITS.topRankShare = 0.01;         // ...the top rank is reached by the best game of a long run but by no more than this share of all games
LIMITS.partShare = 0.5;             // ...and for a sensible bot no one part of the score is more than this share of the median total before the house multiplier, so no single lever wins the game
LIMITS.ventureOverCards = 5;       // careful's median venture profit is at least this many times the median money of one season's cards (MER-92, DESIGN 2.2 rule 4)
LIMITS.mediterraneanMax = 0.60;    // ...and the Mediterranean at most this share. An estimate of balance, not a recorded figure: the long roads were risky and paid the most, so a sensible bot uses them sometimes
/** The stop ids of every `road` leaf in a card's `when`, nested in all and any as deep as they go (empty for a card with none). */
export function roadLeaves(when) {
  if (!when || typeof when !== 'object') return [];
  if (Array.isArray(when)) return when.flatMap(roadLeaves);
  return Object.entries(when).flatMap(([k, v]) => k === 'road' ? v : roadLeaves(v));
}
/** Every card id the content hands out on purpose rather than by a draw: the `card` of any effect or queued item anywhere in the content (cards, letters,
    events, returns), and with `opening` the city's scripted openings too (MER-162). The bots' row uses the effects alone: an opening card is on every desk from the first season. A weight-0 card nothing names is an orphan: nothing can ever put it on a desk. */
export function namedCards(content, { opening = false } = {}) {
  const out = new Set();
  const walk = (v, key) => {
    if (typeof v === 'string') { if (key === 'card') out.add(v); return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk({ cards: content.cards, letters: content.letters, events: content.events, returns: content.returns });
  if (opening) for (const list of Object.values(content.city?.opening ?? {})) for (const id of list) out.add(id);
  return out;
}
/** The calendar years the length plays (every year with at least one played season). */
export const yearsOf = (content, length) => new Set(playedSeasons(content.calendar, length).map(i => year(content.calendar, i)));
/** Whether a card's `when` can hold in some played year: a `year` leaf must meet one of `years`, every other leaf is taken as possible, `all` needs
    each part possible and `any` one. A card dated wholly outside the length (venice-pope-allows, 1344, in a three-act game) never can. */
export function inYears(when, years) {
  if (!when || typeof when !== 'object') return true;
  if (Array.isArray(when)) return when.every(w => inYears(w, years));
  return Object.entries(when).every(([k, v]) => k === 'year' ? [...years].some(y => y >= v[0] && y <= v[1]) : k === 'all' ? v.every(w => inYears(w, years)) : k === 'any' ? v.some(w => inYears(w, years)) : true);
}
export const SENSIBLE = ['careful', 'greedy', 'qirad'];
export const directionOf = dest => Object.keys(DIRECTIONS).find(d => DIRECTIONS[d].includes(dest)) ?? null;
export const DEFAULTS = { games: 2000, seed0: 1000, length: 'acts' };
export const BOTS = ['careful', 'greedy', 'random', 'qirad'];
// `first` presses the first choice that can be taken on every paper, sends nobody and recalls nobody (MER-86: the M4 play's
// 127 against careful's 95). It is not in BOTS (the smoke test and the checks that need a trip leave it out), but the command line
// plays it with the rest, so the table carries its row (MER-92: `first` below careful).
export const EXTRA_BOTS = ['first'];

// ---- a bot's own dice: a separate stream so the bot never shifts the engine's draws
export const dice = seed => { const st = { rng: (seed * 2654435761 + 12345) >>> 0 }; return () => next(st); };

// ---- what a bot knows of a price: the last letter, else the base it would guess
function priceOf(state, content, stop, good) {
  const home = cityOf(content, 'bots').home;
  if (stop === home) return truePrice(state, content, stop, good);
  const k = state.known[stop]?.[good];
  return k ? k.p : baseOf(state, content, stop, good);
}

const stopOf = (content, id) => content.stops.find(s => s.id === id);

/** The good the bot would buy at the far end to bring home: the one cheapest there against its home price, if
    that is under 80 percent of it (by what the bot knows). Null when none is. `except` is the good it carries out. */
function bestBack(state, content, home, d, except) {
  let best = null;
  for (const b of Object.keys(stopOf(content, d.stop).sells ?? {})) {
    if (b === except) continue;
    const homeB = truePrice(state, content, home, b);
    if (homeB === null) continue;
    const thereB = priceOf(state, content, d.stop, b);
    if (thereB >= homeB * 0.8) continue;
    const ratio = homeB / thereB;
    if (!best || ratio > best.ratio) best = { good: b, ratio, homeB, thereB };
  }
  return best;
}

/** What a bot expects the road to leave of what it carries: goods lose their share on the way out and again on
    the way back (a loss takes a part of each good, or the whole vessel), money only in the whole-vessel losses.
    Counted from each leg's own risk, as the engine rolls it. Returns { out, back } as shares kept, for goods and for money. */
function keeps(content, route) {
  const J = jumpChances(content);
  const part = (J.partial[0] + J.partial[1]) / 2;
  const cut = (legs, loss) => legs.reduce((k, l) => k * (1 - l.risk * loss), 1);
  const far = outEnd(route), out = route.legs.slice(0, far + 1), home = route.legs.slice(far + 1);
  const goods = J.wholeLoss + (1 - J.wholeLoss) * part, money = J.wholeLoss;
  return { goodsOut: cut(out, goods), goodsBack: cut(home, goods), moneyOut: cut(out, money), moneyBack: cut(home, money) };
}

/** Every (destination, good) the house could send now, with the margin by what the bot knows: the margin of the
    round trip, goods out sold at the far price and the best good bought there carried home. `good` is null for a
    trip that sends money only and buys goods there (the Sahara's way, where the house has nothing the stop buys). */
export function offers(state, content) {
  const home = cityOf(content, 'bots').home;
  const out = [];
  for (const d of destinations(state, content)) {
    const dest = stopOf(content, d.stop);
    const k = keeps(content, content.routes.find(r => r.id === d.route));
    for (const g of Object.keys(dest.sells ?? {})) {
      const homeP = truePrice(state, content, home, g);
      if (homeP === null) continue;
      const there = priceOf(state, content, d.stop, g);
      const back = bestBack(state, content, home, d, g);
      // goods out sell at the far price (less what the road took); the proceeds buy `back`, which the road taxes again
      out.push({ ...d, good: g, homeP, there, back, margin: (there / homeP) * k.goodsOut * (back ? back.ratio * k.goodsBack : k.moneyBack) - 1 });
    }
    const back = bestBack(state, content, home, d, null);
    if (back) out.push({ ...d, good: null, homeP: back.homeB, there: back.thereB, back, margin: k.moneyOut * back.ratio * k.goodsBack - 1 });
  }
  return out;
}

const freeAgents = (state, content) => content.agents.filter(a => {
  const r = state.agents[a.id];
  return r?.hired && r.where === cityOf(content, 'bots').home && !state.expeditions.some(x => x.agent === a.id);
});

/** The venture careful and greedy send (MER-92): every road open to `agent` is given the engine's default plan and its
    estimate, the ones that should pay (careful: by at least FLOOR of their stake, on roads with no waiting and at most six
    seasons there and back) are ranked, careful by margin on its stake a season and greedy by dinars, and the first the engine takes goes.
    Roads are priced unchecked (`check: false`), and the chosen plan is sent through `outfit`, which checks it. */
const FLOOR = 0.08;
const STAKE_SHARE = { careful: 0.5, greedy: 0.2 };   // the part of its money a bot puts into one venture (the sheet's default is a half). Greedy runs several small ones at once; at 300 games a share from a tenth to four fifths each left one or two of greedy's card choices just over nine in ten (MER-92: the cards' rescale, MER-96, moves those), and a fifth left the fewest
const RISK_WEIGHT = { careful: 1, greedy: 1.15 };   // how much of the road's chance of loss a bot counts against a venture: the estimate ignores it (the sheet warns in a word), a bot has to price it
export function venturePlan(bot, state, content, agent, roll = () => 0.5) {
  if (bot === 'careful' && state.expeditions.length >= 1) return null;   // one venture at a time (DESIGN 2.2 rule 4 says one or two; measured: a second put careful's median score two points lower, losing a whole venture costs more than the second earns)
  const busy = new Set(state.expeditions.map(x => content.routes.find(r => r.id === x.route)?.to));
  const list = [];
  const J = jumpChances(content);
  const takes = J.wholeLoss + (1 - J.wholeLoss) * (J.partial[0] + J.partial[1]) / 2;   // the share of a venture a loss takes, on average
  for (const d of destinations(state, content, agent)) {
    if (busy.has(d.stop)) continue;
    if (bot === 'careful' && (d.waits > 0 || d.seasons > 6)) continue;
    // a sensible bot sends no stake the wage bill of the road would swallow (MER-51): a road where the wage is a fixed cost
    // and the stop buys nothing the house sells (the desert's) gets a bigger share of the money than the bot's own
    const minStake = (agent.wage ?? 0) * d.seasons * LIMITS.wageBillShare;
    let plan = null, e = null;
    for (const share of [STAKE_SHARE[bot], 0.35, 0.5, 0.65, 0.8].filter(x => x >= STAKE_SHARE[bot])) {
      plan = proposePlan(state, content, agent, d.route, { check: false, share });
      e = plan && estimate(state, content, plan);
      if (!e || e.stake >= minStake) break;
    }
    if (!e || e.stake < minStake) continue;
    // what the venture is worth once the road's chance of losing a share of it is counted: (net + stake) comes home, less the share lost
    const lose = RISK_WEIGHT[bot] * e.risk * takes, ev = e.net - lose * (e.net + e.stake);
    if (ev <= 0 || (bot === 'careful' && ev < FLOOR * e.stake)) continue;
    // greedy's eye for a margin is not exact: what it makes of each road wobbles by half either way (its own dice), so one road (Aden's, which pays most on paper) is not its answer in two games of three
    list.push({ plan, score: bot === 'careful' ? ev / e.stake / d.seasons : ev * (0.5 + roll()), route: d.route });
  }
  list.sort((a, b) => b.score - a.score || (a.route < b.route ? -1 : 1));
  for (const r of list) {
    try { outfit(state, content, r.plan); return r.plan; } catch { /* the next road */ }
  }
  return null;
}

/** A plan for `agent` or null: the policy of each bot, ending in `sizes` tried from big to small. */
function plan(bot, state, content, agent, roll) {
  if (bot === 'first') return null;
  if (bot === 'careful' || bot === 'greedy') return venturePlan(bot, state, content, agent, roll);
  // a sensible bot does not send a second agent to a stop one of its expeditions is already bound for: the
  // market there is the same depth for both (random does not mind)
  const busy = new Set(bot === 'random' ? [] : state.expeditions.map(x => content.routes.find(r => r.id === x.route)?.to));
  const all = offers(state, content).filter(o => !busy.has(o.stop));
  if (!all.length) return null;
  const home = cityOf(content, 'bots').home;
  let pick, share, cap, buyBack = 0, contract = 'own';
  if (bot === 'careful') {
    const sound = all.filter(o => o.waits === 0 && o.seasons <= 6 && o.margin > 0.08);
    if (!sound.length) return null;
    pick = sound.reduce((a, b) => (b.margin / b.seasons > a.margin / a.seasons ? b : a));
    share = 0.15; cap = 10;
  } else if (bot === 'greedy' || bot === 'qirad') {
    pick = all.reduce((a, b) => (b.margin > a.margin ? b : a));
    if (pick.margin <= 0) return null;
    share = bot === 'greedy' ? 0.5 : 0.35; cap = 40; buyBack = bot === 'greedy' ? 2 : 1;
    if (bot === 'qirad') contract = 'qirad';
  } else {
    pick = all[Math.floor(roll() * all.length)];
    share = 0.1 + roll() * 0.5; cap = 40; buyBack = Math.floor(roll() * 3);
    if (roll() < 0.2) contract = 'qirad';
  }
  const dest = stopOf(content, pick.stop);
  const g = pick.good;
  // back: the good the offer was valued on first, then others cheaper there than at home by what the bot knows
  const others = Object.keys(dest.sells).filter(b => b !== g && b !== pick.back?.good && truePrice(state, content, home, b) !== null
    && priceOf(state, content, pick.stop, b) < truePrice(state, content, home, b) * 0.8)
    .sort((a, b) => (priceOf(state, content, pick.stop, a) / truePrice(state, content, home, a)) - (priceOf(state, content, pick.stop, b) / truePrice(state, content, home, b)));
  const back = (pick.back ? [pick.back.good, ...others] : others).slice(0, Math.max(buyBack, pick.back ? 1 : 0));
  const base = { agent: agent.id, route: pick.route, sell: g ? [g] : [], buy: back };
  const capitalOf = n => (g ? n * pick.homeP : n * pick.there);
  let n;
  if (g === null) {
    // money only: n units of the good bought there, paid for out of a purse (a toll's worth over)
    const depthThere = dest.sells[pick.back.good].depth;
    n = Math.min(cap, bot === 'random' ? depthThere : Math.ceil(depthThere * LIMITS.depthShare), Math.floor((state.money * share) / pick.there));
  } else {
    const have = state.stock[g] ?? 0;
    const afford = Math.floor((state.money * share) / pick.homeP);
    const depth = stopOf(content, home).sells[g]?.depth ?? 20;
    n = Math.min(cap, bot === 'random' ? depth : Math.ceil(Math.min(depth, dest.sells[g].depth) * LIMITS.depthShare), bot === 'careful' ? Math.max(have > 0 ? have : 0, afford) : have + afford);
    if (bot === 'careful' && have > 0) n = Math.min(n, Math.max(have, 1));
  }
  // shrink until the engine takes it (it checks money, stock and every rule in words)
  // a sensible bot sends no stake the wage bill of the road would swallow: a long road wants a big stake
  const minStake = bot === 'random' || contract === 'qirad' ? 0 : (agent.wage ?? 0) * pick.seasons * LIMITS.wageBillShare;
  for (; n >= 1 && capitalOf(n) >= minStake; n = n > 4 ? Math.floor(n * 0.7) : n - 1) {
    const p = g === null ? { ...base, cargo: {}, purse: Math.ceil(n * pick.there) } : { ...base, cargo: { [g]: n }, purse: 0 };
    if (contract === 'qirad') {
      p.contract = 'qirad';
      p.partners = Math.max(1, Math.floor(capitalOf(n) * 0.5));
    }
    try { outfit(state, content, p); return p; } catch { /* smaller */ }
  }
  return null;
}

/** The warehouse after the season's plans are sent (MER-153): what is left of a good no plan carried is sold at home, as a player
    sells after a big return. careful, greedy and qirad sell the most loads of each good that the stop's market takes without the
    price of the last load falling under SELL_FLOOR of the home price, and no more than LIMITS.depthShare of the market's depth at
    once (the rest waits for another season's price), and only loads that a whole season's plans left alone (`idle`: the loads left at the last check); a sale that brings in under SELL_MIN dinars is not worth the broker's cut and
    is left. random sells a random part of each good at random; `first` sells nothing. Written in the strategy: not in LIMITS,
    RISK_WEIGHT or STAKE_SHARE. */
const SELL_FLOOR = 0.7;
const SELL_MIN = 20;
const SELL_PAR = 0.9;   // a load must also fetch this share of its base price after the cut: selling under it gave away more than the freed money earned (qirad's wealth part fell with a sale at any price)
export function sellSurplus(bot, state, content, roll = () => 0.5, idle = null) {
  if (bot === 'first') return state;
  const home = cityOf(content, 'bots').home;
  let s = state;
  for (const good of Object.keys(s.stock).sort()) {
    const held = s.stock[good] ?? 0;
    const depth = stopOf(content, home).sells[good]?.depth;
    if (held < 1 || !depth) continue;
    if (bot === 'random') {
      if (roll() < 0.3) { const n = 1 + Math.floor(roll() * held); if (sellHomeQuote(s, content, good, n).ok) s = sellHome(s, content, good, n); }
      continue;
    }
    const homeP = truePrice(s, content, home, good);
    let n = Math.min((idle ? Math.min(held, idle[good] ?? 0) : held), Math.ceil(depth * LIMITS.depthShare));
    for (; n >= 1; n--) {
      const q = sellHomeQuote(s, content, good, n);
      if (q.ok && q.last >= SELL_FLOOR * homeP && q.average >= SELL_PAR * baseOf(s, content, home, good)) break;
    }
    if (n >= 1 && sellHomeQuote(s, content, good, n).got >= SELL_MIN) s = sellHome(s, content, good, n);
  }
  return s;
}

// ---- CARD POLICY (MER-68). What a choice is worth is read off its own effects, in money:
//   net      money now and later, plus stock at the home price (a later effect counts whole, no discounting)
//   outlay   the money and stock value it pays out, now and later, counted from the negative effects only
//   standing the reputation and trust it adds (a tie-break: money first, then who thinks well of the house)
// careful and qirad take the choice with the least outlay (the least money at risk), then the most net, then standing.
// greedy takes the most net (money now plus later) with each point of standing counted at a price in dinars: standing
// pays back later. The price is its temperament, drawn once per game and group (its own dice), so no card has one
// answer for every greedy game. It is a flat price and does not scale with any money the house holds (DECISIONS 2026-11-20 17:2x). It also draws how much of a follow-up card's pay it counts on (0 to all of it). The draw is per group (partners, court, foreign,
// agents, trust), so one greedy house cares for the court's good opinion and not its partners', and the next the reverse. List order breaks a full tie. random shuffles.
// The range of that price, in dinars a point, drawn log-uniform. Card money runs about 2 to 10 dinars a choice, so a price from a quarter to 30
// straddles it: in some games a card's money outweighs a point of standing and in others the point outweighs the money. A price that shrank
// with the house's money or sat in the tens for every game (MER-101) left greedy taking the standing side of most cards. The floor is a
// quarter, not 1, because several cards set a point of standing against 1 to 4 dinars (kamil-boat-arrived, tamer-title, muhtasib-fine):
// from a floor of 1 the money side of those won in 0 to 15 percent of games and the card went over 90 (300 games, MER-101b).
export const STANDING_PRICE = [0.25, 30];
export const priceDraw = u => STANDING_PRICE[0] * (STANDING_PRICE[1] / STANDING_PRICE[0]) ** u;
export function worthOf(state, content, choice, follow = 1, depth = 0) {
  const home = cityOf(content, 'bots').home;
  let net = 0, outlay = 0, standing = 0;
  const regard = {};   // standing by group: each rep group, and 'trust' for what an agent thinks
  const add = v => { net += v; if (v < 0) outlay -= v; };
  const walk = list => {
    for (const e of list ?? []) {
      if (e.do) walk(e.do);
      if (e.card && depth < 2) {   // a follow-up card is worth what its best answer pays (the bot reads the money the card holds out)
        const nextCard = content.cards.find(k => k.id === e.card);
        const best = Math.max(...(nextCard?.choices ?? []).map(c => worthOf(state, content, c, follow, depth + 1).net), 0);
        net += best * follow;
        continue;
      }
      if (e.do) continue;
      if (typeof e.money === 'number') add(e.money);
      else if (e.stock && typeof e.by === 'number') add(e.by * (truePrice(state, content, home, e.stock) ?? 0));
      // MER-168c: a `trip` effect moves the trip's own purse or loads, which come home with it (a purse is money at face value, a load of cargo is worth its
      // price at the HOME market, as a `stock` effect is). Home, not the trip's next stop: a choice is read without the paper, so no trip is known to it, and the
      // home price is the one price the bots already read for goods; a load sold on the road earns the next stop's price, which the house sees only at the return.
      else if (e.trip && typeof e.trip.purse === 'number') add(e.trip.purse);
      else if (e.trip && e.trip.cargo && typeof e.trip.by === 'number') add(e.trip.by * (truePrice(state, content, home, e.trip.cargo) ?? 0));
      else if ((e.rep || e.trust) && typeof e.by === 'number') { standing += e.by; regard[e.rep ?? 'trust'] = (regard[e.rep ?? 'trust'] ?? 0) + e.by; }
    }
  };
  walk(choice.now); walk(choice.later);
  return { net, outlay, standing, regard };
}
/** The choices a bot would take, best first. `open` are the ones whose requirements hold. */
// Standing is priced in dinars a point from the game's temper, whatever the house holds now (DECISIONS 2026-11-20 17:2x, MER-101b).
export const standingOf = (w, state, temper) => Object.entries(w.regard).reduce((n, [g, by]) => n + by * (temper[g] ?? 0), 0);
export function ranked(bot, state, content, open, roll, temper = {}) {
  if (bot === 'random') return shuffle(open, roll);
  if (bot === 'first') return open;
  const scored = open.map((c, i) => ({ c, i, w: worthOf(state, content, c, bot === 'greedy' ? (temper.follow ?? 1) : 1) }));
  const by = bot === 'greedy'
    ? (a, b) => (b.w.net + standingOf(b.w, state, temper)) - (a.w.net + standingOf(a.w, state, temper)) || a.i - b.i
    : (a, b) => a.w.outlay - b.w.outlay || b.w.net - a.w.net || b.w.standing - a.w.standing || a.i - b.i;
  return scored.sort(by).map(x => x.c);
}

function answerPapers(state, content, bot, roll, out, temper) {
  let s = state;
  let cards = 0, stakes = 0;   // the season's cards, and the money they put on the table: for each, the most any of its open choices moves (MER-92's money row)
  for (const p of s.desk) {
    if (p.state !== 'open') continue;
    const choices = paperChoices(s, content, p.id);
    const open = choices.filter(c => holds(c.requires, s, content));
    const order = ranked(bot, s, content, open, roll, temper);
    if (p.kind === 'card') {
      // what this card puts on the table is the largest sum any choice moves, in money and in goods at the home price, whichever the bot takes
      cards++;
      stakes += Math.max(0, ...open.map(c => { const w = worthOf(s, content, c); return Math.max(w.outlay, Math.abs(w.net)); }));
      out.offers[p.ref] = (out.offers[p.ref] ?? 0) + 1;
      if (open.length >= 2) out.multi[p.ref] = (out.multi[p.ref] ?? 0) + 1;   // a real choice: two or more can be taken
    }
    let done = false;
    for (const c of order) {
      try { s = choose(s, content, p.id, c.id); done = true; if (p.kind === 'card' && open.length >= 2) { const k = `${p.ref}|${c.id}`; out.takes[k] = (out.takes[k] ?? 0) + 1; } break; } catch { /* next choice */ }
    }
    if (!done) throw new Error(`bots: no choice of "${p.ref}" can be taken`);
  }
  if (cards) out.cardMoney.push(stakes);
  return s;
}
function shuffle(list, roll) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** What the house is worth at the end: money, the warehouse at home prices, less loans owed. A stand-in
    for the score (not built yet): it counts wealth only, not who came home. */
export function netWorth(state, content) {
  const home = cityOf(content, 'bots').home;
  let w = state.money;
  for (const [g, n] of Object.entries(state.stock)) w += n * (truePrice(state, content, home, g) ?? 0);
  for (const l of state.loans ?? []) w -= l.principal ?? 0;
  return w;
}

/** One whole game. Returns { bot, seed, house, worth, trips: [profit share per round trip], routes: {id: count},
    cards: [ids drawn], offers/multi/takes: {card: n, 'card|choice': n}, brokeBy: season index or null, survivors, lost } */
export function playGame(content, { bot, seed, house, length = DEFAULTS.length }) {
  if (!BOTS.includes(bot) && !EXTRA_BOTS.includes(bot)) throw new Error(`bots: no bot called "${bot}"`);
  const roll = dice(seed);
  const tdice = dice(seed + 77); tdice(); tdice();   // the first draws of a nearby seed are alike, so two are spent
  const temper = Object.fromEntries([...REP_GROUPS, 'trust'].map(g => [g, priceDraw(tdice())]).concat([['follow', tdice()]]));   // greedy's regard for standing this game; the others do not read it
  let s = newGame(content, { seed, length, house });
  const out = { bot, seed, house, startMoney: s.money, trips: [], profits: [], cardMoney: [], tripRoute: [], gross: [], capital: [], routes: {}, brokeBy: null, lost: 0, settled: 0, offers: {}, multi: {}, takes: {} };
  const idle = {};   // loads of each good the last season's plans did not take (MER-153)
  const routeOfX = {};   // expedition id to its route, so a return or a settlement can be told by where it went
  for (let guard = 0; guard < 500; guard++) {
    if (s.phase === 'interlude') { s = openSeason(s, content); continue; }
    if (s.phase === 'recall') {
      // careful brings people home; the others leave them
      const decisions = bot === 'careful' ? Object.fromEntries(s.expeditions.map(x => [x.id, 'recall'])) : {};
      s = recall(s, content, decisions);
      continue;
    }
    if (s.phase === 'ended') break;
    if (s.phase !== 'desk') throw new Error(`bots: unexpected phase ${s.phase}`);
    // returns are on the desk now: note them before answering
    for (const p of s.desk) {
      if (p.kind === 'return' && p.state === 'open') {
        // the house's own return: what it made after the agent's wage, over what it put in. The paper does
        // not state the house's stake, so it is rebuilt: what the house was paid, less what it made, less the wage.
        const wage = -(p.data.account.find(r => /'s wage$/.test(r.label))?.amount ?? 0);
        const stake = p.data.shares.house - p.data.houseNet - wage;
        if (stake > 0) {
          out.trips.push(p.data.houseNet / stake);
          out.profits.push(p.data.houseNet);
          out.tripRoute.push(routeOfX[p.expedition]);
          out.gross.push((p.data.houseNet + wage) / stake);
          out.capital.push(stake);
        }
      } else if (p.kind === 'lost' && p.state === 'open' && p.data.whole) out.lost++;   // a part loss (`whole` false) writes a paper too, but the party goes on and comes home: its return paper counts the trip (MER-198)
    }
    s = answerPapers(s, content, bot, roll, out, temper);
    for (const agent of freeAgents(s, content)) {
      const p = plan(bot, s, content, agent, roll);
      if (!p) continue;
      s = outfit(s, content, p);
      out.routes[p.route] = (out.routes[p.route] ?? 0) + 1;
    }
    s = sellSurplus(bot, s, content, roll, idle);
    for (const k of Object.keys(idle)) delete idle[k];
    for (const [g, n] of Object.entries(s.stock)) idle[g] = n;   // what a whole season's plans left alone: the next season may sell it
    const broke = s.money < 0 && !Object.values(s.stock).some(n => n > 0) && !s.expeditions.length;
    if (broke && out.brokeBy === null) out.brokeBy = s.t + 1;
    const can = canEndSeason(s);
    if (!can.ok) throw new Error(`bots: ${can.reason}`);
    for (const x of s.expeditions) routeOfX[x.id] = x.route;
    const stakes = Object.fromEntries(s.expeditions.map(x => [x.id, x.staked.house]));
    const logAt = s.log.length;
    s = endSeason(s, content);
    if (s.phase === 'interlude') {
      // an expedition still on the road at the act jump is settled off stage (ARCHITECTURE 4.7): it counts as a
      // trip here, so a road too long to finish inside an act of eight seasons is judged like any other
      // a trip that came home or was settled by quotes also leaves a return paper on this desk (MER-98), which the top of the loop counts when
      // the next season opens: counting it here too counted it twice (MER-198, careful 2,112 trips against 1,866 sent), so a line is counted here
      // only where the desk had no room for its paper
      // the jump's entry among this closing's entries (the season entry is written after it, MER-60b)
      const jumped = s.log.slice(logAt).find(e => e.kind === 'jump');
      for (const line of jumped ? jumped.settled : []) {
        if (line.result === 'lost') { if (!line.paper) out.lost++; }   // since MER-172 the jump puts a lost paper on the desk, and the open paper is counted above: the line is counted only where the desk had no room for it
        else if (stakes[line.expedition] > 0) {
          out.settled++;   // settled at the jump, whether it is counted here or from its paper
          if (!s.desk.some(p => p.kind === 'return' && p.expedition === line.expedition)) { out.trips.push(line.houseNet / stakes[line.expedition]); out.profits.push(line.houseNet); out.tripRoute.push(routeOfX[line.expedition]); }
        }
      }
    }
  }
  if (s.phase !== 'ended') throw new Error(`bots: game ${bot}/${seed} did not end (phase ${s.phase})`);
  // A player who finds a notebook page may open it (DESIGN 2.2 rule 6; DECISIONS 2026-11-20 13:3x): careful, greedy and qirad open every
  // page they find, random opens each with chance one half from the bot's own seeded dice, first opens none.
  for (const id of s.notebook ?? []) if (bot === 'random' ? roll() < 0.5 : bot !== 'first') s = readEntry(s, content, id);
  out.worth = netWorth(s, content);
  const sc = score(s, content);   // the engine's own score of the finished game (ARCHITECTURE 4.10)
  out.score = sc.total;
  out.rank = sc.rank;
  out.parts = Object.fromEntries(sc.parts.map(p => [p.id, p.points]));
  out.sum = sc.sum;
  // what the four parts are made of, so a rate can be tried on a finished run without replaying it
  const homeAgents = content.agents.map(a => s.agents[a.id]).filter(r => r?.hired && r.where === cityOf(content, 'bots').home && (r.trips ?? 0) > 0);
  out.raw = { net: netWealth(s, content).net, rep: REP_GROUPS.reduce((n, g) => n + (s.rep[g] ?? 0), 0), home: homeAgents.length,
    trusted: homeAgents.filter(r => r.trust >= TRUST_BONUS_AT).length, pages: (s.notebook ?? []).length, read: (s.notebookRead ?? []).length, multiplier: content.houses.find(h => h.id === house).multiplier ?? 1 };
  out.cards = Object.keys(out.offers);   // a follow-up reaches the desk by an effect, so `seen` does not count it
  out.repAgents = s.rep.agents;
  out.survivors = Object.values(s.agents).filter(a => a.hired && a.where !== 'dead').length;
  return out;
}

// ---- statistics
const quantile = (xs, q) => {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y), i = (a.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
};
const pct = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : 'n/a');
const num = x => (Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : 'n/a');

/** Plays every bot `games` times and returns { results: {bot: [game]}, offered, taken }.
    `workers` games run on that many threads (0 or 1: in this thread); the results are the same either way. */
export async function run({ games = DEFAULTS.games, seed0 = DEFAULTS.seed0, bots = BOTS, house = null, length = DEFAULTS.length, workers = 1, content: given } = {}) {
  const content = given ?? await loadContent('cairo', { fs });
  const houses = house ? [house] : content.houses.map(h => h.id);
  const jobs = [];
  for (const bot of bots) for (let i = 0; i < games; i++) jobs.push({ bot, seed: seed0 + i, house: houses[i % houses.length], length });
  let played;
  if (workers > 1) {
    played = new Array(jobs.length);
    let at = 0;
    const lane = () => new Promise((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { lane: true } });
      const feed = () => { if (at >= jobs.length) { w.postMessage(null); return; } const n = at++; w.postMessage({ n, job: jobs[n] }); };
      w.on('message', m => { if (m.error) { reject(new Error(m.error)); return; } played[m.n] = m.game; feed(); });
      w.on('error', reject);
      w.on('exit', () => resolve());
      feed();
    });
    await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, lane));
  } else played = jobs.map(j => playGame(content, j));
  const results = Object.fromEntries(bots.map(b => [b, []]));
  const offered = {}, taken = {};
  for (const g of played) {
    results[g.bot].push(g);
    for (const [r, n] of Object.entries(g.multi)) offered[`${g.bot}|${r}`] = (offered[`${g.bot}|${r}`] ?? 0) + n;
    for (const [k, n] of Object.entries(g.takes)) taken[`${g.bot}|${k}`] = (taken[`${g.bot}|${k}`] ?? 0) + n;
  }
  const startWorth = Object.fromEntries(houses.map(h => [h, netWorth(newGame(content, { seed: 1, length, house: h }), content)]));
  return { content, results, offered, taken, games, houses, startWorth, length };
}

// a worker thread: plays the games it is handed one by one
if (!isMainThread && workerData?.lane) {
  const content = await loadContent('cairo', { fs });
  parentPort.on('message', m => {
    if (m === null) { process.exit(0); }
    try { parentPort.postMessage({ n: m.n, game: playGame(content, m.job) }); } catch (e) { parentPort.postMessage({ error: `${m.job.bot}/${m.job.seed}: ${e.stack ?? e.message}` }); }
  });
}

/** The share of the expeditions sent that ended in each direction, over a list of games. */
export function directionShares(content, games) {
  const dest = Object.fromEntries(content.routes.map(r => [r.id, r.to]));
  const n = Object.fromEntries(Object.keys(DIRECTIONS).map(d => [d, 0]));
  let all = 0;
  for (const g of games) for (const [r, c] of Object.entries(g.routes)) {
    const d = directionOf(dest[r]);
    if (d === null) throw new Error(`bots: route "${r}" ends at "${dest[r]}", which belongs to no direction`);
    n[d] += c; all += c;
  }
  return Object.fromEntries(Object.entries(n).map(([d, c]) => [d, all ? c / all : 0]));
}

/** The median round trip profit after wage by direction, over the trips of the careful, greedy and qirad bots
    together (MER-51b: the long roads paid most). Returns { direction: { median, n } }; the median is NaN with no trip. */
export function directionMedians(content, results) {
  const dest = Object.fromEntries(content.routes.map(r => [r.id, r.to]));
  const by = Object.fromEntries(Object.keys(DIRECTIONS).map(d => [d, []]));
  for (const b of SENSIBLE) for (const g of results[b] ?? []) g.trips.forEach((t, i) => by[directionOf(dest[g.tripRoute[i]])]?.push(t));
  return Object.fromEntries(Object.entries(by).map(([d, l]) => [d, { median: l.length ? quantile(l, 0.5) : NaN, n: l.length }]));
}

/** Every threshold against a run. Returns { rows: [{ name, value, limit, ok, note }], ok }. */
export function check({ content, results, offered, taken, games, length = DEFAULTS.length }) {
  const rows = [];
  const add = (name, value, limit, ok, note = '', pending = false, fmt = 'pct') => rows.push({ name, value, limit, ok: ok || pending, pending: pending && !ok, note, fmt });
  const mode = list => { const m = {}; for (const r of list) m[r] = (m[r] ?? 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1])[0] ?? [null, 0]; };

  if (results.greedy) {
    const modal = results.greedy.map(g => mode(Object.entries(g.routes).flatMap(([r, n]) => Array(n).fill(r)))[0]).filter(Boolean);
    const [route, n] = mode(modal);
    add('greedy: one route is its most-used in at most', modal.length ? n / modal.length : 0, LIMITS.routeShare, !modal.length || n / modal.length <= LIMITS.routeShare, route ?? 'no route sent');
  }
  if (results.careful) {
    const broke = results.careful.filter(g => g.brokeBy !== null && g.brokeBy <= LIMITS.brokeBySeason).length / results.careful.length;
    add(`careful: broke by season ${LIMITS.brokeBySeason} in at most`, broke, LIMITS.brokeShare, broke <= LIMITS.brokeShare);
    if (results.random) {
      const med = quantile(results.careful.map(g => g.score), 0.5), p75 = quantile(results.random.map(g => g.score), 0.75);
      add('careful median score above random 75th percentile', med, p75, med > p75, `random median ${num(quantile(results.random.map(g => g.score), 0.5))}`, false, 'num');
    }
  }
  // trade that pays (MER-92, DESIGN 2.2 rule 4): the venture is the lever and the cards are small beside it, and a bot that
  // takes the first choice of every paper and sends nobody ends below the one that trades. `first` is played by the command
  // line with the rest (EXTRA_BOTS) and its row is added when it was played.
  if (results.careful) {
    const profits = results.careful.flatMap(g => g.profits);
    const profit = quantile(profits, 0.5), cards = quantile(results.careful.flatMap(g => g.cardMoney), 0.5);
    add(`careful: median venture profit, in dinars, at least ${LIMITS.ventureOverCards} times the median money of one season's cards`, profit, LIMITS.ventureOverCards * cards, profit >= LIMITS.ventureOverCards * cards,
      `cards move ${num(cards)} a season; ${profits.length} ventures`, false, 'num');
  }
  if (results.careful && results.first) {
    const first = quantile(results.first.map(g => g.score), 0.5), careful = quantile(results.careful.map(g => g.score), 0.5);
    add("first: median score below careful's", first, careful, first < careful, 'the first choice on every paper, no one sent out', false, 'num');
  }
  // the score's ranks (MER-85)
  const ranks = [...(cityOf(content, 'bots').score?.ranks ?? [])].sort((a, b) => a.from - b.from);
  const rankOf = total => ranks.reduce((r, k, i) => (total >= k.from ? i : r), 0);
  if (ranks.length) {
    if (results.careful) {
      const med = quantile(results.careful.map(g => g.score), 0.5), at = ranks[rankOf(med)].name;
      add(`careful: median score ends in "${LIMITS.carefulRank}"`, med, `${ranks.find(r => r.name === LIMITS.carefulRank)?.from}+`, at === LIMITS.carefulRank, at, false, 'num');
    }
    if (results.random) {
      const med = quantile(results.random.map(g => g.score), 0.5);
      add(`random: median score in one of the lowest ${LIMITS.randomBelow} ranks`, med, `under ${ranks[LIMITS.randomBelow]?.from}`, rankOf(med) < LIMITS.randomBelow, ranks[rankOf(med)].name, false, 'num');
    }
    const every = Object.values(results).flat(), top = ranks.at(-1).from, reached = every.filter(g => g.score >= top).length;
    add('the top rank is reached by the best game', Math.max(...every.map(g => g.score)), `${top}+`, reached >= 1, `${reached} of ${every.length} games`, false, 'num');
    add(`the top rank is reached by at most ${pct(LIMITS.topRankShare, 0)} of games`, reached / every.length, LIMITS.topRankShare, reached / every.length <= LIMITS.topRankShare);
  }
  for (const bot of SENSIBLE.filter(b => results[b])) {
    const med = k => quantile(results[bot].map(g => g.parts[k]), 0.5), sum = quantile(results[bot].map(g => g.sum), 0.5);
    const shares = Object.keys(results[bot][0].parts).map(k => [k, med(k) / sum]).sort((a, b) => b[1] - a[1]);
    add(`${bot}: no one part of the score is over ${pct(LIMITS.partShare, 0)} of the median total`, shares[0][1], LIMITS.partShare, shares[0][1] <= LIMITS.partShare, shares.map(([k, x]) => `${k} ${pct(x, 0)}`).join(', '));
  }
  // the balance target: what the house keeps from a sensible round trip, after the agent's wage (qirad bots share the profit, random is not sensible)
  for (const bot of ['careful', 'greedy']) {
    if (!results[bot]) continue;
    const trips = results[bot].flatMap(g => g.trips);
    const m = trips.length ? quantile(trips, 0.5) : NaN;
    add(`${bot}: median round trip profit, after wage, within`, m, `${pct(LIMITS.tripMedian[0], 0)} to ${pct(LIMITS.tripMedian[1], 0)}`, m >= LIMITS.tripMedian[0] && m <= LIMITS.tripMedian[1], trips.length ? `${trips.length} trips` : 'no trip made');
  }
  for (const [bot, list] of Object.entries(results)) {
    const trips = list.flatMap(g => g.trips);
    if (!trips.length) continue;
    const m = quantile(trips, 0.5);
    add(`${bot}: median round trip stays under a doubling`, m, LIMITS.tripMedianMax, m < LIMITS.tripMedianMax, `${trips.length} trips`);
  }
  // directions: where the sensible bots' trips went (MER-51)
  const sensible = SENSIBLE.filter(b => results[b]);
  if (sensible.length) {
    const share = directionShares(content, sensible.flatMap(b => results[b]));
    for (const d of Object.keys(DIRECTIONS)) {
      if (d === 'mediterranean') add('mediterranean: share of careful, greedy and qirad trips at most', share[d], LIMITS.mediterraneanMax, share[d] <= LIMITS.mediterraneanMax, `${sensible.join(', ')}`);
      else add(`${d}: share of careful, greedy and qirad trips at least`, share[d], LIMITS.directionMin, share[d] >= LIMITS.directionMin, `${sensible.join(', ')}`);
    }
  }
  // the long roads paid most (MER-51b): the Red Sea and India's median trip is at least the Mediterranean's
  if (sensible.length) {
    const med = directionMedians(content, results);
    const r = med['redsea-india'], m = med.mediterranean;
    add('redsea-india: median round trip profit at least the mediterranean\'s', r.median, m.median, r.n > 0 && m.n > 0 && r.median >= m.median, `${r.n} and ${m.n} trips`);
  }
  // rep.agents: careful must not sit at the ceiling (3) in most games (MER-61b)
  if (results.careful) {
    const pinned = results.careful.filter(g => g.repAgents === 3).length / results.careful.length;
    add('careful: rep.agents ends at 3 in fewer than', pinned, LIMITS.agentsPinned, pinned < LIMITS.agentsPinned, 'share of games');
  }
  // cards drawn: the union over every bot's games, per card
  const total = Object.values(results).reduce((n, l) => n + l.length, 0);
  const drawn = {};
  for (const list of Object.values(results)) for (const g of list) for (const c of g.cards) drawn[c] = (drawn[c] ?? 0) + 1;
  // A card bound to a road (a `road` leaf anywhere in its `when`) is drawn only when a trip is out on that road, and the bots seldom
  // travel to Samarkand, Tunis, Hormuz or Tabriz; it leaves this row and test/engine.mjs proves each one can be dealt (DECISIONS 2026-11-27 13:06, MER-161).
  // Two more leave it (DECISIONS 2026-11-27 14:57, MER-162): a weight-0 card that another card's `card` effect names is dealt only by its parent
  // (test/engine.mjs fails a weight-0 card nothing names), and a card whose years fall wholly outside the length run is not dealt in that length.
  const named = namedCards(content), years = yearsOf(content, length);
  const viaParent = content.cards.filter(c => c.weight === 0 && named.has(c.id));
  const outOfYears = content.cards.filter(c => !inYears(c.when, years));
  const roadBound = content.cards.filter(c => roadLeaves(c.when).length);
  const left = new Set([...roadBound, ...viaParent, ...outOfYears]);
  const never = content.cards.filter(c => !left.has(c) && (drawn[c.id] ?? 0) / total < LIMITS.cardDrawn).map(c => `${c.id} ${pct((drawn[c.id] ?? 0) / total, 2)}`);
  const short = roadBound.filter(c => (drawn[c.id] ?? 0) / total < LIMITS.cardDrawn).length;
  add(`every card drawn in at least ${pct(LIMITS.cardDrawn, 0)} of games: cards short`, never.length, 0, never.length === 0,
    `${never.join(', ')}${never.length ? '; ' : ''}${roadBound.length} road-bound cards are not counted (${short} of them under ${pct(LIMITS.cardDrawn, 0)}), test/engine.mjs deals each; nor are ${viaParent.length} cards a parent deals and ${outOfYears.length} dated outside the ${length} length`, false, 'num');
  // a choice greedy takes nearly always
  if (results.greedy) {
    const over = [], exempt = [];
    for (const [k, n] of Object.entries(offered)) {
      const [b, ref] = k.split('|');
      if (b !== 'greedy' || n < LIMITS.choiceMinOffers) continue;
      for (const [tk, tn] of Object.entries(taken)) {
        const [tb, tref, choice] = tk.split('|');
        if (tb === 'greedy' && tref === ref && tn / n > LIMITS.choiceTaken) (LIMITS.choiceExempt.includes(`${ref}/${choice}`) ? exempt : over).push(`${ref}/${choice} ${pct(tn / n, 0)}`);
      }
    }
    add(`greedy: choices taken over ${pct(LIMITS.choiceTaken, 0)} of the offers with a real choice`, over.length, 0, over.length === 0, `${over.length ? over.join(', ') : 'none'}${exempt.length ? `; ${exempt.length} listed in LIMITS.choiceExempt are skipped` : ''}`, false, 'num');
  }
  return { rows, ok: rows.every(r => r.ok) };
}

export function table({ content, results, houses, games, startWorth, length = DEFAULTS.length }, checked) {
  const lines = [];
  lines.push(`${games} games per bot, length "${length}", houses: ${houses.join(', ')}`);
  lines.push('');
  lines.push(['bot', 'worth p25', 'median', 'p75', 'trips', 'net median', 'net p25', 'net p75', 'before wage', 'stake med', 'lost/game', 'alive', 'broke by 5'].map((h, i) => (i ? h.padStart(11) : h.padEnd(9))).join(' '));
  for (const [bot, list] of Object.entries(results)) {
    const w = list.map(g => g.worth), t = list.flatMap(g => g.trips);
    const cells = [bot.padEnd(9), num(quantile(w, 0.25)), num(quantile(w, 0.5)), num(quantile(w, 0.75)), String(t.length), pct(quantile(t, 0.5)), pct(quantile(t, 0.25)), pct(quantile(t, 0.75)),
      pct(quantile(list.flatMap(g => g.gross), 0.5)), num(quantile(list.flatMap(g => g.capital), 0.5)),
      (list.reduce((n, g) => n + g.lost, 0) / list.length).toFixed(2), (list.reduce((n, g) => n + g.survivors, 0) / list.length).toFixed(2),
      pct(list.filter(g => g.brokeBy !== null && g.brokeBy <= LIMITS.brokeBySeason).length / list.length)];
    lines.push(cells.map((c, i) => (i ? String(c).padStart(11) : c)).join(' '));
  }
  lines.push('');
  lines.push('score (the engine\'s, with the house multiplier): quantiles per bot, then the median points of each part');
  lines.push(['bot', 'p5', 'p25', 'median', 'p75', 'p95', 'best', 'wealth', 'reputation', 'people', 'notebook', 'sum'].map((h, i) => (i ? h.padStart(10) : h.padEnd(9))).join(' '));
  for (const [bot, list] of Object.entries(results)) {
    const sc = list.map(g => g.score), part = k => num(quantile(list.map(g => g.parts[k]), 0.5));
    lines.push([bot.padEnd(9), ...[0.05, 0.25, 0.5, 0.75, 0.95, 1].map(p => num(quantile(sc, p))), part('wealth'), part('reputation'), part('people'), part('notebook'), num(quantile(list.map(g => g.sum), 0.5))].map((c, i) => (i ? String(c).padStart(10) : c)).join(' '));
  }
  lines.push('');
  lines.push('part quantiles (p25 / median / p75 of the points, before the multiplier):');
  for (const [bot, list] of Object.entries(results)) {
    lines.push(`  ${bot.padEnd(9)}${Object.keys(list[0].parts).map(k => `${k} ${[0.25, 0.5, 0.75].map(p => num(quantile(list.map(g => g.parts[k]), p))).join('/')}`).join('   ')}`);
  }
  lines.push('');
  lines.push('rank reached (share of games):');
  const rankNames = [...(cityOf(content, 'bots').score?.ranks ?? [])].sort((a, b) => a.from - b.from).map(r => r.name);
  for (const [bot, list] of Object.entries(results)) {
    lines.push(`  ${bot.padEnd(9)}${rankNames.map((n, i) => `${i}: ${pct(list.filter(g => g.rank === n).length / list.length, 1)}`).join('   ')}`);
  }
  lines.push('');
  lines.push('worth by house (median; start is the house before its first season):');
  for (const h of houses) {
    lines.push(`  ${h.padEnd(9)}start ${num(startWorth[h])}   ${Object.entries(results).map(([b, l]) => `${b} ${num(quantile(l.filter(g => g.house === h).map(g => g.worth), 0.5))}`).join('   ')}`);
  }
  lines.push('');
  lines.push('trips by direction (share of expeditions sent):');
  const names = Object.keys(DIRECTIONS);
  for (const [bot, list] of Object.entries(results)) {
    const sh = directionShares(content, list);
    lines.push(`  ${bot.padEnd(9)}${names.map(d => `${d} ${pct(sh[d], 0)}`).join('   ')}`);
  }
  if (SENSIBLE.every(b => results[b])) {
    const sh = directionShares(content, SENSIBLE.flatMap(b => results[b]));
    lines.push(`  ${'together'.padEnd(9)}${names.map(d => `${d} ${pct(sh[d], 0)}`).join('   ')}   (careful, greedy, qirad)`);
  }
  lines.push('');
  lines.push('median round trip profit after wage, by direction (trips; careful, greedy and qirad together):');
  {
    const med = directionMedians(content, results);
    lines.push(`  ${names.map(d => `${d} ${pct(med[d].median)} (${med[d].n})`).join('   ')}`);
  }
  lines.push('');
  lines.push('rep.agents at game end (share of games at -3 .. 3):');
  for (const [bot, list] of Object.entries(results)) {
    lines.push(`  ${bot.padEnd(9)}${[-3, -2, -1, 0, 1, 2, 3].map(v => `${v >= 0 ? '+' : ''}${v}: ${pct(list.filter(g => g.repAgents === v).length / list.length, 0)}`).join('   ')}`);
  }
  lines.push('');
  lines.push('routes sent (share of all expeditions):');
  for (const [bot, list] of Object.entries(results)) {
    const m = {}; let n = 0;
    for (const g of list) for (const [r, c] of Object.entries(g.routes)) { m[r] = (m[r] ?? 0) + c; n += c; }
    lines.push(`  ${bot.padEnd(9)}${Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([r, c]) => `${r} ${pct(c / n, 0)}`).join('   ') || 'none'}`);
  }
  lines.push('');
  for (const r of checked.rows) {
    const f = x => (typeof x !== 'number' ? x : r.fmt === 'pct' ? pct(x, 2) : num(x));
    lines.push(`${r.pending ? 'pend' : r.ok ? 'ok  ' : 'FAIL'} ${r.name}: ${f(r.value)} (limit ${f(r.limit)})${r.note ? ` [${r.note}]` : ''}`);
  }
  return lines.join('\n');
}

// ---- command line
const parseArgs = argv => {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) throw new Error(`bots: unknown argument "${argv[i]}"`);
    o[argv[i].slice(2)] = argv[++i];
  }
  return o;
};

if (isMainThread && import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = parseArgs(process.argv.slice(2));   // only when run, never when imported
  const bots = args.bots ? args.bots.split(',') : [...BOTS, ...EXTRA_BOTS];
  for (const b of bots) if (!BOTS.includes(b) && !EXTRA_BOTS.includes(b)) { console.error(`bots: no bot called "${b}"`); process.exit(2); }
  const lengthArg = args.length ?? 'both';
  const lengths = lengthArg === 'both' ? ['acts', 'full'] : [lengthArg];
  const started = Date.now();
  let allOk = true;
  for (const length of lengths) {
    const res = await run({ games: Number(args.games ?? DEFAULTS.games), seed0: Number(args.seed ?? DEFAULTS.seed0), bots, house: args.house ?? null, length, workers: Number(args.workers ?? 3) });
    const checked = check(res);
    console.log(table({ ...res, length }, checked));
    console.log(`\n${length}: ${checked.ok ? 'balance checks passed' : 'balance checks FAILED'} (${((Date.now() - started) / 1000).toFixed(1)} s so far)\n`);
    allOk = allOk && checked.ok;
  }
  process.exitCode = allOk ? 0 : 1;
}
