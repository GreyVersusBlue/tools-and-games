// Outfitting (DESIGN 4.8): who goes, where, what they carry, the contract, and Send.
// The engine owns every rule. This file builds a plan from the player's presses, asks the engine
// whether the plan would stand (checkPlan) and says its answer in the engine's own words; nothing
// here decides what is allowed. The draft lives in memory: closing the sheet or reloading drops it.
import { h, qs, qsa } from '../dom.js';
import * as engine from '../../engine/index.js';
import { refusesOwn, agreedTerms, agree } from '../../engine/agents.js';
import { expectedPrice } from '../../engine/market.js';
import { newsTooOld } from '../../engine/routes.js';
import { num, dinars, seal } from './paper.js';

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const words = n => NUMBER_WORDS[n] ?? String(n);
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many) => (n === 1 ? one : many);
const VESSEL = { caravan: 'caravan', galley: 'galley', dhow: 'dhow', nileboat: 'river boat', mules: 'mule train' };
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const FRACTIONS = { '1/2': 'one half', '1/3': 'one third', '2/3': 'two thirds', '1/4': 'one quarter', '3/4': 'three quarters', '1/5': 'one fifth' };

export const stopOf = (content, id) => (content.stops ?? []).find(s => s.id === id);
export const stopName = (content, id) => stopOf(content, id)?.name ?? id;
const goodOf = (content, id) => (content.goods ?? []).find(g => g.id === id);
const goodName = (content, id) => (goodOf(content, id)?.name ?? id).toLowerCase();
const unitOf = (content, id, n) => { const u = goodOf(content, id)?.unit ?? 'load'; return n === 1 ? u : `${u}s`; };

