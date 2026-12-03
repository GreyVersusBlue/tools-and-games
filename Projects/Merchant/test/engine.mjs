// Engine units (ARCHITECTURE 7.1): node test/engine.mjs, from Projects/Merchant/.
// Plain Node, no browser, no clock. The game it plays is the invented city in data/testport/.
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, eq, ok, throws, done } from './lib.mjs';
import { loadContent } from '../js/data.js';
import * as rng from '../js/engine/rng.js';
import * as cal from '../js/engine/calendar.js';
import { freshState, addPaper } from '../js/engine/state.js';
import { apply } from '../js/engine/effects.js';
import { holds, roadStops, isFar, aheadStops, thereStops } from '../js/engine/conditions.js';
import { steps } from '../js/engine/turn.js';
import { playGame, BOTS, roadLeaves, namedCards, inYears, yearsOf } from '../tools/bots.mjs';
import { validateContent } from '../js/engine/content.js';
import { repair } from '../js/save.js';
import { newGame, openSeason, choose, canEndSeason, endSeason, recall, view, paperChoices, outfit } from '../js/engine/index.js';

const content = await loadContent('testport', { fs });
const fresh = (over = {}) => freshState(content, { seed: 1, length: 'acts', house: 'rich', ...over });
const game = (over = {}) => newGame(content, { seed: 7, length: 'acts', house: 'plain', ...over });
const variant = edit => { const c = structuredClone(content); edit(c); return c; };
const answer = (s, c, i = 0) => { for (const p of s.desk) if (p.state === 'open') s = choose(s, c, p.id, paperChoices(s, c, p.id)[i].id); return s; };

// ---- rng
test('rng: the first ten draws of seed 1324 are pinned', () => {
  const s = { rng: 1324 };
  eq(Array.from({ length: 10 }, () => rng.next(s)), [
    0.12039321381598711, 0.6755068902857602, 0.5701429201290011, 0.6081436912063509, 0.4051177480723709,
    0.8395986075047404, 0.17617343529127538, 0.33910694625228643, 0.21992967906408012, 0.7951265242882073,
  ]);
});
test('rng: the same seed gives the same draws and state.rng is an integer', () => {
  const a = { rng: 99 }, b = { rng: 99 };
  eq([rng.next(a), rng.next(a)], [rng.next(b), rng.next(b)]);
  ok(Number.isInteger(a.rng) && a.rng >= 0 && a.rng < 2 ** 32);
});
test('rng: int covers both ends and nothing outside', () => {
  const s = { rng: 5 }, seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(rng.int(s, 3, 6));
  eq([...seen].sort(), [3, 4, 5, 6]);
});
test('rng: pick takes one draw and throws on an empty list', () => {
  const s = { rng: 5 }, t = { rng: 5 };
  rng.pick(s, ['a', 'b', 'c']); rng.next(t);
  eq(s.rng, t.rng);
  throws(() => rng.pick(s, []), /empty/);
});
test('rng: weighted never picks a zero weight and follows the weights', () => {
  const s = { rng: 11 }, n = { a: 0, b: 0 };
  for (let i = 0; i < 2000; i++) n[rng.weighted(s, [{ id: 'a', w: 1 }, { id: 'z', w: 0 }, { id: 'b', w: 3 }], x => x.w).id === 'b' ? 'b' : 'a']++;
  ok(n.b > n.a * 2 && n.b < n.a * 4, `a ${n.a}, b ${n.b}`);
  throws(() => rng.weighted(s, [{ weight: 0 }]), /weight/);
});
test('rng: chance(0) is never and chance(1) is always', () => {
  const s = { rng: 3 };
  for (let i = 0; i < 100; i++) { ok(!rng.chance(s, 0)); ok(rng.chance(s, 1)); }
});
test('rng: normal takes two draws and is centred', () => {
  const s = { rng: 8 }, t = { rng: 8 };
  rng.normal(s); rng.next(t); rng.next(t);
  eq(s.rng, t.rng);
  let sum = 0; for (let i = 0; i < 4000; i++) sum += rng.normal(s);
  ok(Math.abs(sum / 4000) < 0.06, `mean ${sum / 4000}`);
});

