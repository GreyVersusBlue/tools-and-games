// Expeditions, contracts, returns, the act jump and the ending (ARCHITECTURE 4.2, 4.3, 4.5, 4.7, 4.9):
// node test/routes.mjs, from Projects/Merchant/. Plain Node, no browser, no clock.
// Testport (the invented city) carries the arithmetic; cairo carries the Venice roads, the
// between-act events and a whole three-act game.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { test, eq, ok, throws, done } from './lib.mjs';
import { loadContent } from '../js/data.js';
import { validateContent } from '../js/engine/content.js';
import { repair } from '../js/save.js';
import * as R from '../js/engine/routes.js';
import * as rng from '../js/engine/rng.js';
import * as M from '../js/engine/market.js';
import { steps } from '../js/engine/turn.js';
import { seasonIndex } from '../js/engine/calendar.js';
import { netWealth } from '../js/engine/score.js';
import { newGame, openSeason, endSeason, choose, paperChoices, recall, outfit, suggestPlan, checkPlan, routeFor, destinations, view, sellHome, sellHomeQuote } from '../js/engine/index.js';
import { holds } from '../js/engine/conditions.js';

const T0 = await loadContent('testport', { fs });
const C = await loadContent('cairo', { fs });

const variant = (c, edit) => { const x = structuredClone(c); edit(x); return x; };
/** The same city with every leg's risk set to `p`, so a test about trade is not a test about luck. */
const risk = (c, p = 0) => variant(c, x => { for (const r of x.routes) for (const l of r.legs) l.risk = p; });
// Mira is careful, and a careful agent takes a season more on a leg of two or more (agents.js). The
// timeline cases below pin the roads for an agent with no such trait; 'a careful agent takes one more
// season' has its own cases on the unmodified content.
const plainMira = c => variant(c, x => { x.agents.find(a => a.id === 'mira').traits = ['honest']; });
// Hilltown, as the data has it, sells nothing the house trades at home, so money sent there has no good to bring back (MER-92).
// The cases that send money need a stop with one: T, here, has Hilltown also sell salt, the cheapest good of the city, and a plan that
// sends money names it in `buy` (SALTED below).
const T = variant(T0, x => { x.stops.find(s => s.id === 'hilltown').sells.salt = { base: 6, depth: 40 }; });
const calm = plainMira(risk(T, 0));
const calmC = risk(C, 0);
const game = (c = calm, over = {}) => newGame(c, { seed: 7, length: 'full', house: 'plain', ...over });
const cairo = (over = {}) => newGame(calmC, { seed: 7, length: 'full', house: 'spice', ...over });

/** First choice that holds for every open paper. */
function answer(s, c) {
  for (const p of s.desk) {
    if (p.state !== 'open') continue;
    const ch = paperChoices(s, c, p.id).find(x => { try { choose(s, c, p.id, x.id); return true; } catch { return false; } });   // the first choice the house can take (MER-141: one that costs more than it holds is refused)
    s = choose(s, c, p.id, ch.id);
  }
  return s;
}
const step = (s, c) => (s.phase === 'interlude' ? openSeason(s, c) : endSeason(answer(s, c), c));
const play = (s, c, n) => { for (let i = 0; i < n; i++) s = step(s, c); return s; };
const idx = (s, c) => seasonIndex(s, c);
const at = (s, t) => ({ ...s, t });
const peek = state => rng.next({ rng: state.rng });

const WOOL = { agent: 'mira', route: 'harbour-hilltown', cargo: { wool: 10 }, purse: 0, contract: 'own', sell: ['wool'], buy: [] };
const SALTED = { ...WOOL, buy: ['salt'] };   // a plan that may send money: the proceeds and the purse buy salt at Hilltown
const reasons = (s, c, plan) => checkPlan(s, c, plan).reasons;

// ---- outfit: every refusal, in words

test('outfit refuses each bad plan with its reason in words, and checkPlan says the same without sending', () => {
  const s = game();
  const rich = game(calm, { house: 'rich' });
  const cases = [
    ['no one chosen', { ...WOOL, agent: undefined }, /Choose who goes/],
    ['an agent the house has never heard of', { ...WOOL, agent: 'nobody' }, /no one called "nobody"/],
    ['an agent the house has not hired', { ...WOOL, agent: 'tobin' }, /Tobin does not work for the house/],
    ['no road chosen', { ...WOOL, route: undefined }, /Choose where/],
    ['a road that does not exist', { ...WOOL, route: 'nowhere' }, /no road called "nowhere"/],
    ['a good that does not exist', { ...WOOL, cargo: { ghost: 1 } }, /no good called "ghost"/],
    ['half a load', { ...WOOL, cargo: { wool: 1.5 } }, /1.5 is not a number of loads/],
    ['nothing carried at all', { ...WOOL, cargo: {}, purse: 0 }, /Send some goods or some coins/],
    ['a good the house lacks and home does not sell', { ...WOOL, cargo: { lamps: 3 }, sell: [] }, /none in the warehouse and Harbour does not sell lamps/],
    ['more money than the house has', { ...SALTED, purse: 9999 }, /The house has 500 coins and this costs 9,999 coins/],
    ['selling what is not carried', { ...WOOL, sell: ['salt'] }, /Mira is not carrying any salt to sell/],
    ['buying what the stop does not have', { ...WOOL, buy: ['lamps'] }, /Hilltown has no lamps to buy/],
    ['a contract that does not exist', { ...WOOL, contract: 'gift' }, /no contract called "gift"/],
    ['a qirad in a city without one', { ...WOOL, contract: 'qirad', partners: 50 }, /A qirad is not an option in Testport/],
  ];
  for (const [what, plan, re] of cases) {
    const c = what.startsWith('selling where') ? rich : s;
    const state = what.startsWith('selling where') ? { ...rich, stock: { ...rich.stock, salt: 6 }, agents: rich.agents } : c;
    const got = reasons(state, calm, plan);
    ok(got.some(m => re.test(m)), `${what}: expected ${re}, got ${JSON.stringify(got)}`);
    throws(() => outfit(state, calm, plan), re);
  }
  const unsalted = plainMira(risk(T0, 0));   // the data's own Hilltown, which does not trade salt
  ok(reasons(game(unsalted), unsalted, { ...WOOL, cargo: { wool: 1, salt: 1 }, sell: ['salt'] }).some(m => /Hilltown does not trade in salt/.test(m)), 'selling where the stop does not trade the good');
  ok(reasons({ ...s, phase: 'ended' }, calm, WOOL).some(m => /only while the desk is open/.test(m)), 'a closed desk');
  const fine = checkPlan(s, calm, WOOL);
  eq([fine.ok, fine.reasons], [true, []]);
  ok(/The mules from Hilltown to Harbour can only leave in spring, summer or autumn/.test(fine.warnings[0]), 'the winter the way back would arrive in is warned of');
  const sent = outfit(s, calm, WOOL);
  ok(reasons(sent, calm, WOOL).some(m => /Mira is already on the road/.test(m)), 'an agent already out');
  ok(reasons({ ...s, agents: { ...s.agents, mira: { ...s.agents.mira, where: 'dead' } } }, calm, WOOL).some(m => /Mira is not in Harbour/.test(m)), 'an agent who is not at home');
  eq(s.expeditions.length, 0, 'checkPlan and a refused outfit leave the state alone');
});

// ---- MER-72: the number on the sheet is the number taken
test('estimate: checkPlan\'s cost.total is exactly what outfit takes from the house, for an own plan, a qirad and a bought-in cargo', () => {
  const c = variant(calm, x => { x.city.contracts = { qirad: { agentShare: [1, 3] } }; });
  const s = game(c);
  const plans = [
    ['stock only', { ...WOOL, cargo: { wool: 10 } }],
    ['bought in, price rising with each load', { ...SALTED, cargo: { wool: 28 }, purse: 10 }],
    ['a qirad: the partners\' share is not the house\'s', { ...SALTED, cargo: { wool: 20 }, purse: 100, contract: 'qirad', partners: 60 }],
    ['money only', { ...SALTED, cargo: {}, purse: 75, sell: [] }],
  ];
  for (const [what, plan] of plans) {
    const chk = checkPlan(s, c, plan);
    ok(chk.ok, `${what}: ${JSON.stringify(chk.reasons)}`);
    const t = outfit(s, c, plan);
    eq(chk.cost.total, s.money - t.money, `${what}: the estimate is the amount taken, to the coin`);
    const parts = chk.cost.bought + chk.cost.purse - chk.cost.partners + chk.cost.wagePaid;
    eq(parts, chk.cost.total, `${what}: the listed parts add up to the total`);
    eq(chk.cost.goods.reduce((n, g) => n + g.cost, 0), chk.cost.bought, `${what}: the goods lines add up to what was bought`);
  }
  // the bought-in line prices each load as the market will, not at the flat home price
  const dear = checkPlan(s, c, { ...WOOL, cargo: { wool: 28 } }).cost;
  const flat = (dear.goods[0].bought) * M.truePrice(s, c, 'harbour', 'wool');
  ok(dear.goods[0].bought === 18 && dear.goods[0].cost > flat, `twenty loads bought cost ${dear.goods[0].cost}, more than ${flat} at the flat price`);
  eq(dear.goods[0].fromWarehouse, 10);
});

test('estimate: what the road takes later is listed apart from what is taken now, and a prepaid wage moves into the total', () => {
  const s = game();
  const k = checkPlan(s, calm, WOOL).cost;
  eq(k.later.wagePerSeason, 10, 'Mira\'s wage');
  ok(k.later.wage > 0 && k.later.tolls >= 0, JSON.stringify(k.later));
  eq(k.total, 0, 'a cargo from the warehouse and no purse costs nothing at Send');
  eq(checkPlan(s, calm, { ...WOOL, cargo: {} , purse: 0 }).cost.later, k.later, 'the road costs the same whatever is on it');
  ok(checkPlan(s, calm, { ...WOOL, route: undefined }).cost.later === null, 'no road, nothing known of it');
  eq(checkPlan(s, calm, undefined).cost, null, 'no plan, no cost');
});

test('refusals write numbers with commas, on any machine', () => {
  const rich = game(calm, { house: 'rich' });
  const r = reasons(rich, calm, { ...SALTED, purse: 1234567 });
  ok(r.some(m => /costs 1,234,567 coins/.test(m)), JSON.stringify(r));
  ok(reasons(game(), calm, { ...SALTED, purse: 999 }).some(m => /costs 999 coins/.test(m)), 'three digits carry no comma');
});

test('outfit: a qirad needs partners, and partners cannot put in more than goes out', () => {
  const c = variant(calm, x => { x.city.contracts = { qirad: { agentShare: [1, 3] } }; });
  const s = game(c);
  ok(reasons(s, c, { ...WOOL, contract: 'qirad' }).some(m => /needs partners/.test(m)));
  ok(reasons(s, c, { ...SALTED, contract: 'qirad', partners: 500, purse: 50 }).some(m => /cannot put in more than the 50 coins/.test(m)));
  eq(reasons(s, c, { ...SALTED, contract: 'qirad', partners: 50, purse: 50 }), []);
});

test('outfit moves the cargo and the money out of the house, buys the rest at the home price with glut, and puts the agent on the road', () => {
  const s = game();
  const plan = { ...SALTED, cargo: { wool: 15 }, purse: 40 };      // ten from the warehouse, five bought now at 20 and rising
  const t = outfit(s, calm, plan);
  const x = t.expeditions[0];
  eq([t.stock.wool, x.cargo, x.purse, t.agents.mira.where], [undefined, { wool: 15 }, 40, 'road']);
  const paid = s.money - t.money - 40;
  ok(paid > 5 * 20 && paid < 5 * 26, `five loads bought at 20 and rising cost ${paid}`);
  ok(t.market.harbour.wool.glut < 0, 'buying makes wool scarcer at home');
  const held = sellHomeQuote(s, calm, 'wool', 10).got;   // the ten the warehouse gave up count at what Sell would pay for them, not at 20 a load (MER-148)
  eq(x.staked, { house: held + paid + 40, partners: 0 }, 'the house put in the ten it held (at what Sell pays for them) and all it paid');
  eq([x.id, x.route, x.leg, x.left, x.sent, x.contract, x.orders], ['x1', 'harbour-hilltown', 0, 2, 0, { kind: 'own' }, []]);
  eq(t.log.filter(e => e.kind !== 'worth').at(-1), { at: 0, kind: 'outfit', ref: 'x1', choice: 'harbour-hilltown' });   // (a worth line may follow it: MER-146)
  eq(game().expeditions.length, 0, 'the input state is untouched');
});

// ---- legs: `opens`, `when`, the waits a plan warns about

test('legs honour `opens`: a leg closed the season after sending waits one season, and a plan that would wait longer is refused', () => {
  const s = at(game(), 2);                              // autumn: hilltown legs are closed in winter, open in spring
  const p = R.project(s, calm, calm.routes.find(r => r.id === 'harbour-hilltown'));
  eq([p.ok, p.legs[0].waits, p.legs[0].startK], [true, 1, 2], 'the first leg waits for spring');
  const x = outfit(s, calm, WOOL).expeditions[0];
  eq([x.status, x.start], ['waiting', 4], 'sent in autumn, it waits for spring (season 4)');
  const c = variant(calm, y => { y.routes.find(r => r.id === 'harbour-hilltown').legs[0].opens = ['summer']; });
  const refused = reasons(at(game(c), 1), c, WOOL);
  ok(refused.some(m => /The first leg, Harbour to Hilltown, can only start in summer/.test(m)), JSON.stringify(refused));
});

test('legs honour `opens` on the way: an expedition whose next leg is closed waits, pays upkeep each season and starts when it opens', () => {
  const c = risk(variant(plainMira(T), y => { for (const l of y.routes.find(r => r.id === 'harbour-hilltown').legs) l.toll = 0; }), 0);
  let s = outfit(game(c), c, WOOL);   // the wool sold at Hilltown leaves a purse to pay the upkeep from
  s = play(s, c, 1);                                     // sent in spring (0); summer (1) it rides
  eq([s.expeditions[0].status, s.expeditions[0].left], ['out', 2]);
  s = play(s, c, 2);                                     // arrives at the end of autumn (2), trades; winter (3) is closed
  let x = s.expeditions[0];
  eq([idx(s, c), x.status, x.leg, x.waiting], [3, 'waiting', 1, 0]);
  const purse = x.purse;
  s = play(s, c, 1);                                     // the winter passes with the expedition waiting
  x = s.expeditions[0];
  eq([x.status, x.waiting, x.purse, x.start], ['out', 1, purse - R.UPKEEP, 4], 'one season waited, one upkeep paid, the spring leg started');
  eq(x.book.upkeep, R.UPKEEP);
});

test('a plan warns when a later leg will be closed, in words that name the stop and the wait', () => {
  const c = variant(calm, y => { y.routes.find(r => r.id === 'harbour-hilltown').legs[1].opens = ['spring']; });
  const w = checkPlan(at(game(c), 0), c, WOOL).warnings;
  eq(w.length, 1);
  ok(/The mules from Hilltown to Harbour can only leave in spring\. The expedition will wait in Hilltown for \w+ seasons?\./.test(w[0]), w[0]);
});

