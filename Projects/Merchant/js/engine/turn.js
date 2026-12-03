// The season (ARCHITECTURE 4.1). Public functions take a state and the content and
// return a new state; they work on a structuredClone and never touch their input.
//
// Order of a season, called through `steps` so a test can watch it and a later unit
// can replace a stub:
//   open:  returns, letters, news, events, drawCards
//   close: move, risk, tolls, drift, fireDue, advance, (jump), end, then open
// Expeditions and the jump are routes.js, letters from the road letters.js, markets market.js.
import { playedSeasons, seasonIndex, seasonName, year, actOf, actPosition, isLastSeason } from './calendar.js';
import { holds, describeTrips, tripLeaf, roadLists, isFar, holdsThere, thereStops, changesTrip, tripOf } from './conditions.js';
import { apply, applyAll, check } from './effects.js';
import { find, addPaper, deskFull, cityOf, MAX_PAPERS } from './state.js';
import { weighted } from './rng.js';
import * as market from './market.js';
import * as routes from './routes.js';
import * as letters from './letters.js';
import * as agents from './agents.js';
import { score } from './score.js';
import * as W from './worth.js';

export { MAX_PAPERS };
export const RECENT = 6; // a card is not drawn again within this many seasons
/** Pool cards a season may draw while the house has a trip out or home (DESIGN 2.1 rule 1). */
export const POOL_WITH_TRIP = 2;

/** A step whose move of worth gets a line of its own when nothing it wrote says it (MER-148, M4f play problem 8): a move of 10 dinars or more is never left to
    the season's figure alone. */
const said = (cause, text, fn) => (s, content, ...rest) => {
  let w0;
  try { w0 = W.worthOf(s, content); } catch { return fn(s, content, ...rest); }   // content with no city: the step says so in its own words
  const n0 = s.log.length;
  const out = fn(s, content, ...rest);
  W.rest(s, content, cause, w0, n0, text);
  return out;
};
const signed = W.signed;

export const steps = {
  // opening a season
  agents: said('wages', c => `Wages and new hires moved the house's worth: ${signed(c)}.`, (s, content) => { agents.opening(s, content); }),
  settle(s) { agents.settle(s); },
  returns(s, content) { routes.returns(s, content); },
  letters: said('letter', c => `The letters that came this season moved the house's worth: ${signed(c)}.`, (s, content) => { letters.letters(s, content); }),
  news(s, content) {
    // city.json's priceNews (default true) turns price letters off for a city
    if (content.city?.priceNews === false) return;
    market.news(s, content);
  },
  events(s, content) {
    const idx = seasonIndex(s, content);
    const w0 = W.worthOf(s, content), n0 = s.log.length;
    const was = W.holdings(s, content);   // a price event moves what the goods held are worth: the move is a line in the log (MER-146)
    for (const ev of content.events ?? []) {
      // an event with `between` belongs to the gap between acts: the jump fires it, never its season
      if (ev.at !== idx || s.seen[`event:${ev.id}`] || (ev.between && s.length === 'acts')) continue;
      s.seen[`event:${ev.id}`] = 1;
      applyAll(s, content, ev.do);
      const shown = !ev.notice || addPaper(s, { kind: 'notice', ref: ev.id });
      // A notice with no room on a full desk is not shown; the event's effects stand (MER-07).
      s.log.push({ at: idx, kind: 'event', ref: ev.id, ...(shown ? {} : { dropped: 'notice' }) });
    }
    for (const l of W.priceLines(s, content, was)) s.log.push({ at: idx, kind: 'worth', cause: 'prices', part: l.part, change: l.change, text: `${l.text}.` });
    W.rest(s, content, 'event', w0, n0, c => `What happened this season moved the house's worth: ${signed(c)}.`);
  },
  drawCards(s, content) { drawCards(s, content); },
  // closing a season
  move: said('trade', c => `The parties on the road moved the house's worth: ${signed(c)}.`, (s, content) => { routes.move(s, content); }),
  risk: said('loss', c => `What the road took this season moved the house's worth: ${signed(c)}.`, (s, content) => { routes.risk(s, content); }),
  tolls: said('trade', c => `Tolls and waiting on the road moved the house's worth: ${signed(c)}.`, (s, content) => { routes.tolls(s, content); }),
  drift(s, content) {
    // the home market moves as the season closes (the goods held are worth what selling them fetches, and that is what the market says): the move is a line in
    // the season it closes, "The goods in the warehouse rose in price: +81" (MER-146, M4e play problem 7; MER-148 reads the market, not the last news)
    const was = W.holdings(s, content), at = seasonIndex(s, content);
    market.drift(s, content);
    for (const l of W.priceLines(s, content, was)) s.log.push({ at, kind: 'worth', cause: 'prices', part: l.part, change: l.change, text: `${l.text}.` });
  },
  fireDue: said('later', c => `Effects of earlier answers came due and moved the house's worth: ${signed(c)}.`, (s, content) => { fireDue(s, content); }),
  advance(s, content) {
    const moved = s.t + 1 < playedSeasons(content.calendar, s.length).length;
    if (moved) s.t += 1;
    return moved;
  },
  jump(s, content) { routes.jump(s, content); },
  end(s, content, moved) { if (!moved) s.phase = 'recall'; },
};

