// Content schemas, lint and reading level (ARCHITECTURE 6, 5): node test/content.mjs, from
// Projects/Merchant/. Plain Node. Runs both tools as real processes on data/testport (must
// pass), on data/cairo (must pass) and on each fixture in test/fixtures/ (must fail, naming
// its rule), and pins the syllable counter on named words.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, eq, ok, throws, done } from './lib.mjs';
import { loadContent } from '../js/data.js';
import { holds } from '../js/engine/conditions.js';
import { freshState } from '../js/engine/state.js';
import { validateContent, CONDITION_LEAVES } from '../js/engine/content.js';
import { validateContent as exported } from '../js/engine/index.js';
import { readingLevel, syllables, fkGrade, sentences, longestSentence, CEILINGS } from '../tools/reading-level.mjs';
import { choiceVector, dominates, gradientFailures, lintContent, loadBanned, OPENING_LETTERS, offersIn } from '../tools/lint-content.mjs';
import { playedSeasons, year, seasonName } from '../js/engine/calendar.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'test/fixtures');
const content = await loadContent('testport', { fs });
const cairo = await loadContent('cairo', { fs });
const entries = [{ id: 'testport', tab: 'terms', title: 'T', body: 'B' }, { id: 'harbour-town', tab: 'places', title: 'H', body: 'B' }];
const variant = edit => { const c = structuredClone(content); edit(c); return c; };
const problemsOf = (c, opts) => { try { validateContent(c, opts); return []; } catch (e) { return e.problems; } };
const banned = await loadBanned();

function run(tool, city, overlay) {
  const args = [path.join(ROOT, 'tools', tool), city, ...(overlay ? ['--overlay', path.join(FIX, overlay)] : [])];
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
}

// ---- the tools on the cities
test('lint: data/testport passes', () => { const r = run('lint-content.mjs', 'testport'); eq(r.code, 0, r.out); });
test('reading level: data/testport passes', () => { const r = run('reading-level.mjs', 'testport'); eq(r.code, 0, r.out); });
test('lint: data/cairo (every file empty or minimal) passes', () => { const r = run('lint-content.mjs', 'cairo'); eq(r.code, 0, r.out); });
test('reading level: data/cairo passes', () => { const r = run('reading-level.mjs', 'cairo'); eq(r.code, 0, r.out); });
test('validateContent is exported by the engine index', () => ok(exported === validateContent));

// ---- the fixtures: the named tool fails and names the rule, and only that rule
const lintFixtures = [
  ['no-later', 3, 'no choice has a later effect'],
  ['dominated', 4, 'choice "pay" is at least as good'],
  ['missing-source', 1, 'no source "nowhere-1999"'],
  ['banned-word', 5, 'banned stem "servitude"'],
  ['d5-unlocked', 5, 'unlocks the d5 entry "trade-in-people"'],
  ['unknown-key', 6, 'unknown key "wieght"'],
  ['duplicate-id', 6, 'is used twice'],
  ['web-address', 7, 'web address'],
  ['em-dash', 7, 'em or en dash'],
];
for (const [name, rule, text] of lintFixtures) {
  test(`fixture ${name}: lint fails on rule ${rule} and nothing else`, () => {
    const r = run('lint-content.mjs', 'testport', name);
    eq(r.code, 1, r.out);
    const fails = r.out.split('\n').filter(l => l.startsWith('FAIL'));
    ok(fails.length > 0, 'no FAIL line:\n' + r.out);
    ok(fails.every(l => l.startsWith(`FAIL rule ${rule} `)), `a FAIL line is not rule ${rule}:\n${r.out}`);
    ok(r.out.includes(text), `missing "${text}":\n${r.out}`);
  });
  test(`fixture ${name}: reading level still passes (the fault is the lint's)`, () => {
    const r = run('reading-level.mjs', 'testport', name);
    eq(r.code, 0, r.out);
  });
}
const levelFixtures = [
  ['over-grade', 'FAIL grade ceiling', 'cards[wool-offer].body'],
  ['long-sentence', 'FAIL sentence length', 'a sentence of '],
  ['term-without-entry', 'FAIL term rule', 'uses the term "qirad"'],
];
for (const [name, head, text] of levelFixtures) {
  test(`fixture ${name}: reading level fails with "${head}"`, () => {
    const r = run('reading-level.mjs', 'testport', name);
    eq(r.code, 1, r.out);
    ok(r.out.includes(head) && r.out.includes(text), `missing "${head}" or "${text}":\n${r.out}`);
    ok(r.out.includes('worst ten units'), 'no worst-ten list:\n' + r.out);
  });
  test(`fixture ${name}: lint still passes (the fault is the reading level's)`, () => {
    const r = run('lint-content.mjs', 'testport', name);
    eq(r.code, 0, r.out);
  });
}
for (const name of ['d5-entry-ok', 'term-with-entry']) {
  test(`fixture ${name}: both tools pass`, () => {
    for (const tool of ['lint-content.mjs', 'reading-level.mjs']) { const r = run(tool, 'testport', name); eq(r.code, 0, `${tool}: ${r.out}`); }
  });
}

// ---- rule 8: the direction of trade (MER-51b)
const gradeSrc = [{ src: content.sources[0].id }];
const gradeVariant = (grad, edit = () => {}) => variant(c => { c.city.gradients = [{ note: 'Wool went up the hill.', sources: gradeSrc, ...grad }]; edit(c); });
const rule8 = c => lintContent(c, { banned }).filter(f => f.rule === 8);
test('gradient: testport carries none and passes', () => eq(rule8(content), []));
test('gradient: wool dearer uphill passes', () => eq(rule8(gradeVariant({ good: 'wool', from: ['harbour', 'hilltown'] })), []));
test('gradient: wool dearer downhill fails, naming both stops and both prices', () => {
  const f = rule8(gradeVariant({ good: 'wool', from: ['hilltown', 'harbour'] }));
  eq(f.length, 1, JSON.stringify(f));
  ok(f[0].message.includes('wool at harbour costs 20') && f[0].message.includes('30 at hilltown'), f[0].message);
});
test('gradient: equal prices pass (a tie is allowed)', () => eq(rule8(gradeVariant({ good: 'wool', from: ['harbour', 'hilltown'] }, c => { c.stops.find(s => s.id === 'hilltown').sells.wool.base = 20; })), []));
test('gradient: one cent under fails (the edge is exact)', () => eq(rule8(gradeVariant({ good: 'wool', from: ['harbour', 'hilltown'] }, c => { c.stops.find(s => s.id === 'hilltown').sells.wool.base = 19; })).length, 1));
test('gradient: a tier ties inside itself and is held to the stops before it', () => {
  const salt = grad => rule8(gradeVariant({ good: 'salt', ...grad }, c => { c.stops.find(s => s.id === 'saltmarsh').sells.salt.base = 12; }));
  eq(salt({ from: [['harbour', 'saltmarsh'], 'hilltown'] }), [], 'harbour 10 and saltmarsh 12 tie in a tier; hilltown sells no salt');
  eq(salt({ from: ['harbour', ['saltmarsh', 'hilltown']] }), [], 'saltmarsh 12 above harbour 10');
  eq(salt({ from: ['saltmarsh', ['harbour', 'hilltown']] }).length, 1, 'harbour 10 under saltmarsh 12');
});
test('gradient: a stop that does not sell the good is skipped, not failed', () => eq(rule8(gradeVariant({ good: 'salt', from: ['saltmarsh', 'hilltown', 'harbour'] }, c => { c.stops.find(s => s.id === 'harbour').sells.salt.base = 99; })), []));
test('gradient: an act whose base breaks the order fails though the plain base holds', () => {
  const f = rule8(gradeVariant({ good: 'wool', from: ['harbour', 'hilltown'] }, c => { c.stops.find(s => s.id === 'hilltown').sells.wool.baseByAct = [30, 15, 30]; }));
  eq(f.length, 1, JSON.stringify(f));
  ok(f[0].message.includes('act 2'), f[0].message);
});
test('gradient: an unknown stop, an unknown good and a single stop are schema problems (rule 1)', () => {
  for (const grad of [{ good: 'wool', from: ['harbour', 'nowhere'] }, { good: 'gems', from: ['harbour', 'hilltown'] }, { good: 'wool', from: ['harbour'] }]) {
    ok(problemsOf(gradeVariant(grad)).length > 0, JSON.stringify(grad));
  }
});
test('gradient: a gradient with no note or no source is a schema problem', () => {
  ok(problemsOf(variant(c => { c.city.gradients = [{ good: 'wool', from: ['harbour', 'hilltown'], sources: gradeSrc }]; })).some(p => p.message === 'missing "note"'));
  ok(problemsOf(variant(c => { c.city.gradients = [{ good: 'wool', from: ['harbour', 'hilltown'], note: 'x' }]; })).some(p => p.message === 'missing "sources"'));
});
test('gradient: gradientFailures alone, on plain stops', () => eq(gradientFailures({ good: 'g', from: ['a', 'b'] }, [{ id: 'a', sells: { g: { base: 5 } } }, { id: 'b', sells: { g: { base: 4 } } }], 'x').length, 1));
test('gradient: cairo covers the directions the research records', () => {
  const have = new Set(cairo.city.gradients.map(g => g.good));
  for (const g of ['pepper', 'porcelain', 'incense', 'silk', 'gold', 'sugar', 'linen', 'glass', 'copper', 'wool', 'salt']) ok(have.has(g), `no gradient for ${g}`);
  for (const g of cairo.city.gradients) ok(g.note.length > 20 && g.sources.length > 0, `gradient ${g.good} lacks its note or source`);
});
test('gradient: cairo keeps the trade the right way round (Venice pepper above Alexandria, Calicut below Hormuz)', () => {
  const base = (s, g) => cairo.stops.find(x => x.id === s).sells[g].base;
  ok(base('venice', 'pepper') >= base('alexandria', 'pepper') && base('calicut', 'pepper') <= base('hormuz', 'pepper'));
  eq(rule8(cairo), []);
});