/** "spring, summer or autumn", or "any season" when all four. */
export function opensWords(leg) {
  const l = SEASONS.filter(s => leg.opens.includes(s));
  if (l.length === 4) return 'any season';
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`;
}

/** Agents the house could send now: hired, at home, not on the road. */
export function freeAgents(app) {
  const { content, state } = app, home = content.city.home;
  return (content.agents ?? []).filter(a => {
    const r = state.agents[a.id];
    return r?.hired && r.where === home && !state.expeditions.some(x => x.agent === a.id);
  });
}

/** The first leg of some open road to `stopId` can start this season: { open, next } where `next`
    is the season it opens in when it is closed now, or null when there is no road at all. */
export function firstLegState(app, stopId) {
  const { content } = app, season = app.view().season;
  const roads = (content.routes ?? []).filter(r => r.to === stopId);
  if (!roads.length) return null;
  if (roads.some(r => r.legs[0].opens.includes(season))) return { open: true };
  const at = SEASONS.indexOf(season);
  for (let k = 1; k <= 4; k++) {
    const name = SEASONS[(at + k) % 4];
    if (roads.some(r => r.legs[0].opens.includes(name))) return { open: false, next: name };
  }
  return { open: false, next: null };
}

export function traitWords(app, agent) {
  return (agent.traits ?? []).map(t => {
    if (t.startsWith('knows-')) return `knows ${stopName(app.content, t.slice(6))}`;
    if (t.startsWith('speaks-')) return `speaks ${cap(t.slice(7))}`;
    return t;
  }).join(', ');
}

/** "one third": the engine writes a share as [part, of]. */
const shareWords = ([a, b]) => FRACTIONS[`${a}/${b}`] ?? `${words(a)} of every ${words(b)}`;

/** A group that is one tab stop, with minus and plus beside a number that is text. */
export function stepper({ key, label, value, min, max, step = 1, fine = step, big = 10, text, onChange }) {
  const clamp = n => Math.max(min, Math.min(max, n));
  const set = n => { n = clamp(n); if (n !== value) onChange(n); };
  // Shift narrows a press to `fine` (money moves by 50, and by 10 with Shift)
  const by = (e, sign) => sign * (e.shiftKey ? fine : step);
  const btn = (id, sign, name, delta) => h('button', { class: 'step-btn', type: 'button', tabindex: '-1', id, 'aria-label': name,
    'aria-disabled': (delta < 0 ? value <= min : value >= max) ? 'true' : null, onclick: e => set(value + by(e, Math.sign(delta))) }, sign);
  return h('div', {
    class: 'stepper', role: 'spinbutton', tabindex: '0', id: `step-${key}`, dataset: { key: `step-${key}` }, 'aria-label': label,
    'aria-valuenow': String(value), 'aria-valuemin': String(min), 'aria-valuemax': String(max), 'aria-valuetext': text ?? String(value),
    onkeydown: e => {
      const k = e.key;
      const d = { ArrowUp: by(e, 1), ArrowRight: by(e, 1), ArrowDown: by(e, -1), ArrowLeft: by(e, -1), PageUp: big, PageDown: -big }[k];
      if (d !== undefined) { e.preventDefault(); set(value + d); }
      else if (k === 'Home') { e.preventDefault(); set(min); }
      else if (k === 'End') { e.preventDefault(); set(max); }
    },
  }, btn(`${'step-' + key}-minus`, '−', `Fewer, ${label}`, -step),
  h('span', { class: 'step-val', 'aria-hidden': 'true' }, text ?? String(value)),
  btn(`${'step-' + key}-plus`, '+', `More, ${label}`, step));
}

/** An amount typed in: digits, commas and spaces allowed ("1,250"). Returns a whole number or null. */
export function typedAmount(text) {
  const t = String(text).replace(/[,\s]/g, '');
  return /^\d{1,9}$/.test(t) ? Number(t) : null;
}

/** A box beside a stepper where a whole amount can be typed (Enter or leaving the box takes it). */
function typedBox({ key, label, value, onChange, say }) {
  let done = false;
  const take = e => {
    if (done) return;
    const n = typedAmount(e.target.value);
    if (n === null) { e.target.value = String(value); say?.(`${e.target.value === '' ? 'That' : 'What you typed'} is not an amount. Use digits, like 250.`); return; }
    done = true;
    if (n !== value) onChange(n);
  };
  return h('label', { class: 'none typed' }, 'Or type an amount ',
    h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', id: `typed-${key}`, dataset: { key: `typed-${key}` }, 'aria-label': label, value: String(value),
      onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); take(e); } },
      onchange: take }));
}

/** Build the outfitting sheet for `stopId`. app: the page's app object. Calls
    onSent({ agent, stop }) after a send, onCancel() when the player leaves, onDesk() for the
    link to the hiring card. Returns { dialog, destroy }. */
export function createOutfit(app, { stopId, onSent, onCancel, onDesk }) {
  const { content } = app;
  const home = content.city.home;
  const stop = stopOf(content, stopId);
  const homeStop = stopOf(content, home);
  const first = !app.state.log.some(e => e.kind === 'outfit');
  const open = new Set();          // sections the player has pressed Change on, in the one-press sheet
  const draft = { agent: null, cargo: {}, purse: 0, buy: [], contract: 'own', partners: 0, partnersSet: false };
  let sending = false;

  // The sheet opens on the engine's own proposal for the road picked (DESIGN 2.2 rule 1). `proposePlan` and `estimate` run here,
  // when the sheet opens and when the player picks another agent, never once per render: a checked plan clones the whole state.
  let proposed = null;   // { plan, estimate } for the agent and road now picked, or null when the engine has none
  const roadNow = () => engine.routeFor(app.state, content, stopId)?.route.id;
  function propose(agentId) {
    const route = roadNow();
    const plan = agentId && route ? engine.proposePlan(app.state, content, agentId, route) : null;
    proposed = plan ? { plan, estimate: engine.estimate(app.state, content, plan) } : null;
    return proposed;
  }
  /** Puts a plan the engine wrote into the draft. */
  function take(p) {
    draft.cargo = { ...p.cargo }; draft.purse = p.purse ?? 0; draft.buy = [...(p.buy ?? [])];
    // a qirad only where the city offers one: proposePlan answers an agent who refuses a wage with a qirad even in a city that has none (MER-99 report)
    draft.contract = p.contract === 'qirad' && content.city.contracts?.qirad?.agentShare ? 'qirad' : 'own';
    draft.partners = p.partners ?? 0; draft.partnersSet = draft.contract === 'qirad';
  }
  /** The terms the player settled with this agent before (kept on the agent, engine/agents.js), put into the draft over the engine's
      proposal. The one-press sheet offers no contract, so it never reads them. */
  function applyAgreed() {
    const a = (content.agents ?? []).find(x => x.id === draft.agent), t = !first && a ? agreedTerms(app.state, content, a) : null;
    if (!t) return;
    draft.contract = t.contract;
    draft.partners = t.partners ?? 0; draft.partnersSet = t.contract === 'qirad';
  }
  /** Keeps what the player has settled on the agent, so a cancelled sheet does not lose it. Only a press of the contract or of the
      partners' stake calls it, and only when it changes what is kept. */
  function remember() {
    const a = agent();
    if (first || !a || !['own', 'qirad'].includes(draft.contract)) return;
    const now = draft.contract === 'qirad' ? { contract: 'qirad', partners: Math.max(0, Math.round(draft.partners)) } : { contract: 'own' };
    const was = app.state.agents[a.id]?.terms;
    if (was && was.contract === now.contract && was.partners === now.partners) return;
    app.act(st => agree(st, a.id, now));
  }
  // The first expedition of a game stays the one-press sheet on the plain suggestion (DESIGN 4.8): the house has no news of any far
  // price yet, so a proposal would be a guess at base prices (the estimate would say a loss), and it would send the linen the first
  // season's neighbour card is about. From the second expedition the sheet opens on the engine's proposal for the road picked.
  const plain = first ? engine.suggestPlan(app.state, content, stopId) : null;
  const knows = a => a.traits?.includes(`knows-${stopId}`);
  const order = [...freeAgents(app).filter(knows), ...freeAgents(app).filter(a => !knows(a))];
  if (plain) { draft.agent = plain.agent; take(plain); propose(plain.agent); }
  else {
    // the free agent who knows the stop first, then the rest, until the engine has a proposal for one
    for (const a of order) { const p = propose(a.id); if (p && !p.plan.why) { draft.agent = a.id; take(p.plan); break; } }
    // none has a plan that pays: the first agent's empty plan stays, with the engine's sentence on why (MER-98, MER-99)
    if (!draft.agent && order[0]) { draft.agent = order[0].id; if (propose(order[0].id)) take(proposed.plan); }
  }
  // a card's `outfit` effect names the agent and the contract (the desk leaves them on app.outfitWith, once, for this stop)
  const asked = app.outfitWith?.stop === stopId ? app.outfitWith : null;
  app.outfitWith = null;
  applyAgreed();
  let byCard = false;   // a card agreed the contract: kept once the first render has settled the partners' stake
  if (asked) {
    if (freeAgents(app).some(a => a.id === asked.agent) && asked.agent !== draft.agent) { draft.agent = asked.agent; if (propose(asked.agent)) take(proposed.plan); }
    // the one-press sheet offers no contract choice; it is always the house's own
    if (!first && ['own', 'qirad'].includes(asked.contract)) {
      // a card that agrees a contract is the player agreeing it: it is the agent's from now on, and a qirad opens on half of what goes out
      draft.contract = asked.contract; draft.partnersSet = false; byCard = true;
    }
  }
  // every sheet opens as the short summary, one line a section with a Change link (DESIGN 4.8, MER-99)
  const expanded = k => open.has(k);
  /** The engine's sentence for a plan that carries nothing, while the draft is still that plan; null once the player builds one. */
  const whyNone = () => (proposed?.plan.why && !cargoTotal() && !draft.purse && !draft.buy.length ? proposed.plan.why : null);

  const titleId = 'panel-outfit-title';
  const scroller = h('div', { class: 'outfit-body' });
  const dialog = h('dialog', { class: 'paper outfit', id: 'panel-outfit', 'aria-labelledby': titleId }, scroller);
  dialog.addEventListener('cancel', e => { e.preventDefault(); onCancel(); });
  dialog.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const stops = qsa('button:not([disabled]):not([tabindex="-1"]), [tabindex="0"], a[href]', dialog).filter(x => x.offsetParent !== null);
    if (!stops.length) return;
    const here = document.activeElement, title = qs('h2', dialog);
    if (!e.shiftKey && here === stops[stops.length - 1]) { e.preventDefault(); stops[0].focus(); }
    else if (e.shiftKey && (here === stops[0] || here === title)) { e.preventDefault(); stops[stops.length - 1].focus(); }
  });

  // ---- what the draft means
  const prices = () => app.view().prices;
  const stock = g => app.state.stock[g] ?? 0;
  const homePrice = g => prices()[home]?.[g]?.p ?? null;
  const carriable = () => Object.keys(stop.sells ?? {}).filter(g => stock(g) > 0 || homeStop?.sells?.[g]);
  const cargoTotal = () => Object.values(draft.cargo).reduce((n, x) => n + x, 0);
  // the sheet never prices a trip itself: checkPlan's cost is the one function `outfit` charges by (MER-72). One check a render:
  // it clones the state, and the cost, the reasons and the estimate line all come from the same answer.
  let memo = null;
  const checked = () => (memo ??= engine.checkPlan(app.state, content, plan()));
  const quote = () => checked().cost;
  const buyNow = () => quote()?.bought ?? 0;
  const outgoing = () => buyNow() + draft.purse;
  const agent = () => (content.agents ?? []).find(a => a.id === draft.agent);
  const qirad = content.city.contracts?.qirad;
  // the way back (ARCH 4.11): an agent who will not go for a wage again, where no qirad can be offered, goes if the house pays the wage first
  const prepayOffered = () => { const a = agent(); return !!a && !qirad?.agentShare && !!refusesOwn(app.state, a, false); };
  const prepayWage = () => engine.prepayCost(app.state, content, engine.routeFor(app.state, content, stopId, agent())?.route.id, draft.agent);
  function plan() {
    const hit = engine.routeFor(app.state, content, stopId);
    const cargo = Object.fromEntries(Object.entries(draft.cargo).filter(([, n]) => n > 0));
    const p = { agent: draft.agent ?? undefined, route: hit?.route.id, cargo, purse: draft.purse, buy: [...draft.buy], contract: draft.contract === 'prepay' ? 'own' : draft.contract };
    if (draft.contract === 'qirad') p.partners = draft.partners;
    if (draft.contract === 'prepay' && prepayOffered()) p.prepay = true;
    return p;
  }
  function sendState() {
    const leg = firstLegState(app, stopId);
    if (!freeAgents(app).length) return { ok: false, reasons: ['Nobody is free to go.'] };
    if (!leg) return { ok: false, reasons: [`No road leads to ${stop.name} yet.`] };
    if (!leg.open) return { ok: false, reasons: [`The road to ${stop.name} is closed until ${leg.next ?? 'later'}.`] };
    const c = checked();
    return { ok: c.ok, reasons: c.reasons };
  }

  // ---- sections
  const section = (id, title, ...body) => h('section', { class: 'step', id: `outfit-${id}`, 'aria-labelledby': `outfit-${id}-h` },
    h('h3', { id: `outfit-${id}-h`, tabindex: '-1' }, title), ...body);
  const changeLink = (id, onclick, what) => h('button', { class: 'change', type: 'button', id: `change-${id}`, 'aria-label': `Change: ${what}`, onclick }, 'Change');
  const summary = (id, text, onclick, what) => h('p', { class: 'summary' }, h('span', { id: `summary-${id}` }, text), ' ', changeLink(id, onclick, what));

  function whoSection() {
    const free = freeAgents(app);
    if (!free.length) {
      const card = (content.agents ?? []).map(a => a.hireCard).filter(Boolean).find(id => app.state.desk.some(p => p.state === 'open' && p.ref === id));
      return section('who', '1. Who goes',
        h('p', { class: 'none', id: 'outfit-nobody' }, card ? 'Hire someone first. ' : 'Agents ask for work at the start of a season.',
          card ? h('a', { href: '#desk', id: 'outfit-hire-link', onclick: e => { e.preventDefault(); onDesk(); } }, 'A card on your desk offers someone.') : null));
    }
    const a = agent();
    if (!expanded('who') && a) return section('who', '1. Who goes', summary('who', `${a.name} (${traitWords(app, a)}).`, () => { open.add('who'); render('outfit-who-h'); }, 'who goes'));
    return section('who', '1. Who goes', h('div', { class: 'agents', role: 'radiogroup', 'aria-labelledby': 'outfit-who-h' },
      free.map(ag => {
        const on = ag.id === draft.agent, trust = app.view().trust[ag.id];
        return h('button', { class: 'agent', type: 'button', role: 'radio', id: `agent-${ag.id}`, dataset: { key: `agent-${ag.id}` }, 'aria-checked': on ? 'true' : 'false',
          tabindex: on || (!draft.agent && ag === free[0]) ? '0' : '-1',
          onclick: () => { draft.agent = ag.id; if (propose(ag.id)) take(proposed.plan); applyAgreed(); render(`agent-${ag.id}`); },
          onkeydown: e => {
            const i = free.indexOf(ag), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
            if (d === undefined) return;
            e.preventDefault();
            const to = free[(i + d + free.length) % free.length];
            draft.agent = to.id; if (propose(to.id)) take(proposed.plan); applyAgreed(); render(`agent-${to.id}`);
          } },
        seal(app, ag.seal),
        h('span', { class: 'agent-text' }, h('strong', null, ag.name), h('span', { class: 'traits' }, traitWords(app, ag)),
          h('span', { class: 'trust' }, `${ag.name} ${trust?.words ?? ''}.`)));
      })));
  }

  function whereSection() {
    const hit = engine.routeFor(app.state, content, stopId);
    const v = app.view();
    if (!hit) {
      const f = firstLegState(app, stopId);
      return section('where', `2. Where: ${stop.name}`, h('p', { class: 'none', id: 'outfit-noroad' },
        f ? `The road to ${stop.name} is closed until ${f.next ?? 'later'}.` : `No road leads to ${stop.name} yet.`));
    }
    const total = `About ${words(hit.seasons)} ${plural(hit.seasons, 'season', 'seasons')} out and back.`;
    if (!expanded('where')) {
      return section('where', `2. Where: ${stop.name}`, summary('where', `${homeStop.name} to ${stop.name}. ${total}`, () => onCancel(), 'where'));
    }
    return section('where', `2. Where: ${stop.name}`,
      h('ol', { class: 'legs' }, hit.route.legs.map((leg, i) => h('li', null,
        `${stopName(content, leg.from)} to ${stopName(content, leg.to)} by ${VESSEL[leg.by] ?? leg.by}, ${words(leg.seasons)} ${plural(leg.seasons, 'season', 'seasons')}. Starts in ${opensWords(leg)}.`,
        i === 0 ? h('span', { class: leg.opens.includes(v.season) ? 'now open' : 'now closed' }, leg.opens.includes(v.season) ? ' Open this season.' : ' Closed this season.') : null))),
      h('p', { class: 'total', id: 'outfit-time' }, total),
      ...hit.warnings.map(w => h('p', { class: 'warn' }, w)));
  }

  /** MER-122 (play b045, a060): money moves in 50s and the estimate in whole loads, so a press could change nothing and look broken.
      True when one more press of the purse would bring home the same loads as now: the sheet then says so. Needs a second check
      of the plan, so it runs only where the purse is on show. */
  function purseFlat() {
    const step = 50, more = draft.purse + step;
    if (!draft.buy.length || more > app.state.money) return false;
    const now = checked().estimate, then = engine.checkPlan(app.state, content, { ...plan(), purse: more }).estimate;
    if (!now || !then) return false;
    const loads = e => Object.values(e.back ?? {}).reduce((n, x) => n + x, 0);
    // MER-159: the same loads is not enough since MER-149: the sheet pays a toll the way the trip does (loads for what the purse cannot pay, change into
    // the purse), so 50 more dinars can change the tolls and the net with the loads home unchanged, and the sheet said "buys nothing" over a line that moved.
    // The words promise that one more press changes nothing the player reads, so the estimate's own line must be the same too.
    return loads(then) === loads(now) && then.line === now.line;
  }

  function carrySection() {
    const goods = carriable();
    const there = prices()[stopId] ?? {};
    const parts = Object.entries(draft.cargo).filter(([, n]) => n > 0).map(([g, n], i, all) =>
      i && unitOf(content, g, 2) === unitOf(content, all[0][0], 2) ? `${n} of ${goodName(content, g)}` : `${n} ${unitOf(content, g, n)} of ${goodName(content, g)}`);
    const line = parts.length ? (parts.length < 2 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`) : 'no goods';
    if (!expanded('carry')) {
      return section('carry', '3. What they carry out', summary('carry', `${cap(line)}${draft.purse ? `, and ${dinars(draft.purse)} to buy with` : ''}.`, () => { open.add('carry'); render('outfit-carry-h'); }, 'what they carry out'));
    }
    const rows = goods.map(g => {
      const have = stock(g), p = homePrice(g), n = draft.cargo[g] ?? 0;
      // MER-132 (play a073): the engine counts the loads the house can pay for, each past the warehouse dearer than the last, with the
      // purse and the other goods already set; money divided by today's price allowed 9 sugar at 396 with 395 in hand
      const max = engine.mostLoads(app.state, content, plan(), g);
      const far = newsTooOld(app.state, content, there[g]?.at) ? null : there[g], guess = expectedPrice(app.state, content, stopId, g);   // too-old news is not shown (MER-164)
      const farText = far?.p == null ? `No news of what ${goodName(content, g)} fetches in ${stop.name}.`
        : `${stop.name} paid ${num(far.p)} (${far.written}, ${far.ageWords}).`;
      const mightText = far?.p == null || !guess ? null : `${cap(goodName(content, g))} might sell for about ${num(guess.p)} there.`;
      return h('li', { class: 'good' },
        h('div', { class: 'good-text' }, h('strong', null, cap(goodName(content, g))),
          h('span', null, `${have} in the warehouse${homeStop?.sells?.[g] && p ? `. More at ${num(p)} ${plural(p, 'dinar', 'dinars')} each in ${homeStop.name}` : ''}.`),
          h('span', { class: 'far' }, farText),
          mightText ? h('span', { class: 'might' }, mightText) : null),
        stepper({ key: `cargo-${g}`, label: `${cap(goodName(content, g))}, ${unitOf(content, g, 2)} to send`, value: Math.min(n, max), min: 0, max: Math.max(max, n),
          text: `${n} ${unitOf(content, g, n)}`, onChange: v2 => { draft.cargo[g] = v2; render(`step-cargo-${g}`); } }));
    });
    const flat = purseFlat();
    return section('carry', '3. What they carry out',
      goods.length ? h('ul', { class: 'goods' }, rows) : h('p', { class: 'none' }, `${stop.name} trades in nothing the house holds or ${homeStop.name} sells.`),
      h('div', { class: 'good purse' },
        h('div', { class: 'good-text' }, h('strong', null, 'Money to buy with on the way'), h('span', null, `The house has ${dinars(app.state.money)}.`),
          flat ? h('span', { class: 'purse-flat', id: 'outfit-purse-flat' }, 'More money buys no more loads until the next whole load.') : null),
        stepper({ key: 'purse', label: 'Money to buy with on the way', value: draft.purse, min: 0, max: Math.max(app.state.money, draft.purse), step: 50, fine: 10, big: 250,
          text: dinars(draft.purse), onChange: v2 => { draft.purse = v2; render('step-purse'); } }),
        typedBox({ key: 'purse', label: 'Money to buy with on the way, typed in dinars', value: draft.purse, say: app.say, onChange: v2 => { draft.purse = v2; render('typed-purse'); } })),
      h('p', { class: 'total', id: 'outfit-total' }, `In all: ${line}${draft.purse ? ` and ${dinars(draft.purse)}` : ''}.`));
  }

  /** The far end's goods the house sells at home too: what could come back. */
  const backGoods = () => Object.keys(stop.sells ?? {}).filter(g => homeStop?.sells?.[g]);
  /** The good the engine's own proposal brings back, else the first the stop offers: what the refusal's "name it" offers as a press. */
  const defaultBack = () => proposed?.plan.buy?.[0] ?? backGoods()[0] ?? null;

  /** The good among `goods` that a refusal's sentence names first ("Porcelain is the best known one from Qus"), or null. */
  const namedBy = (reason, goods) => {
    if (!reason) return null;
    const named = reason.slice(reason.indexOf('none is named.') + 1).toLowerCase();   // the sentence about the best good, not the one before it
    const hits = goods.map(g => ({ g, at: named.indexOf(goodName(content, g)) })).filter(x => x.at >= 0);
    hits.sort((a, b) => a.at - b.at || goodName(content, b.g).length - goodName(content, a.g).length);
    return hits[0]?.g ?? null;
  };

  /** "What they bring back": the goods the stop sells that the house sells at home, each one a press. All the money left after
      selling there buys what is chosen; a plan with money and nothing chosen is refused by the engine, and this part offers the default. */
  function backSection() {
    const there = prices()[stopId] ?? {};
    const goods = backGoods();
    const chosen = draft.buy.filter(g => goods.includes(g));
    const names = chosen.map(g => goodName(content, g));
    // MER-113b: with money in the purse and a good the stop could name, "Nothing" is what the engine refuses, so the line says that
    // instead of promising money home. Without a purse, the goods' own sale comes home as money, as before.
    const needsGood = draft.purse > 0 && !!defaultBack();
    const noneLine = needsGood ? 'Money sent to buy with needs a good to bring back, so choose one.' : 'Whatever the goods sell for comes home as money.';
    const line = names.length ? `${cap(names.join(' and '))}, bought with the money left after selling in ${stop.name}.` : `Nothing: ${noneLine.charAt(0).toLowerCase()}${noneLine.slice(1)}`;
    if (!expanded('back')) {
      return section('back', 'What they bring back', summary('back', line, () => { open.add('back'); render('outfit-back-h'); }, 'what they bring back'));
    }
    const refusal = draft.purse > 0 && !chosen.length ? checked().reasons.find(r => /needs a good to bring back/.test(r)) : null;
    const refused = !!refusal;
    // MER-122: the button offers the good the red line names. The line is the engine's ("Porcelain is the best known one from Qus");
    // the sheet's own default is only the fallback when the line names none of this stop's goods (a059: the button said pepper, the line porcelain).
    const def = namedBy(refusal, goods) ?? defaultBack();
    const rows = goods.map(g => {
      const on = draft.buy.includes(g), far = newsTooOld(app.state, content, there[g]?.at) ? null : there[g], homeP = homePrice(g);
      const farText = far?.p == null ? `No news of what ${goodName(content, g)} costs in ${stop.name}.` : `${stop.name} sold it for ${num(far.p)} (${far.written}, ${far.ageWords}).`;
      return h('li', { class: 'good back-good' },
        h('button', { class: 'back-pick', type: 'button', role: 'checkbox', id: `back-${g}`, dataset: { key: `back-${g}`, good: g }, 'aria-checked': on ? 'true' : 'false',
          onclick: () => { draft.buy = on ? draft.buy.filter(x => x !== g) : [...draft.buy, g]; render(`back-${g}`); } },
        h('strong', null, cap(goodName(content, g))),
        h('span', { class: 'far' }, farText),
        homeP ? h('span', { class: 'might' }, `${homeStop.name} pays about ${num(homeP)} for it now.`) : null,
        g === proposed?.plan.buy?.[0] ? h('span', { class: 'suggested' }, 'The house suggests this one.') : null));
    });
    // MER-113: "Nothing" is a choice with a button of its own, last in the list, which clears every pick. Its class is not
    // `back-pick`, so a press on the first good never lands on it.
    if (goods.length) rows.push(h('li', { class: 'good back-good' },
      h('button', { class: 'back-none', type: 'button', id: 'back-nothing', dataset: { key: 'back-nothing' }, 'aria-pressed': chosen.length ? 'false' : 'true',
        onclick: () => { draft.buy = []; render('back-nothing'); } },
      h('strong', null, 'Nothing'),
      h('span', { class: 'far' }, noneLine))));
    return section('back', 'What they bring back',
      goods.length ? h('ul', { class: 'goods', id: 'outfit-back-goods' }, rows) : h('p', { class: 'none', id: 'outfit-back-none' }, `${stop.name} sells nothing ${homeStop.name} trades in, so what the goods fetch comes home as money.`),
      h('p', { class: 'total', id: 'outfit-back-total' }, line),
      refused && def ? h('p', { class: 'total', id: 'outfit-back-offer' }, `Money to buy with needs a good to bring back. `,
        h('button', { class: 'button', type: 'button', id: 'outfit-back-default', onclick: () => { draft.buy = [def]; render('outfit-back-default'); } }, `Bring back ${goodName(content, def)}`)) : null);
  }

  /** What the trip takes, line by line, from the engine's own pricing: the sum at the foot is what Send takes. */
  function costSheet(cost) {
    if (!cost) return null;
    const rows = [];
    for (const g of cost.goods) {
      const nm = goodName(content, g.good);
      rows.push([`${g.loads} ${unitOf(content, g.good, g.loads)} of ${nm}: ${g.fromWarehouse} from the warehouse${g.bought ? `, ${g.bought} bought in ${homeStop.name}` : ''}`, g.cost]);
    }
    if (draft.purse) rows.push(['Money to buy with on the way', cost.purse]);
    if (cost.partners) rows.push([`Put in by the partners`, -cost.partners]);
    if (cost.wagePaid) rows.push([`${agent()?.name ?? 'The agent'}'s wage, paid first`, cost.wagePaid]);
    const later = [];
    // MER-145 (MER-146's wageWords, play problem 10): the engine's own string says the seasons the wage is for, the one the return paper and the Years pass print
    if (cost.later?.wage) later.push(`${agent()?.name ?? 'The agent'}'s wage is ${cost.later.wageWords ?? `${dinars(cost.later.wagePerSeason)} a season out`}. The house pays it when the trip comes home, about ${dinars(cost.later.wage)} in all.`);   // two sentences (MER-164): the words carry a colon and a reason, so a clause tacked on after them read as garbage
    if (cost.later?.tolls) later.push(`Tolls along the road come to about ${dinars(cost.later.tolls)}, paid from the money and goods sent.`);
    return h('div', { class: 'costs', id: 'outfit-costs' },
      h('p', { class: 'total', id: 'outfit-costs-h' }, h('strong', null, 'What Send takes from the house')),
      h('ul', { class: 'goods', 'aria-labelledby': 'outfit-costs-h' },
        rows.map(([text, n]) => h('li', { class: 'good' }, h('div', { class: 'good-text' }, h('span', null, text)), h('strong', { class: 'amount' }, n < 0 ? `−${dinars(-n)}` : dinars(n))))),
      h('p', { class: 'total', id: 'outfit-cost-total' }, `Send takes ${dinars(cost.total)}. The house has ${dinars(app.state.money)}.`),
      ...later.map(t => h('p', { class: 'total cost-later' }, t)));
  }

  function contractSection() {
    const a = agent(), who = a?.name ?? 'The agent';
    const share = qirad?.agentShare;
    const out = outgoing();
    const ids = ['own', ...(share ? ['qirad'] : []), ...(prepayOffered() ? ['prepay'] : [])];
    const choice = (id, label, text) => h('button', { class: 'contract', type: 'button', role: 'radio', id: `contract-${id}`, dataset: { key: `contract-${id}` },
      'aria-checked': draft.contract === id ? 'true' : 'false', tabindex: draft.contract === id ? '0' : '-1',
      onclick: () => { draft.contract = id; render(`contract-${id}`); remember(); },
      onkeydown: e => {
        const fwd = ['ArrowDown', 'ArrowRight'].includes(e.key), back = ['ArrowUp', 'ArrowLeft'].includes(e.key);
        if ((fwd || back) && ids.length > 1) { e.preventDefault(); const to = ids[(ids.indexOf(id) + (fwd ? 1 : ids.length - 1)) % ids.length]; draft.contract = to; render(`contract-${to}`); remember(); }
      } },
    h('strong', null, label), h('span', null, text));
    const own = choice('own', 'Your own money', 'The house keeps all the profit and carries all the loss.');
    const kids = [own];
    if (share) {
      kids.push(choice('qirad', 'A qirad with partners',
        `A qirad: partners share the cost, and ${who} keeps a share of the profit. ${who} keeps ${shareWords(share)} of the profit. If the cargo is lost, the partners lose their part.`));
    }
    if (ids.includes('prepay')) {
      const wage = prepayWage();
      kids.push(choice('prepay', 'Pay the wage first',
        `${who} will not go for a wage again, because the house did not pay what it promised before. If the house pays the whole trip's wage now${wage ? `, ${dinars(wage)}` : ''}, ${who} will go. A full return, with nothing owed, wins back some of ${who}'s trust.`));
    }
    if (!expanded('contract')) {
      const said = draft.contract === 'qirad' ? `A qirad with partners, who put in ${dinars(Math.min(draft.partnersSet ? draft.partners : Math.floor(out / 2), out))}.`
        : draft.contract === 'prepay' ? 'The house pays the wage first.' : 'Your own money.';
      return section('contract', '4. The contract', summary('contract', said, () => { open.add('contract'); render('outfit-contract-h'); }, 'the contract'));
    }
    const body = [h('div', { class: 'contracts', role: 'radiogroup', 'aria-labelledby': 'outfit-contract-h' }, kids)];
    if (draft.contract === 'qirad') {
      if (!draft.partnersSet) draft.partners = Math.floor(out / 2);
      body.push(h('div', { class: 'good partners' },
        h('div', { class: 'good-text' }, h('strong', null, 'What the partners put in'), h('span', null, `Out of the ${dinars(out)} that goes in money and bought goods.`)),
        stepper({ key: 'partners', label: 'What the partners put in', value: Math.min(draft.partners, out), min: 0, max: out, step: 50, fine: 10, big: 250, text: dinars(Math.min(draft.partners, out)),
          onChange: v2 => { draft.partners = v2; draft.partnersSet = true; render('step-partners'); remember(); } }),
        typedBox({ key: 'partners', label: 'What the partners put in, typed in dinars', value: Math.min(draft.partners, out), say: app.say,
          onChange: v2 => { draft.partners = Math.min(v2, out); draft.partnersSet = true; render('typed-partners'); remember(); } })));
    }
    return section('contract', '4. The contract', ...body);
  }

  // ---- drawing
  function render(focusKey) {
    // MER-124: the control the player is on keeps its place on the screen. A press on a stepper re-lays the whole sheet (the cost and
    // the estimate change), and the focused stepper jumped from y=566 to y=292 (play b045); the sheet is scrolled back by however far
    // the control moved, and the control takes the focus without scrolling the dialog a second time.
    const anchorTop = () => { const e = focusKey && (document.getElementById(focusKey) ?? qs(`[data-key="${focusKey}"]`, dialog)); return e?.isConnected ? e.getBoundingClientRect().top : null; };
    const before = anchorTop();
    memo = null;
    if (draft.contract === 'prepay' && !prepayOffered()) draft.contract = 'own';
    // the partners' share is settled before the plan is checked, so the reasons and the estimate answer the plan that is shown
    // (set after the check, a qirad's first render said "say how much" while the number beside it was already half)
    if (draft.contract === 'qirad') {
      const out = outgoing();
      draft.partners = draft.partnersSet ? Math.min(draft.partners, out) : Math.floor(out / 2);
      memo = null;
    }
    const a = agent(), s = sendState();
    const label = a ? `Send ${a.name} to ${stop.name}` : `Send someone to ${stop.name}`;
    // the line under Send is the engine's (estimate().line) for the plan as it stands; a plan the engine refuses has no estimate
    const est = checked().estimate;
    // MER-117: a road too long to come home before the years skip is settled by `jump` at the prices the party left with; the figure above
    // is already worked out that way, and this says so in one sentence (estimate().settledAtJump)
    const settled = est?.yearsFirst && a   // MER-145: yearsFirst is the years passing while the party is still out; settledAtJump is also true when it is home first
      ? h('p', { class: 'estimate settled', id: 'outfit-settled' }, `The years pass before ${a.name} is home: the house will be paid at the prices ${a.name} left with.`) : null;
    const send = h('button', { class: 'button primary send', type: 'button', id: 'outfit-send', dataset: { key: 'outfit-send' }, 'aria-disabled': s.ok ? 'false' : 'true',
      'aria-describedby': `outfit-estimate${settled ? ' outfit-settled' : ''} outfit-reasons`, onclick: () => doSend() }, label);
    const estimate = h('p', { class: 'estimate', id: 'outfit-estimate' }, est ? est.line : 'The estimate comes when the plan can be sent.');
    const reasons = h('div', { class: 'reasons', id: 'outfit-reasons' }, s.ok ? null : s.reasons.map(r => h('p', null, r)));
    // the sheet tells the one-press player what is on it, once
    const none = whyNone();
    const lead = none ? h('p', { class: 'lead why', id: 'outfit-why' }, none)
      : h('p', { class: 'lead', id: 'outfit-lead' }, `Everything is filled in. Press Send, or change a line.`);
    // MER-132 (play c008): the Send bar is outside the scrolling part, a flex child under it, so nothing scrolled in the sheet can lie under it and a tap on
    // a stepper never lands on Send. It used to stick over the foot of the dialog's own scroll. The scrolling part is made once and kept in the
    // page, so a render replaces what is in it and leaves its scroll position where it was.
    scroller.replaceChildren(
      h('h2', { id: titleId, tabindex: '-1' }, `Outfit an expedition to ${stop.name}`),
      ...[lead, whoSection(), whereSection(), carrySection(), backSection(), costSheet(quote()), first ? null : contractSection()].filter(Boolean));
    qs('.send-row', dialog)?.remove();
    dialog.append(h('div', { class: 'send-row' }, estimate, settled, reasons, h('div', { class: 'panel-actions' },
      h('button', { class: 'button', type: 'button', id: 'outfit-cancel', onclick: () => onCancel() }, 'Back to the map'), send)));
    if (focusKey) {
      const el = document.getElementById(focusKey) ?? qs(`[data-key="${focusKey}"]`, dialog);
      if (el && before !== null) {
        el.focus({ preventScroll: true });
        scroller.scrollTop += el.getBoundingClientRect().top - before;
      } else el?.focus();
    }
  }

  function doSend() {
    if (sending) return;
    const s = sendState();
    if (!s.ok) { app.say(s.reasons.join(' ')); return; }
    const a = agent();
    sending = true;
    try { app.act(st => engine.outfit(st, content, plan())); }
    catch (e) { sending = false; qs('#outfit-reasons', dialog).replaceChildren(...(e.reasons ?? [e.message]).map(r => h('p', null, r))); return; }
    onSent({ agent: a, stop });
  }

  render(null);
  if (byCard) remember();
  return { dialog, render, destroy() { dialog.remove(); } };
}
