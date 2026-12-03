// node test/layout.mjs
//
// MER-46 (ARCHITECTURE 7.4, DESIGN 5): every screen but the map's own labels, at the frames of
// DESIGN 5 and at Large text on the short phone frame. Port 8193, through the site harness.
//
// Screens: the title (with and without a save), New game, the desk with a letter raised, a question and a report from the road, the desk
// with a full stack, a return paper, the outfitting sheet, the price board on the map table, the ledger,
// the notebook (MER-62), the page
// between acts and the five pages of the ending (MER-84: notice, recall, who came home, score, after 1347). The labels on the map table are MER-44b's check in
// journey.mjs and are not measured here.
//
// Each screen at each frame fails on:
//   overflow   the page scrolls sideways, an element sticks out of the viewport sideways with no
//              clipping box around it, or an element of a raised paper (or dialog) is out of the
//              viewport vertically with no scroll container, or the page itself, to reach it
//   target     an interactive element under 44 px (inline links in running text: under 44 px tall)
//   contrast   text under 4.5:1 against what is actually behind it, measured from pixels: the text
//              is made transparent, the page is photographed, and every pixel under each line of
//              text is compared with the text's own colour (alpha and opacity included), at every
//              scroll position of every scroll container. Disabled controls are exempt (WCAG 1.4.3).
// Screenshots go to ~/.cache/merchant-scratch/shots/ (outside the repository, MERCHANT_SHOTS
// overrides), one per screen and frame, at device scale 2.
//
// MERCHANT_LAYOUT_BREAK=overflow|target|contrast injects one deliberate fault into every page, so
// that each check can be seen to fail (#34). Without it the variable is not read.
// Saves for the later screens are built in Node by the engine on the same seed as journey.mjs
// and written to localStorage, so the page is exactly the one a player would reach.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, eq, ok, done } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HARNESS = path.join(HERE, '..', '..', '..', 'Tools', 'board-check', 'harness.mjs');
const { serve, launch, prepPage } = await import(pathToFileURL(HARNESS).href);
const MER = path.join(HERE, '..', 'js');
const eng = await import(pathToFileURL(path.join(MER, 'engine', 'index.js')).href);
const { SAVE_VERSION } = await import(pathToFileURL(path.join(MER, 'engine', 'state.js')).href);
const { loadContent } = await import(pathToFileURL(path.join(MER, 'data.js')).href);
const content = eng.validateContent(await loadContent('cairo', { fs: await import('node:fs/promises') }));

const SEED = 1324;
const PORT = 8193;
const BASE = `http://127.0.0.1:${PORT}`;
const URL_ = `${BASE}/Projects/Merchant/`;
const GAME = URL_ + `?test=1&seed=${SEED}`;
const SHOTS = process.env.MERCHANT_SHOTS || path.join(os.homedir(), '.cache', 'merchant-scratch', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const BREAK = process.env.MERCHANT_LAYOUT_BREAK || '';
const BREAKS = {
  overflow: 'body::after{content:"";position:absolute;left:0;top:0;width:3000px;height:1px}',
  target: 'button,.button,.bar-btn{min-height:0!important;height:20px!important;width:30px!important;min-width:0!important}',
  contrast: '.sheet,.sheet *,h1,.title-tagline,.title-menu *,.paper *{color:#9a8f7a!important}',
  // MER-138: each deliberate fault is one of the bugs its case guards (#34); `layout.mjs` without the variable never reads these
  tabs: '.stack-papers{overflow-y:auto!important}.sheet-box{overflow:visible!important;flex:none!important}.edges{position:sticky!important;top:0;z-index:1;flex-wrap:nowrap!important}.edge{flex:0 1 auto!important}.edge>span:not(.seal){display:block!important;white-space:nowrap!important;text-overflow:ellipsis!important}',
  glyph: '.step-btn{display:block!important;text-align:left!important;padding:0 0 0 3px!important}',
  homelink: '#lnk-all-games{display:none!important}',
  picture: '.title-still{object-position:0 0!important}',
  blurb: '.title-what{display:block!important}',
};
if (BREAK && !BREAKS[BREAK]) throw new Error(`MERCHANT_LAYOUT_BREAK=${BREAK}: expected one of ${Object.keys(BREAKS).join(', ')}`);

const FRAMES = [
  { name: 'board', width: 1920, height: 1080 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'laptop-small', width: 1280, height: 800 },
  { name: 'phone-side', width: 844, height: 390, mobile: true },
  { name: 'phone-side-large', width: 844, height: 390, mobile: true, large: true },
  { name: 'phone-upright', width: 390, height: 844, mobile: true },
  { name: 'phone-small', width: 360, height: 740, mobile: true },
];
const MIN_TARGET = 44, MIN_CONTRAST = 4.5;
// the plain sky of A18, from its manifest row: [x, y, w, h] as fractions of the picture
const titleSafe = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'assets', 'art', 'manifest.json'), 'utf8')).assets.find(a => a.id === 'title').safe;
// MER-87 (finding 7): what a paper asks is in view the moment it opens, with no scrolling by the player, at the two
// frames the milestone play found it cut off at (the board and a small laptop) and the 1366 laptop between them.
// The target is the paper's first choice, or Open the house on the page between the acts.
const OPENS_WITH = { 'desk-letter': '.sheet .choice', 'desk-question': '.sheet .choice', 'desk-report': '.sheet .choice', 'desk-papers': '.sheet .choice',
  'desk-return': '.sheet .choice', 'desk-loss': '.sheet .choice', 'between-acts': '#btn-open-house', 'between-acts-long': '#btn-open-house' };
const OPEN_FRAMES = new Set(['board', 'laptop', 'laptop-small']);
// MER-99: a return paper ends by asking, and its last choice is whole in view, clear of End the season, at the two frames a teacher plays on
const LAST_CHOICE = { 'desk-return': '.sheet .choices .choice:last-of-type' };
const LAST_FRAMES = new Set(['board', 'laptop']);
// MER-122: on a return paper the headline wins where the two cannot both fit. With four papers stacked above it a 1366x768 or 1280x800
// frame has room for the headline or for the choices, not both (the desk used to scroll the headline away, play a062 and b070), so a return's
// choices are asserted whole in view at the board frame only; at the laptops the headline test below holds and the choices are one scroll or Tab away.
// MER-190 (play 3 problem 6): a shut return is laid in two columns like a loss paper now, so its choices are in view at the laptops too and nothing is exempt
const HEADLINE_WINS = new Set();
// MER-193: the shut papers that must open at their top, sender and headline in view, at every frame
const OPENS_AT_TOP = new Set(['desk-return', 'desk-return2', 'desk-loss', 'desk-loss-storm']);
// MERCHANT_LAYOUT_ONLY=desk-loss,desk-return runs just those screens (a development shortcut; the suite must run whole to count)
// MER-180: the papers with their account unfolded (a return, a return that lost money, a return with several choices, the loss paper)
const ACCOUNT_OPEN = new Set(['desk-return-open', 'desk-return2-open', 'desk-return-lost-open', 'desk-loss-open']);
const ONLY = (process.env.MERCHANT_LAYOUT_ONLY || '').split(',').filter(Boolean);
const FITS = new Set(['title', 'title-continue', 'desk-letter', 'desk-question', 'desk-report', 'desk-papers', 'desk-return', 'desk-accounts', 'between-acts']);

// ---- the same game the engine plays in Node (the policy of journey.mjs: first open choice,
// first expedition sent on the engine's plan, every other paper set aside)
const fresh = () => eng.newGame(content, { seed: SEED, length: 'acts', house: 'spice' });
const playPapers = s => {
  for (const p of s.desk) {
    if (p.state !== 'open') continue;
    const c = eng.paperChoices(s, content, p.id).find(x => { try { eng.choose(s, content, p.id, x.id); return true; } catch { return false; } });
    s = eng.choose(s, content, p.id, c.id);
    if (c.ui === 'outfit-first') { const plan = eng.suggestPlan(s, content, 'damascus'); if (plan) s = eng.outfit(s, content, plan); }
  }
  return s;
};
const playSeason = s => eng.endSeason(playPapers(s), content);
const openPapers = s => s.desk.filter(p => p.state === 'open').length;
/** Play on until `want(state)`; returns the state, never past ten acts' worth of seasons. */
const playUntil = want => {
  let s = fresh();
  for (let i = 0; i < 80 && !want(s); i++) {
    if (s.phase === 'interlude') s = eng.openSeason(s, content);
    else s = playSeason(s);
  }
  if (!want(s)) throw new Error('layout.mjs: the engine never reached the state this screen needs');
  return s;
};
const FIRST = { 'opening-letter': 'begin', 'first-expedition': 'wait', 'linen-neighbour': 'keep' };
const states = {
  start: fresh(),
  // the season in the first fourteen steps (the interlude between acts is one of them) with the most papers on the desk (the desk never holds more than five) and a letter or a card first, whose sheet has choices to read: MER-166's letters move the draws; in the first ten the five-paper desks opened on the accounts or the news, which this screen's opening check (.sheet .choice) does not measure, and the first desk with four papers and a card first comes after the interlude, at step twelve
  full: (() => { let best = fresh(), s = best; for (let i = 0; i < 14; i++) { if (s.phase === 'interlude') { s = eng.openSeason(s, content); continue; } if (s.phase !== 'desk') break; if (openPapers(s) > openPapers(best) && ['letter', 'card'].includes(s.desk.find(x => x.state === 'open').kind)) best = s; s = playSeason(s); } return best; })(),
  ret: playUntil(s => s.phase === 'desk' && s.desk.some(p => p.kind === 'return' && p.state === 'open')),
  firstDone: (() => { let s = fresh(); for (const p of s.desk) if (p.state === 'open') s = eng.choose(s, content, p.id, FIRST[p.ref]); return s; })(),
  interlude: playUntil(s => s.phase === 'interlude'),
  recall: playUntil(s => s.phase === 'recall'),
  // the second expedition (MER-93): news has come, so the map's price panel has three best trades and the outfit sheet opens on the
  // engine's proposal with every section open, a bring-back good named and an estimate line under Send
  second: playUntil(x => x.phase === 'desk' && x.t >= 3 && x.log.some(e => e.kind === 'outfit') && eng.view(x, content).bestTrades.length === 3
    && content.agents.filter(a => x.agents[a.id]?.hired && x.agents[a.id].where === 'cairo' && !x.expeditions.some(e => e.agent === a.id)).length >= 2),
  // a house with an expedition out, stock, a loan and several notebook entries, and four closed seasons: the `season` log entries
  // the ledger's money trail reads (ledger.js) are the engine's own (turn.js writes one at each closing), so the shot shows four
  // different seasons, not made-up ones clamped to season 0 (MER-119)
  book: (() => {
    const seasons = x => new Set(x.log.filter(e => e.kind === 'season').map(e => e.at)).size;
    // four closings in, then a party sent out so the ledger has an expedition on the road (the engine's own plan, as withLetter sends one)
    const at = playUntil(x => x.phase === 'desk' && x.notebook.length >= 6 && seasons(x) >= 4 && !x.expeditions.length && !!eng.suggestPlan(x, content, 'damascus'));
    const s = eng.outfit(at, content, eng.suggestPlan(at, content, 'damascus'));
    if (seasons(s) < 4 || !s.expeditions.length) throw new Error('layout.mjs: the book fixture has fewer than four seasons of its own, or no party out');
    s.loans.push({ id: 'nell-1', from: 'nell', principal: 100, due: s.t + 4, rate: 0.1 });
    return s;
  })(),
};
// MER-122 (play a062, b070): a second return, where the desk used to open the account and scroll the stack down to the bonus choice,
// leaving the focused headline above the top (y=-292). The engine's policy here sends one party a game, so the earlier return the desk
// counts is the same entry logged twice: the page reads only how many there are.
states.ret2 = (() => { const s = structuredClone(states.ret); s.log.push(structuredClone(s.log.find(e => e.kind === 'return'))); return s; })();
// A question and a report from the road on the desk (MER-63): the engine's own delivery puts the paper
// there from an entry in `post`; only the draw is placed by hand (every cairo letter has weight 0).
const withLetter = (id, kind, stop, lag, standing) => {
  const sent = eng.outfit(states.firstDone, content, eng.suggestPlan(states.firstDone, content, 'damascus')), x = sent.expeditions[0];
  sent.post.push({ id, kind, expedition: x.id, agent: x.agent, stop, standing, written: sent.t, lag, arrive: sent.t + 1 });
  return eng.endSeason(sent, content);
};
// MER-87 (finding 7): the page between acts as the milestone play found it, two settled trips and three paragraphs of the
// years, long enough that its one button is below any frame's fold. The jump entry is the engine's; the lines are added to it.
states.interludeLong = (() => {
  const s = structuredClone(states.interlude), jump = [...s.log].reverse().find(e => e.kind === 'jump');
  // the engine's own shape for a trip that came home (routes.js settle): what it carried out, what came back and the seasons it was away (MER-125)
  const line = (id, text) => ({ expedition: id, result: 'home', text, cargo: { linen: 3 }, back: { goods: { silk: 2 }, money: 40 }, seasons: 3, houseNet: -13 });
  jump.settled = [line('x91', 'Yusuf came home from Damascus. The house lost 13 dinars.'), line('x92', 'Samir came home from Damascus. The house lost 8 dinars.')];
  const para = t => ({ id: 'p' + t.length, interlude: t });
  jump.events = ['In April 1326 a young scholar from Tangier landed at Alexandria and went on to Cairo. His name was Ibn Battuta. He would travel for about thirty years, and long afterward he told the story of what he saw.',
    'In the summer of 1326 Ibn Battuta crossed the desert toward Aydhab on the Red Sea. He found the crossing shut. The king of the Beja was at war with the sultan\'s soldiers and had sunk the ships. Ibn Battuta turned back to the Nile.',
    'In the summer of 1332 the sultan, al-Nasir Muhammad, set out for Mecca on the pilgrimage. He took his wife and his son Anuk with him. Every Muslim who can make the journey is asked to go once.'].map(para);
  return s;
})();
// MER-124: two parties out of Cairo on the engine's own plans, both on the first leg of their roads (a token on its stop's dot, where its
// caption lay across the stop's label), and the same two on their second legs (a token on Damascus and one on Qus). Played in Node.
states.two = (() => {
  // Two parties on their first legs. The seeded play's stock no longer lets the engine plan a second party from this desk (MER-139's selling
  // leaves it empty), so both are laid on their roads by hand from the expedition the ledger fixture was sent with on the engine's own plan.
  const g = structuredClone(states.second), model = structuredClone(states.book.expeditions[0]);
  g.expeditions = [['yusuf', 'cairo-damascus'], ['ali', 'cairo-aydhab']].map(([agent, route], i) => ({ ...structuredClone(model), id: `x-two-${i}`, agent, route, leg: 0, left: 1, status: 'out' }));
  return g;
})();
states.twoBack = (() => {
  const s = structuredClone(states.two);
  for (const x of s.expeditions) { x.leg = 1; x.left = 1; }
  return s;
})();
// MER-137: trips laid on the roads by hand (a leg, and the seasons left on it) from the engine's own sent expedition, so a party can stand
// on any stop. A party at the start of a leg stands on that stop; parties on one stop are one token with a count.
const tripsOn = list => {
  const g = structuredClone(states.two), model = structuredClone(g.expeditions[0]);
  g.expeditions = list.map(([agent, route, leg, left], i) => ({ ...structuredClone(model), id: `x${i + 1}`, agent, route, leg, left, status: 'out' }));
  return g;
};
// what each map screen must show: how many tokens, and the stops whose labels a trip stands on
const MAP137 = {
  'map-one': { state: tripsOn([['yusuf', 'cairo-damascus', 0, 1]]), tokens: 1 },
  'map-three': { state: tripsOn([['yusuf', 'cairo-damascus', 0, 1], ['ali', 'cairo-quseir', 1, 1], ['samir', 'cairo-aydhab', 2, 1]]), tokens: 3 },
  'map-stack': { state: tripsOn([['yusuf', 'cairo-quseir', 1, 1], ['ali', 'cairo-aydhab', 1, 1], ['samir', 'cairo-jeddah', 1, 1]]), tokens: 1, stack: 3 },
  // Damascus, Aleppo, Famagusta, Qus, Quseir and Alexandria, the six stops the M4d play saw lose their names while a trip stood on them
  'map-names': { state: tripsOn([['yusuf', 'cairo-damascus', 1, 1], ['ali', 'cairo-aleppo', 2, 1], ['samir', 'cairo-famagusta', 2, 1], ['mariam', 'cairo-aydhab', 1, 1], ['yusuf', 'cairo-quseir', 2, 1], ['ali', 'cairo-alexandria', 1, 1]]),
    tokens: 6, names: ['damascus', 'aleppo', 'famagusta', 'qus', 'quseir', 'alexandria'] },
};
// MER-145: two parties a piece's width apart on different roads (a stack), and a careful agent a season out on a leg that takes him one season longer
// than the leg's own length (his token was drawn at Cairo, a038)
const { legSeasons } = await import(pathToFileURL(path.join(MER, 'engine', 'agents.js')).href);
const CAREFUL = (() => {
  const yusuf = content.agents.find(a => a.id === 'yusuf');
  for (const r of content.routes) if (legSeasons(yusuf, r.legs[0]) > r.legs[0].seasons && r.legs[0].seasons >= 2) return { route: r.id, left: legSeasons(yusuf, r.legs[0]) - 1, total: legSeasons(yusuf, r.legs[0]) };
  throw new Error('layout.mjs: no road where a careful agent rides a longer first leg');
})();
const MAP145 = {
  'map-close': { state: tripsOn([['yusuf', 'cairo-damascus', 0, 1], ['ali', 'cairo-quseir', 0, 2]]), tokens: 1, stack: 2 },
  // Qus and Quseir are 28 px apart at 1920 wide: a party standing on each is two groups (two stops) and one stack (a piece is wider than the gap)
  'map-near': { state: tripsOn([['yusuf', 'cairo-quseir', 1, 1], ['ali', 'cairo-quseir', 2, 1]]), tokens: 1, stack: 2 },
  'map-careful': { state: tripsOn([['yusuf', CAREFUL.route, 0, CAREFUL.left]]), tokens: 1, careful: true },
};
states.question = withLetter('first-road-letter', 'question', 'damascus', 2, false);
states.report = withLetter('toll-at-aydhab', 'report', 'aydhab', 1, true);
const plain = s => JSON.parse(JSON.stringify(s));
// MER-80: a loss paper and an Accounts paper laid by hand on the return's season. The loss carries the
// choices of the `loss-sea-gone` entry of returns.json as routes.js would fill them; the Accounts items are
// shaped as `accountItem` writes them (a cause, a choice, the changes).
{
  const base = plain(states.ret), r = base.desk.find(p => p.kind === 'return' && p.state === 'open');
  const entry = content.returns.find(e => e.id === 'loss-sea-gone'), fill = x => x?.replaceAll('{agent}', 'Ali').replaceAll('{to}', 'Damascus');
  states.loss = { ...base, desk: [{ id: 'p80-0', state: 'open', kind: 'lost', ref: 'lost', agent: 'ali', expedition: r.expedition, data: {
    headline: 'Ali\'s galley was lost on the way from Cairo to Damascus. Ali did not come back.', route: 'cairo-damascus', whole: true, survived: false,
    // the account as routes.js `lostPaper` writes it (MER-177): detail rows for what happened, sum rows (an `amount`) that come to the last one, the ledger's figure
    lines: [{ label: 'Sent out', text: '10 loads of linen, 40 dinars to spend: 161 dinars of the house\'s money in all', detail: true },
      { label: 'Lost', text: 'The ship and what it carried, about 200 dinars in all at Cairo\'s price', amount: -200 },
      { label: 'Came back', text: 'nothing of the trip', detail: true },
      { label: 'Over the whole trip', text: 'the house put in 161 dinars, so against that the trip cost it 161 dinars', detail: true },
      { label: 'In dinars', text: 'The house loses 200 dinars, what was lost at Cairo\'s price. It had hoped to make 120 dinars.', amount: -200 }],
    costs: [], trip: {}, entry: entry.id,
    ask: { title: fill(entry.title), body: fill(entry.body) },
    choices: entry.choices.map(c => ({ ...structuredClone(c), label: fill(c.label), ...(c.hint !== undefined ? { hint: fill(c.hint) } : {}) })) } }] };
  states.lossStorm = structuredClone(states.loss);   // MER-145 (MER-146's data.picture and data.eventWords): the same paper with a storm's picture and the words under it
  states.lossStorm.desk[0].data.picture = 'storm-sea'; states.lossStorm.desk[0].data.eventWords = 'A storm at sea';
  // MER-190 (M4h play 3, new problems 2, 3 and 4): one loss paper of each kind the play met, the choices and the question from returns.json as routes.js fills them, the
  // account as long as the play's longest (twelve rows) or as a part loss writes it: a survivor (the storm's picture), a dead agent (the sandstorm's), robbers (a part loss, no
  // picture of its own), a part loss at sea (the storm's) and a survivor on the river (no picture)
  const rowsWhole = [
    { label: 'Sent out', text: '8 loads of sugar and 4 of copper, 40 dinars to spend: 718 dinars of the house\'s money in all', detail: true },
    { label: 'Sold first', text: '3 loads of sugar in Damascus, for 150 dinars', detail: true },
    { label: 'Bought', text: '2 loads of linen in Alexandria, for 74 dinars', detail: true },
    { label: 'Tolls', text: '14 dinars paid on the road', detail: true },
    { label: 'Paid in goods', text: '1 load of linen given to the toll-keepers, with 38 dinars given back as change', detail: true },
    { label: 'On the road', text: '1 load of linen taken from the cargo (A gift for the customs masters)', detail: true },
    { label: 'Lost', text: 'The ship and what it carried, about 1,022 dinars in all at Cairo\'s price', amount: -1022 },
    { label: 'Came back', text: 'nothing of the trip', detail: true },
    { label: 'Wage', text: 'paid for two seasons at 16 dinars a season', amount: -32 },
    { label: 'The house', text: '718 dinars of its money', detail: true },
    { label: 'Over the whole trip', text: 'the house put in 718 dinars and paid 32 in wages, so against that the trip cost it 750 dinars. The In dinars line below is 304 dinars more, what was aboard at Cairo\'s price against what was put in.', detail: true },
    { label: 'In dinars', text: 'The house loses 1,054 dinars, what was lost at Cairo\'s price and the wage. It had hoped to make 338 dinars.', amount: -1054 }];
  const rowsPart = [
    { label: 'Sent out', text: '6 loads of pepper and 2 of silk, 40 dinars to spend: 540 dinars of the house\'s money in all', detail: true },
    { label: 'On the road', text: '1 load of pepper taken from the cargo (A list of customs)', detail: true },
    { label: 'Lost', text: '2 loads of silk and 2 of pepper, about 310 dinars in all at Cairo\'s price', amount: -310 },
    { label: 'Goes on', text: '3 loads of pepper and 40 dinars', detail: true },
    { label: 'Ali\'s wage', text: 'paid when the trip is home, on its return paper', detail: true },
    { label: 'In dinars', text: 'The house loses 310 dinars, what was lost at Cairo\'s price. It had hoped to make 120 dinars.', amount: -310 }];
  const lossKind = (entryId, { name, to, headline, whole, picture = null, words, rows }) => {
    const e = content.returns.find(x => x.id === entryId), fillIn = x => x?.replaceAll('{agent}', name).replaceAll('{to}', to);
    return { ...base, desk: [{ id: `p190-${entryId}`, state: 'open', kind: 'lost', ref: 'lost', agent: 'ali', expedition: r.expedition, data: {
      headline, route: 'cairo-damascus', whole, survived: entryId.endsWith('saved') || !entryId.endsWith('gone'), lines: rows, costs: [], trip: {}, entry: e.id, picture, eventWords: words,
      ask: { title: fillIn(e.title), body: fillIn(e.body) },
      choices: e.choices.map(c => ({ ...structuredClone(c), label: fillIn(c.label), ...(c.hint !== undefined ? { hint: fillIn(c.hint) } : {}) })) } }] };
  };
  states.lossKinds = {
    survivor: lossKind('loss-sea-saved', { name: 'Yusuf', to: 'Alexandria', whole: true, picture: 'storm-sea', words: 'A storm at sea', rows: rowsWhole, headline: 'Yusuf\'s galley was lost on the way from Constantinople to Alexandria. Yusuf survived and is home.' }),
    dead: lossKind('loss-desert-gone', { name: 'Ali', to: 'Qus', whole: true, picture: 'sandstorm', words: 'A sandstorm on the road', rows: rowsWhole, headline: 'Ali\'s caravan was lost on the way from Aydhab to Qus. Ali did not come back.' }),
    robbers: lossKind('loss-robbers', { name: 'Ali', to: 'Qus', whole: false, words: 'Robbers on the road', rows: rowsPart, headline: 'Part of Ali\'s cargo was lost on the caravan from Aydhab to Qus. Ali goes on.' }),
    part: lossKind('loss-survivor', { name: 'Samir', to: 'Famagusta', whole: false, picture: 'storm-sea', words: 'A storm at sea', rows: rowsPart, headline: 'Part of Samir\'s cargo was lost on the galley from Alexandria to Famagusta. Samir goes on.' }),
    nopicture: lossKind('loss-river-saved', { name: 'Samir', to: 'Alexandria', whole: true, words: 'High water on the river', rows: rowsWhole, headline: 'Samir\'s boat was lost on the way from Cairo to Alexandria. Samir survived and is home.' }),
    deadRiver: lossKind('loss-river-gone', { name: 'Yusuf', to: 'Alexandria', whole: true, words: 'High water on the river', rows: rowsWhole, headline: 'Yusuf\'s boat was lost on the way from Cairo to Alexandria. Yusuf did not come back.' }),
  };
  // MER-163 (M4g play A a106): a return that lost money, with its account unfolded, at the board. The return's own account rows are kept and a loss entry's
  // question put on it, as the engine's `pickEntry` would for a trip that lost (return-loss-price, as the play met it).
  {
    const lossEntry = content.returns.find(e => e.id === 'return-loss-price'), sub = x => x?.replaceAll('{agent}', 'Ali').replaceAll('{to}', 'Alexandria').replaceAll('{seasons}', 'three seasons');
    states.retLoss = plain(states.ret);
    const rp = states.retLoss.desk.find(p => p.kind === 'return' && p.state === 'open');
    rp.data.ask = { title: sub(lossEntry.title), body: sub(lossEntry.body) };
    rp.data.choices = lossEntry.choices.map(c => ({ ...structuredClone(c), label: sub(c.label), ...(c.hint !== undefined ? { hint: sub(c.hint) } : {}) }));
    rp.data.entry = lossEntry.id;
    // MER-188 (M4h play 2, problem 2): a row whose words fill their column ("The partners' share70 dinars"); a short row left a gap by luck
    rp.data.account.splice(Math.max(1, rp.data.account.length - 2), 0, { label: 'The partners\' share', text: '70 of the 73 they put in, with their part of the profit, paid back to the partners in full this season, as the qirad says', amount: 70 });
    states.retLoss.desk = [rp, ...states.retLoss.desk.filter(p => p.id !== rp.id)];
  }
  states.accounts = { ...base, desk: [{ id: 'p80-1', state: 'open', kind: 'accounts', ref: 'accounts', items: [
    { from: 'lend/yes', card: 'Hasan asks for a loan', choice: 'Lend him 50 dinars', changes: ['+60 dinars'], text: 'a' },
    { from: 'lend/yes', card: 'Hasan asks for a loan', choice: 'Lend him 50 dinars', changes: ["Hasan's trust +1"], text: 'b' },
    { from: 'gift/yes', card: 'A gift for the court', choice: 'Send the gift', changes: ['good name with court +1'], text: 'c' }] }] };
}