// ---- validateContent
test('validate: testport has no problems', () => eq(problemsOf(content), []));
test('validate: one error lists every problem', () => {
  const c = variant(c2 => { c2.cards[0].wieght = 1; c2.goods[0].sigma = 'high'; c2.stops[0].sells.nothing = { base: 1, depth: 1 }; });
  let err;
  try { validateContent(c); } catch (e) { err = e; }
  ok(err, 'did not throw');
  eq(err.problems.length, 3, err.message);
  for (const part of ['wieght', 'sigma', 'nothing']) ok(err.message.includes(part), `message lacks "${part}":\n${err.message}`);
});
test('validate: an unknown key is an error at any depth', () => {
  for (const edit of [
    c => { c.city.colour = 'red'; },
    c => { c.cards[0].choices[0].extra = 1; },
    c => { c.cards[0].from.rank = 1; },
    c => { c.stops[0].label = { dx: 1, dy: 1, anchor: 'start', z: 2 }; },
    c => { c.cards[0].when = { season: ['spring'], oops: 1 }; },
    c => { c.cards[0].choices[0].now = [{ money: 1, extra: 2 }]; },
  ]) {
    const p = problemsOf(variant(edit));
    ok(p.some(x => x.kind === 'unknown-key'), `no unknown-key problem for ${edit}: ${JSON.stringify(p)}`);
  }
});
test('validate: an agent may carry sources, and a source id that is not in sources.json fails (MER-50)', () => {
  ok(problemsOf(variant(c => { c.agents[0].sources = [{ src: 'testport-fiction', at: 'a note' }]; })).length === 0, 'a good agent source was refused');
  const bad = problemsOf(variant(c => { c.agents[0].sources = [{ src: 'lost-1900' }]; }));
  ok(bad.some(x => String(x.text ?? x.message ?? JSON.stringify(x)).includes('no source "lost-1900"') && JSON.stringify(x).includes('sources')), `no bad-source problem: ${JSON.stringify(bad)}`);
});
test('validate: city.json clusters is a map of ids to names, and anything else fails (MER-44b)', () => {
  ok(problemsOf(variant(c => { c.city.clusters = { 'red-sea': 'The Red Sea' }; })).length === 0, 'a good clusters map was refused');
  ok(problemsOf(variant(c => { c.city.clusters = { 'Red Sea': 'x' }; })).length > 0, 'a cluster id with a capital and a space passed');
  ok(problemsOf(variant(c => { c.city.clusters = { 'red-sea': 7 }; })).length > 0, 'a cluster name that is a number passed');
  ok(problemsOf(variant(c => { c.city.clusters = ['red-sea']; })).length > 0, 'a clusters list passed');
});
test('validate: a reference to nothing is an error (card, good, stop, agent, house, source, entry)', () => {
  for (const [edit, text] of [
    [c => { c.city.opening.plain = ['no-such-card']; }, 'no card "no-such-card"'],
    [c => { c.houses[0].stock = { gold: 1 }; }, 'no good "gold"'],
    [c => { c.routes[0].legs[0].to = 'atlantis'; }, 'no stop "atlantis"'],
    [c => { c.houses[0].agents = ['nobody']; }, 'no agent "nobody"'],
    [c => { c.city.opening.nowhere = ['welcome-note']; }, 'no house "nowhere"'],
    [c => { c.goods[0].sources = [{ src: 'lost-1900' }]; }, 'no source "lost-1900"'],
    [c => { c.cards[0].unlocks = ['ghost-entry']; c.notebook = [{ id: 'real', tab: 'terms', title: 'Real', body: 'Real.' }]; }, 'no notebook "ghost-entry"'],
    [c => { c.calendar.end.event = 'no-event'; }, 'no event "no-event"'],
  ]) {
    const p = problemsOf(variant(edit));
    ok(p.some(x => x.message.includes(text)), `expected "${text}", got ${JSON.stringify(p.map(x => x.message))}`);
  }
});
test('validate: a reference to a kind with an empty file is not checked (a skeleton city)', () => {
  const c = variant(c2 => { c2.notebook = []; });
  eq(problemsOf(c), []); // the testport welcome card unlocks entries its empty notebook does not list
});
test('validate: art, seal and still ids are checked when the art ids are given', () => {
  const p = problemsOf(content, { art: new Set(['desk-day']) });
  ok(p.some(x => x.message.includes('no picture "seal-1"')), JSON.stringify(p));
  eq(problemsOf(content, { art: new Set(['seal-1']) }), []);
});
test('validate: duplicate ids across a kind are errors', () => {
  const p = problemsOf(variant(c => { c.goods.push({ ...c.goods[0] }); }));
  ok(p.some(x => x.kind === 'duplicate-id' && x.path.startsWith('goods.json')), JSON.stringify(p));
});
test('validate: ids are lowercase with hyphens', () => {
  ok(problemsOf(variant(c => { c.goods[0].id = 'Wool_Bale'; })).some(x => /lowercase with hyphens/.test(x.message)));
});
test('validate: a card effect belongs only inside a later entry; an order only in a letter', () => {
  ok(problemsOf(variant(c => { c.cards[0].choices[0].now = [{ card: 'wool-due' }]; })).some(x => /only inside a later/.test(x.message)));
  ok(problemsOf(variant(c => { c.cards[0].choices[0].now = [{ order: { go: 'on' } }]; })).some(x => /order goes only in a letter/.test(x.message)));
});
test('validate: a later entry needs a whole number of seasons and do or card', () => {
  ok(problemsOf(variant(c => { c.cards[0].choices[0].later = [{ in: 0, do: [] }]; })).length > 0);
  ok(problemsOf(variant(c => { c.cards[0].choices[0].later = [{ in: 1 }]; })).some(x => /needs do or card/.test(x.message)));
});
test('validate: every condition leaf is accepted, and agrees with the engine\'s own', () => {
  const state = freshState(content, { seed: 1, length: 'acts', house: 'rich' });
  const samples = {
    season: { season: ['spring'] }, year: { year: [1200, 1202] }, act: { act: 1 }, length: { length: 'acts' },
    notebook: { notebook: 'testport' }, out: { out: { lte: 2 } }, money: { money: { lte: 900 } },
    stock: { stock: 'wool', gte: 1 }, flag: { flag: 'x', not: true }, rep: { rep: 'partners', gte: 1 }, agent: { agent: 'mira', hired: true },
    trip: { trip: { agent: 'mira', is: 'ready' } }, road: { road: ['hilltown'] },
  };
  eq(Object.keys(samples).sort(), Object.keys(CONDITION_LEAVES).sort());
  const c2 = variant(c => { c.notebook = entries; });
  for (const [leaf, cond] of Object.entries(samples)) {
    holds(cond, state, content); // the engine accepts it (throws on an unknown key)
    c2.cards[0].when = cond;
    eq(problemsOf(c2), [], leaf);
  }
  c2.cards[0].when = { all: [samples.notebook, { any: [samples.out, samples.money] }] };
  eq(problemsOf(c2), []);
});
test('validate: the { notebook: id } leaf and lte on money and out (MER-02) are accepted', () => {
  for (const when of [{ notebook: 'testport' }, { money: { lte: 50 } }, { out: { lte: 1 } }, { money: { gte: 10, lte: 90 } }]) {
    eq(problemsOf(variant(c => { c.notebook = entries; c.cards[0].when = when; })), [], JSON.stringify(when));
  }
});
test('validate: a road leaf may say which way, out or home, and nothing else (MER-195)', () => {
  for (const way of ['out', 'home']) eq(problemsOf(variant(c => { c.cards[0].when = { road: ['hilltown'], way }; })), [], way);
  for (const when of [{ road: ['hilltown'], way: 'back' }, { road: ['hilltown'], way: 1 }, { road: ['hilltown'], way: ['out'] }, { notebook: 'testport', way: 'out' }]) {
    ok(problemsOf(variant(c => { c.cards[0].when = when; })).length > 0, JSON.stringify(when));
  }
  eq(problemsOf(variant(c => { c.cards[0].when = { all: [{ season: ['spring'] }, { road: ['hilltown'], way: 'out' }] }; })), [], 'inside all');
});
test('validate: a road leaf names stops, and a typo is an error (MER-157)', () => {
  for (const when of [{ road: ['hilltown'] }, { road: ['saltmarsh', 'hilltown'] }]) eq(problemsOf(variant(c => { c.cards[0].when = when; })), [], JSON.stringify(when));
  for (const when of [{ road: ['hiltown'] }, { road: 'hilltown' }, { road: [] }, { road: [4] }, { road: ['hilltown'], gte: 1 }, { roads: ['hilltown'] }]) {
    ok(problemsOf(variant(c => { c.cards[0].when = when; })).length > 0, JSON.stringify(when));
  }
});
test('validate: a bad condition is an error', () => {
  for (const when of [{ money: 120 }, { season: ['monsoon'] }, { rep: 'partners' }, { flag: 'x', gte: 'two' }, { all: [] }, { bogus: 1 }, { leg: { by: 'dhow' } }]) {
    ok(problemsOf(variant(c => { c.cards[0].when = when; })).length > 0, JSON.stringify(when));
  }
});
test('validate: a letter\'s when may test the expedition, a card\'s may not', () => {
  const letter = { id: 'road-1', kind: 'question', title: 'A question from the road', body: 'Mira asks what to do.', when: { leg: { by: 'mules' } },
    choices: [{ id: 'go', label: 'Go on', now: [{ order: { go: 'on' } }] }, { id: 'wait', label: 'Wait', now: [{ order: { go: 'wait' } }] }],
    note: 'An invented letter.', sources: [{ src: 'testport-fiction' }] };
  eq(problemsOf(variant(c => { c.letters = [letter]; })), []);
  ok(problemsOf(variant(c => { c.letters = [{ ...letter, kind: 'report', choices: letter.choices }]; })).some(x => /not orders/.test(x.message)));
  ok(problemsOf(variant(c => { c.letters = [{ ...letter, kind: 'question', happened: [] }]; })).some(x => /only a report/.test(x.message)));
  ok(problemsOf(variant(c => { c.city.secondSeason.letter = 'road-1'; c.letters = [letter]; })).length === 0);
  ok(problemsOf(variant(c => { c.city.secondSeason.letter = 'no-letter'; c.letters = [letter]; })).some(x => /no letter/.test(x.message)));
});
test('validate: a calendar whose end is not the last season is an error', () => {
  ok(problemsOf(variant(c => { c.calendar.end.season = 9; })).some(x => /not the last season/.test(x.message)));
});
test('validate: a primary source needs a translator field, null for an edition in the original', () => {
  const prim = { id: 'old-1300', author: 'A. Writer', title: 'A Handbook', year: 1300, publisher: null, kind: 'primary', contested: false, period: '1300' };
  ok(problemsOf(variant(c => { c.sources = [...c.sources, prim]; })).some(x => /needs "translator"/.test(x.message)));
  eq(problemsOf(variant(c => { c.sources = [...c.sources, { ...prim, translator: null }]; })), []);
});

