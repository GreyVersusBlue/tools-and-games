// The `trip` leaf, the `outfit` effect and the cargo on the jump's settled line (ARCHITECTURE 4.12,
// MER-74): node test/trip.mjs, from Projects/Merchant/. Plain Node, no browser, no clock.
// Testport is the city; Mira is its one traveller, made plain so the road times are the table's.
import fs from 'node:fs/promises';
import { test, eq, ok, throws, done } from './lib.mjs';
import { loadContent } from '../js/data.js';
import { validateContent } from '../js/engine/content.js';
import { holds, tripOf, tripLeaf, thereStops, holdsThere } from '../js/engine/conditions.js';
import { apply } from '../js/engine/effects.js';
import { lintContent, tripFailures } from '../tools/lint-content.mjs';
import { destinations, risk, accountItem, repSentence, estimate, askOf } from '../js/engine/routes.js';
import { moneyTrail, jumpWords, trailJumpWords, seasonLines, whereIsExpedition, whereIsAgent, wherePlace } from '../js/ui/screens/ledger.js';
import { whyLine, whyOf } from '../js/engine/routes.js';
import { trail, steps } from '../js/engine/turn.js';
import { newGame, openSeason, endSeason, choose, paperChoices, outfit, view, sellHomeQuote, suggestPlan, canEndSeason, recall } from '../js/engine/index.js';
import { seasonIndex } from '../js/engine/calendar.js';
import { cityOf } from '../js/engine/state.js';
import * as M from '../js/engine/market.js';
import { writeSeason } from '../js/engine/market.js';
import * as W from '../js/engine/worth.js';

const T = await loadContent('testport', { fs });
const CAIRO = await loadContent('cairo', { fs });
const variant = (c, edit) => { const x = structuredClone(c); edit(x); return x; };
const calm = variant(T, x => {
  for (const r of x.routes) for (const l of r.legs) l.risk = 0;
  x.agents.find(a => a.id === 'mira').traits = ['honest'];
});

const leaf = is => ({ trip: { agent: 'mira', is } });
const BODY = '{agent} took {good} to {to} by way of {route}. {seasons}.';
/** A card that tells of Mira's trip in state `is`, so heavy a draw always picks it when it holds. */
const tripCard = (id, is, over = {}) => ({
  id, group: 'orders', kind: 'trade', from: { name: 'Nell the broker', role: 'Testport', seal: null },
  title: 'News of {agent}', body: BODY, when: leaf(is), weight: 1000, repeat: true,
  choices: [
    { id: 'ok', label: 'Hear it, {agent}', hint: 'About {good}.', now: [{ rep: 'partners', by: 1 }], later: [{ in: 1, do: [{ rep: 'partners', by: 0 }] }] },
    { id: 'no', label: 'Say nothing', now: [{ rep: 'partners', by: -1 }] },
  ],
  note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }], ...over,
});
const withCards = (...cards) => variant(calm, x => { x.cards.push(...cards); });
const WOOL = { agent: 'mira', route: 'harbour-hilltown', cargo: { wool: 10 }, purse: 0, contract: 'own', sell: ['wool'], buy: [] };

function answer(s, c) {
  for (const p of s.desk) {
    if (p.state !== 'open') continue;
    const ch = paperChoices(s, c, p.id).find(x => { try { choose(s, c, p.id, x.id); return true; } catch { return false; } });   // the first choice the house can take (MER-141: one that costs more than it holds is refused)
    s = choose(s, c, p.id, ch.id);
  }
  return s;
}
const step = (s, c) => (s.phase === 'interlude' ? openSeason(s, c) : endSeason(answer(s, c), c));
const game = (c = calm, over = {}) => newGame(c, { seed: 7, length: 'full', house: 'plain', ...over });
/** Plays on until `until(state)` holds, at most `max` seasons. */
function playTo(s, c, until, max = 20) { for (let i = 0; i < max && !until(s); i++) s = step(s, c); ok(until(s), 'never reached the state'); return s; }
const deskRefs = s => s.desk.map(p => p.ref);
const onDesk = (s, id) => s.desk.find(p => p.ref === id);
/** A state at the opening of the season Mira's return is on the desk, and the trip it came from. */
const homeState = () => {
  let s = outfit(game(), calm, WOOL);
  s = playTo(s, calm, q => q.desk.some(p => p.kind === 'return'));
  return s;
};

// ---- the leaf, one named case for each state
test('trip home: holds only on the opening the agent came back, and not before or after', () => {
  let s = outfit(game(), calm, WOOL);
  ok(!holds(leaf('home'), s, calm), 'on the road');
  const back = playTo(s, calm, q => q.desk.some(p => p.kind === 'return'));
  ok(holds(leaf('home'), back, calm), 'the return paper is on the desk');
  eq(holds({ trip: { agent: 'tobin', is: 'home' } }, back, calm), false, 'another agent did not come home');
  const later = step(back, calm);
  ok(!later.desk.some(p => p.kind === 'return') && !holds(leaf('home'), later, calm), 'the season after');
});
test('trip home: an agent who retires with a return paper on the desk, or is gone, has no homecoming', () => {
  const back = homeState();
  ok(holds(leaf('home'), back, calm), 'baseline: hired and home');
  const retired = variant(back, x => { x.agents.mira.hired = false; });
  ok(retired.desk.some(p => p.kind === 'return' && p.agent === 'mira'), 'the return paper is still on the desk');
  eq(tripOf(retired, calm, 'mira', 'home'), null, 'a retired agent: the leaf does not hold');
  const gone = variant(back, x => { x.agents.mira.where = 'gone'; });
  eq(tripOf(gone, calm, 'mira', 'home'), null, 'a gone agent: the leaf does not hold');
});
test('trip out: holds while an expedition of that agent is on the road, and not at home', () => {
  const s = game();
  ok(!holds(leaf('out'), s, calm), 'nothing sent');
  const sent = outfit(s, calm, WOOL);
  ok(holds(leaf('out'), sent, calm));
  eq(holds({ trip: { agent: 'tobin', is: 'out' } }, sent, calm), false, 'tobin is not on the road');
  ok(!holds(leaf('out'), homeState(), calm), 'home is not out');
});
test('trip ready: hired, at home, on no expedition, with something to carry', () => {
  const s = game();
  ok(holds(leaf('ready'), s, calm));
  ok(!holds(leaf('ready'), outfit(s, calm, WOOL), calm), 'on the road');
  ok(!holds(leaf('ready'), variant(s, x => { x.agents.mira.hired = false; }), calm), 'not hired');
  // `where` says 'road' for an agent who is out, so the expedition list is checked on its own too: a state
  // that says the agent is home while an expedition of theirs is out (a hand-edited save) is not 'ready'
  ok(!holds(leaf('ready'), variant(outfit(s, calm, WOOL), x => { x.agents.mira.where = 'harbour'; x.stock.wool = 5; }), calm), 'out, whatever `where` says');
  ok(!holds(leaf('ready'), variant(s, x => { x.stock = {}; }), calm), 'nothing to carry, so no plan');
  ok(!holds(leaf('ready'), variant(s, x => { x.agents.mira.trust = -2; }), calm), 'a person about to leave takes no trip');
});
test('trip: a malformed leaf throws, and a leaf in a letter is a schema error', () => {
  const s = game();
  throws(() => holds({ trip: { agent: 'mira' } }, s, calm), /trip is/);
  throws(() => holds({ trip: { agent: 'mira', is: 'gone' } }, s, calm), /trip is/);
  throws(() => holds({ trip: { agent: 'mira', is: 'out', by: 1 } }, s, calm), /unknown key/);
  const bad = variant(calm, x => { x.letters[0].when = leaf('out'); });
  ok(problems(bad).some(m => /reads its own expedition/.test(m)), problems(bad).join('\n'));
});

// ---- the words
test('{to} {good} {route} {seasons} {agent} are filled from the expedition on the road', () => {
  const c = withCards(tripCard('trip-out', 'out'));
  let s = outfit(game(c), c, WOOL);
  s = playTo(s, c, q => onDesk(q, 'trip-out'));
  const p = onDesk(s, 'trip-out'), v = view(s, c).cards[p.id];
  const out = seasonIndex(s, c) - s.expeditions[0].sent;
  eq(v.body, `Mira took wool to Hilltown by way of Harbour to Hilltown. ${out === 1 ? 'one season' : `${['no', 'one', 'two', 'three', 'four'][out]} seasons`}.`);
  eq([v.title, v.choices.ok.label, v.choices.ok.hint], ['News of Mira', 'Hear it, Mira', 'About wool.']);
  ok(![v.title, v.body, v.choices.ok.label, v.choices.ok.hint].some(t => /\{(agent|to|good|route|seasons)\}/.test(t)), 'no slot is left');
});
test('{to} and {good} on a homecoming are read back from the return, and {seasons} is how long it took', () => {
  const c = withCards(tripCard('trip-home', 'home'));
  let s = outfit(game(c), c, WOOL);
  const sent = seasonIndex(s, c);
  s = playTo(s, c, q => onDesk(q, 'trip-home'));
  const took = seasonIndex(s, c) - sent;
  const v = view(s, c).cards[onDesk(s, 'trip-home').id];
  ok(took >= 4, `hilltown is two legs each way (took ${took})`);
  eq(v.body, `Mira took wool to Hilltown by way of Harbour to Hilltown. ${['no', 'one', 'two', 'three', 'four', 'five', 'six'][took]} seasons.`);
});
test('a trip that turned back is told as the place it turned at, not the place it was bound for', () => {
  const c = withCards(tripCard('trip-home', 'home'));
  const s = homeState();
  const back = variant(s, x => {
    const p = x.desk.find(q => q.kind === 'return');
    p.data.trip.to = 'saltmarsh';
    p.data.headline = 'Words that name no stop at all.';   // the facts are read, never the sentence
  });
  eq(tripOf(back, calm, 'mira', 'home').to, 'saltmarsh');
  ok(c);
});
test('{to} and {seasons} on a ready card are the nearest stop the house has goods for and the way there and back', () => {
  const c = withCards(tripCard('trip-ready', 'ready'));
  const s = playTo(game(c), c, q => onDesk(q, 'trip-ready'));
  const t = tripOf(s, c, 'mira', 'ready');
  const hit = destinations(s, c, c.agents[0]).find(d => d.stop === 'hilltown');
  eq([t.to, t.good, t.seasons], ['hilltown', 'wool', hit.seasons]);
  const v = view(s, c).cards[onDesk(s, 'trip-ready').id];
  ok(v.body.startsWith('Mira took wool to Hilltown'), v.body);
});
test('a card sent out while it lay on the desk is filled from the trip the agent is on now', () => {
  const c = withCards(tripCard('trip-ready', 'ready'));
  let s = playTo(game(c), c, q => onDesk(q, 'trip-ready'));
  s = outfit(s, c, WOOL);
  eq(tripOf(s, c, 'mira', 'ready'), null);
  ok(view(s, c).cards[onDesk(s, 'trip-ready').id].body.startsWith('Mira took wool to Hilltown'));
});

// ---- never drawn when no expedition matches
test('a card with a trip leaf is never drawn while no expedition matches, however heavy it is', () => {
  const c = withCards(tripCard('trip-out', 'out'), tripCard('trip-home', 'home', { group: 'gifts' }));
  let s = game(c);
  for (let i = 0; i < 10 && s.phase !== 'recall'; i++) {
    eq(deskRefs(s).filter(r => r.startsWith('trip-')), [], `season ${i}`);
    s = step(s, c);
  }
});
test('the same cards are drawn once an expedition matches', () => {
  const c = withCards(tripCard('trip-out', 'out'), tripCard('trip-home', 'home', { group: 'gifts' }));
  const out = playTo(outfit(game(c), c, WOOL), c, q => onDesk(q, 'trip-out'));
  ok(out.expeditions.length === 1);
  const home = playTo(outfit(game(c), c, WOOL), c, q => onDesk(q, 'trip-home'));
  ok(home.desk.some(p => p.kind === 'return'), 'the homecoming card comes with the return');
});