// ---- calendar
const C = content.calendar;
test('calendar: the acts length plays 6 seasons in two acts of 3', () => {
  eq(cal.playedSeasons(C, 'acts'), [0, 1, 2, 8, 9, 10]);
});
test('calendar: the full length plays 11 seasons with no gap', () => {
  eq(cal.playedSeasons(C, 'full'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
test('calendar: every season of the acts calendar is in the full calendar (one rule)', () => {
  const full = new Set(cal.playedSeasons(C, 'full'));
  for (const i of cal.playedSeasons(C, 'acts')) ok(full.has(i), `season ${i}`);
});
test('calendar: season names and years come from the base', () => {
  eq([0, 1, 2, 3, 4, 10].map(cal.seasonName), ['spring', 'summer', 'autumn', 'winter', 'spring', 'autumn']);
  eq([0, 3, 4, 10].map(i => cal.year(C, i)), [1200, 1200, 1201, 1202]);
});
test('calendar: seasonIndex reads the played list, not t (a gap shows)', () => {
  const s = fresh();
  eq([0, 1, 2, 3, 4].map(t => cal.seasonIndex({ ...s, t }, content)), [0, 1, 2, 8, 9]);
  eq(cal.seasonIndex({ ...s, length: 'full', t: 3 }, content), 3);
});
test('calendar: actOf for both lengths, and a gap season belongs to the next act', () => {
  const s = fresh();
  eq([0, 2, 3, 5].map(t => cal.actOf({ ...s, t }, content)), [1, 1, 2, 2]);
  eq([0, 2, 3, 5, 8, 10].map(t => cal.actOf({ ...s, length: 'full', t }, content)), [1, 1, 2, 2, 2, 2]);
});
test('calendar: isLastSeason is true only on the final played season of that length', () => {
  const s = fresh();
  eq([4, 5].map(t => cal.isLastSeason({ ...s, t }, content)), [false, true]);
  eq([5, 10].map(t => cal.isLastSeason({ ...s, length: 'full', t }, content)), [false, true]);
});
test('calendar: a length the calendar lacks throws', () => {
  throws(() => cal.playedSeasons(C, 'weeks'), /length/);
});

// ---- state
test('state: freshState has every field of ARCHITECTURE 3 with the right type', () => {
  const s = fresh();
  const want = { v: 'number', city: 'string', length: 'string', house: 'string', seed: 'number', rng: 'number', t: 'number', phase: 'string', money: 'number' };
  for (const [k, t] of Object.entries(want)) eq(typeof s[k], t, k);
  for (const k of ['loans', 'expeditions', 'post', 'desk', 'done', 'queue', 'notebook', 'log']) ok(Array.isArray(s[k]), k);
  for (const k of ['stock', 'market', 'known', 'agents', 'rep', 'flags', 'seen']) ok(s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]), k);
  eq(s.score, null);
  eq(s.phase, 'desk');
  eq(Object.keys(s).sort(), ['agents', 'city', 'desk', 'done', 'expeditions', 'flags', 'house', 'known', 'length', 'loans', 'log', 'market',
    'money', 'notebook', 'notebookRead', 'phase', 'post', 'queue', 'rep', 'rng', 'score', 'seed', 'seen', 'stock', 't', 'v']);
});
test('state: the house sets money, stock, hired agents and reputation; the market starts level', () => {
  const s = fresh();
  eq([s.money, s.stock, s.rep.partners], [900, { wool: 10, salt: 6 }, 1]);
  eq([s.agents.mira.hired, s.agents.tobin.hired, fresh({ house: 'plain' }).agents.tobin.hired], [true, true, false]);
  eq(s.market.saltmarsh.lamps, { f: 1, glut: 0 });
  eq(s.rng, 1);
});
test('state: a bad seed, house or length throws', () => {
  throws(() => fresh({ seed: 1.5 }), /seed/);
  throws(() => fresh({ house: 'nobody' }), /house/);
  throws(() => fresh({ length: 'weeks' }), /length/);
});

// ---- effects: one named case each
const fx = (eff, ctx, s = game()) => { const t = structuredClone(s); apply(t, content, eff, ctx); return t; };
test('effect money: adds and takes dinars, whole numbers only', () => {
  eq(fx({ money: 30 }).money, 530);
  eq(fx({ money: -30 }).money, 470);
  throws(() => fx({ money: 1.5 }), /whole/);
});
test('effect stock: adds loads, removes them, never below zero', () => {
  eq(fx({ stock: 'salt', by: 3 }).stock, { wool: 10, salt: 3 });
  eq(fx({ stock: 'wool', by: -4 }).stock.wool, 6);
  eq(fx({ stock: 'wool', by: -40 }).stock, {});
  throws(() => fx({ stock: 'gold', by: 1 }), /good/);
});
test('effect rep: moves a group and clamps to -3..3', () => {
  eq(fx({ rep: 'court', by: 2 }).rep.court, 2);
  eq(fx({ rep: 'court', by: 9 }).rep.court, 3);
  eq(fx({ rep: 'court', by: -9 }).rep.court, -3);
  throws(() => fx({ rep: 'moon', by: 1 }), /group/);
});
test('effect trust: moves an agent by id or by $agent and clamps', () => {
  eq(fx({ trust: 'mira', by: 2 }).agents.mira.trust, 2);
  eq(fx({ trust: '$agent', by: -1 }, { agent: 'mira' }).agents.mira.trust, -1);
  eq(fx({ trust: 'mira', by: 9 }).agents.mira.trust, 3);
  throws(() => fx({ trust: '$agent', by: 1 }), /agent/);
});
test('effect memory: records what the house did, with the season index', () => {
  eq(fx({ memory: 'mira', kind: 'unfair' }).agents.mira.memory, [{ at: 0, kind: 'unfair' }]);
});
test('effect flag: sets a value, "now" stores the season index, clear removes it', () => {
  eq(fx({ flag: 'a', set: 5 }).flags, { a: 5 });
  eq(fx({ flag: 'b', set: 'now' }, undefined, { ...game(), t: 3 }).flags, { b: 8 });
  eq(fx({ flag: 'a', clear: true }, undefined, { ...game(), flags: { a: 1 } }).flags, {});
  throws(() => fx({ flag: 'a' }), /set or clear/);
});
test('effect price: multiplies a true price factor', () => {
  eq(fx({ price: 'harbour', good: 'wool', by: 0.75 }).market.harbour.wool.f, 0.75);
  throws(() => fx({ price: 'harbour', good: 'lamps', by: 2 }), /does not trade/);
  throws(() => fx({ price: 'nowhere', good: 'wool', by: 2 }), /stop/);
});
test('effect loan: adds the principal, a due season and the loan record', () => {
  const s = fx({ loan: { from: 'nell', principal: 100, in: 4, rate: 0.1 } });
  eq(s.money, 600);
  eq(s.loans, [{ id: 'nell-1', from: 'nell', principal: 100, due: 4, rate: 0.1 }]);
  throws(() => fx({ loan: { from: 'nell', principal: 100 } }), /needs/);
});
test('effect hire and dismiss: switch an agent', () => {
  eq(fx({ hire: 'tobin' }).agents.tobin.hired, true);
  eq(fx({ dismiss: 'mira' }).agents.mira.hired, false);
  throws(() => fx({ hire: 'ghost' }), /agent/);
});
test('effect hire (MER-82, Matteo): an agent whose own home is elsewhere, hired, is at the house\'s home and can be sent from there', () => {
  const far = structuredClone(game());
  far.agents.tobin = { ...far.agents.tobin, hired: false, where: 'saltmarsh' };   // Matteo's case: a home that is not the house's
  const t = structuredClone(far); apply(t, content, { hire: 'tobin' });
  eq([t.agents.tobin.hired, t.agents.tobin.where], [true, content.city.home]);
  apply(t, content, { outfit: 'tobin', contract: 'own' });                       // would throw "is not free to be sent out"
  const road = structuredClone(far); road.agents.tobin.where = 'road'; road.expeditions.push({ id: 'x1', agent: 'tobin' });
  apply(road, content, { hire: 'tobin' });
  eq(road.agents.tobin.where, 'road', 'an agent on the road is not moved');
  const dead = structuredClone(far); dead.agents.tobin.where = 'dead';
  apply(dead, content, { hire: 'tobin' });
  eq(dead.agents.tobin.where, 'dead', 'the dead stay where they are');
  const gone = structuredClone(far); gone.agents.tobin.where = 'gone';
  throws(() => apply(gone, content, { hire: 'tobin' }), /cannot be hired again/);
});
test('effect card: only inside a later effect, and only a card that exists', () => {
  throws(() => fx({ card: 'wool-due' }), /later/);
  throws(() => fx({ card: 'nope' }, { later: true }), /card/);
  eq(fx({ card: 'wool-due' }, { later: true }).desk[0].ref, 'wool-due');
});
test('effect unlock: adds a notebook entry once', () => {
  eq(fx({ unlock: 'x' }, undefined, fx({ unlock: 'x' })).notebook.filter(e => e === 'x').length, 1);
});
test('effect order: only for a letter from an expedition on the road', () => {
  throws(() => fx({ order: { go: 'home' } }), /expedition/);
  const s = { ...game(), expeditions: [{ id: 'x1', orders: [] }] };
  eq(fx({ order: { go: 'home' } }, { expedition: 'x1' }, s).expeditions[0].orders, [{ go: 'home' }]);
});
test('effect: an unknown key, a stray argument or two heads all throw', () => {
  throws(() => fx({ gold: 5 }), /exactly one/);
  throws(() => fx({ money: 5, bonus: 1 }), /unknown key/);
  throws(() => fx({ money: 5, rep: 'court' }), /exactly one|unknown key/);
});

// ---- conditions: one named case each
const cond = (c, s = game()) => holds(c, s, content);
test('condition season: matches the name of the season index', () => {
  eq([cond({ season: ['spring'] }), cond({ season: ['winter', 'autumn'] })], [true, false]);
});
test('condition year: inclusive range from the calendar base', () => {
  eq([cond({ year: [1200, 1200] }), cond({ year: [1201, 1210] })], [true, false]);
});
test('condition act: the act of the played season', () => {
  eq([cond({ act: 1 }), cond({ act: 2 }), cond({ act: 2 }, { ...game(), t: 3 })], [true, false, true]);
});
test('condition flag: set, not, and gte on a number', () => {
  const s = { ...game(), flags: { a: 5, b: 'x' } };
  eq([cond({ flag: 'a' }, s), cond({ flag: 'z' }, s), cond({ flag: 'z', not: true }, s), cond({ flag: 'a', not: true }, s)], [true, false, true, false]);
  eq([cond({ flag: 'a', gte: 5 }, s), cond({ flag: 'a', gte: 6 }, s), cond({ flag: 'b', gte: 1 }, s)], [true, false, false]);
});
test('condition rep: gte and lte on a group', () => {
  const s = { ...game(), rep: { partners: 2, agents: 0, court: -1, foreign: 0 } };
  eq([cond({ rep: 'partners', gte: 2 }, s), cond({ rep: 'partners', gte: 3 }, s), cond({ rep: 'court', lte: -1 }, s), cond({ rep: 'court', gte: 0 }, s)], [true, false, true, false]);
});
test('condition money: gte and lte', () => {
  eq([cond({ money: { gte: 500 } }), cond({ money: { gte: 501 } }), cond({ money: { lte: 500 } })], [true, false, true]);
  throws(() => cond({ money: 5 }), /gte/);
});
test('condition agent: hired and where', () => {
  eq([cond({ agent: 'mira', hired: true }), cond({ agent: 'tobin', hired: true }), cond({ agent: 'mira', where: 'harbour' }), cond({ agent: 'mira', where: 'road' })], [true, false, true, false]);
});
test('condition out: counts expeditions on the road', () => {
  const s = { ...game(), expeditions: [{}, {}] };
  eq([cond({ out: { gte: 2 } }, s), cond({ out: { gte: 3 } }, s), cond({ out: { gte: 1 } })], [true, false, false]);
});
// MER-157: `{ road: [stop ids] }` holds while an expedition of the house is out on a route that goes to one of the stops.
const onRoad = (...routes) => ({ ...game(), expeditions: routes.map((route, i) => ({ id: `x${i}`, agent: 'mira', route, status: 'riding' })) });
test('condition road: holds for an expedition out on a route that goes to the stop', () => {
  eq([cond({ road: ['hilltown'] }, onRoad('harbour-hilltown')), cond({ road: ['saltmarsh', 'hilltown'] }, onRoad('harbour-hilltown'))], [true, true]);
});
test('condition road: does not hold for another road, for no trip, or for an expedition already home', () => {
  eq([cond({ road: ['hilltown'] }, onRoad('harbour-saltmarsh')), cond({ road: ['hilltown'] }),
    cond({ road: ['hilltown'] }, { ...onRoad('harbour-hilltown'), expeditions: [{ id: 'x0', agent: 'mira', route: 'harbour-hilltown', status: 'home' }] })], [false, false, false]);
});
test('condition road: the home city is never a road, and an unknown route is on none', () => {
  eq([cond({ road: ['harbour'] }, onRoad('harbour-hilltown')), cond({ road: ['hilltown'] }, onRoad('no-such-route'))], [false, false]);
});
test('condition road: two trips out, either one is enough', () => {
  const s = onRoad('harbour-saltmarsh', 'harbour-hilltown');
  eq([cond({ road: ['hilltown'] }, s), cond({ road: ['saltmarsh'] }, s), cond({ all: [{ road: ['hilltown'] }, { road: ['saltmarsh'] }] }, s)], [true, true, true]);
});
test('condition road: a bad value is an error, not a condition that never holds', () => {
  for (const road of ['hilltown', [], [3], {}]) throws(() => cond({ road }, onRoad('harbour-hilltown')), /road/);
});
test('condition length: the chosen length', () => {
  eq([cond({ length: 'acts' }), cond({ length: 'full' })], [true, false]);
});
test('condition all and any: combine, and an empty all holds', () => {
  eq([cond({ all: [{ act: 1 }, { length: 'acts' }] }), cond({ all: [{ act: 1 }, { length: 'full' }] }), cond({ any: [{ act: 2 }, { length: 'acts' }] }), cond({ any: [] }), cond({ all: [] })], [true, false, true, false, true]);
});
test('condition notebook: an entry unlocked (used by ARCHITECTURE 6.3)', () => {
  eq([cond({ notebook: 'harbour-town' }), cond({ notebook: 'harbour-town' }, { ...game(), notebook: ['harbour-town'] })], [false, true]);
});
test('condition leaves check their value types and throw on a wrong one', () => {
  const wrong = [
    [{ season: 'spring' }, /season.*list of season names/], [{ season: ['spring', 'moon'] }, /season.*list of season names/], [{ season: [] }, /season/],
    [{ year: 1200 }, /year.*pair of numbers/], [{ year: ['1200', '1201'] }, /year/], [{ year: [1200] }, /year/],
    [{ act: '1' }, /act.*whole number/], [{ act: 1.5 }, /act/], [{ act: [1] }, /act/],
    [{ length: 5 }, /length.*name/], [{ notebook: 7 }, /notebook/], [{ flag: 7 }, /flag/], [{ flag: 'a', gte: '5' }, /gte.*number/], [{ flag: 'a', not: 'yes' }, /not.*true or false/],
    [{ rep: 'court', gte: '1' }, /gte/], [{ agent: 'mira', hired: 'yes' }, /hired/], [{ agent: 'mira', where: 5 }, /where/],
    [{ money: { gte: '5' } }, /gte.*number/], [{ out: { lte: [1] } }, /lte.*number/],
  ];
  for (const [c, re] of wrong) throws(() => cond(c), re);
  eq([cond({ season: ['spring', 'summer'] }), cond({ year: [1200, 1200] }), cond({ act: 1 })], [true, true, true], 'the right types still hold');
});
test('condition: no condition holds, and an unknown key or leaf throws', () => {
  ok(cond(undefined));
  throws(() => cond({ moon: 1 }), /needs exactly one/);
  throws(() => cond({ flag: 'a', maybe: true }), /unknown key/);
  throws(() => cond({ all: [{ moon: 1 }] }), /needs exactly one/);
});

// ---- turn
test('turn: a new game puts the house\'s opening papers on the desk, numbered, open', () => {
  const s = game();
  eq(s.desk.map(p => [p.id, p.ref, p.state]), [['p0-0', 'welcome-note', 'open'], ['p0-1', 'wool-offer', 'open']]);
  eq(game({ house: 'rich' }).desk.map(p => p.ref), ['welcome-note', 'salt-dispute']);
  eq([s.t, s.phase], [0, 'desk']);
});
test('turn: no function changes the state it is given', () => {
  const s = game(), before = JSON.stringify(s);
  const t = choose(s, content, 'p0-0', 'begin'); endSeason(answer(s, content), content); openSeason({ ...s, desk: [], phase: 'interlude' }, content);
  eq(JSON.stringify(s), before);
  ok(t !== s);
  paperChoices(s, content, 'p0-1'); view(s, content); canEndSeason(s);
  eq(JSON.stringify(s), before, 'paperChoices, view and canEndSeason leave the state alone');
});
test('turn: recall changes neither the state it is given nor the content', () => {
  let s = game();
  while (s.phase !== 'recall') s = s.phase === 'interlude' ? openSeason(s, content) : endSeason(answer(s, content), content);
  const before = JSON.stringify(s), cBefore = JSON.stringify(content);
  const ended = recall(s, content, {});
  eq(JSON.stringify(s), before, 'recall mutated its input');
  ok(ended !== s && ended.phase === 'ended' && s.phase === 'recall');
  eq(JSON.stringify(content), cBefore);
});
test('turn: newGame changes neither the content nor a second game made from it', () => {
  const before = JSON.stringify(content);
  const a = game(); a.desk[0].state = 'done'; a.flags.x = 1;
  eq(JSON.stringify(content), before, 'newGame mutated the content');
  eq(game().desk[0].state, 'open');
  eq(game().flags, {});
});
test('turn: choose records a trip card\'s title and label filled, as view().cards shows them (MER-109)', () => {
  const c = variant(x => {
    x.cards.push({ id: 'ready-news', group: 'orders', kind: 'trade', from: { name: 'Nell the broker', role: 'Testport', seal: null },
      title: '{agent} is ready', body: '{agent} could take {good} to {to}.', when: { trip: { agent: 'mira', is: 'ready' } }, weight: 1,
      choices: [{ id: 'hold', label: 'Keep {agent} to {to}', now: [], later: [{ in: 1, do: [] }] }],
      note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }] });
  });
  let s = game(); s.stock.wool = 5;
  addPaper(s, { id: 'p0-9', kind: 'card', ref: 'ready-news' });
  const p = s.desk[s.desk.length - 1], seen = view(s, c).cards[p.id];
  ok(seen && !/[{}]/.test(seen.title + seen.choices.hold.label), `the page shows the card filled: ${JSON.stringify(seen)}`);
  const after = choose(s, c, p.id, 'hold');
  const item = after.queue.find(q => q.from === 'ready-news/hold');
  eq([item.viaCard, item.viaChoice], [seen.title, seen.choices.hold.label], 'the record holds the words the player saw');
  ok(!/[{}]/.test(item.viaCard + item.viaChoice), 'no raw slot in the record');
});
test('turn: choose applies now-effects, queues later-effects with at, unlocks and logs', () => {
  const s = choose(game(), content, 'p0-1', 'buy');
  eq([s.money, s.stock.wool], [460, 14]);
  eq(s.queue, [{ at: 2, do: [], card: 'wool-due', from: 'wool-offer/buy', viaCard: 'Four loads of wool', viaChoice: 'Buy the wool', paper: 'card' }], 'the item names the card and the choice that set it, in the words the player saw (MER-88)');
  // MER-61: the opening writes one `trust` entry (the agents' trust, for the season's change to reputation).
  eq(s.log.filter(e => e.kind !== 'trust'), [{ at: 0, kind: 'card', ref: 'wool-offer', choice: 'buy' }]);
  eq(s.desk[1].state, 'done');
  const w = choose(game(), content, 'p0-0', 'begin');
  eq([w.notebook, w.queue[0].at], [['testport', 'harbour-town'], 1]);
});
test('turn: choose refuses a choice whose requires fails, a repeat answer and a wrong id', () => {
  const poor = { ...game(), money: 10 };
  throws(() => choose(poor, content, 'p0-1', 'buy'), /not available/);
  const s = choose(game(), content, 'p0-0', 'begin');
  throws(() => choose(s, content, 'p0-0', 'begin'), /already answered/);
  throws(() => choose(game(), content, 'p0-0', 'nope'), /no choice/);
  throws(() => choose(game(), content, 'p9-9', 'begin'), /no paper/);
});
test('turn: canEndSeason is false until every paper is answered', () => {
  const s = game();
  eq(canEndSeason(s), { ok: false, reason: '2 papers still need an answer.' });
  const one = choose(s, content, 'p0-0', 'begin');
  eq(canEndSeason(one).reason, 'One paper still needs an answer.');
  eq(canEndSeason(answer(s, content)), { ok: true, reason: null });
  throws(() => endSeason(s, content), /still need/);
});
test('turn: endSeason advances t and opens the next season with cards drawn by weight', () => {
  const s = endSeason(answer(game(), content), content);
  eq([s.t, s.phase, view(s, content).season], [1, 'desk', 'summer']);
  eq(s.desk.filter(p => p.kind === 'card').map(p => p.ref), ['lamp-order'], 'the second season holds the one card secondSeason asks for, drawn by weight');
  eq(s.desk.filter(p => p.kind !== 'card').map(p => p.kind), ['accounts'], 'and one folded Accounts paper for the opening cards\' later effects (MER-41)');
});
// MER-128: gold-price-falls was drawn in 0.8 percent of games because "Mali's king is in Cairo" is dated to the one season, the
// second, whose one slot a trip card or another card took. A card whose dates end this season gets one more slot, dealt first.
const dated = (id, when) => ({ id, group: `dated-${id}`, kind: 'world', from: { name: 'A traveller', role: 'Port' }, title: id, body: 'A test card.', when, weight: 1, repeat: false,
  choices: [{ id: 'ok', label: 'Fine', now: [] }], note: id, sources: [{ src: 'test-src', at: id }] });