test('legs honour `when`: cairo has two roads to Venice, and before 1345 only the one by Famagusta', () => {
  const venice = s => routeFor(s, calmC, 'venice');
  const before = venice(at(cairo(), 70));                // spring 1341
  eq([before.route.id, before.seasons], ['cairo-venice', 7], 'six legs, and the return opens the season after the last of them');
  const direct = C.routes.find(r => r.id === 'cairo-venice-direct');
  eq(R.project(at(cairo(), 70), calmC, direct).ok, false, 'the direct road is closed in 1341 and for the four seasons after');
  const after = venice(at(cairo(), 90));                 // 1346
  eq([after.route.id, after.seasons], ['cairo-venice-direct', 5], 'once open, the shorter road is the one offered');
  const edge = venice(at(cairo(), 78));                  // summer 1343: the direct road would wait four seasons for 1345 and take 9
  eq([edge.route.id, edge.seasons], ['cairo-venice', 7], 'a road that must wait for its window is not shorter than the open one');
  eq(R.project(at(cairo(), 78), calmC, direct).seasons, 9);
  eq(venice(at(cairo(), 80)).route.id, 'cairo-venice-direct', 'in spring 1344 the two take as long, and the one with fewer legs wins');
  ok(destinations(at(cairo(), 90), calmC).find(d => d.stop === 'venice').route === 'cairo-venice-direct', 'the outfitting list offers the open, shorter one');
});

test('suggestPlan offers the open, shorter road to Venice and a plan that outfit accepts; checkPlan refuses the closed one in words', () => {
  const s = at(cairo(), 90);
  const plan = suggestPlan(s, calmC, 'venice');
  eq([plan.route, plan.agent, plan.contract, plan.purse], ['cairo-venice-direct', 'yusuf', 'own', 0]);
  ok(outfit(s, calmC, plan).expeditions.length === 1);
  const old = at(cairo(), 70);
  eq(suggestPlan(old, calmC, 'venice').route, 'cairo-venice');
  const closed = reasons(old, calmC, { ...plan, route: 'cairo-venice-direct' });
  ok(closed.some(m => /A later leg, Alexandria to Venice, is not open in these years/.test(m)), JSON.stringify(closed));
});

test('suggestPlan: a free agent who knows the stop, the best road, the ten loads of the opening good; null when nothing fits', () => {
  const s = cairo();
  const plan = suggestPlan(s, calmC, 'damascus');
  // MER-139: the first sheet is proposePlan's (see the case below), so the cargo is more than linen; the agent, the road and the ten loads of linen are as before
  // the card's ten loads or the rule's own count if it is more: 10 until MER-149, 11 now (Damascus's linen came down from 57 to 50, and the rule finds the eleventh load adds)
  eq([plan.agent, plan.route, plan.cargo.linen, plan.sell.includes('linen')], ['yusuf', 'cairo-damascus', Math.max(10, R.proposePlan(s, calmC, 'yusuf', 'cairo-damascus', { count: 'stake' }).cargo.linen ?? 0), true]);   // MER-177: the opening sheet keeps counting the warehouse's goods against the ceiling, so its rule is proposePlan with `count: 'stake'`
  ok(plan.cargo.linen >= 10, 'never fewer than the ten the card names');
  eq(checkPlan(s, calmC, plan).ok, true);
  eq(suggestPlan(s, calmC, 'cairo'), null, 'nowhere to go from home to home');
  eq(suggestPlan(game(calm, { house: 'plain' }), calm, 'saltmarsh'), null, 'saltmarsh trades no wool, so nothing in the warehouse fits');
  const out = outfit(s, calmC, plan);
  eq(suggestPlan(out, calmC, 'damascus')?.agent, 'ali', 'Yusuf is on the road, so the next free agent');
  eq(suggestPlan(game(calm, { house: 'plain' }), calm, 'hilltown').agent, 'mira');
  eq(suggestPlan({ ...cairo({ house: 'newcomer' }) }, calmC, 'damascus'), null, 'a house with nobody to send');
});

// ---- a careful agent's timing is read everywhere a route is timed (MER-47's paths, pinned by MER-48)

/** Testport with a second road to Hilltown: two legs of one season, so no agent is slowed on it, whose way
    back opens only in the summer of 1201 (idx 5). Sent in spring 1200 it takes 6 seasons for everyone,
    the same as the written two-by-two road for a plain agent and one fewer than it takes a careful one. */
const withRiver = c => variant(c, y => {
  const [out, back] = structuredClone(y.routes.find(r => r.id === 'harbour-saltmarsh').legs);
  out.to = 'hilltown'; back.from = 'hilltown';
  back.opens = ['summer']; back.when = { year: [1201, 1201] };
  y.routes.push({ id: 'harbour-hilltown-river', to: 'hilltown', legs: [out, back] });
});
/** Plays an expedition at risk 0 until it is home and its paper has landed; the steps it took. */
function ride(s, c, seen = () => {}) {
  let n = 0;
  while (s.expeditions.length) { s = step(s, c); n++; seen(s); ok(n < 30, 'it never came home'); }
  return n;
}

test('a careful agent plays out the seasons project() counted: the later leg of two seasons or more starts with one more', () => {
  // MER-60: testport has letters now, and a careful agent who has asked a question waits at the end of the leg
  // (test/letters.mjs), so this case, which is about legs, plays without any.
  const c = variant(risk(T, 0), y => { y.letters = []; });
  const road = c.routes.find(r => r.id === 'harbour-hilltown');
  const s = game(c, { house: 'rich' });
  for (const [name, agent, seasons, later] of [['careful', 'mira', 7, 3], ['bold', 'tobin', 6, 2]]) {
    const who = c.agents.find(a => a.id === agent);
    eq(R.project(s, c, road, who).seasons, seasons, `${name}: what project says`);
    let started;
    const n = ride(outfit(s, c, { ...WOOL, agent }), c, t => {
      const x = t.expeditions[0];
      if (!started && x?.leg === 1 && x.status === 'out') started = x.left;
    });
    eq(started, later, `${name}: the second leg starts with ${later} seasons to ride`);
    eq(n, seasons, `${name}: seasons from sending to the return paper`);
  }
});

test('at the recall, a careful agent is further from word than a plain one by perSeason for each later leg of two seasons or more', () => {
  // The first draw of recall() is the reach test, so the chance is placed around it: the plain agent's
  // reach lands just above the draw and the careful agent's just below (one season less per slowed leg).
  const long = c => variant(c, y => {
    const legs = structuredClone(y.routes.find(r => r.id === 'harbour-hilltown').legs);
    legs.push(structuredClone(legs[1]));
    for (const l of legs) l.opens = ['spring', 'summer', 'autumn', 'winter'];
    y.routes.push({ id: 'long', to: 'hilltown', legs });
  });
  const careful = long(risk(T, 0)), plain = plainMira(careful);
  const p = 0.1;
  const SEED = 6;                                   // its first draw is mid-range, so there is room either side of it
  const how = (c, start, edit, route = 'harbour-hilltown') => {
    const recallBlock = { reach: { start, perSeason: p, floor: 0 }, recalledSurvives: 1, recalledKeeps: 1, stayedSurvives: 1, homeSurvives: 1, byStop: {} };
    const k = variant(c, y => { y.city.recall = recallBlock; });
    let s = game(k, { length: 'acts', seed: SEED });
    s = outfit(s, k, { ...WOOL, route });
    s.phase = 'recall';
    const x = s.expeditions[0];
    edit(x);
    return { how: recall(s, k, { [x.id]: 'recall' }).log.at(-1).results[0].how, u: peek(s) };
  };
  const u = how(plain, 1, () => {}).u;
  ok(u > 0.2 && u < 0.7, `the seeded draw is ${u}; this case needs room either side of it`);
  const cases = [
    ['riding the first of two legs, one to go', 'harbour-hilltown', x => { x.leg = 0; x.status = 'out'; x.left = 1; }, 3, 1],
    ['waiting to start the second of two legs', 'harbour-hilltown', x => { x.leg = 1; x.status = 'waiting'; x.left = 0; }, 2, 1],
    ['riding the first of three legs, two to go', 'long', x => { x.leg = 0; x.status = 'out'; x.left = 1; }, 5, 2],
  ];
  for (const [what, route, edit, plainLag, extra] of cases) {
    // plain reach = u + p/2 + (extra - 1) p for a plain agent; with only one slowed leg counted it would still pass
    const start = u + plainLag * p + (extra - 0.5) * p + 0.0001;
    eq(how(plain, start, edit, route).how, 'recalled', `${what}: the plain agent is reached`);
    eq(how(careful, start, edit, route).how, 'no word', `${what}: the careful agent is ${extra} season${extra > 1 ? 's' : ''} further off and is not`);
  }
});

test('checkPlan and outfit time the plan for the agent named: a careful agent waits less here and is refused less there', () => {
  const c = risk(T, 0);
  const gate = year => variant(c, y => { y.routes.find(r => r.id === 'harbour-hilltown').legs[1].when = { year }; });
  const s = c0 => game(c0, { house: 'rich' });
  // the way back opens in 1201: the written timing waits a season in Hilltown, the careful timing arrives as it opens
  const g1 = gate([1201, 1201]);
  const blind = checkPlan(s(g1), g1, { ...WOOL, agent: 'tobin' });
  const slow = checkPlan(s(g1), g1, WOOL);
  eq([blind.ok, slow.ok], [true, true]);
  ok(/will wait in Hilltown for one season\./.test(blind.warnings.join(' ')), `the written timing: ${JSON.stringify(blind.warnings)}`);
  eq(slow.warnings.filter(w => /will wait/.test(w)), [], 'the careful timing has no wait to warn of');
  // the way back opens only in 1202: the written timing would wait five seasons (over MAX_WAIT), the careful one four
  const g2 = gate([1202, 1202]);
  const refused = reasons(s(g2), g2, { ...WOOL, agent: 'tobin' });
  ok(refused.some(m => /A later leg, Hilltown to Harbour, can only start in spring, summer or autumn/.test(m)), JSON.stringify(refused));
  const allowed = checkPlan(s(g2), g2, WOOL);
  eq([allowed.ok, allowed.reasons], [true, []], 'the careful agent is not refused');
  ok(/will wait in Hilltown for four seasons\./.test(allowed.warnings.join(' ')), JSON.stringify(allowed.warnings));
  eq(outfit(s(g2), g2, WOOL).expeditions.length, 1, 'and outfit sends it');
  throws(() => outfit(s(g2), g2, { ...WOOL, agent: 'tobin' }), /A later leg, Hilltown to Harbour/);
});

test('destinations() takes an optional agent, and its seasons and waits are that agent\'s', () => {
  const c = risk(T, 0);
  const s = game(c, { house: 'rich' });
  const hill = (agent) => destinations(s, c, agent && c.agents.find(a => a.id === agent)).find(d => d.stop === 'hilltown');
  eq([hill().seasons, hill('tobin').seasons, hill('mira').seasons], [6, 6, 7], 'written, bold, careful');
  const salt = agent => destinations(s, c, agent && c.agents.find(a => a.id === agent)).find(d => d.stop === 'saltmarsh').seasons;
  eq([salt(), salt('mira')], [salt('tobin'), salt('tobin')], 'a road of one-season legs is the same for everyone');
  const g = variant(c, y => { y.routes.find(r => r.id === 'harbour-hilltown').legs[1].when = { year: [1201, 1201] }; });
  const w = agent => destinations(s, g, agent && g.agents.find(a => a.id === agent)).find(d => d.stop === 'hilltown');
  eq([w('tobin').waits, w('mira').waits], [1, 0], 'the waits are the agent\'s too');
});

test('the best road to a stop can flip for a careful agent, and suggestPlan, routeFor and destinations all pick the careful agent\'s road', () => {
  const c = withRiver(risk(T, 0));
  const plain = plainMira(c);
  const s = game(c);
  const sp = game(plain);
  const mira = c.agents.find(a => a.id === 'mira');
  const via = (st, k, agent) => routeFor(st, k, 'hilltown', agent);
  eq([via(sp, plain, plain.agents[0]).route.id, via(sp, plain, plain.agents[0]).seasons], ['harbour-hilltown', 6], 'a plain agent: the written road wins the tie by coming first');
  eq([via(s, c, mira).route.id, via(s, c, mira).seasons], ['harbour-hilltown-river', 6], 'a careful agent: the two-by-two road is 7, the river road is still 6');
  eq(via(s, c).route.id, 'harbour-hilltown', 'no agent named: the legs as written');
  eq(destinations(s, c, mira).find(d => d.stop === 'hilltown').route, 'harbour-hilltown-river');
  eq(destinations(s, c).find(d => d.stop === 'hilltown').route, 'harbour-hilltown');
  const careful = suggestPlan(s, c, 'hilltown');
  eq([careful.agent, careful.route], ['mira', 'harbour-hilltown-river'], 'suggestPlan sends Mira the careful agent\'s road');
  eq(checkPlan(s, c, careful).ok, true);
  eq(outfit(s, c, careful).expeditions[0].left, 1, 'and her first leg is the one season the river road takes');
  eq(suggestPlan(sp, plain, 'hilltown').route, 'harbour-hilltown', 'the same house with a plain Mira is sent the written road');
});

// ---- risk

test('a careful agent takes one more season on a leg of two seasons or more, and the same as anyone on a leg of one', () => {
  const c = risk(T, 0);
  const road = c.routes.find(r => r.id === 'harbour-hilltown');    // two legs of two seasons
  const mira = c.agents.find(a => a.id === 'mira'), tobin = c.agents.find(a => a.id === 'tobin');
  const s = game(c, { house: 'rich' });
  eq([road.legs[0].seasons, road.legs[1].seasons], [2, 2], 'the road this case reads');
  eq(R.project(s, c, road, tobin).seasons, 6, 'a bold agent: 2 and 2, and a winter wait before the way back, which is closed in winter');
  eq(R.project(s, c, road, mira).seasons, 7, 'a careful agent: 3 and 3, and the way back opens as the first leg ends, so no wait');
  eq(R.project(s, c, road).seasons, 6, 'no agent named: the legs as written');
  // outfitted, the careful agent's expedition has three seasons to ride on its first leg, the bold one two
  const left = agent => outfit(s, c, { ...WOOL, agent }).expeditions[0].left;
  eq([left('mira'), left('tobin')], [3, 2]);
  // a leg of one season is not slowed
  const damascus = C.routes.find(r => r.id === 'cairo-damascus');
  eq(damascus.legs.map(l => l.seasons), [1, 1]);
  eq(R.project(cairo(), C, damascus, C.agents.find(a => a.id === 'mariam')).seasons, R.project(cairo(), C, damascus).seasons, 'Mariam is careful and Damascus is a season off');
});

test('winter risk: a galley leg started in winter carries its risk times 1.5, a caravan leg does not, a careful agent halves either', () => {
  const galley = C.routes.find(r => r.id === 'cairo-famagusta').legs[1];
  const caravan = C.routes.find(r => r.id === 'cairo-damascus').legs[0];
  const hana = C.agents.find(a => a.id === 'hana');   // sharp: no risk trait
  const careful = C.agents.find(a => a.id === 'mariam');
  eq(R.WINTER_GALLEY, 1.5);
  const winter = 3, summer = 1;
  eq([winter, summer].map(i => R.legRisk(C, hana, galley, i)), [galley.risk * 1.5, galley.risk]);
  eq([winter, summer].map(i => R.legRisk(C, hana, caravan, i)), [0.04, 0.04], 'winter changes the galleys only');
  eq(R.legRisk(C, careful, galley, winter), galley.risk * 1.5 * 0.5);
  eq(galley.risk, 0.09, 'the Alexandria to Famagusta leg is 0.09 (MER-51b moved it from 0.06); a pin that moves with the data is how this line was found');
});

