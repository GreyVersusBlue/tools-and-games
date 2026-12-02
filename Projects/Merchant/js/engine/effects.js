// Effects (ARCHITECTURE 5.6): a closed list, each a one-key object plus its arguments.
// apply(state, content, effect, ctx) changes `state` in place, so call it on a clone.
// ctx: { agent } for "$agent", { expedition } for an order and a trip effect (the paper's `expedition`), { later: true } for a card.
// The house's money never goes below 0 (MER-141). A `money` effect that would take more than the house
// has is refused in words when ctx.strict is set (a choice's `now`: the choice is shown closed with
// those words, so the player never pays what the house does not hold). Otherwise it takes what there is
// and, when ctx.shorts is an array, pushes { effect, owed, paid } for the paper that says what went
// unpaid (a later effect, a letter that arrives): no debt is kept anywhere.
// A later effect also carries { at } (its own season, so "now" means the season it fires
// for, MER-07) and { from } (the choice that queued it, kept as the flag "from:<card>");
// { dry: true } is a trial run that checks references and puts no paper on the desk.
// Anything not in the table throws, and so does a good, stop, agent or card that is not
// in the content.
import { seasonIndex } from './calendar.js';
import { find, addPaper, REP_GROUPS } from './state.js';
import { leftHow, legSeasons } from './agents.js';
import { roadLists } from './conditions.js';

const ARGS = {
  money: [], stock: ['by'], rep: ['by'], trust: ['by'], memory: ['kind'],
  flag: ['set', 'clear'], price: ['good', 'by'], loan: [], hire: [], dismiss: [],
  card: [], unlock: [], order: [], outfit: ['contract'], trip: [],
};
export const EFFECT_KEYS = Object.keys(ARGS);

/** The season an effect means by "now": its own, when it is a later effect firing. */
const nowOf = (state, content, ctx) => ctx.at ?? seasonIndex(state, content);
const clamp3 = n => Math.max(-3, Math.min(3, n));
const whole = (n, what) => { if (!Number.isInteger(n)) throw new Error(`effect ${what}: ${n} is not a whole number`); return n; };

function agentId(state, ref, ctx) {
  const id = ref === '$agent' ? ctx.agent : ref;
  if (!id) throw new Error('effect: "$agent" used on a paper with no agent');
  if (!state.agents[id]) throw new Error(`unknown agent "${id}"`);
  return id;
}