const withCard = card => variant(c => { c.cards.push(card); });
const secondSeason = (c, seed) => endSeason(answer(newGame(c, { seed, length: 'acts', house: 'plain' }), c), c);
const refsOf = s => s.desk.filter(p => p.kind === 'card').map(p => p.ref);
test('(MER-128) a card dated to the second season alone is on the desk of every game, beside the one card secondSeason asks for', () => {
  const once = withCard(dated('once-in-summer', { all: [{ year: [1200, 1200] }, { season: ['summer'] }] }));
  for (let seed = 1; seed <= 40; seed++) {
    const refs = refsOf(secondSeason(once, seed));
    ok(refs.includes('once-in-summer'), `seed ${seed}: dealt in its only season: ${refs}`);
    eq(refs.length, 2, `seed ${seed}: and the season's own card is still dealt`);
  }
});
test('(MER-128) a card whose dates come round again, or that has none, gets no extra slot', () => {
  // summer returns at season 9 of a three-act game; "year 1200 to 1300" holds in every season after
  const again = withCard(dated('every-summer', { season: ['summer'] })), long = withCard(dated('this-century', { year: [1200, 1300] }));
  eq(Math.max(...[1, 2, 3, 4, 5, 6, 7, 8].map(seed => refsOf(secondSeason(again, seed)).length)), 1, 'the second season keeps its one card');
  eq(Math.max(...[1, 2, 3, 4, 5, 6, 7, 8].map(seed => refsOf(secondSeason(long, seed)).length)), 1, 'a long span is not closing');
});
test('(MER-128) the extra slot obeys the pool rules: a card with no choice open is not dealt', () => {
  const shut = withCard({ ...dated('shut', { all: [{ year: [1200, 1200] }, { season: ['summer'] }] }), choices: [{ id: 'pay', label: 'Pay', requires: { money: { gte: 99999 } }, now: [] }] });
  for (let seed = 1; seed <= 12; seed++) ok(!refsOf(secondSeason(shut, seed)).includes('shut'), `seed ${seed}: a card nobody can answer is not reserved a slot`);
});
test('turn: a later effect fires on its season and not before', () => {
  let s = choose(game(), content, 'p0-1', 'buy');   // wool-due at season 2
  s = answer(choose(s, content, 'p0-0', 'later'), content); // 'later' costs 5 now, returns 5 at season 1
  const m0 = s.money;
  s = endSeason(s, content);                        // season 1 opens: the 5 came back, wool-due has not
  eq(s.money, m0 + 5);
  ok(!s.desk.some(p => p.ref === 'wool-due'));
  eq(s.queue.length, 1);
  s = endSeason(answer(s, content), content);       // season 2 opens
  ok(s.queue.every(q => q.card !== 'wool-due'), 'wool-due has fired');
});
test('turn: a follow-up card is placed first and counts against the card total', () => {
  let s = answer(choose(game(), content, 'p0-1', 'buy'), content, 0);
  s = answer(endSeason(s, content), content);
  s = endSeason(s, content);
  eq(s.desk[0].ref, 'wool-due');
  eq(s.flags['from:wool-due'], 'wool-offer/buy');
  eq(s.desk.map(p => p.ref), ['wool-due', 'salt-order', 'court-summons'], 'the follow-up first, then two drawn cards to the target of 3');
});
test('turn: the desk is never over 5 papers however many follow-ups are due', () => {
  const c = variant(x => {
    x.cards.push(...Array.from({ length: 8 }, (_, i) => ({ id: `f${i}`, group: 'followups', title: 't', body: 'b', choices: [{ id: 'ok', label: 'ok', now: [{ money: 1 }], later: [{ in: 1, do: [{ money: 1 }] }] }] })));
  });
  let s = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  s.queue = Array.from({ length: 8 }, (_, i) => ({ at: 1, do: [], card: `f${i}`, from: 'x/y' }));
  s = endSeason(answer(s, c), c);
  eq(s.desk.length, 5);
  eq(s.queue.filter(q => q.card?.startsWith('f')).length, 4, 'four follow-ups fit and the other four wait: the fifth place is kept for the Accounts paper of the money that moved (MER-134; it used to go to a fifth card and the paper was dropped)');
  eq(s.desk.filter(p => p.kind === 'accounts').length, 1, 'and the Accounts paper is on the desk');
  const t = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  t.queue = Array.from({ length: 3 }, (_, i) => ({ at: 1, do: [], card: `f${i}`, from: 'x/y' }));
  eq(endSeason(answer(t, c), c).desk.filter(p => p.kind === 'card').length, 3, 'three follow-ups; the Accounts paper is a fourth paper, not a card');
});
test('turn: drawing never repeats a card within 6 seasons or two of one group', () => {
  let s = game({ length: 'full', seed: 3 });
  const drawn = [];
  while (s.phase === 'desk') {
    const groups = s.desk.filter(p => p.kind === 'card').map(p => content.cards.find(c => c.id === p.ref).group);
    eq(new Set(groups).size, groups.length, `season ${s.t} repeats a group`);
    for (const p of s.desk) if (p.kind === 'card') drawn.push([s.t, p.ref]);
    s = endSeason(answer(s, content), content);
  }
  for (const [t, ref] of drawn) ok(!drawn.some(([t2, r2]) => r2 === ref && t2 > t && t2 - t < 6), `${ref} at ${t}`);
});
test('turn: a card with repeat false is drawn once, and a card with weight 0 never', () => {
  const c = variant(x => { x.cards.find(k => k.id === 'salt-dispute').repeat = false; });
  let s = newGame(c, { seed: 4, length: 'full', house: 'plain' });
  const refs = [];
  while (s.phase === 'desk') { refs.push(...s.desk.map(p => p.ref)); s = endSeason(answer(s, c), c); }
  ok(refs.filter(r => r === 'salt-dispute').length <= 1);
  eq(refs.filter(r => r === 'welcome-note').length, 1);
});
test('turn: an event fires on its season index, applies its effects and puts a notice on the desk', () => {
  let s = game({ length: 'full' });
  for (let t = 0; t < 10; t++) s = endSeason(answer(s, content), content);
  eq(s.flags['fair-closed'], 10);
  eq(s.desk.find(p => p.kind === 'notice').ref, 'fair-closes');
  eq(paperChoices(s, content, s.desk.find(p => p.kind === 'notice').id)[0].id, 'ok');
  s = answer(s, content);
  eq(s.desk.every(p => p.state === 'done'), true);
});
test('turn: season order is pinned (ARCHITECTURE 4.1), with the jump between advance and end', () => {
  const calls = [], saved = { ...steps };
  for (const k of Object.keys(steps)) steps[k] = (...a) => { calls.push(k); return saved[k](...a); };
  try {
    let s = game(); calls.length = 0;
    s = endSeason(answer(s, content), content);
    eq(calls, ['move', 'risk', 'tolls', 'drift', 'fireDue', 'settle', 'advance', 'end', 'agents', 'returns', 'letters', 'news', 'events', 'drawCards']);
    s = endSeason(answer(s, content), content); calls.length = 0;
    s = endSeason(answer(s, content), content);                 // season index 2 to 8: a gap
    eq(calls, ['move', 'risk', 'tolls', 'drift', 'fireDue', 'settle', 'advance', 'jump', 'end']);
    eq(s.phase, 'interlude');
  } finally { Object.assign(steps, saved); }
});
test('turn: a gap between acts goes to the interlude and openSeason opens the next act', () => {
  let s = game();
  for (let t = 0; t < 3; t++) s = endSeason(answer(s, content), content);
  eq([s.phase, s.t, s.desk.map(p => p.kind)], ['interlude', 3, ['accounts']], 'the Accounts paper of the last season waits on the desk through the interlude');
  throws(() => choose(s, content, 'p3-0', 'begin'), /nothing to answer/);
  s = openSeason(s, content);
  eq([s.phase, view(s, content).season, view(s, content).year, view(s, content).act], ['desk', 'spring', 1202, 2]);
  throws(() => openSeason(s, content), /already open/);
});
test('turn: the full length has no interlude and plays all 11 seasons', () => {
  let s = game({ length: 'full' }), seen = new Set();
  while (s.phase === 'desk') { seen.add(s.phase); s = endSeason(answer(s, content), content); }
  eq([s.phase, s.t], ['recall', 10]);
  eq([...seen], ['desk']);
});
test('turn: the game goes to recall at the calendar\'s end and recall ends it', () => {
  let s = game();
  while (s.phase !== 'recall') { s = s.phase === 'interlude' ? openSeason(s, content) : endSeason(answer(s, content), content); }
  eq([s.t, view(s, content).last, s.desk.length], [5, true, 0]);
  throws(() => endSeason(s, content), /not open/);
  eq(recall(s, content, {}).phase, 'ended');
  throws(() => recall(game(), content, {}), /not at its end/);
});
test('turn: seed 7, the first choice of every paper, plays testport to the end; money and log length are pinned', () => {
  let s = game();
  while (s.phase !== 'recall') { s = s.phase === 'interlude' ? openSeason(s, content) : endSeason(answer(s, content), content); }
  s = recall(s, content, {});
  eq(s.phase, 'ended');
  // MER-41: 406 and 16 became 416 and 24. The jump rolls each hired agent's retirement from state.rng, which moves the
  // second act's draws, and the log gains one entry for the jump and one for each Accounts paper.
  // MER-78: 416 became 403. The draw takes at most one favour a season and no two cards of one kind, which deals other cards from season 3 on.
  eq(s.money, 403, 'final money');
  // MER-60: 24 became 30. The closing step writes one `season` entry for each of the six seasons played.
  // MER-61: 30 became 31. The opening keeps one `trust` entry, replaced each season, not one a season.
  // MER-148: 31 became 44. The log gains the worth lines (a trip home, an answer, a price moved by a closing), 13 of them; money and papers are what they were.
  eq(s.log.length, 44, 'log length');
  eq(JSON.stringify(s), JSON.stringify((() => {
    let t = game();
    while (t.phase !== 'recall') { t = t.phase === 'interlude' ? openSeason(t, content) : endSeason(answer(t, content), content); }
    return recall(t, content, {});
  })()), 'a second run is the same game');
});

// ---- MER-07: the fixes from the MER-02 review
const onDesk = (s, paper) => ({ ...s, desk: [...s.desk, { id: `p${s.t}-9`, state: 'open', kind: 'card', ...paper }] });
const card = (id, choices, over = {}) => ({ id, group: 'orders', title: 't', body: 'b', weight: 0, choices, ...over });
const choice = (now, later, id = 'go') => ({ id, label: 'Go', now, ...(later ? { later } : {}) });
const must = (what, fn) => { try { return fn(); } catch (e) { throw new Error(`${what}: ${e.message}`); } };
const play = (c, opts, pick = 0) => {
  let s = newGame(c, { house: 'plain', length: 'full', ...opts }); const seq = [];
  while (s.phase !== 'recall') { seq.push(s.desk.map(p => p.ref)); s = s.phase === 'interlude' ? openSeason(s, c) : endSeason(answer(s, c, pick), c); }
  return { s, seq };
};

test('queue context: a later effect fires with the agent of the paper that queued it', () => {
  const c = variant(x => x.cards.push(card('agent-card', [choice([], [{ in: 1, do: [{ trust: '$agent', by: 1 }, { memory: '$agent', kind: 'kept-word' }] }])])));
  let s = onDesk(game(), { ref: 'agent-card', agent: 'mira' });
  s = choose(s, c, 'p0-9', 'go');
  eq([s.queue[0].agent, s.queue[0].expedition], ['mira', undefined], 'the queue item keeps the paper\'s agent');
  s = endSeason(answer(s, c), c);
  eq([s.agents.mira.trust, s.agents.mira.memory.map(m => m.kind), s.log.filter(e => e.kind === 'dropped')], [1, ['kept-word'], []]);
});
test('queue context: a later order reaches the expedition of the letter that queued it', () => {
  const c = variant(x => x.cards.push(card('road-card', [choice([], [{ in: 1, do: [{ order: { go: 'home' } }] }])])));
  let s = { ...game(), expeditions: [{ id: 'x1', orders: [] }] };
  s = choose(onDesk(s, { ref: 'road-card', expedition: 'x1' }), c, 'p0-9', 'go');
  eq(s.queue[0].expedition, 'x1');
  s = endSeason(answer(s, c), c);
  eq(s.expeditions[0].orders, [{ go: 'home' }]);
});
test('queue context: a follow-up card keeps the agent of the paper that queued it', () => {
  const c = variant(x => x.cards.push(card('first', [choice([], [{ in: 1, card: 'then' }])]), card('then', [choice([{ trust: '$agent', by: 1 }])], { group: 'followups' })));
  let s = choose(onDesk(game(), { ref: 'first', agent: 'mira' }), c, 'p0-9', 'go');
  s = endSeason(answer(s, c), c);
  const then = s.desk.find(p => p.ref === 'then');
  eq(then.agent, 'mira');
  eq(choose(s, c, then.id, 'go').agents.mira.trust, 1);
});
test('choose refuses a choice whose now or later names a card, good, stop or agent the content lacks, with a reason', () => {
  const bad = {
    'a card in later.card': { now: [], later: [{ in: 1, card: 'ghost' }] }, 'a card in a later do': { now: [], later: [{ in: 1, do: [{ card: 'ghost' }] }] },
    'a good in a later do': { now: [], later: [{ in: 1, do: [{ stock: 'gold', by: 1 }] }] },
    'a stop in a later do': { now: [], later: [{ in: 1, do: [{ price: 'nowhere', good: 'wool', by: 2 }] }] },
    'a good a stop does not trade': { now: [], later: [{ in: 1, do: [{ price: 'harbour', good: 'lamps', by: 2 }] }] },
    'an agent in a later do': { now: [], later: [{ in: 1, do: [{ hire: 'ghost' }] }] },
    '$agent on a paper with no agent': { now: [], later: [{ in: 1, do: [{ trust: '$agent', by: 1 }] }] },
    'an order with no expedition': { now: [], later: [{ in: 1, do: [{ order: { go: 'home' } }] }] },
    'a good in now': { now: [{ stock: 'gold', by: 1 }], later: [{ in: 1, do: [] }] },
    'a card effect in now': { now: [{ card: 'wool-due' }], later: [{ in: 1, do: [] }] },
    'an effect with a stray key': { now: [], later: [{ in: 1, do: [{ money: 1, bonus: 2 }] }] },
    'a later.in of 0': { now: [], later: [{ in: 0, do: [] }] },
  };
  for (const [what, ch] of Object.entries(bad)) {
    const c = variant(x => x.cards.push(card('bad-card', [{ id: 'go', label: 'Go', ...ch }])));
    const s = onDesk(game(), { ref: 'bad-card' }), before = JSON.stringify(s);
    let msg = ''; try { choose(s, c, 'p0-9', 'go'); } catch (e) { msg = e.message; }
    ok(/is refused: /.test(msg), `${what} must refuse the choice at choose time with a reason, got "${msg}"`);
    eq(JSON.stringify(s), before, `${what} left the state changed`);
  }
  const reason = variant(x => x.cards.push(card('bad-card', [{ id: 'go', label: 'Go', now: [], later: [{ in: 1, do: [{ stock: 'gold', by: 1 }] }] }])));
  throws(() => choose(onDesk(game(), { ref: 'bad-card' }), reason, 'p0-9', 'go'), /bad-card.*unknown good "gold"/);
});
test('queue: an item that still throws when it fires is logged and dropped, with no half-applied effects, and never throws again', () => {
  let s = answer(game(), content);
  const m0 = s.money;
  s.queue = [{ at: 1, do: [{ money: 100 }, { stock: 'gold', by: 1 }], from: 'x/y' }, { at: 1, do: [{ money: 7 }], from: 'x/ok' }];
  s = endSeason(s, content);
  eq(s.queue, [], 'the broken item is not left in the queue');
  const dropped = s.log.filter(e => e.kind === 'dropped');
  eq(dropped.length, 1);
  ok(dropped[0].ref === 'x/y' && /unknown good "gold"/.test(dropped[0].reason), JSON.stringify(dropped));
  eq(s.money, m0 + 7, 'only the working item\'s money landed: the 100 from the broken item was undone');
  s = endSeason(answer(s, content), content);
  eq(s.log.filter(e => e.kind === 'dropped').length, 1, 'a later endSeason does not meet it again');
});

test('desk cap, notices: six notices in one season leave five papers and the log says one was not shown', () => {
  const c = variant(x => { x.events.push(...Array.from({ length: 6 }, (_, i) => ({ id: `e${i}`, at: 1, do: [], notice: { title: 't', body: 'b' } }))); });
  const s0 = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  const answered = answer(s0, c);
  const s = endSeason({ ...answered, queue: [] }, c);   // no later effect is due, so no Accounts paper takes a place
  eq(s.desk.length, 5, 'a sixth notice does not go on the desk');
  eq(s.desk.every(p => p.kind === 'notice'), true);
  eq(s.log.filter(e => e.dropped === 'notice').map(e => e.ref), ['e5']);
  eq(s.seen['event:e5'], 1, 'its effects were applied once and the event does not fire again');
});
test('desk cap, drawn cards: drawing stops at five papers when notices already fill the desk', () => {
  const c = variant(x => { x.events.push(...Array.from({ length: 3 }, (_, i) => ({ id: `n${i}`, at: 2, do: [], notice: { title: 't', body: 'b' } }))); });
  let s = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  s = endSeason(answer(s, c), c);
  s = endSeason(answer(s, c), c);
  ok(s.desk.filter(p => p.kind === 'notice').length === 3 && s.desk.length === 5, `the third act-one season targets 3 cards but only 2 fit: ${s.desk.map(p => p.ref)}`);
  eq(s.desk.length <= 5, true, 'the drawn-card cap: at most 5 papers');
});
test('desk cap, a {card} effect inside a later do: same cap, the rest wait and keep their from', () => {
  const c = variant(x => x.cards.push(...Array.from({ length: 8 }, (_, i) => card(`g${i}`, [choice([{ money: 1 }], [{ in: 1, do: [{ money: 1 }] }])], { group: 'followups' }))));
  let s = answer(newGame(c, { seed: 7, length: 'acts', house: 'plain' }), c);
  s.queue = Array.from({ length: 8 }, (_, i) => ({ at: 1, do: [{ card: `g${i}` }], from: `src/${i}` }));
  s = endSeason(s, c);
  eq(s.desk.map(p => p.ref), ['g0', 'g1', 'g2', 'g3', 'g4'], 'the cap lives in the one place that adds a paper');
  eq(s.queue.map(q => q.from), ['src/5', 'src/6', 'src/7'], 'the three that did not fit wait with their from');
  eq(Object.keys(s.flags).filter(k => k.startsWith('from:')).length, 5, 'the flag is set when the follow-up is placed, not before');
  s = endSeason(answer(s, c), c);
  eq([s.desk.map(p => p.ref).slice(0, 3), s.flags['from:g5'], s.flags['from:g7']], [['g5', 'g6', 'g7'], 'src/5', 'src/7'], 'a held follow-up keeps its from flag');
});
test('desk cap, q.card follow-ups: the ones held keep their from flag when they fire next season', () => {
  const c = variant(x => x.cards.push(...Array.from({ length: 7 }, (_, i) => card(`f${i}`, [choice([{ money: 1 }], [{ in: 1, do: [{ money: 1 }] }])], { group: 'followups' }))));
  let s = answer(newGame(c, { seed: 7, length: 'acts', house: 'plain' }), c);
  s.queue = Array.from({ length: 7 }, (_, i) => ({ at: 1, do: [], card: `f${i}`, from: `src/${i}` }));
  s = endSeason(s, c);
  eq(s.queue.map(q => [q.card, q.from]), [['f5', 'src/5'], ['f6', 'src/6']]);
  s = endSeason(answer(s, c), c);
  eq([s.flags['from:f5'], s.flags['from:f6']], ['src/5', 'src/6']);
});
test('desk cap: no seed of the full game ever shows more than five papers, with follow-ups piled on', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let s = newGame(content, { seed, length: 'full', house: 'plain' });
    while (s.phase === 'desk') {
      ok(s.desk.length <= 5, `seed ${seed} season ${s.t}: ${s.desk.length} papers`);
      for (const p of s.desk) if (p.state === 'open') s = choose(s, content, p.id, paperChoices(s, content, p.id)[0].id);
      s.queue.push(...[0, 1, 2, 3].map(i => ({ at: s.t + 1, do: [], card: 'wool-due', from: `pile/${i}` })));
      s = endSeason(s, content);
    }
  }
});