test('winter risk: the roll itself is made against the winter figure for a galley that started in winter', () => {
  // find the first draw u of the seed and make the leg's risk u / 1.2: a summer start survives it, a winter one (x1.5) does not
  let s = cairo({ seed: 11 });
  s.agents.hana.hired = true;
  const u = peek(s);
  ok(u < 0.7, `seed 11 draws ${u}`);
  const c = variant(calmC, y => { y.routes.find(r => r.id === 'cairo-famagusta').legs[1].risk = u / 1.2; });
  const fam = { agent: 'hana', route: 'cairo-famagusta', cargo: { linen: 5 }, purse: 10, contract: 'own', buy: ['wool'] };
  const ride = start => {
    const t = outfit(s, c, fam);
    t.expeditions[0].rode = { leg: 1, start };
    R.risk(t, c);
    return t;
  };
  eq(ride(1).expeditions.length, 1, 'started in summer: the draw is above the risk, nothing is lost');
  const w = ride(3);
  ok(w.expeditions.length === 0 || Object.keys(w.expeditions[0].cargo).length < 1 || w.expeditions[0].cargo.linen < 5, 'started in winter: the same draw is below the risk and something is lost');
  eq(w.desk.at(-1).kind, 'lost');
});

test('risk: traits adjust it in the table in agents.js, and each effect is its own number', () => {
  const leg = { from: 'a', to: 'b', risk: 0.1 };
  const agent = (...traits) => ({ traits });
  eq(R.legRisk(C, agent('careful'), leg, 1), 0.05);
  eq(R.legRisk(C, agent('bold'), leg, 1), 0.125);
  eq(R.legRisk(C, agent('honest'), leg, 1), 0.1);
  eq(R.legRisk(C, agent('knows-b'), { ...leg }, 1), 0.1 * 0.85, 'knows a stop the leg reaches');
  eq(R.legRisk(C, agent('knows-z'), leg, 1), 0.1, 'knows some other stop');
  eq(R.legRisk(C, agent('careful', 'knows-a'), leg, 1), 0.1 * 0.5 * 0.85);
  eq(R.legRisk(C, agent('bold'), { ...leg, risk: 5 }, 1), 0.95, 'never above 0.95');
});

test('MER-139 (3) robbers who find nothing aboard take nothing: no lost paper, and no choices about a load that was not there', () => {
  const c = risk(T, 0.5);
  const base = outfit(game(c), c, { ...SALTED, cargo: { wool: 10 }, purse: 30 });
  base.expeditions[0].cargo = {}; base.expeditions[0].purse = 0;   // sold at the stop before, purse spent
  let whole = 0, papers = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = structuredClone(base);
    s.rng = seed;
    s.expeditions[0].rode = { leg: 0, start: 1 };
    R.risk(s, c);
    if (s.expeditions.length === 0) whole++;
    for (const p of s.desk.filter(q => q.kind === 'lost')) { papers++; ok(p.data.whole, `a partial loss of nothing wrote "${p.data.lines[0].text}"`); }
  }
  ok(whole > 10, `${whole} whole losses in 200 rolls: the roll did happen`);
  ok(papers === whole, `${papers} papers for ${whole} whole losses`);
});

test('MER-139 (5) the first expedition\'s sheet is the sheet\'s own rule: proposePlan for the road, with the ten loads of linen the opening card names, never less', () => {
  for (const house of ['spice', 'cloth']) {
    const s = cairo({ house });
    const plan = suggestPlan(s, calmC, 'damascus');
    const rule = R.proposePlan(s, calmC, plan.agent, 'cairo-damascus', { count: 'stake' });   // MER-177: the opening sheet counts the warehouse's goods against the ceiling as it always has; later sheets count what is spent
    ok(Object.keys(plan.cargo).length > 1, `${house}: linen alone is not the first sheet (${JSON.stringify(plan.cargo)})`);
    eq(plan.cargo.linen, Math.max(10, rule.cargo.linen ?? 0), `${house}: the card's ten loads of linen, or the rule's own count when it is more (11 at Damascus's linen of 50, MER-149)`);
    ok(plan.cargo.linen >= 10, `${house}: never fewer than the card's ten`);
    // every other good is one proposePlan names, in no more loads than it names: the card's ten loads of linen stand, and the rest give way to the ceiling (MER-148)
    for (const [g, n] of Object.entries(plan.cargo)) if (g !== 'linen') ok(n <= (rule.cargo[g] ?? 0), `${house}: ${g} ${n} against proposePlan's ${rule.cargo[g] ?? 0}`);
    ok(R.planStake(s, calmC, plan) <= Math.max(R.stakeCeiling(s, calmC, plan.agent), R.planStake(s, calmC, { cargo: { linen: 10 } })), `${house}: the first sheet stakes ${R.planStake(s, calmC, plan)}, within the ceiling or the card's own ten loads`);
    ok(R.estimate(s, calmC, plan).net > R.estimate(s, calmC, { ...plan, cargo: { linen: 10 }, sell: ['linen'] }).net, `${house}: it makes more than linen alone`);
    eq(R.checkPlan(s, calmC, plan).reasons, [], `${house}: and the engine takes it`);
  }
});

test('risk: a loss is whole or partial from the seeded source; a partial one takes part of each good, a whole one the vessel, and both put a lost paper on the desk', () => {
  const c = risk(T, 1);
  const base = outfit(game(c), c, { ...SALTED, cargo: { wool: 10 }, purse: 30 });
  const seen = { whole: 0, partial: 0, none: 0 };
  for (let seed = 1; seed <= 120; seed++) {
    const s = structuredClone(base);
    s.rng = seed;
    s.expeditions[0].rode = { leg: 0, start: 1 };
    R.risk(s, c);
    const paper = s.desk.at(-1);
    if (s.expeditions.length === 0) {
      seen.whole++;
      eq(paper.kind, 'lost');
      eq(paper.data.whole, true);
      eq(s.agents.mira.where, paper.data.survived ? 'harbour' : 'dead', 'the agent is home or dead');
      ok(/was lost on the way from Harbour to Hilltown/.test(paper.data.headline), paper.data.headline);
    } else if (s.expeditions[0].cargo.wool < 10) {
      seen.partial++;
      const left = s.expeditions[0].cargo.wool;
      ok(left >= 1 && left <= 9, `a partial loss left ${left} of 10`);
      eq([paper.kind, paper.data.whole, s.expeditions[0].purse, s.agents.mira.where], ['lost', false, 30, 'road']);
    } else seen.none++;
  }
  ok(seen.whole > 10 && seen.partial > 20 && seen.none > 30, `over 120 rolls at 0.5 (a careful agent halves 1): ${JSON.stringify(seen)}`);
  const calmRoll = structuredClone(base); calmRoll.expeditions[0].rode = { leg: 0, start: 1 };
  const safe = risk(T, 0);
  R.risk(calmRoll, safe);
  eq([calmRoll.expeditions.length, calmRoll.desk.length], [1, base.desk.length], 'a leg with no risk loses nothing and writes no paper');
});

test('risk: a vessel lost on the way never sells its cargo first, and a rolled season does not roll twice', () => {
  const c = risk(T, 0.95);
  let lost = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let s = outfit(game(c, { seed }), c, WOOL);
    s = play(s, c, 3);                                    // sent in 0; rides 1 and 2; would arrive at the end of 2
    const x = s.expeditions[0];
    if (!x) { lost++; eq(s.market.hilltown.wool.glut, 0, 'nothing was sold at Hilltown'); continue; }
    ok(x.leg === 0 || x.book.sold.length > 0, 'an expedition that got through traded');
  }
  ok(lost >= 8, `${lost} of 40 lost`);
});

// ---- tolls and trade

test('tolls are paid from the purse, then from the cargo at its home price, and nothing is invented', () => {
  // Money sent needs a good to bring back (MER-92): the plan names lamps, which cost 5,000 here, so the purse buys none and is still the purse
  const c = variant(calm, y => { y.routes.find(r => r.id === 'harbour-saltmarsh').legs[0].toll = 7; y.stops.find(z => z.id === 'saltmarsh').sells.lamps.base = 5000; });
  const mk = purse => outfit(game(c), c, { agent: 'mira', route: 'harbour-saltmarsh', cargo: { wool: 3 }, purse, contract: 'own', sell: [], buy: ['lamps'] });
  let s = play(mk(30), c, 2);                             // ride (1), arrive (end of 1): toll 7
  eq([s.expeditions[0].purse, s.expeditions[0].cargo.wool, s.expeditions[0].book.tolls], [23, 3, 7]);
  s = play(mk(0), c, 2);                                  // no purse: the toll is paid in wool, worth 20 a load: one load covers 7
  const x = s.expeditions[0];
  eq([x.cargo.wool, x.book.paidInGoods], [2, { wool: 1 }]);
  ok(x.purse >= 8 && x.purse <= 23, `a load worth about 20 paid a toll of 7 and the keeper gave change: ${x.purse}`);
  const poor = variant(c, y => { y.routes.find(r => r.id === 'harbour-saltmarsh').legs[0].toll = 500; });
  s = play(outfit(game(poor), poor, { agent: 'mira', route: 'harbour-saltmarsh', cargo: { wool: 3 }, purse: 0, contract: 'own', sell: [], buy: [] }), poor, 2);
  eq([s.expeditions[0].purse, s.expeditions[0].cargo], [0, {}], 'a toll bigger than everything carried takes everything and no more');
});

test('trade at the far end goes through market.js with glut: each load sells for less than the one before, and the stop is left glutted', () => {
  let s = outfit(game(), calm, WOOL);
  s = play(s, calm, 3);                                   // arrives at Hilltown at the end of season 2
  const x = s.expeditions[0];
  const sold = x.book.sold[0];
  eq([sold.good, sold.q, sold.stop], ['wool', 10, 'hilltown']);
  ok(sold.got < 10 * 30 && sold.got > 10 * 30 * 0.6, `ten loads at 30 with depth 15 fetched ${sold.got}`);
  eq(x.purse, sold.got - 5, 'the takings less the toll, which is paid after the goods are sold');
  ok(s.market.hilltown.wool.glut >= 0.3, `Hilltown is glutted: ${s.market.hilltown.wool.glut}`);
  eq(x.cargo, {}, 'everything the plan sold is gone from the cargo');
});

test('buying at the far end spends the money there, each load costs more than the last, and the stop is left short', () => {
  const plan = { agent: 'mira', route: 'harbour-saltmarsh', cargo: { wool: 1 }, purse: 100, contract: 'own', sell: [], buy: ['lamps'] };
  let s = play(outfit(game(), calm, plan), calm, 2);
  const x = s.expeditions[0];
  const b = x.book.bought[0];
  eq([b.good, b.stop], ['lamps', 'saltmarsh']);
  ok(b.q >= 4 && b.q <= 6, `a budget of about 98 buys about six lamps at 15 and rising, got ${b.q}`);
  ok(b.cost / b.q > 15, `the average price (${b.cost / b.q}) is above the base because buying raises it`);
  eq(x.purse, 100 - 2 - b.cost, 'the purse paid the toll and the lamps');
  eq(x.cargo, { wool: 1, lamps: b.q });
  const g = s.market.saltmarsh.lamps.glut;
  ok(g < 0 && g >= -0.3, `lamps are scarcer at Saltmarsh: ${g}`);
});

test('a trait that bargains changes what a load fetches: sharp sells for 5 percent more', () => {
  const c = variant(calm, y => { y.agents.find(a => a.id === 'mira').traits = ['sharp']; y.routes.find(r => r.id === 'harbour-hilltown').legs[0].toll = 0; });
  const sharp = play(outfit(game(c), c, WOOL), c, 3).expeditions[0].book.sold[0].got;
  const plain = variant(c, y => { y.agents.find(a => a.id === 'mira').traits = []; });
  const flat = play(outfit(game(plain), plain, WOOL), plain, 3).expeditions[0].book.sold[0].got;
  ok(sharp > flat && sharp <= Math.round(flat * 1.06), `sharp ${sharp}, plain ${flat}`);
});

// ---- returns

test('returns put a return paper on the desk: the headline sentence first, then the account, and the goods and money come home', () => {
  const c = risk(variant(plainMira(T), y => { for (const l of y.routes.find(r => r.id === 'harbour-hilltown').legs) l.toll = 0; y.agents.find(a => a.id === 'mira').wage = 2; }), 0);
  const s0 = game(c);
  const six = { ...WOOL, cargo: { wool: 6 } };
  let s = outfit(s0, c, six);
  const sent = s.money;
  s = play(s, c, 5);                                      // seasons 1..5: out, trade, wait, back
  eq(s.expeditions.length, 1, 'not home yet');
  s = step(s, c);                                         // the season that opens with the return
  eq(s.expeditions.length, 0);
  const paper = s.desk.find(p => p.kind === 'return');
  const d = paper.data;
  eq([paper.agent, paper.expedition, paper.state], ['mira', 'x1', 'open']);
  ok(/^Mira came home from Hilltown\. The house made \d+ coins\.$/.test(d.headline), d.headline);
  eq(d.route, 'Harbour to Hilltown and back, six seasons');
  eq(d.account.map(r => r.label), ['Sent out', 'Sold', 'Waiting', 'Back home', "Mira's wage", 'Profit']);
  eq(d.account[2].text, 'one season at a stop, kept at 4 coins a season');
  eq(d.account[0].text, '6 loads of wool');
  ok(/^6 loads of wool in Hilltown, for \d+ coins$/.test(d.account[1].text), d.account[1].text);
  ok(paperChoices(s, c, paper.id).length > 0, 'a return paper offers its returns.json choices (MER-81); the screens still answer it ok until MER-80');
  eq(s.agents.mira.where, 'harbour');
  eq(d.account.find(r => r.label === 'Profit').amount, d.houseNet, 'the Profit row is the headline\'s number (MER-88)');
  eq(d.account.find(r => r.label === "Mira's wage").amount, -12, 'six seasons away, as the route line says, at 2 a season (MER-88: the season it left in counts)');
  eq(d.account.find(r => r.label === "Mira's wage").text, '2 coins a season for six seasons');
  ok(d.houseNet > 0, `six loads sent at 20 and sold at 30 falling by a fifteenth a load: ${d.houseNet}`);
  void sent;
  eq(s.log.at(-1).kind === 'return' || s.log.some(e => e.kind === 'return' && e.ref === 'x1'), true);
  eq(choose(s, c, paper.id, 'ok').desk.find(p => p.id === paper.id).state, 'done');
});