const clone = s => structuredClone(s);

function cardsOnDesk(s) { return s.desk.filter(p => p.kind === 'card'); }

function cardTarget(s, content) {
  const city = cityOf(content, 'drawing cards');
  if (s.t === 1 && city.secondSeason?.cards !== undefined) return city.secondSeason.cards;
  const { i, of } = actPosition(s, content);
  return s.expeditions.length >= 3 || i + 1 > of / 2 ? 3 : 2;
}

/** The agents a card can dismiss (a choice whose `now` has a `dismiss`), and the agent a card's trip leaf binds it to. */
const dismisses = c => new Set((c.choices ?? []).flatMap(ch => (ch.now ?? []).filter(e => e && typeof e === 'object' && 'dismiss' in e).map(e => e.dismiss)));
const boundTo = c => tripLeaf(c.when)?.agent ?? null;
/** Two cards on one desk that cannot both be answered: one dismisses the agent whose trip the other tells of, so whichever is answered
    second has every choice refused ("is not free to be sent out") and the season cannot end. The draw never deals the pair. */
const clash = (a, b) => (boundTo(a) !== null && dismisses(b).has(boundTo(a))) || (boundTo(b) !== null && dismisses(a).has(boundTo(b)));

/** A trip is live this season: an expedition is on the road, or a return or loss paper is on the desk. */
const tripLive = s => s.expeditions.length > 0 || s.desk.some(p => p.kind === 'return' || p.kind === 'lost');

/** The date leaves of a `when` (`year`, `season`) at season `idx`; every other leaf counts as true, so a card is never read as closed
    because of the house's money or notebook. */
function datesHold(when, idx, content) {
  if (!when || typeof when !== 'object') return true;
  if (when.all) return when.all.every(x => datesHold(x, idx, content));
  if (when.any) return when.any.some(x => datesHold(x, idx, content));
  if (when.year) { const y = year(content.calendar, idx); return y >= when.year[0] && y <= when.year[1]; }
  if (when.season) return when.season.includes(seasonName(idx));
  return true;
}
/** A card's dates end with this season: its dates hold now, name a year or a season, and hold in no later season of the game
    (MER-128). A card dated to one season (a king passing through in summer 1324) is dealt in that season or never. */
function datesClose(c, idx, s, content) {
  const dated = JSON.stringify(c.when ?? {});
  if (!/"(year|season)"/.test(dated) || !datesHold(c.when, idx, content)) return false;
  const later = playedSeasons(content.calendar, s.length).filter(i => i > idx);
  return later.length > 0 && !later.some(i => datesHold(c.when, i, content));
}

/** Draws the season's cards (DESIGN 2.1). The papers of the house's own trips are already on the desk (returns, losses,
    letters). From the pool: a card that tells of a trip (a `trip` leaf) is drawn before any other; at most POOL_WITH_TRIP pool
    cards while a trip is live; at most one `favour` card on the desk, a follow-up's included; no two pool cards of one
    kind; no card beside one that it clashes with (above); and no card with no choice open now (`anyOpen`). A draw that no card fits is not spent: the desk holds fewer cards.
    One more slot is dealt first to a card whose dates end this season (`datesClose`, MER-128): it fits the same rules, and the season's own target is unchanged, so the card cannot lose its only season to the other cards. */