test('later effects: "now" is the effect\'s own season (at), so flag, memory and loan record the season they fired in', () => {
  const c = variant(x => x.cards.push(card('late', [choice([], [{ in: 2, do: [{ flag: 'when', set: 'now' }, { memory: 'mira', kind: 'late' }, { loan: { from: 'nell', principal: 50, in: 3, rate: 0.1 } }] }])])));
  let s = choose(onDesk(game(), { ref: 'late' }), c, 'p0-9', 'go');
  eq(s.queue[0].at, 2);
  s = endSeason(answer(s, c), c);             // closes season 0
  s = endSeason(answer(s, c), c);             // closes season 1; the item (at 2) fires as season 2 opens
  eq(s.flags.when, 2, 'flag set "now" records the season of its own at');
  eq(s.agents.mira.memory, [{ at: 2, kind: 'late' }]);
  eq(s.loans[0].due, 5, 'a loan\'s due counts from the season it fired in');
});
test('later effects: an item due in a gap fires at the end of the last season before it, with its own at; the jump does not settle it', () => {
  const c = variant(x => x.cards.push(card('late', [choice([], [])])));
  let s = game();
  s = endSeason(answer(s, c), c); s = endSeason(answer(s, c), c);    // season 2 is open, index 2
  s.queue = [{ at: 5, do: [{ flag: 'gap', set: 'now' }, { memory: 'mira', kind: 'g' }], from: 'x/y' }, { at: 8, do: [{ flag: 'next', set: 'now' }], from: 'x/z' }, { at: 9, do: [], from: 'x/w' }];
  s = endSeason(answer(s, c), c);
  eq([s.phase, s.flags.gap, s.flags.next, s.agents.mira.memory[0].at], ['interlude', 5, 8, 5]);
  eq(s.queue.map(q => q.at), [9], 'what is due after the first season of the next act stays queued');
});

test('copies: paperChoices and a queue item\'s do are copies of the content, not its arrays', () => {
  const before = JSON.stringify(content);
  const list = paperChoices(game(), content, 'p0-1');
  list[0].now.push({ money: 9999 }); list.length = 0;
  eq(JSON.stringify(content), before, 'paperChoices handed out the content\'s own array');
  const s = choose(game(), content, 'p0-0', 'later');
  s.queue[0].do.push({ money: 9999 });
  eq(JSON.stringify(content), before, 'a queue item\'s do is the content\'s array');
  eq(paperChoices(game(), content, 'p0-1').length, 2);
});

test('content.city missing: freshState, newGame and drawing fail with a message that says so', () => {
  const none = variant(c => { delete c.city; });
  throws(() => freshState(none, { seed: 1, length: 'acts', house: 'plain' }), /freshState: content\.city is missing/);
  throws(() => newGame(none, { seed: 1, length: 'acts', house: 'plain' }), /content\.city is missing/);
  const empty = variant(c => { c.city = {}; });
  throws(() => freshState(empty, { seed: 1, length: 'acts', house: 'plain' }), /content\.city is missing/);
  throws(() => openSeason({ ...game(), desk: [], phase: 'interlude' }, none), /market: content\.city is missing/);
  throws(() => endSeason(answer(game(), content), none), /content\.city is missing/);
});

test('acts numbering: "past the act\'s first half" reads the same position in both lengths', () => {
  const s = fresh();
  for (const t of [0, 1, 2, 3, 4, 5]) {
    const idx = cal.playedSeasons(C, 'acts')[t];
    eq(cal.actPosition({ ...s, t }, content), cal.actPosition({ ...s, length: 'full', t: idx }, content), `season index ${idx}`);
  }
  eq(cal.actPosition({ ...fresh({ length: 'full' }), t: 2 }, content), { i: 2, of: 3 }, 'the full game is not one 11-season act');
  eq(cal.actPosition({ ...fresh({ length: 'full' }), t: 5 }, content), { i: 0, of: 3 }, 'a gap season belongs to the next act, before its first season');
});

test('pinned game: the papers of each season of seed 7 (full) are pinned, and a different seed deals different ones', () => {
  const { seq, s } = play(content, { seed: 7 });
  // MER-41: the papers other than the Accounts paper are exactly what they were; the money is too. The log grew by the
  // accounts entries (23 to 39). MER-60: 39 became 50, one `season` entry for each of the eleven seasons closed.
  eq(seq.map(x => x.filter(r => r !== 'accounts').join('+')), [
    'welcome-note+wool-offer', 'lamp-order', 'wool-due+salt-order+court-summons', 'quay-toll+salt-dispute', 'rope-dispute',
    'lamp-quarrel+bridge-toll', 'wool-offer+harvest-gift', 'lamp-order', 'wool-due+salt-order', 'quay-toll+salt-dispute+court-summons', 'fair-closes+rope-dispute',
  ]);   // MER-78: seasons 4 to 7, 10 and 11 changed (one favour a season, no two of one kind; testport has few cards, so season 5 is one card); seasons 1 to 3, 8 and 9 deal what they dealt
  eq(seq.map(x => x.includes('accounts')), [false, true, false, true, true, true, true, true, true, true, true], 'the seasons that open with an Accounts paper');
  eq([s.money, s.log.length], [404, 77]);   // MER-148: 52 became 77, the worth lines the closings and the answers write (25); the money and the papers above are unchanged   // MER-78: 396 and 51 became 404 and 52 (other cards, so another delayed line and one more Accounts paper)   // MER-61: 50 became 51, the one `trust` entry
  ok(JSON.stringify(play(content, { seed: 8 }).seq) !== JSON.stringify(seq), 'the draws decide the papers');
  ok(JSON.stringify(play(content, { seed: 7, length: 'acts' }).seq).length > 0);
});
test('season log: one { at, kind: season, change } entry for each closed season, change the net dinars of that season (MER-60, for the ledger)', () => {
  const { s } = play(content, { seed: 7 });
  const seasons = s.log.filter(e => e.kind === 'season');
  eq(seasons.map(e => [e.at, e.change]), [[0, -40], [1, -30], [2, 59], [3, -15], [4, -12], [5, -20], [6, -40], [7, -30], [8, 84], [9, -40], [10, -12]]);
  eq(seasons.map(e => Object.keys(e).sort().join()).every(k => k === 'at,change,kind,money,worth,worthChange'), true, 'the ledger reads at and change; money is where the next change starts; worth and worthChange are the true change (MER-146)');
  eq(500 + seasons.reduce((n, e) => n + e.change, 0), s.money, 'the plain house starts with 500 and the changes add up to what it ends with');
});
test('pinned game: one extra state.rng step in openSeason changes the papers, so the pin above is a guard', () => {
  const saved = steps.news, pinned = JSON.stringify(play(content, { seed: 7 }).seq);
  steps.news = (s, ...a) => { rng.next(s); return saved(s, ...a); };      // one extra draw each time a season opens
  try { ok(JSON.stringify(play(content, { seed: 7 }).seq) !== pinned, 'an extra draw in openSeason must change the pinned papers'); }
  finally { steps.news = saved; }
  const once = steps.letters; let first = true;
  steps.letters = (s, ...a) => { if (first) { first = false; rng.next(s); } return once(s, ...a); }; // one extra draw, once, at the very start
  try { ok(JSON.stringify(play(content, { seed: 7 }).seq) !== pinned, 'a single extra draw at the first openSeason must change the pinned papers'); }
  finally { steps.letters = once; }
});

test('group rule: no season ever holds two cards of one group', () => {
  for (let seed = 1; seed <= 25; seed++) for (const { length } of [{ length: 'full' }]) {
    for (const papers of play(content, { seed, length }).seq) {
      const groups = papers.filter(r => content.cards.some(c => c.id === r)).map(r => content.cards.find(c => c.id === r).group);
      eq(new Set(groups).size, groups.length, `group rule: seed ${seed} has two cards of one group on the desk: ${papers}`);
    }
  }
});
test('weight-0 filter: a card of weight 0 is never drawn, and a pool of only such cards leaves the desk short instead of throwing', () => {
  const c = variant(x => { for (const k of x.cards) if (k.group !== 'followups') k.weight = 0; });
  const { seq } = must('weight-0 filter: a pool holding only weight-0 cards must give an empty draw, not an error', () => play(c, { seed: 3 }));
  for (const papers of seq.slice(1)) for (const r of papers) ok(!c.cards.find(k => k.id === r && k.group !== 'followups' && k.weight === 0), `weight-0 card ${r} was drawn`);
  eq(seq.slice(1).flat().filter(r => r !== 'wool-due' && r !== 'fair-closes' && r !== 'accounts' && !r.startsWith('f')), [], 'the desk held only follow-ups and notices once every drawable card weighed 0');
});
test('follow-ups count against the card total: a season with a follow-up holds exactly the target of cards', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { seq } = play(content, { seed });
    const papers = seq[2];                                  // the third season targets 3 cards in both lengths
    if (papers.includes('wool-due')) eq(papers.filter(r => content.cards.some(c => c.id === r)).length, 3, `follow-ups count against the card total: seed ${seed} season 2 holds ${papers}`);
  }
  ok(play(content, { seed: 7 }).seq[2].includes('wool-due'), 'the case under test happens');
});