// ---- the outfit effect
test('outfit moves no money and changes nothing in the state', () => {
  const s = game();
  const before = structuredClone(s);
  apply(s, calm, { outfit: 'mira', contract: 'qirad' });
  eq(s, before);
});
test('outfit through a choice: the choice is taken, the money stays, and nothing is on the road yet', () => {
  const card = tripCard('trip-ready', 'ready', { choices: [
    { id: 'send', label: 'Send {agent}', now: [{ outfit: 'mira', contract: 'own' }], later: [{ in: 1, do: [{ rep: 'partners', by: 0 }] }] },
    { id: 'wait', label: 'Not yet', now: [{ rep: 'partners', by: -1 }] },
  ] });
  const c = withCards(card);
  let s = playTo(game(c), c, q => onDesk(q, 'trip-ready'));
  const money = s.money, id = onDesk(s, 'trip-ready').id;
  s = choose(s, c, id, 'send');
  eq([s.money, s.expeditions.length], [money, 0]);
});
test('outfit is refused for an agent who is on the road, not hired, or given a contract that does not exist', () => {
  const sent = outfit(game(), calm, WOOL);
  throws(() => apply(sent, calm, { outfit: 'mira', contract: 'own' }), /not free to be sent out/);
  throws(() => apply(variant(game(), x => { x.agents.mira.hired = false; }), calm, { outfit: 'mira', contract: 'own' }), /not free/);
  throws(() => apply(game(), calm, { outfit: 'mira', contract: 'loan' }), /no contract called "loan"/);
  throws(() => apply(game(), calm, { outfit: 'nobody', contract: 'own' }), /unknown agent/);
});
test('outfit in a later entry is a schema error: the sheet opens when the choice is made', () => {
  const c = withCards(tripCard('trip-ready', 'ready', { choices: [
    { id: 'send', label: 'Send', now: [{ rep: 'partners', by: 1 }], later: [{ in: 1, do: [{ outfit: 'mira', contract: 'own' }] }] },
    { id: 'wait', label: 'Not yet', now: [{ rep: 'partners', by: -1 }] },
  ] }));
  ok(problems(c).some(m => /only in a card choice's now list/.test(m)), problems(c).join('\n'));
});

// ---- the schema
const problems = c => { try { validateContent(c); return []; } catch (e) { return (e.problems ?? [{ message: e.message }]).map(p => `${p.path}: ${p.message}`); } };
test('schema: a card with a trip leaf and slots is valid', () => eq(problems(withCards(tripCard('trip-out', 'out'))), []));
test('schema: slots with no trip leaf have nothing to fill them', () => {
  const c = withCards(tripCard('trip-out', 'out', { when: { season: ['spring'] } }));
  ok(problems(c).some(m => /no trip leaf to fill them/.test(m)), problems(c).join('\n'));
});
test('schema: the trip leaf stands alone or inside the top-level all, never inside any', () => {
  eq(problems(withCards(tripCard('a', 'out', { when: { all: [{ season: ['spring', 'summer'] }, leaf('out')] } }))), []);
  const c = withCards(tripCard('a', 'out', { when: { any: [leaf('out'), { season: ['spring'] }] } }));
  ok(problems(c).some(m => /stand alone in "when"/.test(m)), problems(c).join('\n'));
  eq(tripLeaf({ all: [leaf('home')] }), { agent: 'mira', is: 'home' });
});
test('schema: a trip leaf names a real agent and one of home, out, ready', () => {
  ok(problems(withCards(tripCard('a', 'out', { when: { trip: { agent: 'nobody', is: 'out' } } }))).some(m => /nobody/.test(m)));
  ok(problems(withCards(tripCard('a', 'out', { when: { trip: { agent: 'mira', is: 'gone' } } }))).length > 0);
});

// ---- the lint rule (9)
const plainCard = (body, when) => tripCard('plain', 'out', { title: 'A note', body, when: when ?? { season: ['spring'] }, choices: [{ id: 'ok', label: 'Fine', now: [{ rep: 'partners', by: 1 }], later: [{ in: 1, do: [{ rep: 'partners', by: 0 }] }] }, { id: 'no', label: 'No', now: [{ rep: 'partners', by: -1 }] }] });
const rule9 = (card, c = calm) => tripFailures(c, card);
test('rule 9: a card naming an agent and a stop with no trip leaf fails, and says who and where', () => {
  const f = rule9(plainCard('Mira has been to Hilltown and says the road is bad.'));
  eq(f.length, 1);
  ok(/names Mira and "Hilltown" but has no trip leaf/.test(f[0].message), f[0].message);
});
test('rule 9: an agent and a road word fail too; an agent alone, or a stop alone, does not', () => {
  eq(rule9(plainCard('Mira says the caravan is late.')).length, 1);
  eq(rule9(plainCard('Mira would like a raise.')), []);
  eq(rule9(plainCard('Wool is dear in Hilltown this spring.')), []);
});
test('rule 9: the home city is not a place of a trip', () => eq(rule9(plainCard('Mira is at home in Harbour.')), []));
test('rule 9: a card with the leaf may not write a stop, only use {to} and {route}', () => {
  eq(rule9(plainCard('{agent} went to {to}.', leaf('out'))), []);
  const f = rule9(plainCard('{agent} went to Hilltown.', leaf('out')));
  ok(/writes the place "Hilltown"/.test(f[0].message), JSON.stringify(f));
});
test('rule 9 fails the run (MER-75): lintContent reports it with no flag, and the CLI exits 1 on a card that breaks it', async () => {
  const c = withCards(plainCard('Mira has been to Hilltown.'));
  eq(lintContent(c, { banned: [] }).filter(f => f.rule === 9 && f.path === 'cards[plain]').length, 1);
  eq(lintContent({ ...c, cityId: 'cairo' }, { banned: [] }).filter(f => f.rule === 9 && f.path === 'cards[plain]').length, 1, 'no exemption for a card that is not on the list');
  const { spawnSync } = await import('node:child_process');
  const url = new URL('../tools/lint-content.mjs', import.meta.url);
  const run = (...a) => spawnSync(process.execPath, [url.pathname.replace(/^\/([A-Za-z]:)/, '$1'), ...a], { encoding: 'utf8' });
  const r = run('cairo');
  eq(r.status, 0, r.stdout + r.stderr);
  ok(!/rule 9/.test(r.stdout), 'cairo has no rule 9 failure');
  eq(run('cairo', '--trip-warn').status, 1, 'the old flag is gone, and an unknown option fails');
});
test('rule 9: only the two named cards are exempt, and by city', () => {
  const card = plainCard('Mira has been to Hilltown.');
  eq(rule9({ ...card, id: 'first-expedition' }, { ...calm, cityId: 'cairo' }), []);
  eq(rule9({ ...card, id: 'first-expedition' }, { ...calm, cityId: 'testport' }).length, 1);
  eq(rule9({ ...card, id: 'bridge-toll' }, { ...calm, cityId: 'testport' }), []);
  eq(rule9({ ...card, id: 'bridge-toll' }, { ...calm, cityId: 'cairo' }).length, 1);
});

// ---- the cargo on the jump's settled line
test('the jump\'s settled line carries the cargo the expedition was sent with, for a trip that came home and one that was lost', () => {
  const lineFor = (c, seed) => {
    let s = game(c, { length: 'acts', seed });
    s = step(s, c);
    s = outfit(s, c, WOOL);
    s = playTo(s, c, q => q.phase === 'interlude' || q.phase === 'recall', 6);
    return view(s, c).interlude?.settled[0];
  };
  const home = lineFor(calm, 7);
  eq([home.result, home.cargo], ['home', { wool: 10 }]);
  // every roll of the jump is a loss, and the first seed whose trip is still on the road at the jump is the one we read
  const doomed = variant(calm, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.95; x.city.jump = { wholeLoss: 1, survivesWhole: 1 }; });
  const lost = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(seed => lineFor(doomed, seed)).find(l => l?.result === 'lost');
  ok(lost, 'no seed lost it at the jump');
  eq(lost.cargo, { wool: 10 });
});

// ---- MER-172: a trip the years pass took a loss on gets its own 'lost' paper, as one lost on the season desk does
test('MER-172: a trip lost inside the Years pass leaves a lost paper with the account, and the settled line points to it; a part loss leaves one too', () => {
  const atJump = (c, seed, plan = WOOL) => {
    let s = game(c, { length: 'acts', seed });
    s = step(s, c);
    s = outfit(s, c, plan);
    s = playTo(s, c, q => q.phase === 'interlude' || q.phase === 'recall', 6);
    return s.phase === 'interlude' ? s : null;
  };
  const hard = (jump) => variant(calm, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.95; x.city.jump = jump; });
  const whole = hard({ wholeLoss: 1, survivesWhole: 1 });
  const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(sd => atJump(whole, sd)).find(q => q && view(q, whole).interlude.settled.some(l => l.result === 'lost'));
  ok(s, 'no seed lost a trip at the jump');
  const line = view(s, whole).interlude.settled.find(l => l.result === 'lost');
  const paper = s.desk.find(p => p.kind === 'lost');
  ok(paper, 'the desk has a lost paper');
  eq(line.paper, true, 'the page points to the paper');
  // MER-177: the account also names the toll the trip paid before the road took its share, so the labels are read as an ordered subset
  const labels = paper.data.lines.map(r => r.label);
  eq(['Sent out', 'Sold first', 'Lost', 'Came back'].filter(l => labels.includes(l)), ['Sent out', 'Sold first', 'Lost', 'Came back'], 'the account: what went out, what was lost, what came back');
  ok(labels.indexOf('Sent out') < labels.indexOf('Sold first') && labels.indexOf('Sold first') < labels.indexOf('Lost') && labels.indexOf('Lost') < labels.indexOf('Came back'), labels.join(', '));
  const row = l => paper.data.lines.find(r => r.label === l).text;
  ok(/10 loads of wool/.test(row('Sent out')) && /wool/.test(row('Sold first')) && /coins/.test(row('Lost')), JSON.stringify(paper.data.lines));
  ok(/was lost on the way/.test(paper.data.headline) && paper.data.whole === true, paper.data.headline);
  // a part loss: the trip goes on, and the years pass settles it home with the paper of what the road took beside its return
  const part = variant(calm, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.5; x.city.jump = { wholeLoss: 0, partial: [0.5, 0.5] }; });
  const q = Array.from({ length: 40 }, (_, i) => i + 1).map(sd => atJump(part, sd, { ...WOOL, sell: [] })).find(z => z && view(z, part).interlude.settled.some(l => l.result === 'home' && l.paper));
  ok(q, 'no seed lost part of a load at the jump');
  const pp = q.desk.filter(p => p.kind === 'lost').at(-1);   // the jump's paper is the last one put
  eq([pp.data.whole, pp.data.lines.map(r => r.label).includes('The rest'), pp.data.lines.map(r => r.label).includes('Goes on')], [false, true, false], 'a party the years carried home does not "go on" (MER-177)');
  ok(q.desk.some(p => p.kind === 'return'), 'its return paper is there too');
  eq(view(q, part).interlude.settled.find(l => l.result === 'home').paper, true);
});

test('MER-172: "Take 20 dinars from {agent}\'s next pay" takes at most the loss it answers, and says the number it takes', async () => {
  const cairo = await loadContent('cairo', { fs });
  const entry = cairo.returns.find(e => e.id === 'return-loss-forgive');
  const trip = { agent: 'ali', to: 'damascus', good: 'pepper', seasons: 3, from: 'cairo' };
  const dock = loss => askOf(cairo, entry, trip, loss).choices.find(c => c.id === 'dock');
  const money = c => c.now.find(e => e.money !== undefined).money;
  eq([money(dock(7)), /Take 7 dinars/.test(dock(7).label)], [7, true], 'a 7-dinar loss takes 7');
  eq([money(dock(20)), money(dock(300)), money(dock(null))], [20, 20, 20], 'a loss of 20 or more, or none given, keeps the entry\'s 20');
  ok(/Take 20 dinars/.test(dock(300).label), dock(300).label);
  eq(money(dock(1)), 1);
});