test('a loss comes home as a plain headline: the house lost, and says how much', () => {
  const c = risk(variant(T, y => { for (const l of y.routes.find(r => r.id === 'harbour-saltmarsh').legs) l.toll = 0; }), 0);
  // wool sold nowhere at Saltmarsh: carried there and back, the wool is worth the same, the wage is the loss
  let s = outfit(game(c), c, { agent: 'mira', route: 'harbour-saltmarsh', cargo: { wool: 10 }, purse: 0, contract: 'own', sell: [], buy: [] });
  s = play(s, c, 3);
  const d = s.desk.find(p => p.kind === 'return').data;
  ok(/^Mira came home from Saltmarsh\. The house lost \d+ coins\.$/.test(d.headline), d.headline);
  eq(d.outcome, 'loss');
});

// ---- contracts: the split

test('split conserves, a win: a qirad of one third gives the agent a third of the profit, the rest by stake, the remainder to the house', () => {
  const qirad = { kind: 'qirad', agentShare: 1, of: 3 };
  const a = R.split(qirad, { house: 400, partners: 200 }, 900);   // profit 300
  eq(a, { agent: 100, partners: 266, house: 534 });
  eq(a.agent + a.partners + a.house, 900, 'no coin created or lost');
  const odd = R.split(qirad, { house: 401, partners: 200 }, 902);
  eq(odd.agent + odd.partners + odd.house, 902);
  eq(odd.agent, 100, 'profit 301, a third rounded down');
});

test('split conserves, a loss: the agent gets nothing and the capital bears it in proportion to stake', () => {
  const qirad = { kind: 'qirad', agentShare: 1, of: 3 };
  const a = R.split(qirad, { house: 400, partners: 200 }, 300);   // lost half
  eq(a, { agent: 0, partners: 100, house: 200 });
  eq(a.agent + a.partners + a.house, 300);
  eq(R.split(qirad, { house: 400, partners: 200 }, 0), { agent: 0, partners: 0, house: 0 }, 'everything lost');
  eq(R.split(qirad, { house: 400, partners: 200 }, 600), { agent: 0, partners: 200, house: 400 }, 'break even: no profit, no share');
});

test('split conserves for every value, stake and share: nothing negative, nothing lost', () => {
  const s = { rng: 99 };
  for (let i = 0; i < 400; i++) {
    const staked = { house: rng.int(s, 0, 900), partners: rng.int(s, 0, 900) };
    const of = rng.int(s, 2, 6), contract = { kind: 'qirad', agentShare: rng.int(s, 1, of - 1), of };
    const v = rng.int(s, 0, 4000);
    const r = R.split(contract, staked, v);
    eq(r.agent + r.partners + r.house, v, JSON.stringify({ staked, contract, v }));
    ok(r.agent >= 0 && r.partners >= 0 && r.house >= 0, `negative share in ${JSON.stringify(r)}`);
  }
  eq(R.split({ kind: 'own' }, { house: 100, partners: 0 }, 250), { agent: 0, partners: 0, house: 250 }, 'an own contract gives the house all of it');
});

test('a qirad end to end: the partners are paid their stake and share out of what came home, the agent his third, and the coins add up', () => {
  const c = risk(variant(plainMira(T), y => {
    y.city.contracts = { qirad: { agentShare: [1, 3] } };
    for (const l of y.routes.find(r => r.id === 'harbour-hilltown').legs) l.toll = 0;
    y.stops.find(r => r.id === 'harbour').sells.salt = { base: 16, depth: 80 };   // dearer salt at home than 10 (MER-148: the salt counts at what Sell would pay, and at 10 the partners' trip no longer made a profit)
  }), 0);
  let s = outfit(game(c, { house: 'plain' }), c, { ...SALTED, contract: 'qirad', partners: 100, purse: 100 });
  eq(s.expeditions[0].staked, { house: sellHomeQuote(game(c, { house: 'plain' }), c, 'wool', 10).got, partners: 100 }, 'the ten loads the house held count at what Sell would pay, and its purse is the partners\'');
  eq(s.expeditions[0].contract, { kind: 'qirad', agentShare: 1, of: 3 });
  const money0 = s.money;
  let before;
  const saved = steps.returns;
  steps.returns = (st, ...a) => { before = { money: st.money, x: structuredClone(st.expeditions[0]), stock: { ...st.stock } }; return saved(st, ...a); };
  try { s = play(s, c, 6); } finally { steps.returns = saved; }
  const d = s.desk.find(p => p.kind === 'return').data;
  const cash = before.x.purse;
  const { agent, partners, house } = d.shares;
  eq(agent + partners + house, d.account.find(r => r.label === 'Back home').amount, 'what came home, the cash and the salt it bought at its home price, is all the three shares add up to');
  eq(s.money - before.money, cash - agent - partners, 'the house\'s money rose by the cash less what it paid out');
  ok(agent > 0 && partners >= 100, `agent ${agent}, partners ${partners}`);
  eq(d.account.map(r => r.label).slice(-4), ["The partners put in", "Mira's share", "The partners' share", 'Profit']);
  ok(/keeps one third of a profit and bears none of a loss/.test(d.account.at(-3).text), d.account.at(-3).text);
  eq(d.account.at(-2).text, `${partners} coins: the 100 they put in and ${partners - 100} of the profit`, 'a profit: the partners\' row is the money put in and the profit, never a part larger than its whole (MER-135)');
  void money0;
});

test('a qirad that comes home at a loss: the partners get part of their stake back and the row says part of it (MER-135)', () => {
  const c = risk(variant(plainMira(T), y => {
    y.city.contracts = { qirad: { agentShare: [1, 3] } };
    for (const l of y.routes.find(r => r.id === 'harbour-hilltown').legs) l.toll = 120;
  }), 0);
  let s = outfit(game(c, { house: 'plain' }), c, { ...SALTED, contract: 'qirad', partners: 100, purse: 100 });
  s = play(s, c, 6);
  const d = s.desk.find(p => p.kind === 'return').data;
  ok(d.houseNet < 0, `a loss, ${d.houseNet}`);
  ok(d.shares.partners > 0 && d.shares.partners < 100, `the partners got ${d.shares.partners} of 100 back`);
  eq(d.account.at(-2).label, "The partners' share");
  eq(d.account.at(-2).text, `${d.shares.partners} coins of the 100 coins they put in`, 'a loss: part of the stake back, with no profit clause (MER-192, problem 19)');
  ok(d.account.every(r => !/-\d/.test(r.text ?? '')), 'and no row has a hyphen for a minus');
});

test('the partners\' row: a share under the stake is a part of it, a share of the stake or more is the stake and the profit, and a loss paid nothing says nothing (MER-135)', () => {
  const row = (share, stake) => R.partnersRow(T, share, stake);
  eq(row(281, 228), '281 coins: the 228 they put in and 53 of the profit', 'the play\'s line (MER-134, problem 15)');
  eq(row(1281, 1228), '1,281 coins: the 1,228 they put in and 53 of the profit', 'thousands keep their commas');
  eq(row(229, 228), '229 coins: the 228 they put in and 1 of the profit');
  eq(row(228, 228), '228 coins: all of what they put in, and no profit', 'the stake back and no more is no profit');
  eq(row(120, 150), '120 coins of the 150 coins they put in', 'a loss that left part of the stake: no profit clause (MER-192, problem 19)');
  eq(row(0, 100), 'nothing');
  for (const [share, stake] of [[281, 228], [228, 228], [229, 228], [120, 150], [1, 1], [2, 1]]) ok(!/^(\d[\d,]*) coins of the (\d[\d,]*) coins/.test(row(share, stake)) || share < stake, `${share} of ${stake}`);
});

test('a qirad that loses everything costs the partners their stake and the house its own, and the agent gets nothing', () => {
  const c = risk(variant(T, y => { y.city.contracts = { qirad: { agentShare: [1, 3] } }; }), 1);
  let found = null;
  for (let seed = 1; seed <= 200 && !found; seed++) {
    let s = outfit(game(c, { seed }), c, { ...SALTED, contract: 'qirad', partners: 100, purse: 100 });
    const money = s.money;
    s = play(s, c, 1);
    s = play(s, c, 1);
    const lost = s.desk.find(p => p.kind === 'lost' && p.data.whole);
    if (lost) found = { s, lost, money };
  }
  ok(found, 'a whole loss turns up');
  eq(found.lost.data.costs.partners, 100, 'the partners lose what they put in');
  eq(found.s.expeditions.length, 0);
  ok(found.lost.data.lines.some(l => l.label === 'The partners'), 'the paper names the partners');
});

// ---- accounts

test('later effects with no follow-up card are recorded and the next season opens with one folded Accounts paper naming each card and choice', () => {
  const s0 = answer(game(), calm);
  const s1 = { ...s0, queue: [
    { at: 1, do: [{ money: 400 }, { stock: 'wool', by: 2 }], from: 'wool-offer/pass' },
    { at: 1, do: [{ rep: 'partners', by: 1 }], from: 'lamp-order/decline' },
    { at: 1, do: [{ flag: 'quiet', set: true }], from: 'lamp-order/commission' },       // nothing the player can see
    { at: 1, do: [], card: 'wool-due', from: 'wool-offer/buy' },                         // has its own card
  ] };
  const s = endSeason(s1, calm);
  const papers = s.desk.filter(p => p.kind === 'accounts');
  eq(papers.length, 1, 'one paper, however many items');
  eq(papers[0].items.map(i => i.text), [
    'From Four loads of wool, "Say no, politely": +400 coins, +2 wool',
    'From Lamps for the winter, "Decline for now": The partners think better of the house.',
  ], 'each item names its card and choice');
  eq(paperChoices(s, calm, papers[0].id), [{ id: 'ok', label: 'Noted' }]);
  ok(s.desk.some(p => p.ref === 'wool-due'), 'the follow-up card is a card, not an account');
  eq(s.log.filter(e => e.kind === 'accounts').length, 1);
  eq(choose(s, calm, papers[0].id, 'ok').desk.find(p => p.id === papers[0].id).state, 'done');
});

// ---- the act jump

test('the act jump settles every expedition at the quoted prices, resets markets to the new act, and lists each on the interlude page', () => {
  const c = risk(T, 0);
  let s = game(c, { length: 'acts' });
  s = play(s, c, 1);
  s = outfit(s, c, WOOL);                                 // sent in season 1; the act ends after season 2
  s.market.hilltown.wool.glut = 0.4;
  s.market.harbour.wool.f = 1.7;
  s = play(s, c, 2);
  eq([s.phase, s.expeditions.length, s.t], ['interlude', 0, 3], 'the expedition is no longer on the road');
  eq(s.agents.mira.where, 'harbour');
  eq(s.market.hilltown.wool, { f: 1, glut: 0 }, 'markets are back to the base, with no glut and no history');
  eq(s.market.harbour.wool, { f: 1, glut: 0 });
  const page = view(s, c).interlude;
  eq([page.from, page.to, page.years], [1200, 1202, 2], 'testport: season 2 is autumn 1200, season 8 is spring 1202');
  eq(page.settled.length, 1);
  ok(/^Mira came home from Hilltown\. The house made \d+ coins\.$/.test(page.settled[0].text), page.settled[0].text);
  eq(page.settled[0].result, 'home');
  ok(s.stock.wool === undefined && s.money > 500, 'the wool was sold at the quote and the money came home');
  const o = openSeason(s, c);
  eq([o.phase, view(o, c).interlude], ['desk', null]);
});

test('MER-98 (4) the act jump brings the news of every stop on a road up to the jump\'s last year: the first season after it has news one season old at most', () => {
  let s = newGame(calmC, { seed: 5, length: 'acts', house: 'spice' });
  const before = M.knownPrices(s, calmC);
  s = play(s, calmC, 8);
  eq(s.phase, 'interlude');
  const ends = new Set(calmC.routes.map(r => r.to));
  const ages = [];
  const check = (st, label) => {
    const k = M.knownPrices(st, calmC);
    for (const stop of calmC.stops) for (const g of Object.keys(stop.sells ?? {})) {
      if (!ends.has(stop.id)) continue;
      ages.push(k[stop.id][g].age);
      ok(k[stop.id][g].age !== null && k[stop.id][g].age <= 1, `${label}: ${stop.id}/${g} is ${k[stop.id][g].ageWords}`);
    }
  };
  check(s, 'at the interlude');
  const o = openSeason(s, calmC);
  check(o, 'the first desk');
  ok(ages.length > 100, `${ages.length} prices checked`);
  const t = R.bestTrades(o, calmC, 100);
  ok(t.length > 5 && t.every(x => x.age <= 1), `${t.length} trades, the oldest news ${Math.max(...t.map(x => x.age))} seasons old`);
  // the prices are the new act's base prices, the market having been reset: the sheet is not guessing at the old act's
  eq(M.knownPrices(s, calmC).damascus.wool.p, M.truePrice(s, calmC, 'damascus', 'wool'));
  ok(Object.values(before).every(x => Object.keys(x).length >= 0));
});

test('MER-98 (5) a trip that comes home inside the jump leaves its return paper, with hoped and why, on the first desk after the interlude, besides the interlude\'s line', () => {
  const c = risk(T, 0);
  let s = game(c, { length: 'acts' });
  s = play(s, c, 1);
  s = outfit(s, c, WOOL);
  s = play(s, c, 2);
  eq(s.phase, 'interlude');
  const page = view(s, c).interlude;
  eq([page.settled.length, page.settled[0].result], [1, 'home'], 'the interlude page still has its line');
  const money = s.money;
  const o = openSeason(s, c);
  eq(o.money, money, 'the paper moves no money: it came home at the jump');
  const paper = o.desk.find(p => p.kind === 'return');
  ok(paper, 'a return paper is on the first desk');
  eq(typeof paper.data.hoped, 'number');
  eq(typeof paper.data.why, 'string');
  ok(/^Mira came home from Hilltown\. The house (made|lost) \d+ coins\.$|^Mira came home from Hilltown\./.test(paper.data.headline), paper.data.headline);
  eq(paper.data.houseNet, page.settled[0].houseNet, 'the paper and the interlude line agree on what the house made');
  ok(paper.id !== null, 'numbered like any paper on the desk');
  const done = endSeason(answer(o, c), c);   // it can be answered, and the season can end
  ok(done.t > o.t);
  // a trip lost at the jump leaves no return paper
  const doomed = variant(risk(T, 0.95), x => { x.city.jump = { wholeLoss: 1, survivesWhole: 1 }; });
  let d = play(outfit(play(game(doomed, { length: 'acts' }), doomed, 1), doomed, WOOL), doomed, 2);
  if (d.phase === 'interlude') eq(openSeason(d, doomed).desk.some(p => p.kind === 'return'), false);
});

test('MER-98 (5) an agent who retires at the jump gets a return paper that asks nothing: no bonus, no "send out again"', () => {
  const c = variant(risk(T, 0), x => { x.city.jump = { retires: 1 }; });
  let s = play(outfit(play(game(c, { length: 'acts' }), c, 1), c, WOOL), c, 2);
  eq(view(s, c).interlude.agents.find(a => a.id === 'mira'), { id: 'mira', left: 'retired' });
  const paper = openSeason(s, c).desk.find(p => p.kind === 'return');
  ok(paper, 'the account is still left for the desk');
  eq([paper.data.entry, paper.data.ask, paper.data.choices], [null, null, []]);
  const o = openSeason(s, c);
  eq(paperChoices(o, c, o.desk.find(p => p.kind === 'return').id).map(x => x.id), ['ok']);
});