// ---- data
const fetchOver = (root = new URL('../data/', import.meta.url), override = () => undefined) => async href => {
  const o = override(href); if (o) return o;
  try { const text = await fs.readFile(new URL(href), 'utf8'); return { ok: true, status: 200, text: async () => text }; }
  catch { return { ok: false, status: 404, text: async () => '' }; }
};
test('data: loadContent reads a city by fs and by fetch to the same object, sources included', async () => {
  const viaFetch = await loadContent('testport', { fetch: fetchOver() });
  eq(viaFetch, content);
  ok(content.sources.some(s => s.id === 'testport-fiction'), 'testport-fiction is among the sources, whatever data/sources.json adds');
  eq([content.cards.length, content.stops.length, content.goods.length, content.events.length], [12, 3, 3, 1]);
});
test('data: a file missing from a city reads as empty, but a missing city.json throws and names it', async () => {
  const bare = { readFile: async u => { if (String(u).endsWith('/city.json')) return '{"id":"bare"}'; const e = new Error('no'); e.code = 'ENOENT'; throw e; } };
  const empty = await loadContent('bare', { fs: bare });
  eq([empty.cards, empty.houses, empty.letters, empty.calendar, empty.sources], [[], [], [], {}, []]);
  let msg = ''; await loadContent('nowhere', { fs }).catch(e => { msg = e.message; });
  ok(/nowhere\/city\.json/.test(msg) && /required/.test(msg), `a missing city.json must throw and name the file: ${msg}`);
});
test('data: a file that will not parse throws and names the file', async () => {
  const bad = { readFile: async () => '{ nope' };
  let msg = ''; await loadContent('testport', { fs: bad }).catch(e => { msg = e.message; });
  ok(/city\.json/.test(msg), msg);
  await loadContent('testport', {}).then(() => ok(false), e => ok(/fetch|fs/.test(e.message)));
});
test('data: a content file holding null or the wrong top-level type throws an error naming the file', async () => {
  const serve = (name, body) => ({ readFile: async u => (String(u).endsWith(name) ? body : fs.readFile(u, 'utf8')) });
  const msg = async (name, body) => { let m = ''; await loadContent('testport', { fs: serve(name, body) }).catch(e => { m = e.message; }); return m; };
  for (const [name, body, want] of [
    ['/city.json', 'null', /city\.json.*null/], ['/calendar.json', '[]', /calendar\.json.*list/],
    ['/goods.json', '{}', /goods\.json.*object/], ['/stops.json', 'null', /stops\.json.*null/],
    ['/orders.json', '3', /orders\.json.*number/], ['/sources.json', '{"id":"x"}', /sources\.json.*object/],
  ]) { const m = await msg(name, body); ok(want.test(m), `${name}: "${m}" should match ${want}`); }
  ok(/orders\.json.*object/.test(await msg('/orders.json', '[7]')), 'a card that is not an object names its file');
});
test('data: over fetch only a 404 reads as missing; a 500 or 403 throws and names the file', async () => {
  const status = (suffix, code) => fetchOver(undefined, href => (href.endsWith(suffix) ? { ok: false, status: code, text: async () => '' } : undefined));
  const withText = await loadContent('testport', { fetch: status('/text.json', 404) });
  eq(withText.text, {});
  for (const code of [500, 403]) {
    let msg = ''; await loadContent('testport', { fetch: status('/goods.json', code) }).catch(e => { msg = e.message; });
    ok(/goods\.json/.test(msg) && msg.includes(String(code)), `a ${code} must throw naming the file: "${msg}"`);
  }
  let msg = ''; await loadContent('nowhere', { fetch: status('/never', 404) }).catch(e => { msg = e.message; });
  ok(/city\.json/.test(msg), 'a 404 on city.json still throws');
});
test('data: a string base that is a file path works, with or without a trailing slash and as a URL', async () => {
  const here = fileURLToPath(new URL('../data', import.meta.url));
  for (const base of [here, here + '/', pathToFileURL(here).href, pathToFileURL(here).href + '/']) {
    const c = await loadContent('testport', { fs, base });
    eq(c.city.id, 'testport', `base ${base}`);
  }
  // Windows form: a drive path is a path, not the URL scheme "c:". pathToFileURL on this machine
  // cannot parse it, so the check is that the loader asks fs for a file: URL and never throws "c:".
  const asked = [];
  const spy = { readFile: async u => { asked.push(String(u)); const e = new Error('no'); e.code = 'ENOENT'; throw e; } };
  const err = await loadContent('x', { fs: spy, base: 'C:\\games\\data' }).catch(e => e);
  ok(asked.every(u => u.startsWith('file:///')) && asked.length > 0 && /x\/city\.json/.test(err.message), `asked ${asked[0]}, error ${err.message}`);
});
test('data: every source id testport uses is testport-fiction and is defined', () => {
  const used = new Set(JSON.stringify(content).match(/"src":"[^"]+"/g).map(x => x.slice(7, -1)));
  eq([...used], ['testport-fiction']);
  ok(content.sources.some(s => s.id === 'testport-fiction'));
});

// ---- the engine stays pure
test('engine files name no city, no page, no Math.random and no Date', async () => {
  const dir = new URL('../js/engine/', import.meta.url);
  const files = (await fs.readdir(dir)).filter(f => f.endsWith('.js'));
  ok(files.length >= 7, `${files.length} engine files`);
  for (const f of files) {
    const text = await fs.readFile(new URL(f, dir), 'utf8');
    for (const re of [/cairo/i, /document/, /window/, /Math\.random/, /Date/]) ok(!re.test(text), `${f} matches ${re}`);
  }
});

// ---- MER-78: the draw (DESIGN 2.1 rules 1 and 2). Each case builds the pool from cards of its own, at the opening of season 2 of a
// full game (the third of its act, so the season wants three cards), and calls the draw step alone.
const pooled = (id, group, kind, over = {}) => ({ id, group, kind, from: { name: 'A', role: 'B', seal: null }, title: 't', body: 'b', weight: 100, repeat: true, choices: [choice([{ money: 1 }])], note: 'n', sources: [], ...over });
const NOTICE = { id: null, state: 'open', kind: 'notice', ref: 'welcome' };
const MIRA_OUT = { id: 'x1', agent: 'mira', route: 'harbour-hilltown', leg: 0, left: 1, status: 'out', cargo: { wool: 2 }, purse: 0, sent: 0, contract: { kind: 'own' }, staked: { house: 0, partners: 0 }, orders: [] };
/** The cards the draw adds: from `cards` only, with `desk` already on the desk, an expedition out or not. */
function dealt(cards, { out = false, desk = [], seed = 3 } = {}) {
  const c = variant(x => { x.cards = cards; });
  const s = fresh({ seed, length: 'full' });
  s.t = 2; s.desk = structuredClone(desk);
  if (out) s.expeditions.push(structuredClone(MIRA_OUT));
  steps.drawCards(s, c);
  return s.desk.slice(desk.length).map(p => p.ref);
}
const FOUR = [pooled('fav', 'gifts', 'favour'), pooled('tra', 'orders', 'trade'), pooled('peo', 'hiring', 'people'), pooled('wor', 'court', 'world')];
test('draw: a card that tells of a trip is dealt before any other pool card, whatever the weights', () => {
  const trip = pooled('trip', 'orders', 'trade', { weight: 1, when: { trip: { agent: 'mira', is: 'out' } } });
  const heavy = pooled('heavy', 'disputes', 'world', { weight: 1000 });
  eq(dealt([trip, heavy], { out: true, desk: [NOTICE, NOTICE, NOTICE, NOTICE] }), ['trip'], 'one slot left, and the trip card takes it');
  eq(dealt([trip, heavy], { desk: [NOTICE, NOTICE, NOTICE, NOTICE] }), ['heavy'], 'with no trip out there is no trip card to deal');
});
test('draw: at most two pool cards while a trip is out, three otherwise', () => {
  eq(dealt(FOUR, { out: true }).length, 2, 'a trip is out');
  eq(dealt(FOUR).length, 3, 'none is');
  const home = [{ id: null, state: 'open', kind: 'return', ref: 'return', agent: 'mira', expedition: 'x1', data: {} }];
  eq(dealt(FOUR, { desk: home }).length, 2, 'a trip came home this season: its return paper is on the desk');
});
test('draw: a favour already on the desk, a follow-up\'s too, keeps a pool favour off it', () => {
  const follow = pooled('follow', 'followups', 'favour', { weight: 0 });
  const cards = [follow, pooled('fav', 'gifts', 'favour', { weight: 1000 }), pooled('tra', 'orders', 'trade', { weight: 1 })];
  eq(dealt(cards, { desk: [{ id: null, state: 'open', kind: 'card', ref: 'follow' }] }), ['tra'], 'only the trade card is drawn');
  eq(dealt(cards), ['fav', 'tra'], 'with no favour on the desk the favour is a card like another');
});
test('draw: no two pool cards of one kind in a season', () => {
  const cards = [pooled('peo1', 'hiring', 'people', { weight: 1000 }), pooled('peo2', 'disputes', 'people', { weight: 1000 }), pooled('wor', 'court', 'world', { weight: 1 })];
  const drawn = dealt(cards);
  eq(drawn.length, 2, 'one people card and the world card');
  eq(new Set(drawn.map(r => cards.find(c => c.id === r).kind)).size, 2, `${drawn}`);
});
test('draw: a card that tells of an agent\'s trip is not dealt beside a card that can dismiss that agent, nor the other way round', () => {
  // bots seed 1061 (random, cloth): "Let him go" on a follow-up dismissed Samir, and the trip card dealt beside it refused both its choices
  const follow = pooled('follow', 'followups', 'people', { weight: 0, choices: [choice([{ dismiss: 'mira' }])] });
  const trip = pooled('trip', 'loans', 'people', { weight: 1000, when: { trip: { agent: 'mira', is: 'out' } } });
  const plain = pooled('plain', 'orders', 'trade', { weight: 1 });
  const onDesk = [{ id: null, state: 'open', kind: 'card', ref: 'follow' }];
  eq(dealt([follow, trip, plain], { out: true, desk: onDesk }), ['plain'], 'the trip card waits');
  const sacks = pooled('sacks', 'gifts', 'world', { weight: 1000, choices: [choice([{ dismiss: 'mira' }])] });
  eq(dealt([trip, sacks, plain], { out: true }), ['trip', 'plain'], 'the card that dismisses Mira is not dealt after the trip card either');
  eq(dealt([trip, plain], { out: true }), ['trip', 'plain'], 'with no dismissing card the trip card is dealt');
});
test('draw: every card of both cities has a kind, and the kinds are the four of DESIGN 2.1', async () => {
  const cairo = await loadContent('cairo', { fs });
  for (const c of [...content.cards, ...cairo.cards]) ok(['favour', 'trade', 'people', 'world'].includes(c.kind), `${c.id}: ${c.kind}`);
});

// ---- MER-81: a return or loss paper's choices, and a card that can always be left
/** A state at the desk with exactly `papers` on it (each gets the next id), over `c`. */
function deskOf(c, papers, over = {}) {
  const s = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  s.desk = papers.map((p, i) => ({ id: `p0-${i}`, state: 'open', ...p }));
  Object.assign(s, over);
  return s;
}
const TRAP = pooled('trap', 'orders', 'trade', { choices: [choice([{ outfit: 'mira', contract: 'own' }])] });
const RETURN = (choices, data = {}) => ({ kind: 'return', ref: 'return', agent: 'mira', expedition: 'x1', data: { entry: 'e', choices, ...data } });
const BONUS = { id: 'bonus', label: 'Pay a bonus', requires: { money: { gte: 30 } }, now: [{ money: -30 }, { trust: '$agent', by: 1 }] };
const NONE = { id: 'none', label: 'Pay nothing more', now: [] };
test('data.js loads returns.json of a real game, and kind is required of a card', async () => {
  ok(content.returns.length >= 2 && content.returns.every(e => e.paper === 'return' || e.paper === 'loss'), 'the entries of testport/returns.json');
  const { validateContent } = await import('../js/engine/content.js');
  const noKind = variant(c => { delete c.cards[0].kind; });
  throws(() => validateContent(noKind, {}), /cards\[0\] \(wool-offer\): missing "kind"/);
});
test('return choices: paperChoices offers the entry\'s choices and choose applies the one picked, its effects as a card\'s are', () => {
  const s = deskOf(content, [RETURN([BONUS, NONE])], { money: 100 });
  eq(paperChoices(s, content, 'p0-0').map(c => c.id), ['bonus', 'none']);
  const t = choose(s, content, 'p0-0', 'bonus');
  eq([t.money, t.agents.mira.trust], [70, 1], 'the cost and the trust rise are applied, $agent is the paper\'s agent');
  eq(t.log.at(-1), { at: 0, kind: 'event', ref: 'return', choice: 'bonus' });
  eq(choose(s, content, 'p0-0', 'none').money, 100);
  throws(() => choose(deskOf(content, [RETURN([BONUS, NONE])], { money: 10 }), content, 'p0-0', 'bonus'), /not available/);
  throws(() => choose(s, content, 'p0-0', 'nope'), /no choice "nope"/);
});
test('return choices: a return paper still answers "ok" (a screen that does not show the choices yet), and one with no choices offers only that', () => {
  const s = deskOf(content, [RETURN([BONUS, NONE])], { money: 100 });
  eq(choose(s, content, 'p0-0', 'ok').money, 100, '"ok" applies nothing');
  const bare = deskOf(content, [RETURN([])]);
  eq(paperChoices(bare, content, 'p0-0'), [{ id: 'ok', label: 'Into the ledger' }]);
  eq(paperChoices(deskOf(content, [RETURN([BONUS], {})], { money: 5 }), content, 'p0-0').map(c => c.id), ['bonus', 'ok'], 'every choice closed: "ok" is offered beside them');
});
test('loss choices: a loss paper offers its entry\'s choices and applies the one picked', () => {
  const rest = { id: 'rest', label: 'Say a word for the family', now: [{ money: -10 }, { rep: 'partners', by: 1 }] };
  const s = deskOf(content, [{ kind: 'lost', ref: 'lost', agent: 'mira', expedition: 'x1', data: { entry: 'l', choices: [rest, NONE] } }], { money: 50 });
  eq(paperChoices(s, content, 'p0-0').map(c => c.id), ['rest', 'none']);
  const t = choose(s, content, 'p0-0', 'rest');
  eq([t.money, t.rep.partners], [40, s.rep.partners + 1]);
  eq(choose(s, content, 'p0-0', 'ok').money, 50);
});
test('a paper\'s choices are read from a copy: paperChoices of a return paper hands out nothing the state owns', () => {
  const s = deskOf(content, [RETURN([BONUS, NONE])], { money: 100 });
  paperChoices(s, content, 'p0-0')[0].label = 'changed';
  eq(s.desk[0].data.choices[0].label, 'Pay a bonus');
});
test('deal: a card is never dealt when none of its choices is open at deal time (an outfit for an agent who is out)', () => {
  const plain = pooled('plain', 'gifts', 'world', { weight: 1 });
  eq(dealt([TRAP, plain], { out: true }), ['plain'], 'Mira is on the road, so "send her out" is shut and the heavy card is passed over');
  eq(dealt([TRAP], { out: true }), [], 'a pool of only such cards leaves the desk short instead of dealing it');
  eq(dealt([TRAP, plain]).includes('trap'), true, 'with Mira home the same card is dealt');
  const money = pooled('rich-only', 'gifts', 'world', { choices: [{ ...choice([{ money: -9999 }]), requires: { money: { gte: 9999 } } }] });
  eq(dealt([money]), [], 'a choice whose requires fails is closed too');
});
test('deal: a card with one open choice among closed ones is dealt, and the draw keeps its stream when nothing is closed', () => {
  const mixed = pooled('mixed', 'gifts', 'world', { choices: [choice([{ outfit: 'mira', contract: 'own' }], null, 'send'), choice([{ money: 1 }], null, 'keep')] });
  eq(dealt([mixed], { out: true }), ['mixed']);
  eq(dealt(FOUR, { seed: 5 }), dealt(FOUR.map(c => ({ ...c })), { seed: 5 }), 'same cards, same seed, same deal');
});
test('leave it: bots seed 1061 (random, cloth): a dealt card whose choices all close in the season gets "Leave it" with no effect, and the season ends', () => {
  // the card was open when dealt; Mira was sent out by another paper in the season, so "send her out" closed
  const s = deskOf(variant(x => { x.cards.push(TRAP); }), [{ kind: 'card', ref: 'trap' }], { money: 77 });
  const c = variant(x => { x.cards.push(TRAP); });
  eq(paperChoices(s, c, 'p0-0').map(x => x.id), ['go'], 'open while Mira is home');
  throws(() => choose(s, c, 'p0-0', 'leave'), /still has a choice that is open/);
  s.expeditions.push(structuredClone(MIRA_OUT));
  eq(paperChoices(s, c, 'p0-0'), [{ ...choice([{ outfit: 'mira', contract: 'own' }]) }, { id: 'leave', label: 'Leave it' }], 'every choice shut: the engine adds its own');
  eq(canEndSeason(s).ok, false);
  const t = choose(s, c, 'p0-0', 'leave');
  eq([t.money, t.queue, t.desk[0].choice], [77, s.queue, 'leave'], 'nothing applied, nothing queued');
  eq(canEndSeason(t).ok, true, 'the season can end');
  eq(t.log.at(-1), { at: 0, kind: 'card', ref: 'trap', choice: 'leave' });
  throws(() => choose(s, c, 'p0-0', 'go'), /is refused/);
});

// ---- MER-134: no money or goods without a paper

const followUps = n => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, group: 'followups', title: 't', body: 'b', choices: [{ id: 'ok', label: 'ok', now: [{ money: 1 }], later: [{ in: 1, do: [{ money: 1 }] }] }] }));
const due = (s, n) => { s.queue = Array.from({ length: n }, (_, i) => ({ at: s.t + 1, do: [], card: `g${i}`, from: 'x/y' })); };
test('turn: follow-up cards leave a place for the return paper of every trip that is home at the next opening (MER-134)', () => {
  const c = variant(x => { x.cards.push(...followUps(8)); });
  const open = homes => { const s = newGame(c, { seed: 7, length: 'acts', house: 'plain' }); s.desk = []; s.expeditions = Array.from({ length: homes }, (_, i) => ({ id: `x${i}`, status: 'home' })); due(s, 8); steps.fireDue(s, c); return s; };
  eq(open(0).desk.filter(p => p.kind === 'card').length, 5, 'no trip home: the cards take the desk');
  const two = open(2);
  eq([two.desk.filter(p => p.kind === 'card').length, two.queue.length], [3, 5], 'two trips home: two places kept, five cards wait');
  eq(open(2).expeditions.length, 2);
});
test('turn: and a place for every trip the act jump settles, whatever state it is in (MER-134)', () => {
  const c = variant(x => { x.cards.push(...followUps(8)); });
  const played = cal.playedSeasons(c.calendar, 'acts'), last = played.findIndex((n, i) => played[i + 1] - n > 1);
  ok(last >= 0, 'the calendar has a jump');
  const s = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  s.t = last; s.desk = []; s.expeditions = Array.from({ length: 3 }, (_, i) => ({ id: `x${i}`, status: 'out' })); due(s, 8);
  steps.fireDue(s, c);
  eq(s.desk.filter(p => p.kind === 'card').length, 2, 'three trips are settled at the jump: two places left for cards');
  const mid = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  mid.t = 0; mid.desk = []; mid.expeditions = Array.from({ length: 3 }, (_, i) => ({ id: `x${i}`, status: 'out' })); due(mid, 8);
  steps.fireDue(mid, c);
  eq(mid.desk.filter(p => p.kind === 'card').length, 5, 'in mid-act a trip still on the road needs no place');
});
test('turn: an Accounts line writes its minus as a true minus sign, not a hyphen (MER-134)', () => {
  const s = newGame(content, { seed: 7, length: 'acts', house: 'plain' });
  s.desk = []; s.queue = [{ at: s.t + 1, do: [{ money: -4 }, { money: 6 }], from: 'x/y' }];
  steps.fireDue(s, content);
  const acc = s.desk.find(p => p.kind === 'accounts');
  eq(acc.items[0].changes.length, 2);
  ok(acc.items[0].changes[0].startsWith('\u22124 '), acc.items[0].changes[0]);
  ok(acc.items[0].changes[1].startsWith('+6 '), acc.items[0].changes[1]);
  ok(!/(^|[\s:])-\d/.test(acc.items[0].text), acc.items[0].text);
});