// ---- MER-119: the account adds up, the return inside the years-pass page, the rest line
/** Hilltown also sells salt, so a plan may send money and name a good to bring back (as test/routes.mjs does). */
const salty = variant(calm, x => { x.stops.find(s => s.id === 'hilltown').sells.salt = { base: 6, depth: 40 }; });
const SALTED = { ...WOOL, buy: ['salt'] };
const noToll = c => variant(c, x => { for (const l of x.routes.find(r => r.id === 'harbour-hilltown').legs) l.toll = 0; });
/** Plays a plan to its return paper. A trip that never comes home as a return (lost whole) gives null. */
function returnOf(c, plan, seed = 7) {
  let s = outfit(game(c, { seed }), c, plan);
  const seen = new Set(s.desk.map(p => p.id));
  for (let i = 0; i < 20 && s.phase !== 'recall' && s.phase !== 'ended'; i++) {
    s = step(s, c);
    const paper = s.desk.find(p => p.kind === 'return' && !seen.has(p.id));
    if (paper) return paper.data;
  }
  return null;
}
/** The rows a child adds up: every row with an amount and no detail, but the Profit (or Loss) row they come to. */
const sums = d => d.account.filter(r => Number.isFinite(r.amount) && !r.detail && r.label !== 'Profit' && r.label !== 'Loss');
const total = d => sums(d).reduce((n, r) => n + r.amount, 0);
const casesOfTrips = () => {
  const qirad = noToll(variant(salty, x => { x.city.contracts = { qirad: { agentShare: [1, 3] } }; }));
  const prepaid = variant(salty, x => { x.agents.find(a => a.id === 'mira').traits = ['honest']; });
  const lossy = variant(salty, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.5; });
  return [
    { name: 'own, goods only', c: salty, plan: WOOL },
    { name: 'own, goods and money bought back', c: salty, plan: { ...SALTED, purse: 60 } },
    { name: 'qirad', c: qirad, plan: { ...SALTED, contract: 'qirad', partners: 100, purse: 100 } },
    { name: 'prepaid wage', c: prepaid, plan: { ...WOOL, prepay: true }, ready: s => { s.agents.mira.memory.push({ at: 0, kind: 'unfair' }, { at: 1, kind: 'unfair' }); } },
    { name: 'a trip that lost goods', c: lossy, plan: SALTED, many: true },
  ];
};
function playedAccounts() {
  const rows = [];
  for (const k of casesOfTrips()) {
    for (const seed of k.many ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] : [7]) {
      let s = game(k.c, { seed });
      if (k.ready) k.ready(s);
      s = outfit(s, k.c, k.plan);
      if (!s.expeditions.length) continue;
      const seen = new Set(s.desk.map(p => p.id));
      let d = null;
      for (let i = 0; i < 20 && !d && s.phase !== 'recall' && s.phase !== 'ended'; i++) { s = step(s, k.c); d = s.desk.find(p => p.kind === 'return' && !seen.has(p.id))?.data ?? null; }
      if (d) rows.push({ at: `${k.name}/${seed}`, d, lost: d.account.some(r => r.label === 'Lost') });
    }
  }
  return rows;
}
test('MER-119 (1) the account adds up: the rows that carry an amount come to the Profit row to the dinar, on own, prepaid, qirad and a loss', () => {
  const rows = playedAccounts();
  const kinds = new Set(rows.map(r => r.at.split('/')[0]));
  eq([...kinds].sort(), ['a trip that lost goods', 'own, goods and money bought back', 'own, goods only', 'prepaid wage', 'qirad']);
  ok(rows.some(r => r.lost), 'no played trip lost goods and came home');
  for (const { at, d } of rows) {
    const last = d.account.at(-1);
    eq(total(d), last.amount, `${at}: the rows add up to the ${last.label} row`);
    eq(last.amount, d.houseNet, `${at}: and the Profit row is the headline's number`);
  }
});
test('MER-119 (1) the first row is what the house paid for what it sent: the warehouse goods at the price the sheet used, goods bought and the money', () => {
  const d = returnOf(salty, WOOL);
  const s = outfit(game(salty), salty, WOOL);
  const x = s.expeditions[0];
  eq(d.account[0].label, 'Sent out');
  eq(d.account[0].amount, -(x.staked.house + x.staked.partners), 'the stake the house and its partners put out');
  ok(d.account[0].amount < 0, 'ten loads of wool cost something');
  ok(d.account.some(r => r.label === 'Back home') && d.account.some(r => /wage$/.test(r.label)), 'the other sums are there');
});

/** Testport's acts are three seasons long, so every road is settled by quotes at the jump. These calendars end act one at season
    `end` and open the next six seasons later, so a trip sent at the start is either still on the road when the years pass
    (`quoted`) or home at the closing into them. Found by condition, as layout.mjs's playUntil does, so a change of road or
    calendar moves nothing here. */
const withActEnd = (c, end) => variant(c, x => { x.calendar.lengths.acts.acts = [{ from: 0, to: end }, { from: end + 6, to: end + 8 }]; });
const SALT_BACK = { ...SALTED };
/** Plays SALT_BACK from the first season to the page between acts and opens the house: { line, paper, s } for the first calendar and
    seed `want` accepts, or null. */