/** An amount in the city's coin: "1 dinar", "12 dinars", "2,663 dinars". */
export function coinWords(content, n) {
  const cur = content.city?.currency ?? 'coins';
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${Math.abs(n) === 1 && cur.endsWith('s') ? cur.slice(0, -1) : cur}`;
}

const nameOf = (content, id) => (content.agents ?? []).find(a => a.id === id)?.name ?? id;

/** The agent a trust or memory effect names. A queued effect (it fires seasons after the choice) that
    names an agent who has since left throws, so `fireDue` drops the item and logs it; a trial run
    of the same effect at the choice does not, since the agent was there when it was chosen. */
function stayedId(state, content, ref, ctx, what) {
  const id = agentId(state, ref, ctx);
  if (ctx.later && !ctx.dry && state.agents[id].where === 'gone') {
    const gone = leftHow(state, id) === 'retired' ? 'has retired' : 'has left the house';
    throw new Error(`${nameOf(content, id)} ${gone}, so their ${what} cannot change`);
  }
  return id;
}

// The keys of a card's `when`, a choice's `requires` and its effects that name an agent.
const NAMES_AGENT = ['agent', 'trust', 'memory', 'hire', 'dismiss', 'outfit'];

/** Every agent a card names, in its `when`, its choices' `requires`, and the effects of its choices
    (now and later): an id, or "$agent" read as the paper's agent. A string that is not an agent of
    the game is not a name. */
function agentsNamed(state, node, ctx, out = new Set()) {
  if (Array.isArray(node)) for (const n of node) agentsNamed(state, n, ctx, out);
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (NAMES_AGENT.includes(k) && typeof v === 'string') {
        const id = v === '$agent' ? ctx.agent : v;
        if (id && state.agents[id]) out.add(id);
      } else agentsNamed(state, v, ctx, out);
    }
  }
  return out;
}

/** A follow-up card is not drawn for an agent who has left: when its `when` or any choice names one
    who is gone, the queue item throws here and `fireDue` drops it and logs why (MER-61c). A trial run
    at the choice does not throw, since the agent was there when it was chosen. */
function stayedCard(state, content, id, ctx) {
  if (ctx.dry) return;
  const card = find(content.cards, id, 'card');
  for (const a of agentsNamed(state, { when: card.when, choices: card.choices }, ctx)) {
    if (state.agents[a].where !== 'gone') continue;
    const gone = leftHow(state, a) === 'retired' ? 'has retired' : 'has left the house';
    throw new Error(`${nameOf(content, a)} ${gone}, so "${id}" is not drawn`);
  }
}

/** Structure check only: returns the effect's head key or throws. */
export function check(effect) {
  if (!effect || typeof effect !== 'object' || Array.isArray(effect)) throw new Error('effect must be an object');
  const heads = Object.keys(effect).filter(k => k in ARGS);
  if (heads.length !== 1) throw new Error(`effect ${JSON.stringify(effect)}: needs exactly one of ${EFFECT_KEYS.join(', ')}`);
  const head = heads[0];
  for (const k of Object.keys(effect)) {
    if (k !== head && !ARGS[head].includes(k)) throw new Error(`effect ${head}: unknown key "${k}"`);
  }
  return head;
}


// MER-176: what a road card did to a trip is booked with the place the party is at that season and the paper's title, and in words, so the
// return's 'On the road' row says what it was and where the party stood, not the place its leg began. A sale (loads out and money in, from one card) is one entry.
const loadsOf = (content, good, n) => `${n} ${n === 1 ? 'load' : 'loads'} of ${((content.goods ?? []).find(g => g.id === good)?.name ?? good).toLowerCase()}`;
const stopWords = (content, id) => (content.stops ?? []).find(st => st.id === id)?.name ?? id;

/** Where the party is at this season: { at: stop id, riding } for the stop it stands at, or `riding` true with the stop it is riding to. */
export function partyPlace(state, content, x) {
  const route = (content.routes ?? []).find(r => r.id === x.route), leg = route?.legs?.[Math.min(x.leg, (route?.legs?.length ?? 1) - 1)];
  if (!leg) return null;
  const agent = (content.agents ?? []).find(a => a.id === x.agent);
  const standing = x.status === 'waiting' || x.left >= legSeasons(agent, leg);
  return standing ? { at: leg.from, riding: false } : { at: leg.to, riding: true };
}

/** The stops a road card's own `road` leaves name (MER-189, M4h play 2 problem 5), found by the card's paper: its title and who it is from. Empty when the paper
    is not one card of the content or two cards look alike, so a row then says no place rather than a wrong one. */
function cardStops(content, road) {
  const cards = road?.title ? (content.cards ?? []).filter(c => c.title === road.title && (c.from?.name ?? null) === road.name && (c.from?.role ?? null) === road.role) : [];
  return cards.length === 1 ? new Set(roadLists(cards[0].when).flat()) : new Set();
}

function roadLog(state, content, x, entry, road) {
  if (!x.book) return;
  // a place is named only when the party stands at, or is riding to, a stop the card itself is about; a card may be dealt while its place is still far ahead (that rule is M4i's)
  const here = partyPlace(state, content, x), place = here && cardStops(content, road).has(here.at) ? here : null;
  const list = (x.book.road ??= []), title = road?.title ?? null;
  const e = { ...entry, ...(place ? { at: place.at, ...(place.riding ? { riding: true } : {}) } : {}), ...(title ? { title } : {}) };
  const last = list.at(-1), same = last && (last.title ?? null) === (title ?? null) && last.at === e.at && !last.paired;
  if (same && title && ((e.purse > 0 && last.good && last.by < 0 && last.purse === undefined) || (e.by < 0 && last.purse > 0 && !last.good))) {
    Object.assign(last, e.purse > 0 ? { purse: e.purse } : { good: e.good, by: e.by }, { paired: true });
    last.text = roadText(content, last, road);
    return;
  }
  e.text = roadText(content, e, road);
  list.push(e);
}

/** The words of one book entry: what changed, to whom a sale was made when the card says so, and where and by which paper. */
function roadText(content, e, road) {
  const stop = (content.stops ?? []).some(st => st.name === road?.role) ? road.role : null;
  const buyer = road?.name ? `${road.name}${stop ? ` of ${stop}` : ''}` : null;
  let body;
  if (e.paired) body = `${loadsOf(content, e.good, -e.by)} sold to ${buyer ?? 'a buyer'}, for ${coinWords(content, e.purse)}`;
  else if (e.purse !== undefined) body = e.purse > 0 ? `${coinWords(content, e.purse)} came into the purse` : `${coinWords(content, -e.purse)} left the purse`;
  else body = e.by > 0 ? `${loadsOf(content, e.good, e.by)} added to the cargo` : `${loadsOf(content, e.good, -e.by)} taken from the cargo`;
  const where = e.at ? `${e.riding ? 'on the way to' : 'at'} ${stopWords(content, e.at)}` : null, tag = [e.title, where].filter(Boolean).join(', ');
  return tag ? `${body} (${tag})` : body;
}

export function apply(state, content, effect, ctx = {}) {
  const head = check(effect);
  const v = effect[head];

  switch (head) {
    case 'money': {
      const n = whole(v, 'money'), have = Math.max(0, state.money);
      if (n < 0 && -n > have) {
        if (ctx.strict) throw new Error(`The house has ${coinWords(content, have)}; this costs ${coinWords(content, -n)}`);
        ctx.shorts?.push({ effect, owed: -n, paid: have });
        state.money -= have;
        return;
      }
      state.money += n;
      return;
    }
    case 'stock': {
      find(content.goods, v, 'good');
      const n = (state.stock[v] ?? 0) + whole(effect.by, 'stock');
      if (n > 0) state.stock[v] = n; else delete state.stock[v];
      return;
    }
    case 'rep':
      if (!REP_GROUPS.includes(v)) throw new Error(`unknown reputation group "${v}"`);
      state.rep[v] = clamp3(state.rep[v] + whole(effect.by, 'rep'));
      return;
    case 'trust': {
      const a = state.agents[stayedId(state, content, v, ctx, 'trust')];
      a.trust = clamp3(a.trust + whole(effect.by, 'trust'));
      return;
    }
    case 'memory':
      if (typeof effect.kind !== 'string') throw new Error('effect memory: needs a kind');
      state.agents[stayedId(state, content, v, ctx, 'memory')].memory.push({ at: nowOf(state, content, ctx), kind: effect.kind });
      return;
    case 'flag':
      if (typeof v !== 'string') throw new Error('effect flag: needs a name');
      if (effect.clear) { delete state.flags[v]; return; }
      if (!('set' in effect)) throw new Error(`effect flag "${v}": needs set or clear`);
      state.flags[v] = effect.set === 'now' ? nowOf(state, content, ctx) : effect.set;
      return;
    case 'price': {
      find(content.stops, v, 'stop');
      const m = state.market[v]?.[effect.good];
      if (!m) throw new Error(`stop "${v}" does not trade "${effect.good}"`);
      if (!(effect.by > 0)) throw new Error('effect price: by must be above 0');
      m.f *= effect.by;
      return;
    }
    case 'loan': {
      const keys = Object.keys(v);
      for (const k of keys) if (!['from', 'principal', 'in', 'rate'].includes(k)) throw new Error(`effect loan: unknown key "${k}"`);
      for (const k of ['from', 'principal', 'in', 'rate']) if (!(k in v)) throw new Error(`effect loan: needs ${k}`);
      const at = nowOf(state, content, ctx);
      const n = state.loans.filter(l => l.from === v.from).length + 1;
      state.loans.push({ id: `${v.from}-${n}`, from: v.from, principal: whole(v.principal, 'loan'), due: at + whole(v.in, 'loan'), rate: v.rate });
      state.money += v.principal;
      return;
    }
    case 'hire': {
      const id = agentId(state, v, ctx);
      if (state.agents[id].where === 'gone') {
        throw new Error(`${nameOf(content, id)} ${leftHow(state, id) === 'retired' ? 'has retired' : 'has gone to work for another house'} and cannot be hired again`);
      }
      const a = state.agents[id];
      a.hired = true;
      // A hired agent waits at the house's home: an agent hired at the house's home can be sent from there, whatever the
      // agent's own home is. Not on the road (the expedition holds the agent) and not dead.
      if (a.where !== 'road' && a.where !== 'dead' && !state.expeditions.some(x => x.agent === id)) a.where = content.city?.home ?? a.where;
      return;
    }
    case 'dismiss':
      state.agents[agentId(state, v, ctx)].hired = false;
      return;
    case 'card':
      if (!ctx.later) throw new Error('effect card: only inside a later effect');
      find(content.cards, v, 'card');
      stayedCard(state, content, v, ctx);
      if (ctx.dry) return;
      // follow-ups go first, in firing order; the caller numbers them (id null until then)
      if (!addPaper(state, { kind: 'card', ref: v, ...(ctx.agent ? { agent: ctx.agent } : {}), ...(ctx.expedition ? { expedition: ctx.expedition } : {}) }, { first: true })) {
        throw new Error(`effect card: the desk already holds the most papers it can ("${v}" has no room)`);
      }
      if (ctx.from !== undefined) state.flags[`from:${v}`] = ctx.from;
      return;
    case 'unlock':
      if (typeof v !== 'string') throw new Error('effect unlock: needs an entry id');
      if (!state.notebook.includes(v)) state.notebook.push(v);
      return;
    case 'outfit': {
      // Opens the outfit sheet for this agent and contract (the screens read the effect off the choice).
      // It moves no money and changes nothing: the money moves only at Send. It is refused, so the
      // choice is not open, for an agent who could not be sent.
      const id = agentId(state, v, ctx), a = state.agents[id];
      if (!['own', 'qirad'].includes(effect.contract)) throw new Error(`effect outfit: no contract called "${effect.contract}"`);
      if (!a.hired || a.where !== content.city?.home || state.expeditions.some(x => x.agent === id)) throw new Error(`${nameOf(content, id)} is not free to be sent out`);
      return;
    }
    case 'trip': {
      // MER-168a. A road card changes the trip it tells of: `{ trip: { purse: n } }` adds n to the trip's purse (negative takes),
      // `{ trip: { cargo: good, by: n } }` adds or takes n loads. It acts on the paper's expedition, in `now` and in `later`.
      const keys = Object.keys(v ?? {});
      const shape = keys.length === 1 && keys[0] === 'purse' ? 'purse' : keys.length === 2 && keys.includes('cargo') && keys.includes('by') ? 'cargo' : null;
      if (!v || typeof v !== 'object' || Array.isArray(v) || !shape) throw new Error('effect trip: needs { purse: n } or { cargo: good, by: n }');
      const n = whole(shape === 'purse' ? v.purse : v.by, 'trip');
      if (shape === 'cargo') find(content.goods, v.cargo, 'good');
      if (ctx.dry) return;   // a trial run of a later effect checks references only: the trip it will find then is not the trip now
      const x = ctx.expedition && state.expeditions.find(e => e.id === ctx.expedition);
      if (!x || x.status === 'home') throw new Error('The party is no longer on the road, so this cannot change its trip');
      const log = entry => roadLog(state, content, x, entry, ctx.road);
      if (shape === 'purse') {
        if (n < 0 && -n > x.purse) throw new Error(`The party carries ${coinWords(content, x.purse)}; this takes ${coinWords(content, -n)}`);
        x.purse += n;
        log({ purse: n });
        return;
      }
      const good = (content.goods ?? []).find(g => g.id === v.cargo), name = (good.name ?? good.id).toLowerCase(), have = x.cargo[v.cargo] ?? 0;
      if (n < 0 && -n > have) throw new Error(have ? `The party carries only ${have} ${have === 1 ? 'load' : 'loads'} of ${name}; this takes ${-n}` : `The party carries no ${name}`);
      // a trip never carries more than it set out with: the loads it started with are all its vessel is known to hold
      const total = Object.values(x.cargo).reduce((a, b) => a + b, 0), most = Math.max(total, Object.values(x.book?.cargo ?? {}).reduce((a, b) => a + b, 0));
      if (n > 0 && total + n > most) throw new Error(`The party has no room for ${n} more ${n === 1 ? 'load' : 'loads'} of ${name}`);
      const left = have + n;
      if (left > 0) x.cargo[v.cargo] = left; else delete x.cargo[v.cargo];
      log({ good: v.cargo, by: n });
      return;
    }
    case 'order': {
      const x = ctx.expedition && state.expeditions.find(e => e.id === ctx.expedition);
      if (!x) throw new Error('effect order: only on a letter from an expedition on the road');
      x.orders.push(structuredClone(v));
      return;
    }
  }
}

export function applyAll(state, content, effects, ctx = {}) {
  for (const e of effects ?? []) apply(state, content, e, ctx);
}