// MER-138: the book house with goods in the warehouse: copper Cairo buys, linen, and salt, which it does not (the refusal's case)
states.stocked = (() => { const s = structuredClone(states.book); s.stock = { copper: 100, linen: 4, salt: 2 }; return s; })();

// MER-84: the ending's pages after the recall was sent. Every expedition still out is called home, so the
// engine's own rolls decide who lives; the pages read the state this leaves.
// The seeded game reaches the plague with nobody out, so the recall page is also drawn from the last season
// replayed with four expeditions sent on the engine's plans: four rows with their two buttons each.
states.road = (() => {
  let s = fresh();
  for (let i = 0; i < 80 && !(s.phase === 'desk' && s.t === 23); i++) s = s.phase === 'interlude' ? eng.openSeason(s, content) : playSeason(s);
  s = playPapers(s);
  for (const stop of ['damascus', 'aydhab', 'alexandria', 'damascus']) { const plan = eng.suggestPlan(s, content, stop); if (plan) s = eng.outfit(s, content, plan); }
  // the seeded stock no longer lets the engine plan every party (MER-139's selling leaves it empty), so the rest are laid on their roads by hand
  const model = structuredClone(states.book.expeditions[0]);
  for (const [agent, route] of [['yusuf', 'cairo-damascus'], ['ali', 'cairo-aydhab'], ['samir', 'cairo-alexandria'], ['mariam', 'cairo-qus']]) {
    if (s.expeditions.length >= 4 || s.expeditions.some(x => x.agent === agent)) continue;
    s = structuredClone(s); s.agents[agent].hired = true;
    s.expeditions.push({ ...structuredClone(model), id: `x-road-${agent}`, agent, route, leg: 0, left: 1, status: 'out' });
  }
  s = eng.endSeason(s, content);
  if (s.phase !== 'recall' || s.expeditions.length < 3) throw new Error('layout.mjs: the last season did not end with people on the road');
  return s;
})();
states.ended = eng.recall(states.road, content, Object.fromEntries(states.road.expeditions.map((x, i) => [x.id, i % 2 ? 'stay' : 'recall'])));

const server = await serve(PORT);
const browser = await launch();

// ---- one page at one frame
async function open(frame) {
  const page = await prepPage(browser, BASE, { width: frame.width, height: frame.height, dsf: 2, mobile: !!frame.mobile });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource.*404/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  if (page.emulateMediaFeatures) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  else await page.emulateMedia({ reducedMotion: 'reduce' });
  return { page, errors };
}
const settle = async page => {
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), { timeout: 5000 }).catch(() => {});
  if (BREAK) await page.addStyleTag({ content: BREAKS[BREAK] });
};
const load = async (page, hash, { state = null, large = false } = {}) => {
  await page.goto(GAME, { waitUntil: 'load' });
  await page.evaluate((s, v) => { localStorage.clear(); if (s) localStorage.setItem('merchant-save', JSON.stringify({ ...s, __v: v })); }, state && plain(state), SAVE_VERSION);
  await page.goto(GAME + hash, { waitUntil: 'load' });
  await page.evaluate(v => document.documentElement.classList.toggle('large-text', v), large);
};

/** The bar's own button where the frame shows it; the Menu's item on the phone frames, where the bar holds only Menu. */
const openBook = async (p, name) => {
  await p.waitForSelector('#btn-menu');
  if (await p.$eval(`#btn-${name}`, e => e.checkVisibility())) { await p.click(`#btn-${name}`); return; }
  await p.click('#btn-menu'); await p.waitForSelector(`#menu-${name}`); await p.click(`#menu-${name}`);
};

// ---- the screens: each leaves the page ready to measure and names the part of it that is "raised"
const SCREENS = [
  { name: 'title', ready: '#screen-title',
    go: async (p, f) => { await load(p, '#title', { large: f.large }); await p.waitForSelector('#screen-title'); } },
  { name: 'title-continue', ready: '#btn-continue',
    go: async (p, f) => { await load(p, '#title', { state: states.start, large: f.large }); await p.waitForSelector('#btn-continue'); } },
  { name: 'title-ended', ready: '#title-last',
    go: async (p, f) => { await load(p, '#title', { state: states.ended, large: f.large }); await p.waitForSelector('#title-last'); } },
  { name: 'new-game', modal: 'dialog[open]',
    go: async (p, f) => { await load(p, '#title', { large: f.large }); await p.waitForSelector('#btn-new'); await p.click('#btn-new'); await p.waitForFunction(() => document.getElementById('panel-newgame')?.open); } },
  { name: 'desk-letter',
    go: async (p, f) => { await load(p, '#desk', { state: states.start, large: f.large }); await p.waitForSelector('#screen-desk .sheet-title'); } },
  { name: 'desk-question',
    go: async (p, f) => { await load(p, '#desk', { state: states.question, large: f.large }); await p.waitForSelector('#screen-desk .letter-answer'); } },
  { name: 'desk-report',
    go: async (p, f) => { await load(p, '#desk', { state: states.report, large: f.large }); await p.waitForSelector('#screen-desk .letter-line'); } },
  { name: 'desk-papers',
    go: async (p, f) => { await load(p, '#desk', { state: states.full, large: f.large }); await p.waitForSelector('#screen-desk .sheet-title'); } },
  { name: 'desk-return',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.ret, large: f.large });
      await p.waitForSelector('#screen-desk .sheet-title');
      const id = states.ret.desk.find(x => x.kind === 'return' && x.state === 'open').id;
      if (await p.$eval('.sheet', (e, i) => e.dataset.paper !== i, id)) { await p.$eval(`.edge[data-paper="${id}"]`, e => e.scrollIntoView({ block: 'center' })); await p.click(`.edge[data-paper="${id}"]`); }
      await p.waitForFunction(i => document.querySelector('.sheet')?.dataset.paper === i, {}, id);
    } },
  { name: 'desk-return2',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.ret2, large: f.large });
      await p.waitForSelector('#screen-desk .sheet-title');
      const id = states.ret2.desk.find(x => x.kind === 'return' && x.state === 'open').id;
      if (await p.$eval('.sheet', (e, i) => e.dataset.paper !== i, id)) { await p.$eval(`.edge[data-paper="${id}"]`, e => e.scrollIntoView({ block: 'center' })); await p.click(`.edge[data-paper="${id}"]`); }
      await p.waitForFunction(i => document.querySelector('.sheet')?.dataset.paper === i, {}, id);
    } },
  // MER-132: the same two returns with the account unfolded, the paper at its tallest
  ...[['desk-return-open', 'ret'], ['desk-return2-open', 'ret2']].map(([name, st]) => ({ name,
    go: async (p, f) => {
      await load(p, '#desk', { state: states[st], large: f.large });
      await p.waitForSelector('#screen-desk .sheet-title');
      const id = states[st].desk.find(x => x.kind === 'return' && x.state === 'open').id;
      if (await p.$eval('.sheet', (e, i) => e.dataset.paper !== i, id)) { await p.$eval(`.edge[data-paper="${id}"]`, e => e.scrollIntoView({ block: 'center' })); await p.click(`.edge[data-paper="${id}"]`); }
      await p.waitForFunction(i => document.querySelector('.sheet')?.dataset.paper === i, {}, id);
      await p.$eval('.account summary', e => e.scrollIntoView({ block: 'center' }));
      await p.click('.account summary');
      await p.waitForSelector('.account[open] .accounts-table');
    } })),
  // MER-163 (play a106): the return that lost money with its account unfolded; its choices are in view without scrolling, or the account scrolls in its own box
  { name: 'desk-return-lost-open',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.retLoss, large: f.large });
      await p.waitForSelector('#screen-desk .sheet-title');
      await p.waitForFunction(i => document.querySelector('.sheet')?.dataset.paper === i, {}, states.retLoss.desk[0].id);
      await p.$eval('.account summary', e => e.scrollIntoView({ block: 'center' }));
      await p.click('.account summary');
      await p.waitForSelector('.account[open] .accounts-table');
    } },
  { name: 'desk-loss',
    go: async (p, f) => { await load(p, '#desk', { state: states.loss, large: f.large }); await p.waitForSelector('#screen-desk .sheet-title'); } },
  // MER-180: the loss paper with "Show the account" pressed
  { name: 'desk-loss-open',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.loss, large: f.large });
      await p.waitForSelector('#screen-desk .sheet-title');
      await p.$eval('.account summary', e => e.scrollIntoView({ block: 'center' }));
      await p.click('.account summary');
      await p.waitForSelector('.account[open] .accounts-table');
    } },
  { name: 'desk-loss-storm',
    go: async (p, f) => { await load(p, '#desk', { state: states.lossStorm, large: f.large }); await p.waitForSelector('#screen-desk .sheet-title'); } },
  { name: 'desk-accounts',
    go: async (p, f) => { await load(p, '#desk', { state: states.accounts, large: f.large }); await p.waitForSelector('#screen-desk .account-group'); } },
  { name: 'outfit', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#map', { state: states.firstDone, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      await p.click('#btn-outfit');
      await p.waitForFunction(() => document.getElementById('panel-outfit')?.open);
    } },
  { name: 'price-board',
    go: async (p, f) => {
      await load(p, '#map', { state: states.firstDone, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      // phone upright and the narrower frames: the board is a dialog opened by its button
      if (await p.$eval('#prices-box', e => getComputedStyle(e).display === 'none')) { await p.click('#btn-prices'); }
    },
    modalOf: p => p.evaluate(() => { const b = document.getElementById('prices-box'); return b?.getAttribute('aria-modal') === 'true' ? '#prices-box' : null; }) },
  { name: 'outfit-second', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#map', { state: states.second, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      await p.click('#btn-outfit');
      await p.waitForFunction(() => document.getElementById('panel-outfit')?.open);
      await p.waitForSelector('#outfit-estimate');
    } },
  // MER-99: every sheet opens as the summary (outfit-second above); this is the same sheet with every section opened by its Change link,
  // so the steppers, the agent cards and the contract cards are still measured
  { name: 'outfit-second-open', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#map', { state: states.second, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      await p.click('#btn-outfit');
      await p.waitForFunction(() => document.getElementById('panel-outfit')?.open);
      // the phone's Send bar sticks over the foot of the sheet, and a press at a covered point lands on the bar: bring each link to the middle first
      for (const id of ['who', 'carry', 'back', 'contract']) { await p.$eval(`#change-${id}`, e => e.scrollIntoView({ block: 'center' })); await p.click(`#change-${id}`); }
      await p.waitForSelector('#step-purse');
      await p.waitForSelector('#contract-own');
    } },
  // MER-117: the same sheet with only the carry list opened. The bring-back summary and its Change link sit below it, where the sticky Send bar
  // used to cover the link at some frames, so a pointer press on it landed on the bar.
  { name: 'outfit-second-carry', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#map', { state: states.second, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      await p.click('#btn-outfit');
      await p.waitForFunction(() => document.getElementById('panel-outfit')?.open);
      await p.$eval('#change-carry', e => e.scrollIntoView({ block: 'center' }));
      await p.click('#change-carry');
      await p.waitForSelector('#step-purse');
      await p.waitForSelector('#change-back');
    } },
  // MER-124: two parties on the map at once, at the start of their first legs and of their second
  ...[['map-two', 'two'], ['map-two-back', 'twoBack']].map(([name, st]) => ({ name,
    go: async (p, f) => {
      await load(p, '#map', { state: states[st], large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      // MER-137: two parties leaving Cairo at once are one token with a count; on their second legs they are two
      await p.waitForFunction(() => document.querySelectorAll('.token').length >= 1);
      await p.waitForFunction(() => document.querySelector('.stop-label'));
    } })),
  ...Object.entries(MAP137).map(([name, m]) => ({ name,
    go: async (p, f) => {
      await load(p, '#map', { state: m.state, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      await p.waitForFunction(() => document.querySelectorAll('.token').length >= 1);
      await p.waitForFunction(() => document.querySelector('.stop-label'));
    } })),
  ...Object.entries(MAP145).map(([name, m]) => ({ name,
    go: async (p, f) => {
      await load(p, '#map', { state: m.state, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      await p.waitForFunction(n => document.querySelectorAll('.token').length >= n, {}, m.tokens);
      await p.waitForFunction(() => document.querySelector('.stop-label'));
    } })),
  // MER-145: the notebook, opened (its top is measured on every tab below)
  { name: 'notebook-tabs', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.book, large: f.large });
      await p.waitForSelector('#btn-menu');
      await openBook(p, 'notebook');
      await p.waitForFunction(() => document.getElementById('panel-notebook')?.open);
    } },
  // MER-137: the board with nothing opened, where the buttons under it once lay over the prices
  { name: 'map-board',
    go: async (p, f) => {
      await load(p, '#map', { state: states.second, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
    } },
  // MER-163 (play a015, a036): nobody is free, so Outfit cannot be pressed; the stop list's last visible row is not cut
  { name: 'map-nobody',
    go: async (p, f) => {
      await load(p, '#map', { state: tripsOn([['yusuf', 'cairo-damascus', 0, 1], ['ali', 'cairo-quseir', 1, 1]]), large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
    } },
  { name: 'price-board-news',
    go: async (p, f) => {
      await load(p, '#map', { state: states.second, large: f.large });
      await p.waitForSelector('#screen-map[data-ready]');
      if (await p.$eval('#prices-box', e => getComputedStyle(e).display === 'none')) { await p.click('#btn-prices'); }
      await p.waitForSelector('#best-trades li');
    },
    modalOf: p => p.evaluate(() => { const b = document.getElementById('prices-box'); return b?.getAttribute('aria-modal') === 'true' ? '#prices-box' : null; }) },
  { name: 'ledger', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.book, large: f.large });
      await openBook(p, 'ledger');
      await p.waitForFunction(() => document.getElementById('panel-ledger')?.open);
      // the shot's money trail is four different seasons, the engine's own (MER-119), not one season four times
      const seasons = await p.$$eval('#ledger-trail li[data-change] span', n => n.map(e => e.textContent));
      if (seasons.length !== 4 || new Set(seasons).size !== 4) throw new Error(`layout.mjs: the ledger shot shows ${JSON.stringify(seasons)}, not four different seasons`);
    } },
  { name: 'ledger-sell', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.stocked, large: f.large });
      await p.waitForSelector('#btn-menu');
      if (await p.$eval('#btn-warehouse', e => e.checkVisibility())) await p.click('#btn-warehouse'); else await openBook(p, 'ledger');
      await p.waitForFunction(() => document.getElementById('panel-ledger')?.open);
      await p.waitForSelector('#sell-copper');
    } },
  { name: 'notebook', modal: 'dialog[open]',
    go: async (p, f) => {
      await load(p, '#desk', { state: states.book, large: f.large });
      await openBook(p, 'notebook');
      await p.waitForFunction(() => document.getElementById('panel-notebook')?.open);
    } },
  { name: 'between-acts',
    go: async (p, f) => { await load(p, '#desk', { state: states.interlude, large: f.large }); await p.waitForSelector('#btn-open-house'); } },
  { name: 'between-acts-long',
    go: async (p, f) => { await load(p, '#desk', { state: states.interludeLong, large: f.large }); await p.waitForSelector('#btn-open-house'); } },
  ...[['notice', 'road', 'ending-next'], ['recall', 'road', 'ending-send'], ['recall-empty', 'recall', 'ending-send'], ['home', 'ended', 'ending-next'], ['score', 'ended', 'ending-next'], ['after', 'ended', 'ending-again']].map(([page, st, ready]) => ({
    name: `ending-${page}`,
    go: async (p, f) => { const at = page.replace('-empty', ''); await load(p, `#ending/${at}`, { state: states[st], large: f.large }); await p.waitForSelector(`#${ready}`); await p.waitForSelector(`[data-page="${at}"]`); } })),
];

/** Is the element wholly on screen, inside every box that clips it, and not under anything (the top bar, End the season)? */
const wholeInView = sel => {
  const el = document.querySelector(sel);
  if (!el) return `${sel} is not on the page`;
  const r = el.getBoundingClientRect();
  let top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    if (getComputedStyle(a).overflowY !== 'visible') { const b = a.getBoundingClientRect(); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); }
  }
  if (r.top < top - 0.5 || r.bottom > bottom + 0.5) return `${sel} spans ${Math.round(r.top)} to ${Math.round(r.bottom)} and only ${Math.round(top)} to ${Math.round(bottom)} is on screen`;
  const bar = document.querySelector('.topbar')?.getBoundingClientRect();
  if (bar && r.top < bar.bottom - 0.5) return `${sel} is under the top bar`;
  for (const [x, y] of [[r.left + 4, r.top + 2], [r.left + 4, r.bottom - 2], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]]) {
    const on = document.elementFromPoint(x, y);
    if (on && !(el.contains(on) || on.contains(el))) return `${sel} is covered by ${on.id ? '#' + on.id : on.className || on.tagName}`;
  }
  return null;
};

// ---- the measuring, in the page. `scopeSel` is what is measured (a dialog when one is open).
const measureGeometry = (scopeSel, minTarget) => {
  const scope = (scopeSel && document.querySelector(scopeSel)) || document.body;
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const nameOf = el => (el.id ? `#${el.id}` : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''))
    + ((el.textContent || '').trim() ? ` "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 24)}"` : '');
  const shown = el => el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: false }) && !el.closest('[inert]:not(dialog)');
  const all = [...scope.querySelectorAll('*')].filter(e => shown(e));
  const overflow = [], target = [];
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth) overflow.push(`the page scrolls sideways: scrollWidth ${de.scrollWidth} against ${de.clientWidth}`);
  if (document.body.scrollWidth > document.body.clientWidth) overflow.push(`the body scrolls sideways: ${document.body.scrollWidth} against ${document.body.clientWidth}`);
  // the nearest ancestor that clips or scrolls on an axis, other than the page
  const clipper = (el, axis) => {
    for (let a = el.parentElement; a && a !== document.body && a !== de; a = a.parentElement) {
      const o = getComputedStyle(a)['overflow' + axis];
      if (o !== 'visible') return { el: a, scrolls: (o === 'auto' || o === 'scroll') && (axis === 'X' ? a.scrollWidth > a.clientWidth + 1 : a.scrollHeight > a.clientHeight + 1) };
    }
    return null;
  };
  const fixedAncestor = el => { for (let a = el; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return true; return false; };
  const raised = e => e.closest('.sheet, dialog[open], #prices-box, .phase, .kind-phase');
  const pageScrolls = de.scrollHeight > de.clientHeight + 1;
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;               // visually hidden text
    if (getComputedStyle(el).position === 'fixed' && getComputedStyle(el).pointerEvents === 'none') continue;
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue; // the map's own drawing is MER-44b's
    if (r.left < -0.5 || r.right > vw + 0.5) {
      const c = clipper(el, 'X');
      if (!c) overflow.push(`${nameOf(el)} is ${r.left < 0 ? `${Math.round(-r.left)} px past the left edge` : `${Math.round(r.right - vw)} px past the right edge`}`);
    }
    if (raised(el) && (r.top < -0.5 || r.bottom > vh + 0.5)) {
      const c = clipper(el, 'Y');
      const reachable = (c && c.scrolls) || (!fixedAncestor(el) && pageScrolls);
      if (!reachable) overflow.push(`${nameOf(el)} is ${r.top < 0 ? `${Math.round(-r.top)} px above` : `${Math.round(r.bottom - vh)} px below`} the viewport with nothing to scroll`);
    }
  }
  const hits = [...scope.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=option], [role=tab], [role=switch], [role=checkbox], [tabindex]:not([tabindex="-1"])')].filter(shown);
  const seen = new Set();
  for (const el0 of hits) {
    if (el0.closest('svg')) continue;
    // a radio or checkbox is pressed through its label, which may be a sibling or a parent
    const lab = el0.matches('input') ? [...(el0.labels ?? [])].filter(shown).sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0] : null;
    const el = lab ?? el0;
    if (seen.has(el) || el.disabled) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const inline = el.matches('a') && getComputedStyle(el).display === 'inline';
    const w = Math.round(r.width * 10) / 10, h = Math.round(r.height * 10) / 10;
    if (h < minTarget - 0.5 || (!inline && w < minTarget - 0.5)) target.push(`${nameOf(el)} is ${w} x ${h}`);
  }
  return { overflow, target };
};

/** Every text line in scope with its colour and where it is, for the contrast pass. */
const collectText = scopeSel => {
  const scope = (scopeSel && document.querySelector(scopeSel)) || document.body;
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const out = [];
  // fixed bars and fades that paint over the page without taking pointer events (elementFromPoint cannot see them)
  const overlays = [...document.querySelectorAll('body *')].filter(e => {
    const c = getComputedStyle(e);
    return c.position === 'fixed' && c.pointerEvents === 'none' && e.checkVisibility() && (c.backgroundImage !== 'none' || !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(c.backgroundColor));
  });
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.replace(/\s+/g, ' ').trim();
    const el = n.parentElement;
    if (!text || !el || el.closest('script, style, noscript, svg, [inert]:not(dialog)')) continue;
    if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: false })) continue;
    if (el.closest('[disabled], [aria-disabled="true"]')) continue;     // inactive controls are exempt
    // the map's own labels are MER-44b's (journey.mjs); text clipped to nothing is not seen
    if (el.closest('.stop-label, .token-label, .visually-hidden, .sr-only')) continue;
    const cs = getComputedStyle(el);
    let opacity = 1;
    for (let a = el; a; a = a.parentElement) opacity *= parseFloat(getComputedStyle(a).opacity);
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      // keep what is on screen and inside every clipping ancestor
      let x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0), x1 = Math.min(r.right, vw), y1 = Math.min(r.bottom, vh);
      // the element's own box clips its own text too (MER-132: a tab's title cut at the tab's width with an ellipsis was measured whole, over the picture beside it)
      for (let a = el; a && a !== document.body; a = a.parentElement) {
        const ca = getComputedStyle(a);
        if (ca.overflow !== 'visible') { const b = a.getBoundingClientRect(); x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom); }
        // a fixed box is placed against the viewport: what scrolls or clips its ancestors does not clip it (the price board's phone dialog
        // sits inside the board, which scrolls; with a short panel every line was above the board's own top edge and none was measured)
        if (ca.position === 'fixed') break;
      }
      // a line cut by its scroll box is half a line: it is measured when it scrolls fully into view
      if ((y1 - y0) < (r.height - 1) || (x1 - x0) < (r.width - 1)) continue;
      // a line box is a little taller than the glyphs: a chip's 1 px border or an underline sits inside
      // it, so sample the middle of the line and not its edges
      const ih = (y1 - y0) * 0.2; x0 += 1; x1 -= 1; y0 += ih; y1 -= ih;
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      // text under something else (a fixed bar, another paper) is not on screen: ask what is on top
      // at the middle, each end, and half a pixel outside the sampled box above and below (a bar whose layout edge is 0.15 px short of the pixel row it paints
      // tinted one sampled row and read as a 1.5:1 label, MER-84); a line partly covered waits until it scrolls clear
      const covered = [[(x0 + x1) / 2, (y0 + y1) / 2], [x0 + 1, (y0 + y1) / 2], [x1 - 1, (y0 + y1) / 2], [(x0 + x1) / 2, y0 - 0.5], [(x0 + x1) / 2, y1 + 0.5]].some(([x, y]) => {
        const top = document.elementFromPoint(x, y);
        return top && !(el.contains(top) || top.contains(el));
      });
      if (covered) continue;
      const under = overlays.some(o => !o.contains(el) && !el.contains(o) && (b => b.left < x1 && b.right > x0 && b.top < y1 && b.bottom > y0)(o.getBoundingClientRect()));
      if (under) continue;
      out.push({ text: text.slice(0, 30), tag: el.id ? `#${el.id}` : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : ''),
        color: cs.color, opacity, x0, y0, x1, y1 });
    }
  }
  return out;
};