function jumpedTrip(want, { seeds = [7, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12], hopedHigh = false, plan = SALT_BACK } = {}) {
  for (const end of [1, 2, 3, 4, 5, 6, 7, 8]) for (const seed of seeds) {
    const c = withActEnd(salty, end);
    let s = outfit(game(c, { length: 'acts', seed }), c, plan);
    // `hopedHigh`: the sheet hoped for a home price 40 percent over the one the estimate carries (a hope written when home's price
    // stood higher). Since MER-121b the estimate and `jump` read the same price, so a jump return's home price is no longer a gap
    // cause of its own and its why never names one; the sentences below are about the cases where the hope was off.
    if (hopedHigh) for (const x of s.expeditions) {
      x.hope.home.salt = Math.round(x.hope.home.salt * 1.4);
      const was = x.hope.homeValue.salt; x.hope.homeValue.salt = Math.round(was * 1.4);   // the dinars the sheet hoped the loads would count for (MER-148), which the gap is read from
      x.hope.net += x.hope.homeValue.salt - was; x.hoped = x.hope.net;   // and the net it hoped is that much higher
    }
    let before = s;
    for (let i = 0; i < 20 && s.phase !== 'interlude' && s.phase !== 'recall'; i++) { before = s; s = step(s, c); }
    if (s.phase !== 'interlude') continue;
    const line = view(s, c).interlude.settled[0];
    if (line?.result !== 'home' || !want(line, s, c, before)) continue;
    const paper = openSeason(s, c).desk.find(p => p.kind === 'return');
    if (paper) return { c, line, paper, s, end, before };
  }
  return null;
}
test('MER-119 (2) a trip settled in the years-pass page carries its hoped line there, the number and the sentence its paper gives', () => {
  for (const quoted of [true, false]) {
    const j = jumpedTrip(l => l.quoted === quoted && l.why);
    ok(j, `no calendar settled a trip with quoted ${quoted}`);
    eq([j.line.hoped, j.line.why], [j.paper.data.hoped, j.paper.data.why], `quoted ${quoted}: the page and the paper say the same`);
    ok(Number.isFinite(j.line.hoped) && typeof j.line.why === 'string', 'the line carries both');
  }
});
test('MER-119 (2) a party home before the years passed: its why names the price in the season it came home, not the one after the jump', () => {
  // the price the house read in the season it came home differs from the one after the closing into the next act
  const j = jumpedTrip((l, s, c, before) => {
    if (l.quoted) return false;
    const home = cityOf(c, 'market').home;
    return M.truePrice(before, c, home, 'salt') !== M.truePrice(s, c, home, 'salt') && / at home in /.test(l.why ?? '');
  }, { hopedHigh: true });
  ok(j, 'no seed had a home price that moved across the jump with a home price in its why');
  const from = j.s.log.findLast(e => e.kind === 'jump').from, home = cityOf(j.c, 'market').home;
  // the price of the closing season, read from the state before that closing; the market is reset to the next act's by the jump
  const then = M.truePrice(j.before, j.c, home, 'salt'), after = M.truePrice(j.s, j.c, home, 'salt');
  const d = j.paper.data;
  ok(then !== after, 'the two prices differ');
  ok(new RegExp(`^Salt fetched ${then} at home in ${writeSeason(j.c, from)}, when Mira was back, `).test(d.why), `${d.why} (it was ${then} then and ${after} after the jump)`);
  ok(!/by the time/.test(d.why), d.why);
});
test('MER-121b a return the jump settles is worth what Sell pays for it on the market the jump\'s reset leaves, the one the ledger shows that season, quoted or not', () => {
  // `jump` settles a party before it resets the markets (step 4), so a return valued at the market as it stood read the price of the
  // closing before: 33 of 33 jump returns were off from the ledger, 29 of 29 ordinary ones right (MER-121b). The paper's "worth" and
  // its cargo value are the goods at the price the new act opens with, which is the price the ledger writes for that season.
  let compared = 0;
  for (const quoted of [true, false]) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const j = jumpedTrip(l => l.quoted === quoted, { seeds: [seed] });
    if (!j || !Object.keys(j.paper.data.goodsBack).length) continue;
    const home = cityOf(j.c, 'market').home, to = j.s.log.findLast(e => e.kind === 'jump').to;
    const worth = j.paper.data.cargoValue;
    // the season the act opens in: the house opened on the desk the reset market gives, and Sell in the warehouse quotes the loads there. What the paper counts them at
    // is what Sell would pay for them (MER-148, M4f play problem 1): the run, each load behind the one before and the broker's cut off, behind what the warehouse held of the good.
    const opened = openSeason(j.s, j.c);
    let ledger = 0;
    for (const [g, n] of Object.entries(j.paper.data.goodsBack)) {
      const held = opened.stock[g] ?? 0;
      ok(held >= n, `${g}: the warehouse holds the ${n} loads that came home (${held})`);
      ledger += sellHomeQuote(opened, j.c, g, held).got - (held > n ? sellHomeQuote(opened, j.c, g, held - n).got : 0);
    }
    eq(worth, ledger, `seed ${seed}, calendar ending ${j.end}, quoted ${quoted}: the paper says worth ${worth}, what Sell pays for them that season is ${ledger}`);
    compared++;
  }
  ok(compared >= 3, `${compared} jump returns with goods were compared`);
});
test('MER-119 (2) a trip settled by quotes says so, and does not say the party was back when the price was read', () => {
  const j = jumpedTrip((l, s, c) => l.quoted && / at home, /.test(l.why ?? ''), { hopedHigh: true });
  ok(j, 'no calendar had a quoted trip whose why names a home price');
  const d = j.paper.data;
  ok(/^The years passed before Mira was home, so salt was counted at \d+( a load)? at home, (not|more than|less than) the \d+( a load)? we hoped for\.( The first load stood at \d+; the broker's cut and the price falling load by load took the rest\.)?$/.test(d.why), d.why);
  ok(!/by the time|was back/.test(d.why), d.why);
  eq(j.line.why, d.why);
});

// the words the engine writes on a paper; a card's choice "Let {agent} rest a season" is the player's to pick, not a claim about the agent
const engineWords = d => [d.headline, d.route, d.account, d.why, d.orderLine, d.agentLine];
const REST = /wants to rest|rest a season/i;   // the line MER-119 took out
test('MER-119 (3) the paper does not say the agent wants to rest, because nothing makes her: the sheet sends her the season she is home', () => {
  const c = salty;
  let s = outfit(game(c), c, WOOL);
  s = playTo(s, c, q => q.desk.some(p => p.kind === 'return'));
  const paper = s.desk.find(p => p.kind === 'return');
  eq('agentLine' in paper.data, false, 'the return paper carries no line about resting');
  ok(!REST.test(JSON.stringify(engineWords(paper.data))), 'no word about resting anywhere on the paper');
  const again = outfit(s, c, WOOL);
  eq(again.expeditions.length, 1, 'the engine sends her at once, so a line that said she would rest would be false');
  // and the page between acts does not say it either
  const j = jumpedTrip(l => !!l.why);
  ok(j && !REST.test(JSON.stringify(view(j.s, j.c).interlude)) && !REST.test(JSON.stringify(engineWords(j.paper.data))));
});

// ---- MER-125: years pass names what came back; the opening cost; the ledger across the jump; the lost galley's loss; plain good-name words
const COUNT_WORD = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

test('MER-125 (1) a settled line names what came back, goods and money, the seasons the account counts, for a trip settled by quotes and one home before the years passed', () => {
  // the salt plan brings goods home and the wool plan sells for money, so both halves of "what came back" are read
  for (const [quoted, plan] of [[true, SALT_BACK], [false, SALT_BACK], [true, WOOL], [false, WOOL]]) {
    const j = jumpedTrip(l => l.quoted === quoted, { plan });
    ok(j, `no calendar settled a trip with quoted ${quoted}`);
    const { line, paper } = j;
    // the goods that came back are the paper's own goods, and the money is the "Back home" row's money part
    ok(plan === SALT_BACK ? Object.keys(line.back.goods).length > 0 : line.back.money > 0, `quoted ${quoted}: the plan brought something home`);
    eq(line.back.goods, paper.data.goodsBack, `quoted ${quoted}: the goods on the line are the goods on the paper`);
    const row = paper.data.account.find(r => r.label === 'Back home');
    const goodsWorth = paper.data.cargoValue;
    eq(line.back.money, row.amount - goodsWorth, `quoted ${quoted}: the money on the line is what the paper's Back home row holds beyond the goods`);
    // the seasons the line counts are the seasons the paper's account counts
    ok(paper.data.route.includes(`${COUNT_WORD[line.seasons]} seasons`), `quoted ${quoted}: the line says ${line.seasons}, the paper says "${paper.data.route}"`);
  }
  // a trip home before the years passed came back in the season it names: sent in season 0, away `seasons` counting the season it left in (MER-140), back by the closing of `from`
  const j = jumpedTrip(l => l.quoted === false);
  eq(j.line.seasons - 1, j.s.log.findLast(e => e.kind === 'jump').from, 'the season the line counts to is the one the why sentence names');
});

test('MER-140 (1) the years-pass page and the paper give a settled trip\'s length as the sheet counted it, "about N seasons", whether it was home before the years passed or settled by quotes', () => {
  // the line used to say `out` (the closings away) and so one season short of the sheet's five or six; seven calendars, three seeds each
  let quoted = 0, home = 0;
  for (let end = 1; end <= 7; end++) for (const seed of [7, 1, 2]) {
    const c = withActEnd(salty, end);
    const s0 = game(c, { length: 'acts', seed });
    const sheet = estimate(s0, c, SALT_BACK).seasons;
    let s = outfit(s0, c, SALT_BACK);
    for (let i = 0; i < 20 && s.phase !== 'interlude' && s.phase !== 'recall'; i++) s = step(s, c);
    const line = s.phase === 'interlude' ? view(s, c).interlude.settled[0] : null;
    if (line?.result !== 'home') continue;
    eq(line.seasons, sheet, `end ${end}, seed ${seed}, quoted ${line.quoted}: the page counts the sheet's seasons`);
    const paper = openSeason(s, c).desk.find(p => p.kind === 'return');
    if (paper) ok(paper.data.route.includes(`${COUNT_WORD[sheet]} seasons`), `the paper's road line agrees: ${paper.data.route}`);
    line.quoted ? quoted++ : home++;
  }
  ok(quoted >= 6 && home >= 1, `${quoted} settled by quotes and ${home} home before the years passed were compared`);
});

test('MER-140 (3) the Accounts paper says "+1 coin" and "\u22121 coin" for one, and "coins" for the rest', () => {
  const says = n => accountItem(game(), calm, { do: [{ money: n }], from: 'x/y' }).changes;
  eq([says(1), says(-1), says(2), says(-12)], [['+1 coin'], ['\u22121 coin'], ['+2 coins'], ['\u221212 coins']]);
});

test('MER-125 (3) the money the house carries into the next years is the money on the first desk after the jump, over every calendar and seed that settles a trip', () => {
  let seen = 0;
  for (const end of [1, 2, 3, 4, 5, 6, 7, 8]) for (const seed of [7, 1, 2, 3, 4, 5, 6, 8]) {
    const c = withActEnd(salty, end);
    let s = outfit(game(c, { length: 'acts', seed }), c, SALT_BACK);
    for (let i = 0; i < 20 && s.phase !== 'interlude' && s.phase !== 'recall'; i++) s = step(s, c);
    if (s.phase !== 'interlude') continue;
    const carried = view(s, c).interlude.money;
    eq(carried, s.money, `end ${end} seed ${seed}: the page's figure is the state's`);
    eq(openSeason(s, c).money, carried, `end ${end} seed ${seed}: opening the house changed the money with no paper to say why`);
    seen++;
  }
  ok(seen >= 6, `${seen} jumps were compared`);
});

test('MER-125 (4) the ledger shows the jump as one line after the season it followed, with its years and the cash the trips brought in, and the season keeps its own figure', () => {
  const j = jumpedTrip(l => l.result === 'home');
  ok(j, 'no jump with a trip home');
  const jump = j.s.log.findLast(e => e.kind === 'jump'), at = j.s.log.findLast(e => e.kind === 'season');
  const trail = moneyTrail(j.c, j.s.log), last = trail.at(-1);
  eq([last.at, last.after.years, last.after.net, last.after.trips, last.after.change], [jump.from, jump.years, jump.net, jump.trips, jump.change], 'right after the jump the last row carries it');
  eq(jump.net, jump.settled.reduce((n, l) => n + l.houseNet, 0), 'the figure is what the page between the acts adds up');
  eq(last.change + last.after.change, at.change, 'the season and the jump add up to what the book wrote');
  ok(jump.net !== 0 && last.change === at.change - jump.change, 'the trips made or cost the house something and the jump\'s change is out of the season');   // goods count at what Sell would pay (MER-148), which can leave this small trip a loss
  ok(jumpWords(last.after).startsWith(`${jump.years === 1 ? 'A year' : `${jump.years} years`} passed. ${jump.net > 0 ? `The trips made ${jump.net} dinars for the house.` : `The trips cost the house ${-jump.net} dinars.`}`), jumpWords(last.after));
  // the new act's seasons arrive as they close, and the jump line stays between the old season and the new
  const next = step(step(j.s, j.c), j.c);
  const t2 = moneyTrail(j.c, next.log);
  eq(t2.length, Math.min(4, next.log.filter(e => e.kind === 'season').length));
  const k = t2.findIndex(r => r.after);
  ok(k >= 0 && k < t2.length - 1 && t2[k].at === jump.from && t2.at(-1).at >= jump.to, `the new season closes after the jump line: ${JSON.stringify(t2.map(r => [r.at, !!r.after]))}`);
  eq(t2.reduce((n, r) => n + r.change + (r.after?.change ?? 0), 0), next.log.filter(e => e.kind === 'season').slice(-4).reduce((n, e) => n + e.change, 0), 'no coin is counted twice or lost across the jump');
});

test('MER-125 (5) a lost paper says in one sentence what the house lost in coins, goods at home\'s price and the money aboard, against what it hoped', () => {
  const c = variant(calm, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.95; });
  const home = cityOf(c, 'market').home;
  const base = outfit(game(c), c, { ...WOOL, purse: 30 });
  let whole = 0, part = 0;
  for (let seed = 1; seed <= 60 && (whole < 2 || part < 2); seed++) {
    const s = structuredClone(base); s.rng = seed;
    s.expeditions[0].rode = { leg: 0, start: 1 };
    const w0 = W.worthOf(s, c);
    risk(s, c);
    const paper = s.desk.at(-1);
    if (paper.kind !== 'lost') continue;
    const d = paper.data, x = s.expeditions[0] ?? base.expeditions[0];
    paper.data.whole ? whole++ : part++;
    // MER-177: the figure is what the house's books lose, the move of worth the closing writes (goods by the run Sell at home would make, the broker's cut off),
    // and no longer a price a load times the loads, which was not the ledger's number
    const lostGoods = d.whole ? { wool: 10 } : s.expeditions[0].book.lost;
    ok(Object.keys(lostGoods).length > 0, 'something was lost');
    eq(d.costs.house, w0 - W.worthOf(s, c) - (d.whole && d.survived ? 10 : 0), `seed ${seed}: the figure is the ledger's move of worth less the wage`);
    ok(d.costs.house > 0 && d.lossLine.includes(`${d.costs.house} coins`), `seed ${seed}: the sentence says ${d.costs.house}: ${d.lossLine}`);
    const hoped = base.expeditions[0].hoped;
    ok(Number.isFinite(hoped) && d.lossLine.includes(`${Math.abs(hoped)} coins`), `seed ${seed}: the sentence says what was hoped (${hoped}): ${d.lossLine}`);
    ok(hoped > 0 ? /hoped to make/.test(d.lossLine) : /lose about/.test(d.lossLine), `seed ${seed}: the sentence says which way: ${d.lossLine}`);
    ok(d.lines.some(l => l.text === d.lossLine), 'the sentence is on the paper\'s lines');
  }
  ok(whole >= 2 && part >= 2, `${whole} whole and ${part} partial losses were read`);
});

test('MER-125 (6) good name is said as a sentence a child reads, one per group with the verb agreeing, moves of one group added up', () => {
  const says = (...by) => accountItem(game(), calm, { do: by.map(([rep, n]) => ({ rep, by: n })), from: 'x/y' })?.changes ?? null;
  eq(says(['foreign', 1]), ['Foreign merchants think better of the house.']);
  eq(says(['court', 1]), ['The court thinks better of the house.'], 'the court is one body: thinks');
  eq(says(['partners', -1]), ['The partners think less of the house.']);
  eq(says(['agents', 1]), ['The agents think better of the house.']);
  eq(says(['court', 1], ['court', 1]), ['The court thinks much better of the house.'], 'two moves of one group are one sentence');
  eq(says(['court', 1], ['partners', -1], ['court', -1]), ['The partners think less of the house.'], 'a group that nets to nothing says nothing');
  eq(says(['court', 1], ['foreign', 1]).length, 2, 'one sentence per group');
  eq(says(['court', 1], ['court', -1]), null, 'a net of nothing is no item at all');
  eq(repSentence('court', 0), null);
  const item = accountItem(game(), calm, { do: [{ money: 40 }, { rep: 'court', by: 1 }], from: 'x/y' });
  eq(item.text, 'From x/y: +40 coins. The court thinks better of the house.', 'the money runs on, the sentence follows whole');
});

/** A whole three-act game of a plain player: answers each paper with the first choice the house can take, sends every free agent on the first stop that has a plan, and lets
    the seasons pass. Returns the final state, which holds the log the ledger reads. */
function playOut(c, { seed, house }) {
  let s = newGame(c, { seed, length: 'acts', house });
  const stops = c.stops.filter(q => q.id !== cityOf(c, 'trip').home).map(q => q.id);
  for (let i = 0; i < 400 && s.phase !== 'ended'; i++) {
    if (s.phase === 'interlude') { s = openSeason(s, c); continue; }
    if (s.phase === 'recall') { s = recall(s, c, {}); continue; }
    s = answer(s, c);
    for (const stop of stops) { const p = suggestPlan(s, c, stop); if (!p) continue; try { s = outfit(s, c, p); } catch { /* the house cannot fit this one out */ } }
    s = canEndSeason(s).ok ? endSeason(s, c) : s;
  }
  return s;
}

// ---------------------------------------------------------------------------------------------
// MER-160 (M4g play problems 8, 10 and 16): the ledger and the house's worth tell the truth, season by season

test('MER-160 (1) every closed season\'s listed lines add up to its shown change, card money and tolls included', async () => {
  const cairo = await loadContent('cairo', { fs });
  let seasons = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    // the log of a finished game, read back one closed season at a time: the trail at each season's entry is what the ledger showed then
    const kept = playOut(cairo, { seed, house: cairo.houses[seed % cairo.houses.length].id }), bot = 'player';
    const entries = kept.log.map((e, i) => [e, i]).filter(([e]) => e.kind === 'season');
    for (const [e, i] of entries) {
      const row = trail({ ...kept, log: kept.log.slice(0, i + 1) }, cairo).at(-1);
      eq(row.at, e.at);
      const lines = seasonLines(row, kept.log);
      eq(lines.reduce((n, l) => n + l.change, 0), row.change, `${bot}/${seed} ${row.season}: the lines ${JSON.stringify(lines.map(l => l.change))} against the change`);
      seasons++;
    }
  }
  ok(seasons >= 100, `${seasons} seasons were checked`);
});