// ---- the sources list, data/sources.json (moved there by MER-07). It only grows: write units
// append works, never change an id, so the count is a floor, not a pin.
test('sources: at least the 28 checked works, each with author, title, year and publisher, and no web address', async () => {
  const s = JSON.parse(await fs.readFile(path.join(ROOT, 'data/sources.json'), 'utf8'));
  ok(s.length >= 28, `only ${s.length} works`);
  eq(new Set(s.map(x => x.id)).size, s.length, 'a source id appears twice');
  for (const x of s) for (const k of ['author', 'title', 'year', 'publisher']) ok(x[k], `${x.id} lacks ${k}`);
  ok(!/https?:|www\./i.test(JSON.stringify(s)), 'a web address in the sources');
  for (const id of ['ibn-battuta-1958', 'goitein-1967', 'pegolotti-1936', 'abu-lughod-1989']) ok(s.some(x => x.id === id), `no ${id}`);
  eq(s.find(x => x.id === 'pegolotti-1936').translator, null);
  eq(s.filter(x => x.kind === 'primary').every(x => 'translator' in x), true);
  eq(problemsOf({ ...cairo, sources: s }), [], 'the list validates, inside a city that has it');
  eq(lintContent({ ...cairo, sources: s }, { banned }), [], 'and lints');
});
test('a route leg may carry a when condition and a note; any other unknown key still fails', () => {
  const r = structuredClone(cairo.routes);
  ok(r.length > 0, 'cairo has routes');
  r[0].legs[0].when = { year: [1345, 1347] };
  r[0].legs[0].note = 'estimate';
  eq(problemsOf({ ...cairo, routes: r }), [], 'when and note accepted');
  const bad = structuredClone(r); bad[0].legs[0].when = { year: 'soon' };
  ok(problemsOf({ ...cairo, routes: bad }).length > 0, 'a malformed when is refused');
  const odd = structuredClone(r); odd[0].legs[0].colour = 'red';
  ok(problemsOf({ ...cairo, routes: odd }).length > 0, 'an unknown leg key is refused');
});
test('a choice may carry ui: "outfit-first" and nothing else in that key', () => {
  const c = structuredClone(cairo.cards);
  const first = c.find(x => x.id === 'first-expedition');
  ok(first && first.choices.some(ch => ch.ui === 'outfit-first'), 'the first expedition card opens the one-press outfitting');
  eq(problemsOf({ ...cairo, cards: c }), [], 'accepted');
  first.choices.find(ch => ch.ui).ui = 'open-the-map';
  ok(problemsOf({ ...cairo, cards: c }).length > 0, 'an unknown ui value is refused');
});
test('cairo has every file of ARCH 5, empty or minimal', async () => {
  for (const f of ['city', 'calendar', 'houses', 'goods', 'stops', 'routes', 'agents', 'events', 'notebook', 'terms', 'text', 'letters']) {
    await fs.access(path.join(ROOT, 'data/cairo', `${f}.json`));
  }
  for (const g of ['orders', 'disputes', 'loans', 'tolls', 'gifts', 'hiring', 'followups', 'court', 'faith', 'news']) {
    await fs.access(path.join(ROOT, 'data/cairo/cards', `${g}.json`));
  }
});