function drawCards(s, content) {
  const idx = seasonIndex(s, content);
  const city = cityOf(content, 'drawing cards');
  const put = (ref, more = {}) => {
    if (!addPaper(s, { kind: 'card', ref, ...more })) return false;
    s.seen[ref] = (s.seen[ref] ?? 0) + 1;
    return true;
  };

  if (s.t === 0) {
    const opening = city.opening?.[s.house] ?? [];
    if (deskFull(s, opening.length)) throw new Error(`opening for "${s.house}" is more than ${MAX_PAPERS} papers`);
    for (const id of opening) { find(content.cards, id, 'card'); put(id); }
  }
  const live = tripLive(s), kindsDrawn = new Set();
  // the cards the draw could deal now under every rule of the head, from the desk as it stands
  const poolNow = () => {
    const groups = new Set(cardsOnDesk(s).map(p => find(content.cards, p.ref, 'card').group));
    const favours = cardsOnDesk(s).filter(p => find(content.cards, p.ref, 'card').kind === 'favour').length;
    const recent = new Set(s.log.filter(e => e.kind === 'card' && idx - e.at < RECENT).map(e => e.ref));
    const onDesk = new Set(s.desk.map(p => p.ref));
    const beside = cardsOnDesk(s).map(p => find(content.cards, p.ref, 'card'));
    return (content.cards ?? []).filter(c =>
      c.group !== 'followups' && c.weight !== 0 &&
      !onDesk.has(c.id) && !groups.has(c.group) && !recent.has(c.id) &&
      !(c.repeat === false && s.seen[c.id]) &&
      !(c.kind === 'favour' && favours >= 1) && !(c.kind && kindsDrawn.has(c.kind)) && !beside.some(d => clash(c, d)) &&
      holds(c.when, s, content));
  };
  let drawn = 0, extra = 0;
  // MER-191 (M4h play 2 problem 5), over MER-176's rule: a road card fits a trip only when the party is THERE, at a stop its `road` leaf names or on the
  // leg that ends at one (`thereStops`); a stop two legs or more ahead is not there, so the card waits for the season the party gets to it.
  // At most one road card is dealt for one trip in a season, from the slot or the pool (`carried`; the other waits).
  const carried = new Set(), isRoad = c => roadLists(c.when).length > 0;
  // `holdsThere` alone would let a card whose `when` is `any: [stock, road]` fit a trip through its stock branch; a trip is carried only where a stop of the card's road leaves is there
  const stopsOf = c => roadLists(c.when).flat();
  const fitsTrip = (c, x) => !carried.has(x.id) && holdsThere(c.when, s, content, x) && stopsOf(c).some(id => thereStops(content, x).has(id));
  const tripFor = c => s.expeditions.find(x => x.status !== 'home' && fitsTrip(c, x));
  // a road card no trip fits is left out, unless its `when` holds without any road (a card that is also dealt in a season with no trip out)
  const roadFits = c => !isRoad(c) || !!tripFor(c) || holdsThere(c.when, s, content, null);
  // The road slot (MER-168a, MER-176): a trip on a far road is dealt one road card at its first opening, ahead of the pool and outside
  // POOL_WITH_TRIP. One card for one trip, ever (`x.roadCard`), one card a season (a second far trip waits for the next opening), never past
  // MAX_PAPERS. The card names a stop the party is at and has an open choice that changes the trip (`changesTrip`); with none, no slot card this season.
  // It is chosen as the pool chooses and carries the trip (`expedition`). The season's own target is unchanged, as with the closing slot below.
  if (!deskFull(s)) {
    const trips = s.expeditions.filter(x => x.status !== 'home' && !x.roadCard && isFar(content, x));
    for (const x of trips) {
      const ctx = { kind: 'card', expedition: x.id }, pool = poolNow().filter(c => isRoad(c) && fitsTrip(c, x) && (c.choices ?? []).some(ch => changesTrip(ch)));
      let card = null;
      while (pool.length && !card) {
        const pick = weighted(s, pool);
        if ((pick.choices ?? []).some(ch => changesTrip(ch) && isOpen(s, content, ctx, ch))) card = pick;
        else pool.splice(pool.indexOf(pick), 1);
      }
      if (!card) continue;
      if (put(card.id, { expedition: x.id })) { x.roadCard = card.id; carried.add(x.id); extra = 1; if (card.kind) kindsDrawn.add(card.kind); }
      break;
    }
  }
  if (!deskFull(s)) {
    const closing = poolNow().filter(c => roadFits(c) && datesClose(c, idx, s, content));
    const sure = closing.find(c => anyOpen(s, content, { kind: 'card' }, c.choices ?? []));
    if (sure && put(sure.id)) { drawn++; extra++; if (sure.kind) kindsDrawn.add(sure.kind); }
  }
  for (let want = cardTarget(s, content) + extra - cardsOnDesk(s).length; want > 0; want--) {
    if (live && drawn >= POOL_WITH_TRIP) break;
    // A road card is dealt only for a trip it fits (MER-176): the pool keeps the cards with no road leaf and those with a trip still to reach a stop of theirs.
    const pool = poolNow().filter(roadFits);
    if (!pool.length || deskFull(s)) break; // no draw is spent on a paper that has no room
    // A card with no choice open now is never dealt. The check runs on the card the draw lands on (it clones the state),
    // and a closed one leaves the pool and the draw goes again, so a pool with none closed draws exactly as it did.
    // MER-168c: a pool card with a `road` leaf carries the trip its leaf names (the first trip out that fits), so its trip choices open;
    // with no such trip out it carries none and its trip choices stay closed, as before.
    let card = null, expedition = null;
    while (pool.length && !card) {
      const trips = pool.filter(c => tripLeaf(c.when));
      const pick = weighted(s, trips.length ? trips : pool);
      const x = isRoad(pick) ? tripFor(pick) : null;
      if (anyOpen(s, content, x ? { kind: 'card', expedition: x.id } : { kind: 'card' }, pick.choices ?? [])) { card = pick; expedition = x?.id ?? null; }
      else pool.splice(pool.indexOf(pick), 1);
    }
    if (!card || !put(card.id, expedition ? { expedition } : {})) break;
    if (expedition) carried.add(expedition);
    drawn++;
    if (card.kind) kindsDrawn.add(card.kind);
  }
}