test('MER-160 (3) the ledger\'s road section and People say the same place for an agent out on a road, going and coming back', () => {
  let s = outfit(game(), calm, WOOL);
  const app = () => ({ content: calm, state: s });
  const seen = new Set();
  for (let i = 0; i < 14 && s.expeditions.length; i++) {
    const x = s.expeditions[0], p = wherePlace(calm, x);
    const road = whereIsExpedition(app(), x), agent = whereIsAgent(app(), calm.agents.find(a => a.id === 'mira'), s.agents.mira);
    const route = calm.routes.find(r => r.id === x.route), leg = route.legs[x.leg];
    if (p.at === 'road') {
      const from = calm.stops.find(q => q.id === leg.from).name, to = calm.stops.find(q => q.id === leg.to).name;
      ok(road.includes(`from ${from} to ${to}`), road);
      ok(agent.includes(from) && agent.includes(to), `People says "${agent}" while the road section says "${road}"`);
      // going out the agent is on the road to the far end; coming back she is on the way home, never "on the road to" the far end she has left
      if (x.leg > 0) ok(agent.startsWith('On the way home') && !agent.includes(`On the road to ${calm.stops.find(q => q.id === route.to).name}`), agent);
      else ok(agent.startsWith(`On the road to ${to}`), agent);
      seen.add(x.leg);
    }
    s = step(s, calm);
  }
  ok(seen.has(0) && seen.has(1), `both directions were met: ${[...seen]}`);
});

test('MER-160 (4) a return that counted loads below the price hoped says the loads\' average a load, and never "less than" a figure equal to its own', () => {
  const x = { id: 'x1', agent: 'mira', route: 'harbour-hilltown', hope: { net: 200, home: { salt: 90 }, homeValue: { salt: 450 }, homeLoads: { salt: 5 }, ageWords: 'a season old', tolls: 0 },
    book: { tolls: 0, sold: [], bought: [], seen: [], lost: {}, orders: [] }, cargo: { salt: 5 }, contract: { kind: 'own' } };
  const r = { houseNet: 55, goodsBack: { salt: 5 }, homePrice: { salt: 90 }, cargoParts: { salt: 305 } };
  const s = { market: {}, known: {}, stock: {}, t: 0, log: [] };
  const quoted = whyLine(s, calm, x, { ...r, jump: { quoted: true, at: 3 } });
  eq(quoted, 'The years passed before Mira was home, so salt was counted at 61 a load at home, not the 90 a load we hoped for. The first load stood at 90; the broker\'s cut and the price falling load by load took the rest.', 'MER-192: and the sentence says what one load stood at, so 61 is not read against the price of a load');
  const home = whyLine(s, calm, x, r);
  ok(/counted at 61 a load/.test(home) || /61/.test(home), home);
  for (const w of [quoted, home]) { const m = w.match(/(\d+)[^\d]+(?:less than|not|more than) the (\d+)/); ok(!m || m[1] !== m[2], `a sentence that compares ${m?.[1]} with ${m?.[2]}: ${w}`); }
});

test('MER-160 (4) the years line does not call the gap between the money and the trips\' net goods in the warehouse', () => {
  for (const after of [{ years: 10, change: 120, trips: 100, net: 235 }, { years: 10, change: 0, trips: 0, net: 235 }]) {
    ok(!/warehouse|the rest being/.test(trailJumpWords(after)), trailJumpWords(after));
    ok(!/warehouse|the rest being/.test(jumpWords(after)), jumpWords(after));
  }
  eq(trailJumpWords({ years: 10, change: 120, trips: 100, net: 235 }), '10 years passed. The trips made 235 dinars for the house.');
});

test('MER-160 (2) the line a far-end sale writes says the trip is not home, and every move of 10 dinars or more in a season has a line in that season', async () => {
  const cairo = await loadContent('cairo', { fs });
  let traded = 0;
  const kept = playOut(cairo, { seed: 3, house: 'cloth' });
  for (const e of kept.log.filter(x => x.kind === 'worth' && x.cause === 'trade' && / traded at /.test(x.text))) {
    ok(/is not home yet|came home/.test(e.text) || e.text.includes('and is home'), e.text);
    traded++;
  }
  ok(traded > 0, 'the game had a far-end sale to read');
  for (const e of kept.log.filter(x => x.kind === 'worth')) ok(Number.isInteger(e.at) && Math.abs(e.change) >= 10 && e.text, JSON.stringify(e));
});

await test('(MER-168a) the return paper says what a road card changed on the trip, one row a change, and the account still adds up', () => {
  const card = { id: 'road-toll', group: 'road-toll', kind: 'world', from: { name: 'A tollkeeper', role: 'Road' }, title: 'A toll on the road', body: 'A keeper stops the party.', when: { road: ['hilltown'] }, weight: 1000, repeat: false,
    choices: [{ id: 'pay', label: 'Pay', now: [{ trip: { purse: -5 } }, { trip: { cargo: 'wool', by: -2 } }] }, { id: 'none', label: 'Say nothing', now: [] }],
    note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }] };
  const c = withCards(card), plan = { ...WOOL, purse: 12 };
  let s = endSeason(answer(outfit(game(c), c, plan), c), c);
  const road = s.desk.find(p => p.kind === 'card' && p.expedition);
  ok(road, 'the trip is dealt its road card');   // `answer` takes the first choice the house can take: the card's Pay
  s = playTo(endSeason(answer(s, c), c), c, q => q.desk.some(p => p.kind === 'return'));
  const paper = s.desk.find(p => p.kind === 'return'), rows = paper.data.account, mine = rows.filter(r => r.label === 'On the road');
  eq(mine.length, 2, 'one row for the purse, one for the cargo');
  // MER-189 (M4h play 2 problem 5): the card is about Hilltown and the party is still at Harbour, so the row says the card's title and no place
  eq(mine[0].text, '5 coins left the purse (A toll on the road)', 'the row says what it was and which paper; the party is not at the stop the card is about');
  eq(mine[1].text, '2 loads of wool taken from the cargo (A toll on the road)', 'a loss to a tollkeeper is not a sale: its own row');
  ok(mine.every(r => r.detail), 'detail rows: their money is inside the rows that sum');
  eq(sums(paper.data).reduce((a, r) => a + r.amount, 0), paper.data.houseNet, 'the rows with no detail still come to the house\'s net');
  eq(paper.data.purse + rows.filter(r => r.detail && Number.isFinite(r.amount)).reduce((a, r) => a + r.amount, 0), paper.data.moneyBack, 'the purse sent, with the rows inside it, leaves what came back');
  eq(paper.data.account.filter(r => r.label === 'Sent out').length, 1);
});
// ---- MER-189 (M4h play 2 problem 6): 'Yusuf asks to go further' is dealt only while the agent is on the way out with goods to sell
test('MER-189 problem 6: the `outbound` trip state holds on the way out with loads aboard, and not on the way home or with an empty cargo', () => {
  const s = outfit(game(), calm, WOOL);
  const x = s.expeditions[0];
  ok(tripOf(s, calm, 'mira', 'outbound'), 'out on the first leg with ten loads');
  eq(tripOf(s, calm, 'mira', 'outbound').to, 'hilltown');
  x.leg = 1;
  eq(tripOf(s, calm, 'mira', 'outbound'), null, 'on the leg home: nothing to go further to');
  x.leg = 0; x.cargo = {};
  eq(tripOf(s, calm, 'mira', 'outbound'), null, 'nothing left to sell');
  x.cargo = { wool: 3 }; x.status = 'home';
  eq(tripOf(s, calm, 'mira', 'outbound'), null, 'home is not out');
  ok(validateContent(withCards(tripCard('t-out', 'outbound'))), 'a card may name the state');
  eq(tripLeaf(CAIRO.cards.find(c => c.id === 'contract-limits').when).is, 'outbound', 'the Cairo card is the one that asks to go further');
});

test('MER-189 problem 6: a card that asks to go further can be dealt while the party is on its way out with goods, and in no season of the way home', () => {
  const c = withCards(tripCard('t-further', 'outbound', { weight: 100000, repeat: true }));
  const card = c.cards.find(k => k.id === 't-further');
  let s = outfit(game(c), c, { ...WOOL, sell: [] });
  const seen = { out: 0, home: 0 };
  for (let i = 0; i < 10 && s.expeditions.length && s.phase !== 'recall'; i++) {
    const x = s.expeditions[0], goods = Object.values(x.cargo).reduce((a, b) => a + b, 0), can = holds(card.when, s, c);
    eq(can, x.leg === 0 && goods > 0, `season ${i}: leg ${x.leg}, ${goods} loads`);
    seen[x.leg === 0 ? 'out' : 'home']++;
    s = step(s, c);
  }
  ok(seen.out > 0 && seen.home > 0, `both the way out and the way home were played: ${JSON.stringify(seen)}`);
});

// ---- MER-189 (M4h play 2 problems 3 and 5): a loss paper has a row for every road card that changed the trip; a row names a place only when the card is about it
const saleCard = (id, when, choice) => ({ id, group: id, kind: 'world', from: { name: 'A buyer', role: 'Road' }, title: `Paper ${id}`, body: 'A buyer meets the party.', when, weight: 1000, repeat: false,
  choices: [{ id: 'do', label: 'Do it', now: choice }, { id: 'none', label: 'Say nothing', now: [] }], note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }] });
/** Plays WOOL with this card to its first whole-loss paper (the card is dealt on the first leg, the road takes everything on the last). */
function lostWith(card, over = {}) {
  const c = variant(withCards(card), x => { x.routes.find(r => r.id === WOOL.route).legs.forEach((l, i) => { l.risk = [0, 0.95][i] ?? 0.95; }); x.city.jump = { wholeLoss: 1, survivesWhole: 1 }; x.city.contracts = { qirad: { agentShare: [1, 3] } }; });
  for (let seed = 1; seed <= 40; seed++) {
    let s = outfit(game(c, { seed }), c, { ...WOOL, purse: 40, cargo: { wool: 8 }, ...over });
    for (let i = 0; i < 12 && s.phase !== 'recall' && !s.desk.some(p => p.kind === 'lost'); i++) s = step(s, c);
    const paper = s.desk.find(p => p.kind === 'lost');
    if (paper && paper.data.whole && s.log.length) return { c, s, d: paper.data, x: null };
  }
  return null;
}
const roadRowsOf = d => d.lines.filter(l => l.label === 'On the road');

test('MER-189 case A4: 8 loads sent, 3 sold by a card for 150: the loss paper has the row, with the buyer and the price, between Sent out and Lost', () => {
  const r = lostWith(saleCard('sell-three', { road: ['hilltown'] }, [{ trip: { cargo: 'wool', by: -3 } }, { trip: { purse: 150 } }]));
  ok(r, 'a whole loss with the card answered');
  const rows = roadRowsOf(r.d);
  eq(rows.length, 1, 'one row for the sale: ' + JSON.stringify(r.d.lines));
  ok(/3 loads of wool sold to A buyer of Road|3 loads of wool sold to A buyer/.test(rows[0].text) && /150/.test(rows[0].text), rows[0].text);
  const labels = r.d.lines.map(l => l.label);
  ok(labels.indexOf('Sent out') < labels.indexOf('On the road') && labels.indexOf('On the road') < labels.indexOf('Lost'), labels.join(', '));
  ok(rows.every(l => l.detail), 'a detail row: the sum rows are unchanged');
  eq(sumRows(r.d).reduce((a, l) => a + l.amount, 0), inDinars(r.d), 'the account still adds up');
  // the paper's two totals: 'In dinars' counts what was aboard at home's price, 'Over the whole trip' what the house put in and paid; when they differ the paper says by how much
  const over = r.d.lines.find(l => l.label === 'Over the whole trip').text, put = +over.match(/put in (\d+)/)[1], wage = +(over.match(/paid (\d+) coins in wages/)?.[1] ?? 0), cost = +over.match(/cost it (\d+)/)[1];
  eq(cost, put + wage, 'what the trip cost is what was put in and the wages');
  const diff = Math.abs(inDinars(r.d)) - cost;
  ok(diff !== 0, 'the case is one where the two figures differ');
  ok(over.includes(`The In dinars line below is ${Math.abs(diff)} coins ${diff > 0 ? 'more' : 'less'}.`), over);
});