// ---- rule 4's arithmetic and the opening-letter exception
test('rule 4: a choice is summed over now and later', () => {
  eq(choiceVector({ now: [{ money: -15 }], later: [{ in: 1, do: [{ money: 10 }, { rep: 'agents', by: 1 }] }] }), { money: -5, 'rep:agents': 1 });
});
test('rule 4: a loan is money now and debt, never free money', () => {
  const v = choiceVector({ now: [{ loan: { from: 'bank', principal: 100, in: 3, rate: 0.1 } }] });
  eq(v, { money: 100, 'debt:bank': -100 });
  ok(!dominates(v, {}) && !dominates({}, v));
});
test('rule 4: dominates needs better somewhere and no worse anywhere', () => {
  ok(dominates({ money: 1 }, { money: 0 }));
  ok(dominates({ money: 1, 'rep:court': 1 }, { money: 1 }));
  ok(!dominates({ money: 1 }, { money: 1 }), 'equal is not better');
  ok(!dominates({ money: 5 }, { money: 0, 'stock:wool': 1 }), 'a trade-off is not domination');
});
test('rule 4: only the opening letters named in the lint\'s head are exempt', () => {
  eq(OPENING_LETTERS, { cairo: ['opening-letter', 'opening-letter-broker', 'first-expedition'], testport: ['welcome-note'] });
  const dominated = id => variant(c => {
    c.cards.find(x => x.id === 'welcome-note').id = id;
    c.city.opening = { plain: [id, 'wool-offer'], rich: [id, 'salt-dispute'] };
  });
  eq(lintContent(content, { banned }), []);
  eq(lintContent(dominated('some-other-card'), { banned }).map(f => f.rule), [4], 'welcome-note\'s choices are dominated; under another id the lint says so');
});
test('rule 20: a card or letter choice with an id the engine reserves fails (MER-155: tabriz-envoys-cairo had \'leave\')', () => {
  const hit = c => lintContent(c, { banned }).filter(f => f.rule === 20);
  eq(hit(content), [], 'testport as it stands');
  const card = hit(variant(c => { c.cards.find(x => x.id === 'wool-offer').choices[1].id = 'leave'; }));
  eq(card.length, 1, JSON.stringify(card));
  ok(/cards\[wool-offer\]/.test(card[0].path) && /reserved/.test(card[0].message), JSON.stringify(card));
  const letter = hit(variant(c => { c.letters[0].choices[0].id = 'leave'; }));
  eq(letter.length, 1, JSON.stringify(letter));
  ok(/letters\[/.test(letter[0].path), JSON.stringify(letter));
});
test('rule 3: a choice with no effect at all fails', () => {
  const f = lintContent(variant(c => { c.cards[0].choices[0].now = []; c.cards[0].choices[0].later = []; }), { banned });
  ok(f.some(x => x.rule === 3 && /has no effect/.test(x.message)), JSON.stringify(f));
});
test('rule 10: a later effect list that adds money and removes stock together fails, either alone passes', () => {
  const later = do_ => variant(c => { c.cards.find(x => x.id === 'wool-offer').choices[1].later = [{ in: 2, do: do_ }]; });
  const hit = c => lintContent(c, { banned }).filter(f => f.rule === 10);
  eq(hit(content), [], 'testport as it stands');
  eq(hit(later([{ money: 40 }])).length, 0, 'money alone');
  eq(hit(later([{ stock: 'wool', by: -10 }])).length, 0, 'stock alone');
  eq(hit(later([{ stock: 'wool', by: 10 }, { money: -40 }])).length, 0, 'stock in and money out');
  const f = hit(later([{ money: 40 }, { stock: 'wool', by: -10 }]));
  eq(f.length, 1, JSON.stringify(f));
  ok(/wool-offer\].choices\[pass\]/.test(f[0].path), f[0].path);
});
test('rule 10 (MER-107): a choice that keeps the stock and pays only later, beside a choice that sells it, fails', () => {
  const card = (sellNow, holdNow, holdLater) => variant(c => {
    const ch = c.cards.find(x => x.id === 'wool-offer').choices;
    ch[0].now = sellNow; ch[1].now = holdNow; ch[1].later = holdLater;
  });
  const hit = c => lintContent(c, { banned }).filter(f => f.rule === 10);
  const sell = [{ money: 40 }, { stock: 'wool', by: -4 }];
  const lateMoney = [{ in: 2, do: [{ money: 30 }] }], lateRep = [{ in: 2, do: [{ rep: 'partners', by: 1 }] }];
  eq(hit(card(sell, [], lateRep)).length, 0, 'hold that earns standing later passes');
  eq(hit(card([{ money: -40 }, { stock: 'wool', by: 4 }], [], lateMoney)).length, 0, 'no choice sells, so late money alone passes');
  eq(hit(card(sell, [{ money: -5 }], lateMoney)).length, 0, 'money now as well as later is a cost, not a free hold');
  const f = hit(card(sell, [], lateMoney));
  eq(f.length, 1, JSON.stringify(f));
  ok(/wool-offer\].choices\[pass\]/.test(f[0].path), f[0].path);
});
test('rule 5: a banned stem is caught at a word start, in any case, and not inside another word', () => {
  const hit = t => lintContent(variant(c => { c.cards[0].body = t; }), { banned }).filter(f => f.rule === 5).length;
  eq(hit('A Servitude is owed.'), 1);
  eq(hit('He thinks of bondage.'), 1);
  eq(hit('The cart was empty.'), 0);
  eq(hit('A slaver at the quay.'), 1);
  eq(hit('Slavic traders came.'), 0, 'Slavic is not a stem match');
});
test('rule 5: a banned stem anywhere but a d5 entry fails, including a good name and an agent', () => {
  ok(lintContent(variant(c => { c.goods[0].name = 'Thrall'; }), { banned }).some(f => f.rule === 5));
  ok(lintContent(variant(c => { c.agents[0].name = 'Bondsman'; }), { banned }).some(f => f.rule === 5));
  ok(lintContent(variant(c => { c.text = { about: [{ id: 'a', body: 'About slaves.', sources: [{ src: 'testport-fiction' }] }] }; }), { banned }).some(f => f.rule === 5));
  eq(lintContent(variant(c => { c.text = { about: [{ id: 'a', body: 'About slaves.', context: 'd5', sources: [{ src: 'testport-fiction' }] }] }; }), { banned }), []);
});
test('rules 5 and 7 reach returns.json (MER-82): a banned stem, a dash or a web address in an entry fails', () => {
  const withRet = edit => variant(c => { c.returns = structuredClone(content.returns?.length ? content.returns : [{ id: 'x', paper: 'loss', title: 'T', body: 'B', choices: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], note: 'n', sources: [{ src: 'testport-fiction' }] }]); edit(c.returns[0]); });
  const rules = edit => lintContent(withRet(edit), { banned }).map(f => f.rule);
  ok(rules(e => { e.body = 'The slaver came.'; }).includes(5), 'banned stem in a body');
  ok(rules(e => { e.choices[0].label = 'Pay \u2014 now'; }).includes(7), 'a dash in a label');
  ok(rules(e => { e.note = 'See example.com for more.'; }).includes(7), 'a web address in a note');
  ok(!rules(e => { e.body = 'The cart was empty.'; }).includes(5) && !rules(e => { e.body = 'The cart was empty.'; }).includes(7), 'plain text passes');
});
test('the cause fact (MER-82): a loss entry may name sea, river, desert or robbers, and nothing else', () => {
  const bad = cause => { try { validateContent(variant(c => { c.returns = [{ id: 'x', paper: 'loss', facts: { cause }, title: 'T', body: 'B', choices: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], note: 'n', sources: [{ src: 'testport-fiction' }] }]; }), {}); } catch (e) { return e.problems.map(p => p.message).join(' | '); } return null; };
  eq(bad(['sea', 'river', 'desert', 'robbers']), null);
  ok(/needs one of sea, river, desert, robbers/.test(bad(['storm']) ?? ''), String(bad(['storm'])));
});
test('rule 2: a fact in text.json needs a source unless it says fact false', () => {
  const t = piece => lintContent(variant(c => { c.text = { about: [piece] }; }), { banned });
  ok(t({ id: 'a', body: 'Cairo was large.' }).some(f => f.rule === 2));
  eq(t({ id: 'a', body: 'Welcome.', fact: false }), []);
  eq(t({ id: 'a', body: 'Cairo was large.', sources: [{ src: 'testport-fiction' }] }), []);
});
test('rule 5: a d5 entry is unreachable by an unlock effect, in now or in a later entry', () => {
  const d5 = { id: 'hard-part', tab: 'terms', title: 'A hard part', body: 'Some words.', context: 'd5', sources: [{ src: 'testport-fiction' }] };
  const lint = edit => lintContent(variant(c => { c.notebook = [...entries, d5]; edit(c); }), { banned }).filter(f => f.rule === 5);
  eq(lint(() => {}), [], 'the entry alone is fine');
  eq(lint(c => { c.cards[0].choices[0].now = [{ unlock: 'hard-part' }]; }).length, 1, 'now');
  eq(lint(c => { c.cards[0].choices[0].later = [{ in: 1, do: [{ unlock: 'hard-part' }] }]; }).length, 1, 'later');
  eq(lint(c => { c.cards[0].unlocks = ['hard-part']; }).length, 1, 'unlocks list');
  eq(lint(c => { c.events[0].do = [{ unlock: 'hard-part' }]; }).length, 1, 'event');
});
test('rule 2: a card, letter, event with a note and notebook entry with no sources fails', () => {
  const r2 = edit => lintContent(variant(edit), { banned }).filter(f => f.rule === 2).map(f => f.path);
  eq(r2(c => { delete c.cards[0].sources; }), [`cards[${content.cards[0].id}]`]);
  eq(r2(c => { c.cards[0].sources = []; }), [`cards[${content.cards[0].id}]`]);
  eq(r2(c => { c.events[0].sources = []; }), ['events[fair-closes]']);
  eq(r2(c => { c.notebook = [{ id: 'e', tab: 'terms', title: 'E', body: 'Body.' }]; c.cards[0].unlocks = ['e']; c.cards[1].unlocks = ['e']; }).filter(p => p.startsWith('notebook')), ['notebook[e]']);
  eq(r2(c => { c.letters = [{ id: 'l', kind: 'question', title: 'T', body: 'B.', choices: [{ id: 'a', label: 'A', now: [{ money: 1 }] }, { id: 'b', label: 'B', now: [{ money: 2 }] }], note: 'N.' }]; }), ['letters[l]']);
});
test('reading level: the file mean fails on its own when every unit is under its own ceiling', () => {
  // Every body and note sits under its own ceiling (7.0 and 8.0) and the mean over them is above 6.5.
  const hard = 'Negotiate considerable administrative documentation';
  const c = variant(c2 => { for (const card of c2.cards) { card.body = hard + '.'; card.note = hard + '.'; } });
  const { failures, means } = readingLevel(c);
  ok(failures.every(f => f.rule === 'file mean' || f.rule === 'grade ceiling'), JSON.stringify(failures));
  ok(means['cards/orders.json'] > 6.5, `mean ${means['cards/orders.json']}`);
  ok(failures.some(f => f.rule === 'file mean'), 'no file mean failure');
  eq(readingLevel(content).failures, []);
});
test('reading level: titles, labels and hints stay out of the file mean (DECISIONS 2026-11-17)', () => {
  // Hard fragments only: the labels, hints and titles of every card grade far above 6.5, the
  // bodies and notes are untouched. Counted, they would push the mean over; left out, it passes.
  const hard = 'Negotiate considerable administrative documentation';
  const c = variant(c2 => {
    for (const card of c2.cards) { card.title = hard; for (const ch of card.choices) { ch.label = hard; ch.hint = hard; } }
  });
  const { failures, units } = readingLevel(c);
  eq(failures, [], JSON.stringify(failures));
  const frag = units.filter(u => u.fragment && u.file.startsWith('cards/')), rest = units.filter(u => !u.fragment && u.file.startsWith('cards/'));
  ok(frag.length > 0 && frag.every(u => u.grade > 6.5), 'the fragments should grade hard');
  ok(rest.every(u => ['card body', 'note'].includes(u.kind)), 'only bodies and notes are in the mean');
  const withFragments = [...frag, ...rest].filter(u => u.file === 'cards/orders.json');
  const mean = withFragments.reduce((a, u) => a + u.grade, 0) / withFragments.length;
  ok(mean > 6.5, `counting the fragments the mean would be ${mean.toFixed(2)}, so a regression to counting them would fail the suite`);
});
test('reading level: a fragment still has the sentence ceiling', () => {
  const long = Array(23).fill('word').join(' ');
  const c = variant(c2 => { c2.cards[0].choices[0].hint = long; });
  eq(readingLevel(c).failures.map(f => f.rule), ['sentence length']);
});
test('reading level: a term is allowed when the card unlocks it by an effect or requires it in when', () => {
  const termed = edit => variant(c => {
    c.notebook = [...entries, { id: 'qirad', tab: 'terms', title: 'Qirad', body: 'A deal.', sources: [{ src: 'testport-fiction' }] }];
    c.terms = [{ word: 'qirad', forms: ['qirads'], entry: 'qirad' }];
    c.cards[0].body = 'Nell offers a qirad. She wants an answer today.';
    edit(c);
  });
  const rules = c => readingLevel(c).failures.map(f => f.rule);
  eq(rules(termed(() => {})), ['term rule'], 'no unlock');
  eq(rules(termed(c => { c.cards[0].unlocks = ['qirad']; })), [], 'unlocks list');
  eq(rules(termed(c => { c.cards[0].choices[0].now = [{ unlock: 'qirad' }]; })), [], 'unlock effect');
  eq(rules(termed(c => { c.cards[0].when = { notebook: 'qirad' }; })), [], 'when leaf');
  eq(rules(termed(c => { c.cards[0].when = { all: [{ season: ['spring'] }, { notebook: 'qirad' }] }; })), [], 'when inside all');
  eq(rules(termed(c => { c.cards[0].when = { any: [{ season: ['spring'] }, { notebook: 'qirad' }] }; })), ['term rule'], 'inside any is not required');
  eq(rules(termed(c => { c.cards[0].body = 'Nell offers two QIRADS. She wants an answer today.'; })), ['term rule'], 'a form, any case');
  eq(rules(termed(c => { c.cards[0].body = 'Nell offers a deal. She wants an answer today.'; c.cards[0].note = 'A qirad is a deal.'; })), [], 'a note may use a term');
  eq(rules(termed(c => { c.notebook = entries; })), ['term rule'], 'a term whose entry is missing');
});
test('banned.json is a plain list of lowercase words and nothing else', async () => {
  const b = JSON.parse(await fs.readFile(path.join(ROOT, 'tools/banned.json'), 'utf8'));
  ok(Array.isArray(b) && b.length >= 10 && b.every(w => typeof w === 'string' && w === w.toLowerCase()));
});