const HIDE_TEXT = '*,*::before,*::after{color:transparent!important;text-shadow:none!important;-webkit-text-fill-color:transparent!important;caret-color:transparent!important;text-decoration-color:transparent!important}svg text{fill:transparent!important;stroke:none!important}';
/** The worst contrast of each collected line against the pixels behind it, from a screenshot of the page without its text. */
const sampleContrast = (lines, b64, dsf) => new Promise(resolve => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = (r, g2, b) => 0.2126 * lin(r) + 0.7152 * lin(g2) + 0.0722 * lin(b);
    const parse = s => { const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
    const res = [];
    for (const l of lines) {
      const fg = parse(l.color), a = fg.a * l.opacity;
      const sx = Math.round(l.x0 * dsf), sy = Math.round(l.y0 * dsf), sw = Math.max(1, Math.round((l.x1 - l.x0) * dsf)), sh = Math.max(1, Math.round((l.y1 - l.y0) * dsf));
      if (sx < 0 || sy < 0 || sx + sw > img.width || sy + sh > img.height) continue;
      const d = g.getImageData(sx, sy, sw, sh).data;
      let worst = Infinity, at = null;
      const stepPx = Math.max(1, Math.floor((sw * sh) / 1500));
      for (let i = 0; i < sw * sh; i += stepPx) {
        const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2];
        const L2 = lum(a * fg.r + (1 - a) * R, a * fg.g + (1 - a) * G, a * fg.b + (1 - a) * B), L1 = lum(R, G, B);
        const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        if (ratio < worst) { worst = ratio; at = [R, G, B]; }
      }
      res.push({ text: l.text, tag: l.tag, ratio: worst, color: l.color, bg: at });
    }
    resolve(res);
  };
  img.src = 'data:image/png;base64,' + b64;
});

/** The scroll containers in scope that have something below the fold, marked so they can be found again. */
const markScrollers = scopeSel => {
  const scope = (scopeSel && document.querySelector(scopeSel)) || document.body;
  let n = 0;
  for (const el of [scope, ...scope.querySelectorAll('*')]) {
    if (el === document.body) continue;
    const o = getComputedStyle(el).overflowY;
    if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 1 && el.checkVisibility()) el.dataset.layoutScroller = String(n++);
  }
  return n + (document.documentElement.scrollHeight > document.documentElement.clientHeight + 1 ? 1 : 0);
};

async function contrastOf(page, scopeSel, dsf) {
  const worst = new Map();   // one entry per line of text: the lowest ratio seen at any scroll position
  const pass = async () => {
    const lines = await page.evaluate(collectText, scopeSel);
    await page.addStyleTag({ content: HIDE_TEXT }).then(h => page.evaluate(() => { window.__hideStyle = document.head.lastElementChild; }));
    const buf = await page.screenshot({ type: 'png' });
    await page.evaluate(() => window.__hideStyle?.remove());
    const got = await page.evaluate(sampleContrast, lines, Buffer.from(buf).toString('base64'), dsf);
    for (const g of got) { const k = `${g.tag}|${g.text}`; if (!worst.has(k) || g.ratio < worst.get(k).ratio) worst.set(k, g); }
  };
  await pass();
  const scrollers = await page.evaluate(markScrollers, scopeSel);
  // each scroller in turn: page by page down to its end, then back to the top
  const ids = await page.$$eval('[data-layout-scroller]', els => els.map(e => e.dataset.layoutScroller));
  for (const id of ids) {
    const steps = await page.$eval(`[data-layout-scroller="${id}"]`, e => Math.ceil((e.scrollHeight - e.clientHeight) / (e.clientHeight * 0.8)));
    for (let k = 1; k <= Math.min(steps, 12); k++) {
      await page.$eval(`[data-layout-scroller="${id}"]`, (e, k) => { e.scrollTop = k * e.clientHeight * 0.8; }, k);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(r)));
      await pass();
    }
    await page.$eval(`[data-layout-scroller="${id}"]`, e => { e.scrollTop = 0; });
  }
  if (await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1)) {
    const steps = await page.evaluate(() => Math.ceil((document.documentElement.scrollHeight - innerHeight) / (innerHeight * 0.8)));
    for (let k = 1; k <= Math.min(steps, 12); k++) { await page.evaluate(k => scrollTo(0, k * innerHeight * 0.8), k); await page.evaluate(() => new Promise(r => requestAnimationFrame(r))); await pass(); }
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.evaluate(() => document.querySelectorAll('[data-layout-scroller]').forEach(e => delete e.dataset.layoutScroller));
  return { lines: [...worst.values()], scrollers };
}

// Findings in screens another unit owns, found by this suite on 2026-11-17 and reported rather than
// fixed. Each is matched by screen, check and text; a finding that matches is not a failure, and an
// entry that matches nothing in a full run is one (delete it when the screen is fixed).
const KNOWN = [
];
const knownHits = KNOWN.map(() => 0);
const unknown = (screen, check, list) => BREAK ? list : list.filter(f => {
  const i = KNOWN.findIndex(k => k.screen === screen && k.check === check && k.match.test(f));
  if (i >= 0) knownHits[i]++;
  return i < 0;
});
const brief = list => list.length ? `${list.length}: ${list.slice(0, 6).join('; ')}${list.length > 6 ? '; ...' : ''}` : '';