// ---- MER-135: the desk keeps its places for the papers that carry money

test('turn: over 120 seeded bot games no return paper and no Accounts paper is dropped for want of room on the desk (MER-135)', async () => {
  const cairo = await loadContent('cairo', { fs });
  // the bots play whole three-act games through endSeason; `steps.end` is the last step of every closing, so the log it sees holds every
  // paper the game put or tried to put, and a drop is a log entry (routes.js `put`)
  const saved = steps.end;
  let dropped = [];
  steps.end = (st, ...a) => { dropped = st.log.filter(e => e.kind === 'dropped' && e.reason === 'the desk was full' && !e.atJump && (e.ref === 'return' || e.ref === 'accounts' || e.ref === 'lost')); return saved(st, ...a); };
  const bad = [];
  let games = 0;
  try {
    for (let seed = 1; seed <= 30; seed++) for (const bot of BOTS) {
      dropped = [];
      playGame(cairo, { bot, seed, house: cairo.houses[seed % cairo.houses.length].id });
      games++;
      if (dropped.length) bad.push(`${bot}/${seed}: ${dropped.map(e => e.ref).join(', ')}`);
    }
  } finally { steps.end = saved; }
  eq(games, 120);
  eq(bad, [], 'a paper dropped for a full desk means money or goods moved with no paper to say so');
});

// ---- MER-141: the house's money never goes below 0

// the invented city's coin is a coin; Cairo's is a dinar
test('money: quay-toll "pay-fee" at 5 coins is closed in words, the other choice stays open, and at 20 it pays to 0 (MER-141)', () => {
  const s = game(); s.desk = []; s.money = 5;
  addPaper(s, { id: 'p0-9', kind: 'card', ref: 'quay-toll' });
  eq(paperChoices(s, content, 'p0-9').map(c => c.id), ['pay-fee', 'argue-fee'], 'the closed choice is still listed: the screen shows it closed');
  throws(() => choose(s, content, 'p0-9', 'pay-fee'), /is refused: The house has 5 coins; this costs 20 coins$/);
  eq(s.money, 5, 'a refused choice moves nothing');
  eq(choose(s, content, 'p0-9', 'argue-fee').money, 5, 'the open choice is taken as before');
  const rich = { ...s, money: 20 };
  eq(choose(rich, content, 'p0-9', 'pay-fee').money, 0, 'the whole purse can be paid');
  const one = { ...s, money: 1 };
  throws(() => choose(one, content, 'p0-9', 'pay-fee'), /The house has 1 coin; this costs 20 coins$/);
});
test('money: a card whose only choice costs more than the house holds is answered "Leave it", and money stays (MER-141)', () => {
  const c = variant(x => { x.cards.push({ id: 'only-fee', group: 'tolls', kind: 'world', from: { name: 'A warden', role: 'Testport', seal: null },
    title: 'A fee', body: 'A fee is asked.', weight: 1, choices: [{ id: 'pay', label: 'Pay it', now: [{ money: -30 }], later: [{ in: 1, do: [] }] }],
    note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }] }); });
  const s = game(); s.desk = []; s.money = 12;
  addPaper(s, { id: 'p0-9', kind: 'card', ref: 'only-fee' });
  eq(paperChoices(s, c, 'p0-9').map(x => x.id), ['pay', 'leave']);
  throws(() => choose(s, c, 'p0-9', 'pay'), /The house has 12 coins; this costs 30/);
  eq(choose(s, c, 'p0-9', 'leave').money, 12);
});
test('money: a later effect larger than the money takes what there is and the Accounts paper says what was not paid (MER-141)', () => {
  const s = game(); s.desk = []; s.money = 12;
  s.queue = [{ at: s.t + 1, do: [{ money: -30 }], from: 'x/y' }];
  steps.fireDue(s, content);
  eq(s.money, 0);
  eq(s.queue, [], 'no debt waits in the queue');
  const acc = s.desk.find(p => p.kind === 'accounts');
  ok(acc, 'a paper on the desk says it');
  eq(acc.items[0].changes, ['−12 coins', 'The house owed 30 coins and had only 12 coins, so 18 coins were not paid.']);
  // with nothing at all the paper says so, and there is no money line
  const t = game(); t.desk = []; t.money = 0;
  t.queue = [{ at: t.t + 1, do: [{ money: -1 }, { rep: 'court', by: 1 }], from: 'x/y' }];
  steps.fireDue(t, content);
  eq(t.money, 0);
  const line = t.desk.find(p => p.kind === 'accounts').items[0].changes;
  ok(line.includes('The house owed 1 coin and had nothing, so 1 coin was not paid.'), JSON.stringify(line));
  ok(!line.some(x => x.startsWith('−')), 'nothing left the house, so no minus line');
  // an effect the money covers is paid whole and says nothing of the kind
  const u = game(); u.desk = []; u.money = 30;
  u.queue = [{ at: u.t + 1, do: [{ money: -30 }], from: 'x/y' }];
  steps.fireDue(u, content);
  eq([u.money, u.desk.find(p => p.kind === 'accounts').items[0].changes], [0, ['−30 coins']]);
});
test('money: over 200 seeded games that take the first open choice and send the sheet\'s own plan, money is never below 0 after any step (MER-141)', async () => {
  const cairo = await loadContent('cairo', { fs });
  const names = Object.keys(steps), saved = { ...steps };
  let at = null, games = 0, trips = 0, shorts = 0;
  for (const n of names) steps[n] = (st, ...a) => { const r = saved[n](st, ...a); if (at === null && st.money < 0) at = `${n}: ${st.money}`; return r; };
  const first = (s, p) => { for (const ch of paperChoices(s, cairo, p.id)) { try { return choose(s, cairo, p.id, ch.id); } catch { /* closed: the next */ } } throw new Error(`no choice of "${p.ref}" can be taken`); };
  const bad = [];
  try {
    for (let seed = 1; seed <= 200; seed++) {
      at = null;
      let s = newGame(cairo, { seed, length: 'acts', house: cairo.houses[seed % cairo.houses.length].id });
      for (let guard = 0; guard < 400 && s.phase !== 'ended'; guard++) {
        if (s.phase === 'interlude') { s = openSeason(s, cairo); continue; }
        if (s.phase === 'recall') { s = recall(s, cairo, {}); continue; }
        for (const p of s.desk) if (p.state === 'open') s = first(s, p);
        // the house's plan on every sheet: the draft the outfit sheet opens with, sent as it stands, for each agent who is free
        for (let k = 0; k < 4; k++) {
          const d = view(s, cairo).venture;
          if (!d) break;
          try { s = outfit(s, cairo, d.plan); trips++; } catch { break; }
        }
        s = endSeason(s, cairo);
        shorts += s.log.filter(e => e.kind === 'accounts' && e.items.some(t => /were not paid|was not paid/.test(t))).length;
      }
      games++;
      if (s.phase !== 'ended') bad.push(`seed ${seed}: did not end (${s.phase})`);
      if (at !== null) bad.push(`seed ${seed}: ${at}`);
    }
  } finally { Object.assign(steps, saved); }
  eq(games, 200);
  ok(trips >= 400, `the sheet's plan was sent ${trips} times: the games are not scripted trivially`);
  eq(bad, [], 'a step left the house below 0');
  console.log(`  money: ${games} games, ${trips} trips sent, ${shorts} Accounts papers that said a fee went unpaid`);
});

// ---- MER-161: a card bound to a road leaves the bots' 1% row, so each one must be dealable (DECISIONS 2026-11-27 13:06)
const cairoContent = await loadContent('cairo', { fs });
/** Whether `card`, alone in the pool of `c`, is dealt in some season of some length of the calendar with a trip out on one of its roads. */
function roadDealt(c, card) {
  const lengths = Object.keys(c.calendar.lengths);   // a card dated outside the three acts (qatya-passports, summer 1326) is dealt in the full-years length only
  const why = lengths.map(l => roadDealtIn(c, card, l));
  return why.includes(null) ? null : why[0];
}
function roadDealtIn(c, card, length) {
  const stops = new Set(roadLeaves(card.when));
  const route = c.routes.find(r => [...stops].some(s => roadStops(c, r.id).has(s)));
  if (!route) return `no route of the content goes to ${[...stops].join(', ')}`;
  const only = structuredClone(c); only.cards = [structuredClone(card)];
  const agent = c.agents[0].id;
  for (let t = 1; t < cal.playedSeasons(c.calendar, length).length; t++) {
    const s = freshState(only, { seed: 5, length, house: only.houses[0].id });
    s.t = t;
    s.agents[agent].hired = true;
    // MER-191: a road card is dealt only where the party is (on a leg that starts or ends at a stop it names), so the trip is put on each leg of the road in turn
    for (let leg = 0; leg < route.legs.length; leg++) {
      const u = structuredClone(s);
      u.expeditions.push({ id: 'x1', agent, route: route.id, leg, left: 1, status: 'out', cargo: {}, purse: 0, sent: 0, contract: { kind: 'own' }, staked: { house: 0, partners: 0 }, orders: [] });
      steps.drawCards(u, only);
      if (u.desk.some(p => p.ref === card.id)) return null;
    }
  }
  return 'no season of any length deals it with a trip out on its road';
}
test('road cards: every card with a road leaf in its when can be dealt, in a season inside its years, with a trip out on its road', () => {
  const bound = cairoContent.cards.filter(c => roadLeaves(c.when).length);
  ok(bound.length >= 10, `${bound.length} road-bound cards found`);
  const bad = bound.map(c => [c.id, roadDealt(cairoContent, c)]).filter(([, why]) => why).map(([id, why]) => `${id}: ${why}`);
  eq(bad, [], 'a road-bound card no state can deal is a fault in its `when`');
});
test('road cards: a card whose years never meet a season of the game fails the case', () => {
  const card = structuredClone(cairoContent.cards.find(c => roadLeaves(c.when).length));
  card.when = { all: [card.when, { year: [1900, 1901] }] };
  ok(roadDealt(cairoContent, card), 'a card dated outside the game is reported');
});

// ---- MER-168b: the far-road cards (Venice, Jeddah and the rest of city.far) are dealt by the road slot, and their trip choices answer
const farRoute = (c, card) => c.routes.find(r => isFar(c, { route: r.id }) && roadLeaves(card.when).some(st => roadStops(c, r.id).has(st)));
/** The season at which `card`, alone in the pool, is dealt by the road slot to a far trip with plenty of goods and money; its paper, or null. */
function slotDealt(c, card, route) {
  const only = structuredClone(c); for (const k of only.cards) if (k.id !== card.id) k.weight = 0;   // the others stay, so the card's own follow-ups exist
  const agent = c.agents[0].id, load = Object.fromEntries(c.goods.map(g => [g.id, 5]));
  for (const length of Object.keys(c.calendar.lengths)) for (let t = 1; t < cal.playedSeasons(c.calendar, length).length; t++) {
    const s0 = freshState(only, { seed: 5, length, house: only.houses[0].id });
    s0.t = t; s0.agents[agent].hired = true;
    for (let leg = 0; leg < route.legs.length; leg++) {   // MER-191: the party is on one leg at a time, and the card is dealt only on a leg that starts or ends at a stop it names
      const s = structuredClone(s0);
      s.expeditions.push({ id: 'x1', agent, route: route.id, leg, left: 1, status: 'out', cargo: { ...load }, book: { cargo: { ...load } }, purse: 200, sent: 0, contract: { kind: 'own' }, staked: { house: 0, partners: 0 }, orders: [] });
      steps.drawCards(s, only);
      const p = s.desk.find(x => x.ref === card.id && x.expedition === 'x1');
      if (p) return { s, p, only };
    }
  }
  return null;
}
test('far road cards: every card of a far road is dealt by the road slot, and each of its choices answers with goods and money on the trip', () => {
  const far = cairoContent.cards.filter(c => farRoute(cairoContent, c));
  ok(far.length >= 40, `${far.length} cards on far roads`);
  const bad = [];
  for (const card of far) {
    const got = slotDealt(cairoContent, card, farRoute(cairoContent, card));
    // MER-176 rule ii: the slot deals only a card with a choice that changes the trip; one with none (the dated cards) is the pool's
    if (!card.choices.some(x => (x.now ?? []).some(e => e.trip))) { if (got?.s.expeditions[0].roadCard === card.id) bad.push(`${card.id}: it has no trip choice, so the road slot must not deal it`); continue; }
    if (!got) { bad.push(`${card.id}: the road slot never deals it`); continue; }
    for (const ch of card.choices.filter(x => (x.now ?? []).some(e => e.trip))) {
      try { choose(got.s, got.only, got.p.id, ch.id); } catch (e) { bad.push(`${card.id}/${ch.id}: ${e.message}`); }
    }
  }
  eq(bad, [], 'a far-road card no trip can be dealt, or a choice that cannot be taken with a full hold and purse, is a fault in the card');
});
test('far road cards: the Venice and Jeddah cards respect their years: Venice by the ban and the reopening, Jeddah never in act one', () => {
  const by = id => cairoContent.cards.find(c => c.id === id);
  const years = c => { const out = []; const walk = w => { if (w?.year) out.push(w.year); (w?.all ?? []).forEach(walk); (w?.any ?? []).forEach(walk); }; walk(c.when); return out[0]; };
  const venice = cairoContent.cards.filter(c => roadLeaves(c.when).includes('venice') && !c.id.startsWith('venice-pope'));
  ok(venice.length >= 5 && venice.length <= 8, `${venice.length} Venice road cards`);
  for (const c of venice) { const [a, b] = years(c); ok(a >= 1324 && (b <= 1336 || a >= 1345), `${c.id} is dated ${a} to ${b}: the ban is acts 1 and 2, the reopening act 3`); }
  const jeddah = cairoContent.cards.filter(c => roadLeaves(c.when).includes('jeddah'));
  ok(jeddah.length >= 5, `${jeddah.length} Jeddah road cards`);
  for (const c of jeddah) { const [a] = years(c); ok(a > 1325, `${c.id} is dated from ${a}: none in act one (1324 to 1325)`); }
  ok(by('jeddah-dry-year'), 'the dry year stays');
});
test('far road cards: no choice on a far road gives goods away for nothing: a trip effect that takes loads says so in its hint', () => {
  const bad = [];
  for (const c of cairoContent.cards) for (const ch of c.choices ?? []) {
    const takes = (ch.now ?? []).some(e => e.trip?.cargo && e.trip.by < 0), pays = (ch.now ?? []).some(e => e.trip?.purse > 0);
    if (takes && !pays && !/It costs \d+ loads? of/.test(ch.hint)) bad.push(`${c.id}/${ch.id}: takes loads and the hint does not name the cost`);
    if (takes && pays && !/You sell/.test(ch.hint)) bad.push(`${c.id}/${ch.id}: sells loads and the hint does not say so`);
  }
  eq(bad, []);
});