// ---- the syllable counter: word, count
const SYLLABLES = [
  ['the', 1], ['cake', 1], ['table', 2], ['people', 2], ['little', 2], ['simple', 2], ['beautiful', 3], ['merchant', 2],
  ['caravan', 3], ['cairo', 2], ['silver', 2], ['yusuf', 2], ['money', 2], ['wanted', 2], ['asked', 1], ['called', 1],
  ['makes', 1], ['boxes', 2], ['places', 2], ['goes', 1], ['radio', 3], ['india', 3], ['area', 3], ['created', 2],
  ['quiet', 2], ['question', 2], ['nation', 2], ['region', 2], ['whale', 1], ['agree', 2], ['queue', 1], ['year', 1],
  ['every', 2], ['business', 2], ['damascus', 3], ['alexandria', 5], ['dinars', 2], ['notebook', 3], ['played', 1], ['needed', 2],
  ['Sultan\'s', 2], ['Qirad', 2],
];
for (const [w, n] of SYLLABLES) test(`syllables: ${w} is ${n}`, () => eq(syllables(w), n));
test('syllables: a word with no letters has none and every word has at least one', () => {
  eq(syllables('...'), 0);
  eq(syllables('rhythm'), 1);
});

test('grade: pinned values for plain text', () => {
  const g = fkGrade('The cat sat on the mat.');
  ok(Math.abs(g - (0.39 * 6 + 11.8 * 1 - 15.59)) < 1e-9, `got ${g}`);
  eq(fkGrade('...'), null);
});
test('grade: a hard sentence grades far above the ceiling and a plain one far below', () => {
  ok(fkGrade('The negotiation concerning transportation insurance necessitates considerable administrative documentation.') > CEILINGS.body + 10);
  ok(fkGrade('Nell has wool. She wants to sell it.') < CEILINGS.body - 4);
});
test('grade: a term, a place name, a good or a real person counts as at most two syllables', () => {
  const plain = fkGrade('Hasan went to Alexandria today.');
  const fixed = fkGrade('Hasan went to Alexandria today.', new Set(['alexandria']));
  ok(fixed < plain, `${fixed} should be under ${plain}`);
  // ...and a one-syllable name counts as one, not two (gold, salt: MER-31's goods pushed a note over)
  eq(fkGrade('Gold came to Cairo.', new Set(['gold', 'cairo'])), fkGrade('Gold came to Cairo.', new Set(['cairo'])));
});
test('grade: a {template} slot is one two-syllable word', () => {
  eq(fkGrade('{agent} paid {money} dinars.'), 0.39 * 4 + 11.8 * 7 / 4 - 15.59, 'four words, seven syllables');
});
test('sentences: split on . ! ? and a bare fragment is one sentence', () => {
  eq(sentences('One. Two! Three? Four').length, 4);
  eq(sentences('Agree, and buy silk in Damascus').length, 1);
  eq(longestSentence('Go now. Go to the market and buy four loads of wool for the house.'), 13);
});
test('the ceilings are the ones ARCH 6.3 names', () => eq(CEILINGS, { body: 7.0, note: 8.0, fileMean: 6.5, sentence: 22 }));

test('validate: kind is required of every card (MER-81), and a kind outside the four is refused', () => {
  const p = problemsOf(variant(c => { delete c.cards[0].kind; }));
  eq(p.map(x => [x.path.split(' ')[0], x.message]), [['cards[0]', 'missing "kind"']]);
  ok(problemsOf(variant(c => { c.cards[0].kind = 'gossip'; })).length === 1, 'an unknown kind is refused');
  eq(problemsOf(variant(c => {})), [], 'the untouched city is clean');
});
test('data.js: returns.json is loaded by the page\'s loader (fetch as well as fs), and a file a city lacks reads empty (MER-81)', async () => {
  const root = new URL('../data/', import.meta.url);
  const serve = skip => async href => {
    if (skip && skip.test(href)) return { ok: false, status: 404 };
    try { const text = fsSync.readFileSync(new URL(href), 'utf8'); return { ok: true, status: 200, text: async () => text }; }
    catch { return { ok: false, status: 404 }; }
  };
  const viaFetch = await loadContent('testport', { fetch: serve(null), base: root });
  eq(viaFetch.returns, JSON.parse(fsSync.readFileSync(new URL('testport/returns.json', root), 'utf8')));
  ok(viaFetch.returns.length > 0, 'testport has entries');
  eq((await loadContent('testport', { fetch: serve(/returns\.json$/), base: root })).returns, [], 'a city with no returns.json reads an empty list');
});

test('validate: a choice may carry its own result text (MER-88); on a card or a letter it may not use a slot, and it must be a string', () => {
  const withResult = (v, where = 'cards') => variant(c => { c[where][0].choices[0].result = v; });
  eq(problemsOf(withResult('You paid the broker and he left content.')), [], 'a plain result passes');
  ok(problemsOf(withResult('')).some(p => /non-empty string/.test(p.message)), 'an empty one is refused');
  ok(problemsOf(withResult(7)).some(p => /non-empty string/.test(p.message)), 'a number is refused');
  ok(problemsOf(withResult('{agent} paid the broker.')).some(p => /result.*may not use/.test(`${p.path} ${p.message}`)), 'a card\'s result with a slot is refused');
  ok(problemsOf(withResult('{agent} waits.', 'letters')).some(p => /result.*may not use/.test(`${p.path} ${p.message}`)), 'and so is a letter\'s');
});
test('validate: returns.json facts include brought, a true-or-false key on a return entry and not on a loss entry (MER-88)', () => {
  const edit = (paper, facts) => variant(c => { c.returns = [{ id: 'fact-probe', paper, facts, title: 'Home', body: 'Home again.', choices: [{ id: 'ok', label: 'Fine', now: [] }], note: 'An invented entry for testing.' }]; });
  eq(problemsOf(edit('return', { brought: true })), [], 'a return entry may name it');
  ok(problemsOf(edit('return', { brought: 'yes' })).length > 0, 'it is true or false');
  ok(problemsOf(edit('loss', { brought: true })).some(p => /no fact "brought"/.test(p.message)), 'a loss entry has no such fact');
});

// ---- MER-123: offers that tell the truth, fees that cannot take the house below 0, notes that do not repeat

const cairoEdit = edit => { const c = structuredClone(cairo); edit(c); return c; };
const rulesOf = c => lintContent(c, { banned }).map(f => f.rule);
const entryOf = (c, id) => c.returns.find(e => e.id === id), cardOf = (c, id) => c.cards.find(x => x.id === id), letterOf = (c, id) => c.letters.find(x => x.id === id);