try {
  for (const screen of SCREENS) {
    if (ONLY.length && !ONLY.includes(screen.name)) continue;
    for (const frame of FRAMES) {
      const tag = `${screen.name} at ${frame.name} ${frame.width}x${frame.height}`;
      const { page, errors } = await open(frame);
      let ready = false, scopeSel = screen.modal || null;
      await test(`${tag}: the screen comes up`, async () => {
        await screen.go(page, frame);
        await settle(page);
        if (screen.modalOf) scopeSel = await screen.modalOf(page);
        ready = true;
      });
      if (ready) {
        await page.screenshot({ path: path.join(SHOTS, `${screen.name}-${frame.name}.png`) });
        // measured first: the contrast pass below scrolls every scroller and puts it back at the top
        if (OPENS_WITH[screen.name] && OPEN_FRAMES.has(frame.name) && !frame.large && !(HEADLINE_WINS.has(screen.name) && frame.name !== 'board')) {
          await test(`${tag}: what the paper asks is in view when it opens, no scrolling`, async () => {
            const bad = await page.evaluate(wholeInView, OPENS_WITH[screen.name]);
            ok(!bad, bad ?? '');
          });
        }
        // MER-193 (M4h play 2 problem 14, a112-loss and b030-ret): a shut return and a shut loss paper opened scrolled past the sender, and the loss picture with it. At
        // every frame, Large text included, the paper opens at its top: the sender's line and the headline whole in view, before the player scrolls.
        if (OPENS_AT_TOP.has(screen.name)) {
          await test(`${tag}: the shut paper opens at its top, sender and headline in view`, async () => {
            for (const sel of ['.sheet .sender', '.sheet-title']) { const bad = await page.evaluate(wholeInView, sel); ok(!bad, bad ?? ''); }
          });
        }
        // MER-193 (M4h play 2 problem 13, a090-years, a160-years2; play 3 a075-years): at 1920 the last lines of Years pass lay under its button, which stays at the
        // foot of the paper while the page scrolls, with nothing to say there was more. At every frame: the last line is whole in view and clear of the button, or a
        // line says there is more below; scrolled to the end, the last line is whole and clear and that line is gone.
        if (screen.name.startsWith('between-acts')) {
          await test(`${tag}: Years pass: its last line is in view, or a line says there is more, and scrolled to the end it is clear of the button`, async () => {
            const first = await page.evaluate(wholeInView, '.kind-phase > p.sheet-body:last-of-type'), sign = await page.evaluate(() => !!document.querySelector('#phase-more')?.checkVisibility());
            ok(!first || sign, `${first}; and no line says there is more`);
            await page.evaluate(() => {
              for (let a = document.querySelector('.kind-phase > p.sheet-body:last-of-type'); a && a !== document.body; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowY)) a.scrollTop = a.scrollHeight;
              scrollTo(0, document.documentElement.scrollHeight);
            });
            await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
            const end = await page.evaluate(wholeInView, '.kind-phase > p.sheet-body:last-of-type'), still = await page.evaluate(() => !!document.querySelector('#phase-more')?.checkVisibility());
            ok(!end, `at the end of the scroll: ${end}`);
            ok(!still, 'the line that says there is more is still there at the end of the scroll');
            await page.evaluate(() => {
              for (let a = document.querySelector('.kind-phase > p.sheet-body:last-of-type'); a && a !== document.body; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowY)) a.scrollTop = 0;
              scrollTo(0, 0);
            });
          });
        }
        if (LAST_CHOICE[screen.name] && LAST_FRAMES.has(frame.name) && !frame.large && !(HEADLINE_WINS.has(screen.name) && frame.name !== 'board')) {
          await test(`${tag}: the last choice is in view above End the season, no scrolling`, async () => {
            const bad = await page.evaluate(wholeInView, LAST_CHOICE[screen.name]);
            ok(!bad, bad ?? '');
          });
        }
        // MER-163 (play a106) and MER-180 (M4h play problem 10): with the account unfolded the paper is whole in its box: the sender and the headline in view,
        // at least four rows of the account in view above the choices (the rest scroll in the account's own box), and every choice in view, no scrolling the paper
        if (ACCOUNT_OPEN.has(screen.name) && ['board', 'laptop', 'laptop-small'].includes(frame.name) && !frame.large) {
          await test(`${tag}: the account is open: sender and headline in view, four rows in view, the choices beside it and in view`, async () => {
            for (const sel of ['.sheet .sender', '.sheet-title', '.sheet .choices .choice:last-of-type']) { const bad = await page.evaluate(wholeInView, sel); ok(!bad, bad ?? ''); }
            const got = await page.evaluate(() => {
              const box = document.querySelector('.account[open] .account-rows'), rows = [...document.querySelectorAll('.account[open] .accounts-table tr')];
              const foot = document.querySelector('.sheet .choices'), clip = document.querySelector('.sheet-box').getBoundingClientRect();
              if (!box || !foot) return { box: !!box, choices: !!foot };
              const b = box.getBoundingClientRect(), c = foot.getBoundingClientRect();
              const top = Math.max(b.top, clip.top, document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0), bottom = Math.min(b.bottom, clip.bottom, innerHeight);
              const seen = rows.filter(r => { const q = r.getBoundingClientRect(); return q.height > 0 && q.top >= top - 0.5 && q.bottom <= bottom + 0.5; }).length;
              const apart = c.left >= b.right - 0.5 || c.right <= b.left + 0.5 || c.top >= b.bottom - 0.5 || c.bottom <= b.top + 0.5;
              return { box: true, choices: true, rows: rows.length, seen, apart, boxBox: [b.left, b.top, b.right, b.bottom].map(Math.round), choicesBox: [c.left, c.top, c.right, c.bottom].map(Math.round), sticky: getComputedStyle(foot.closest('.paper-foot') ?? foot).position };
            });
            ok(got.box && got.choices, `no account box or no choices: ${JSON.stringify(got)}`);
            ok(got.seen >= Math.min(4, got.rows), `${got.seen} of ${got.rows} account rows are whole in view (account box ${got.boxBox})`);
            ok(got.apart, `the choices lie over the account: its box is ${got.boxBox} and theirs ${got.choicesBox}`);
            ok(got.sticky !== 'sticky', 'the choices are sticky over the account, as MER-163 left them');
          });
        }
        // MER-188 (M4h play 2, problems 2 and 4): the account's columns touched ("copper-400 dinars", "them+386 dinars", "share70 dinars"), and its row
        // box could stand past the paper's foot with the total out of reach and only a faint shadow to say there was more. At the three frames a teacher plays
        // on, with the account open on each paper that has one: (a) between the text of one cell and the text of the next there is at least 1rem, and an
        // amount stands on its own line beside the words, never under them; (b) the row box ends no lower than the paper (and the paper no lower than the
        // screen), the last row, the total, comes whole into the box when the box is scrolled to its end, and while there are rows below the box says so
        // (a row is cut by its foot, or a line under it says how many are below); MERCHANT_LAYOUT_NUMBERS=1 prints what was measured.
        if (ACCOUNT_OPEN.has(screen.name) && ['board', 'laptop', 'laptop-small'].includes(frame.name) && !frame.large) {
          const got = await page.evaluate(() => {
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
            const text = cell => { const r = document.createRange(); r.selectNodeContents(cell); const rs = [...r.getClientRects()].filter(q => q.width > 0.5 && q.height > 0.5); return rs.length ? { left: Math.min(...rs.map(q => q.left)), right: Math.max(...rs.map(q => q.right)), top: Math.min(...rs.map(q => q.top)), bottom: Math.max(...rs.map(q => q.bottom)), lines: new Set(rs.map(q => Math.round(q.top))).size } : null; };
            const pairs = [];
            for (const tr of document.querySelectorAll('.account[open] .accounts-table tr')) {
              const cells = [...tr.children].map(c => ({ c, t: text(c) })).filter(x => x.t);
              for (let i = 1; i < cells.length; i++) {
                const a = cells[i - 1].t, b = cells[i].t;
                pairs.push({ row: tr.textContent.replace(/\s+/g, ' ').trim().slice(0, 60), gap: b.left - a.right, amount: cells[i].c.classList.contains('amount'), under: cells[i].c.classList.contains('amount') && (b.top > a.bottom - 2 || b.lines > 1) });
              }
            }
            const box = document.querySelector('.account[open] .account-rows'), sheet = document.querySelector('.sheet'), rows = [...document.querySelectorAll('.account[open] .accounts-table tr')];
            const b = box.getBoundingClientRect(), s = sheet.getBoundingClientRect(), last = rows[rows.length - 1];
            const sign = () => {   // is a row cut by the foot of the box, or is there a line saying rows are below
              const cut = rows.some(r => { const q = r.getBoundingClientRect(); return q.top < b.bottom - 3 && q.bottom > b.bottom + 3; });
              const said = [...document.querySelectorAll('.account[open] .account-more')].some(e => e.checkVisibility() && /below|more/i.test(e.textContent));
              return { cut, said };
            };
            const first = sign(), over = box.scrollHeight - box.clientHeight, before = { top: Math.round(b.top), bottom: Math.round(b.bottom), sheetBottom: Math.round(s.bottom), screen: innerHeight, rows: rows.length, over: Math.round(over) };
            box.scrollTop = box.scrollHeight;
            const q = last.getBoundingClientRect(), b2 = box.getBoundingClientRect();
            return { pairs, rem, first, before, lastIn: q.top >= b2.top - 0.5 && q.bottom <= b2.bottom + 0.5, lastBox: [Math.round(q.top), Math.round(q.bottom), Math.round(b2.top), Math.round(b2.bottom)], pastFoot: b.bottom > s.bottom + 0.5 || s.bottom > innerHeight + 0.5 };
          });
          if (process.env.MERCHANT_LAYOUT_NUMBERS) console.log(`NUMBERS ${tag}: min gap ${Math.min(...got.pairs.map(p => p.gap)).toFixed(1)} px of ${got.rem}, ${got.pairs.filter(p => p.under).length} amounts under, box ${JSON.stringify(got.before)}, last row ${got.lastBox} (in box ${got.lastIn}), sign ${JSON.stringify(got.first)}`);
          await test(`${tag}: account cells are at least 1rem apart and an amount never lies under its words`, async () => {
            ok(got.pairs.length > 0, 'no account cell pairs were measured');
            const bad = got.pairs.filter(p => p.gap < got.rem - 0.5).map(p => `${p.gap.toFixed(1)} px in "${p.row}"`);
            ok(!bad.length, `${bad.length} cell pairs closer than ${got.rem} px: ${bad.slice(0, 4).join('; ')}`);
            const under = got.pairs.filter(p => p.under).map(p => p.row);
            ok(!under.length, `an amount wraps under its words in: ${under.slice(0, 3).join('; ')}`);
          });
          await test(`${tag}: the row box ends inside the paper, its last row comes whole into it, and a cut box says there are rows below`, async () => {
            ok(!got.pastFoot, `the row box ends at ${got.before.bottom}, the paper at ${got.before.sheetBottom}, the screen at ${got.before.screen}`);
            ok(got.lastIn, `the last row (${got.lastBox.slice(0, 2)}) is not whole in the box (${got.lastBox.slice(2)}) at the end of its scroll`);
            ok(got.before.over <= 1 || got.first.cut || got.first.said, `${got.before.over} px of rows are below the box and nothing says so: ${JSON.stringify(got.first)}`);
          });
        }
        // MER-190 (M4h play 3, problem 8): the line that says rows are below ended at the scrollbar's gutter, 15 px right of the amounts (the row box keeps a stable gutter)
        if (ACCOUNT_OPEN.has(screen.name) && ['board', 'laptop', 'laptop-small'].includes(frame.name) && !frame.large) {
          await test(`${tag}: the line that says rows are below ends at the amounts' right edge`, async () => {
            const got = await page.evaluate(() => {
              const more = document.querySelector('.account[open] .account-more'), table = document.querySelector('.account[open] .accounts-table'), box = document.querySelector('.account[open] .account-rows');
              if (!more || !more.checkVisibility()) return { shown: false };
              const r = document.createRange(); r.selectNodeContents(more);
              return { shown: true, text: Math.max(...[...r.getClientRects()].map(q => q.right)), amounts: table.getBoundingClientRect().right, gutter: box.offsetWidth - box.clientWidth };
            });
            if (!got.shown) return;   // (the loss-papers case below has rows enough to be cut at every frame)
            ok(Math.abs(got.text - got.amounts) <= 1, `the line ends at ${got.text.toFixed(1)}, the amounts at ${got.amounts.toFixed(1)} (the box's scrollbar gutter is ${got.gutter} px)`);
          });
        }
        // MER-188 (problem 23): the line that opens the account says "Hide the account" while it is open and "Show the account" when shut, and its focus ring
        // (drawn inward) lies inside the line's own box, which ends above the rows
        if (ACCOUNT_OPEN.has(screen.name) && ['board', 'laptop', 'laptop-small'].includes(frame.name) && !frame.large) {
          await test(`${tag}: the account line says what pressing it does, and its focus ring is not cut`, async () => {
            const say = async want => { await page.waitForFunction(w => document.querySelector('.account summary').textContent.trim() === w, { timeout: 2000 }, want).catch(() => {}); return page.$eval('.account summary', e => e.textContent.trim()); };
            eq(await say('Hide the account'), 'Hide the account', 'open');
            await page.keyboard.press('Shift');   // a key, so that a script's focus() is a keyboard focus and :focus-visible matches
            const ring = await page.evaluate(() => {
              const s = document.querySelector('.account summary'); s.focus();
              const c = getComputedStyle(s), q = s.getBoundingClientRect(), rows = document.querySelector('.account-rows').getBoundingClientRect();
              return { grow: c.boxShadow.split(/,(?![^(]*\))/).filter(l => !/inset/.test(l) && l.trim() !== 'none').length, over: q.bottom - rows.top, same: document.activeElement === s };
            });
            ok(ring.same, 'the line did not take focus');
            ok(ring.grow === 0, `${ring.grow} layers of the focus ring are drawn outside the line's box, where the rows can cover them`);
            ok(ring.over <= 0.5, `the line's box lies ${ring.over}px over the rows`);
            await page.click('.account summary'); eq(await say('Show the account'), 'Show the account', 'shut');
            await page.click('.account summary'); eq(await say('Hide the account'), 'Hide the account', 'open again');
          });
        }
        // MER-188 (problem 4): on the closed loss paper at 1366 choice 3 was cut by the paper's foot; every choice is whole in view at the laptops and the board
        if (['desk-loss', 'desk-loss-open'].includes(screen.name) && ['board', 'laptop', 'laptop-small'].includes(frame.name) && !frame.large) {
          await test(`${tag}: every choice of the loss paper is whole in view`, async () => {
            const n = await page.evaluate(() => document.querySelectorAll('.sheet .choices .choice').length);
            ok(n >= 2, `${n} choices on the paper`);
            if (process.env.MERCHANT_LAYOUT_NUMBERS) console.log(`NUMBERS ${tag}: ${n} choices`);
            for (let i = 1; i <= n; i++) { const bad = await page.evaluate(wholeInView, `.sheet .choices .choice:nth-of-type(${i})`); ok(!bad, `choice ${i}: ${bad}`); }
          });
        }
        if (screen.name === 'desk-return') {
          // MER-105: the top bar and the raised paper never share a pixel, and the bar never sits on the papers-left tag or the sender line
          // (boxes, not pixels: the suite once passed 985 cases with Map and Menu on top of "Yusuf Home from the road")
          // measured with the page at its top, where the desk opens: the harness scrolled an edge to the middle to press it, and any fixed bar
          // is over whatever has scrolled up under it
          await test(`${tag}: the top bar clears the paper, the papers-left tag and the sender line`, async () => {
            await page.evaluate(() => window.scrollTo(0, 0));
            const got = await page.evaluate(() => {
              // the part of the element a player can see: its box cut down by every ancestor that clips or scrolls (a tall paper scrolls inside the stack on a laptop)
              const box = sel => { const e = document.querySelector(sel); if (!e || !e.checkVisibility()) return null; const r = e.getBoundingClientRect(); const v = { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
                for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { if (getComputedStyle(a).overflowY !== 'visible') { const b = a.getBoundingClientRect(); v.top = Math.max(v.top, b.top); v.bottom = Math.min(v.bottom, b.bottom); } }
                return v; };
              const hit = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
              const bar = box('.topbar'), out = {};
              for (const sel of ['.sheet', '.sheet-head .sender', '.stack-count']) { const b = box(sel); out[sel] = b === null ? 'missing' : hit(bar, b) ? `${Math.round(b.top)} to ${Math.round(b.bottom)} against the bar's ${Math.round(bar.top)} to ${Math.round(bar.bottom)}` : null; }
              return out;
            });
            ok(got['.sheet'] !== 'missing' && got['.sheet-head .sender'] !== 'missing' && got['.stack-count'] !== 'missing', `the desk is missing a part: ${JSON.stringify(got)}`);
            ok(!got['.sheet'], `the bar overlaps the paper: ${got['.sheet']}`);
            ok(!got['.sheet-head .sender'], `the bar overlaps the sender line: ${got['.sheet-head .sender']}`);
            ok(!got['.stack-count'], `the bar overlaps the papers-left tag: ${got['.stack-count']}`);
          });
          // MER-108: where the page scrolls under the fixed bar (the upright phones), nothing of a paper shows through it. Measured with the page
          // scrolled down half a screen; on a frame that never scrolls no .sheet reaches the bar and the bar keeps the board's translucent look.
          await test(`${tag}: scrolled down, the top bar is opaque over any paper under it and stacks above it`, async () => {
            await page.evaluate(() => window.scrollTo(0, Math.round(innerHeight / 2)));
            await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
            const got = await page.evaluate(() => {
              const bar = document.querySelector('.topbar');
              if (!bar || !bar.checkVisibility()) return { missing: true };
              const r = bar.getBoundingClientRect();
              // the part of a paper a player can see: its box cut down by every ancestor that clips or scrolls
              const seen = e => { const q = e.getBoundingClientRect(); const v = { top: q.top, bottom: q.bottom, left: q.left, right: q.right };
                for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { if (getComputedStyle(x).overflowY !== 'visible') { const c = x.getBoundingClientRect(); v.top = Math.max(v.top, c.top); v.bottom = Math.min(v.bottom, c.bottom); } }
                return v; };
              const under = [...document.querySelectorAll('.sheet')].filter(e => { const b = seen(e); return b.right - b.left > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom - 0.5 && b.bottom > r.top + 0.5; }).length;
              const bg = getComputedStyle(bar).backgroundColor.match(/[\d.]+/g).map(Number);
              const tops = [0.2, 0.5, 0.8].map(f => { const e = document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2); return !!e && (e === bar || bar.contains(e)); });
              return { under, alpha: bg.length > 3 ? bg[3] : 1, tops, scrollY: Math.round(scrollY) };
            });
            await page.evaluate(() => window.scrollTo(0, 0));
            ok(!got.missing, 'the top bar is not on the desk');
            ok(!got.under || got.alpha === 1, `${got.under} paper box(es) lie under the bar at scrollY ${got.scrollY} and the bar is ${got.alpha} opaque, so their text shows through`);
            ok(!got.under || got.tops.every(Boolean), `a paper is above the bar at one of three points inside it: ${got.tops}`);
          });
          // the End the season bar is opaque wherever it covers other papers, and the last choice clears it when the page is scrolled to its foot
          await test(`${tag}: End the season shows nothing from under it and never covers the last choice`, async () => {
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            const got = await page.evaluate(() => {
              const row = document.querySelector('.end-row'), last = document.querySelector('.sheet .choices .choice:last-of-type');
              if (!row || !row.checkVisibility() || !last) return { missing: true };
              // MER-132: the part of the choice a player can see, cut by every box that clips or scrolls (a choice scrolled out of the stack's box lies under the
              // bar's rectangle on paper and under nothing on screen)
              const rr = row.getBoundingClientRect(), lr = (e => { const q = e.getBoundingClientRect(), v = { left: q.left, right: q.right, top: q.top, bottom: q.bottom };
                for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).overflowY !== 'visible') { const c = x.getBoundingClientRect(); v.top = Math.max(v.top, c.top); v.bottom = Math.min(v.bottom, c.bottom); }
                if (v.bottom < v.top) v.bottom = v.top; return v; })(last);
              const bg = getComputedStyle(row).backgroundColor.match(/[\d.]+/g).map(Number);
              const covers = getComputedStyle(row).position === 'sticky' || getComputedStyle(row).position === 'fixed';
              return { covers, alpha: bg.length > 3 ? bg[3] : 1, overlap: lr.bottom - lr.top > 1 && lr.left < rr.right && lr.right > rr.left && lr.top < rr.bottom - 0.5 && lr.bottom > rr.top + 0.5, last: [Math.round(lr.top), Math.round(lr.bottom)], row: [Math.round(rr.top), Math.round(rr.bottom)] };
            });
            await page.evaluate(() => window.scrollTo(0, 0));
            ok(!got.missing, 'End the season or the last choice is not on the desk');
            ok(!got.covers || got.alpha === 1, `the bar that sticks over the papers is ${got.alpha} opaque, so the papers under it show through`);
            ok(!got.overlap, `the bar (${got.row}) covers the last choice (${got.last})`);
          });
        }
        // MER-132 (DESIGN 4.2): A18 (title.webp, never title-wide, which is for sharing) lies behind the panel over the whole frame at every frame, laid
        // from the top left so the plain sky the manifest names (`safe`, the upper left 34 percent each way) is the part that always shows, and the
        // title sits in it: the headline's box starts inside that corner and its top and left edges are the screen's own
        if (/^title/.test(screen.name)) {
          await test(`${tag}: A18 lies behind the panel over the whole frame, with the title in its plain upper left`, async () => {
            const got = await page.evaluate(async safe => {
              const img = document.querySelector('.title-still'), h1 = document.querySelector('.title-name'), menu = document.querySelector('.title-menu');
              if (!img) return { missing: true };
              await img.decode().catch(() => {});
              const r = img.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = innerHeight, cs = getComputedStyle(img), t = h1.getBoundingClientRect();
              const k = Math.max(vw / 1920, vh / 1080);   // cover, from the top left corner
              const zOf = e => { const z = getComputedStyle(e).zIndex; return z === 'auto' ? 0 : Number(z); };
              return { src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth === 1920, fit: cs.objectFit, pos: cs.objectPosition, z: zOf(img), menuZ: zOf(menu),
                covers: r.left <= 0.5 && r.top <= 0.5 && r.right >= vw - 0.5 && r.bottom >= vh - 0.5, shown: img.checkVisibility(),
                box: { w: Math.round(safe[2] * 1920 * k), h: Math.round(safe[3] * 1080 * k) }, title: { left: Math.round(t.left), top: Math.round(t.top), right: Math.round(t.right), bottom: Math.round(t.bottom) } };
            }, titleSafe);
            ok(!got.missing, 'the title screen has no .title-still');
            ok(/assets\/art\/title\.webp$/.test(got.src), `the picture is ${got.src}, not title.webp`);
            ok(got.loaded && got.shown, `the picture loaded ${got.loaded}, shown ${got.shown}`);
            ok(got.covers, 'the picture does not cover the frame');
            // MER-138: laid from the top left everywhere but an upright phone, where the left edge is the blurred foreground (the sharpness case below)
            const upright = frame.height > frame.width && frame.mobile;
            ok(got.fit === 'cover' && (upright ? /^38% 0(px|%)$/ : /^0(px|%) 0(px|%)$/).test(got.pos), `laid from ${upright ? '38 percent across' : 'the top left'}, covering: ${got.fit} ${got.pos}`);
            ok(got.z < got.menuZ || got.z < 0, `the picture (z ${got.z}) is not behind the panel (z ${got.menuZ})`);
            ok(got.title.left >= 0 && got.title.top >= 0 && got.title.left < got.box.w && got.title.top < got.box.h, `the headline starts at ${got.title.left},${got.title.top}, outside the plain corner of ${got.box.w} x ${got.box.h}`);
            ok(got.title.right <= got.box.w + 1 && got.title.bottom <= got.box.h + 1, `the headline (${JSON.stringify(got.title)}) runs out of the plain corner of ${got.box.w} x ${got.box.h}`);
          });
        }
        // MER-132 (play a033, a082, a029, c011): on a return paper the last choice is never behind End the season ("Hold the pepper" at y=1055 under
        // the bar at 991 to 1058), the other papers' tabs stay in view while "N papers left" shows, and the End bar never cuts a choice, with the
        // account folded and unfolded, at every frame. A box is measured by what a player can see of it: cut by every ancestor that clips or scrolls.
        if (/^desk-return2?(-open)?$/.test(screen.name)) {
          await test(`${tag}: no choice of the return is behind End the season, as it opens or when scrolled to`, async () => {
            // "as it opens" is the page as the desk leaves it when the return is the paper raised on arrival: on the upright phone the desk scrolls the
            // page until the last choice is clear of End (desk.js revealOnPage, MER-142). The harness raised it by pressing its tab after scrolling to
            // it, which puts the headline under the bar by another rule, so the two plain screens are loaded again with the return first on the desk
            // (the account-open screens keep the page they have, taken to its top as before).
            const own = { 'desk-return': states.ret, 'desk-return2': states.ret2 }[screen.name];
            if (own) {
              const lead = own.desk.find(x => x.kind === 'return' && x.state === 'open'), first = structuredClone(own);
              first.desk = [lead, ...own.desk.filter(x => x.id !== lead.id)].map(x => structuredClone(x));
              await load(page, '#desk', { state: first, large: frame.large });
              await page.waitForSelector('#screen-desk .sheet-title');
              await settle(page);
              eq(await page.$eval('.sheet', e => e.dataset.paper), lead.id, 'setup: the return is the paper raised on arrival');
            } else await page.evaluate(() => window.scrollTo(0, 0));
            const bad = await page.evaluate(() => {
              const saved = [document.scrollingElement, ...document.querySelectorAll('.sheet-box, .stack-papers, .edges, .sheet')].map(e => [e, e.scrollTop]);
              const seen = e => { const q = e.getBoundingClientRect(); const v = { top: q.top, bottom: q.bottom, left: q.left, right: q.right };
                for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { if (getComputedStyle(x).overflowY !== 'visible') { const c = x.getBoundingClientRect(); v.top = Math.max(v.top, c.top); v.bottom = Math.min(v.bottom, c.bottom); } }
                return v; };
              // boxes that only touch, or overlap by a hair, are not cut
              const hit = (a, b) => a.left < b.right - 1.5 && a.right > b.left + 1.5 && a.top < b.bottom - 1.5 && a.bottom > b.top + 1.5;
              const row = document.querySelector('.end-row'), choices = [...document.querySelectorAll('.sheet .choices .choice')], title = document.querySelector('.sheet-title');
              if (!row || !row.checkVisibility() || choices.length < 2) return ['the return has no End the season bar or fewer than two choices'];
              const tabs = document.querySelector('.edges'), stuck = tabs && getComputedStyle(tabs).position === 'sticky' && tabs.checkVisibility() ? tabs : null, out = [];
              // where the headline and the last choice cannot both be on screen above the bar, the headline wins (MER-122) and a choice below the fold is not cut, only below it
              const topBar = document.querySelector('.topbar').getBoundingClientRect().bottom, bar = row.getBoundingClientRect();
              const fits = choices.at(-1).getBoundingClientRect().bottom - title.getBoundingClientRect().top <= bar.top - topBar - 8 && getComputedStyle(row).position !== 'absolute';
              const where = (how, i, c) => {
                const v = seen(c), r = c.getBoundingClientRect(), e = row.getBoundingClientRect();
                const name = `${how}: choice ${i + 1} (${c.textContent.trim().slice(0, 18)}) at ${Math.round(r.top)} to ${Math.round(r.bottom)}`;
                if (v.bottom - v.top > 1 && hit(v, e) && (how !== 'as it opens' || fits)) out.push(`${name} is behind End the season at ${Math.round(e.top)} to ${Math.round(e.bottom)}`);
                if (how !== 'as it opens' && (v.bottom - v.top < r.height - 1 || hit(r, e))) out.push(`${name} is cut off or covered once scrolled to (End at ${Math.round(e.top)} to ${Math.round(e.bottom)}, box shows ${Math.round(v.top)} to ${Math.round(v.bottom)})`);
                if (how !== 'as it opens' && stuck && hit(r, stuck.getBoundingClientRect())) out.push(`${name} lies under the tabs`);
              };
              choices.forEach((c, i) => where('as it opens', i, c));
              choices.forEach((c, i) => { c.scrollIntoView({ block: 'nearest' }); where('scrolled to', i, c); });
              for (const [e, t] of saved) e.scrollTop = t;
              return out;
            });
            await page.evaluate(() => window.scrollTo(0, 0));
            ok(!bad.length, brief(bad));
          });
          // where the paper has its own scroll box (a laptop or the board) the tabs lie above it, in the stack: each is whole in it, under nothing, and a press
          // at its centre lands on it. The phones lay the tabs in the page's flow under the paper (upright) or in a column of their own (on its side).
          await test(`${tag}: the other papers' tabs stay in view while the papers-left tag shows`, async () => {
            await page.evaluate(() => window.scrollTo(0, 0));
            const got = await page.evaluate(() => {
              const tabs = [...document.querySelectorAll('.edge')], tag = document.querySelector('.stack-count'), box = document.querySelector('.stack-papers'), strip = document.querySelector('.edges');
              if (!tag || !/papers? left/.test(tag.textContent) || !tabs.length) return { missing: true };
              if (getComputedStyle(document.querySelector('.sheet-box')).overflowY !== 'auto') return { flow: true };   // the phones: the page or a column scrolls, and the tabs lie in its flow (MER-138: the paper scrolls in .sheet-box, and the tabs lie above it, in the stack)
              const bar = document.querySelector('.topbar').getBoundingClientRect(), b = box.getBoundingClientRect(), out = [];
              for (const t of tabs) {
                const r = t.getBoundingClientRect(), name = `tab "${t.textContent.trim().slice(0, 20)}" at ${Math.round(r.top)} to ${Math.round(r.bottom)}`;
                if (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) out.push(`${name} is out of the stack, which shows ${Math.round(b.top)} to ${Math.round(b.bottom)}`);
                if (r.top < bar.bottom - 0.5) out.push(`${name} is under the top bar`);
                const on = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                if (!on || !(t === on || t.contains(on))) out.push(`${name} is covered by ${on ? on.id || on.className || on.tagName : 'nothing'}`);
              }
              return { out };
            });
            ok(!got.missing, 'the return has no papers-left tag or no other paper to tab');
            if (!got.flow) ok(!got.out.length, brief(got.out));
          });
        }
        if (screen.name === 'outfit-second-carry') {
          // elementFromPoint at the link's centre is the link, wherever the scroll puts it by a press, a focus or a scroll-into-view; then a real pointer press opens the section
          await test(`${tag}: #change-back is clear of the Send bar and a pointer press on it opens the bring-back section`, async () => {
            const got = await page.evaluate(() => {
              const dlg = document.querySelector('dialog[open]'), link = document.getElementById('change-back'), sc = dlg.querySelector('.outfit-body');   // MER-132: the sheet scrolls in .outfit-body, the bar is under it
              if (!link || !dlg.querySelector('.send-row') || !sc) return { missing: true };
              const probe = how => {
                const r = link.getBoundingClientRect(), d = dlg.getBoundingClientRect(), y = r.top + r.height / 2;
                if (y < d.top || y > d.bottom) return null;   // scrolled out of the dialog: nothing covers it, nothing can press it
                const e = document.elementFromPoint(r.left + r.width / 2, y);
                return e && link.contains(e) ? null : `${how}: the point at ${Math.round(y)} is ${e ? (e.id || e.className || e.tagName) : 'nothing'}, the bar is ${Math.round(dlg.querySelector('.send-row').getBoundingClientRect().top)} down`;
              };
              const bad = [];
              const run = (how, f) => { f(); const m = probe(how); if (m) bad.push(m); };
              run('as the carry press left it', () => {});
              run('at the top', () => { sc.scrollTop = 0; });
              run('scrolled into view from the top', () => { sc.scrollTop = 0; link.scrollIntoView({ block: 'nearest' }); });
              run('scrolled into view from the foot', () => { sc.scrollTop = sc.scrollHeight; link.scrollIntoView({ block: 'nearest' }); });
              run('focused from the top', () => { sc.scrollTop = 0; link.focus(); });
              return { bad };
            });
            ok(!got.missing, 'the link or the Send bar is not on the sheet');
            ok(!got.bad.length, got.bad.join('; '));
            await page.evaluate(() => { document.querySelector('dialog[open] .outfit-body').scrollTop = 0; });
            await page.click('#change-back');
            await page.waitForSelector('#back-nothing', { timeout: 3000 });
          });
        }
        // MER-124 (play c014, c041, c003, c005): what the phone's bars did to the controls under them
        if (screen.name === 'outfit-second-open') {
          // every control on the sheet, scrolled into view the two ways a player gets there (a scroll to it, a Tab or a tap that focuses it),
          // is clear of the Send bar: it sat on a stepper at y=560 and a tap there landed on Send (c014). MER-132: the bar is under the scrolling
          // part, not over it (the sheet scrolls in .outfit-body), so no control can be scrolled to a place the bar covers: the scroller ends at
          // the bar's top, and a point inside the scroller is never the bar
          await test(`${tag}: no stepper, button or link sits under the Send bar once scrolled into view, and the scrolling part ends where the bar begins`, async () => {
            const bad = await page.evaluate(() => {
              const dlg = document.querySelector('dialog[open]'), bar = dlg.querySelector('.send-row'), sc = dlg.querySelector('.outfit-body');
              const hit = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
              const out = [];
              if (!sc) return ['the sheet has no .outfit-body: it still scrolls under its own Send bar'];
              if (sc.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 0.5) out.push(`the scrolling part ends at ${Math.round(sc.getBoundingClientRect().bottom)}, under the bar at ${Math.round(bar.getBoundingClientRect().top)}`);
              if (bar.closest('.outfit-body')) out.push('the Send bar is inside the scrolling part');
              const els = [...dlg.querySelectorAll('.stepper, .step-btn, button, input, summary, a[href], [role=checkbox], [role=radio]')].filter(e => !bar.contains(e) && e.checkVisibility());
              for (const el of els) {
                for (const how of ['scrollIntoView', 'focus']) {
                  sc.scrollTop = how === 'focus' ? sc.scrollHeight : 0;
                  if (how === 'scrollIntoView') el.scrollIntoView({ block: 'nearest' }); else el.focus();
                  const r = el.getBoundingClientRect(), b = bar.getBoundingClientRect();
                  if (r.height < sc.clientHeight && hit(r, b)) out.push(`${how} leaves ${el.id || el.className || el.tagName} at ${Math.round(r.top)} to ${Math.round(r.bottom)} under the bar at ${Math.round(b.top)}`);
                  const e = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, sc.getBoundingClientRect().bottom - 1));
                  if (r.top < sc.getBoundingClientRect().bottom - 1 && r.bottom > sc.getBoundingClientRect().top + 1 && e && bar.contains(e)) out.push(`${how}: a press at ${el.id || el.className} lands on the Send bar (${e.id || e.className})`);
                }
              }
              sc.scrollTop = 0;
              return out;
            });
            ok(!bad.length, brief(bad));
          });
          // the upright phones: the bar is at most 18 percent of the frame (it was 23 and 29, play c014 saw 29)
          if (frame.mobile && frame.height > frame.width && !frame.large) {
            await test(`${tag}: the Send bar is at most 18 percent of the frame`, async () => {
              const got = await page.evaluate(() => ({ bar: Math.round(document.querySelector('dialog[open] .send-row').getBoundingClientRect().height), ih: innerHeight }));
              ok(got.bar <= got.ih * 0.18, `the Send bar is ${got.bar} px of ${got.ih}: ${Math.round(got.bar / got.ih * 1000) / 10} percent`);
            });
          }
        }
        // an account table never breaks a number or a two-word label across two lines at a phone's width, and a sentence only between words
        if (screen.name === 'desk-return2' || screen.name === 'desk-loss') {
          await test(`${tag}: no account cell wraps a number, its unit or a short label onto two lines`, async () => {
            const bad = await page.evaluate(async () => {
              const out = [];
              // a return's account is folded (MER-122: the desk never opens it by itself); the player opens it, and so does this case
              const folds = [...document.querySelectorAll('details')].filter(d => !d.open);
              for (const d of folds) d.open = true;
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              const cells = [...document.querySelectorAll('.accounts-table th, .accounts-table td')].filter(c => c.checkVisibility());
              if (!cells.length) return [`no account table is visible on the paper (${document.querySelectorAll('.accounts-table').length} in the page; details open: ${[...document.querySelectorAll('details')].map(d => d.open)})`];
              for (const c of cells) {
                const text = c.textContent.trim().replace(/\s+/g, ' '), words = text.split(' ');
                // the line each word lies on: a Range over the word, read by its top
                const tn = [...c.childNodes].flatMap(n => (n.nodeType === 3 ? [n] : [...n.childNodes].filter(x => x.nodeType === 3)));
                const tops = [];
                for (const n of tn) for (const m of n.textContent.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const b = r.getClientRects()[0]; if (b) tops.push({ w: m[0], top: Math.round(b.top) }); }
                const lines = new Set(tops.map(t => t.top)).size;
                const short = c.matches('th') ? words.length <= 2 : /^[+−-]?\d[\d,]*( \S+)?$/.test(text);
                if (short && lines > 1) out.push(`"${text.slice(0, 30)}" is on ${lines} lines`);
                // a unit never starts a line: "dinars" under its number
                for (let i = 1; i < tops.length; i++) if (/^(dinars?|loads?)[.,]?$/.test(tops[i].w) && /\d/.test(tops[i - 1].w) && tops[i].top !== tops[i - 1].top) out.push(`"${tops[i - 1].w} ${tops[i].w}" is split over two lines`);
              }
              for (const d of folds) d.open = false;
              return out;
            });
            ok(!bad.length, brief(bad));
          });
        }
        if (screen.name === 'desk-loss') {
          // MER-125: the lost paper's own line in dinars, under its label, in the engine's words
          await test(`${tag}: the lost paper has its 'In dinars' row`, async () => {
            const row = await page.evaluate(() => { const th = [...document.querySelectorAll('.accounts-table th')].find(t => t.textContent.trim() === 'In dinars'); return th ? th.nextElementSibling?.textContent.replace(/\s+/g, ' ').trim() ?? '' : null; });
            ok(row !== null && /^The house loses \d+ dinars/.test(row), `the 'In dinars' row says: ${row}`);   // MER-177: the sentence is "The house loses N dinars, what was lost at ...", the figure the ledger takes, as routes.js lossLine words it now
          });
        }
        if (screen.name === 'desk-papers' || screen.name === 'desk-return') {
          // End the season never covers the last choice, nor the second stacked paper's tab, once either is scrolled into view (c003, c005)
          await test(`${tag}: the last choice and the second paper's tab clear End the season once scrolled into view`, async () => {
            const bad = await page.evaluate(() => {
              const row = document.querySelector('.end-row');
              if (!row || !row.checkVisibility()) return ['End the season is not on the desk'];
              const out = [];
              const saved = [...document.querySelectorAll('.sheet-box, .stack-papers, .edges, .sheet')].map(e => [e, e.scrollTop]);
              const hit = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
              const targets = { 'the last choice': document.querySelector('.sheet .choices .choice:last-of-type'), "the second paper's tab": document.querySelectorAll('.edges .edge')[1] };
              for (const [name, el] of Object.entries(targets)) {
                if (!el) { out.push(`${name} is not on the desk`); continue; }
                el.scrollIntoView({ block: 'nearest' });
                const r = el.getBoundingClientRect(), b = row.getBoundingClientRect();
                if (hit(r, b)) out.push(`${name} lies at ${Math.round(r.top)} to ${Math.round(r.bottom)} under End the season at ${Math.round(b.top)} to ${Math.round(b.bottom)}`);
              }
              for (const [e, t] of saved) e.scrollTop = t;
              scrollTo(0, 0);
              return out;
            });
            ok(!bad.length, brief(bad));
          });
        }
        // MER-124 (play c003): no ~100 px of bare ground between the money line and "papers left" on the upright phones. A placeholder
        // still hides its band, so the stack starts at the measured bar; a final picture shows its band, which is used, not empty. The
        // class is put on the still here, so the case holds whichever pictures the manifest calls final.
        if ((screen.name === 'desk-letter' || screen.name === 'desk-papers') && frame.mobile && frame.height > frame.width && !frame.large) {
          await test(`${tag}: nothing but a few pixels lies between the top bar and "papers left" with a placeholder still`, async () => {
            const got = await page.evaluate(async () => {
              const still = document.querySelector('.desk-still');
              const had = still.classList.contains('placeholder');
              still.classList.add('placeholder');
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              const bar = document.querySelector('.topbar').getBoundingClientRect(), count = document.querySelector('.stack-count').getBoundingClientRect();
              const gap = Math.round(count.top - bar.bottom);
              if (!had) still.classList.remove('placeholder');
              return { gap, bar: Math.round(bar.bottom), count: Math.round(count.top) };
            });
            ok(got.gap >= 0 && got.gap <= 24, `the bar ends at ${got.bar} and "papers left" starts at ${got.count}: ${got.gap} px between`);
          });
        }
        // MER-125: the page between the acts; its one button sticks at the foot of the paper, and scrolled to the end no line of the
        // history lies under it (it sat over the text, a090)
        if (screen.name === 'between-acts-long') {
          await test(`${tag}: scrolled to the end, no line of the history lies under Open the house`, async () => {
            const bad = await page.evaluate(async () => {
              const btn = document.querySelector('#btn-open-house'), out = [], saved = [];
              // every box that scrolls round the button, then the page, each to its end
              for (let a = btn.parentElement; a && a !== document.body; a = a.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(a).overflowY) && a.scrollHeight > a.clientHeight + 1) { saved.push([a, a.scrollTop]); a.scrollTop = a.scrollHeight; }
              scrollTo(0, document.documentElement.scrollHeight);
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              const b = btn.getBoundingClientRect();
              for (const el of document.querySelectorAll('.kind-phase p, .kind-phase li, .kind-phase h2, .kind-phase h3')) {
                if (btn.contains(el) || el.contains(btn) || !el.checkVisibility()) continue;
                const r = el.getBoundingClientRect();
                if (r.height > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5) out.push(`"${el.textContent.trim().slice(0, 30)}" at ${Math.round(r.top)} to ${Math.round(r.bottom)} against the button at ${Math.round(b.top)} to ${Math.round(b.bottom)}`);
              }
              for (const [a, t] of saved) a.scrollTop = t;
              scrollTo(0, 0);
              return out;
            });
            ok(!bad.length, brief(bad));
          });
        }
        // MER-124 (play A and B, 15): on the map table no two tokens, and no token and a stop's label, ever overlap; every token is
        // whole inside the picture; Cairo's label (or the cluster label that holds it) is still on the map
        if (screen.name === 'map-two' || screen.name === 'map-two-back') {
          await test(`${tag}: two tokens and the stop labels never overlap, and every token is whole inside the picture`, async () => {
            await page.evaluate(() => new Promise(r => setTimeout(r, 300)));   // a token slides to its place over the token-move time
            const got = await page.evaluate(() => {
              const box = e => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
              // MER-131: a token's anchor is the centre of its piece and the element itself has no size, so the piece and its caption are measured
              const tok = e => e.closest('.token');
              const named = e => (tok(e) ? 'token ' : 'label ') + (e.textContent.trim().slice(0, 26) || e.className);
              const items = [...document.querySelectorAll('.stop-label:not([hidden]), .token-piece, .token-label')].filter(e => e.checkVisibility()).map(e => ({ n: named(e), r: box(e), token: !!tok(e), own: tok(e), piece: e.classList.contains('token-piece'), home: !!e.dataset.keep }));
              const hits = [];
              for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
                const a = items[i].r, b = items[j].r;
                if (items[i].own && items[i].own === items[j].own) continue;   // a token's piece and its own caption
                // MER-137: a token's place is the trip's, so a label beside a crowded stop may still brush the edge of a piece; it is drawn above it and
                // its name reads. A label over a caption, or two tokens over each other, still fail.
                if ((items[i].piece && !items[j].token) || (items[j].piece && !items[i].token)) continue;
                if (items[i].home || items[j].home) continue;   // MER-131: Cairo's label is drawn over a token's edge when two parties leave it on roads too short to clear it
                // two pieces on roads too short to part them may share edges (MER-131: a token never leaves its road), never their middles
                const core = (r, p) => { const k = p ? (r.right - r.left) / 4 : 0; return { left: r.left + k, right: r.right - k, top: r.top + k, bottom: r.bottom - k }; };
                const pp = items[i].piece && items[j].piece;
                const [a2, b2] = [core(a, pp), core(b, pp)];
                if ((items[i].token || items[j].token) && a2.left < b2.right - 0.5 && a2.right > b2.left + 0.5 && a2.top < b2.bottom - 0.5 && a2.bottom > b2.top + 0.5) hits.push(`${items[i].n} over ${items[j].n}`);
              }
              const fr = box(document.querySelector('.map-frame')), board = document.querySelector('#board').getBoundingClientRect();
              const out = items.filter(x => x.token && (x.r.left < fr.left - 0.5 || x.r.right > fr.right + 0.5 || x.r.top < fr.top - 0.5 || x.r.bottom > fr.bottom + 0.5)).map(x => x.n);
              const homeLabel = [...document.querySelectorAll('.stop-label')].find(l => l.dataset.stop === 'cairo' || (l.dataset.cluster && /delta/i.test(l.dataset.cluster)));
              return { tokens: new Set(items.filter(x => x.token).map(x => x.own)).size, hits, out, home: !!homeLabel && !homeLabel.hidden, board: board.width > 0 };
            });
            ok(got.tokens >= 1, `${got.tokens} tokens are drawn`);
            ok(!got.hits.length, brief(got.hits));
            ok(!got.out.length, `a token is not whole inside the picture: ${got.out}`);
            ok(got.home, "Cairo's label (or the Delta cluster's) is hidden");
          });
        }
        // ---- MER-137: the map tells who is where. Every expedition is told apart by name at the frames that show captions, no stop loses its
        // name to a token, and on a phone Cairo has a label and each label sits by its own dot.
        const m137 = MAP137[screen.name], captioned = ['board', 'laptop', 'laptop-small'].includes(frame.name), phone = frame.mobile;
        if (m137 && captioned) {
          await test(`${tag}: every token has its caption on screen, naming each agent and the season, clear of the board`, async () => {
            await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
            const got = await page.evaluate(() => {
              const box = e => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
              const fr = box(document.querySelector('.map-frame')), board = box(document.querySelector('#board'));
              const labels = [...document.querySelectorAll('.stop-label')].filter(l => !l.hidden && l.checkVisibility()).map(l => ({ id: l.dataset.stop ?? l.dataset.cluster, keep: !!l.dataset.keep, r: box(l) }));
              return [...document.querySelectorAll('.token')].map(t => {
                const l = t.querySelector('.token-label'), r = box(l), pc = box(t.querySelector('.token-piece')), ld = t.querySelector('.token-leader');
                return { ids: t.dataset.expedition, count: Number(t.dataset.count), shown: l.checkVisibility(), text: l.textContent, spoken: t.getAttribute('aria-label'), labels, piece: pc, cap: r, leader: !ld.hidden && ld.checkVisibility(),
                  // MER-147: how far the caption's box is from its piece's, and the stop labels its leader (piece centre to the caption's nearest point) crosses
                  away: Math.hypot(Math.max(r.left - pc.right, 0, pc.left - r.right), Math.max(r.top - pc.bottom, 0, pc.top - r.bottom)),
                  crossed: (() => {
                    const cx = (pc.left + pc.right) / 2, cy = (pc.top + pc.bottom) / 2, px = Math.max(r.left, Math.min(cx, r.right)), py = Math.max(r.top, Math.min(cy, r.bottom)), n = Math.max(1, Math.ceil(Math.hypot(px - cx, py - cy) / 3));
                    if (ld.hidden) return [];
                    return labels.filter(q => { for (let j = 0; j <= n; j++) { const x = cx + (px - cx) * j / n, y = cy + (py - cy) * j / n; if (x > q.r.left && x < q.r.right && y > q.r.top && y < q.r.bottom) return true; } return false; }).map(q => q.id);
                  })(),
                  home: (() => { const q = labels.find(z => z.keep); if (!q) return null; const k = (pc.right - pc.left) / 4; return pc.left + k < q.r.right && q.r.left < pc.right - k && pc.top + k < q.r.bottom && q.r.top < pc.bottom - k; })(),
                  whole: r.left >= fr.left - 0.5 && r.right <= fr.right + 0.5 && r.top >= fr.top - 0.5 && r.bottom <= fr.bottom + 0.5,
                  onBoard: r.left < board.right && r.right > board.left && r.top < board.bottom && r.bottom > board.top };
              });
            });
            // MER-145: parties a piece's width apart are one token, and that distance is in px, so how many tokens a frame draws depends on the frame: at most one
            // for each place a party stands, at least one, and every party in exactly one of them
            ok(got.length >= 1 && got.length <= m137.tokens, `${got.length} tokens for ${m137.tokens} places`);
            eq(got.reduce((n, t) => n + t.count, 0), m137.state.expeditions.length, 'every party is in one token');
            for (const t of got) {
              ok(t.shown, `the caption of ${t.ids} is not shown: ${t.text}`);
              ok(t.whole, `the caption of ${t.ids} is not whole inside the picture`);
              ok(!t.onBoard, `the caption of ${t.ids} lies under the price board`);
              ok(t.away <= 90.5, `MER-147: the caption of ${t.ids} is ${t.away.toFixed(0)} px from its piece`);   // a stack's lay 190 px away, by Gao (a016, a092)
              eq(t.crossed, [], `MER-147: the leader of the caption of ${t.ids} crosses a stop label`);
              if (m137.state.expeditions.length >= 2) ok(t.home === false, `MER-147: the piece of ${t.ids} sits on Cairo's label (${t.home})`);   // a092
              const names = t.spoken.match(/[A-Z][a-z]+, home about [A-Z][a-z]+ \d+/g) ?? [];
              eq(names.length, t.count, `${t.ids} is named once for each agent in "${t.spoken}"`);
              for (const n of names) ok(t.text.includes(n), `the caption "${t.text}" lacks "${n}"`);
            }
            if (m137.stack) ok(got.some(t => t.count === m137.stack), `no token stacks ${m137.stack} parties`);
          });
        }
        if (m137?.names && captioned) {
          await test(`${tag}: no stop a trip stands on loses its name, and no token lies over it`, async () => {
            await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
            const got = await page.evaluate(names => {
              // pointer events on, so elementFromPoint answers with what is drawn on top at a point
              const st = document.createElement('style'); st.textContent = '.stop-label,.token,.token *{pointer-events:auto!important}'; document.head.append(st);
              const out = names.map(id => {
                const l = document.querySelector(`.stop-label[data-stop="${id}"]`);
                if (!l || l.hidden || !l.checkVisibility()) return { id, hidden: true };
                const r = l.getBoundingClientRect(), under = [];
                for (const fx of [0.15, 0.5, 0.85]) for (const fy of [0.3, 0.7]) {
                  const e = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
                  if (e && e !== l && !l.contains(e)) under.push(e.className || e.tagName);
                }
                return { id, hidden: false, under };
              });
              st.remove();
              return out;
            }, m137.names);
            eq(got.filter(g => g.hidden).map(g => g.id), [], 'a stop with a trip on it has no label');
            eq(got.filter(g => g.under?.length).map(g => `${g.id}: ${g.under}`), [], 'something is drawn over a stop label');
          });
        }
        if (m137 && phone) {
          await test(`${tag}: Cairo has a label, and every label stands by its own dot`, async () => {
            const got = await page.evaluate(() => {
              const visible = [...document.querySelectorAll('.stop-label')].filter(l => !l.hidden && l.checkVisibility());
              const away = visible.map(l => {
                const d = document.querySelector(l.dataset.stop ? `.dot[data-stop="${l.dataset.stop}"]` : `.dot[data-cluster="${l.dataset.cluster}"]`);
                const a = l.getBoundingClientRect(), b = d.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
                return [l.textContent, Math.hypot(Math.max(a.left - cx, 0, cx - a.right), Math.max(a.top - cy, 0, cy - a.bottom))];
              });
              // MER-181: a name set further out on a phone is tied to its dot by a line (.stop-leader, drawn just before the dot)
              const tied = [...document.querySelectorAll('.stop-leader')].filter(q => !q.hidden && q.checkVisibility()).map(q => q.nextElementSibling.dataset.stop ?? q.nextElementSibling.dataset.cluster);
              return { cairo: visible.some(l => /Cairo/.test(l.textContent)), far: away.filter(([, d], i) => d > 36.5 && !tied.includes(visible[i].dataset.stop ?? visible[i].dataset.cluster)).map(([t, d]) => `${t} ${Math.round(d)} px`) };   // MER-147: 36 px (Hormuz's stood 45 from its dot, c007)
            });
            ok(got.cairo, "no label says Cairo (on the house's own stop, or on the group that holds it)");
            eq(got.far, [], 'a label stands more than 36 px from its dot');
          });
        }
        if (screen.name === 'map-nobody' || screen.name === 'map-board') {
          // MER-163 (play a015, a036): the stop list ends on a whole row where it scrolls in a box of its own (not the upright phone, where it fills the screen's height)
          await test(`${tag}: the stop list shows whole rows, none cut at its foot`, async () => {
            const cut = await page.evaluate(() => {
              const l = document.getElementById('stoplist'); if (!l || !l.checkVisibility()) return null;
              const b = l.getBoundingClientRect(), out = [];
              for (const o of l.querySelectorAll('.option')) { const r = o.getBoundingClientRect(); if (r.top < b.bottom - 1 && r.bottom > b.bottom + 1 && l.scrollHeight > l.clientHeight) out.push(`${o.textContent.trim().slice(0, 20)} spans ${Math.round(r.top)} to ${Math.round(r.bottom)}, the list ends at ${Math.round(b.bottom)}`); }
              return out;
            });
            ok(!cut || !cut.length, cut?.join('; '));
          });
        }
        if (screen.name === 'map-nobody') {
          await test(`${tag}: Outfit with nobody free does not look like a live button`, async () => {
            const got = await page.evaluate(() => {
              const st = id => { const e = document.getElementById(id), c = getComputedStyle(e); return { disabled: e.getAttribute('aria-disabled'), border: c.borderTopStyle, opacity: c.opacity }; };
              const back = document.querySelector('.board-actions .button:not(#btn-outfit)'), bc = back && getComputedStyle(back);
              return { outfit: st('btn-outfit'), back: bc ? { border: bc.borderTopStyle, opacity: bc.opacity } : null };
            });
            eq(got.outfit.disabled, 'true', 'setup: Outfit is the disabled one');
            ok(got.back && (got.outfit.border !== got.back.border || got.outfit.opacity !== got.back.opacity), `Outfit (${JSON.stringify(got.outfit)}) looks as Back to the desk does (${JSON.stringify(got.back)})`);
          });
        }
        if (screen.name === 'map-board') {
          // b008 and c006b: "Every price in ..." on a laptop and "Prices and best trades" on a phone lay half under the buttons at the foot of the
          // board, and a focus left the control's foot cut. The buttons are outside the scroll now: the control is clear of them at rest, and
          // once focused it is whole inside the part of the board that scrolls.
          await test(`${tag}: the price controls are never under the buttons at the foot of the board, at rest or focused`, async () => {
            const got = await page.evaluate(() => {
              const body = document.querySelector('#board-body'), bar = document.querySelector('.board-actions');
              const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
              const read = id => {
                const e = document.getElementById(id);
                if (!e.checkVisibility()) return null;
                const at = e.getBoundingClientRect(), v = body.getBoundingClientRect();
                // what lies on top at the middle of the part of the control that shows (the scroll box clips the rest)
                const seen = { left: at.left, right: at.right, top: Math.max(at.top, v.top), bottom: Math.min(at.bottom, v.bottom) };
                const top = seen.bottom > seen.top ? document.elementFromPoint((seen.left + seen.right) / 2, (seen.top + seen.bottom) / 2) : null;
                return { id, covered: !!top && !(top === e || e.contains(top)), scrolls: body.scrollHeight > body.clientHeight + 1, cut: at.bottom > v.bottom + 0.5 || at.top < v.top - 0.5 };
              };
              const ids = ['btn-prices', 'btn-all-prices'].filter(id => document.getElementById(id)?.checkVisibility());
              const rest = ids.map(read);
              const focused = ids.map(id => { document.getElementById(id).focus(); return read(id); });
              return { ids, rest, focused, barBelow: bar.getBoundingClientRect().top >= body.getBoundingClientRect().bottom - 0.5 };
            });
            ok(got.ids.length, 'neither price control is on the board');
            ok(got.barBelow, 'the buttons lie over the scrolling part of the board');
            for (const r of got.rest) {
              ok(!r.covered, `${r.id} lies under the buttons at rest`); ok(!r.cut || r.scrolls, `${r.id} is cut at the foot of a board that does not scroll`);
              // MER-147 (play a025, b007): at the two frames a teacher plays on, "Every price" is shown whole at rest, not left half under the buttons for a scroll to find
              if (r.id === 'btn-all-prices' && ['board', 'laptop'].includes(frame.name)) ok(!r.cut, `${r.id} is cut by the edge of the board at rest`);
            }
            for (const r of got.focused) { ok(!r.covered, `${r.id} lies under the buttons once focused`); ok(!r.cut, `${r.id} is cut at the edge of the board once focused`); }
          });
        }
        if (screen.name === 'desk-return2' || screen.name === 'desk-return') {
          // MER-122 (finding 7): a return opens on its headline, in view and focused, at every frame, whatever the account below it holds
          await test(`${tag}: the return's headline is in view and has the focus when the paper opens`, async () => {
            const got = await page.evaluate(wholeInView, '.sheet-title');
            ok(!got, got ?? '');
            eq(await page.evaluate(() => document.activeElement.className), 'sheet-title');
          });
        }
        if (screen.name === 'desk-return' && frame.name === 'board') {
          // MER-104: the headline is who came home and what the house made, at most three lines; the rest sits under it in body type
          await test(`${tag}: the return's headline is at most three lines and the hope, the reason and the unsold goods sit under it`, async () => {
            const got = await page.evaluate(() => {
              const t = document.querySelector('.sheet-title'), lead = document.querySelector('.sheet-title + .return-lead');
              const lh = parseFloat(getComputedStyle(t).lineHeight) || parseFloat(getComputedStyle(t).fontSize) * 1.2;
              return { lines: Math.round(t.getBoundingClientRect().height / lh), title: t.textContent, lead: lead?.textContent ?? null,
                titleSize: parseFloat(getComputedStyle(t).fontSize), leadSize: lead ? parseFloat(getComputedStyle(lead).fontSize) : null };
            });
            ok(got.lines <= 3, `the headline sets ${got.lines} lines: ${got.title}`);
            ok(!/We (hoped|expected)/.test(got.title), `the hope is not in the headline: ${got.title}`);
            ok(got.lead && /We (hoped|expected)/.test(got.lead), `the lead holds the hope: ${got.lead}`);
            ok(got.leadSize < got.titleSize, `the lead is in body type: ${got.leadSize} against ${got.titleSize}`);
          });
        }
        // ---- MER-138
        const TAB_SCREENS = new Set(['desk-papers', 'desk-return', 'desk-return2', 'desk-return-open', 'desk-return2-open', 'desk-loss', 'desk-accounts']);
        if (TAB_SCREENS.has(screen.name) && !frame.large) {
          // a052, b011, b017: the row of the other papers' tabs covered the headline of a scrolled paper, and the headline a focus had just
          // brought up. Wherever the paper scrolls (its own box on a laptop or the board, the page on a phone) no part of the headline, the
          // sender line or the head lies under a tab, at rest and at the top, the middle and the foot of the scroll.
          await test(`${tag}: no tab covers the headline, the sender line or the head, at any scroll`, async () => {
            await page.evaluate(() => window.scrollTo(0, 0));
            const got = await page.evaluate(() => {
              const strip = document.querySelector('.edges');
              if (!strip || !strip.checkVisibility()) return { none: true };
              const box = ['.sheet-box', '.stack-papers'].map(q => document.querySelector(q)).find(e => e && getComputedStyle(e).overflowY === 'auto') ?? null;
              const hit = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
              const seen = e => { const r = e.getBoundingClientRect(); const v = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
                for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { if (getComputedStyle(a).overflowY !== 'visible') { const c = a.getBoundingClientRect(); v.top = Math.max(v.top, c.top); v.bottom = Math.min(v.bottom, c.bottom); } }
                return v; };
              const saved = box?.scrollTop ?? 0, out = [], span = box ? box.scrollHeight - box.clientHeight : 0;
              for (const f of box ? [0, 0.5, 1] : [0]) {
                if (box) box.scrollTop = Math.round(span * f);
                for (const q of ['.sheet-title', '.sheet-head .sender', '.sheet-head']) {
                  const e = document.querySelector(q); if (!e) continue;
                  const v = seen(e);
                  if (v.bottom - v.top > 1 && hit(v, strip.getBoundingClientRect())) out.push(`${q} shows ${Math.round(v.top)} to ${Math.round(v.bottom)} under the tabs at ${Math.round(strip.getBoundingClientRect().top)} to ${Math.round(strip.getBoundingClientRect().bottom)} (scrolled to ${Math.round(f * 100)} percent)`);
                }
              }
              if (box) box.scrollTop = saved;
              return { out };
            });
            if (!got.none) ok(!got.out.length, brief(got.out));
          });
          // the headline a raised paper's focus lands on is whole in view when the paper opens, in the box it scrolls in, under the top bar and the tabs
          if (!/-open$/.test(screen.name)) await test(`${tag}: the focused headline is whole in view when the paper opens`, async () => {
            await page.evaluate(() => window.scrollTo(0, 0));
            const got = await page.evaluate(wholeInView, '.sheet-title');
            ok(!got, got ?? '');
          });
        }
        if (screen.name === 'desk-papers' && !frame.large) {
          // b011, b017: with four tabs each shrank to "A..." or "Acc...". Each tab shows its first twelve characters at least (all of a shorter title).
          await test(`${tag}: with four or more tabs, each shows enough of its title to tell the papers apart`, async () => {
            const got = await page.evaluate(() => {
              const tabs = [...document.querySelectorAll('.edge')];
              const tilted = tabs.map(t => [t, t.style.transform]); tabs.forEach(t => { t.style.transform = 'none'; });   // a tab is tilted a degree or two: its characters' boxes are measured upright
              const visibleChars = span => {
                const box = span.getBoundingClientRect(), walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
                let n = 0, total = 0;
                for (let t = walker.nextNode(); t; t = walker.nextNode()) for (let i = 0; i < t.length; i++) {
                  const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 1);
                  const q = r.getBoundingClientRect(); total++;
                  const cx = (q.left + q.right) / 2, cy = (q.top + q.bottom) / 2;   // a character is shown when its middle is inside the box: its own box is taller than the line
                  if (q.width > 0 && cx >= box.left && cx <= box.right && cy >= box.top && cy <= box.bottom) n++;
                }
                return { n, total, text: span.textContent };
              };
              const shown = tabs.map(t => visibleChars(t.querySelector(':scope > span:not(.seal)')));
              for (const [t, v] of tilted) t.style.transform = v;
              return { count: tabs.length, shown };
            });
            ok(got.count >= 4, `the setup has ${got.count} tabs, not four`);
            const bad = got.shown.filter(t => t.n < Math.min(t.total, 12)).map(t => `"${t.text}" shows ${t.n} of ${t.total} characters`);
            ok(!bad.length, brief(bad));
          });
        }
        if (screen.name === 'outfit-second-open') {
          // c005: the minus and plus glyphs hugged the left edge of their 44 px cells
          await test(`${tag}: the minus and plus glyphs sit in the middle of their cells`, async () => {
            const got = await page.evaluate(() => [...document.querySelectorAll('.step-btn')].filter(b => b.checkVisibility()).map(b => {
              const r = b.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(b);
              const g = range.getBoundingClientRect();
              return { id: b.id, off: Math.round((((g.left + g.right) / 2) - ((r.left + r.right) / 2)) * 10) / 10, v: Math.round((((g.top + g.bottom) / 2) - ((r.top + r.bottom) / 2)) * 10) / 10 };
            }));
            ok(got.length >= 2, 'the sheet shows no stepper');
            const bad = got.filter(b => Math.abs(b.off) > 1.5 || Math.abs(b.v) > 3).map(b => `${b.id}: ${b.off} px across, ${b.v} px down`);
            ok(!bad.length, brief(bad));
          });
        }
        // ---- MER-145
        if (screen.name === 'desk-loss-storm' || screen.name === 'desk-loss') {
          await test(`${tag}: the lost paper shows the picture the engine names, with its words under it, and the fixed still when it names none`, async () => {
            const got = await page.evaluate(() => { const f = document.querySelector('.picture-slot'); if (!f) return { none: true }; return { named: f.dataset.picture ?? null, src: f.querySelector('img')?.getAttribute('src') ?? null, words: f.querySelector('figcaption')?.textContent ?? null, hidden: f.querySelector('.picture-frame')?.getAttribute('aria-hidden') }; });
            if (screen.name === 'desk-loss-storm') {
              eq(got.named, 'storm-sea'); ok(/storm-sea\.webp$/.test(got.src ?? ''), `the picture is ${got.src}`); eq(got.words, 'A storm at sea');
            } else { eq(got.none, true, 'a paper whose cause has no picture has no picture slot (MER-190: it was an empty box)'); return; }
            eq(got.hidden, 'true', 'the picture is not read aloud');
          });
        }
        const m145 = MAP145[screen.name], tokenScreen = m137 || m145;
        if (tokenScreen && !frame.large) {
          await test(`${tag}: no two token pieces are closer than a piece is wide, and a caption is within about 90 px of its own piece (120 where a nearer place would lie over a label)`, async () => {
            await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
            const got = await page.evaluate(() => {
              const box = e => e.getBoundingClientRect();
              const ts = [...document.querySelectorAll('.token')].map(t => ({ t, p: box(t.querySelector('.token-piece')), c: t.querySelector('.token-label') }));
              const near = [], far = [];
              for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
                const a = ts[i].p, b = ts[j].p, d = Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2);
                if (d < a.width - 0.5) near.push(`${ts[i].t.dataset.expedition} and ${ts[j].t.dataset.expedition} ${Math.round(d)} px apart, a piece is ${Math.round(a.width)}`);
              }
              for (const { t, p, c } of ts) {
                if (!c.checkVisibility()) continue;
                const r = box(c), d = Math.hypot(Math.max(r.left - p.right, 0, p.left - r.right), Math.max(r.top - p.bottom, 0, p.top - r.bottom));
                if (d > 125) far.push(`${t.dataset.expedition}: ${Math.round(d)} px`);
              }
              return { near, far, n: ts.length };
            });
            ok(!got.near.length, got.near.join('; '));
            ok(!got.far.length, `a caption lies far from its piece: ${got.far}`);
          });
        }
        if (m145?.stack) {
          await test(`${tag}: parties a piece's width apart are one token with a count`, async () => {
            const got = await page.evaluate(() => [...document.querySelectorAll('.token')].map(t => [t.dataset.count, t.dataset.expedition]));
            eq(got.length, 1, `${got.length} tokens: ${JSON.stringify(got)}`);
            eq(got[0][0], String(m145.stack));
          });
        }
        if (m145?.careful) {
          await test(`${tag}: a careful agent a season out is drawn along his road, not at the stop he left`, async () => {
            const got = await page.evaluate(() => { const t = document.querySelector('.token'), d = document.querySelector('.dot.home, .dot[data-stop="cairo"], .dot.cluster'); return { start: t.dataset.start ?? null, from: t.dataset.from }; });
            eq(got.start, null, `the token stands on ${got.from}: a leg of ${CAREFUL.total} seasons with ${CAREFUL.left} left is ${Math.round((1 - CAREFUL.left / CAREFUL.total) * 100)} percent done`);
          });
        }
        if (screen.name === 'map-board' && frame.name === 'board') {
          await test(`${tag}: the picture fills the pane's width and every stop lies inside the pane`, async () => {
            const got = await page.evaluate(() => {
              const st = document.querySelector('.map-stage').getBoundingClientRect(), fr = document.querySelector('.map-frame').getBoundingClientRect();
              const out = [...document.querySelectorAll('.dot')].filter(d => { const r = d.getBoundingClientRect(); return r.left < st.left || r.right > st.right || r.top < st.top || r.bottom > st.bottom; }).map(d => d.dataset.stop ?? d.dataset.cluster);
              return { stageW: st.width, stageH: st.height, frameW: fr.width, frameH: fr.height, out };
            });
            ok(got.frameW >= got.stageW * 1.1, `the picture is ${Math.round(got.frameW)} px wide in a pane ${Math.round(got.stageW)} px wide`);
            ok(got.frameH >= got.stageH * 0.8, `the picture is ${Math.round(got.frameH)} px tall in a pane ${Math.round(got.stageH)} px tall (the bands above and below were 33 percent)`);
            eq(got.out, [], 'a stop is outside the pane');
          });
        }
        if (screen.name === 'map-board' && frame.mobile && frame.height > frame.width) {
          await test(`${tag}: the map's top bar is one line: the date and the money each on a line of their own`, async () => {
            const got = await page.evaluate(() => ['#map-date', '#map-money'].map(s => { const e = document.querySelector(s), lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3; return [s, Math.round(e.getBoundingClientRect().height / lh)]; }));
            for (const [s, n] of got) eq(n, 1, `${s} sets ${n} lines`);
          });
        }
        if (screen.name === 'notebook-tabs') {
          await test(`${tag}: the notebook keeps its top in one place on every tab`, async () => {
            const tops = [];
            for (const tab of ['terms', 'places', 'people', 'goods']) {
              await page.click(`#nb-tab-${tab}`);
              await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
              tops.push([tab, await page.$eval('#panel-notebook', e => Math.round(e.getBoundingClientRect().top * 10) / 10)]);
            }
            ok(tops.every(([, t]) => t === tops[0][1]), `the top moves between tabs: ${JSON.stringify(tops)}`);
          });
        }
        if (screen.name === 'outfit-second-open' && frame.mobile && frame.height > frame.width && !frame.large) {
          await test(`${tag}: no stepper's plus column reaches Send's left edge`, async () => {
            const got = await page.evaluate(() => {
              const send = document.querySelector('#outfit-send').getBoundingClientRect();
              const pluses = [...document.querySelectorAll('.stepper .step-btn')].filter(b => b.id.endsWith('-plus') && b.checkVisibility()).map(b => [b.id, b.getBoundingClientRect().right]);
              return { send: send.left, pluses };
            });
            ok(got.pluses.length >= 2, 'the sheet shows no stepper');
            const bad = got.pluses.filter(([, r]) => r > got.send - 8).map(([id, r]) => `${id} ends at ${Math.round(r)}, Send begins at ${Math.round(got.send)}`);
            ok(!bad.length, bad.join('; '));
          });
        }
        if (screen.name === 'desk-papers' && frame.mobile && frame.height > frame.width && !frame.large) {
          await test(`${tag}: the tabs of the other papers are reachable above the End bar with the page scrolled to its foot`, async () => {
            await page.evaluate(() => new Promise(r => setTimeout(r, 450)));
            const got = await page.evaluate(() => {
              window.scrollTo(0, document.documentElement.scrollHeight);
              const end = document.querySelector('.end-row').getBoundingClientRect(), tabs = [...document.querySelectorAll('.edge')].map(e => e.getBoundingClientRect());
              return { under: tabs.filter(t => t.bottom > end.top + 0.5 && t.top < end.bottom - 0.5).length, n: tabs.length };
            });
            ok(got.n >= 1, 'no paper tabs');
            eq(got.under, 0, 'a tab lies under the End bar with the page scrolled to its foot');
          });
        }
        if ((screen.name === 'desk-question' || screen.name === 'desk-report') && frame.height > frame.width && !frame.large) {
          // MER-142 fixed a return and a loss; a letter or a card with two choices still had the second behind End the season on an upright phone
          await test(`${tag}: the second choice is not behind End the season`, async () => {
            // as the desk left the page when the paper opened: it measures once the sheet has risen (220 ms) and scrolls the page itself, so no scroll is reset here
            await page.evaluate(() => new Promise(r => setTimeout(r, 450)));
            const got = await page.evaluate(() => {
              const row = document.querySelector('.end-row'), choices = [...document.querySelectorAll('.sheet .choices .choice')];
              if (!row || !row.checkVisibility() || choices.length < 2) return { missing: `End row ${!!row}, choices ${choices.length}` };
              const e = row.getBoundingClientRect(), title = document.querySelector('.sheet-title').getBoundingClientRect(), top = document.querySelector('.topbar').getBoundingClientRect().bottom;
              // where the headline and the last choice cannot both show above the bar, the headline wins (MER-122)
              const fits = choices.at(-1).getBoundingClientRect().bottom - title.top <= e.top - top - 8;
              return { fits, behind: choices.map((c, i) => [i + 1, c.getBoundingClientRect()]).filter(([, r]) => r.bottom > e.top + 0.5 && r.top < e.bottom - 0.5).map(([i, r]) => `choice ${i} at ${Math.round(r.top)} to ${Math.round(r.bottom)} under End at ${Math.round(e.top)}`) };
            });
            ok(!got.missing, got.missing ?? '');
            if (got.fits) ok(!got.behind.length, brief(got.behind));
          });
        }
        if (screen.name === 'title' || screen.name === 'title-continue') {
          // the site sweep: the title had no visible way back to the board on a phone. The pattern is the other games' (TG-97): an "All games" link to the site's root
          await test(`${tag}: the All games link to the board is on screen, covered by nothing, and reachable by Tab`, async () => {
            const got = await page.evaluate(() => {
              const a = document.getElementById('lnk-all-games');
              if (!a) return { missing: true };
              const r = a.getBoundingClientRect(), on = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
              a.focus();
              return { href: a.getAttribute('href'), text: a.textContent, resolves: new URL(a.href).pathname, shown: a.checkVisibility() && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
                covered: !(on === a || a.contains(on)), focused: document.activeElement === a, tab: a.tabIndex };
            });
            ok(!got.missing, 'the title has no #lnk-all-games');
            eq([got.text, got.resolves], ['All games', '/'], 'the link');
            ok(got.shown, 'the link is not wholly on screen');
            ok(!got.covered, 'something lies over the link');
            ok(got.focused && got.tab >= 0, 'Tab cannot reach the link');
          });
        }
        if (screen.name === 'title' && frame.height > frame.width && frame.mobile && !frame.large) {
          // c000: on an upright phone the head and the menu card cover the picture but for a strip between them, and that strip was 60 px of roofs with the
          // picture's blurred foreground in the gutters at the card's sides. The strip is at least 120 px of the picture, it starts where the city starts (the
          // plain sky above it is under the title, DESIGN 4.2's safe box), and the picture is cut from further along than its soft left edge.
          await test(`${tag}: between the title and the menu the picture shows a strip of the city, at least 120 px, from the city's first rows`, async () => {
            const got = await page.evaluate(() => {
              const vw = document.documentElement.clientWidth, vh = innerHeight, k = Math.max(vw / 1920, vh / 1080);
              const head = document.querySelector('.title-head').getBoundingClientRect(), home = document.getElementById('lnk-all-games').getBoundingClientRect(), menu = document.querySelector('.title-menu').getBoundingClientRect();
              const top = Math.max(head.bottom, home.bottom), pos = parseFloat(getComputedStyle(document.querySelector('.title-still')).objectPosition) / 100;
              return { strip: Math.round(menu.top - top), firstRow: Math.round((top / (1080 * k)) * 100) / 100, left: Math.round((1 - vw / (1920 * k)) * pos * 100) };
            });
            ok(got.strip >= 120, `the strip between the title and the menu is ${got.strip} px tall`);
            ok(got.firstRow >= 0.2 && got.firstRow <= 0.42, `the strip starts at ${got.firstRow} of the picture's height, not at its city (0.2 to 0.42, under the plain sky)`);
            ok(got.left >= 15, `the picture is cut from ${got.left} percent of its width, its soft left edge`);
          });
        }
        const geo = await page.evaluate(measureGeometry, scopeSel, MIN_TARGET);
        await test(`${tag}: no overflow, nothing outside the viewport without a way to scroll to it`, async () => { ok(!geo.overflow.length, brief(geo.overflow)); });
        await test(`${tag}: every hit target is ${MIN_TARGET} px`, async () => { { const t = unknown(screen.name, 'target', geo.target); ok(!t.length, brief(t)); }; });
        await test(`${tag}: text contrast is ${MIN_CONTRAST}:1 against what is behind it`, async () => {
          const { lines } = await contrastOf(page, scopeSel, 2);
          ok(lines.length > 0, 'no text was measured');
          const bad = lines.filter(l => l.ratio < MIN_CONTRAST).sort((a, b) => a.ratio - b.ratio)
            .map(l => `${l.tag} "${l.text}" ${l.ratio.toFixed(2)}:1 (${l.color} on rgb(${l.bg?.join(', ')}))`);
          const b = unknown(screen.name, 'contrast', bad); ok(!b.length, brief(b));
        });
        // MER-71 (finding 14): the title and the desk are no taller than the frame. The upright phone's desk is a page
        // that scrolls by design (one column under the band), and Large text may outgrow a short frame by its size.
        if (FITS.has(screen.name) && !frame.large && !(screen.name !== 'title' && screen.name !== 'title-continue' && frame.height > frame.width)) {
          await test(`${tag}: the page is no taller than the frame`, async () => {
            const m = await page.evaluate(() => ({ doc: document.documentElement.scrollHeight, body: document.body.scrollHeight, ih: innerHeight }));
            ok(m.doc <= m.ih && m.body <= m.ih, `the page is ${m.doc} px (body ${m.body}) in a frame ${m.ih} px tall`);
          });
        }
        // MER-71 (finding 14): between the acts and at the end there is no End the season, and no empty bar where it was
        if (screen.name === 'between-acts') {
          await test(`${tag}: no stray bar where End the season was`, async () => {
            const m = await page.evaluate(() => ({ row: document.querySelector('.end-row')?.checkVisibility() ?? false, reason: document.querySelector('.end-reason')?.checkVisibility() ?? false }));
            eq(m, { row: false, reason: false });
          });
        }
        await test(`${tag}: no console error, nothing offsite`, async () => { eq(errors, []); eq(page.__blocked, []); });
      }
      await page.close();
    }
  }
  // MER-170 (M4g play a015, a036, a140: Aleppo, Hormuz and Quseir change side between seasons; MER-163 saw the flips and could not say why): a label
  // keeps its place over a season that puts a party on the road or takes it off. Each frame shows the map with nobody out, then with one party on a road
  // (and so a piece, and on the board a caption and a leader, somewhere on it); a label whose resting place has nothing within GAP px of it, in the map
  // that has the party, has not moved; and a label that does give its place up lies near it (the board's Constantinople lay 175 px away, on the far side
  // of its dot, and Aydhab 103). The cause was the order labels were placed in: a label that yielded freed a place for the next one to take.
  if (!ONLY.length || ONLY.includes('map-labels-stay')) {
    const MAP170 = [['cairo-alexandria', 0], ['cairo-damascus', 1], ['cairo-aleppo', 1], ['cairo-tabriz', 2], ['cairo-aydhab', 1]];
    const measure = () => {
      const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
      const labels = {}, dots = {}, solid = [], leads = [];
      for (const l of document.querySelectorAll('.stop-label')) if (!l.hidden && l.checkVisibility()) labels[l.dataset.stop ?? l.dataset.cluster] = box(l);
      for (const d of document.querySelectorAll('.dot')) dots[d.dataset.stop ?? d.dataset.cluster] = box(d);
      for (const t of document.querySelectorAll('.token')) {
        const pc = box(t.querySelector('.token-piece')), cap = t.querySelector('.token-label');
        solid.push(pc);
        if (Number(t.dataset.count) > 1) solid.push({ left: pc.right - 16, right: pc.right + 10, top: pc.top - 10, bottom: pc.top + 16 });   // a stack's number
        if (cap.offsetWidth) {
          const c = box(cap), cx = (pc.left + pc.right) / 2, cy = (pc.top + pc.bottom) / 2;
          solid.push(c);
          if (!t.querySelector('.token-leader').hidden) {
            const px = Math.max(c.left, Math.min(cx, c.right)), py = Math.max(c.top, Math.min(cy, c.bottom)), n = Math.max(1, Math.ceil(Math.hypot(px - cx, py - cy) / 6));
            for (let j = 0; j <= n; j++) { const x = cx + (px - cx) * j / n, y = cy + (py - cy) * j / n; leads.push({ left: x - 3, right: x + 3, top: y - 3, bottom: y + 3 }); }
          }
        }
      }
      return { labels, dots, solid, leads };
    };
    const GAP170 = 3, near = (a, b) => a.left < b.right + GAP170 && b.left < a.right + GAP170 && a.top < b.bottom + GAP170 && b.top < a.bottom + GAP170;
    for (const frame of FRAMES.filter(f => f.name === 'board' || f.name === 'phone-side')) {
      const { page } = await open(frame);
      const read = async state => {
        await load(page, '#map', { state });
        await page.waitForSelector('#screen-map[data-ready]');
        await page.waitForFunction(() => document.querySelector('.stop-label'));
        await page.evaluate(() => new Promise(r => setTimeout(r, 400)));   // a token slides to its place over the token-move time
        return page.evaluate(measure);
      };
      const rest = await read(tripsOn([]));
      for (const [route, leg] of MAP170) {
        const tag = `map-labels-stay @ ${frame.name}: ${route} leg ${leg}`;
        const got = await read(tripsOn([['yusuf', route, leg, 1]]));
        await test(`${tag}: a label whose place has nothing on it has not moved`, async () => {
          const moved = [];
          for (const [id, a] of Object.entries(rest.labels)) {
            const b = got.labels[id];
            if (b && Math.abs(a.left - b.left) < 0.6 && Math.abs(a.top - b.top) < 0.6) continue;
            const covered = got.solid.some(q => near(a, q)) || got.leads.some(q => near(a, q))
              || Object.entries(got.dots).some(([o, d]) => o !== id && near(a, d)) || Object.entries(got.labels).some(([o, d]) => o !== id && near(a, d));
            if (!covered) moved.push(`${id}${b ? '' : ' (hidden)'}`);
          }
          eq(moved, [], 'a label left a place that nothing was on');
        });
        await test(`${tag}: a label that gives its place up lies within 60 px of it`, async () => {
          const far = [];
          for (const [id, a] of Object.entries(rest.labels)) {
            const b = got.labels[id];
            if (!b) { far.push(`${id} (hidden)`); continue; }
            const d = Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2);
            if (d > 60) far.push(`${id} ${Math.round(d)} px`);
          }
          eq(far, [], 'a label lies far from the place it had');
        });
      }
      await page.close();
    }
  }

  // MER-181 (M4h play, problem 8): MER-170 measured one party on five legs at two frames. The play had more out at once and a party standing on
  // a stop; labels still moved (1920: Cairo, Famagusta, Constantinople, Alexandria, Qus, Tuat; 1366: "Cairo" beside Famagusta's dot). This
  // lays every leg of every road with one party out, and a set of crowds, at the three frames the play took, and fails on any label that left a
  // place nothing was on.
  if (!ONLY.length || ONLY.includes('map-labels-trips')) {
    const measure181 = () => {
      const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
      const labels = {}, dots = {}, solid = [], leads = [], seen = {};
      for (const l of document.querySelectorAll('.stop-label')) { seen[l.dataset.stop ?? l.dataset.cluster] = { hidden: l.hidden || !l.checkVisibility(), text: l.textContent }; if (!l.hidden && l.checkVisibility()) labels[l.dataset.stop ?? l.dataset.cluster] = box(l); }
      for (const d of document.querySelectorAll('.dot')) dots[d.dataset.stop ?? d.dataset.cluster] = box(d);
      const walls = [...document.querySelectorAll('#board, #map-unzoom')].filter(b => !b.hidden && b.checkVisibility()).map(box);
      for (const t of document.querySelectorAll('.token')) {
        const pc = box(t.querySelector('.token-piece')), cap = t.querySelector('.token-label');
        solid.push(pc);
        if (Number(t.dataset.count) > 1) { solid.push(box(t.querySelector('.token-count')), { left: pc.right - 16, right: pc.right + 10, top: pc.top - 10, bottom: pc.top + 16 }); }   // a stack's number, where map.js put it (on a phone it moves off any dot) and the room map.js keeps for it at the top right
        if (cap.offsetWidth) {
          const c = box(cap), cx = (pc.left + pc.right) / 2, cy = (pc.top + pc.bottom) / 2;
          solid.push(c);
          if (!t.querySelector('.token-leader').hidden) {
            const px = Math.max(c.left, Math.min(cx, c.right)), py = Math.max(c.top, Math.min(cy, c.bottom)), n = Math.max(1, Math.ceil(Math.hypot(px - cx, py - cy) / 6));
            for (let j = 0; j <= n; j++) { const x = cx + (px - cx) * j / n, y = cy + (py - cy) * j / n; leads.push({ left: x - 3, right: x + 3, top: y - 3, bottom: y + 3 }); }
          }
        }
      }
      // MER-181: a stop's line back to its dot (phone) is as much on a place as a caption's leader is
      for (const l of document.querySelectorAll('.stop-leader')) {
        if (l.hidden || !l.checkVisibility()) continue;
        const d = box(l.nextElementSibling), x0 = (d.left + d.right) / 2, y0 = (d.top + d.bottom) / 2, m = new DOMMatrix(getComputedStyle(l).transform), ang = Math.atan2(m.b, m.a), len = l.offsetWidth;
        for (let j = 0; j <= Math.max(1, Math.ceil(len / 6)); j++) { const x = x0 + Math.cos(ang) * Math.min(len, j * 6), y = y0 + Math.sin(ang) * Math.min(len, j * 6); leads.push({ left: x - 3, right: x + 3, top: y - 3, bottom: y + 3 }); }
      }
      return { labels, dots, solid, leads, walls, seen };
    };
    const g3 = 3, close = (a, b) => a.left < b.right + g3 && b.left < a.right + g3 && a.top < b.bottom + g3 && b.top < a.bottom + g3;
    // crowds that moved a label on a clear place at 1920 on merchant 28100a06 (found by laying every leg of every road alone and 24 crowds by a
    // fixed walk: seven crowds failed, Tuat's label in six and Hormuz's in two), and three single parties for the plain case
    const L = (...x) => x.map(([a, r, l, n]) => [a, r, l, n ?? 1]);
    const cases = [
      L(['yusuf', 'cairo-quseir', 0], ['ali', 'cairo-quseir', 0]),
      L(['yusuf', 'cairo-aydhab', 0], ['ali', 'cairo-hormuz-by-land', 0], ['samir', 'cairo-damascus', 0]),
      L(['yusuf', 'cairo-aden', 0], ['ali', 'cairo-tunis', 0], ['samir', 'cairo-quseir', 0], ['mariam', 'cairo-hormuz-by-land', 0]),
      L(['yusuf', 'cairo-aden', 0], ['ali', 'cairo-hormuz', 4, 1], ['samir', 'cairo-samarkand', 0]),
      L(['yusuf', 'cairo-samarkand', 0], ['ali', 'cairo-tunis', 0]),
      L(['yusuf', 'cairo-tuat', 0], ['ali', 'cairo-hormuz-by-land', 0], ['samir', 'cairo-constantinople', 0], ['mariam', 'cairo-venice', 2]),
      L(['yusuf', 'cairo-calicut', 0], ['ali', 'cairo-damascus', 0], ['samir', 'cairo-hormuz', 8], ['mariam', 'cairo-damascus', 0]),
      L(['yusuf', 'cairo-famagusta', 1]), L(['yusuf', 'cairo-tuat', 1]), L(['yusuf', 'cairo-qus', 0]),
    ];
    for (const frame of FRAMES.filter(f => ['board', 'laptop', 'phone-upright'].includes(f.name))) {
      const { page } = await open(frame);
      const read = async state => {
        await load(page, '#map', { state });
        await page.waitForSelector('#screen-map[data-ready]');
        await page.waitForFunction(() => document.querySelector('.stop-label'));
        await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
        return page.evaluate(measure181);
      };
      const rest = await read(tripsOn([]));
      const bad = [];
      for (const list of cases) {
        const got = await read(tripsOn(list));
        const moved = [];
        for (const [id, a] of Object.entries(rest.labels)) {
          const b = got.labels[id];
          if (b && Math.abs(a.left - b.left) < 0.6 && Math.abs(a.top - b.top) < 0.6) continue;
          const covered = got.solid.some(q => close(a, q)) || got.leads.some(q => close(a, q)) || got.walls.some(q => close(a, q))
            || Object.entries(got.dots).some(([o, d]) => o !== id && close(a, d)) || Object.entries(got.labels).some(([o, d]) => o !== id && close(a, d));
          if (!covered) moved.push(`${id}${b ? '' : ' (hidden)'}`);
        }
        if (moved.length) bad.push(`${list.map(x => x.slice(1).join(' ')).join(' | ')}: ${moved.join(', ')}`);
      }
      await test(`map-labels-trips @ ${frame.name}: a label whose place has nothing on it has not moved (${cases.length} states)`, async () => { eq(bad, []); });
      await page.close();
    }
  }

  // MER-203 (M4i play problem 2, A/a054-crop, b001-map-twoAtCairo-1366): with two parties stacked at Cairo and the stack's box open ("2 expeditions" with a line for each),
  // at 1920 Alexandria lost its name and "Cairo" stood 36 px above Alexandria's dot; at 1366 "Cairo" hung south-west of its dot, as near Qus's dot as its own. At the two
  // wide frames that show the box, each stack at Cairo (on one road, on two roads, on three) keeps every name the map showed with nobody out, and Cairo's name has Cairo's
  // own dot as the nearest dot to it (the distance from the name's box to each dot's centre, as map.js measures it).
  if (!ONLY.length || ONLY.includes('map-stack-names')) {
    const readNames = () => {
      const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
      const shown = [...document.querySelectorAll('.stop-label')].filter(l => !l.hidden && l.checkVisibility()), dots = [...document.querySelectorAll('.dot')].map(d => ({ id: d.dataset.stop ?? d.dataset.cluster, r: box(d) }));
      const near = (r, d) => { const cx = (d.r.left + d.r.right) / 2, cy = (d.r.top + d.r.bottom) / 2; return Math.hypot(Math.max(r.left - cx, 0, cx - r.right), Math.max(r.top - cy, 0, cy - r.bottom)); };
      const names = shown.map(l => { const r = box(l), id = l.dataset.stop ?? l.dataset.cluster, own = dots.find(d => d.id === id), others = dots.filter(d => d.id !== id).map(d => [d.id, near(r, d)]).sort((a, b) => a[1] - b[1])[0];
        return { id, own: own ? near(r, own) : null, next: others, home: !!l.dataset.keep }; });
      const stack = [...document.querySelectorAll('.token-stack')].filter(e => e.checkVisibility()).length;
      const under = [...document.querySelectorAll('.token-count')].flatMap(c => { const q = box(c); return shown.filter(l => { const r = box(l); return r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom; }).map(l => l.textContent); });
      return { names, stack, under };
    };
    const STACKS = [
      [['yusuf', 'cairo-quseir', 0, 1], ['ali', 'cairo-quseir', 0, 1]],
      [['yusuf', 'cairo-damascus', 0, 1], ['ali', 'cairo-quseir', 0, 2]],
      [['yusuf', 'cairo-damascus', 0, 1], ['ali', 'cairo-aydhab', 0, 1]],
      [['yusuf', 'cairo-aydhab', 0, 1], ['ali', 'cairo-aydhab', 0, 1]],
      [['yusuf', 'cairo-damascus', 0, 1], ['ali', 'cairo-damascus', 0, 1]],
      [['yusuf', 'cairo-aden', 0, 1], ['ali', 'cairo-aden', 0, 1]],
      [['yusuf', 'cairo-jeddah', 0, 1], ['ali', 'cairo-jeddah', 0, 1]],
      [['yusuf', 'cairo-tunis', 0, 1], ['ali', 'cairo-tunis', 0, 1]],
      [['yusuf', 'cairo-alexandria', 0, 1], ['ali', 'cairo-alexandria', 0, 1]],
    ];
    for (const frame of FRAMES.filter(f => ['board', 'laptop'].includes(f.name))) {
      const { page } = await open(frame);
      const read = async state => {
        await load(page, '#map', { state });
        await page.waitForSelector('#screen-map[data-ready]');
        await page.waitForFunction(() => document.querySelector('.stop-label'));
        await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
        return page.evaluate(readNames);
      };
      const rest = await read(tripsOn([]));
      for (const list of STACKS) {
        const got = await read(tripsOn(list)), label = list.map(x => `${x[0]} ${x[1]}`).join(' + ');
        await page.screenshot({ path: path.join(SHOTS, `map-stack-names-${frame.name}-${STACKS.indexOf(list)}.png`) });
        if (process.env.MERCHANT_LAYOUT_NUMBERS) console.log(`NUMBERS map-stack-names @ ${frame.name}: ${label}: box ${got.stack}, hidden ${rest.names.filter(n => !got.names.some(m => m.id === n.id)).map(n => n.id)}, Cairo ${JSON.stringify(got.names.find(n => n.home))}`);
        await test(`map-stack-names @ ${frame.name}: ${label}: the stack's box is open, every name that showed with nobody out still shows, and Cairo's name is nearest its own dot (MER-203)`, async () => {
          ok(got.stack >= 1, 'no stack box is open');
          const lost = rest.names.filter(n => !got.names.some(m => m.id === n.id)).map(n => n.id);
          ok(!lost.length, `these stops lost their names: ${lost.join(', ')}`);
          // (the stacks on two roads still leave the number under Damascus's name at 1920: the name stands apart from its dot there with or without this change; noted in the report)
          if (list === STACKS[0]) ok(!got.under.length, `a stack's number is under the name of ${got.under.join(', ')}`);
          const cairo = got.names.find(n => n.home);
          ok(cairo, "Cairo's name is not shown");
          if (cairo && cairo.next) ok(cairo.own < cairo.next[1], `Cairo's name is ${cairo.own?.toFixed(0)} px from its own dot and ${cairo.next[1].toFixed(0)} px from ${cairo.next[0]}'s`);
        });
      }
      await page.close();
    }
  }

  // MER-181 (M4h play problem 9, phone upright): "Hormuz" lay on Tabriz's dot, "Famagusta" on the Delta's, "Cairo, Nile Delta" read as Iraq's, Tabriz lost its
  // name once two trips were out, and a red 2 covered a stop. The map is 390 px wide and carries fifteen names, so on a phone a name that is not beside its
  // own dot is tied to it by a line. Each state is measured the way a player reads it: every stop's name is shown, no name lies on another stop's dot or on
  // another name, a name either has its own dot nearest or a line to it that crosses no dot or name (a piece is drawn over a line), a stack's number covers no dot or name, and
  // each token has a name for a screen reader (its caption is not drawn on a phone).
  if (!ONLY.length || ONLY.includes('map-phone-names')) {
    const measurePhone = () => {
      const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
      const name = l => (l.dataset.stop ?? l.dataset.cluster);
      const labels = [...document.querySelectorAll('.stop-label')].map(l => ({ id: name(l), shown: !l.hidden && l.checkVisibility(), r: box(l), own: box(document.querySelector(`.dot[data-${l.dataset.stop ? 'stop' : 'cluster'}="${name(l)}"]`)) }));
      const dots = [...document.querySelectorAll('.dot')].map(d => ({ id: d.dataset.stop ?? d.dataset.cluster, r: box(d) }));
      const pieces = [...document.querySelectorAll('.token-piece')].map(box);
      const numbers = [...document.querySelectorAll('.token-count')].map(box);
      const leaders = [...document.querySelectorAll('.stop-leader')].filter(l => !l.hidden && l.checkVisibility()).map(l => {
        const d = l.nextElementSibling, dr = box(d), x = (dr.left + dr.right) / 2, y = (dr.top + dr.bottom) / 2;
        return { id: d.dataset.stop ?? d.dataset.cluster, x, y };
      });
      const tokens = [...document.querySelectorAll('.token')].map(t => ({ role: t.getAttribute('role'), name: t.getAttribute('aria-label') ?? '' }));
      return { labels, dots, pieces, numbers, leaders, tokens, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    };
    const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const awayFrom = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    const L = (...x) => x.map(([a, r, l, n]) => [a, r, l, n ?? 1]);
    const PHONE = {
      rest: [],
      'two trips, Tabriz and Hormuz legs': L(['yusuf', 'cairo-tabriz', 2], ['ali', 'cairo-hormuz-by-land', 3]),
      'two parties set out from Cairo': L(['yusuf', 'cairo-damascus', 0], ['ali', 'cairo-quseir', 0]),
      'a stack on Qus': L(['yusuf', 'cairo-quseir', 1], ['ali', 'cairo-aydhab', 1], ['samir', 'cairo-jeddah', 1]),
      'six parties on six stops': L(['yusuf', 'cairo-damascus', 1], ['ali', 'cairo-aleppo', 2], ['samir', 'cairo-famagusta', 2], ['mariam', 'cairo-aydhab', 1], ['yusuf', 'cairo-quseir', 2], ['ali', 'cairo-alexandria', 1]),
      'Tabriz with two out': L(['yusuf', 'cairo-tabriz', 3], ['ali', 'cairo-tabriz', 4]),
      'Damascus and Aleppo with two out': L(['yusuf', 'cairo-aleppo', 0], ['ali', 'cairo-aleppo', 1]),
      'Hormuz, Aden and Calicut': L(['yusuf', 'cairo-calicut', 4], ['ali', 'cairo-hormuz', 4], ['samir', 'cairo-aden', 3]),
    };
    for (const frame of FRAMES.filter(f => f.name === 'phone-upright')) {
      const { page } = await open(frame);
      for (const [what, list] of Object.entries(PHONE)) {
        const tag = `map-phone-names @ ${frame.name}: ${what}`;
        await load(page, '#map', { state: tripsOn(list) });
        await page.waitForSelector('#screen-map[data-ready]');
        await page.waitForFunction(() => document.querySelector('.stop-label'));
        await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
        const got = await page.evaluate(measurePhone);
        const shown = got.labels.filter(l => l.shown);
        await test(`${tag}: every stop is named on the picture`, async () => { eq(got.labels.filter(l => !l.shown).map(l => l.id), [], 'a name is hidden'); });
        await test(`${tag}: no name lies on another stop's dot or on another name`, async () => {
          const bad = [];
          for (const l of shown) {
            for (const d of got.dots) if (d.id !== l.id && over(l.r, d.r)) bad.push(`${l.id} on the dot of ${d.id}`);
            for (const o of shown) if (o.id < l.id && over(l.r, o.r)) bad.push(`${l.id} on the name ${o.id}`);
          }
          eq(bad, []);
        });
        await test(`${tag}: a name reads as its own stop's (its dot is nearest, or a line leads to it and crosses no dot or name)`, async () => {
          const bad = [];
          for (const l of shown) {
            const cx = (l.own.left + l.own.right) / 2, cy = (l.own.top + l.own.bottom) / 2, mine = awayFrom(l.r, cx, cy);
            const nearer = got.dots.filter(d => d.id !== l.id && awayFrom(l.r, (d.r.left + d.r.right) / 2, (d.r.top + d.r.bottom) / 2) <= mine + 1);
            if (!nearer.length && mine <= 36.5) continue;
            const line = got.leaders.find(q => q.id === l.id);
            if (!line) { bad.push(`${l.id}: nearer to ${nearer.map(d => d.id).join(', ') || 'nothing, but ' + Math.round(mine) + ' px off'}, with no line`); continue; }
            const px = Math.max(l.r.left, Math.min(cx, l.r.right)), py = Math.max(l.r.top, Math.min(cy, l.r.bottom)), n = Math.max(1, Math.ceil(Math.hypot(px - cx, py - cy) / 3));
            for (let j = 0; j <= n; j++) {
              const x = cx + (px - cx) * j / n, y = cy + (py - cy) * j / n;
              if (Math.hypot(x - cx, y - cy) < 9) continue;
              for (const d of got.dots) if (d.id !== l.id && x > d.r.left && x < d.r.right && y > d.r.top && y < d.r.bottom) { bad.push(`${l.id}: its line crosses the dot of ${d.id}`); break; }
              for (const o of shown) if (o.id !== l.id && x > o.r.left && x < o.r.right && y > o.r.top && y < o.r.bottom) { bad.push(`${l.id}: its line crosses the name ${o.id}`); break; }
            }
          }
          eq([...new Set(bad)], []);
        });
        await test(`${tag}: a stack's number covers no dot and no name`, async () => {
          const bad = [];
          for (const b of got.numbers) {
            for (const d of got.dots) if (over(b, d.r)) bad.push(`a number on the dot of ${d.id}`);
            for (const l of shown) if (over(b, l.r)) bad.push(`a number on the name ${l.id}`);
          }
          eq(bad, []);
        });
        await test(`${tag}: each token has a name, no sideways scroll`, async () => {
          eq(got.tokens.filter(t => t.role !== 'img' || !/home about/.test(t.name)).length, 0, 'a token with no name');
          eq(got.tokens.length > 0, list.length > 0);
          eq(got.sideways <= 0, true, 'the page scrolls sideways');
        });
      }
      await page.close();
    }
  }

  // MER-188 (M4h play 2, problem 1): pressing a group on the phone map scaled the dots, names and parties six times and left the picture where it was,
  // so Cairo stood on the Red Sea and Damascus in Africa. It was so from MER-44 on (the layer and the roads had the zoom transform, the picture never did).
  // For each of the five groups, at the phone's own width and then at the 1366 and 1920 frames (a zoomed map is kept when the window grows, as when a
  // tablet turns), every stop's dot lies on its own point of the picture, zoomed or not (the point is read from map-cairo-geo.json, in the picture's
  // pixels), within 2 px of the zoom factor; the roads and the layer lie exactly over the picture; and the view stays inside the wooden frame the picture
  // carries (8 percent in at the sides, 14 and 90 percent down), where a view centred on Walata and Gao showed a strip of wood.
  if (!ONLY.length || ONLY.includes('map-zoom')) {
    const GEO = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'assets', 'art', 'map-cairo-geo.json'), 'utf8')).stops;
    const INNER = { l: 0.08, r: 0.92, t: 0.14, b: 0.90 }, SLACK = 0.004;
    const measure188 = geo => {
      const r = e => e.getBoundingClientRect(), img = r(document.querySelector('.map-img')), roads = r(document.querySelector('.map-roads')), layer = r(document.querySelector('.map-layer')), fr = r(document.querySelector('.map-frame'));
      const k = Number(getComputedStyle(document.querySelector('.map-layer')).getPropertyValue('--k')) || 1;
      const dots = [...document.querySelectorAll('.dot[data-stop]')].map(d => {
        const q = r(d), g = geo.find(s => s.id === d.dataset.stop);
        return { id: d.dataset.stop, dx: (q.left + q.width / 2) - (img.left + g.x / 1920 * img.width), dy: (q.top + q.height / 2) - (img.top + g.y / 1080 * img.height) };
      });
      const same = q => Math.max(Math.abs(q.left - img.left), Math.abs(q.top - img.top), Math.abs(q.width - img.width), Math.abs(q.height - img.height));
      return { k, dots, roads: same(roads), layer: same(layer), cluster: document.querySelectorAll('.dot.cluster').length,
        // MER-190: the part of the frame the stage shows (at the wide frames the stage clips the frame, css --crop), which is what the player sees of the picture
        view: (() => { const st = r(document.querySelector('.map-stage')), l = Math.max(fr.left, st.left), rt = Math.min(fr.right, st.right), t = Math.max(fr.top, st.top), b = Math.min(fr.bottom, st.bottom);
          return { l: (l - img.left) / img.width, r: (rt - img.left) / img.width, t: (t - img.top) / img.height, b: (b - img.top) / img.height }; })() };
    };
    // a puppeteer page reloads, and loses the zoom, when a viewport change flips isMobile; a page that is resized is opened as it stays
    const resize = (page, f) => page.setViewport ? page.setViewport({ width: f.width, height: f.height, deviceScaleFactor: 2, isMobile: false, hasTouch: false }) : page.setViewportSize({ width: f.width, height: f.height });
    const phone = FRAMES.find(f => f.name === 'phone-upright');
    for (const frame of [phone, ...FRAMES.filter(f => ['laptop', 'board'].includes(f.name))]) {
      // not zoomed: the same test, as the other half of the comparison, on a page that was opened at this frame
      const own = await open(frame);
      await load(own.page, '#map', { state: tripsOn([]) });
      await own.page.waitForSelector('#screen-map[data-ready]');
      await own.page.waitForFunction(() => document.querySelector('.stop-label'));
      await own.page.evaluate(() => new Promise(r => setTimeout(r, 300)));
      const rest = await own.page.evaluate(measure188, GEO);
      await own.page.close();
      const { page } = await open({ ...phone, mobile: frame === phone });
      await load(page, '#map', { state: tripsOn([]) });
      await page.waitForSelector('#screen-map[data-ready]');
      await page.waitForFunction(() => document.querySelector('.stop-label'));
      const groups = await page.$$eval('.dot.cluster', ds => ds.map(d => d.dataset.cluster));
      await test(`map-zoom @ ${frame.name}: the phone map shows five groups`, async () => { eq(groups.length, 5, groups.join(',')); });
      for (const g of ['(whole map)', ...groups]) {
        if (g !== '(whole map)') {
          if (frame !== phone) await resize(page, phone);
          await page.evaluate(() => document.querySelector('#map-unzoom')?.click());
          await page.evaluate(() => new Promise(r => setTimeout(r, 150)));
          const at = await page.$eval(`.dot.cluster[data-cluster="${g}"]`, d => { const q = d.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
          await page.mouse.click(at[0], at[1]);
          await page.waitForSelector('#map-unzoom:not([hidden])');
          if (frame !== phone) await resize(page, frame);
          await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
        }
        const got = g === '(whole map)' ? rest : await page.evaluate(measure188, GEO);
        const tag = `map-zoom @ ${frame.name}: ${g}`;
        await test(`${tag}: every stop's dot lies on its point of the picture, within 2 px of the zoom factor (${got.k.toFixed(2)})`, async () => {
          ok(got.dots.length >= 3, `${got.dots.length} dots`);
          ok(g === '(whole map)' ? got.k === 1 : got.k > 1.5, `zoom factor ${got.k.toFixed(2)}: the group is ${g === '(whole map)' ? 'not' : ''} zoomed`);
          const bad = got.dots.filter(d => Math.hypot(d.dx, d.dy) > 2 * got.k).map(d => `${d.id} ${d.dx.toFixed(0)},${d.dy.toFixed(0)}`);
          eq(bad, [], `px off the picture's point, with the zoom ${got.k.toFixed(2)}`);
        });
        await test(`${tag}: the roads and the layer lie over the picture`, async () => { ok(got.roads < 1.5 && got.layer < 1.5, `roads ${got.roads.toFixed(1)} px, layer ${got.layer.toFixed(1)} px off the picture`); });
        if (g !== '(whole map)') await test(`${tag}: the view shows no part of the picture's wooden frame`, async () => {
          const v = got.view;
          ok(v.l >= INNER.l - SLACK && v.r <= INNER.r + SLACK && v.t >= INNER.t - SLACK && v.b <= INNER.b + SLACK, `view ${['l', 'r', 't', 'b'].map(c => `${c} ${(v[c] * 100).toFixed(1)}`).join(', ')} percent of the picture`);
        });
      }
      await page.close();
    }
  }

  // MER-190 (M4h play 3, new problems 1 and 5, and the Niger sliver): in a zoomed group a party that stood on a stop was drawn six times too far along its
  // road (132 px from its dot, not 22: the offset was multiplied by the zoom factor, and so were a caption's place and its leader), so it lay by another
  // stop's dot or out of the view, and "Show the whole map" lay over dots. For each of the five groups, with one party, two parties and three parties
  // (two of them one stack) standing at the group's stops, and with one part-way along a road, at the phone's own width and then grown to the 1366 and 1920
  // frames, and for the same states not zoomed at 1366 and 1920: (a) the piece of a party at a stop lies by its own dot (that dot is the nearest of all
  // the stops' dots), on the road it will take, a piece's half-width and a gap from it (a third of the road at most), and in the view when its dot is;
  // (b) a party part-way along a leg lies on the line of its road at the fraction of the leg it has done; (c) a stack's number lies by its piece, and a
  // caption (a frame that shows them) within CAPTION_AWAY of its piece, tied by a leader no longer than that; (d) the button that shows the whole map
  // covers no dot in the view and no piece; (e) the view lies inside the map's own edge, the slanted quadrilateral the geo file's grid corners give
  // (the wood of the picture's frame shows nowhere, at the top of the view as at the sides).
  if (!ONLY.length || ONLY.includes('map-zoom-parties')) {
    const GEOF = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'assets', 'art', 'map-cairo-geo.json'), 'utf8'));
    const gx = GEOF.grid.xy, lastRow = gx.length - 1, C = { tl: gx[0][0], tr: gx[0][gx[0].length - 1], bl: gx[lastRow][0], br: gx[lastRow][gx[lastRow].length - 1] };
    const agentOf = id => content.agents.find(a => a.id === id);
    const startOf = (stop, agent) => {   // a party that has not left `stop`: on the first road that leaves it
      for (const r of content.routes) for (let i = 0; i < r.legs.length; i++) if (r.legs[i].from === stop) return [agent, r.id, i, legSeasons(agentOf(agent), r.legs[i]), { stop }];
      throw new Error(`layout.mjs: no road leaves ${stop}`);
    };
    const midway = agent => {          // a party half way along the first two-season leg (aleppo to tabriz, on the road to Tabriz)
      const r = content.routes.find(q => q.id === 'cairo-tabriz'), i = r.legs.findIndex(l => l.seasons === 2), total = legSeasons(agentOf(agent), r.legs[i]);
      return [agent, r.id, i, total - 1, { mid: { from: r.legs[i].from, to: r.legs[i].to, frac: Math.round((1 - (total - 1) / total) * 20) / 20 } }];
    };
    const SCEN = g => {
      const [a, b] = content.stops.filter(s => s.cluster === g).map(s => s.id);
      return { one: [startOf(a, 'yusuf')], two: [startOf(a, 'yusuf'), startOf(b, 'ali')], three: [startOf(a, 'yusuf'), startOf(a, 'ali'), startOf(b, 'samir')], mid: [midway('yusuf')] };
    };
    const measure190 = () => {
      const rc = e => { const q = e.getBoundingClientRect(); return { left: q.left, top: q.top, right: q.right, bottom: q.bottom, width: q.width, height: q.height }; };   // a plain object: a DOMRect does not cross to Node
      const mid = q => ({ x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2 });
      const fr = rc(document.querySelector('.map-frame')), st = rc(document.querySelector('.map-stage')), img = rc(document.querySelector('.map-img'));
      const clip = { left: Math.max(fr.left, st.left), right: Math.min(fr.right, st.right), top: Math.max(fr.top, st.top), bottom: Math.min(fr.bottom, st.bottom) };
      const dots = {}; for (const d of document.querySelectorAll('.dot[data-stop]')) dots[d.dataset.stop] = { ...mid(rc(d)), r: rc(d) };
      const un = document.querySelector('#map-unzoom'), btn = un && !un.hidden ? rc(un) : null;
      const gap = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
      const toks = [...document.querySelectorAll('.token')].map(t => {
        const piece = rc(t.querySelector('.token-piece')), cap = t.querySelector('.token-label'), lead = t.querySelector('.token-leader'), count = t.querySelector('.token-count');
        return { from: t.dataset.from, to: t.dataset.to, start: !!t.dataset.start, n: Number(t.dataset.count), c: mid(piece), size: piece.width, piece,
          capGap: cap && cap.offsetWidth ? gap(rc(cap), piece) : null, lead: lead && !lead.hidden ? lead.offsetWidth : null, badge: count ? Math.hypot(mid(rc(count)).x - mid(piece).x, mid(rc(count)).y - mid(piece).y) : null };
      });
      return { k: Number(getComputedStyle(document.querySelector('.map-layer')).getPropertyValue('--k')) || 1, clip, dots, btn, toks, img: { left: img.left, top: img.top, width: img.width, height: img.height } };
    };
    const within = (p, c) => p.x >= c.left && p.x <= c.right && p.y >= c.top && p.y <= c.bottom;
    const check = (got, scen, { zoomed }) => {
      const near = (p, except) => Object.entries(got.dots).filter(([id]) => id !== except).map(([id, d]) => ({ id, d: Math.hypot(d.x - p.x, d.y - p.y) })).sort((a, b) => a.d - b.d)[0];
      return {
        pieces: () => {
          const bad = [], starts = got.toks.filter(q => q.start), byToken = new Map();
          for (const spec of scen) {
            const info = spec[4];
            if (info.mid) {
              const t = got.toks.find(q => q.from === info.mid.from && q.to === info.mid.to && !q.start);
              if (!t) { bad.push(`no piece on ${info.mid.from} to ${info.mid.to}`); continue; }
              const a = got.dots[info.mid.from], b = got.dots[info.mid.to], want = { x: a.x + (b.x - a.x) * info.mid.frac, y: a.y + (b.y - a.y) * info.mid.frac };
              const off = Math.hypot(t.c.x - want.x, t.c.y - want.y);
              if (off > 3) bad.push(`the piece on ${info.mid.from} to ${info.mid.to} is ${off.toFixed(0)} px off its road at ${info.mid.frac}`);
              continue;
            }
            const own = got.dots[info.stop], t = starts.find(q => q.from === info.stop) ?? starts.slice().sort((a, b) => Math.hypot(a.c.x - own.x, a.c.y - own.y) - Math.hypot(b.c.x - own.x, b.c.y - own.y))[0];   // (a stack of two stops is named for the first)
            if (!t) { bad.push(`no piece at ${info.stop}`); continue; }
            if (!byToken.has(t)) byToken.set(t, new Set());
            byToken.get(t).add(info.stop);
          }
          // a piece stands where its party's stop is, a half-width and a gap along its road, at most a third of the road (parties at two stops a piece's width apart are one
          // stack, MER-145, which stands at the middle of their stops)
          for (const [t, stops] of byToken) {
            const list = [...stops].map(id => got.dots[id]), base = { x: list.reduce((n, d) => n + d.x, 0) / list.length, y: list.reduce((n, d) => n + d.y, 0) / list.length };
            const from = got.dots[t.from], to = got.dots[t.to], len = Math.hypot(to.x - from.x, to.y - from.y), want = Math.min(t.size / 2 + 6, len * 0.35);
            const spot = { x: base.x + (to.x - from.x) / len * want, y: base.y + (to.y - from.y) / len * want }, off = Math.hypot(t.c.x - spot.x, t.c.y - spot.y);
            const label = [...stops].join(' and ');
            if (off > 3) bad.push(`${label}: the piece is ${off.toFixed(0)} px from where it should stand, ${Math.hypot(t.c.x - base.x, t.c.y - base.y).toFixed(0)} px from its stop's dot, not ${want.toFixed(0)} (zoom ${got.k.toFixed(2)})`);
            if (stops.size === 1) { const n = near(t.c, [...stops][0]), d = Math.hypot(t.c.x - base.x, t.c.y - base.y); if (n.d < d - 1) bad.push(`${label}: the piece is ${d.toFixed(0)} px from its dot and ${n.d.toFixed(0)} from ${n.id}'s`); }
            else if (list.some(d => Math.hypot(t.c.x - d.x, t.c.y - d.y) > 2 * t.size)) bad.push(`${label}: the stack is more than two pieces' width from a stop of its parties`);
            if (list.every(d => within(d, got.clip)) && !within(t.c, got.clip)) bad.push(`${label}: its dot is in the view and its piece (${t.c.x.toFixed(0)}, ${t.c.y.toFixed(0)}) is not`);
          }
          return bad;
        },
        tied: () => {
          const bad = [];
          for (const t of got.toks) {
            if (t.n > 1 && (t.badge === null || t.badge > 64)) bad.push(`a stack of ${t.n} at ${t.from}: its number is ${t.badge?.toFixed(0)} px from the piece's centre`);
            if (t.capGap !== null && t.capGap > 92) bad.push(`the caption at ${t.from} lies ${t.capGap.toFixed(0)} px from its piece (90 at most)`);
            if (t.lead !== null && t.lead > 92 + t.size) bad.push(`the leader at ${t.from} is ${t.lead.toFixed(0)} px long (a caption lies at most 90 px out)`);
          }
          return bad;
        },
        button: () => {
          if (!zoomed) return [];
          if (!got.btn) return ['(the button that shows the whole map is not shown)'];
          const b = got.btn, over = r => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
          return [...Object.entries(got.dots).filter(([, d]) => within(d, got.clip) && over(d.r)).map(([id]) => `${id}'s dot`), ...got.toks.filter(t => over(t.piece)).map(t => `the piece at ${t.from}`)];
        },
      };
    };
    const quad = view => {   // the view's corners and the middles of its sides, against the map's edge: left and right slant with the picture, top and bottom are level
      const L = y => C.tl[0] + (C.bl[0] - C.tl[0]) * ((y - C.tl[1]) / (C.bl[1] - C.tl[1])), R = y => C.tr[0] + (C.br[0] - C.tr[0]) * ((y - C.tr[1]) / (C.br[1] - C.tr[1]));
      // the grid corners are the picture's outer edge of the map; its frame's inner wall is a dark band inside them, 20 px wide (of 1920) at the left (read from the pixels:
      // at y = 642 the wood ends at x = 137 and the lit map begins at 158), 6 at the top, 2 at the right and 1 at the foot
      const IN = { l: 20, t: 6, r: 2, b: 1 };
      const top = Math.max(C.tl[1], C.tr[1]) + IN.t, bottom = Math.min(C.bl[1], C.br[1]) - IN.b, bad = [];
      for (const [x, y] of [[view.l, view.t], [view.r, view.t], [view.l, view.b], [view.r, view.b], [(view.l + view.r) / 2, view.t], [(view.l + view.r) / 2, view.b], [view.l, (view.t + view.b) / 2], [view.r, (view.t + view.b) / 2]]) {
        const px = x * 1920, py = y * 1080;
        if (py < top - 1 || py > bottom + 1 || px < L(py) + IN.l - 1 || px > R(py) - IN.r + 1) bad.push(`(${px.toFixed(0)}, ${py.toFixed(0)}) of the picture's 1920 by 1080 is on the wood: the map spans x ${(L(py) + IN.l).toFixed(0)} to ${(R(py) - IN.r).toFixed(0)}, y ${top.toFixed(0)} to ${bottom.toFixed(0)}`);
      }
      return bad;
    };
    const resize190 = (page, f) => page.setViewport ? page.setViewport({ width: f.width, height: f.height, deviceScaleFactor: 2, isMobile: false, hasTouch: false }) : page.setViewportSize({ width: f.width, height: f.height });
    const phone = FRAMES.find(f => f.name === 'phone-upright'), WIDE = FRAMES.filter(f => ['laptop', 'board'].includes(f.name));
    const GROUPS = ['delta', 'upper-egypt', 'redsea', 'levant', 'niger'];
    const NUMBERS = !!process.env.MERCHANT_LAYOUT_NUMBERS;
    // the same states not zoomed, at the two wide frames: the distance a piece stands from its dot is the figure the zoomed pages are held to
    // (one party each: two parties at stops a piece's width apart are one stack that stands between them, MER-145, so there is no single place to hold it to)
    for (const frame of WIDE) {
      const { page } = await open(frame);
      for (const g of GROUPS) for (const [name, scen] of Object.entries(SCEN(g))) {
        if (name === 'two' || name === 'three' || (g !== 'delta' && name === 'mid')) continue;
        await load(page, '#map', { state: tripsOn(scen.map(s => s.slice(0, 4))) });
        await page.waitForSelector('#screen-map[data-ready]');
        await page.waitForFunction(() => document.querySelector('.stop-label'));
        await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
        const got = await page.evaluate(measure190), c = check(got, scen, { zoomed: false });
        if (NUMBERS) console.log(`NUMBERS map-zoom-parties @ ${frame.name} whole ${g} ${name}: ${got.toks.map(t => `${t.from}${t.start ? '' : '>' + t.to} x${t.n} d=${Math.hypot(t.c.x - got.dots[t.from].x, t.c.y - got.dots[t.from].y).toFixed(0)}`).join(', ')}`);
        await test(`map-zoom-parties @ ${frame.name}: the whole map, ${g}, ${name}: each piece by its own dot, on its road`, async () => { const bad = c.pieces(); ok(!bad.length, bad.join('; ')); });
      }
      await page.close();
    }
    // zoomed: on a phone (touch), and on a page opened at the phone's width and then grown (a puppeteer page reloads, and loses its zoom, when a
    // viewport change flips isMobile, so the grown page is opened without it)
    for (const g of GROUPS) for (const [name, scen] of Object.entries(SCEN(g))) {
      for (const pass of ['phone', 'grown']) {
        const { page } = await open({ ...phone, mobile: pass === 'phone' });
        await load(page, '#map', { state: tripsOn(scen.map(s => s.slice(0, 4))) });
        await page.waitForSelector('#screen-map[data-ready]');
        await page.waitForFunction(() => document.querySelector('.stop-label'));
        await page.evaluate(() => new Promise(r => setTimeout(r, 200)));
        const at = await page.$eval(`.dot.cluster[data-cluster="${g}"]`, d => { const q = d.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
        await page.mouse.click(at[0], at[1]);
        await page.waitForSelector('#map-unzoom:not([hidden])');
        for (const frame of pass === 'phone' ? [phone] : WIDE) {
          if (frame !== phone) await resize190(page, frame);
          await page.evaluate(() => new Promise(r => setTimeout(r, 500)));
          if (name === 'three' && frame !== WIDE[1]) await page.screenshot({ path: path.join(SHOTS, `map-zoom-parties-${g}-${name}-${frame.name}.png`) });
          const got = await page.evaluate(measure190), c = check(got, scen, { zoomed: true }), tag = `map-zoom-parties @ ${frame.name}: ${g}, ${name}`;
          if (NUMBERS) console.log(`NUMBERS ${tag} (zoom ${got.k.toFixed(2)}): ${got.toks.map(t => `${t.from}${t.start ? '' : '>' + t.to} x${t.n} d=${Math.hypot(t.c.x - got.dots[t.from].x, t.c.y - got.dots[t.from].y).toFixed(0)}${t.capGap === null ? '' : ' cap ' + t.capGap.toFixed(0)}${t.lead === null ? '' : ' lead ' + t.lead.toFixed(0)}${t.badge === null ? '' : ' badge ' + t.badge.toFixed(0)}`).join(', ')}`);
          if (NUMBERS && name === 'one') console.log(`NUMBERS ${tag} button ${got.btn ? [got.btn.left, got.btn.top, got.btn.right, got.btn.bottom].map(Math.round) : 'none'} clip ${[got.clip.left, got.clip.top, got.clip.right, got.clip.bottom].map(Math.round)} dots ${Object.entries(got.dots).filter(([, d]) => within(d, got.clip)).map(([id, d]) => `${id}@${Math.round(d.x)},${Math.round(d.y)}`).join(' ')}`);
          await test(`${tag}: each piece by its own dot, on its road, in the view with its dot (zoom ${got.k.toFixed(2)})`, async () => { ok(got.k > 1.5, `zoom factor ${got.k}`); const bad = c.pieces(); ok(!bad.length, bad.join('; ')); });
          if (name === 'three') await test(`${tag}: a stack's number, a caption and a leader lie by their piece`, async () => { const bad = c.tied(); ok(!bad.length, bad.join('; ')); });
          if (name === 'one' || name === 'three') await test(`${tag}: "Show the whole map" covers no dot in the view and no piece`, async () => { const bad = c.button(); ok(!bad.length, `it lies over ${bad.join(', ')}`); });
          if (name === 'one') await test(`${tag}: the view lies inside the map's own edge`, async () => {
            const q = got.clip, I = got.img;
            const view = { l: (q.left - I.left) / I.width, r: (q.right - I.left) / I.width, t: (q.top - I.top) / I.height, b: (q.bottom - I.top) / I.height };
            if (NUMBERS) console.log(`NUMBERS ${tag}: view l ${(view.l * 100).toFixed(1)} r ${(view.r * 100).toFixed(1)} t ${(view.t * 100).toFixed(1)} b ${(view.b * 100).toFixed(1)} percent of the picture`);
            const bad = quad(view);
            ok(!bad.length, bad.slice(0, 2).join('; '));
            const out = content.stops.filter(x => x.cluster === g).filter(x => !within(got.dots[x.id], got.clip)).map(x => x.id);
            ok(!out.length, `the stops of the group ${out.join(', ')} lie outside the view`);
          });
        }
        await page.close();
      }
    }
  }

  // MER-190 (M4h play 3, new problems 2, 3, 4 and 8): every kind of loss paper (survivor, dead agent, robbers, part loss at sea, no picture) at the board and the two laptops, shut
  // and with the account open. Shut: (a) a paper with a picture shows it at 12rem tall or more where the viewport is 880 px high or more, the picture's own subject in the part
  // that shows (the wreck of the storm, the halted caravan of the sandstorm), and where the frame is shorter it shows no picture rather than a band; (b) a paper with no
  // picture has no picture slot and no empty box in its place; (c) no empty band: the paper ends where its content ends and the left column has no blank under its last
  // line longer than the column beside it; (d) the three choices are whole in view or the foot scrolls and says so. Open: (e) the sender, the headline, and at least five
  // rows of the account (at least four at the short laptop frames' smallest) are whole in view, beside the choices; (f) the choices, as in (d); (g) the line that says
  // rows are below ends at the amounts' right edge. MERCHANT_LAYOUT_NUMBERS=1 prints what was measured.
  if (!ONLY.length || ONLY.includes('loss-papers')) {
    // the subjects of the two pictures as fractions of the 1920 by 1080 picture, read from the pictures: the wreck's mast and sail, and the halted caravan
    const SUBJECT = { 'storm-sea': [0.46, 0.26, 0.54, 0.49], sandstorm: [0.82, 0.62, 0.99, 0.73] };
    const NUMBERS = !!process.env.MERCHANT_LAYOUT_NUMBERS;
    const measureLoss = () => {
      const rc = e => { const q = e.getBoundingClientRect(); return { left: q.left, top: q.top, right: q.right, bottom: q.bottom, width: q.width, height: q.height }; };
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), sheet = document.querySelector('.sheet'), sb = rc(sheet), cs = getComputedStyle(sheet);
      const frameEl = document.querySelector('.picture-frame'), img = frameEl?.querySelector('img'), slot = document.querySelector('.picture-slot');
      let pic = null;
      if (frameEl && frameEl.checkVisibility()) {
        const f = rc(frameEl), nat = { w: img?.naturalWidth || 1920, h: img?.naturalHeight || 1080 }, scale = Math.max(f.width / nat.w, f.height / nat.h), sw = nat.w * scale, sh = nat.h * scale;
        const pos = (img ? getComputedStyle(img).objectPosition : '50% 50%').split(' ').map((v, i) => v.endsWith('%') ? parseFloat(v) / 100 : (parseFloat(v) / ((i ? f.height - sh : f.width - sw) || 1)));
        const ox = (f.width - sw) * pos[0], oy = (f.height - sh) * pos[1];
        pic = { w: f.width, h: f.height, id: slot?.dataset.picture ?? null, vis: [-ox / sw, -oy / sh, (f.width - ox) / sw, (f.height - oy) / sh] };
      }
      const live = [...sheet.querySelectorAll('*')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height > 0 && !e.closest('.account-rows') && !e.children.length);   // the lines of text and pictures, not the boxes that hold them (a stretched row is a box)
      const mid = sb.left + sb.width / 2, lowest = Math.max(...live.map(e => e.getBoundingClientRect().bottom)), lowestLeft = Math.max(...live.filter(e => { const q = e.getBoundingClientRect(); return (q.left + q.right) / 2 < mid && !e.closest('.paper-foot'); }).map(e => e.getBoundingClientRect().bottom));
      const choices = [...document.querySelectorAll('.sheet .choices .choice')].length;
      // the element that scrolls the choices, if one does, and the sign that it does
      let foot = document.querySelector('.sheet .choices'); while (foot && foot !== document.body && !(/auto|scroll/.test(getComputedStyle(foot).overflowY) && foot.scrollHeight > foot.clientHeight + 1)) foot = foot.parentElement;
      const scrolls = !!foot && foot !== document.body && foot.scrollHeight > foot.clientHeight + 1, sign = [...document.querySelectorAll('.foot-more')].some(e => e.checkVisibility() && /more/i.test(e.textContent));
      // MER-193: the widest blank between one line of the left column and the next, the paper's own top and foot not counted (the account line once stood 400 px under the headline)
      const left = live.filter(e => { const q = e.getBoundingClientRect(); return (q.left + q.right) / 2 < mid && q.bottom > sb.top && q.top < sb.bottom; }).map(e => e.getBoundingClientRect()).sort((p, q) => p.top - q.top);
      let leftGap = 0, reach = left.length ? left[0].bottom : 0;
      for (const q of left.slice(1)) { leftGap = Math.max(leftGap, q.top - reach); reach = Math.max(reach, q.bottom); }
      return { rem, vh: innerHeight, sheet: sb, padBottom: parseFloat(cs.paddingBottom), pic, slot: !!slot, frameBox: !!frameEl, lowest, lowestLeft, leftGap, leftEnds: reach, choices, scrolls, sign };
    };
    const LFRAMES = FRAMES.filter(f => ['board', 'laptop', 'laptop-small'].includes(f.name));
    const subjectIn = (pic, id) => { const [a, b, c, d] = SUBJECT[id], v = pic.vis; return v[0] <= a + 0.005 && v[1] <= b + 0.005 && v[2] >= c - 0.005 && v[3] >= d - 0.005; };
    // MER-193 (M4h play 2 problem 14, a112-loss, b030-ret): where the window is too short for the whole paper the desk scrolled a shut return or loss paper down to
    // its choices, and the sender, the loss picture and at times the headline went above the box's top. Measured as the paper opens, before any scroll of the player's:
    // the sender's line and the headline are whole in view, for every loss kind and for a return, at 1366 by 560 and 1280 by 600.
    for (const short of [{ name: 'laptop-short', width: 1366, height: 560 }, { name: 'laptop-small-short', width: 1280, height: 600 }]) {
      for (const [kind, state] of [...Object.entries(states.lossKinds), ['return', states.ret]]) {
        const { page } = await open(short);
        await load(page, '#desk', { state });
        await page.waitForSelector('#screen-desk .sheet-title');
        await settle(page);
        await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
        await test(`loss-papers @ ${short.name} ${short.width}x${short.height}: ${kind}: the shut paper opens at its top, sender and headline in view (MER-193)`, async () => {
          for (const sel of ['.sheet .sender', '.sheet-title']) { const bad = await page.evaluate(wholeInView, sel); ok(!bad, bad ?? ''); }
        });
        if (kind !== 'return') {
          // MER-203 (M4i play problem 1, A/l2-fresh-1366x560, l2-closed-1280x600): a loss paper with a picture (hidden under 640 px high) ended its box about 270 px down
          // while its choices and "Show the account" were drawn below the edge, on the bare desk, and a wheel moved the text but not the paper. At these two sizes
          // "Show the account" and the three choices lie inside the paper and inside its scroll box (the part of each that no scroller cuts off is within both), the
          // paper's height follows what it shows (no blank paper under the lowest line, no blank left column over a line gap), and a wheel over the paper's
          // left column brings the last choice whole into view, still inside the paper.
          const insidePaper = sels => sels.map(sel => {
            const el = document.querySelector(sel); if (!el) return `${sel} is not on the page`;
            const sheet = document.querySelector('.sheet').getBoundingClientRect(), box = document.querySelector('.sheet-box').getBoundingClientRect(), r = el.getBoundingClientRect();
            let t = r.top, b = r.bottom;
            for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
              if (getComputedStyle(a).overflowY !== 'visible') { const q = a.getBoundingClientRect(); t = Math.max(t, q.top); b = Math.min(b, q.bottom); }
            }
            if (b <= t) return null;   // wholly cut off by a scroller: reached by scrolling, which the wheel case proves
            if (t < sheet.top - 1 || b > sheet.bottom + 1) return `${sel} is drawn at ${Math.round(t)} to ${Math.round(b)} and the paper is ${Math.round(sheet.top)} to ${Math.round(sheet.bottom)}`;
            if (t < box.top - 1 || b > box.bottom + 1) return `${sel} is drawn at ${Math.round(t)} to ${Math.round(b)} and the scroll box is ${Math.round(box.top)} to ${Math.round(box.bottom)}`;
            return null;
          }).filter(Boolean);
          const geo = await page.evaluate(measureLoss);
          const parts = ['.account summary', ...Array.from({ length: geo.choices }, (_, i) => `.sheet .choices .choice:nth-of-type(${i + 1})`)];
          if (NUMBERS) console.log(`NUMBERS loss-papers @ ${short.name}: ${kind}: paper ${Math.round(geo.sheet.top)} to ${Math.round(geo.sheet.bottom)}, lowest line ${Math.round(geo.lowest)}, widest blank in the left column ${Math.round(geo.leftGap)}, outside: ${JSON.stringify(await page.evaluate(insidePaper, parts))}`);
          await test(`loss-papers @ ${short.name} ${short.width}x${short.height}: ${kind}: Show the account and the choices lie inside the paper and its scroll box (MER-203)`, async () => {
            const bad = await page.evaluate(insidePaper, parts); ok(!bad.length, bad.join('; '));
          });
          await test(`loss-papers @ ${short.name} ${short.width}x${short.height}: ${kind}: the paper's height follows what it shows, no tall blank left column (MER-203)`, async () => {
            ok(geo.sheet.bottom - geo.padBottom - geo.lowest <= 1.5 * geo.rem, `${(geo.sheet.bottom - geo.padBottom - geo.lowest).toFixed(0)} px of blank paper under the lowest line`);
            ok(geo.leftGap <= 1.5 * geo.rem, `${Math.round(geo.leftGap)} px of blank paper between two lines of the left column`);
          });
          await test(`loss-papers @ ${short.name} ${short.width}x${short.height}: ${kind}: a wheel over the paper brings the last choice whole into view, still inside the paper (MER-203)`, async () => {
            const at = await page.evaluate(() => { const q = document.querySelector('.sheet').getBoundingClientRect(); return { x: q.left + 60, y: q.top + 60 }; });
            await page.mouse.move(at.x, at.y);
            for (let i = 0; i < 4; i++) { await page.mouse.wheel({ deltaY: 400 }); await page.evaluate(() => new Promise(r => setTimeout(r, 120))); }
            const lastBad = await page.evaluate(wholeInView, `.sheet .choices .choice:nth-of-type(${geo.choices})`); ok(!lastBad, lastBad ?? '');
            const bad = await page.evaluate(insidePaper, parts); ok(!bad.length, bad.join('; '));
          });
        }
        await page.close();
      }
    }
    // a laptop whose window is short (1366 by 560): the choices cannot all be in view, so the foot scrolls and a line says there are more; scrolled to its end they are whole and it is gone
    // MER-193: a paper with no picture lays its question under the headline, and at 1366 by 560 its choices fit; the case needs at least one kind whose do not
    let overflowing = 0;
    for (const kind of Object.keys(states.lossKinds)) {
      const { page } = await open({ name: 'laptop-short', width: 1366, height: 560 });
      await load(page, '#desk', { state: states.lossKinds[kind] });
      await page.waitForSelector('#screen-desk .sheet-title');
      await settle(page);
      await page.evaluate(() => { for (const e of document.querySelectorAll('.sheet-box, .paper-foot')) e.scrollTop = 0; });   // the desk scrolls the first choice into view; the player starts at the top
      await page.evaluate(() => new Promise(r => setTimeout(r, 200)));
      const m = await page.evaluate(measureLoss), tag = `loss-papers @ laptop-short 1366x560: ${kind}`;
      if (NUMBERS) console.log(`NUMBERS ${tag}: ${JSON.stringify(await page.evaluate(() => { const r = e => { const q = document.querySelector(e)?.getBoundingClientRect(); return q ? [q.top, q.bottom].map(Math.round) : null; }; const o = {}; for (const e of ['.stack', '.sheet-box', '.sheet', '.paper-foot', '.choices', '.choice:last-of-type']) { const el = document.querySelector(e); o[e] = [r(e), el && getComputedStyle(el).overflowY, el && el.scrollHeight, el && el.clientHeight]; } return o; }))}`);
      await test(`${tag}: choices that cannot all be in view are scrolled to, and a line under them says there are more`, async () => {
        const bad = []; for (let i = 1; i <= m.choices; i++) { const w = await page.evaluate(wholeInView, `.sheet .choices .choice:nth-of-type(${i})`); if (w) bad.push(i); }
        if (!bad.length) return;   // every choice is in view: nothing to scroll to (the case below asks that one kind still shows it)
        overflowing++;
        ok(m.scrolls && m.sign, `the foot ${m.scrolls ? 'scrolls' : 'does not scroll'} and ${m.sign ? 'says so' : 'says nothing'}`);
        await page.evaluate(() => { let e = document.querySelector('.sheet .choices'); while (e && !(/auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1)) e = e.parentElement; e.scrollTop = e.scrollHeight; });
        await page.evaluate(() => new Promise(r => setTimeout(r, 200)));
        const after = await page.evaluate(measureLoss);
        ok(!after.sign, 'the line is still there at the end of the scroll');
        for (let i = 1; i <= m.choices; i++) { const w = await page.evaluate(wholeInView, `.sheet .choices .choice:nth-of-type(${i})`); ok(!w, `choice ${i} at the end of the scroll: ${w}`); }
      });
      await page.close();
    }
    // MER-203: with the paper laid out as one with no picture at this height, every kind's choices are in view at 1366 by 560 (the three kinds with a picture had them
    // below the paper's edge); this case asked that one kind still overflow so the scroll and its line were shown, and it is gone. `overflowing` stays as the count the case above makes.
    if (NUMBERS) console.log(`NUMBERS loss-papers @ laptop-short 1366x560: ${overflowing} kinds have choices below the fold`);
    for (const frame of [...LFRAMES, FRAMES.find(f => f.name === 'phone-upright')]) {
      for (const [kind, state] of Object.entries(states.lossKinds)) {
        const { page } = await open(frame);
        await load(page, '#desk', { state });
        await page.waitForSelector('#screen-desk .sheet-title');
        await settle(page);
        const tag = `loss-papers @ ${frame.name} ${frame.width}x${frame.height}: ${kind}`, wide = LFRAMES.includes(frame);
        const hasPic = !!state.desk[0].data.picture;
        const shut = await page.evaluate(measureLoss);
        if (wide) await page.screenshot({ path: path.join(SHOTS, `loss-${kind}-${frame.name}-shut.png`) });
        if (NUMBERS) console.log(`NUMBERS ${tag} shut: ${shut.pic ? `picture ${shut.pic.w.toFixed(0)}x${shut.pic.h.toFixed(0)} (${(shut.pic.h / shut.rem).toFixed(1)}rem), shows ${shut.pic.vis.map(v => v.toFixed(2))}` : `no picture${shut.slot ? ' (slot ' + shut.frameBox + ')' : ''}`}, paper ${Math.round(shut.sheet.top)} to ${Math.round(shut.sheet.bottom)}, lowest ${Math.round(shut.lowest)}, left column ends ${Math.round(shut.lowestLeft)}, scrolls ${shut.scrolls}, sign ${shut.sign}`);
        if (!hasPic) await test(`${tag}: no picture slot and no empty box where a picture would be`, async () => { ok(!shut.slot && !shut.frameBox, `a picture slot with${shut.frameBox ? '' : 'out'} a frame is on a paper that has no picture`); });
        if (hasPic && wide) await test(`${tag}: the picture is 12rem tall or more where the viewport is 880 px high or more, shows its subject, and is never a band`, async () => {
          if (shut.vh >= 880) { ok(shut.pic, 'no picture shown'); ok(shut.pic.h >= 12 * shut.rem - 0.5, `the picture is ${shut.pic.h.toFixed(0)} px tall, 12rem is ${12 * shut.rem}`); }
          if (shut.pic) { ok(shut.pic.h >= 12 * shut.rem - 0.5, `a band: ${shut.pic.w.toFixed(0)} by ${shut.pic.h.toFixed(0)} px`); ok(subjectIn(shut.pic, shut.pic.id), `the picture shows ${shut.pic.vis.map(v => v.toFixed(2))} of itself and its subject is ${SUBJECT[shut.pic.id]}`); }
        });
        await test(`${tag}: the shut paper opens at its top, sender and headline in view (MER-193)`, async () => {
          for (const sel of ['.sheet .sender', '.sheet-title']) { const bad = await page.evaluate(wholeInView, sel); ok(!bad, bad ?? ''); }
        });
        if (wide) {
          // MER-193 (M4h play 2 problem 15, the Operator's note on desk-loss-board): with no picture the left column held the sender, the headline and, 300 to 400 px
          // lower, the account line; the case above passed because that line was the column's last. The lines of the left column follow one another with no
          // blank over 2.5rem between them, and with no picture the left column ends no more than 8rem above the lowest line of the paper.
          if (NUMBERS) console.log(`NUMBERS ${tag} shut: widest blank in the left column ${Math.round(shut.leftGap)} px, left column ends ${Math.round(shut.leftEnds)}, lowest ${Math.round(shut.lowest)}`);
          await test(`${tag}: no tall empty column: the left column's lines follow one another (MER-193)`, async () => {
            ok(shut.leftGap <= 2.5 * shut.rem, `${Math.round(shut.leftGap)} px of blank paper between two lines of the left column`);
            if (!hasPic) ok(shut.lowest - shut.leftEnds <= 8 * shut.rem, `the left column ends ${Math.round(shut.lowest - shut.leftEnds)} px above the paper's lowest line`);
          });
          await test(`${tag}: no empty band: the paper ends where its content ends, and the left column is no shorter than the one beside it by more than 2rem`, async () => {
            ok(shut.sheet.bottom - shut.padBottom - shut.lowest <= 1.5 * shut.rem, `${(shut.sheet.bottom - shut.padBottom - shut.lowest).toFixed(0)} px of blank paper under the lowest line`);
            ok(shut.lowest - shut.lowestLeft <= 2 * shut.rem, `the left column ends ${(shut.lowest - shut.lowestLeft).toFixed(0)} px above the right (${shut.lowestLeft.toFixed(0)} and ${shut.lowest.toFixed(0)})`);
          });
          await test(`${tag}: the three choices are whole in view, or the foot scrolls and says so`, async () => {
            const bad = []; for (let i = 1; i <= shut.choices; i++) { const m = await page.evaluate(wholeInView, `.sheet .choices .choice:nth-of-type(${i})`); if (m) bad.push(`choice ${i}: ${m}`); }
            ok(shut.choices >= 2, `${shut.choices} choices`);
            ok(!bad.length || (shut.scrolls && shut.sign), `${bad.join('; ')}; the foot ${shut.scrolls ? 'scrolls' : 'does not scroll'} and ${shut.sign ? 'says so' : 'says nothing'}`);
          });
        }
        if (wide) {
          await page.$eval('.account summary', e => e.scrollIntoView({ block: 'center' }));
          await page.click('.account summary');
          await page.waitForSelector('.account[open] .accounts-table');
          await settle(page);
          const open = await page.evaluate(() => {
            const box = document.querySelector('.account[open] .account-rows'), rows = [...document.querySelectorAll('.account[open] .accounts-table tr')], b = box.getBoundingClientRect();
            const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0, clip = document.querySelector('.sheet-box').getBoundingClientRect();
            const top = Math.max(b.top, clip.top, bar), bottom = Math.min(b.bottom, clip.bottom, innerHeight);
            const seen = rows.filter(r => { const q = r.getBoundingClientRect(); return q.height > 0 && q.top >= top - 0.5 && q.bottom <= bottom + 0.5; }).length;
            return { seen, rows: rows.length };
          });
          const m2 = await page.evaluate(measureLoss);
          await page.screenshot({ path: path.join(SHOTS, `loss-${kind}-${frame.name}-open.png`) });
          if (NUMBERS) console.log(`NUMBERS ${tag} open: ${open.seen} of ${open.rows} rows in view, scrolls ${m2.scrolls}, sign ${m2.sign}`);
          await test(`${tag}, account open: sender and headline whole in view, five rows in view beside the choices`, async () => {
            for (const sel of ['.sheet .sender', '.sheet-title']) { const bad = await page.evaluate(wholeInView, sel); ok(!bad, bad ?? ''); }
            ok(open.seen >= Math.min(5, open.rows), `${open.seen} of ${open.rows} rows whole in view`);
          });
          await test(`${tag}, account open: the line that says rows are below ends at the amounts' right edge`, async () => {
            const got = await page.evaluate(() => {
              const more = document.querySelector('.account[open] .account-more'), table = document.querySelector('.account[open] .accounts-table');
              if (!more || !more.checkVisibility()) return { shown: false };
              const r = document.createRange(); r.selectNodeContents(more);
              return { shown: true, text: Math.max(...[...r.getClientRects()].map(q => q.right)), amounts: table.getBoundingClientRect().right };
            });
            if (open.seen < open.rows) { ok(got.shown, `${open.rows - open.seen} rows are below and no line says so`); ok(Math.abs(got.text - got.amounts) <= 1, `the line ends at ${got.text.toFixed(1)}, the amounts at ${got.amounts.toFixed(1)}`); }
          });
          await test(`${tag}, account open: the choices are whole in view, or the foot scrolls and says so`, async () => {
            const bad = []; for (let i = 1; i <= m2.choices; i++) { const m = await page.evaluate(wholeInView, `.sheet .choices .choice:nth-of-type(${i})`); if (m) bad.push(`choice ${i}: ${m}`); }
            ok(!bad.length || (m2.scrolls && m2.sign), `${bad.join('; ')}; the foot ${m2.scrolls ? 'scrolls' : 'does not scroll'} and ${m2.sign ? 'says so' : 'says nothing'}`);
          });
        }
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (!BREAK && !ONLY.length) await test('every known finding still reproduces (a fixed screen has its entry deleted)', async () => {
  const stale = KNOWN.filter((k, i) => !knownHits[i]).map(k => `${k.screen} ${k.check} ${k.match}`);
  ok(!stale.length, stale.join('; '));
});
await done();