test('the act jump charges an expedition on the road the wage of its whole road, not of the seasons it had ridden (MER-51b)', () => {
  const run = wage => {
    const c = risk(variant(T, y => { y.agents.find(a => a.id === 'mira').wage = wage; }), 0);
    let s = game(c, { length: 'acts' });
    s = play(s, c, 1);
    s = outfit(s, c, WOOL);
    s.expeditions[0].out = 0;
    const road = R.wholeRoad(c, s.expeditions[0]);
    s = play(s, c, 2);
    return { money: s.money, road, line: view(s, c).interlude.settled[0] };
  };
  const free = run(0), paid = run(3);
  ok(free.road >= 4, `the road is ${free.road} seasons there and back, more than the one season ridden at the jump`);
  eq(free.money - paid.money, 3 * free.road, `at 3 a season the whole road of ${free.road} seasons costs ${3 * free.road}`);
  eq(free.line.houseNet - paid.line.houseNet, 3 * free.road, 'the interlude line counts the same wage');
});

test('the act jump: an expedition that left at the last season settles too, and each leg left is one roll of its risk (two legs here)', () => {
  const c = risk(T, 0.95);   // testport's road to Hilltown has two legs
  let lostCount = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let s = game(c, { length: 'acts', seed });
    s = play(s, c, 2);
    s = outfit(s, c, WOOL);
    s = endSeason(answer(s, c), c);
    eq(s.phase, 'interlude');
    const line = view(s, c).interlude.settled[0];
    if (line.result === 'lost') lostCount++;
  }
  // a careful agent halves 0.95, a whole loss is 0.4 of those: 0.19 a leg, and the route's two legs lose 34 in 100
  ok(lostCount >= 50 && lostCount <= 90, `two legs lose about 69 of 200: ${lostCount}`);
});

test('the act jump: loans fall due with interest for the years passed, and what cannot be paid costs good name', () => {
  const c = risk(T, 0);
  let s = game(c, { length: 'acts' });
  s.loans = [{ id: 'bank-1', from: 'bank', principal: 100, due: 5, rate: 0.1 }, { id: 'bank-2', from: 'bank', principal: 50, due: 20, rate: 0 }];
  s = play(s, c, 3);
  eq(s.loans.map(l => l.id), ['bank-2'], 'the loan due before the next act is paid, the later one stays');
  eq(view(s, c).interlude.loans, [{ id: 'bank-1', from: 'bank', owed: 120, short: 0 }], 'a hundred at 10 percent a year for two years');
  const broke = { ...game(c, { length: 'acts' }), loans: [{ id: 'l', from: 'bank', principal: 100000, due: 5, rate: 0 }] };
  const t = play(broke, c, 3);
  const control = play({ ...broke, loans: [] }, c, 3);
  eq([t.money, t.stock, t.rep.partners], [0, {}, control.rep.partners - 1], 'it sold the warehouse and still fell short');
  eq(view(t, c).interlude.loans[0].short > 99000, true);
});

test('the act jump: trust halves toward 0, an agent at -2 or lower leaves, and some retire', () => {
  const c = risk(T, 0);
  let s = game(c, { length: 'acts', house: 'rich' });
  s.agents.mira.trust = 3;
  s = play(s, c, 2);
  s.agents.tobin.trust = -2;   // set late: an agent at home with -2 at an opening leaves then, before any jump
  s = play(s, c, 1);
  eq([s.agents.tobin.hired, s.agents.tobin.where], [false, 'gone']);
  ok(s.agents.mira.trust === 1 || s.agents.mira.where === 'gone', `mira's trust 3 halves to 1: ${s.agents.mira.trust}`);
  eq(view(s, c).interlude.agents.find(a => a.id === 'tobin'), { id: 'tobin', left: 'trust' });
  let retired = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const t = play(game(c, { length: 'acts', seed }), c, 3);
    if (t.agents.mira.where === 'gone') retired++;
  }
  ok(retired > 5 && retired < 50, `${retired} of 200 retired at ${R.jumpChances(c).retires}`);
});

test('the act jump applies the between events of that gap in order and shows their paragraphs, and does not fire them by `at` in the three-act game', () => {
  const c = variant(risk(T, 0), y => {
    y.events.push({ id: 'between-a', at: 9, between: [1, 2], do: [{ flag: 'a', set: 1 }, { unlock: 'testport' }], interlude: 'Years passed in the north.' });
    y.events.push({ id: 'between-b', at: 5, between: [1, 2], do: [{ flag: 'b', set: 2 }, { flag: 'a', clear: true }], interlude: 'Then more years passed.' });
    y.events.push({ id: 'between-c', at: 5, between: [2, 3], do: [{ flag: 'c', set: 3 }], interlude: 'Not this gap.' });
    y.events.push({ id: 'between-d', at: 9, between: [2, 3], do: [{ flag: 'd', set: 4 }], interlude: 'A gap testport never reaches.' });  // a played season, and no jump will apply it
  });
  // season 9 is played in the acts calendar: the event at 9 must not fire there
  let s = game(c, { length: 'acts' });
  s = play(s, c, 3);
  eq(view(s, c).interlude.paragraphs.map(p => p.id), ['between-b', 'between-a'], 'in the order of their seasons');
  eq(view(s, c).interlude.paragraphs[0].text, 'Then more years passed.');
  eq([s.flags.b, s.flags.a, s.flags.c], [2, 1, undefined], 'b then a: a was cleared by b and then set by a, which comes later; the other gap\'s event did not run');
  s = openSeason(s, c);
  s = play(s, c, 1);                                      // season 9: no second firing by `at`
  eq([s.flags.d, s.seen['event:between-d']], [undefined, undefined], 'season 9 is played, and an event meant for a gap is not fired by it in the three-act game');
  // in the full game there is no gap, and the same event fires in its own season
  let f = game(c, { length: 'full' });
  f = play(f, c, 9);
  eq([idx(f, c), f.flags.a, f.seen['event:between-a'], f.flags.d], [9, 1, 1, 4], 'the full game fires them at their seasons');
  // cairo: act one to act two
  const cairoEvents = C.events.filter(e => e.between?.[0] === 1 && e.between?.[1] === 2).map(e => e.id);
  eq(cairoEvents, ['ibn-battuta-alexandria', 'aydhab-closed-1326', 'aydhab-open-again', 'sultan-pilgrimage-1332']);
});

test('the act jump in cairo: act one to act two applies seven-paragraph material in order and leaves the Aydhab road open again', () => {
  let s = newGame(calmC, { seed: 5, length: 'acts', house: 'spice' });
  s = play(s, calmC, 8);
  eq(s.phase, 'interlude');
  const p = view(s, calmC).interlude;
  eq([p.from, p.to, p.years], [1325, 1335, 9], 'winter 1325 to spring 1335');
  eq(p.paragraphs.map(x => x.id).filter(id => !/^worth-/.test(id)), ['ibn-battuta-alexandria', 'aydhab-closed-1326', 'sultan-pilgrimage-1332']);   // (the reset's worth line may follow them: MER-146)
  eq(s.flags['aydhab-shut'], undefined, 'shut in 1326, open again in 1330');
  ok(s.notebook.includes('person-ibn-battuta') && s.notebook.includes('person-al-nasir'));
  const next = openSeason(s, calmC);
  eq(M.truePrice(next, calmC, 'cairo', 'pepper'), 120, 'a level market at the base');
});

// ---- the ending

test('recall: city.json carries the chances, a schema checks them, and a decision changes the outcome', () => {
  const edit = recallBlock => variant(risk(T, 0), y => { y.city.recall = recallBlock; });
  const atEnd = c => {
    let s = game(c, { length: 'acts' });
    s = play(s, c, 2);
    s = outfit(s, c, WOOL);
    while (s.phase !== 'recall') s = step(s, c);
    return s;
  };
  const sure = edit({ reach: { start: 1, perSeason: 0, floor: 1 }, recalledKeeps: 0.5, recalledSurvives: 1, stayedSurvives: 0, byStop: {}, homeSurvives: 1 });
  let s = atEnd(sure);
  // the expedition sent in the last act is settled by the jump; send one at the very end instead
  s = { ...game(sure, { length: 'acts' }) };
  s = play(s, sure, 2); s = openSeason(play(s, sure, 1), sure);
  s = play(s, sure, 2);
  s = outfit(s, sure, WOOL);
  s = { ...s, phase: 'recall' };
  const x = s.expeditions[0];
  x.cargo = { wool: 9 };
  const called = recall(s, sure, { [x.id]: 'recall' });
  eq(called.phase, 'ended');
  eq(called.stock.wool, 4, 'recalled: word reached it, and part of the cargo (half of nine, rounded down) came home');
  eq(called.agents.mira.where, 'harbour');
  const stayed = recall(s, sure, { [x.id]: 'stay' });
  eq(stayed.agents.mira.where, 'dead', 'staying with a stayedSurvives of 0');
  const unreached = recall(s, edit({ reach: { start: 0, perSeason: 0, floor: 0 }, stayedSurvives: 1, homeSurvives: 1 }), { [x.id]: 'recall' });
  ok(unreached.stock.wool === undefined || unreached.stock.wool >= 9, 'word did not reach: it finished its road with the whole cargo');
  const byStop = edit({ stayedSurvives: 1, byStop: { hilltown: 0 }, reach: { start: 0, perSeason: 0, floor: 0 }, homeSurvives: 1 });
  eq(recall(s, byStop, { [x.id]: 'stay' }).agents.mira.where, 'dead', 'byStop overrides the general chance for the place the agent is in');
  const plague = edit({ homeSurvives: 0 });
  const t = recall({ ...game(plague, { length: 'acts' }), phase: 'recall' }, plague, {});
  eq(t.agents.mira.where, 'dead', 'an agent at home faces the plague');
  eq(t.log.at(-1).results.at(-1).text, 'Mira was in Harbour and died of the plague.');
  const lives = recall({ ...game(sure, { length: 'acts' }), phase: 'recall' }, sure, {});
  eq(lives.agents.mira.where, 'harbour');
  throws(() => recall(game(), calm, {}), /not at its end/);
});

test('recall: word reaches a far agent less often than a near one, and the draw is taken whatever was decided', () => {
  const c = variant(risk(T, 0), y => { y.city.recall = { reach: { start: 1, perSeason: 0.3, floor: 0 }, recalledSurvives: 1, recalledKeeps: 1, homeSurvives: 1 }; });
  const count = route => {
    let reached = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let s = { ...game(c, { length: 'acts', seed }), phase: 'recall' };
      s = outfit({ ...s, phase: 'desk' }, c, { ...WOOL, route, sell: route === 'harbour-hilltown' ? ['wool'] : [] });
      s = { ...s, phase: 'recall' };
      const r = recall(s, c, { x1: 'recall' });
      if (r.log.at(-1).results[0].how === 'recalled') reached++;
    }
    return reached;
  };
  const near = count('harbour-saltmarsh'), far = count('harbour-hilltown');
  ok(near > far + 40, `near ${near}, far ${far}`);
  const a = { ...game(c), phase: 'recall' };
  const withX = outfit({ ...a, phase: 'desk' }, c, WOOL); withX.phase = 'recall';
  const r1 = recall(withX, c, { x1: 'recall' }), r2 = recall(withX, c, { x1: 'stay' });
  eq(r1.rng, r2.rng, 'recalling or staying takes the same draws, so the rest of the game is the same');
});

test('the recall schema: every chance is a number from 0 to 1, an unknown key is refused, and a stop must exist', () => {
  const fine = variant(T, y => { y.city.recall = { reach: { start: 1 }, byStop: { hilltown: 0.2 } }; });
  validateContent(fine);
  for (const [what, block, re] of [
    ['a chance above 1', { recalledKeeps: 1.5 }, /recalledKeeps: needs a number from 0 to 1/],
    ['a key nobody reads', { recalled: 0.5 }, /unknown key "recalled"/],
    ['a stop that is not in the city', { byStop: { atlantis: 0.5 } }, /no stop "atlantis"/],
    ['a reach with a bad number', { reach: { start: -1 } }, /start: needs a number from 0 to 1/],
  ]) {
    const bad = variant(T, y => { y.city.recall = block; });
    throws(() => validateContent(bad), re);
    void what;
  }
  eq(R.recallChances(T).reach, { start: 0.9, perSeason: 0.2, floor: 0.1 }, 'testport sets its own');
  eq(R.recallChances(variant(C, y => { delete y.city.recall; })), R.DEFAULT_RECALL, 'a city with no block gets the defaults');
  eq(R.recallChances(C), { ...R.DEFAULT_RECALL, ...C.city.recall }, 'cairo reads its own block');
  eq(R.recallChances(variant(C, y => { y.city.recall.reach.start = 0.5; })).reach.start, 0.5, 'and changing it in city.json changes the chance');
});

// ---- city.json's jump block

test('jump: cairo has a recall block and a jump block, routes.js reads them, and a city with none gets the defaults', () => {
  ok(C.city.recall && C.city.jump, 'cairo carries both blocks');
  eq(R.jumpChances(C), { ...R.DEFAULT_JUMP, ...C.city.jump });
  eq(R.jumpChances(variant(C, y => { delete y.city.jump; })), R.DEFAULT_JUMP, 'no block, the defaults');
  eq(R.DEFAULT_JUMP, { retires: 0.1, wholeLoss: 0.4, survivesWhole: 0.75, partial: [0.25, 0.75] }, 'the numbers MER-41 shipped');
  eq(C.city.jump, R.DEFAULT_JUMP, 'cairo writes down the same numbers, so nothing the bots measure moves');
});

test('jump: retires in city.json decides who retires across the act jump', () => {
  const retired = retires => {
    const c = variant(risk(T, 0), y => { y.city.jump = { retires }; });
    const s = play(game(c, { length: 'acts', house: 'rich' }), c, 3);
    return ['mira', 'tobin'].filter(id => s.agents[id].where === 'gone').length;
  };
  eq(retired(1), 2, 'everyone at home retires');
  eq(retired(0), 0, 'nobody does');
});

test('jump: wholeLoss, survivesWhole and partial in city.json decide what a loss takes', () => {
  const base = c => outfit(game(c), c, { ...SALTED, cargo: { wool: 10 }, purse: 30 });
  const roll = (jump, seed) => {
    const c = variant(risk(T, 1), y => { y.city.jump = jump; });
    const s = base(c);
    s.rng = seed; s.expeditions[0].rode = { leg: 0, start: 1 };
    R.risk(s, c);
    return s;
  };
  let checked = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const whole = roll({ wholeLoss: 1, survivesWhole: 0 }, seed);
    if (whole.desk.at(-1)?.kind === 'lost') checked++;
    if (whole.desk.at(-1)?.kind === 'lost') eq([whole.expeditions.length, whole.desk.at(-1).data.whole, whole.desk.at(-1).data.survived, whole.agents.mira.where], [0, true, false, 'dead'], `seed ${seed}: always whole, nobody lives`);
    const half = roll({ wholeLoss: 0, partial: [0.5, 0.5] }, seed);
    if (half.desk.at(-1)?.kind === 'lost') eq([half.desk.at(-1).data.whole, half.expeditions[0]?.cargo.wool], [false, 5], `seed ${seed}: never whole, half of the wool`);
  }
  ok(checked > 20, `${checked} of 80 rolls at risk 0.95 were a loss to check`);
  for (const [bad, re] of [
    [{ retires: 2 }, /retires: needs a number from 0 to 1/],
    [{ partial: [0.8, 0.2] }, /needs \[least, most\]/],
    [{ partial: [0.5] }, /needs \[least, most\]/],
  ]) throws(() => validateContent(variant(T, y => { y.city.jump = bad; })), re);
});