test('rule 11: Cairo\'s offers pass, and the numbers behind each broker offer are the ones its words name', () => {
  eq(rulesOf(cairo).filter(r => r >= 11), []);
  // the four broker offers: pepper 2 loads for 200 against 120, silk 1 for 380 against 450, sugar and linen 3 for 110 against 45
  const gaps = Object.fromEntries(['pepper', 'silk', 'sugar', 'linen'].map(g => { const e = entryOf(cairo, `return-sell-${g}`); const o = offersIn(cairo, e.body, g); return [g, [o.length, o[0]?.gap, o[0]?.said]]; }));
  eq(gaps, { pepper: [1, 17, 17], silk: [1, 16, 16], sugar: [1, 19, 19], linen: [1, 19, 19] });
});
test('rule 11: "a little under the market" on a gap of 16 to 31 in every hundred (the play\'s two offers) fails; the same words within 10 pass', () => {
  const little = (id, g) => cairoEdit(c => { const e = entryOf(c, id); e.body = e.body.replace(/That is about \d+ in every hundred less than the usual price in Cairo\./, 'a little under the market.').replace(/(\d) dinars\. a little/, '$1 dinars, a little'); });
  const text = (id, extra) => cairoEdit(c => { const e = entryOf(c, id); e.body = e.body.replace(/(for \d+ dinars)\. That is about \d+ in every hundred less than the usual price in Cairo\./, `$1, a little under the market.${extra ?? ''}`); });
  eq(rulesOf(text('return-sell-silk')).filter(r => r === 11), [11], 'silk at 380 against 450 is 16 in every hundred under');
  eq(rulesOf(text('return-sell-pepper')).filter(r => r === 11), [11], 'pepper at 100 a load against 120 is 17');
  eq(rulesOf(cairoEdit(c => { const e = entryOf(c, 'return-sell-silk'); e.body = e.body.replace('380 dinars', '410 dinars').replace(/\. That is about \d+ in every hundred less than the usual price in Cairo\./, ', a little under the market.'); })).filter(r => r === 11), [], 'silk at 410 is 9 under, which is a little');
});
test('rule 11: an offer that names a gap must name the real one; a "under the market" with no price to check fails', () => {
  eq(rulesOf(cairoEdit(c => { const e = entryOf(c, 'return-sell-silk'); e.body = e.body.replace('about 16', 'about 30'); })).filter(r => r === 11), [11]);
  eq(rulesOf(cairoEdit(c => { cardOf(c, 'broker-bales').body += ' The broker pays a little under the market.'; })).filter(r => r === 11), [11]);
  eq(rulesOf(cairoEdit(c => { const k = cardOf(c, 'gold-comes-to-cairo').choices.find(x => x.id === 'gold'); k.hint = k.hint.replace('90, a little under the 100', '70, a little under the 100'); })).filter(r => r === 11), [11], 'a chest at 70 against 100 is 30 under');
});
test('rule 12: every choice whose later effects cost money requires the money now and later together; take the requires off and the lint names it', () => {
  eq(rulesOf(cairo).filter(r => r === 12), []);
  const costly = [];
  for (const k of ['cards']) for (const c of cairo[k]) for (const ch of c.choices) if ((ch.later ?? []).some(l => (l.do ?? []).some(e => typeof e.money === 'number' && e.money < 0))) costly.push([c.id, ch.id]);
  ok(costly.length >= 11, `${costly.length} choices cost money later`);
  for (const [cid, chid] of costly) eq(rulesOf(cairoEdit(c => { delete cardOf(c, cid).choices.find(x => x.id === chid).requires; })).filter(r => r === 12), [12], `${cid}/${chid}`);
  eq(rulesOf(cairoEdit(c => { const k = cardOf(c, 'khalid-news').choices.find(x => x.id === 'warn'); k.requires = { money: { gte: 8 } }; })).filter(r => r === 12), [12], 'khalid-news costs 8 now and 2 later: requiring 8 is not enough');
});
test('rule 17: a choice that takes money now and could be the only open one requires the money; take the requires off two-judges "settle" and the lint names it (MER-141)', () => {
  eq(rulesOf(cairo).filter(r => r === 17), []);
  eq(rulesOf(cairoEdit(c => { delete cardOf(c, 'two-judges').choices.find(x => x.id === 'settle').requires; })).filter(r => r === 17), [17], 'settle has no sibling that is always open');
  // a card with a way out that costs nothing and needs nothing is not held to it: aydhab-toll's "quseir" needs money, so give it a free third choice
  eq(rulesOf(cairoEdit(c => { const k = cardOf(c, 'aydhab-toll'); delete k.choices.find(x => x.id === 'pay').requires; })).filter(r => r === 17), [17], 'pay with no requires and a sibling that needs money');
  eq(rulesOf(cairoEdit(c => { const k = cardOf(c, 'aydhab-toll'); delete k.choices.find(x => x.id === 'pay').requires; k.choices.push({ id: 'wait', label: 'Wait', now: [] }); })).filter(r => r === 17), [], 'a choice that is always open lets the cost stand');
});
test('rule 19: a sum that lands later is named on the paper that chose it; take the figure out of a hint or a letter and the lint names it (MER-148)', () => {
  eq(rulesOf(cairo).filter(r => r === 19), []);
  // the three cases the M4f play found: a letter's own cost, a later cost behind 'You win nothing back', a later gain behind 'It costs nothing'
  eq(rulesOf(cairoEdit(c => { const l = letterOf(c, 'qus-camels'); l.body = l.body.replace(' It cost 25 of your money.', ''); })).filter(r => r === 19), [19], 'the camel letter without its 25');
  eq(rulesOf(cairoEdit(c => { cardOf(c, 'ali-beyond-the-paper').choices.find(x => x.id === 'forgive').hint = 'You win nothing back. Ali is grateful.'; })).filter(r => r === 19), [19], 'forgive without its 2');
  eq(rulesOf(cairoEdit(c => { cardOf(c, 'abu-bakr-again').choices.find(x => x.id === 'no-favour').hint = 'It costs nothing. Abu Bakr is not pleased.'; })).filter(r => r === 19), [19], 'a later gain left out');
  const counted = [];
  for (const c of cairo.cards) for (const ch of c.choices ?? []) if ((ch.later ?? []).some(l => (l.do ?? []).some(e => typeof e.money === 'number'))) counted.push(`${c.id}/${ch.id}`);
  ok(counted.length >= 50, `${counted.length} choices have a later sum, each named in its hint`);
});
test('rule 13: a bonus costs no more than the letter brings, a card bonus about a trip home needs that agent\'s profit, and a return bonus is for a profit', () => {
  eq(rulesOf(cairo).filter(r => r === 13), []);
  eq(rulesOf(cairoEdit(c => { letterOf(c, 'damascus-early-caravan').choices.find(x => x.id === 'bonus').now[0].money = -30; })).filter(r => r === 13), [13], 'a bonus of 30 on a letter that brings 25');
  eq(rulesOf(cairoEdit(c => { delete cardOf(c, 'samir-comes-home').choices.find(x => x.id === 'more').requires; })).filter(r => r === 13), [13]);
  eq(rulesOf(cairoEdit(c => { cardOf(c, 'samir-comes-home').choices.find(x => x.id === 'more').requires = { all: [{ money: { gte: 5 } }, { flag: 'samir-profit', gte: 2 }] }; })).filter(r => r === 13), [13], 'a flag that allows less than the bonus');
  eq(rulesOf(cairoEdit(c => { entryOf(c, 'return-bonus').facts.outcome = ['profit', 'even']; })).filter(r => r === 13), [13]);
});
test('rule 14: a report offering "You should have waited" must name a wait; the five letters that had none no longer offer it', () => {
  eq(rulesOf(cairo).filter(r => r === 14), []);
  for (const id of ['qus-camels', 'constantinople-sacks', 'alexandria-twenty-in-a-hundred', 'galley-freight', 'nile-slow-boat']) {
    ok(!letterOf(cairo, id).choices.some(ch => /should have waited/.test(ch.label)), `${id} offers no wait to blame`);
    eq(rulesOf(cairoEdit(c => { letterOf(c, id).choices.splice(1, 0, structuredClone(letterOf(c, 'toll-at-aydhab').choices[1])); })).filter(r => r === 14), [14], `${id} with the choice back`);
  }
});