test('MER-189 case C2: 4 loads sent, 1 taken by the customs: the loss paper says so', () => {
  const r = lostWith(saleCard('customs-one', { road: ['hilltown'] }, [{ trip: { cargo: 'wool', by: -1 } }]), { cargo: { wool: 4 } });
  ok(r, 'a whole loss with the card answered');
  const rows = roadRowsOf(r.d);
  eq(rows.length, 1, JSON.stringify(r.d.lines));
  ok(/1 load of wool taken from the cargo/.test(rows[0].text), rows[0].text);
});

test('MER-189 problem 5: a road row names the place only when the party is at, or riding to, a stop the card is about', () => {
  const about = stop => { const r = lostWith(saleCard(`gift-${stop}`, { road: [stop] }, [{ trip: { cargo: 'wool', by: -1 } }])); return roadRowsOf(r.d)[0].text; };
  const t = about('hilltown');
  ok(!/Cairo|Alexandria|Harbour/.test(t), t);
  eq(t, '1 load of wool taken from the cargo (Paper gift-hilltown)', 'the party was still at Harbour, so the title stands alone');
  // the stop a card is about and the party's stop: riding to Hilltown reads "on the way to"
  const c = withCards(saleCard('toll-hill', { road: ['hilltown'] }, [{ trip: { purse: -5 } }]));
  const x = { id: 'x1', agent: 'mira', route: 'harbour-hilltown', leg: 0, left: 1, status: 'out', book: { cargo: { wool: 5 }, road: [] }, cargo: { wool: 5 }, purse: 20 };
  const s = { expeditions: [x], desk: [], log: [] };
  apply(s, c, { trip: { purse: -5 } }, { expedition: 'x1', road: { title: 'Paper toll-hill', name: 'A buyer', role: 'Road' } });
  eq(x.book.road[0].text, '5 coins left the purse (Paper toll-hill, on the way to Hilltown)', 'riding to a stop the card names');
  apply(s, c, { trip: { purse: -5 } }, { expedition: 'x1', road: { title: 'Paper toll-hill', name: 'A buyer', role: 'Elsewhere' } });
  eq(x.book.road[1].text, '5 coins left the purse (Paper toll-hill)', 'a paper no card matches names no place');
  apply(s, c, { trip: { purse: -5 } }, { expedition: 'x1' });
  eq(x.book.road[2].text, '5 coins left the purse', 'no paper, no place');
});

// ---- MER-177: the loss paper's account adds up, the blame is fair
// THE IDENTITY: the rows of a lost paper with an `amount` and no `detail` (Lost, the wage where one is paid now) come to its last row, "In dinars", which is
// the ledger's move for the house in the closing the loss fell in (the 'loss' worth line of the risk step, wage included). Named after the three states of M4h play problem 3.
const sumRows = d => d.lines.filter(r => Number.isFinite(r.amount) && !r.detail && r.label !== 'In dinars');
const inDinars = d => d.lines.find(r => r.label === 'In dinars').amount;
/** Plays WOOL on a road whose legs have these risks, with every loss a whole one (or a part one), to the first lost paper; the paper and the ledger's line for it. */
function lostOn(risks, jump, seed, over = {}) {
  const c = variant(calm, x => { x.routes.find(r => r.id === WOOL.route).legs.forEach((l, i) => { l.risk = risks[i]; }); x.city.jump = jump; x.city.contracts = { qirad: { agentShare: [1, 3] } }; });
  let s = outfit(game(c, { seed }), c, { ...WOOL, purse: 40, ...over });
  for (let i = 0; i < 12 && s.phase !== 'recall' && !s.desk.some(p => p.kind === 'lost'); i++) s = step(s, c);
  const paper = s.desk.find(p => p.kind === 'lost');
  if (!paper) return null;
  return { c, s, paper, d: paper.data, ledger: s.log.filter(e => e.kind === 'worth' && e.cause === 'loss' && e.at === seasonIndex(s, c) - 1).map(e => e.change).reduce((a, b) => a + b, 0) };
}
const firstLost = (risks, jump, over = {}) => { for (let seed = 1; seed <= 40; seed++) { const r = lostOn(risks, jump, seed, over); if (r) return r; } return null; };

test('MER-177 case A7: a whole loss at the far end (the party sold, then the road took everything): Sold first, the toll, Lost, the wage and In dinars add up, and equal the ledger\'s line', () => {
  const r = firstLost([0, 0.95], { wholeLoss: 1, survivesWhole: 1 });
  ok(r && r.d.whole && r.d.survived, 'a whole loss with the agent home');
  const labels = r.d.lines.map(l => l.label);
  ok(labels.includes('Sold first') && labels.includes('Lost') && labels.includes('Came back'), labels.join(', '));
  ok(labels.includes("Mira's wage"), 'the wage is on a line');
  const rows = sumRows(r.d);
  eq(rows.map(l => l.label), ['Lost', "Mira's wage"]);
  eq(rows.reduce((a, l) => a + l.amount, 0), inDinars(r.d), 'the rows come to In dinars');
  eq(inDinars(r.d), r.ledger, 'In dinars is the ledger\'s change');
  ok(/the house's money/.test(r.d.lines[0].text) && !/partners/.test(r.d.lines[0].text), 'an own-money trip says the house\'s money: ' + r.d.lines[0].text);
  ok(!r.d.lines.some(l => l.label === 'The partners'), 'no partner row without a partner');
  eq(r.d.lines.find(l => l.label === 'Over the whole trip').text.includes('wages'), true);
});

test('MER-177 case B2: a part loss on the way out says what went out, who is still out, and that the wage comes with the return', () => {
  const r = firstLost([0.95, 0], { wholeLoss: 0, partial: [0.5, 0.5] });
  ok(r && !r.d.whole, 'a part loss');
  const labels = r.d.lines.map(l => l.label);
  ok(labels.includes('Goes on') && !labels.includes('Came back'), labels.join(', '));
  ok(/goes on/.test(r.d.headline), r.d.headline);
  const wage = r.d.lines.find(l => l.label === "Mira's wage");
  ok(wage && wage.detail && /return paper/.test(wage.text), 'the wage is said to come at the return, not taken now');
  eq(sumRows(r.d).reduce((a, l) => a + l.amount, 0), inDinars(r.d));
  eq(inDinars(r.d), r.ledger, 'In dinars is the ledger\'s change');
});

test('MER-177: a part loss on the last leg does not say the party goes on; it reaches home with the rest', () => {
  const r = firstLost([0, 0.95], { wholeLoss: 0, partial: [0.5, 0.5] }, { sell: [] });
  ok(r && !r.d.whole, 'a part loss');
  ok(!/goes on/i.test(r.d.headline) && /reaches Testport with the rest|reaches .* with the rest/.test(r.d.headline), r.d.headline);
  ok(r.d.lines.some(l => l.label === 'Comes home') && !r.d.lines.some(l => l.label === 'Goes on'));
  eq(inDinars(r.d), r.ledger);
});

test('MER-177: a loss at a Years pass has the same account, with the wage, and the settled line carries what the trip cost in all', () => {
  const hard = jump => variant(calm, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.95; x.city.jump = jump; });
  const atJump = (c, seed, plan = WOOL) => { let s = game(c, { length: 'acts', seed }); s = step(s, c); s = outfit(s, c, plan); s = playTo(s, c, q => q.phase === 'interlude' || q.phase === 'recall', 6); return s.phase === 'interlude' ? s : null; };
  const whole = hard({ wholeLoss: 1, survivesWhole: 1 });
  const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(sd => atJump(whole, sd)).find(q => q && view(q, whole).interlude.settled.some(l => l.result === 'lost'));
  ok(s, 'no seed lost a trip at the jump');
  const d = s.desk.find(p => p.kind === 'lost').data, line = view(s, whole).interlude.settled.find(l => l.result === 'lost');
  eq(sumRows(d).map(l => l.label), ['Lost', "Mira's wage"], 'the wage is on a line');
  eq(sumRows(d).reduce((a, l) => a + l.amount, 0), inDinars(d));
  const stake = s.log.find(e => e.kind === 'outfit') ? null : null;
  ok(/years passed/.test(d.lines.find(l => l.label === "Mira's wage").text) || /season/.test(d.lines.find(l => l.label === "Mira's wage").text), 'the wage words');
  ok(line.houseNet < 0 && /put in/.test(d.lines.find(l => l.label === 'Over the whole trip').text), 'the page\'s figure is the whole trip');
  const part = variant(calm, x => { for (const r of x.routes) for (const l of r.legs) l.risk = 0.5; x.city.jump = { wholeLoss: 0, partial: [0.5, 0.5] }; });
  const atYears = z => z.desk.some(p => p.kind === 'lost' && !p.data.whole && /years passed/.test(p.data.headline));
  const q = Array.from({ length: 40 }, (_, i) => i + 1).map(sd => atJump(part, sd, { ...WOOL, sell: [] })).find(z => z && atYears(z));
  ok(q, 'no part loss at the jump');
  const pd = q.desk.find(p => p.kind === 'lost' && !p.data.whole && /years passed/.test(p.data.headline)).data;
  ok(!/goes on/i.test(pd.headline) && !pd.lines.some(l => l.label === 'Goes on'), 'the years carried it: ' + pd.headline);
  eq(sumRows(pd).reduce((a, l) => a + l.amount, 0), inDinars(pd));
});