// ---- price news

test('priceNews: false turns price letters off, the default is on, and testport says false', () => {
  eq(T.city.priceNews, false);
  eq(C.city.priceNews, undefined, 'cairo leaves the default');
  const letters = [{ id: 'any' }];
  const news = c => { let s = newGame(c, { seed: 7, length: 'full', house: c.city.id === 'cairo' ? 'spice' : 'plain' }); let n = 0; for (let i = 0; i < 5; i++) { s = step(s, c); n += s.desk.filter(p => p.kind === 'news').length; } return n; };
  eq(news({ ...T, letters }), 0, 'testport says false: none, even with correspondents');
  ok(news({ ...variant(T, y => { delete y.city.priceNews; }), letters }) > 0, 'default true: letters are sent');
  ok(news(C) > 0, 'cairo sends letters by default');
  eq(news(variant(C, y => { y.city.priceNews = false; })), 0, 'cairo with the switch off sends none');
  throws(() => validateContent(variant(T, y => { y.city.priceNews = 'no'; })), /priceNews: needs true or false/);
});

// ---- the small things the unit changed in other files

test('repairMarket keeps a negative glut down to -0.3 and no lower, and a positive one as it was', () => {
  const s = game();
  const sick = structuredClone(s);
  sick.market.harbour.wool.glut = -0.2;
  sick.market.harbour.salt.glut = -0.9;
  sick.market.saltmarsh.lamps.glut = 0.4;
  sick.market.saltmarsh.salt.glut = 'lots';
  const r = repair(sick, T);
  eq([r.market.harbour.wool.glut, r.market.harbour.salt.glut, r.market.saltmarsh.lamps.glut, r.market.saltmarsh.salt.glut], [-0.2, -0.3, 0.4, 0]);
});

test('gold is traded by the chest: the goods file says so, and the account says "chests"', () => {
  eq(C.goods.find(g => g.id === 'gold').unit, 'chest');
  eq(C.goods.filter(g => g.unit === 'chest').map(g => g.id), ['gold']);
  const s = cairo();
  s.stock.gold = 3;
  const out = outfit(s, calmC, { agent: 'yusuf', route: 'cairo-damascus', cargo: { gold: 2 }, purse: 0, contract: 'own', sell: ['gold'], buy: [] });
  const home = play(out, calmC, 3);
  const paper = home.desk.find(p => p.kind === 'return');
  ok(paper, 'the expedition came home');
  eq(paper.data.account[0].text, '2 chests of gold');
  ok(/^2 chests of gold in Damascus, for \d+ dinars$/.test(paper.data.account[1].text), paper.data.account[1].text);
});


// ---- MER-88: the return paper adds up; one function says when an expedition is home; "Sell the X now" is asked only of a trip that brought X

/** Seed 1324 on Cairo as the M4 play had it (first choice on every paper, the one-press expedition to Damascus in season two):
    the states at the opening of every season until the first return paper is on the desk, and the money step's before and after. */
function firstReturn1324() {
  let s = newGame(C, { seed: 1324, length: 'acts', house: 'spice' });
  const seen = [];
  let sent = null, before = null;
  const saved = steps.returns;
  steps.returns = (st, ...a) => { before = { money: st.money, stock: { ...st.stock }, x: structuredClone(st.expeditions.find(e => e.status === 'home')) }; const out = saved(st, ...a); before.after = st.money; return out; };
  try {
    for (let i = 0; i < 12; i++) {
      s = answer(s, C);
      if (!sent && s.t >= 1) { const plan = suggestPlan(s, C, 'damascus'); if (plan) { s = outfit(s, C, plan); sent = { t: s.t, plan, estimate: destinations(s, C, C.agents.find(a => a.id === plan.agent)).find(d => d.stop === 'damascus') }; } }
      seen.push(s);
      if (s.desk.some(p => p.kind === 'return')) break;
      s = step(s, C);
    }
  } finally { steps.returns = saved; }
  return { s, seen, sent, before };
}
const numberIn = text => Number(/(\d[\d,]*)/.exec(text)[1].replace(/,/g, ''));
const WORD_N = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

test('(MER-88) seed 1324\'s first return: the headline profit is the account\'s profit, the rows add up to it, and the money moved is the account\'s total', () => {
  const { s, before } = firstReturn1324();
  const paper = s.desk.find(p => p.kind === 'return'), d = paper.data;
  const headline = /The house (made|lost) ([\d,]+) dinars/.exec(d.headline);
  ok(headline, d.headline);
  const said = (headline[1] === 'made' ? 1 : -1) * numberIn(headline[2]);
  eq(said, d.houseNet, 'the headline says houseNet');
  const profit = d.account.at(-1);
  eq([profit.label, profit.amount, (profit.label === 'Loss' ? -1 : 1) * numberIn(profit.text)], [d.houseNet < 0 ? 'Loss' : 'Profit', d.houseNet, d.houseNet], 'the last row is the profit, and its words are the headline\'s number');
  const total = d.account.filter(r => r.amount !== undefined && !r.detail && r !== profit).reduce((n, r) => n + r.amount, 0);
  eq(total, d.houseNet, 'every row that is a sum adds up to the headline');
  // money on the desk: what the house held before the opening's returns step and after it. The goods that came home count at the price the paper values them at.
  const x = before.x, wage = d.account.find(r => /wage$/.test(r.label))?.amount ?? 0;
  eq(before.after - before.money, x.purse + wage, 'the money the returns step moved is what came home less the wage');
  const goods = d.account.find(r => r.label === 'Back home').amount - x.purse;
  eq(before.after - before.money + goods, d.houseNet + x.staked.house, 'and with the goods at the value the paper gives them it is the account\'s total plus the stake the house had already put out');
});
test('(MER-88) seed 1324\'s first return: the wage is for the seasons the route line says, and the tolls carry a number', () => {
  const { s } = firstReturn1324();
  const d = s.desk.find(p => p.kind === 'return').data;
  const seasons = /, (\w+) seasons?$/.exec(d.route);
  const wage = d.account.find(r => /wage$/.test(r.label));
  const paid = /for (\w+) seasons?/.exec(wage.text);
  ok(seasons && paid, `${d.route} | ${wage?.text}`);
  eq(WORD_N[paid[1]], WORD_N[seasons[1]], 'wage seasons equal the trip\'s seasons');
  eq(WORD_N[seasons[1]], d.trip.seasons);
  eq(-wage.amount, WORD_N[paid[1]] * C.agents.find(a => a.id === d.trip.agent).wage, 'and the amount is that many seasons of the agent\'s wage');
  const tolls = d.account.find(r => r.label === 'Tolls');
  ok(tolls && /^\d+ dinars paid on the road$/.test(tolls.text) && tolls.amount === -numberIn(tolls.text), `tolls: ${tolls?.text}`);
});
test('(MER-88) one function says when an expedition is home: the outfit\'s estimate, the view at every season of the road, and the opening the paper arrived in agree on seed 1324', () => {
  const { seen, sent, s } = firstReturn1324();
  const dest = sent.estimate;
  eq(dest.seasons, 3, 'the sheet says about three seasons');
  const arrived = seen.length - 1;
  for (let i = sent.t; i < arrived; i++) {
    const st = seen[i], x = st.expeditions[0];
    eq(view(st, C).homeBy[x.id].in, arrived - i, `at season ${i} of the trip`);
    eq(view(st, C).homeBy[x.id].season, M.writeSeason(C, arrived));
  }
  eq(arrived - sent.t, dest.seasons, 'and the paper arrived that many seasons after sending');
  ok(s.desk.some(p => p.kind === 'return'));
});
test('(MER-88) the same holds on a road that waits for its season: the estimate at sending and the view along the way are the season it came home', () => {
  // no letters: a question held to the agent's care adds seasons nothing can foretell (the sheet says "about"), so this case holds the road alone
  const calmC = variant(risk(C, 0), x => { x.letters = []; });
  let checked = 0;
  for (const [stop, seed] of [['jeddah', 1324], ['jeddah', 5], ['alexandria', 9], ['damascus', 7]]) {
    let s = newGame(calmC, { seed, length: 'full', house: 'spice' });
    let sent = null;
    const marks = [];
    for (let i = 0; i < 24 && !s.desk.some(p => p.kind === 'return'); i++) {
      s = answer(s, calmC);
      if (!sent && s.t >= 1) { const plan = suggestPlan(s, calmC, stop); if (plan) { const est = destinations(s, calmC, calmC.agents.find(a => a.id === plan.agent)).find(d => d.stop === stop); s = outfit(s, calmC, plan); sent = { t: s.t, est: est.seasons }; } }
      if (sent && s.expeditions[0]) marks.push([s.t, view(s, calmC).homeBy[s.expeditions[0].id].in]);
      if (s.desk.some(p => p.kind === 'return')) break;
      s = step(s, calmC);
      if (s.phase !== 'desk') break;
    }
    if (!sent || !s.desk.some(p => p.kind === 'return')) continue;
    checked++;
    eq(s.t - sent.t, sent.est, `${stop}/${seed}: the paper came ${s.t - sent.t} seasons after sending, the sheet said ${sent.est}`);
    for (const [t, n] of marks) eq(s.t - t, n, `${stop}/${seed}: at season ${t} the view said ${n}`);
  }
  ok(checked >= 3, `only ${checked} roads came home inside the search`);
});

/** Two loads of pepper go to Damascus with `purse` dinars and the buying list `buy`, calm roads; the return paper that comes home.
    MER-111b: the cases below need a trip that pays (they ask what the house does with goods that came home), and Damascus's pepper
    is 144 in the data now, not 164: two loads no longer cover the wage and the tolls once the proceeds are spent on sugar. So the trip
    runs on the same city with Damascus's pepper at the old 164, `dearC`. */
const dearC = variant(calmC, x => { x.stops.find(s => s.id === 'damascus').sells.pepper.base = 164; x.stops.find(s => s.id === 'cairo').sells.sugar.base = 80; x.stops.find(s => s.id === 'cairo').sells.silk.base = 520; });   // and, since MER-148, sugar at 80 and silk at 520 in Cairo (45 and 450 in the data): the goods that come home count at what Sell would pay, the broker's cut off and the price falling load by load, and at the data's prices the trips bought them dearer than the house could sell them
const tripOfPepper = ({ purse = 0, buy = [], sell = ['pepper'], stock = {} } = {}) => {
  const s = newGame(dearC, { seed: 7, length: 'full', house: 'spice' });
  Object.assign(s.stock, { pepper: 4, ...stock });
  let st = outfit(s, dearC, { agent: 'yusuf', route: 'cairo-damascus', cargo: { pepper: 2 }, purse, contract: 'own', sell, buy });
  for (let i = 0; i < 8 && !st.desk.some(p => p.kind === 'return'); i++) st = step(st, dearC);
  return { st, paper: st.desk.find(p => p.kind === 'return') };
};
test('(MER-88) "Sell the sugar now?" is asked of a trip that brought sugar home, and says sugar, not the pepper that went out', () => {
  const { st, paper } = tripOfPepper({ purse: 300, buy: ['sugar'] });
  eq([paper.data.entry, paper.data.ask.title, paper.data.trip.good], ['return-sell-sugar', 'Sell the sugar now?', 'pepper'], 'the paper still tells of the pepper trip');
  ok(st.stock.sugar >= 3 && /the sugar is in your store/.test(paper.data.ask.body), paper.data.ask.body);
});
test('(MER-88) a trip that sold everything it carried is not asked to sell pepper, though the store holds pepper and linen from elsewhere', () => {
  const { paper } = tripOfPepper({ stock: { linen: 6 } });
  ok(!/^return-sell-/.test(paper.data.entry ?? ''), `got ${paper.data.entry}`);
  ok(!paper.data.choices.some(c => c.id === 'sell'), 'no sell choice is offered');
  eq(paper.data.account.find(r => r.label === 'Back home').text.startsWith('nothing') || /dinars/.test(paper.data.account.find(r => r.label === 'Back home').text), true);
});
test('(MER-88) a trip that brought a good home with too little in store for the broker is not asked about it', () => {
  const { paper } = tripOfPepper({ purse: 300, buy: ['silk'], stock: { silk: 0 } });
  eq(paper.data.entry, 'return-sell-silk', 'one load of silk is what the broker takes, and one came home');
  const s = cairo();
  const facts = { outcome: 'profit', good: 'sugar', brought: true };
  eq(R.pickEntry({ ...s, stock: { sugar: 3 } }, calmC, 'return', facts)?.id, 'return-sell-sugar');
  ok(R.pickEntry({ ...s, stock: { sugar: 2 } }, calmC, 'return', facts)?.id !== 'return-sell-sugar', 'two in store is less than the three the broker takes');
  ok(R.pickEntry({ ...s, stock: { sugar: 9 } }, calmC, 'return', { ...facts, brought: false })?.id !== 'return-sell-sugar', 'nine in store, but the trip brought none');
});
test('(MER-88) a later effect set by a return paper\'s choice is named on the Accounts paper by the paper and the choice, in the words the player saw', () => {
  let { st, paper } = tripOfPepper({ purse: 300, buy: ['sugar'] });
  eq(paper.data.entry, 'return-sell-sugar');
  st = choose(st, calmC, paper.id, 'sell');
  eq(st.queue.filter(q => q.from === 'return-sell-sugar/sell').map(q => [q.from, q.viaCard, q.viaChoice]), [['return-sell-sugar/sell', 'Sell the sugar now?', 'Sell three loads to the broker']]);
  const find = q => q.desk.filter(p => p.kind === 'accounts').flatMap(p => p.items).find(i => i.from === 'return-sell-sugar/sell');
  for (let i = 0; i < 5 && !find(st); i++) st = step(st, calmC);
  const item = find(st);
  ok(item, 'the later effect fired onto the Accounts paper');
  eq([item.card, item.choice], ['Sell the sugar now?', 'Sell three loads to the broker'], 'it names the paper and the choice that set it');
  ok(/^From Sell the sugar now\?, "Sell three loads to the broker": /.test(item.text), item.text);
});

test('(MER-88) the sell entries of Cairo name the two things they need: the good came home, and enough of it is in store', () => {
  for (const e of C.returns.filter(e => e.id.startsWith('return-sell-'))) {
    eq(e.facts.brought, true, `${e.id}: brought`);
    eq(e.when, { stock: e.choices[0].requires.stock, gte: e.choices[0].requires.gte }, `${e.id}: the store holds what the broker takes`);
  }
});

// ---- whole games, scripted

/** Plays a game to its end with a scripted plan: answer everything, send whoever is free to each stop in
    turn when suggestPlan has a plan, recall everyone at the end. */