/** The seasons a card's `when` can hold in by its dates and seasons alone: a flag or any other leaf counts as holding. */
function drawable(card, length = 'acts') {
  const ev = (w, idx) => {
    if (!w || typeof w !== 'object') return true;
    if (w.all) return w.all.every(x => ev(x, idx));
    if (w.any) return w.any.some(x => ev(x, idx));
    if (w.year) { const y = year(cairo.calendar, idx); return y >= w.year[0] && y <= w.year[1]; }
    if (w.season) return w.season.includes(seasonName(idx));
    return true;
  };
  return playedSeasons(cairo.calendar, length).filter(idx => ev(card.when, idx));
}
test('(MER-123) "Mali\'s king is in Cairo" can only be drawn before "the Malian company has left Cairo" reaches the desk', () => {
  const arrives = cairo.events.find(e => e.id === 'musa-arrives-cairo').at, leaves = cairo.events.find(e => e.id === 'musa-gold-falls').at;
  const seasons = drawable(cardOf(cairo, 'gold-comes-to-cairo'));
  ok(seasons.length > 0, 'it can be drawn at all');
  ok(Math.min(...seasons) >= arrives, `no earlier than the king's arrival (season ${arrives}): ${seasons}`);
  ok(Math.max(...seasons) < leaves, `and no later than the season before the company leaves (season ${leaves}): ${seasons}`);
});
test('(MER-123) "Bread is dear" is drawn only after the grain notice, and not in the notice\'s season or the next', () => {
  const ev = cairo.events.find(e => e.id === 'grain-shortage-1336'), card = cardOf(cairo, 'grain-from-syria');
  ok(ev.do.some(e => e.flag === 'grain-short-1336'), 'the notice sets the flag the card reads');
  ok(JSON.stringify(card.when).includes('grain-short-1336'), 'the card needs that flag, so it cannot come first');
  const seasons = drawable(card);
  ok(seasons.length > 0 && Math.min(...seasons) >= ev.at + 2, `the card's first season ${Math.min(...seasons)} is two or more after the notice's ${ev.at}`);
  eq(JSON.stringify(card.sources.map(s => s.src)), JSON.stringify(ev.sources.map(s => s.src).filter(s => card.sources.some(c => c.src === s))), 'they do share a source, which is why the gap matters');
});
// The notes and source lines two cards or letters share. The pairs that remain are the ones nobody has had the sources
// to tell apart; a new pair fails here. Letters are held apart at run time by letters.js `repeatsRecent`; two cards are not.
// A pair that shares a note or a source line is allowed only when the content itself keeps the two apart, so a player
// never meets the same fact twice in one season or the next. `apart` names the proof, or null when there is none; a pair with
// no proof must be listed in SHARED_FACTS (MER-126: it held 15 pairs, MER-128: none). Each proof reads the content, not a game.
// MER-128: the last pair, the broker card and the sacks letter, no longer shares: the card tells that Pegolotti lists Alexandria's flax among the goods
// sold at Constantinople, the letter tells the 4 in 100 he takes off for the sack. So the list is empty and a new pair must be proved apart.
const SHARED_FACTS = [];
const everything = [...cairo.cards, ...cairo.letters];
const effectsOf = c => { const out = []; const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { out.push(o); Object.values(o).forEach(walk); } }; walk(c.choices ?? []); return out; };
const sendersOf = id => everything.filter(c => effectsOf(c).some(e => e.card === id)).map(c => ({ card: c, lags: effectsOf(c).filter(e => e.card === id).map(e => e.in) }));
const hiresOf = agent => everything.filter(c => effectsOf(c).some(e => e.hire === agent));
const shortestRoundTrip = () => Math.min(...cairo.routes.map(r => r.legs.reduce((n, l) => n + l.seasons, 0)));
const openingsWith = id => Object.values(cairo.city.opening).filter(list => list.includes(id)).length;
const tripHomeOf = c => { const walk = o => (o && typeof o === 'object') ? (o.trip?.is === 'home' ? o.trip.agent : (Array.isArray(o) ? o : Object.values(o)).map(walk).find(Boolean)) : null; return walk(c.when); };
function apart(a, b) {
  const byId = id => everything.find(c => c.id === id);
  for (const [x, y] of [[a, b], [b, a]]) {
    // y is a follow-up that only x sends, and always two or more seasons later
    const s = sendersOf(y);
    if (s.length === 1 && s[0].card.id === x && s[0].lags.every(n => n >= 2) && byId(y).weight === 0) return 'follow-up two seasons on';
    // y tells of a trip home by an agent that only x hires, and no road is shorter than two seasons there and back
    const agent = tripHomeOf(byId(y));
    if (agent && hiresOf(agent).length === 1 && hiresOf(agent)[0].id === x && shortestRoundTrip() >= 2) return 'trip home after the hire';
  }
  // two openings of different houses: neither is in the pool, and no house opens with both
  const pool = id => byId(id).weight !== 0 || sendersOf(id).length > 0;
  if (!pool(a) && !pool(b) && openingsWith(a) >= 1 && openingsWith(b) >= 1 && !Object.values(cairo.city.opening).some(l => l.includes(a) && l.includes(b))) return 'different houses';
  return null;
}
const sharedPairs = cs => {
  const by = new Map();
  for (const c of cs) {
    for (const k of [c.note && `n:${c.note}`, ...(c.sources ?? []).map(s => `s:${s.src}|${s.at}`)].filter(Boolean)) by.set(k, [...(by.get(k) ?? []), c.id]);
  }
  const pairs = new Set();
  for (const ids of by.values()) for (const a of ids) for (const b of ids) if (a < b) pairs.add(`${a}+${b}`);
  return [...pairs].sort();
};
test('(MER-126) no two cards or letters share a note or a source line unless the content keeps them apart; the Sinai khans are told once', () => {
  const loose = sharedPairs(everything).filter(p => !apart(...p.split('+')));
  eq(loose, SHARED_FACTS, 'the shared pairs with no proof that they stay apart');
  const sinai = everything.filter(c => /Sinai/.test(c.note ?? ''));
  eq(sinai.map(c => c.id), ['damascus-early-caravan'], 'the khans in the sands of Sinai are one paper\'s note');
});
test('(MER-126) the pairs that remain are each kept apart by a proof', () => {
  const kept = sharedPairs(everything).map(p => `${p}: ${apart(...p.split('+'))}`);
  eq(kept, [
    'bales-middling+broker-bales: follow-up two seasons on',
    'ilyas-sends-his-nephew+tadros-first-trip: trip home after the hire',
    'matteo-comes-back+matteo-for-one-load: follow-up two seasons on',
    'opening-letter+opening-letter-broker: different houses',
    'sabbath-carrier+yehuda-returns-favour: follow-up two seasons on',
    'samir-share-count+samir-wants-a-share: follow-up two seasons on',
  ], 'pairs and proofs');
});

// ---- MER-134: the words match what moves

test('rule 15: a hint that says "You gain N dinars" puts the N in now so its +N tag shows; the play\'s +7 and a gain that comes later', () => {
  eq(rulesOf(cairo).filter(r => r === 15), [], 'the content as it stands');
  const keep = cardOf(cairo, 'yusuf-fee')?.choices.find(x => x.id === 'keep') ?? cairo.cards.flatMap(c => c.choices).find(x => x.label === 'Keep the whole fee for the house');
  ok(keep.now.some(e => e.money === 7), 'Keep the whole fee brings its 7 now, like Split the fee brings its 4');
  eq(keep.later.flatMap(l => l.do ?? []).filter(e => e.money).length, 0, 'and not again later');
  const without = cairoEdit(c => { const k = c.cards.flatMap(x => x.choices).find(x => x.label === 'Keep the whole fee for the house'); k.now = k.now.filter(e => !e.money); });
  eq(rulesOf(without).filter(r => r === 15), [15], 'with the 7 taken out of now, the hint has no tag behind it');
  const zub = cairoEdit(c => { const k = cardOf(c, 'zubayda-fee').choices.find(x => x.id === 'no'); k.hint = k.hint.replace(' in two seasons', ''); });
  eq(rulesOf(zub).filter(r => r === 15), [15], 'a gain that comes in two seasons must say so');
});
test('rule 16: a card\'s bonus for a trip that came home requires "<agent>-bonused" unset and sets it', () => {
  eq(rulesOf(cairo).filter(r => r === 16), [], 'the content as it stands');
  const card = cairo.cards.find(c => c.choices.some(ch => ch.id === 'more' && /bonus of 5 dinars/.test(ch.label)));
  const bare = cairoEdit(c => { const k = c.cards.find(x => x.id === card.id).choices.find(x => x.id === 'more'); k.requires.all = k.requires.all.filter(r => r.flag !== 'samir-bonused'); });
  eq(rulesOf(bare).filter(r => r === 16), [16], 'without the gate a 5 can follow a 30');
  const unset = cairoEdit(c => { const k = c.cards.find(x => x.id === card.id).choices.find(x => x.id === 'more'); k.now = k.now.filter(e => e.flag !== 'samir-bonused'); });
  eq(rulesOf(unset).filter(r => r === 16), [16], 'and without setting the flag a 30 can follow the 5');
});
test('MER-134: Ali\'s offer does not count the agents (a second, one at a time); "at no charge" says what it costs; the papers card needs a trip about to leave', () => {
  const ali = cardOf(cairo, 'ali-asks-for-work');
  ok(!/second agent|one agent out|at a time/.test(JSON.stringify(ali)), 'no count of agents in Ali\'s offer');
  const free = cardOf(cairo, 'hajar-pilgrim').choices.find(x => x.id === 'free');
  ok(!/no charge/i.test(free.label) && free.hint.includes('4 dinars'), `${free.label}: ${free.hint}`);
  eq(free.now.find(e => e.money).money, -4, 'and the 4 is what it takes');
  const papers = cardOf(cairo, 'karimi-papers');
  ok(papers.when.all.some(c => c.trip?.is === 'ready'), 'Send two loads under his papers needs an agent ready to go');
});

test('MER-140 rule 18: no sum the house keeps, no label that has the house travel, no cost with no figure; each of the second play\'s slips is fixed in the card', () => {
  eq(rulesOf(cairo).filter(r => r === 18), [], 'the content as it stands');
  const find = (cid, chid) => cardOf(cairo, cid).choices.find(x => x.id === chid);
  ok(!/\d+ dinars/.test(find('sugar-pots', 'pass').hint), 'Amina\'s pass does not name 140 for a house that may hold 130');
  ok(!/^Go with/.test(find('broker-bales', 'look').label) && !/^Hold the gold$/.test(find('gold-price-falls', 'hold').label), 'no travelling house, no gold held that may not be there');
  ok(/warehouse/.test(find('gold-price-falls', 'hold').hint) && /^Any gold/.test(find('gold-price-falls', 'hold').hint), 'the gold hint speaks of any gold in the warehouse, since the house plan may have sent it with an agent');
  ok(/2 dinars/.test(find('karimi-papers', 'alone').hint) && find('karimi-papers', 'alone').later[0].do.some(e => e.money === -2), 'going without papers names its 2 dinars, the sum its later effect takes');
  // broken on purpose, each against its own phrase
  const edit = (cid, chid, key, text) => cairoEdit(c => { cardOf(c, cid).choices.find(x => x.id === chid)[key] = text; });
  eq(rulesOf(edit('sugar-pots', 'pass', 'hint', 'You keep your 140 dinars. Amina will find another buyer.')).filter(r => r === 18), [18], 'a named purse');
  eq(rulesOf(edit('broker-bales', 'look', 'label', 'Go with him and look at every bale')).filter(r => r === 18), [18], 'the house travelling');
  eq(rulesOf(edit('karimi-papers', 'alone', 'hint', 'It costs less. Nabil may feel left out.')).filter(r => r === 18), [18], 'a cost with no figure');
});