test('MER-177: a qirad\'s loss paper shows the partners\' share, and says the house\'s and its partners\' money; the sums still add up', () => {
  const r = firstLost([0, 0.95], { wholeLoss: 1, survivesWhole: 1 }, { contract: 'qirad', partners: 20 });
  ok(/partners' money/.test(r.d.lines[0].text), r.d.lines[0].text);
  ok(r.d.lines.some(l => l.label === 'The partners'), 'the partners\' row');
  eq(sumRows(r.d).reduce((a, l) => a + l.amount, 0), inDinars(r.d));
  eq(inDinars(r.d), r.ledger);
});

test('MER-177: whyOf names the cause behind the why sentence, so a card that blames an agent can tell a price the agent got from the house\'s own trading', () => {
  const x = { id: 'x1', agent: 'mira', route: 'harbour-hilltown', hope: { net: 200, home: { salt: 90 }, homeValue: { salt: 450 }, homeLoads: { salt: 5 }, ageWords: 'a season old', tolls: 0 },
    book: { tolls: 0, sold: [], bought: [], seen: [], lost: {}, orders: [] }, cargo: { salt: 5 }, contract: { kind: 'own' } };
  const s = { market: {}, known: {}, stock: {}, t: 0, log: [] };
  // a +200 hope met with 195: about as hoped, whoever's price it was; a gain is "more"; a gap of the home price is a price at home, not what the agent sold for
  eq(whyOf(s, calm, x, { houseNet: 195, goodsBack: { salt: 5 }, homePrice: { salt: 90 }, cargoParts: { salt: 450 } }).cause, 'as-hoped');
  eq(whyOf(s, calm, x, { houseNet: 300, goodsBack: { salt: 5 }, homePrice: { salt: 90 }, cargoParts: { salt: 450 } }).cause, 'more');
  const short = whyOf(s, calm, x, { houseNet: 55, goodsBack: { salt: 5 }, homePrice: { salt: 90 }, cargoParts: { salt: 305 } });
  eq([short.cause, short.side], ['news', 'home'], 'a gap in what the goods counted for at home is the home price, which the agent did not set');
  eq(short.text, whyLine(s, calm, x, { houseNet: 55, goodsBack: { salt: 5 }, homePrice: { salt: 90 }, cargoParts: { salt: 305 } }), 'the sentence is the one whyLine gives');
});

// ---- MER-191 (M4h play 2 problems 5 and 16): a road card is dealt only where the party is, and an errand card only while its agent can take it
// 'There' is read as the two ends of the leg the party is on (`thereStops`): the stop it stands at (arrived, or leaving this season) and the stop that leg ends at (it rides
// to it). A stop on a later leg is two legs or more ahead. The real Cairo cards and the real road to Aden are used, with every other card taken out of the deck, so a
// card is dealt exactly when the rule lets it be, and the same case fails on merchant 71d61b9d (where every stop of the road ahead counted).
// Aden's road, leg by leg: 0 Cairo to Qus, 1 Qus to Aydhab, 2 Aydhab to Jeddah, 3 Jeddah to Aden, 4 Aden to Jeddah, 5 Jeddah to Aydhab, 6 Aydhab to Qus, 7 Qus to Cairo.
const only = ids => variant(CAIRO, x => { x.cards = x.cards.filter(k => ids.includes(k.id)); });
/** Ali out on the road to Aden on leg `leg`, in a season of 1329 (the year Jeddah's guide is dealt from), and the draw run with only `ids` in the deck. */
function aliAt(ids, leg, seed, route = 'cairo-aden') {
  const c = only(ids);
  let s = newGame(CAIRO, { seed, length: 'full', house: 'cloth' });   // the deck is cut after the opening is dealt, which needs the whole deck
  s.agents.ali.hired = true;
  s = outfit(s, CAIRO, { agent: 'ali', route, cargo: { linen: 4 }, purse: 0, contract: 'own', sell: ['linen'], buy: [] });
  s = { ...s, t: 20, desk: [], done: [] };
  Object.assign(s.expeditions[0], { leg, status: 'out' });
  steps.drawCards(s, c);
  return { s, refs: s.desk.filter(p => p.kind === 'card').map(p => p.ref) };
}
const dealtOn = (id, leg, seeds = [1, 2, 3, 4, 5, 6]) => seeds.filter(seed => aliAt([id], leg, seed).refs.includes(id)).length;
test('MER-191 problem 5: thereStops is the two ends of the leg the party is on, never Cairo, and none for a trip that is home', () => {
  const x = leg => ({ route: 'cairo-aden', leg, status: 'out', agent: 'ali', left: 1 });
  eq([0, 1, 3, 4, 7].map(l => [...thereStops(CAIRO, x(l))]), [['qus'], ['qus', 'aydhab'], ['jeddah', 'aden'], ['aden', 'jeddah'], ['qus']]);
  eq([...thereStops(CAIRO, { ...x(8), status: 'home' })], [], 'home: nowhere');
  eq([...thereStops(CAIRO, { ...x(1), status: 'waiting' })], ['qus', 'aydhab'], 'waiting at Qus is on the leg that leaves it');
});
test("MER-191 problem 5, Jeddah's guide (a pool card): not dealt to Ali on the Nile by Cairo, or at Qus; dealt when he leaves Aydhab for Jeddah and while he is at Jeddah", () => {
  const id = 'jeddah-forty-days';
  eq([0, 1].map(leg => dealtOn(id, leg)), [0, 0], 'Jeddah is two legs or more ahead of the Nile and of Qus');
  eq([2, 3].map(leg => dealtOn(id, leg)), [6, 6], 'the leg that ends at Jeddah, and the leg that leaves it');
  eq([4, 5, 6].map(leg => dealtOn(id, leg)), [6, 6, 0], 'on the way home it is there at Jeddah (legs 4 and 5) and gone once he is on the leg from Aydhab to Qus');
  const { s } = aliAt([id], 0, 1);
  eq([s.expeditions[0].roadCard, s.desk.filter(p => p.expedition).length], [undefined, 0], 'no paper carries the trip, and the trip keeps its claim on a card');
});
test("MER-191 problem 5, Aden's tanks (a slot card): not dealt in the first season of the nine, dealt when Ali sets out from Jeddah for Aden", () => {
  const id = 'aden-water-cut';
  eq([0, 1, 2].map(leg => dealtOn(id, leg)), [0, 0, 0], 'the first season and the next two');
  eq(dealtOn(id, 3), 6, 'Aden is the end of the leg he is on');
  const { s } = aliAt([id], 3, 1);
  eq([s.expeditions[0].roadCard, s.desk.filter(p => p.expedition === s.expeditions[0].id).length], [id, 1], 'the slot card carries the trip and the trip remembers it');
  eq(dealtOn(id, 5), 0, 'and it is not dealt on the way home, after Aden was left');
});
test("MER-191 problem 16, the tolls on the Nile: not dealt once Ali has passed Qus (legs 2 to 4); dealt on the way up to Qus", () => {
  const id = 'qus-nile-tolls';
  eq([2, 3, 4].map(leg => dealtOn(id, leg)), [0, 0, 0], 'Ali is beyond Qus on Aydhab, Jeddah and Aden legs');
  eq([0, 1].map(leg => dealtOn(id, leg)), [6, 6], 'the leg that ends at Qus, and the one that leaves it');
});

// ---- MER-195 (M4i): a road card can say which way; `way: 'out'` is read as x.leg <= outEnd(route), no `way` is either way
test("MER-195: the tolls on the Nile are for the way out; on legs 6 and 7 (home through Qus) Ali is dealt none, and on legs 0 and 1 he can be", () => {
  const id = 'qus-nile-tolls';
  eq([6, 7].map(leg => dealtOn(id, leg)), [0, 0], 'Aydhab to Qus and Qus to Cairo are the way home, where no toll is asked of the boat going up');
  eq([0, 1].map(leg => dealtOn(id, leg)), [6, 6], 'the way out is unchanged');
});
test('MER-195: a road leaf with `way` reads the trip it is asked of; with none it reads both ways, and a bad way throws', () => {
  const x = leg => ({ route: 'cairo-aden', leg, status: 'out', agent: 'ali', left: 1 });
  const s = newGame(CAIRO, { seed: 1, length: 'full', house: 'cloth' });
  const read = (when, leg) => holdsThere(when, s, CAIRO, x(leg));
  for (const leg of [0, 1, 6, 7]) ok(read({ road: ['qus'] }, leg), `no way: leg ${leg}`);
  eq([0, 1, 6, 7].map(leg => read({ road: ['qus'], way: 'out' }, leg)), [true, true, false, false], 'out');
  eq([0, 1, 6, 7].map(leg => read({ road: ['qus'], way: 'home' }, leg)), [false, false, true, true], 'home');
  eq([3, 4].map(leg => read({ road: ['aden'], way: 'out' }, leg)), [true, false], 'the far leg is the last of the way out: leg 3 ends at Aden, leg 4 leaves it');
  eq(holdsThere({ all: [{ season: ['spring', 'summer', 'autumn', 'winter'] }, { road: ['qus'], way: 'home' }] }, s, CAIRO, x(7)), true, 'inside all');
  throws(() => read({ road: ['qus'], way: 'back' }, 0), /way/);
  throws(() => holds({ stock: 'wool', gte: 1, way: 'out' }, s, CAIRO), /unknown key "way"/);
});
test("MER-195: the global road leaf (no trip) with a way holds only for a trip on that way", () => {
  const s = newGame(CAIRO, { seed: 1, length: 'full', house: 'cloth' });
  s.expeditions = [{ id: 'e1', route: 'cairo-aden', leg: 6, status: 'out', agent: 'ali', left: 1, cargo: {} }];
  eq([undefined, 'out', 'home'].map(way => holds({ road: ['qus'], ...(way && { way }) }, s, CAIRO)), [true, false, true]);
  s.expeditions[0].leg = 1;
  eq([undefined, 'out', 'home'].map(way => holds({ road: ['qus'], ...(way && { way }) }, s, CAIRO)), [true, true, false]);
});
test("MER-191 problem 16, Rizq's job for Yusuf: a card for a ready agent is closed once the player has sent him out, and the choice is refused", () => {
  const c = only(['yusuf-carries-cloth']);
  let s = newGame(CAIRO, { seed: 1, length: 'full', house: 'cloth' });
  s.agents.yusuf.hired = true; s.notebook.push('term-load');
  s = { ...s, t: 20, desk: [], done: [] };
  steps.drawCards(s, c);
  const p = s.desk.find(q => q.kind === 'card');
  ok(p && p.ref === 'yusuf-carries-cloth', 'the job is dealt while Yusuf is at home with goods to sell');
  eq(paperChoices(s, c, p.id).map(k => k.id), ['his-fee', 'split', 'keep'], 'and answerable');
  const sent = outfit(s, CAIRO, { agent: 'yusuf', route: 'cairo-constantinople', cargo: { linen: 4 }, purse: 0, contract: 'own', sell: ['linen'], buy: [] });
  eq(paperChoices(sent, c, p.id).map(k => k.id).at(-1), 'leave', 'Yusuf has gone to Constantinople in the same season: the job can only be left');
  throws(() => choose(sent, c, p.id, 'his-fee'), /was for an agent who is no longer here/);
  const left = choose(sent, c, p.id, 'leave');
  eq([left.money, left.agents.yusuf.trust], [sent.money, sent.agents.yusuf.trust], 'left: no fee, no trust moved');
});

// ---- MER-200 (M4i): the other road cards whose words say one way carry `way`
test("MER-200: Fuad's camels (out): 'Goods go from Qus over the desert to the port of Aydhab' is dealt on the legs up to Aydhab and not on the way home (legs 5 and 6)", () => {
  const id = 'qus-camel-hire';
  eq([1, 2].map(leg => dealtOn(id, leg)), [6, 6], 'Qus to Aydhab, and Aydhab to Jeddah, which leaves the port');
  eq([5, 6].map(leg => dealtOn(id, leg)), [0, 0], 'Jeddah to Aydhab and Aydhab to Qus: the goods are not going to Aydhab');
});
test("MER-200: Tariq's ship (home): 'A ship bound for Quseir' is dealt at Jeddah on the way home (legs 4 and 5) and not on the way out (legs 2 and 3)", () => {
  const id = 'jeddah-poor-ship';
  eq([4, 5].map(leg => dealtOn(id, leg)), [6, 6], 'the leg that ends at Jeddah on the way home, and the one that leaves it');
  eq([2, 3].map(leg => dealtOn(id, leg)), [0, 0], 'a ship bound for Quseir is not offered to a party still going out');
});

// ---- MER-192 (M4h play 2 problems 8, 12, 19, 20)

test('MER-192 problem 12: the Years pass names every line between the money that came home and what the house made, and the money\'s own change', () => {
  const qirad = noToll(variant(salty, x => { x.city.contracts = { qirad: { agentShare: [1, 3] } }; }));
  let seen = 0;
  for (const end of [1, 2, 3, 4, 5]) for (const seed of [7, 1, 2, 3]) {
    const c = withActEnd(qirad, end);
    let s = outfit(game(c, { length: 'acts', seed }), c, { ...SALTED, contract: 'qirad', partners: 100, purse: 100 });
    for (let i = 0; i < 20 && s.phase !== 'interlude' && s.phase !== 'recall'; i++) s = step(s, c);
    if (s.phase !== 'interlude') continue;
    const v = view(s, c).interlude, line = v.settled.find(l => l.result === 'home'), jump = s.log.findLast(e => e.kind === 'jump');
    if (!line) continue;
    const sum = o => Object.values(o).reduce((n, k) => n + k, 0), { ins, outs } = line.made;
    eq(sum(ins) - sum(outs), line.houseNet, `end ${end} seed ${seed}: the lines come to what the house made, to the dinar`);
    eq(ins.purse - outs.partners - outs.agent - outs.wage, line.cash, `end ${end} seed ${seed}: and the money's own change is the purse in and the shares and wage out`);
    eq(line.cash, jump.trips, `end ${end} seed ${seed}: which is all the trips did to the house's money`);
    const trip = v.paragraphs.find(p => p.id === `worth-trip-${line.expedition}`), money = v.paragraphs.find(p => p.id === 'worth-money');
    ok(trip, 'a paragraph for the trip');
    for (const n of [ins.purse, ins.goods, outs.stake, outs.partners, outs.agent].filter(Boolean)) ok(trip.text.includes(String(n)), `"${trip.text}" names ${n}`);
    ok(/partners' share/.test(trip.text) && (!outs.agent || /Mira's share/.test(trip.text)), trip.text);
    ok(trip.text.startsWith(line.houseNet >= 0 ? `Mira's trip made ${line.houseNet} coins` : `Mira's trip lost ${-line.houseNet} coins`), trip.text);
    ok(money && money.text.includes(`from ${jump.moneyBefore} coins to ${s.money} coins`) && money.text.includes(`the trips −${-jump.trips}`), money?.text);
    eq(jump.moneyBefore + jump.change, s.money, 'the money before and the change are the money after');
    seen++;
  }
  ok(seen >= 4, `${seen} jumps compared`);
});