function numberPapers(s) {
  s.desk.forEach((p, i) => { p.id = `p${s.t}-${i}`; });
}

function open(s, content) {
  steps.agents(s, content);
  steps.returns(s, content);
  steps.letters(s, content);
  steps.news(s, content);
  steps.events(s, content);
  steps.drawCards(s, content);
  numberPapers(s);
}

/** Papers a queue item will put on the desk when it fires: its card and any {card} in its do. */
const slotsOf = q => (q.card ? 1 : 0) + (q.do ?? []).filter(e => e && typeof e === 'object' && 'card' in e).length;

/** Fires one queue item on `s`: every effect with "now" equal to the item's own season
    (`at`) and the context of the paper that queued it. */
function fireOne(s, content, q, shorts) {
  const ctx = { later: true, at: q.at, from: q.from, shorts, ...(q.agent ? { agent: q.agent } : {}), ...(q.expedition ? { expedition: q.expedition } : {}) };
  applyAll(s, content, q.do, ctx);
  if (q.card) apply(s, content, { card: q.card }, ctx);
}

/** Papers the rest of this closing is bound to put on the desk, which a follow-up card must leave room for (MER-134, play problem 10:
    in two of 60 played games a return paper was "dropped, the desk was full" at the act jump while three follow-up cards sat on the
    desk, so the money and goods of that trip came home with no paper): one for each trip that comes home at the next opening, or,
    when the act jump comes, for each trip it settles; and (MER-135) one for the folded Accounts paper when a due item with no card
    has a line for it, so the paper that says where the money went is never the one dropped for a full desk. */
function reserve(s, content, due) {
  const played = playedSeasons(content.calendar, s.length), here = seasonIndex(s, content), next = played[s.t + 1];
  const jump = next !== undefined && next - here > 1;
  const trips = jump ? s.expeditions.length : s.expeditions.filter(x => x.status === 'home').length;
  return trips + (due.some(q => !slotsOf(q) && routes.accountItem(s, content, q)) ? 1 : 0);
}

/** A queued item that speaks for a trip already wholly lost (MER-204, M4i play problem 3: "Raiders on the Aydhab road" offered an escort for goods lost with the
    caravan, a season after it was lost). It came from a card or a letter answered while the trip was out (the return and loss papers are answered after it, and what they
    queue is the house's own), and it deals a card or moves money, goods or the trip. An item that only moves a reputation, a flag or an agent's trust is not about the
    trip and still fires, as does anything queued by a trip that was only partly lost. */
function aboutLostTrip(s, q) {
  if (!q.expedition || q.paper === 'return' || q.paper === 'lost' || !letters.wasLost(s, q.expedition)) return false;
  return !!q.card || (q.do ?? []).some(e => e && typeof e === 'object' && ['card', 'money', 'stock', 'trip', 'order'].some(k => k in e));
}

/** Queue items due by the next played season fire in order of `at`. An item due in a gap
    between acts (ARCHITECTURE 4.7) fires with the first item of the next played season, at
    the end of the last season before the gap, with its own `at`: the jump does not settle it.
    A follow-up that would put a sixth paper on the desk waits a season, effects and all, and
    keeps its `from`. An item that throws is logged as dropped and never fires again; its
    effects up to the throw are undone. */