// ---- MER-168a: a road card's `trip` effect is a rule-4 axis, so a choice that changes the trip is not "dominated" by one that does nothing
test('lint: a trip effect is an axis of its own for the dominated-choice rule', () => {
  eq(choiceVector({ now: [{ trip: { purse: -5 } }, { trip: { cargo: 'wool', by: 2 } }] }), { 'trip:purse': -5, 'trip:wool': 2 });
  ok(!dominates(choiceVector({ now: [] }), choiceVector({ now: [{ trip: { purse: 5 } }] })), 'doing nothing does not beat a gift to the trip');
});

// ---- MER-187: a card that a follow-up deals can still be dealt in the season it comes due
// `fits` reads only the year and season leaves of a `when` (the rest are not about the calendar and count as met).
const fits = (when, idx, cal) => {
  if (!when) return true;
  if (Array.isArray(when.all)) return when.all.every(c => fits(c, idx, cal));
  if (Array.isArray(when.any)) return when.any.some(c => fits(c, idx, cal));
  if (when.season) return when.season.includes(seasonName(idx));
  if (when.year) return year(cal, idx) >= when.year[0] && year(cal, idx) <= when.year[1];
  return true;
};
/** Every follow-up (a `later` entry with a card, or a card effect inside its `do`) whose target's `when` is not met in the season
    it comes due, for some season the dealing card or letter can itself be dealt in. Lists "source/choice -> target (season)". */
function followUpsExcluded(c) {
  const cal = c.calendar, byId = new Map(c.cards.map(x => [x.id, x])), out = [];
  const last = Math.max(...playedSeasons(cal, 'full'));
  for (const src of [...c.cards, ...c.letters]) for (const ch of src.choices ?? []) for (const l of ch.later ?? []) {
    const targets = [l.card, ...(l.do ?? []).map(e => e && e.card)].filter(Boolean);
    for (const id of targets) {
      const target = byId.get(id);
      if (!target || !target.when) continue;
      for (let s = 0; s <= last; s++) {
        if (!fits(src.when, s, cal) || s + l.in > last) continue;
        if (!fits(target.when, s + l.in, cal)) { out.push(`${src.id}/${ch.id} -> ${id} (dealt in ${seasonName(s)} ${year(cal, s)}, due ${seasonName(s + l.in)} ${year(cal, s + l.in)})`); break; }
      }
    }
  }
  return out;
}
test('MER-187: no follow-up card is excluded by its own `when` in the season it comes due', () => {
  eq(followUpsExcluded(cairo), [], 'the shipped cards');
  // the Florentine petition (summer 1324, 5 seasons) deals the renewal in autumn 1325: a `when` that opens it later is caught
  const late = structuredClone(cairo);
  late.cards.find(x => x.id === 'famagusta-grace-renewed').when = { year: [1327, 1347] };
  const bad = followUpsExcluded(late);
  ok(bad.length === 1 && /famagusta-florentine-petition\/join -> famagusta-grace-renewed \(dealt in summer 1324, due autumn 1325\)/.test(bad[0]), bad.join('; '));
  // a `when` that holds in the due season passes, and the old two-season trigger was inside it too
  const fine = structuredClone(cairo);
  fine.cards.find(x => x.id === 'famagusta-grace-renewed').when = { year: [1324, 1326] };
  eq(followUpsExcluded(fine), []);
  // a season leaf is read the same way
  const season = structuredClone(cairo);
  season.cards.find(x => x.id === 'famagusta-grace-renewed').when = { season: ['spring'] };
  eq(followUpsExcluded(season).length, 1, 'autumn is not spring');
});
test('MER-187: the Florentine petition deals the renewal while the first grant, which ran two years from May 1324, is still running out', () => {
  const petition = cardOf(cairo, 'famagusta-florentine-petition');
  const join = petition.choices.find(x => x.id === 'join');
  eq(join.later.find(l => l.card === 'famagusta-grace-renewed').in, 5, 'five seasons: summer 1324 to autumn 1325');
  eq(join.later.find(l => !l.card).in, 2, 'the court standing still comes in two');
  ok(5 <= 7 - 1, 'and it falls inside the first act (seasons 0 to 7)');
});
test('MER-187: no card names the right of bandar as dandar (Gibb prints bandar)', () => {
  const text = JSON.stringify([cairo.cards, cairo.letters]);
  ok(!/dandar/i.test(text.replace(/"dandar-refused"|calicut-dandar/g, '')), 'a "dandar" is left in a card (the card id and the flag name are save keys and stay)');
  ok(/bandar/.test(cardOf(cairo, 'calicut-dandar').note));
});

test('MER-189 (M4h play 2 problem 9): a hint that says coin comes out of the trip has a trip purse effect to take it', () => {
  const bad = [];
  for (const card of cairo.cards) for (const ch of card.choices ?? []) {
    if (!/out of the trip|from the trip's (?:purse|money)/i.test(`${ch.label} ${ch.hint ?? ''}`) || !/coin|dinar/i.test(`${ch.label} ${ch.hint ?? ''}`)) continue;
    const effects = [...(ch.now ?? []), ...(ch.later ?? []).flatMap(l => l.do ?? [])];
    if (!effects.some(e => e.trip && 'purse' in e.trip)) bad.push(`${card.id}/${ch.id}`);
  }
  eq(bad, [], 'a choice names coin from the trip and takes none');
  const both = cardOf(cairo, 'aden-water-cut').choices.find(c => c.id === 'both');
  ok(!/coin/i.test(`${both.label} ${both.hint}`), 'aden-water-cut asks for cloth only, as its effect takes: ' + both.hint);
});

test('MER-185: 16 more road cards change the trip: the choice that does says what it takes from the trip, and a free choice (when the card has one) comes first and costs standing', () => {
  const CONVERTED = { 'famagusta-florentine-petition': 'join', 'galata-the-franks': 'greek', 'famagusta-greek-go-between': 'find', 'tunis-oil-barrels': 'new', 'damascus-pilgrim-caravan': 'with', 'hormuz-water-price': 'pay', 'qus-camel-hire': 'plain', 'pera-broker-fee': 'his', 'pera-gold-perpers': 'weigh', 'aleppo-army-carts': 'coast', 'qus-nile-tolls': 'each', 'alexandria-mint-fees': 'mint', 'famagusta-customs-names': 'pisan', 'tunis-christian-duty': 'standard', 'qatya-passports': 'wait', 'damascus-bedouin-guards': 'tribute' };
  const bad = [];
  for (const [id, choiceId] of Object.entries(CONVERTED)) {
    const card = cardOf(cairo, id), ch = card.choices.find(x => x.id === choiceId);
    const purse = (ch.now ?? []).find(e => e.trip && 'purse' in e.trip)?.trip.purse;
    if (!(purse < 0)) bad.push(`${id}/${choiceId}: no trip purse effect that takes coin`);
    else if (!new RegExp(`\\b${-purse} dinars?\\b[^.]*out of the trip's purse`).test(ch.hint)) bad.push(`${id}/${choiceId}: the hint does not say ${-purse} dinars out of the trip's purse: ${ch.hint}`);
    if ((ch.now ?? []).some(e => 'money' in e)) bad.push(`${id}/${choiceId}: still takes house money`);
    const free = card.choices.find(x => !(x.now ?? []).some(e => 'money' in e || e.trip) && !x.requires && !(x.later ?? []).some(l => (l.do ?? []).some(e => 'money' in e)));
    if (free) {
      if (card.choices[0] !== free) bad.push(`${id}: the free choice "${free.id}" is not first`);
      const standing = [...(free.now ?? []), ...(free.later ?? []).flatMap(l => l.do ?? [])].some(e => e.rep && e.by < 0);
      if (!standing) bad.push(`${id}/${free.id}: a free choice costs no standing`);
    } else if (card.choices[0] === ch) bad.push(`${id}: a choice that needs the party's purse is first, and the first choice must be one the house can always take`);
  }
  eq(bad, [], 'a converted card breaks a rule');
});

test('MER-197 (M4h play 2 problem 18): a standing hint says who thinks better or less of the house, and says it the way its effect goes', () => {
  const bad = [];
  for (const entry of [...cairo.cards, ...(cairo.letters ?? [])]) for (const ch of entry.choices ?? []) {
    const hint = ch.hint ?? '', at = `${entry.id}/${ch.id}`;
    // "agents lose 1 standing" read as if the house lost it: the words name the group's opinion instead
    if (/\b(gains?|loses?) \d+ standing/i.test(hint)) bad.push(`${at}: says standing as a number: ${hint}`);
    const better = /\bthinks? better\b/i.test(hint), less = /\bthinks? less\b/i.test(hint);
    if (!better && !less) continue;
    const reps = [...(ch.now ?? []), ...(ch.later ?? []).flatMap(l => l.do ?? [])].filter(e => e.rep && typeof e.by === 'number');
    if (better && !reps.some(e => e.by > 0)) bad.push(`${at}: says "better" and no standing goes up: ${hint}`);
    if (less && !reps.some(e => e.by < 0)) bad.push(`${at}: says "less" and no standing goes down: ${hint}`);
  }
  eq(bad, [], 'a standing hint reads the wrong way round');
  const hide = cardOf(cairo, 'jeddah-silver-in-flour').choices.find(c => c.id === 'hide');
  ok(/your agents think less of the house/.test(hide.hint), hide.hint);
});

await done();