// ---- MER-162: the bots' 1% row leaves out a weight-0 card a parent deals and a card dated outside the length, so each must be real
test('orphans: every weight-0 card is named by some card, letter, event, return or opening (an orphan can never reach a desk)', () => {
  const named = namedCards(cairoContent, { opening: true });
  const orphans = cairoContent.cards.filter(c => c.weight === 0 && !named.has(c.id)).map(c => c.id);
  eq(orphans, [], 'a weight-0 card no card or letter names is dealt by nothing: wire it to its parent or remove it');
});
test('orphans: a weight-0 card nothing names fails the case', () => {
  const c = structuredClone(cairoContent);
  c.cards.push({ ...structuredClone(c.cards[0]), id: 'orphan-probe', weight: 0 });
  ok(!namedCards(c).has('orphan-probe'), 'the orphan is not named');
  ok(namedCards(c).has('tabriz-friendly-letter'), 'a parent\'s `card` effect names its child');
});
test('years: inYears reads a card\'s year leaves through all and any, and holds other leaves possible', () => {
  const acts = yearsOf(cairoContent, 'acts');
  ok(acts.has(1324) && !acts.has(1344), 'the three acts play 1324 but not 1344');
  ok(inYears({ all: [{ year: [1324, 1324] }, { season: ['summer'] }] }, acts));
  ok(!inYears({ all: [{ year: [1344, 1344] }, { season: ['summer'] }] }, acts));
  ok(inYears({ any: [{ year: [1344, 1344] }, { year: [1335, 1336] }] }, acts));
  ok(!inYears({ any: [{ year: [1344, 1344] }, { year: [1350, 1351] }] }, acts));
  ok(inYears(undefined, acts));
  ok(cairoContent.cards.some(c => !inYears(c.when, acts)), 'some card is dated outside the three acts');
});

// ---- MER-168a: the road slot and the `trip` effect (DECISIONS 2026-11-29; research/MER-168.md, option B)
// Testport has one far road (Hilltown, 4 seasons: the city has no `far` list, so a route of 4 seasons or more is far) and one near (Saltmarsh, 2).
const roadCard = (id, over = {}) => ({ id, group: `road-${id}`, kind: 'world', from: { name: 'A tollkeeper', role: 'Road' }, title: id, body: 'A road card.', when: { road: ['hilltown'] }, weight: 1000, repeat: false,
  choices: [
    { id: 'none', label: 'Say nothing', now: [] },
    { id: 'pay', label: 'Pay', now: [{ trip: { purse: -5 } }] },
    { id: 'gift', label: 'Accept', now: [{ trip: { purse: 7 } }] },
    { id: 'drop', label: 'Leave two loads', now: [{ trip: { cargo: 'wool', by: -2 } }] },
    { id: 'big', label: 'Pay a great sum', now: [{ trip: { purse: -500 } }] },
  ], note: id, sources: [{ src: 'test-src', at: id }], ...over });