/** A plan for the final season: the first free agent, one load of a good the stop trades bought at home if the warehouse has none, the house's own contract. */
function lastPlan(s, c, stop) {
  const home = c.city.home;
  const agent = c.agents.find(a => s.agents[a.id].hired && s.agents[a.id].where === home && !s.expeditions.some(x => x.agent === a.id));
  const good = Object.keys(s.market[home] ?? {}).find(g => c.stops.find(x => x.id === stop)?.sells?.[g]);
  const hit = agent && good && R.routeFor(s, c, stop, agent);
  const plan = hit && { agent: agent.id, route: hit.route.id, cargo: { [good]: 1 }, purse: 0, contract: 'own', sell: [good], buy: [] };
  return plan && checkPlan(s, c, plan).ok ? plan : null;
}
function run(c, { seed, length, house, stops, last = [] }) {
  let s = newGame(c, { seed, length, house });
  let sent = 0, lastSent = false;
  while (s.phase !== 'recall') {
    if (s.phase === 'interlude') { s = openSeason(s, c); continue; }
    s = answer(s, c);
    for (const stop of stops) { const p = suggestPlan(s, c, stop); if (p) { s = outfit(s, c, p); sent++; } }
    // `last`: in the final season send one more, to the first of these stops the house can, so an expedition has just left when the game ends
    if (view(s, c).last) for (const stop of last) { const p = !lastSent && lastPlan(s, c, stop); if (p) { s = outfit(s, c, p); sent++; lastSent = true; } }
    s = endSeason(s, c);
  }
  const decisions = Object.fromEntries(s.expeditions.map(x => [x.id, 'recall']));
  return { s: recall(s, c, decisions), sent, lastSent };
}
const sound = s => {
  ok(Number.isInteger(s.money) && s.money >= 0, `money ${s.money}`);
  for (const [g, n] of Object.entries(s.stock)) ok(Number.isInteger(n) && n > 0, `stock ${g} ${n}`);
  eq(s.expeditions, []);
  for (const m of Object.values(s.market)) for (const e of Object.values(m)) ok(e.glut >= -0.3 && e.glut <= 0.6 && Number.isFinite(e.f), JSON.stringify(e));
};

test('a seeded testport game with a scripted plan runs to the end in both lengths, and is the same game twice', () => {
  for (const length of ['acts', 'full']) {
    // MER-139: seed 7 became 12. The first sheet is proposePlan's now and stakes most of the money, and the scripted answers (the first choice that holds, never
    // asking whether the house can pay) take the purse below 0 in seed 7's game and in 5 of the next 6.
    const a = run(T, { seed: 12, length, house: 'rich', stops: ['hilltown'] });
    const b = run(T, { seed: 12, length, house: 'rich', stops: ['hilltown'] });
    eq(a.s.phase, 'ended');
    sound(a.s);
    eq(JSON.stringify(a.s), JSON.stringify(b.s), `${length}: a second run is the same game`);
    ok(a.sent >= 2, `${length}: sent ${a.sent}`);
    if (length === 'full') ok(a.s.log.some(e => e.kind === 'return'), 'something came home');
    else ok(a.s.log.find(e => e.kind === 'jump').settled.length > 0, 'the jump settled an expedition');
    ok(a.s.log.some(e => e.kind === 'recall'), 'the ending is in the log');
    eq(a.s.log.some(e => e.kind === 'jump'), length === 'acts');
  }
  ok(JSON.stringify(run(T, { seed: 14, length: 'full', house: 'rich', stops: ['hilltown'] }).s) !== JSON.stringify(run(T, { seed: 12, length: 'full', house: 'rich', stops: ['hilltown'] }).s));
});

test('a seeded cairo three-act game with a scripted plan runs to the end in Node, jumps twice, and ends with the recall', () => {
  // an expedition is sent in the final season, so it is on the road when the game ends whatever the cards drew
  // MER-78: seed 10 became 13. The draw's one-favour and no-two-of-a-kind rules deal other cards, so no agent was home to face the plague in seed 10's game.
  // MER-88: seed 15 became 13 (the wage now counts the season an agent leaves in, which moves the money every later card is drawn against).
  // MER-79: seed 13 became 15 for the same reason: four new trade cards change the pool, so no agent was home to face the plague in seed 13's game.
  // MER-128: seed 13 became 15. A card whose dates end this season gets an extra slot, so the second season deals one more card and every later draw moves; no agent was home to face the plague in seed 13's game.
  // MER-139: seed 16 became 17 for the same reason as MER-79 and MER-128: the first sheet's plan moves every later draw, and no agent was home to face the plague in seed 16's game.
  // MER-155: seed 17 became 20. The 43 cards of MER-152 change the pool, so no agent was home to face the plague in seed 17's game (18 and 19 fail the same way).
  // MER-157: seed 20 became 21. The new road leaf changes which of the 81 new cards are dealt, so no agent was home to face the plague in seed 20's game.
  const plan = { seed: 21, length: 'acts', house: 'spice', stops: ['damascus', 'alexandria', 'venice'], last: ['damascus', 'alexandria', 'venice'] };
  const a = run(C, plan);
  const b = run(C, plan);
  ok(a.lastSent || a.s.log.find(e => e.kind === 'recall').results.some(r => r.expedition), 'an agent was free to send in the final season, or one was already out');
  eq(a.s.phase, 'ended');
  sound(a.s);
  eq(JSON.stringify(a.s), JSON.stringify(b.s), 'a second run is the same game');
  eq(a.s.log.filter(e => e.kind === 'jump').map(e => [e.from, e.to]), [[7, 44], [51, 87]]);
  ok(a.sent >= 6, `sent ${a.sent}`);
  ok(a.s.log.filter(e => e.kind === 'return').length >= 3, 'expeditions came home');
  const end = a.s.log.find(e => e.kind === 'recall');
  ok(end.results.some(r => r.expedition), 'an expedition was still on the road and the ending says what became of it');
  ok(end.results.some(r => r.how === 'home'), 'and an agent at home faced the plague');
  eq(new Set(end.results.map(r => r.agent)).size, end.results.length, 'no agent is rolled for twice');
  eq(end.results.every(r => typeof r.text === 'string' && r.text.length > 0), true);
});

test('MER-139 (4) the Years pass page and Open the house show the same worth: the home price is written when the markets reset, not at the click', () => {
  // the play's A: worth rose 400 on Open the house with 100 loads of copper in the warehouse (copper 26 on the page, 30 once the desk opened)
  let s = cairo({ house: 'cloth', length: 'acts' });
  s.stock.copper = 100;
  for (let i = 0; i < 60 && s.phase !== 'interlude'; i++) s = endSeason(answer(s, calmC), calmC);
  eq(s.phase, 'interlude', 'the first act ended');
  const worth = st => netWealth(st, calmC).stock;
  const home = calmC.city.home;
  eq(s.known[home].copper, { p: M.truePrice(s, calmC, home, 'copper'), at: seasonIndex(s, calmC) }, 'home\'s price is the reset one, this season');
  const before = worth(s), opened = openSeason(s, calmC);
  eq(worth(opened), before, 'worth is the same on the first page of the new act');
});

// ---- MER-78: what a return and a loss ask (returns.json, DESIGN 2.1 rules 3 and 4). data.js loads returns.json since MER-81;
// the cases still put the file into the content by hand, so each can add or remove entries.
const RET = JSON.parse(await fs.readFile(new URL('../data/testport/returns.json', import.meta.url), 'utf8'));
const withReturns = (c, extra = []) => variant(c, y => { y.returns = [...structuredClone(RET), ...structuredClone(extra)]; });
const entry = (id, paper, facts, over = {}) => ({ id, paper, ...(facts ? { facts } : {}), title: 'T', body: 'B', choices: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], note: 'n', sources: [{ src: 'testport-fiction' }], ...over });
const homeWith = (c, plan = WOOL) => {
  let s = outfit(game(c), c, plan);
  for (let i = 0; i < 12 && !s.desk.some(p => p.kind === 'return'); i++) s = step(s, c);
  return s;
};

test('returns.json of both cities is valid content, and a bad entry is refused in words', () => {
  validateContent(withReturns(T), {});
  const cairoRet = JSON.parse(readFileSyncOf('cairo'));
  validateContent(variant(C, y => { y.returns = cairoRet; }), {});
  const bad = e => { try { validateContent(withReturns(T, [e]), {}); } catch (err) { return err.problems.map(p => p.message).join(' | '); } return null; };
  ok(/no fact "by"/.test(bad(entry('x', 'return', { by: ['galley'] }))), 'a return has no vessel fact');
  ok(/no fact "outcome"/.test(bad(entry('x', 'loss', { outcome: ['profit'] }))), 'a loss has no outcome fact');
  ok(/needs one of profit, loss, even/.test(bad(entry('x', 'return', { outcome: ['lucky'] }))));
  ok(/no stop "nowhere"/.test(bad(entry('x', 'return', { to: ['nowhere'] }))));
  ok(/needs a number/.test(bad(entry('x', 'return', { seasons: { gte: 'three' } }))));
  ok(/used twice/.test(bad(entry('return-bonus', 'return'))));
  ok(/needs at least 1 item/.test(bad(entry('x', 'return', null, { choices: [] }))));
});
function readFileSyncOf(city) { return fsSync.readFileSync(new URL(`../data/${city}/returns.json`, import.meta.url), 'utf8'); }

test('a return paper carries the trip in data (route, to, good, seasons, orders) and a choices list from returns.json by its facts', () => {
  const c = withReturns(calm), s = homeWith(c), p = s.desk.find(q => q.kind === 'return'), d = p.data;
  eq([d.trip.route, d.trip.to, d.trip.good, d.trip.agent, d.trip.expedition], ['harbour-hilltown', 'hilltown', 'wool', 'mira', p.expedition]);
  eq(d.trip.seasons, idx(s, c) - 0, 'the seasons are the ones between the sending (season 0) and the opening that brought it home');
  eq(d.trip.orders, [], 'no order took effect');
  eq(d.entry, d.outcome === 'profit' ? 'return-bonus' : 'return-out-again', `by the outcome, ${d.outcome}`);
  eq(d.choices.map(x => x.id), d.outcome === 'profit' ? ['bonus', 'none'] : ['again', 'rest']);
  ok(d.choices.every(x => !/[{}]/.test(x.label)) && /Mira/.test(JSON.stringify(d.choices)), 'the agent\'s name is in the words, no braces are left');
  ok(/Mira is home from Hilltown after/.test(d.ask.body), d.ask.body);
  eq(d.choices[0].now.length > 0, true, 'the entry\'s own effects ride on the choice');
});
test('a return paper of a city with no returns.json has an empty choices list and no entry, and still plays', () => {
  const s = homeWith(variant(calm, c => { c.returns = []; })), d = s.desk.find(q => q.kind === 'return').data;
  eq([d.entry, d.choices, d.ask], [null, [], null]);
});
test('returns.json: the entry that names the most facts wins, and an entry whose fact does not fit is shut out', () => {
  const s = game(withReturns(calm)), pick = (c, facts, paper = 'return') => R.pickEntry(s, c, paper, facts)?.id;
  const base = { outcome: 'profit', agent: 'mira', to: 'hilltown', good: 'wool', seasons: 4, orders: false, contract: 'own', lost: false };
  const c = withReturns(calm, [
    entry('mira-profit', 'return', { outcome: ['profit'], agent: ['mira'] }),
    entry('far-profit', 'return', { outcome: ['profit'], seasons: { gte: 6 } }),
    entry('saltmarsh', 'return', { outcome: ['profit'], to: ['saltmarsh'] }),
    entry('never', 'return', { outcome: ['profit'], agent: ['mira'], good: ['wool'] }, { weight: 0 }),
    entry('shut', 'return', { outcome: ['profit'], agent: ['mira'], good: ['wool'], orders: false }, { when: { flag: 'no-such-flag' } }),
  ]);
  eq(pick(c, base), 'mira-profit', 'two facts beat one (return-bonus), and the entries of weight 0 or a failing `when` are out');
  eq(pick(c, { ...base, agent: 'tobin' }), 'return-bonus', 'another agent: back to the one-fact entry');
  eq(pick(c, { ...base, seasons: 6, agent: 'tobin' }), 'far-profit', 'a range of seasons fits at its edge');
  eq(pick(c, { ...base, seasons: 5, agent: 'tobin' }), 'return-bonus', 'and not below it');
  eq(pick(c, { ...base, to: 'saltmarsh', agent: 'tobin' }), 'saltmarsh', 'a stop fits by name');
  eq(pick(c, { ...base, outcome: 'loss' }), 'return-out-again', 'a loss: only the entry that names no fact fits');
  eq(R.pickEntry(s, withReturns(calm), 'loss', { whole: false, survived: true })?.id, 'loss-survivor');
  eq(R.pickEntry(s, { ...calm, returns: [] }, 'return', base), null, 'no entry, no choices');
});
test('a loss paper carries the trip and a choices list likewise: a lost agent and a safe one are asked different things', () => {
  const c = withReturns(risk(T, 1));
  const lose = (jump, seed) => {
    const x = variant(c, y => { y.city.jump = jump; });
    const s = outfit(game(x), x, { ...SALTED, purse: 30 });
    s.rng = seed; s.expeditions[0].rode = { leg: 0, start: 1 };
    R.risk(s, x);
    return s;
  };
  let seen = 0;
  for (let seed = 1; seed <= 60 && seen < 2; seed++) {
    const dead = lose({ wholeLoss: 1, survivesWhole: 0 }, seed), paper = dead.desk.find(p => p.kind === 'lost');
    if (paper) {
      seen++;
      eq([paper.data.entry, paper.data.choices.map(x => x.id)], ['loss-lost-agent', ['family', 'nothing']]);
      eq([paper.data.trip.agent, paper.data.trip.to, paper.data.trip.good, paper.data.trip.expedition], ['mira', 'hilltown', 'wool', paper.expedition]);
      ok(/Mira did not come back/.test(paper.data.ask.title) && /lost on the road to Hilltown/.test(paper.data.ask.body), JSON.stringify(paper.data.ask));
    }
  }
  ok(seen === 2, 'two whole losses turned up');
  let safe = 0;
  for (let seed = 1; seed <= 60 && !safe; seed++) {
    const s = lose({ wholeLoss: 0, partial: [0.5, 0.5] }, seed), paper = s.desk.find(p => p.kind === 'lost');
    if (paper) { safe++; eq([paper.data.entry, paper.data.choices.map(x => x.id)], ['loss-survivor', ['forgive', 'blame']]); }
  }
  ok(safe, 'a partial loss turned up');
});