test('MER-192 problem 8: a return\'s reason names what choices on the road took when that is the largest part of the shortfall, and a bigger loss still wins', () => {
  const x = { id: 'x1', agent: 'mira', route: 'harbour-hilltown', hope: { net: 200, home: { salt: 90 }, sell: { wool: 49, salt: 64 }, homeValue: { salt: 450 }, homeLoads: { salt: 5 }, ageWords: 'a season old', tolls: 0 },
    book: { tolls: 0, sold: [], bought: [], seen: [], lost: {}, orders: [], road: [{ good: 'wool', by: -1 }, { good: 'salt', by: -1 }, { purse: -9 }] }, cargo: { salt: 5 }, contract: { kind: 'own' } };
  const s = { market: {}, known: {}, stock: {}, t: 0, log: [] };
  // A3 of the play: 35 under, and the reason said tolls while a load of linen (49) and a load of sugar (64) had been given away and 9 dinars had left the purse
  const r = { houseNet: 200 - 122, goodsBack: { salt: 5 }, homePrice: { salt: 90 }, cargoParts: { salt: 450 } };
  const why = whyOf(s, calm, x, r);
  eq(why.cause, 'road');
  eq(why.text, 'Choices made on the road cost the house 122 coins: the party gave up 1 load of wool, 1 load of salt and 9 coins.');
  // a sale a card made is its loads less its money: 3 loads of wool at 49 sold for 20 is 127 under what they were worth
  const sale = structuredClone(x); sale.book.road = [{ good: 'wool', by: -3, purse: 20, paired: true }];
  eq(whyOf(s, calm, sale, { ...r, houseNet: 200 - 127 }).cause, 'road');
  eq(whyOf(s, calm, sale, { ...r, houseNet: 200 - 127 }).text, 'Choices made on the road cost the house 127 coins: the party sold 3 loads of wool for 20 coins.');
  // the road's cards are not the largest part when robbers took more: 5 loads of salt at the 64 the sheet hoped for is 320 against the cards' 122
  const robbed = structuredClone(x); robbed.book.lost = { salt: 5 };
  eq(whyOf(s, calm, robbed, { ...r, houseNet: 200 - 122 - 320 }).cause, 'loss', 'robbers took 320, the cards 122');
  // and a trip the cards did not touch keeps the cause it had
  const plain = structuredClone(x); plain.book.road = [];
  eq(whyOf(s, calm, plain, { ...r, houseNet: 200 - 122 }).cause, 'prices', 'with no card on the road the shortfall is still just "prices", as it was');
});

test('MER-192 problem 19: "A partnership usually ran for a year" is said only on a qirad trip, on the short return and the long one', () => {
  const trip = over => ({ agent: 'ali', to: 'damascus', good: 'pepper', seasons: 3, from: 'cairo', ...over });
  const say = (id, over) => askOf(CAIRO, CAIRO.returns.find(e => e.id === id), trip(over)).ask.body;
  for (const id of ['return-out-again', 'return-long-trip']) {
    ok(/A partnership usually ran for a year/.test(say(id, { contract: 'qirad', seasons: 6 })), `${id}: a qirad trip has partners`);
    ok(!/partnership/.test(say(id, { contract: 'own', seasons: 6 })), `${id}: a wage trip has none: ${say(id, { contract: 'own', seasons: 6 })}`);
    ok(!/partnership/.test(say(id, { seasons: 6 })), `${id}: a trip that names no contract says nothing of one`);
    ok(!/  |\[|\]/.test(say(id, { contract: 'own' })) && !/  |\[|\]/.test(say(id, { contract: 'qirad' })), `${id}: no stray spaces or brackets`);
  }
  eq(say('return-out-again', { contract: 'own', seasons: 3 }), 'Ali is home from Damascus after three seasons. Will you send Ali out again?');
  eq(say('return-long-trip', { contract: 'own', seasons: 6 }), 'Ali is home from Damascus after six seasons. That is a long time on the road. Ali looks tired.');
  // and the paper a played trip makes carries its contract, so the real return says the same
  const c = noToll(variant(salty, x => { x.city.contracts = { qirad: { agentShare: [1, 3] } }; }));
  const own = playedReturn(c, WOOL), qirad = playedReturn(c, { ...SALTED, contract: 'qirad', partners: 100, purse: 100 });
  ok(own && qirad, 'both trips came home');
  ok(!/partnership/.test(own.ask?.body ?? ''), own.ask?.body);
  eq(own.trip.contract, 'own'); eq(qirad.trip.contract, 'qirad');
});
/** The return paper's data for a plan played to its return, or null. */
function playedReturn(c, plan, seed = 7) {
  let s = outfit(game(c, { seed }), c, plan);
  for (let i = 0; i < 20 && s.phase !== 'recall' && s.phase !== 'ended'; i++) { s = step(s, c); const p = s.desk.find(q => q.kind === 'return'); if (p) return p.data; }
  return null;
}

test('MER-192 problem 11: a lost trip\'s paper shows what its letters moved and counts it in "Over the whole trip", as the Years pass line does', () => {
  const c = variant(calm, x => { x.routes.find(r => r.id === WOOL.route).legs.forEach((l, i) => { l.risk = [0, 0.95][i] ?? 0.95; }); x.city.jump = { wholeLoss: 1, survivesWhole: 1 }; x.city.contracts = { qirad: { agentShare: [1, 3] } }; });
  let found = 0;
  for (let seed = 1; seed <= 40 && !found; seed++) {
    let s = outfit(game(c, { seed }), c, { ...WOOL, purse: 40, cargo: { wool: 8 } });
    s.expeditions[0].book.letters = [{ ref: 'a-letter', title: 'A toll', at: 'hilltown', money: -25 }];
    for (let i = 0; i < 12 && s.phase !== 'recall' && !s.desk.some(p => p.kind === 'lost'); i++) s = step(s, c);
    const d = s.desk.find(p => p.kind === 'lost')?.data;
    if (!d || !d.whole) continue;
    found++;
    const row = d.lines.find(l => l.label === 'Letter');
    ok(row && row.detail && row.amount === -25 && /Mira's letter from Hilltown, "A toll": the house paid 25 coins/.test(row.text), JSON.stringify(row));
    const over = d.lines.find(l => l.label === 'Over the whole trip').text;
    ok(/and its letters cost 25 coins/.test(over), over);
    const put = +over.match(/put in (\d+)/)[1], wage = +(over.match(/paid (\d+) coins in wages/)?.[1] ?? 0), cost = +over.match(/cost it (\d+)/)[1];
    eq(cost, put + wage + 25, 'what the trip cost is what was put in, the wages and the letters');
    eq(sumRows(d).reduce((a, l) => a + l.amount, 0), inDinars(d), 'the sums that are not detail still add up: the letter row is detail');
  }
  ok(found, 'no whole loss in forty seeds');
});

// ---- MER-204 (M4i play problem 3): "Raiders on the Aydhab road" offered an escort for goods lost with the caravan, a season after the trip was wholly lost
// The state: a road card dealt to Mira on the first leg (Harbour to Hilltown, risk 0); its answer queues three things for two seasons on, a follow-up card and a money charge (both about
// the trip) and a flag (not about it); the second leg takes everything (risk 0.95, whole loss), in the same closing the items come due, after the loss and before them.
const followCard = { id: 'follow-up', group: 'followups', kind: 'trade', from: { name: 'A carter', role: 'Road' }, title: 'Raiders on the road', body: 'A carter writes of raiders.', weight: 0, repeat: false,
  choices: [{ id: 'escort', label: 'Hire an escort', now: [{ money: -8 }] }, { id: 'wait', label: 'Wait', now: [] }], note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }] };
const escortCard = charge => ({ id: 'road-escort', group: 'road-escort', kind: 'world', from: { name: 'A carter', role: 'Road' }, title: 'Camels for the desert', body: 'A carter offers camels.', when: { road: ['hilltown'] }, weight: 1000, repeat: false,
  choices: [{ id: 'hire', label: 'Hire them', now: [{ trip: { purse: -5 } }], later: [{ in: 6, card: 'follow-up' }, { in: 6, do: [{ money: -charge }] }, { in: 6, do: [{ flag: 'raid-noted', set: 'now' }] }] }, { id: 'none', label: 'Say nothing', now: [] }],
  note: 'An invented card for testing.', sources: [{ src: 'testport-fiction' }] });
const raided = (charge, risk) => variant(withCards(escortCard(charge), followCard), x => {
  x.routes.find(r => r.id === WOOL.route).legs.forEach((l, i) => { l.risk = i === 0 ? 0 : risk; });
  x.city.jump = { wholeLoss: 1, survivesWhole: 1 };
});
const playRaided = (c, seed) => {
  let s = outfit(game(c, { seed }), c, { ...WOOL, purse: 40 }), dealt = false;
  for (let i = 0; i < 8 && s.phase !== 'recall' && s.phase !== 'ended'; i++) {
    s = step(s, c);
    dealt = dealt || s.desk.some(p => p.ref === 'follow-up');
  }
  return { s, dealt };
};
test('MER-204 (1) a follow-up card and a money charge queued by a trip\'s card are dropped and logged once that trip was wholly lost; a flag effect still fires', () => {
  const seed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].find(sd => {
    const r = playRaided(raided(3, 0.95), sd);
    return r.s.log.some(e => e.kind === 'lost') && r.s.log.some(e => e.kind === 'card' && e.ref === 'road-escort' && e.choice === 'hire');
  });
  ok(seed, 'no seed dealt the road card, had it answered and lost the trip whole');
  const lost = playRaided(raided(3, 0.95), seed), noMoney = playRaided(raided(0, 0.95), seed);
  ok(lost.s.log.some(e => e.kind === 'lost'), 'the trip was lost');
  ok(!lost.dealt, 'the follow-up card was never dealt');
  const gone = lost.s.log.filter(e => e.kind === 'dropped' && /was about .*trip, which was lost/.test(e.reason));
  eq(gone.length, 2, 'the card and the charge are each dropped and logged once: ' + JSON.stringify(gone));
  ok(gone.every(e => e.ref === 'road-escort/hire'), 'the log names the choice that queued them');
  eq(lost.s.queue.filter(q => q.expedition).length, 0, 'nothing of the trip is left in the queue');
  eq(lost.s.money, noMoney.s.money, 'the house\'s money is what it is when the charge is nothing');
  ok(lost.s.flags['raid-noted'] !== undefined, 'the flag, which is not about the trip, was set: ' + JSON.stringify(lost.s.flags));
  // the same road, never lost: the card is dealt and the charge paid, so the guard is not what stopped them
  const safe = playRaided(raided(3, 0), seed), safeFree = playRaided(raided(0, 0), seed);
  ok(safe.dealt, 'on a road that is not lost the follow-up card is dealt');
  ok(safe.s.money < safeFree.s.money, 'and its charge is paid: ' + safe.s.money + ' against ' + safeFree.s.money);
});

done();