const roadWorld = (n = 3, edit = () => {}) => variant(c => {
  for (const r of c.routes) for (const l of r.legs) l.risk = 0;
  c.agents.find(a => a.id === 'mira').traits = ['honest'];
  for (let i = 1; i <= n; i++) c.cards.push(roadCard(`road-${i}`));
  edit(c);
});
const HILL = { agent: 'mira', route: 'harbour-hilltown', cargo: { wool: 10 }, purse: 0, contract: 'own', sell: ['wool'], buy: [] };
const SALT = { ...HILL, route: 'harbour-saltmarsh', sell: [] };
const sent = (c, plan = HILL, over = {}) => outfit(newGame(c, { seed: 7, length: 'full', house: 'plain', ...over }), c, plan);
const carried = s => s.desk.filter(p => p.kind === 'card' && p.expedition);   // every card carrying a trip, slot or pool (MER-168c)
const roadRefs = s => carried(s).filter(p => s.expeditions.some(x => x.id === p.expedition && x.roadCard === p.ref));   // the slot's cards only
test('(MER-168a) a far trip is dealt one road card at its first opening, and the paper carries the trip', () => {
  const c = roadWorld(), s0 = sent(c);
  eq(s0.desk.filter(p => p.expedition).length, 0, 'the season the trip is sent has no road card');
  const s1 = endSeason(answer(s0, c), c);
  const got = roadRefs(s1);
  eq([got.length, got[0].expedition, s1.expeditions[0].roadCard], [1, s1.expeditions[0].id, got[0].ref], 'one card, for that trip, remembered on the trip');
  ok(got[0].ref.startsWith('road-'), got[0].ref);
  const at = s1.desk.indexOf(got[0]);
  ok(s1.desk.every((p, i) => i >= at || p.kind !== 'card' || p.expedition), 'ahead of the pool cards');
});
test('(MER-168a) a trip is dealt a road card once: the second opening deals none for it', () => {
  const c = roadWorld(), s1 = endSeason(answer(sent(c), c), c), x = s1.expeditions[0].id;
  const s2 = endSeason(answer(s1, c), c), s3 = endSeason(answer(s2, c), c);
  eq([roadRefs(s2).length, roadRefs(s3).length], [0, 0]);
  eq(s3.expeditions[0]?.id ?? x, x);
});
test('(MER-168a) a full desk takes no road card, and the trip keeps its claim for the next opening', () => {
  const c = roadWorld(), s = { ...sent(c), t: 1, desk: [], done: [] };
  for (let i = 0; i < 5; i++) addPaper(s, { kind: 'notice', ref: `n${i}`, state: 'open' });
  steps.drawCards(s, c);
  eq([s.desk.length, roadRefs(s).length, s.expeditions[0].roadCard], [5, 0, undefined], 'never past five papers, and the trip is not marked');
  s.desk = [];
  steps.drawCards(s, c);
  eq(roadRefs(s).length, 1, 'with room, the trip still gets its card');
});
test('(MER-168a) a near road is dealt no road card', () => {
  const c = roadWorld(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) k.when = { road: ['saltmarsh'] }; });
  const s1 = endSeason(answer(sent(c, SALT), c), c);
  eq([s1.expeditions[0]?.roadCard, s1.desk.some(p => p.kind === 'card' && p.expedition && s1.expeditions[0].roadCard === p.ref)], [undefined, false], 'the slot deals none and marks no trip');
});
// MER-168c: a road card dealt from the pool carries the trip too (the slot's rules above are unchanged)
test('(MER-168c) a road card dealt from the pool carries the trip its road leaf names, so its trip choices open', () => {
  const c = roadWorld(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) k.when = { road: ['saltmarsh'] }; });
  const s1 = endSeason(answer(sent(c, SALT), c), c), got = carried(s1);
  ok(got.length >= 1, 'a pool deal of a near-road card');
  for (const p of got) { eq(p.expedition, s1.expeditions[0].id); ok(paperChoices(s1, c, p.id).some(k => k.id === 'pay' && holds(k.requires, s1, c)), 'a trip choice is open'); }
  eq(s1.expeditions[0].roadCard, undefined, 'a pool deal is not the slot: the trip is not marked');
});
test('(MER-168c) with no trip out, a road card is dealt with no expedition and keeps its trip choices closed', () => {
  const c = roadWorld(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) { k.when = { any: [{ road: ['saltmarsh'] }, { season: ['spring', 'summer', 'autumn', 'winter'] }] }; k.choices = k.choices.filter(y => y.id === 'none' || y.id === 'pay'); } });
  const s1 = endSeason(answer(newGame(c, { seed: 7, length: 'full', house: 'plain' }), c), c), cards = s1.desk.filter(p => p.kind === 'card' && p.ref.startsWith('road-'));
  ok(cards.length >= 1, 'a road card was dealt');
  for (const p of cards) eq([p.expedition, paperChoices(s1, c, p.id).map(k => k.id)], [undefined, ['none', 'pay']], 'no trip: no expedition (the choices stay as they were, closed to a trip effect)');
});
test('(MER-168a) a trip that sees no opening is dealt nothing: one sent before the Years pass is settled by it, and a trip already home gets no card', () => {
  const c = roadWorld();
  let s = newGame(c, { seed: 7, length: 'acts', house: 'plain' });
  s = endSeason(answer(s, c), c); s = endSeason(answer(s, c), c);        // t = 2, the last season of act one
  s = outfit(s, c, HILL);
  s = endSeason(answer(s, c), c);                                         // the Years pass opens act two
  eq([s.t, s.expeditions.length, roadRefs(s).length], [3, 0, 0], 'settled by the jump: no card');
  // a trip home beside one still out: the card is for the one out, though the road leaf holds for the house either way
  const c2 = roadWorld(), rich = newGame(c2, { seed: 7, length: 'full', house: 'rich' });
  const h = { ...outfit(outfit(rich, c2, { ...HILL, cargo: { wool: 5 } }), c2, { ...HILL, agent: 'tobin', cargo: { wool: 5 } }), t: 1, desk: [] };
  h.expeditions[0].status = 'home';
  steps.drawCards(h, c2);
  eq(roadRefs(h).map(p => p.expedition), [h.expeditions[1].id], 'the card is for the trip still out');
});
test('(MER-168a) two far trips: one road card a season, the second waits for the next opening', () => {
  const c = roadWorld(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) delete k.kind; }), start = newGame(c, { seed: 7, length: 'full', house: 'rich' });   // no kind, so the pool's one-card-a-kind rule does not hide the slot's own
  const two = outfit(outfit(start, c, { ...HILL, cargo: { wool: 5 } }), c, { ...HILL, agent: 'tobin', cargo: { wool: 5 } });
  const s1 = endSeason(answer(two, c), c), s2 = endSeason(answer(s1, c), c);
  eq([roadRefs(s1).length, roadRefs(s2).length], [1, 1], 'one in each of the two seasons');
  eq(new Set([...roadRefs(s1), ...roadRefs(s2)].map(p => p.expedition)).size, 2, 'for two different trips');
  ok(s2.expeditions.every(x => x.roadCard), 'each trip is marked');
});
// ---- MER-176 (DECISIONS 2026-11-30): a road card fits where the party is, and what it did to the trip is said at once
// The Hilltown road is made four legs long (Saltmarsh on the way out and on the way back) so a stop can be ahead of the party or behind it.
const longRoad = (n = 3, edit = () => {}) => roadWorld(n, c => {
  const r = c.routes.find(q => q.id === 'harbour-hilltown'), base = r.legs[0];
  r.legs = [['harbour', 'saltmarsh'], ['saltmarsh', 'hilltown'], ['hilltown', 'saltmarsh'], ['saltmarsh', 'harbour']].map(([from, to]) => ({ ...base, from, to, seasons: 1 }));
  edit(c);
});
const roadAt = (c, leg, over = {}) => { const s = { ...sent(c), t: 1, desk: [], done: [] }; Object.assign(s.expeditions[0], { leg, status: 'out', left: 1 }, over); return s; };
const slotOf = (s, c) => { steps.drawCards(s, c); return roadRefs(s).map(p => p.ref); };
test('(MER-176) ahead stops: the leg the party is on counts, a stop behind it never does, the home city never does', () => {
  const c = longRoad(), x = leg => ({ route: 'harbour-hilltown', leg, status: 'out' });
  eq([0, 1, 2, 3].map(l => [...aheadStops(c, x(l))].sort()), [['hilltown', 'saltmarsh'], ['hilltown', 'saltmarsh'], ['hilltown', 'saltmarsh'], ['saltmarsh']]);
  eq([...aheadStops(c, { ...x(4), status: 'home' })], [], 'a trip home has no stop ahead');
});
test('(MER-176) rule i: the slot deals no card about a stop the party has passed, and one about the leg it is on', () => {
  const edit = c => { for (const k of c.cards.filter(y => y.id.startsWith('road-'))) k.when = { road: ['hilltown'] }; };
  const c = longRoad(3, edit);
  eq([slotOf(roadAt(c, 2), c).length, slotOf(roadAt(c, 1), c).length], [1, 1], 'Hilltown is the stop it has just left, or the one it rides to');
  eq(slotOf(roadAt(c, 3), c), [], 'on the last leg home from Saltmarsh a card about Hilltown is behind it');
  const s = roadAt(c, 3);
  steps.drawCards(s, c);
  eq([carried(s).length, s.expeditions[0].roadCard], [0, undefined], 'no pool card carries the trip either, and the trip keeps its claim');
});
test('(MER-176) rule i: a card names a stop still ahead of a trip on its way home only when the stop is on that leg', () => {
  const c = longRoad(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) k.when = { road: ['saltmarsh'] }; });
  eq([slotOf(roadAt(c, 3), c).length, slotOf(roadAt(c, 2), c).length], [1, 1], 'Saltmarsh is on the last leg, and on the way back');
});
// ---- MER-191 (M4h play 2 problem 5): 'there' is the leg the party is on. The Hilltown road has four legs: Harbour to Saltmarsh, Saltmarsh to Hilltown, Hilltown to Saltmarsh, Saltmarsh to Harbour.
test('(MER-191) there stops: the two ends of the leg the party is on, never the home city, and none for a trip that is home', () => {
  const c = longRoad(), x = (leg, over = {}) => ({ route: 'harbour-hilltown', leg, status: 'out', agent: 'mira', left: 1, ...over });
  eq([0, 1, 2, 3].map(l => [...thereStops(c, x(l))].sort()), [['saltmarsh'], ['hilltown', 'saltmarsh'], ['hilltown', 'saltmarsh'], ['saltmarsh']]);
  eq([...thereStops(c, x(1, { status: 'waiting' }))].sort(), ['hilltown', 'saltmarsh'], 'waiting at a stop is on the leg that leaves it');
  eq([...thereStops(c, x(4, { status: 'home' }))], [], 'a trip home is nowhere');
  eq([0, 1, 2, 3].map(l => [...thereStops(c, x(l))].every(id => aheadStops(c, x(l)).has(id))), [true, true, true, true], 'what is there is never behind the party');
});
test('(MER-191) rule i: a card about Hilltown is not dealt while Hilltown is two legs or more ahead, slot or pool, and is dealt on the leg that ends there', () => {
  const edit = c => { for (const k of c.cards.filter(y => y.id.startsWith('road-'))) k.when = { road: ['hilltown'] }; };
  const c = longRoad(3, edit);
  eq([slotOf(roadAt(c, 0), c).length, slotOf(roadAt(c, 1), c).length], [0, 1], 'Hilltown is two legs ahead at the start, and the end of the second leg');
  const s = roadAt(c, 0); steps.drawCards(s, c);
  eq([carried(s).length, s.expeditions[0].roadCard], [0, undefined], 'no pool card carries the trip either (a pool card is dealt by the same rule)');
  const pool = longRoad(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) { k.when = { road: ['hilltown'] }; k.choices = [{ id: 'none', label: 'Say nothing', now: [] }]; } });
  const p0 = roadAt(pool, 0), p1 = roadAt(pool, 1); steps.drawCards(p0, pool); steps.drawCards(p1, pool);
  eq([carried(p0).length, carried(p1).length >= 1], [0, true], 'a pool card with no trip choice follows the same leg rule');
});
test('(MER-191) rule i: a road card the party has no trip for is still dealt when its `when` holds with no road (a card dated to a season)', () => {
  const c = longRoad(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) k.when = { any: [{ road: ['hilltown'] }, { season: ['spring', 'summer', 'autumn', 'winter'] }] }; });
  const s = roadAt(c, 0); steps.drawCards(s, c);
  const dealt = s.desk.filter(p => p.kind === 'card' && p.ref.startsWith('road-'));
  ok(dealt.length > 0, 'with a trip two legs from Hilltown the dated branch still deals the card');
  eq(dealt.map(p => p.expedition), dealt.map(() => undefined), 'but no trip is carried: the road branch is not what dealt it, and a trip choice would act at a place the card is not about');
  const near = roadAt(c, 1); steps.drawCards(near, c);
  ok(near.desk.some(p => p.kind === 'card' && p.expedition), 'on the leg that ends at Hilltown the card carries the trip');
});
test('(MER-176) rule ii: the slot deals only a card with an open choice that changes the trip; with none, no slot card this season', () => {
  const c = longRoad(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) k.choices = [{ id: 'none', label: 'Say nothing', now: [{ money: -1 }] }]; });
  const s = roadAt(c, 0);
  steps.drawCards(s, c);
  eq([roadRefs(s).length, s.expeditions[0].roadCard], [0, undefined], 'cards that change only house money are not slot cards');
  const mixed = longRoad(3, x => { x.cards.find(y => y.id === 'road-1').choices = [{ id: 'none', label: 'Say nothing', now: [] }]; });
  for (let seed = 1; seed <= 6; seed++) { const m = roadAt(mixed, 0, {}); m.rng = seed * 977; ok(!slotOf(m, mixed).includes('road-1'), `seed ${seed}: the card with no trip choice is passed over`); }
});
test('(MER-176) rule ii: a choice that changes the trip counts only while it is open', () => {
  const c = longRoad(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) k.choices = [{ id: 'none', label: 'Say nothing', now: [] }, { id: 'big', label: 'Pay a great sum', now: [{ trip: { purse: -500 } }] }]; });
  const s = roadAt(c, 0);
  eq(slotOf(s, c), [], 'the one trip choice takes 500 and the party carries none');
});
test('(MER-176) rule ii: a pool card that carries a trip keeps MER-168c\'s rule: dealt with no trip choice at all', () => {
  const c = longRoad(3, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) { k.when = { road: ['saltmarsh'] }; k.choices = [{ id: 'none', label: 'Say nothing', now: [] }]; } });
  const s = roadAt(c, 0);
  steps.drawCards(s, c);
  ok(carried(s).length >= 1 && roadRefs(s).length === 0, 'a pool deal for the trip, none from the slot');
});
test('(MER-176) at most one road card is dealt for one trip in one season, slot and pool together', () => {
  const c = longRoad(6, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) delete k.kind; });
  for (let seed = 1; seed <= 8; seed++) {
    const s = roadAt(c, 1); s.rng = seed * 313;   // MER-191: on the leg that ends at Hilltown, where the cards (all about Hilltown) can be dealt
    steps.drawCards(s, c);
    eq(carried(s).filter(p => p.expedition === s.expeditions[0].id).length, 1, `seed ${seed}: one card for the trip`);
  }
  const two = longRoad(6, x => { for (const k of x.cards.filter(y => y.id.startsWith('road-'))) delete k.kind; });
  const s = { ...outfit(outfit(newGame(two, { seed: 7, length: 'full', house: 'rich' }), two, { ...HILL, cargo: { wool: 5 } }), two, { ...HILL, agent: 'tobin', cargo: { wool: 5 } }), t: 1, desk: [], done: [] };
  steps.drawCards(s, two);
  eq(new Set(carried(s).map(p => p.expedition)).size, carried(s).length, 'two trips: never two cards for one');
});
// MER-189 (M4h play 2 problem 5): the row's place is read from the card the paper is (found by its title and sender), and named only when the party is at or riding to a stop that card names
const paperCard = (c, road, stops) => { c.cards.push({ id: `paper-${road.title}`, group: 'orders', kind: 'world', from: { name: road.name, role: road.role }, title: road.title, body: 'b', when: { road: stops }, weight: 1, repeat: false, choices: [{ id: 'a', label: 'A', now: [] }], note: 'n', sources: [{ src: 'testport-fiction' }] }); return c; };
test('(MER-176, MER-189) the book says where the party is and which paper it was: at the stop it stands at, or on the way to the stop it rides to, when the card is about that stop', () => {
  const road = { title: 'A toll', name: 'A tollkeeper', role: 'Road' }, c = paperCard(longRoad(), road, ['hilltown', 'saltmarsh']), s = roadAt(c, 2, { status: 'waiting' });
  apply(s, c, { trip: { purse: 7 } }, { ...ctxOf(s), road });
  const first = s.expeditions[0].book.road.at(-1);
  eq([first.at, first.title, first.riding], ['hilltown', 'A toll', undefined], 'waiting at Hilltown');
  ok(/7 coins came into the purse \(A toll, at Hilltown\)/.test(first.text), first.text);
  Object.assign(s.expeditions[0], { leg: 2, status: 'out', left: 0 });
  apply(s, c, { trip: { purse: -2 } }, { ...ctxOf(s), road });
  const second = s.expeditions[0].book.road.at(-1);
  eq([second.at, second.riding], ['saltmarsh', true], 'riding the leg from Hilltown to Saltmarsh, on its way to a stop the card names');
  const lone = paperCard(longRoad(), { ...road, title: 'A toll at Saltmarsh' }, ['saltmarsh']), t = roadAt(lone, 0, { status: 'out', left: 0 });
  apply(t, lone, { trip: { purse: 3 } }, { ...ctxOf(t), road: { ...road, title: 'A toll at Saltmarsh' } });
  eq(t.expeditions[0].book.road.at(-1).text, '3 coins came into the purse (A toll at Saltmarsh, on the way to Saltmarsh)', 'the card is about Saltmarsh and the party rides to it');
  const hill = { ...road, title: 'A toll at Hilltown' }, w = paperCard(longRoad(), hill, ['hilltown']), far = roadAt(w, 0, { status: 'out', left: 0 });
  apply(far, w, { trip: { purse: 4 } }, { ...ctxOf(far), road: hill });
  eq([far.expeditions[0].book.road.at(-1).at, far.expeditions[0].book.road.at(-1).text], [undefined, '4 coins came into the purse (A toll at Hilltown)'], 'the party is riding to Saltmarsh and the card is about Hilltown: no place, the title alone');
});
test('(MER-176) a sale is one entry that says what was sold, to whom and for how much', () => {
  const road = { title: 'By way of Hilltown', name: 'Nikos, a broker', role: 'Hilltown' }, c = paperCard(longRoad(), road, ['hilltown']), s = roadAt(c, 2, { status: 'waiting' });
  apply(s, c, { trip: { cargo: 'wool', by: -2 } }, { ...ctxOf(s), road });
  apply(s, c, { trip: { purse: 110 } }, { ...ctxOf(s), road });
  const rows = s.expeditions[0].book.road;
  eq(rows.length, 1, 'goods out and money in from one card are one row');
  ok(/2 loads of wool sold to Nikos, a broker of Hilltown, for 110 coins \(By way of Hilltown, at Hilltown\)/.test(rows[0].text), rows[0].text);
  apply(s, c, { trip: { purse: 5 } }, { ...ctxOf(s), road: { ...road, title: 'Another card' } });
  eq(s.expeditions[0].book.road.length, 2, 'a gift from another card is its own row');
});
const ctxOf = s => ({ expedition: s.expeditions[0].id, strict: true });
test('(MER-168a) the trip effect adds and takes the trip\'s purse', () => {
  const c = roadWorld(), s = sent(c, { ...HILL, buy: [], purse: 0 });
  s.expeditions[0].purse = 20;
  apply(s, c, { trip: { purse: 7 } }, ctxOf(s));
  eq(s.expeditions[0].purse, 27);
  apply(s, c, { trip: { purse: -27 } }, ctxOf(s));
  eq(s.expeditions[0].purse, 0, 'it can take the last dinar');
});
test('(MER-168a) the trip effect adds and takes loads of a good, and the cargo never grows past what the trip set out with', () => {
  const c = roadWorld(), s = sent(c);
  apply(s, c, { trip: { cargo: 'wool', by: -3 } }, ctxOf(s));
  eq(s.expeditions[0].cargo, { wool: 7 });
  apply(s, c, { trip: { cargo: 'wool', by: 3 } }, ctxOf(s));
  eq(s.expeditions[0].cargo, { wool: 10 }, 'what was taken can be put back');
  throws(() => apply(s, c, { trip: { cargo: 'wool', by: 1 } }, ctxOf(s)), /no room for 1 more load of wool/);
  apply(s, c, { trip: { cargo: 'wool', by: -10 } }, ctxOf(s));
  eq(s.expeditions[0].cargo, {}, 'a good taken to nothing leaves the cargo');
});
test('(MER-168a) the trip effect is refused, in plain words, when the trip has too little or is not there', () => {
  const c = roadWorld(), s = sent(c);
  s.expeditions[0].purse = 4;
  throws(() => apply(s, c, { trip: { purse: -5 } }, ctxOf(s)), /The party carries 4 coins; this takes 5 coins/);
  throws(() => apply(s, c, { trip: { cargo: 'wool', by: -11 } }, ctxOf(s)), /The party carries only 10 loads of wool; this takes 11/);
  throws(() => apply(s, c, { trip: { cargo: 'salt', by: -1 } }, ctxOf(s)), /The party carries no salt/);
  throws(() => apply(s, c, { trip: { purse: 1 } }, {}), /no longer on the road/);
  throws(() => apply(s, c, { trip: { purse: 1.5 } }, ctxOf(s)), /whole number/);
  throws(() => apply(s, c, { trip: { cargo: 'tin', by: 1 } }, ctxOf(s)), /unknown good/);
  throws(() => apply(s, c, { trip: { purse: 1, extra: 2 } }, ctxOf(s)), /needs/);
  eq([s.expeditions[0].purse, s.expeditions[0].cargo], [4, { wool: 10 }], 'a refused effect changes nothing');
});
test('(MER-168a) a road card\'s choice that takes more than the trip has is closed, and the others answer it', () => {
  const c = roadWorld(), s1 = endSeason(answer(sent(c), c), c), p = roadRefs(s1)[0];
  s1.expeditions[0].purse = 10;
  throws(() => choose(s1, c, p.id, 'big'), /refused: The party carries 10 coins; this takes 500 coins/);
  const s2 = choose(s1, c, p.id, 'pay');
  eq(s2.expeditions[0].purse, 5, 'the choice moves the trip, not the house');
  eq(s2.money, s1.money, 'and the house\'s money does not move');
});
test('(MER-168a) what a road card does to a trip reaches the trip\'s return: the purse comes home and the loads left on the road are not sold', () => {
  const c = roadWorld(), run = pick => {
    let s = endSeason(answer(sent(c), c), c);
    s.expeditions[0].purse = 30;
    const p = roadRefs(s)[0];
    s = choose(s, c, p.id, pick);
    for (let i = 0; i < 12 && s.expeditions.length; i++) s = endSeason(answer(s, c), c);
    return s;
  };
  const none = run('none'), pay = run('pay'), gift = run('gift');
  eq([none.expeditions.length, pay.expeditions.length], [0, 0], 'the trip came home');
  eq([pay.money - none.money, gift.money - none.money], [-5, 7], 'the purse changed on the road is the purse that comes home');
  const drop = run('drop');
  ok(drop.money < none.money, `two loads left on the road are not sold at the far end: ${drop.money} against ${none.money}`);
});
test('(MER-168a) the paper\'s expedition and the trip\'s mark are kept through a save', () => {
  const c = roadWorld(), s1 = endSeason(answer(sent(c), c), c);
  const back = repair(JSON.parse(JSON.stringify(s1)), c);
  eq([roadRefs(back).map(p => p.expedition), back.expeditions[0].roadCard], [roadRefs(s1).map(p => p.expedition), s1.expeditions[0].roadCard]);
  const s2 = choose(back, c, roadRefs(back)[0].id, 'gift');
  eq(s2.expeditions[0].purse, s1.expeditions[0].purse + 7, 'and the loaded paper still acts on its trip');
});
test('(MER-168a) content: a trip effect with the wrong shape, an unknown good or a far list naming no stop is refused', () => {
  const bad = edit => { const c = roadWorld(1); edit(c); try { validateContent(c); return 0; } catch (e) { return e.problems.length; } };
  ok(bad(c => { c.cards.find(k => k.id === 'road-1').choices[0].now = [{ trip: { purse: 1.5 } }]; }) > 0, 'a fraction');
  ok(bad(c => { c.cards.find(k => k.id === 'road-1').choices[0].now = [{ trip: { cargo: 'tin', by: 1 } }]; }) > 0, 'an unknown good');
  ok(bad(c => { c.cards.find(k => k.id === 'road-1').choices[0].now = [{ trip: { cargo: 'wool' } }]; }) > 0, 'cargo with no count');
  ok(bad(c => { c.city.far = ['nowhere']; }) > 0, 'a far list naming no stop');
});

await done();