// ---- MER-82: a loss paper names what struck, and the robbers entry is only for robbers
const cairoRet = JSON.parse(await fs.readFile(new URL('../data/cairo/returns.json', import.meta.url), 'utf8'));
test('causeOf: a vessel lost is the sea, the river or the desert; a part of a load taken on a road or the river is robbers; at sea it is the sea', () => {
  const by = (b, whole) => R.causeOf({ by: b }, { whole });
  eq(['galley', 'dhow'].flatMap(b => [by(b, true), by(b, false)]), ['sea', 'sea', 'sea', 'sea']);
  eq([by('nileboat', true), by('caravan', true), by('mules', true)], ['river', 'desert', 'desert']);
  eq([by('nileboat', false), by('caravan', false), by('mules', false)], ['robbers', 'robbers', 'robbers']);
});
test('a loss paper carries its cause, from the leg that struck, on the desk', () => {
  const c = risk(T, 1);
  const lose = (jump, seed) => {
    const x = variant(c, y => { y.city.jump = jump; });
    const s = outfit(game(x), x, { ...SALTED, purse: 30 });
    s.rng = seed; s.expeditions[0].rode = { leg: 0, start: 1 };
    R.risk(s, x);
    return [s.desk.find(p => p.kind === 'lost')];
  };
  let seen = 0;
  for (const [jump, want] of [[{ wholeLoss: 1, survivesWhole: 0 }, 'whole'], [{ wholeLoss: 0, partial: [0.5, 0.5] }, 'part']]) {
    for (let seed = 1; seed <= 60; seed++) {
      const [paper] = lose(jump, seed);
      if (!paper) continue;
      seen++;
      const by = paper.data.route && T.routes.find(r => r.id === paper.data.route).legs[0].by;
      eq(paper.data.cause, R.causeOf({ by }, { whole: want === 'whole' }), `${want} loss on ${by}`);
      break;
    }
  }
  eq(seen, 2, 'a whole and a part loss turned up');
});
test('(MER-146, 9) a loss paper names its event and carries the id of the final picture that shows it, and no id where there is none', () => {
  const manifest = JSON.parse(fsSync.readFileSync(new URL('../assets/art/manifest.json', import.meta.url), 'utf8')).assets;
  const still = id => manifest.find(a => a.id === id);
  eq(Object.keys(R.LOSS_EVENTS).sort(), ['desert', 'river', 'robbers', 'sea'], 'one entry for each cause causeOf gives');
  for (const [cause, ev] of Object.entries(R.LOSS_EVENTS)) {
    ok(ev.event && ev.words, `${cause} has its event and its words`);
    if (ev.picture !== null) ok(still(ev.picture)?.final === true, `${cause}: "${ev.picture}" is in the manifest and final`);
  }
  eq([R.LOSS_EVENTS.sea.picture, R.LOSS_EVENTS.desert.picture], ['storm-sea', 'sandstorm'], 'the storm and the sandstorm are the two finals');
  // played: a whole loss on a mule road is the desert's, a part is robbers'
  const c = risk(T, 1);
  const lose = (jump, seed) => {
    const x = variant(c, y => { y.city.jump = jump; });
    const s = outfit(game(x), x, { ...SALTED, purse: 30 });
    s.rng = seed; s.expeditions[0].rode = { leg: 0, start: 1 };
    R.risk(s, x);
    return s.desk.find(p => p.kind === 'lost');
  };
  const whole = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(sd => lose({ wholeLoss: 1, survivesWhole: 0 }, sd)).find(Boolean);
  const part = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(sd => lose({ wholeLoss: 0, partial: [0.5, 0.5] }, sd)).find(Boolean);
  ok(whole && part, 'both a whole and a part loss turned up');
  eq([whole.data.cause, whole.data.event, whole.data.picture], ['desert', 'sandstorm', 'sandstorm']);
  eq([part.data.cause, part.data.event, part.data.picture], ['robbers', 'robbers', null]);
  ok(/sandstorm/i.test(whole.data.eventWords), whole.data.eventWords);
});
test('loss-robbers fires only for robbers: a part lost at sea, or a whole vessel, takes another entry', () => {
  const cc = variant(T, y => { y.returns = structuredClone(cairoRet); });
  const pick = facts => R.pickEntry(game(cc), cc, 'loss', facts)?.id;
  eq(pick({ by: 'caravan', cause: 'robbers', whole: false, survived: true }), 'loss-robbers');
  eq(pick({ by: 'galley', cause: 'sea', whole: false, survived: true }), 'loss-survivor', 'a part lost at sea is not robbers');
  eq(pick({ by: 'caravan', cause: 'desert', whole: true, survived: false }), 'loss-desert-gone');
});

// ---- MER-146 (M4e play problem 3): a sale made between papers is seen by the papers after it

test('(MER-146, 3) a sale on the Years pass page, and one between papers, leaves no paper saying the goods are in the warehouse', () => {
  const c = risk(T, 0);
  let s = game(c, { length: 'acts' });
  s = play(s, c, 1);
  s = outfit(s, c, { ...WOOL, sell: [], buy: [] });   // the wool goes out and comes home unsold, with the years passing in between
  s = play(s, c, 2);
  eq(s.phase, 'interlude');
  const claim = p => p.data.goodsBack.wool ?? 0;
  const first = s.desk.find(p => p.kind === 'return');
  ok(claim(first) > 0 && s.stock.wool >= claim(first), `the paper claims ${claim(first)} loads of wool, which are in the warehouse`);
  const price = M.truePrice(s, c, 'harbour', 'wool');
  // sold on the Years pass page: every load
  const sold = openSeason(sellHome(s, c, 'wool', s.stock.wool), c);
  const after = sold.desk.find(p => p.kind === 'return');
  eq([after.data.goodsBack, after.data.cargoValue], [{}, 0], 'nothing is in the warehouse, so the paper says nothing is');
  // sold part: the paper keeps what is left, at today's price
  const part = openSeason(sellHome(s, c, 'wool', s.stock.wool - 3), c);
  const left = part.desk.find(p => p.kind === 'return');
  eq([left.data.goodsBack, left.data.cargoValue], [{ wool: 3 }, sellHomeQuote(part, c, 'wool', 3).got], 'three loads are left and valued at what Sell would pay for them now (MER-148)');
  // sold between papers, with the return open on the desk: the open paper is fitted too
  const open = openSeason(s, c);
  const there = open.desk.find(p => p.kind === 'return');
  eq(claim(there), claim(first), 'before the sale the paper claims the wool');
  const between = sellHome(open, c, 'wool', open.stock.wool);
  eq(between.desk.find(p => p.kind === 'return').data.goodsBack, {}, 'sold with the paper open, it stops claiming the wool');
  // and a trip sent from the warehouse takes its goods off the open paper as well
  const sent = outfit(open, c, { ...WOOL, agent: 'mira', cargo: { wool: Math.min(5, open.stock.wool) }, sell: [], buy: [] });
  ok(claim(sent.desk.find(p => p.kind === 'return')) <= sent.stock.wool, 'a paper never claims more than the warehouse holds');
  ok(price > 0);
});

test('(MER-146, 3) the first Cairo paper after the Years pass asks no broker question about goods that were sold on it', () => {
  // the first seeded game of this house whose Years pass page holds a broker's offer for goods that came home
  let hit = null;
  for (let seed = 1; seed <= 25 && !hit; seed++) {
    let s = newGame(calmC, { seed, length: 'acts', house: 'spice' });
    for (let g = 0; g < 40 && !['recall', 'ended'].includes(s.phase); g++) {
      if (s.phase === 'interlude') {
        const p = s.desk.find(q => q.kind === 'return' && Object.keys(q.data.goodsBack ?? {}).length && /^return-sell-/.test(q.data.entry ?? ''));
        if (p) hit = { s, p };
        break;
      }
      s = answer(s, calmC);
      const v = view(s, calmC).venture;
      if (v) { try { s = outfit(s, calmC, v.plan); } catch { /* the draft did not fit */ } }
      s = endSeason(s, calmC);
    }
  }
  ok(hit, 'a seeded game reaches the Years pass with a broker offer for goods that came home');
  const good = Object.keys(hit.p.data.goodsBack)[0], entry = hit.p.data.entry;
  const sold = openSeason(sellHome(hit.s, calmC, good, hit.s.stock[good]), calmC);
  const paper = sold.desk.find(p => p.kind === 'return' && p.expedition === hit.p.expedition);
  ok(paper.data.entry !== entry, `the ${entry} offer is not drawn for goods that are gone`);
  ok(!/in your store/.test(paper.data.ask?.body ?? ''), 'no "in your store" for goods that are not');
  for (const ch of paperChoices(sold, calmC, paper.id)) ok(!/stock/.test(JSON.stringify(ch.requires ?? {})) || holds(ch.requires, sold, calmC), `choice "${ch.id}" is open and does not ask for loads the house sold`);
});

// ---- MER-146 (M4e play problem 4): every return account's inside rows add up

test('(MER-146, 4) in every return paper of seeded games the inside rows add to the money that came home, and the sums add to the profit', () => {
  let papers = 0, inGoods = 0, jumped = 0;
  for (const [house, seeds] of [['spice', 8], ['cloth', 4]]) for (let seed = 1; seed <= seeds; seed++) {
    let s = newGame(C, { seed, length: 'acts', house });
    for (let g = 0; g < 40 && !['recall', 'ended'].includes(s.phase); g++) {
      if (s.phase === 'interlude') { s = openSeason(s, C); continue; }
      for (const p of s.desk.filter(q => q.kind === 'return')) {
        const d = p.data, rows = d.account, detail = rows.filter(r => r.detail && Number.isFinite(r.amount));
        eq(d.purse + detail.reduce((n, r) => n + r.amount, 0), d.moneyBack, `seed ${seed} ${house}: the rows inside (${rows.map(r => `${r.label} ${r.amount ?? ''}`).join(', ')}) leave ${d.moneyBack}, with ${d.purse} sent to spend`);
        eq(rows.filter(r => !r.detail && Number.isFinite(r.amount) && r.label !== 'Profit' && r.label !== 'Loss').reduce((n, r) => n + r.amount, 0), d.houseNet, `seed ${seed} ${house}: the sums are the profit`);
        papers++; if (rows.some(r => r.label === 'Paid in goods')) inGoods++; if (p.data.account.some(r => r.label === 'Tolls' && /, of /.test(r.text))) jumped++;
      }
      s = answer(s, C);
      const v = view(s, C).venture;
      if (v) { try { s = outfit(s, C, v.plan); } catch { /* the draft did not fit */ } }
      s = endSeason(s, C);
    }
  }
  ok(papers >= 30, `${papers} return papers were checked`);
  ok(inGoods >= 3 && jumped >= 1, `${inGoods} accounts had a toll paid in goods, ${jumped} of them part money and part goods`);
});

// ---- MER-146 (M4e play problem 7): the jump's reset is a line on the Years pass page

test('(MER-146, 7) the years pass moves what the warehouse is worth and the Years pass page and the log say by how much', () => {
  let s = newGame(calmC, { seed: 7, length: 'acts', house: 'spice' });
  s.stock = { pepper: 10 };
  while (s.phase !== 'interlude') s = step(s, calmC);
  const line = s.log.find(e => e.kind === 'worth' && e.cause === 'reset');
  ok(line, 'a reset line is in the log');
  const jump = s.log.find(e => e.kind === 'jump');
  eq(line.at, jump.to, 'it belongs to the first season of the new act');
  const para = view(s, calmC).interlude.paragraphs.find(p => p.id === 'worth-warehouse');
  ok(para && /^In the years that passed the goods in the warehouse (rose|fell) in price: [+\u2212]\d+\.$/.test(para.text), para?.text);
  eq(para.text, line.text, 'the page and the ledger line say the same words');
  const price = M.truePrice(s, calmC, 'cairo', 'pepper'), shown = s.known.cairo.pepper.p;
  eq(shown, price, 'the price the house sees on the page is the reset price');
});

// ---- MER-148 (M4f play problem 9): the wage words say the seasons paid, and why, and read the same for the same road

test('(MER-148, 9) the wage words give the seasons paid against the seasons away, and the reason, in plain terms', () => {
  const yusuf = calmC.agents.find(a => a.id === 'yusuf'), ali = calmC.agents.find(a => a.id === 'ali');
  eq(R.wageWords(calmC, yusuf, 4, { away: 5, past: true }), '8 dinars a season for four of the five seasons Yusuf was away: the house does not pay for the season Yusuf set out', 'the M4f play\'s case, on the paper');
  eq(R.wageWords(calmC, yusuf, 4, { away: 5 }), '8 dinars a season for four of the five seasons Yusuf is away: the house does not pay for the season Yusuf sets out', 'on the sheet, before he goes');
  eq(R.wageWords(calmC, ali, 6, { away: 8, past: true }), '9 dinars a season for six of the eight seasons Ali was away: the house does not pay for the season Ali set out, or for the one season the trip waited');
  eq(R.wageWords(calmC, ali, 5, { away: 9 }), '9 dinars a season for five of the nine seasons Ali is away: the house does not pay for the season Ali sets out, or for the three seasons the trip waits');
  eq(R.wageWords(calmC, yusuf, 5, { away: 5 }), '8 dinars a season for five seasons', 'a wage for every season away needs no reason');
  eq(R.wageWords(calmC, yusuf, 5, { away: null }), '8 dinars a season for five seasons');
  eq(R.wageWords(calmC, yusuf, 3, { away: 3, prepaid: true }), '8 dinars a season for three seasons, paid before the trip');
  ok(!/not counting/.test(R.wageWords(calmC, yusuf, 4, { away: 5 })), 'the old words, "not counting the seasons the trip waited or was sent in", are gone');
});

test('(MER-148, 9) the same agent\'s wage for the same road reads the same on the sheet and on the paper, and never disagrees with the trip\'s length', () => {
  let roads = 0, noted = 0;
  const route = c => c.routes.map(r => r.id);
  for (const agent of ['yusuf', 'ali']) for (const id of route(calmC)) {
    const s0 = newGame(calmC, { seed: 3, length: 'acts', house: 'spice' });
    const plan = R.proposePlan(s0, calmC, agent, id, { check: false });
    if (!plan || plan.why) continue;
    const est = R.estimate(s0, calmC, plan);
    let s;
    try { s = outfit(s0, calmC, plan); } catch { continue; }
    let paper = null;
    for (let i = 0; i < 30 && !paper && !['recall', 'ended'].includes(s.phase); i++) { s = step(s, calmC); paper = s.desk.find(p => p.kind === 'return'); }
    if (!paper) continue;
    roads++;
    const row = paper.data.account.find(r => /wage/.test(r.label)), long = /, (.+) seasons?$/.exec(paper.data.route)[1];
    eq(-row.amount, est.wage, `${agent} on ${id}: the sheet's wage and the paper's are the same sum`);
    // the paper's words agree with its own heading: a wage for fewer seasons says how many seasons the trip was away, and it is the heading's number
    if (/ of the /.test(row.text)) { noted++; ok(row.text.includes(` of the ${long} seasons `), `${agent} on ${id}: "${row.text}" under a trip of ${long} seasons`); ok(/the house does not pay for the season \w+ set out/.test(row.text), row.text); }
    else ok(row.text.endsWith(` for ${long} seasons`), `${agent} on ${id}: "${row.text}" under a trip of ${long} seasons`);
    // and when the trip ran as the sheet said, the two strings are one
    const sameLength = (['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(long) + 1 || Number(long)) === est.seasons;
    if (sameLength && !/ of the /.test(est.wageWords)) eq(row.text, est.wageWords, `${agent} on ${id}: the sheet and the paper read the same`);
  }
  ok(roads >= 20, `${roads} roads came home`);
  ok(noted >= 1, `${noted} of them were paid for fewer seasons than they were away`);
  // two houses, two seeds, one agent and one road: the same words
  const words = seed => R.estimate(newGame(calmC, { seed, length: 'acts', house: 'spice' }), calmC, R.proposePlan(newGame(calmC, { seed, length: 'acts', house: 'spice' }), calmC, 'yusuf', 'cairo-venice', { check: false })).wageWords;
  eq(words(1), words(9), 'Yusuf to Venice reads the same in two games');
});

done();