function fireDue(s, content) {
  const played = playedSeasons(content.calendar, s.length);
  const upTo = played[Math.min(s.t + 1, played.length - 1)];
  const all = s.queue.filter(q => q.at <= upTo).sort((a, b) => a.at - b.at);
  const due = [];
  for (const q of all) {
    if (!aboutLostTrip(s, q)) { due.push(q); continue; }
    const name = (content.agents ?? []).find(a => a.id === q.agent)?.name ?? q.agent;
    s.log.push({ at: seasonIndex(s, content), kind: 'dropped', ref: q.from ?? q.card ?? null, reason: `what ${q.viaCard ? `"${q.viaCard}"` : 'an earlier answer'} left for later was about ${name ? `${name}'s` : 'a'} trip, which was lost, so it was left out` });
  }
  const held = [], accounts = [];
  const room = reserve(s, content, due);
  for (const q of due) {
    if (slotsOf(q) && deskFull(s, slotsOf(q) + room)) { held.push(q); continue; }
    const trial = structuredClone(s), shorts = [];
    try {
      fireOne(trial, content, q, shorts);
      // a later effect with no follow-up card is recorded for the one folded Accounts paper; so is one that took
      // less money than it asked for, card or not, since the paper must say what was owed and not paid (MER-141)
      const item = slotsOf(q) && !shorts.length ? null : routes.accountItem(trial, content, q, shorts);
      Object.assign(s, trial);
      if (item) accounts.push(item);
    } catch (e) {
      s.log.push({ at: seasonIndex(s, content), kind: 'dropped', ref: q.from ?? q.card ?? null, reason: e.message });
    }
  }
  s.queue = [...s.queue.filter(q => q.at > upTo), ...held];   // (an item dropped above is gone with the rest of those due)
  routes.foldAccounts(s, content, accounts);
}

export function newGameFrom(state, content) {
  const s = clone(state);
  open(s, content);
  return s;
}

/** Opens the season after an interlude, or the very first one of a fresh state. */
export function openSeason(state, content) {
  const s = clone(state);
  if (s.phase === 'interlude') s.phase = 'desk';
  else if (s.phase !== 'desk' || s.desk.some(p => p.id !== null)) throw new Error(`openSeason: season is already open (phase ${s.phase})`);
  open(s, content);
  return s;
}

/** Papers that tell the player something and are answered with "ok": no card behind them. */
const INFO = { notice: 'Noted', news: 'Noted', return: 'Into the ledger', lost: 'Noted', accounts: 'Noted' };

/** The card or letter a paper was drawn from. */
const definition = (content, p) => find(p.kind === 'letter' ? content.letters : content.cards, p.ref, p.kind === 'letter' ? 'letter' : 'card');

/** The engine's own way out of a card that has no choice left to make (a choice is closed by what it asks, see `isOpen`). */
export const LEAVE = { id: 'leave', label: 'Leave it' };

/** The choices a paper offers from its own data: a return or a loss paper carries them in `data.choices` (routes.js,
    drawn from returns.json), a card or a letter's are in its definition. */
const listOf = (content, p) => letters.gateBonus(p, (p.kind === 'return' || p.kind === 'lost' ? p.data?.choices : p.kind in INFO ? [] : definition(content, p).choices) ?? []);

/** The effects of a choice as `choose` applies them. A letter's go through the road it was written on. */
const nowOf = (s, p, choice) => (p.kind === 'letter' ? letters.reachable(s, p, choice.now) : choice.now);

/** An errand card (MER-191, M4h play 2 problem 16): a card whose `when` binds it to an agent who is `ready` (at home, to be sent) tells of a job for that
    agent, so it can be answered only while he is still ready. Once the player has sent him out, or let him go, in the same season, the job has no one to
    take it (a draper's job for a house agent, answered and paid after the agent had sailed in the same season) and every choice is closed, so the paper is left. Only a paper of a card is
    read (the draw tests a card before it is a paper, and then the agent is ready by the card's own `when`). Other trip states are not an errand: they tell of a
    trip already out or home, and a card about one stays answerable after it moves (`describeTrips` fills its words from the state the agent is in now). */
function errandStands(s, content, p) {
  if (p.kind !== 'card' || !p.ref) return true;
  const leaf = tripLeaf(definition(content, p).when);
  return !leaf || leaf.is !== 'ready' || !!tripOf(s, content, leaf.agent, 'ready');
}

/** A choice is open when its `requires` holds and its `now` applies on a copy of the state without being refused
    (an outfit for an agent who cannot be sent, a card or good that does not exist). `choose` refuses exactly what this
    reports closed, so a screen can offer what is open and the season cannot be left with nothing to answer. */
function isOpen(s, content, p, choice) {
  if (!holds(choice.requires, s, content)) return false;
  if (!errandStands(s, content, p)) return false;
  // on the copy throughout: letters.reachable logs a dropped order on the state it is given
  const trial = clone(s);
  try { applyAll(trial, content, nowOf(trial, p, choice), { agent: p.agent, expedition: p.expedition, strict: true }); return true; }
  catch { return false; }
}
const anyOpen = (s, content, p, list) => list.some(c => isOpen(s, content, p, c));

export function paperChoices(state, content, paperId) {
  const p = state.desk.find(x => x.id === paperId);
  if (!p) throw new Error(`no paper "${paperId}" on the desk`);
  const note = p.kind in INFO ? { id: 'ok', label: INFO[p.kind] } : null;
  const list = structuredClone(listOf(content, p));
  // a return or loss paper with no entry behind it is answered "ok", and so is one whose every choice has closed
  if (note) return list.length && anyOpen(state, content, p, list) ? list : [...list, note];
  return list.length && anyOpen(state, content, p, list) ? list : [...list, { ...LEAVE }];
}

export function choose(state, content, paperId, choiceId) {
  if (state.phase !== 'desk') throw new Error(`choose: nothing to answer in phase ${state.phase}`);
  const s = clone(state);
  const paper = s.desk.find(p => p.id === paperId);
  if (!paper) throw new Error(`choose: no paper "${paperId}" on the desk`);
  if (paper.state !== 'open') throw new Error(`choose: paper "${paperId}" is already answered`);
  const idx = seasonIndex(s, content);
  const w0 = W.worthOf(s, content), n0 = s.log.length;   // an answer that moves the house's worth by 10 dinars or more writes a line (MER-148)
  let title = null;

  const info = paper.kind in INFO, list = listOf(content, paper);
  // "ok" answers any notice, and a return or loss paper whether or not it offers choices (a screen that does not show them yet)
  if (info && choiceId === 'ok') { /* nothing to apply */ }
  else if (!info && choiceId === LEAVE.id) {
    if (anyOpen(s, content, paper, list)) throw new Error(`choose: card "${paper.ref}" still has a choice that is open`);
  } else if (info && !list.length) throw new Error(`choose: a notice is answered with "ok"`);
  else {
    const card = info ? { id: paper.ref } : definition(content, paper);
    const choice = list.find(c => c.id === choiceId);
    if (!choice) throw new Error(`choose: card "${card.id}" has no choice "${choiceId}"`);
    // what a later effect of this choice is called when it fires: the card (or letter, or the return or loss entry) and the
    // choice, in the words the player saw (MER-88), so the Accounts paper can name the choice that set it
    // A card that tells of a trip is filled by `describeTrips`, the code view().cards uses, so the record holds the words the player saw
    // and not '{agent} is home' (MER-109). A return or loss paper's ask and choices are filled already.
    const seen = paper.kind === 'card' ? describeTrips(s, content)[paper.id] : null;
    const via = { from: `${paper.kind === 'return' || paper.kind === 'lost' ? (paper.data?.entry ?? paper.ref) : card.id}/${choice.id}`, card: (paper.kind === 'return' || paper.kind === 'lost' ? paper.data?.ask?.title : (seen?.title ?? card.title)) ?? null, choice: (seen?.choices[choice.id]?.label ?? choice.label) ?? null };
    title = via.card;
    if (!holds(choice.requires, s, content)) throw new Error(`choose: "${choice.label}" is not available`);
    if (!errandStands(s, content, paper)) throw new Error(`choose: "${choice.label}" is not available: the job on card "${card.id}" was for an agent who is no longer here to take it`);
    const ctx = { agent: paper.agent, expedition: paper.expedition, road: paper.kind === 'card' ? { title: seen?.title ?? card.title ?? null, name: card.from?.name ?? null, role: card.from?.role ?? null } : null };
    const nowCtx = { ...ctx, strict: true };   // a choice's `now` takes only money the house holds (MER-141)
    const refuse = e => new Error(`choose: "${choice.label}" on card "${card.id}" is refused: ${e.message}`);
    const later = choice.later ?? [];
    const now = nowOf(s, paper, choice);
    // Every reference in `later` is checked now, on a scratch copy, so a bad card id, good,
    // stop or agent refuses the choice here and never throws when the item fires.
    const trial = clone(s);
    try {
      applyAll(trial, content, now, nowCtx);
      for (const l of later) {
        if (!Number.isInteger(l.in) || l.in < 1) throw new Error(`later.in must be a whole number above 0`);
        const item = { do: l.do ?? [], ...(l.card ? { card: l.card } : {}) };
        if (l.card) find(content.cards, l.card, 'card');
        if (slotsOf(item) > MAX_PAPERS) throw new Error(`a later effect that puts more than ${MAX_PAPERS} papers on the desk can never fire`);
        for (const e of item.do) check(e);
        applyAll(trial, content, item.do, { ...ctx, later: true, dry: true });
      }
    } catch (e) { throw refuse(e); }
    applyAll(s, content, now, nowCtx);
    if ((paper.kind === 'return' || paper.kind === 'letter') && choiceId === 'bonus' && paper.agent) s.flags[`${paper.agent}-bonused`] = idx;   // one bonus for one trip (letters.js fitOffers)
    if (paper.kind === 'letter') letters.stamp(s, paper, idx);
    for (const l of later) {
      s.queue.push({
        at: idx + l.in, do: structuredClone(l.do ?? []), ...(l.card ? { card: l.card } : {}),
        from: via.from, ...(via.card ? { viaCard: via.card } : {}), ...(via.choice ? { viaChoice: via.choice } : {}),
        ...(paper.agent ? { agent: paper.agent } : {}), ...(paper.expedition ? { expedition: paper.expedition } : {}), paper: paper.kind,
      });
    }
    for (const e of card.unlocks ?? []) if (!s.notebook.includes(e)) s.notebook.push(e);
  }
  paper.state = 'done';
  W.rest(s, content, 'answer', w0, n0, c => `${title ? `Your answer to "${title}"` : 'Your answer'} moved the house's worth: ${signed(c)}.`);
  letters.refitReturns(s, content);   // an answer may have moved goods out of the warehouse; the return papers still open are fitted to what is left (MER-146)
  paper.choice = choiceId;
  s.done.push({ id: paper.id, ref: paper.ref, choice: choiceId });
  s.log.push({ at: idx, kind: info ? 'event' : 'card', ref: paper.ref, choice: choiceId });
  return s;
}

export function canEndSeason(state) {
  if (state.phase !== 'desk') return { ok: false, reason: `the season is not open (${state.phase})` };
  const left = state.desk.filter(p => p.state === 'open').length;
  if (left) return { ok: false, reason: left === 1 ? 'One paper still needs an answer.' : `${left} papers still need an answer.` };
  return { ok: true, reason: null };
}

export function endSeason(state, content) {
  const can = canEndSeason(state);
  if (!can.ok) throw new Error(`endSeason: ${can.reason}`);
  const s = clone(state);
  const moneyAtClose = s.money;
  s.desk = [];
  s.done = [];
  steps.move(s, content);
  steps.risk(s, content);
  steps.tolls(s, content);
  steps.drift(s, content);
  steps.fireDue(s, content);
  steps.settle(s);
  const closing = seasonIndex(s, content), first = s.t === 0;
  const moved = steps.advance(s, content);
  if (moved && seasonIndex(s, content) - closing > 1) steps.jump(s, content);
  logSeason(s, content, moneyAtClose, closing, first); // after the jump, so its money is in the season it happened
  steps.end(s, content, moved);
  if (s.phase === 'desk') open(s, content);
  return s;
}

/** One `{ at, kind: 'season', change, money }` entry per closed season, for the ledger. `change`
    is the net dinars from the end of the season before to the end of this one (the opening's
    returns, the answers at the desk and the closing steps all count), `money` what the house had
    then, which is where the next season's change starts. The first season starts from its
    house's money; a save from before this entry reads its first change from the money it was
    holding when the season closed. */
function logSeason(s, content, moneyAtClose, at, firstSeason) {
  const last = [...s.log].reverse().find(e => e.kind === 'season' && Number.isInteger(e.money));
  const house = (content.houses ?? []).find(h => h.id === s.house);
  const start = house?.money ?? 0;
  const from = last ? last.money : (firstSeason ? start : moneyAtClose);
  // `change` is the season's change in the money; `worth` and `worthChange` are the figure the top bar shows and its change: a trip sent is
  // not a loss (the money went out and the goods are counted on the road) and one come home is not a gain beyond its profit, so the
  // true change of a season is this one (MER-146, M4e play problem 8: +1 for the season a trip brought 309 home and the house sent 288 out again)
  const worth = W.worthOf(s, content);
  const startWorth = W.worthOf({ ...s, money: start, stock: { ...(house?.stock ?? {}) }, expeditions: [], loans: [], market: Object.fromEntries(Object.entries(s.market).map(([stop, byGood]) => [stop, Object.fromEntries(Object.entries(byGood).map(([g, m]) => [g, { ...m, f: 1, glut: 0 }]))])) }, content);   // the first season starts from the house's own goods at the opening prices, valued as every season's worth is (MER-148)
  const fromWorth = Number.isInteger(last?.worth) ? last.worth : (firstSeason ? startWorth : null);
  s.log.push({ at, kind: 'season', change: s.money - from, money: s.money, worth, ...(fromWorth === null ? {} : { worthChange: worth - fromWorth }) });
}

/** The last four closed seasons for the ledger (MER-146): { at, season, change, cash, after }, newest last. `change` is the season's true
    change in worth with the years' own move taken out (a season that ran the act jump carries the jump as `after`: { years, change,
    trips, net }, the jump's change in worth and in cash from the log's `jump` entry), `cash` the change in the money as the log's `change`
    has it. A season written before worth was logged has `change` equal to its cash. */
export function trail(state, content) {
  const jumps = (state.log ?? []).filter(e => e.kind === 'jump' && Number.isInteger(e.years));
  return (state.log ?? []).filter(e => e.kind === 'season' && Number.isInteger(e.change)).slice(-4).map(e => {
    const j = jumps.find(x => x.from === e.at);
    const jw = j && Number.isInteger(j.worthChange) ? j.worthChange : null, jc = j && Number.isInteger(j.change) ? j.change : null;
    const change = Number.isInteger(e.worthChange) ? e.worthChange - (jw ?? 0) : e.change - (jc ?? 0);
    // MER-148 (M4f play problem 8): the lines the log holds for the season (worth entries; the jump's reset lines belong to the years, not to the season) and what is left of the
    // figure after them. Every move of NOTE dinars or more has a line, so `rest` is the small moves that have none; the ledger says it in `restWords`.
    const lines = (state.log ?? []).filter(x => x.kind === 'worth' && x.at === e.at && x.cause !== 'reset').reduce((n, x) => n + x.change, 0);
    const rest = Number.isInteger(e.worthChange) ? change - lines : null;
    return { at: e.at, season: market.writeSeason(content, e.at), change, cash: e.change - (jc ?? 0), lines, rest,
      restWords: rest ? `${W.signed(rest)} from moves too small to have a line of their own` : null,
      after: j ? { years: j.years, change: jw ?? jc, ...(Number.isInteger(j.trips) ? { trips: j.trips, net: j.net } : {}) } : null };
  });
}

/** The ending's last choice (ARCHITECTURE 4.9): routes.js rolls each expedition and each agent at home. */
export function recall(state, content, decisions = {}) {
  if (state.phase !== 'recall') throw new Error(`recall: the game is not at its end (phase ${state.phase})`);
  const s = clone(state);
  routes.recall(s, content, decisions);
  s.score = score(s, content);
  return s;
}

/** The player opens a page of the notebook (DESIGN 2.2 rule 6). Adds the id to `notebookRead` once;
    an entry not yet found, an unknown id, or one already read changes nothing. No phase gate: the book opens any time. */
export function readEntry(state, content, id) {
  if (!state.notebook.includes(id) || (state.notebookRead ?? []).includes(id)) return state;
  const s = clone(state);
  s.notebookRead = [...(s.notebookRead ?? []), id];
  return s;
}

/** Values the screens need so they never compute a rule (ARCHITECTURE 2.1). */
export function view(state, content) {
  const idx = seasonIndex(state, content);
  const bestTrades = routes.bestTrades(state, content);
  return {
    money: state.money,
    papersLeft: state.desk.filter(p => p.state === 'open').length,
    seasonIndex: idx,
    season: seasonName(idx),
    year: year(content.calendar, idx),
    act: actOf(state, content),
    last: isLastSeason(state, content),
    phase: state.phase,
    prices: market.knownPrices(state, content),
    letters: letters.describe(state, content),
    homeBy: routes.homeBy(state, content),   // by expedition id: { in, season }, the one answer the map, the ledger and the outfit give (MER-88)
    bestTrades,   // the three widest margins the house has news of: road, news age and risk, in words (DESIGN 2.2 rule 3)
    venture: routes.draftVenture(state, content),   // the outfit sheet's default draft and its estimate (DESIGN 2.2 rules 1 and 2), or null
    cards: describeTrips(state, content),   // filled words of the cards that tell of a trip, by paper id
    ...agents.standing(state, content),
    interlude: state.phase === 'interlude' ? routes.interludeOf(state, content) : null,
    trail: trail(state, content),   // the ledger's last four seasons: each season's true change in worth (MER-146)
  };
}
