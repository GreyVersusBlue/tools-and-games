    const FRACS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], GAPS = [4, 8, 12, 18, 24, 30, 36, 44, 52, 60, 70, 80, 90], FAR = 90;
// The map table (DESIGN 4.7): the A03 still with the stops, roads and expeditions drawn over it
// by the game, the price board, and the way into outfitting. Stop positions come from
// map-cairo-geo.json in the picture's own pixels and are placed as percentages of the shown
// picture, so the layer is the same size as the picture at every frame. The engine owns every
// rule; this file asks it (view, routeFor) and draws the answer.
import { h, qs, qsa } from '../dom.js';
import * as engine from '../../engine/index.js';
import { dinars } from './paper.js';
import { legSeasons } from '../../engine/agents.js';
import { createOutfit, firstLegState, freeAgents, stopOf, stopName, cap } from './outfit.js';

const NEAR = 48;                 // a press goes to the closest stop within this many px (DESIGN 4.7)
const TOAST_MS = 5000;           // how long the set-out toast stays
const CLUSTER_BELOW = 700;       // px of screen width under which close stops show as one label
const geoUrl = new URL('../../../assets/art/map-cairo-geo.json', import.meta.url);
let geoPromise = null;
const loadGeo = () => (geoPromise ??= fetch(geoUrl).then(r => r.json()));

/** The picture's pixel for a latitude and longitude, by bilinear steps over the geo file's own grid.
    Only for a stop the geo file does not list (a placeholder file lacked Famagusta). */
function project(geo, lat, lon) {
  const { lats, lons } = geo.grid, at = (list, v) => {
    const i = list.findIndex((a, k) => k === list.length - 1 || (v - a) * (v - list[k + 1]) <= 0);
    const j = Math.min(i + 1, list.length - 1);
    return [i, j, list[i] === list[j] ? 0 : (v - list[i]) / (list[j] - list[i])];
  };
  const [r0, r1, tr] = at(lats, lat), [c0, c1, tc] = at(lons, lon), g = (r, c) => geo.grid.xy[r][c];
  const mix = (a, b, t) => a + (b - a) * t;
  const top = [mix(g(r0, c0)[0], g(r0, c1)[0], tc), mix(g(r0, c0)[1], g(r0, c1)[1], tc)];
  const bot = [mix(g(r1, c0)[0], g(r1, c1)[0], tc), mix(g(r1, c0)[1], g(r1, c1)[1], tc)];
  return { x: mix(top[0], bot[0], tr), y: mix(top[1], bot[1], tr) };
}

/** The sides a label may sit on, tried in this order after the one stops.json names (DESIGN 4.7).
    dx, dy: pixels from the dot's centre; ax, ay: the share of the label's own width and height
    to pull back by, so a label on the left of its dot ends at the dot and one above it stands on it. */
const SIDES = {
  right: { dx: 12, dy: 0, ax: 0, ay: -0.5 }, left: { dx: -12, dy: 0, ax: -1, ay: -0.5 },
  above: { dx: 0, dy: -11, ax: -0.5, ay: -1 }, below: { dx: 0, dy: 11, ax: -0.5, ay: 0 },
  'above-right': { dx: 8, dy: -8, ax: 0, ay: -1 }, 'below-right': { dx: 8, dy: 8, ax: 0, ay: 0 },
  'above-left': { dx: -8, dy: -8, ax: -1, ay: -1 }, 'below-left': { dx: -8, dy: 8, ax: -1, ay: 0 },
  // MER-145: beside the dot but a hand higher or lower, for a crowd where the plain side misses a neighbour's label by a pixel (Aleppo at 1366, above Damascus)
  'right-up': { dx: 12, dy: -9, ax: 0, ay: -0.5 }, 'right-down': { dx: 12, dy: 9, ax: 0, ay: -0.5 },
  'left-up': { dx: -12, dy: -9, ax: -1, ay: -0.5 }, 'left-down': { dx: -12, dy: 9, ax: -1, ay: -0.5 },
};
const ANCHOR_AX = { start: 0, middle: -0.5, end: -1 };
const MAX_AWAY = 36;             // MER-137, MER-147: px from a dot's centre to the nearest edge of its label, in every tier; further and the label reads as another stop's
const CAPTION_AWAY = 90;         // MER-147: px from a token's piece to the nearest edge of its caption, never more (play a016, a092: a stack's lay 190 px away, by Gao)
const GAP = 3;                   // px kept clear around a label, so two never touch
const hits = (a, b) => a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP;
const away = (r, c) => Math.hypot(Math.max(r.left - c.x, 0, c.x - r.right), Math.max(r.top - c.y, 0, c.y - r.bottom));
const inside = (a, f) => a.left >= f.left && a.right <= f.right && a.top >= f.top && a.bottom <= f.bottom;

/** When the soonest expedition of a group is expected home, in words ("Winter 1325"): the engine's own answer, view().homeBy. */
function homeBy(app, list) {
  const by = app.view().homeBy ?? {};
  const best = list.map(x => by[x.id]).filter(Boolean).sort((p, q) => p.in - q.in)[0];
  return best?.season ?? 'a season not yet known';
}

/** app: the page's app object. nav: { toDesk(), openOutfit() }. Returns { el, key, draw, hasDraft,
    showOutfit, hideOutfit, destroy }. */
/** MER-122: why the list of best trades is empty, in the house's terms; the engine's list is empty for four reasons (MER-121) and the
    line used to say only the third. In the order a player can mend them: nobody free, too little money, no news, nothing pays.
    `app` needs `content` and `state`; `v` is its view(). { id, text } */
export function noTradesWhy(app, v) {
  const home = app.content.city.home;
  if (!freeAgents(app).length) return { id: 'nobody', text: 'Nobody is free to go, so no trade is listed. Agents ask for work at the start of a season.' };
  const homePrices = Object.entries(v.prices[home] ?? {}).map(([g, p]) => [g, p?.p]).filter(([, p]) => p != null);
  const loadCost = Math.min(...homePrices.map(([, p]) => p));
  const stocked = homePrices.some(([g]) => (app.state.stock[g] ?? 0) > 0);
  if (!stocked && Number.isFinite(loadCost) && v.money < loadCost) return { id: 'money', text: `The house has too little money for even one load (${dinars(loadCost)}), so no trade is listed.` };
  const news = Object.entries(v.prices).some(([stopId, goods]) => stopId !== home && Object.values(goods ?? {}).some(p => p?.p != null));
  if (!news) return { id: 'news', text: 'The house has no news yet of what goods sell for in other stops. Letters from far stops arrive late.' };
  return { id: 'pays', text: 'The house knows the prices in other stops, and no trade the house can make pays after the road and the wage. Check again when a letter brings new prices.' };
}

export function createMap(app, nav) {
  const { content } = app;
  const home = content.city.home;
  const stops = content.stops ?? [];
  let geo = null;                  // loaded once; the picture's pixel positions
  const firstStop = content.city.firstStop ?? 'damascus';   // the stop the first expedition's card names (desk.js reads it the same way)
  let selected = stops.some(s => s.id === firstStop) ? firstStop : (engine.destinations(app.state, content)[0]?.stop ?? stops.find(s => s.id !== home)?.id ?? home);
  let lit = selected;              // the listbox's highlighted option; Enter makes it the selected one
  let zoom = null;                 // a cluster id while it is shown as an inset
  let outfit = null;               // { stopId, view } while the sheet is open
  let opener = null;
  let typed = '', typedAt = 0;
  let pressing = false;            // a pointer is down on the stop list
  const pos = {};                  // stop id -> { x, y } in percent of the picture
  let gone = false;                // destroy() ran, so an answer that arrives late draws nothing
  /** What the map calls a group of close stops: city.json's `clusters`, else the id read as words. */
  const clusterName = id => content.city.clusters?.[id] ?? cap(String(id).replace(/-/g, ' '));

  const asset = app.art.get('map-cairo');
  const img = h('img', { class: 'map-img', src: `assets/art/${asset?.file ?? 'map-cairo.webp'}`, alt: asset?.alt ?? 'A map of the lands around Cairo.', decoding: 'async', fetchpriority: 'high' });
  // The picture is 16:9 and the stage is not, so bands are left above and below (or beside) it. The same
  // file, blurred and dimmed, fills them: the table reads as full height and no stop moves (MER-71, finding 11).
  const fill = h('img', { class: 'map-fill', src: img.getAttribute('src'), alt: '', 'aria-hidden': 'true', decoding: 'async' });
  const roads = h('svg', { class: 'map-roads', 'aria-hidden': 'true', viewBox: '0 0 1920 1080', preserveAspectRatio: 'none' });
  roads.setAttribute('focusable', 'false');
  const layer = h('div', { class: 'map-layer' });
  const frame = h('div', { class: 'map-frame', id: 'map-frame' }, img, roads, layer);
  const unzoom = h('button', { class: 'button map-unzoom', type: 'button', id: 'map-unzoom', hidden: true, onclick: () => { setZoom(null); focusDetails(); } }, 'Show the whole map');
  const stage = h('div', { class: 'map-stage' }, fill, frame, unzoom);
  const toast = h('p', { class: 'map-toast', id: 'map-toast', hidden: true });

  const date = h('p', { class: 'date', id: 'map-date' });
  const money = h('p', { class: 'money', id: 'map-money' });
  const bar = h('header', { class: 'map-bar' }, h('div', { class: 'bar-date' }, date), money,
    h('button', { class: 'button', type: 'button', id: 'map-desk-top', onclick: () => leave() }, 'Back to the desk'));

  const boardTitle = h('h2', { class: 'board-title', id: 'board-title', tabindex: '-1' });
  // MER-193 (M4h play 2 problem 17, c070-three-next): a phone hides the captions, and nothing said who was in the "3". Under the phone's map a line names each stack's parties.
  const stackKey = h('p', { class: 'map-stacks', id: 'map-stacks', hidden: true });
  const list = h('div', { class: 'stoplist', id: 'stoplist', role: 'listbox', tabindex: '0', 'aria-label': 'Stops',
    onkeydown: e => listKey(e),
    // MER-131: a press focuses the list, and the focus handler used to scroll the lit row to the top, which moved the row from under the
    // pointer before the click landed (a low row took two presses). A pointer focus leaves the scroll alone; a key's focus still scrolls.
    onpointerdown: () => { pressing = true; setTimeout(() => { pressing = false; }, 500); },
    onfocus: () => { lit = selected; markLit(!pressing); } });
  const pricesBtn = h('button', { class: 'button prices-open', type: 'button', id: 'btn-prices', 'aria-haspopup': 'dialog', onclick: () => openPrices() });
  const pricesBox = h('div', { class: 'prices-box', id: 'prices-box' });
  const reason = h('p', { class: 'reason', id: 'outfit-open-reason' });
  const outfitBtn = h('button', { class: 'button primary', type: 'button', id: 'btn-outfit', 'aria-describedby': 'outfit-open-reason', onclick: () => pressOutfit() });
  const board = h('aside', { class: 'board', id: 'board', 'aria-label': 'Prices and stops' },
    toast,
    h('div', { class: 'board-body', id: 'board-body' }, stackKey, boardTitle, list, pricesBtn, pricesBox),
    h('div', { class: 'board-actions' }, reason, outfitBtn,
      h('button', { class: 'button', type: 'button', id: 'map-desk', onclick: () => leave() }, 'Back to the desk')));
  const el = h('main', { class: 'map-screen', id: 'screen-map' }, bar, stage, board);
  // MER-124: the set-out toast lives in the board, in the flow above its buttons, where it covers no stop, label or token at any frame
  // (it was fixed over the picture and sat on the labels on a phone). The first press anywhere on the table dismisses it.
  el.addEventListener('click', () => hideToast(), true);   // MER-138: on the click, not the press: the board moves up when the note goes, and a press that moved it left the tap on the row below

  // ---- what the player can do with a stop
  function outfitState(stopId) {
    if (stopId === home) return { ok: false, reason: `${stopName(content, home)} is where your house is. Choose another stop.` };
    if (!freeAgents(app).length) return { ok: false, reason: 'Nobody is free to go. Agents ask for work at the start of a season.' };
    const f = firstLegState(app, stopId);
    if (!f) return { ok: false, reason: `No road leads to ${stopName(content, stopId)} yet.` };
    if (!f.open) return { ok: false, reason: `The road to ${stopName(content, stopId)} is closed until ${f.next ?? 'later'}.` };
    return { ok: true, reason: '' };
  }
  function pressOutfit() {
    const s = outfitState(selected);
    if (!s.ok) { app.say(s.reason); return; }
    nav.openOutfit(selected);
  }

  // ---- the stops on the picture
  const small = () => matchMedia(`(max-width: ${CLUSTER_BELOW - 1}px)`).matches;
  const clusterOf = id => stopOf(content, id)?.cluster ?? null;
  const members = c => stops.filter(s => s.cluster === c);
  const clusters = () => [...new Set(stops.map(s => s.cluster).filter(c => c && members(c).length > 1))];
  const grouped = () => small() && !zoom;

  function setZoom(c) {
    zoom = c;
    drawMap();
    qs('#map-unzoom', el).hidden = !c;
    app.say(c ? `${clusterName(c)}, ${members(c).length} stops, shown larger.` : 'The whole map.');
    if (c) { const m = members(c)[0]; if (!clusterOf(selected) || clusterOf(selected) !== c) select(m.id, { keepFocus: true }); }
  }

  /** Where the button that shows the whole map stands (MER-190): a corner of the stage, in the order top left, top right, foot left, foot right, the first where it
      covers no dot and no piece (a dot with a hand's breadth round it); failing all four, the one that covers least. It is data-corner for the css. */
  function placeUnzoom() {
    if (unzoom.hidden) { unzoom.removeAttribute('data-corner'); return; }
    unzoom.removeAttribute('data-corner');
    const sr = stage.getBoundingClientRect(), fr = frame.getBoundingClientRect();
    const clip = { left: Math.max(fr.left, sr.left), right: Math.min(fr.right, sr.right), top: Math.max(fr.top, sr.top), bottom: Math.min(fr.bottom, sr.bottom) };
    const w = unzoom.offsetWidth, hgt = unzoom.offsetHeight, m = parseFloat(getComputedStyle(unzoom).left) || 16;
    const obstacles = [...qsa('.dot', layer).map(n => ({ r: n.getBoundingClientRect(), pad: 4 })), ...qsa('.token-piece', layer).map(n => ({ r: n.getBoundingClientRect(), pad: 2 }))]
      .filter(o => o.r.right > clip.left && o.r.left < clip.right && o.r.bottom > clip.top && o.r.top < clip.bottom);
    let best = null;
    for (const c of ['tl', 'tr', 'bl', 'br']) {
      const left = c[1] === 'l' ? sr.left + m : sr.right - m - w, top = c[0] === 't' ? sr.top + m : sr.bottom - m - hgt, b = { left, right: left + w, top, bottom: top + hgt };
      const covered = obstacles.filter(o => b.left < o.r.right + o.pad && o.r.left - o.pad < b.right && b.top < o.r.bottom + o.pad && o.r.top - o.pad < b.bottom).length;
      if (!best || covered < best.covered) best = { c, covered };
      if (!covered) break;
    }
    if (best.c !== 'tl') unzoom.dataset.corner = best.c;
  }

  /** The map's own edge in percent of the picture: the geo file's grid corners (lat 48 to 5, lon -10 to 80), drawn in by the width of the frame's inner wall
      (MER-190; in 1920 px: 24 at the left, 8 at the right, 10 at the top, 8 at the foot, measured on the picture). `left(y)` and `right(y)` lean with the picture. */
  function mapEdge() {
    const g = geo.grid.xy, last = g.length - 1, tl = g[0][0], tr = g[0][g[0].length - 1], bl = g[last][0], br = g[last][g[last].length - 1];
    const along = (a, b, y) => a[0] + (b[0] - a[0]) * ((y * 10.8 - a[1]) / (b[1] - a[1]));
    return { top: Math.max(tl[1], tr[1]) / 10.8 + 10 / 10.8, bottom: Math.min(bl[1], br[1]) / 10.8 - 8 / 10.8,
      left: y => (along(tl, bl, y) + 24) / 19.2, right: y => (along(tr, br, y) - 8) / 19.2 };
  }

  /** Where tokens, dots and labels go and how big the inset is. */
  function drawMap() {
    if (!geo) return;
    const v = app.view();
    // MER-145 (play a038, a093): the seasons a leg takes are the agent's own (a careful agent rides a long leg a season longer, agents.js legSeasons), and
    // `left` counts down from that number. Read against the leg's own length, a careful agent's first season out gave 1 - 3/2 < 0, which drew him at
    // Cairo a season after he had left.
    const seasonsOf = (x, leg) => legSeasons(content.agents.find(ag => ag.id === x.agent), leg);
    let k = 1, tx = 0, ty = 0;
    if (zoom) {
      const ps = members(zoom).map(s => pos[s.id]);
      const xs = ps.map(p => p.x), ys = ps.map(p => p.y);
      const w = Math.max(...xs) - Math.min(...xs), hgt = Math.max(...ys) - Math.min(...ys);
      k = Math.min(6, 55 / Math.max(w, hgt * 16 / 9, 9));
      // MER-188: the picture carries its own wooden frame, seen at a slant. MER-190: the view stays inside the map's own edge, the quadrilateral of the geo
      // file's four grid corners drawn in a little (the frame's inner wall is a dark band 20 px wide at the left of the 1920 px picture, and less at the other
      // sides), not inside a level box: the sides lean, 8 percent in at the top left of the picture and 5 at its foot, so a view centred on Walata and Gao
      // showed a sliver of the wall at its top left (7 px on a phone). A view too big to fit sits in the middle (at k = 6 none is).
      // At the wide frames the picture is shown --crop times larger than the pane and the pane clips it, so the stage shows only the middle of the frame: it is that part
      // that has to lie inside the edge, and the view is centred so that it does (a zoom made on a phone and grown, as a tablet turns, would otherwise slide Walata out of it)
      const edge = mapEdge(), seenX = frame.clientWidth && stage.clientWidth < frame.clientWidth ? stage.clientWidth / frame.clientWidth : 1;
      const seenY = frame.clientHeight && stage.clientHeight < frame.clientHeight ? stage.clientHeight / frame.clientHeight : 1;
      const inside = (c, lo, hi, half) => lo + half > hi - half ? (lo + hi) / 2 : Math.min(Math.max(c, lo + half), hi - half);
      const halfX = 50 / k * seenX, halfY = 50 / k * seenY;
      const cy = inside((Math.min(...ys) + Math.max(...ys)) / 2, edge.top, edge.bottom, halfY);
      const cx = inside((Math.min(...xs) + Math.max(...xs)) / 2, edge.left(cy - halfY), edge.right(cy - halfY), halfX);   // both sides lean outward going down, so the view's top is where they are nearest
      tx = 50 - k * cx; ty = 50 - k * cy;
    }
    layer.style.setProperty('--k', String(k));
    layer.style.transform = zoom ? `translate(${tx}%, ${ty}%) scale(${k})` : 'none';
    // MER-188: the picture, the roads and the layer move as one. The picture was left out (MER-44 to MER-181), so a zoomed group's dots, names and
    // parties scaled away from the map they stand on. The frame clips all three.
    roads.style.transform = layer.style.transform;
    img.style.transform = layer.style.transform;
    qs('#map-unzoom', el).hidden = !zoom;

    // roads: one line for each pair of stops a leg joins; dashed madder when closed this season
    const seen = new Map();
    for (const r of content.routes ?? []) for (const leg of r.legs) {
      const key = [leg.from, leg.to].sort().join('|');
      const open = leg.opens.includes(v.season);
      const was = seen.get(key);
      seen.set(key, { from: leg.from, to: leg.to, open: was ? was.open || open : open });
    }
    const svg = [...seen.values()].filter(l => pos[l.from] && pos[l.to]).map(l => {
      const a = pos[l.from], b = pos[l.to];
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', a.x * 19.2); line.setAttribute('y1', a.y * 10.8); line.setAttribute('x2', b.x * 19.2); line.setAttribute('y2', b.y * 10.8);
      line.setAttribute('class', `road ${l.open ? 'open' : 'closed'}`);
      line.dataset.from = l.from; line.dataset.to = l.to;
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      return line;
    });
    roads.replaceChildren(...svg);

    const out = [];
    const grp = grouped() ? clusters() : [];
    const drawn = new Set();
    const pairs = [];              // each dot with its label, for placeLabels
    for (const s of stops) {
      if (grp.includes(s.cluster)) {
        if (drawn.has(s.cluster)) continue;
        drawn.add(s.cluster);
        const ms = members(s.cluster), x = ms.reduce((n, m) => n + pos[m.id].x, 0) / ms.length, y = ms.reduce((n, m) => n + pos[m.id].y, 0) / ms.length;
        // MER-137: the group that holds the house says so in its label, since the house's own label is not drawn inside it (c006b: Cairo had none)
        const named = ms.some(m => m.id === home) ? `${stopName(content, home)}, ${clusterName(s.cluster)}` : clusterName(s.cluster);
        const dot = h('span', { class: 'dot cluster', role: 'img', 'aria-label': `${named}, ${ms.length} stops`, style: `left:${x}%;top:${y}%`, dataset: { cluster: s.cluster } });
        const label = h('span', { class: 'stop-label cluster-label', 'aria-hidden': 'true', style: `left:${x}%;top:${y}%`, dataset: { cluster: s.cluster, ...(ms.some(m => m.id === home) ? { keep: '1' } : {}) } }, `${named}: ${ms.length} stops`);
        const lead = h('span', { class: 'stop-leader', 'aria-hidden': 'true', hidden: true, style: `left:${x}%;top:${y}%` });
        out.push(lead, dot, label); pairs.push({ dot, label, lead, side: null, rank: ms.some(m => m.id === home) ? 0 : 1 });
        continue;
      }
      // The dot names the stop to a screen reader even when its label is hidden for want of room
      const p = pos[s.id], lab = s.label ?? { dx: 12, dy: 0, anchor: 'start' };
      const dot = h('span', { class: `dot${s.id === home ? ' home' : ''}${s.id === selected ? ' on' : ''}`, role: 'img', 'aria-label': s.name, tabindex: '-1', style: `left:${p.x}%;top:${p.y}%`, dataset: { stop: s.id } });
      const label = h('span', { class: `stop-label${s.id === home ? ' home' : ''}${s.id === selected ? ' on' : ''}`, 'aria-hidden': 'true', style: `left:${p.x}%;top:${p.y}%`, dataset: { stop: s.id, ...(s.id === home ? { keep: '1' } : {}) } }, s.name);
      const lead = h('span', { class: 'stop-leader', 'aria-hidden': 'true', hidden: true, style: `left:${p.x}%;top:${p.y}%` });
      out.push(lead, dot, label);
      pairs.push({ dot, label, lead, side: { dx: lab.dx, dy: lab.dy, ax: ANCHOR_AX[lab.anchor] ?? 0, ay: -0.5 }, rank: s.id === home ? 0 : 2 });   // MER-147: the order labels choose in is the same whatever is selected or where a party stands, so a label's place depends only on what lies near it
    }
    // expeditions as tokens (MER-137). A token's place is the trip's own: the stop it stands on, or the fraction of its leg done, and nothing
    // the player has open (a selected stop, a free agent, a label) moves it. Parties that stand on one stop, whatever road each is about to
    // take, are one token with a count; so are parties at one place on one leg.
    const groups = new Map();
    for (const x of app.state.expeditions) {
      const route = content.routes.find(r => r.id === x.route);
      const leg = route?.legs[x.leg];
      if (!leg || !pos[leg.from] || !pos[leg.to]) continue;
      const total = seasonsOf(x, leg), done = x.status === 'out' ? Math.max(0, Math.min(1, 1 - x.left / total)) : 0;
      const frac = Math.round(done * 20) / 20;
      const key = frac === 0 ? `@${leg.from}` : `${leg.from}>${leg.to}@${frac}`;
      if (!groups.has(key)) groups.set(key, { leg, frac, list: [] });
      groups.get(key).list.push(x);
    }
    // MER-145 (play a025, a072): pieces closer than their own size are one stack, never a smudge of two. Two parties that are not at one place but
    // at places a piece's width apart (one just out of Cairo on one road and one setting out on another) merge into one token with a count, standing
    // at the middle of their places. The distance is in screen px, so it is the same test at every frame and zoom.
    const size = parseFloat(getComputedStyle(el).getPropertyValue('--token')) || 64;
    const wide = frame.clientWidth * k / 100, tall = frame.clientHeight * k / 100;
    const place = g => ({ x: pos[g.leg.from].x + (pos[g.leg.to].x - pos[g.leg.from].x) * g.frac, y: pos[g.leg.from].y + (pos[g.leg.to].y - pos[g.leg.from].y) * g.frac });
    // where a stack's piece stands on screen: a party still on its stop stands beside the dot, a piece's half-width and a gap along its road (placeLabels)
    const where = g => {
      const px = { x: g.x * wide, y: g.y * tall };
      if (!g.start) return px;
      const a = pos[g.leg.from], b = pos[g.leg.to], dx = (b.x - a.x) * wide, dy = (b.y - a.y) * tall, len = Math.hypot(dx, dy) || 1, d = Math.min(size / 2 + 6, len * 0.35);
      return { x: px.x + dx / len * d, y: px.y + dy / len * d };
    };
    // MER-193 (M4h play 2 problem 17, c031-map3, c070-three-next, b052-sent): the rule. Parties share one piece only when each of them, drawn alone at its own place,
    // would have its piece touch every other's: their pieces' centres less than one piece's width apart on screen. That is parties at one stop (whatever road each
    // is about to take, when the stop's dot leaves them no room apart) or so close that two pieces would lie on each other. A stack is never built by chaining: a
    // merged pair was compared again from its middle, so a third party a piece's width from that middle joined it though it was two widths from the first.
    let stacks = [...groups.values()].map(g => { const one = { ...g, ...place(g), start: g.frac === 0 }; return { ...one, parts: [one] }; });
    const touch = (a, b) => a.parts.every(p => b.parts.every(q => { const pa = where(p), pb = where(q); return Math.hypot(pa.x - pb.x, pa.y - pb.y) < size; }));
    if (wide && tall) {
      for (let merged = true; merged;) {
        merged = false;
        outer: for (let i = 0; i < stacks.length; i++) for (let j = i + 1; j < stacks.length; j++) {
          const a = stacks[i], b = stacks[j];
          if (!touch(a, b)) continue;
          const n = a.parts.length + b.parts.length, wa = a.parts.length / n;
          stacks.splice(j, 1);
          stacks[i] = { ...a, list: [...a.list, ...b.list], parts: [...a.parts, ...b.parts], x: a.x * wa + b.x * (1 - wa), y: a.y * wa + b.y * (1 - wa), start: a.start && b.start };
          merged = true; break outer;
        }
      }
    }
    // MER-193: two pieces that may not share (their parties do not all touch) can still lie closer than a piece's width, and a smudge of two is what MER-145
    // forbids. Each such pair is pushed apart along the line between them, each half the shortfall, until no two are closer than a piece's width (a few
    // passes; a pair at one point parts sideways). A piece so moved is at most about half a piece from its trip's own place.
    if (wide && tall) {
      for (let pass = 0; pass < 12; pass++) {
        let moved = false;
        for (let i = 0; i < stacks.length; i++) for (let j = i + 1; j < stacks.length; j++) {
          const a = stacks[i], b = stacks[j], pa = where(a), pb = where(b);
          let dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.hypot(dx, dy);
          if (d >= size - 0.5) continue;
          if (d < 0.01) { dx = 1; dy = 0; d = 1; }
          const push = (size - d) / 2 + 0.5, ux = dx / d * push, uy = dy / d * push;
          a.x -= ux / wide; a.y -= uy / tall; b.x += ux / wide; b.y += uy / tall;
          moved = true;
        }
        if (!moved) break;
      }
    }
    for (const g of stacks) {
      const x = g.x, y = g.y;
      const first = g.list[0], agent = content.agents.find(ag => ag.id === first.agent), n = g.list.length;
      const tok = app.art.get(`token-${g.leg.by}`) ?? app.art.get('token-caravan');
      // a caption names each agent and the season that agent is due home (MER-131); a stack lists them, one line each (MER-137)
      const who = e => `${content.agents.find(ag => ag.id === e.agent)?.name ?? 'An agent'}, home about ${homeBy(app, [e])}`;
      const seal = e => { const ag = content.agents.find(q => q.id === e.agent), art = ag && app.art.get(ag.seal); return art ? h('img', { class: 'token-seal', src: `assets/art/${art.file}`, alt: '', width: 20, height: 20 }) : null; };
      const spoken = n === 1 ? who(first) : `${n} expeditions: ${g.list.map(who).join('; ')}`;
      const caption = n === 1
        ? h('p', { class: 'token-label', 'aria-hidden': 'true' }, seal(first), who(first))
        : h('p', { class: 'token-label token-stack', 'aria-hidden': 'true' }, h('span', { class: 'token-head' }, `${n} expeditions`),
          ...g.list.map(e => h('span', { class: 'token-line' }, seal(e), who(e))));
      out.push(h('div', { class: 'token', role: 'img', 'aria-label': spoken, style: `left:${x}%;top:${y}%`, dataset: { expedition: g.list.map(e => e.id).join(' '), count: String(n), from: g.leg.from, to: g.leg.to, ...(g.start ? { start: '1' } : {}) } },
        h('span', { class: 'token-leader', 'aria-hidden': 'true' }),
        h('div', { class: 'token-piece' }, h('img', { src: `assets/art/${tok.file}`, alt: '', width: 64, height: 64 }), n > 1 ? h('span', { class: 'token-count' }, String(n)) : null),
        caption));
    }
    layer.replaceChildren(...out);
    const both = names => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    const keyed = stacks.filter(g => g.list.length > 1).map(g => `The ${g.list.length} on the map: ${both(g.list.map(e => content.agents.find(ag => ag.id === e.agent)?.name ?? 'an agent'))}.`);
    stackKey.textContent = keyed.join(' ');
    stackKey.hidden = !small() || !keyed.length;
    placeLabels(pairs);
  }

  /** Put each caption beside its token and each label beside its dot, so that every name shows (DESIGN 4.7, MER-137, MER-147).
      A token never moves for a label: its place is the trip's own, a stop or a fraction of a leg (drawMap). So the tokens' pieces are the
      fixed furniture, and the rest is placed round them in this order, each step the same for the same state whatever is selected or free:
      1. each label takes a side of its dot where it overlaps no other label, no dot and no token piece; failing that one that covers a
         piece (a label is drawn above tokens, so the name still reads), never another label, never another stop's dot, and never further
         than MAX_AWAY px from its own. Cairo's label chooses first and alone has a last resort that may cover a dot. A label that fits
         nowhere is hidden and its dot keeps the name. The order is fixed (the house, then the stops as listed), so a label's place changes
         only when something near it does (play c007, c021: Famagusta's and Cairo's moved between seasons on a phone). MER-170: a label keeps the
         place it has with nobody out unless a piece, a stack's number, a caption or a dot is on it, and one that must give it up takes the nearest
         free place to it, not the first in the list (see the note above `run`).
      2. each token's caption takes the first of the places round its piece, out to CAPTION_AWAY px, that covers no dot, label, piece or
         caption and whose leader crosses no label; failing that the place that covers least, and the labels are placed again round it. A
         caption is never dropped where a frame shows captions at all (a phone's css hides them; its token still has the name as its
         accessible name). */
  function placeLabels(pairs) {
    const fr = frame.getBoundingClientRect();
    if (!fr.width || !fr.height) return;
    // MER-145: the picture is shown larger than the pane at the wide frames (css --crop), so its edge may lie outside the stage: a label or caption
    // must be whole in what shows
    const sr = stage.getBoundingClientRect();
    const clip = { left: Math.max(fr.left, sr.left), right: Math.min(fr.right, sr.right), top: Math.max(fr.top, sr.top), bottom: Math.min(fr.bottom, sr.bottom) };
    const centre = d => { const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const tokens = qsa('.token', layer);
    const k = Number(layer.style.getPropertyValue('--k')) || 1;
    // A party that has not left its stop stands beside the stop's dot, on its road, not on it: one piece's half-width and a gap out, and never
    // past the middle of the road. The offset is a function of the road and the frame alone, so it is the same whatever is selected or free.
    for (const t of tokens) {
      t.style.removeProperty('--ox'); t.style.removeProperty('--oy');
      const a = pos[t.dataset.from], b = pos[t.dataset.to];
      if (!t.dataset.start || !a || !b) continue;
      const dx = (b.x - a.x) / 100 * frame.clientWidth * k, dy = (b.y - a.y) / 100 * frame.clientHeight * k, len = Math.hypot(dx, dy) || 1;
      const d = Math.min(qs('.token-piece', t).offsetWidth / 2 + 6, len * 0.35);
      // MER-190: `d` is already in screen px, and .token is drawn at 1/k inside a layer drawn at k, so a px of its own is a screen px and the offset takes no k
      // (it was multiplied by k: six times too far along its road at the phone's top zoom, 132 px from its dot where the whole map has 22, play 3 problem 1)
      t.style.setProperty('--ox', `${Math.round(dx / len * d)}px`); t.style.setProperty('--oy', `${Math.round(dy / len * d)}px`);
    }
    // MER-190 (play 3 problem 5): "Show the whole map" lay over dots in the top left corner (Cairo's in Upper Egypt, Qus's and Quseir's in the Red Sea). It takes the
    // first corner of the stage, top left, top right, foot left, foot right, where it covers no dot and no piece; the labels are placed round it as a wall
    placeUnzoom();
    const walls = [board, unzoom].filter(b => b && !b.hidden).map(b => b.getBoundingClientRect()).filter(r => r.width && r.height);
    for (const t of tokens) {   // measured from the caption's own css place, below its piece
      delete t.dataset.side; qs('.token-leader', t).hidden = true;
      const c = qs('.token-label', t); c.style.removeProperty('left'); c.style.removeProperty('top'); c.style.removeProperty('transform');
    }
    const dots = qsa('.dot', layer).map(n => ({ el: n, r: n.getBoundingClientRect() }));
    // ---- 1. captions
    const taken = [];            // every token piece and the caption chosen for it
    const pieces = tokens.map(t => qs('.token-piece', t).getBoundingClientRect());
    // (the badge of a stack is its own obstacle, one a label may never cover: its number has to read)
    pieces.forEach((r, i) => {
      taken.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, piece: true });
      if (Number(tokens[i].dataset.count) > 1 && !small()) taken.push({ left: r.right - 16, right: r.right + 10, top: r.top - 10, bottom: r.top + 16, piece: false, badge: true });
      else if (Number(tokens[i].dataset.count) > 1) {
        // MER-181 (play problem 9): a stack's number sits where it covers no stop's dot: round its piece, from the top right (its own place) by twelve
        // directions at three distances, the first that is inside the picture and over no dot; a red 2 never hides a stop
        const nb = qs('.token-count', tokens[i]), bw = nb.offsetWidth, bh = nb.offsetHeight, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dflt = { x: r.width / 2 - 6.4, y: -r.height / 2 + 6.4 };   // the number's centre by its own css: .3rem in from the piece's top right corner (offset from the piece's centre)
        let pick = null;
        for (const R of [18, 26, 34, 42]) {
          for (const deg of [-45, -15, -75, 15, -105, 45, -135, 75, -165, 105, 135, 165, -30, -60, 0, -90, 30, 60, 90, 120, 150, 180, -120, -150]) {
            const x = cx + R * Math.cos(deg * Math.PI / 180), y = cy + R * Math.sin(deg * Math.PI / 180), b = { left: x - bw / 2, right: x + bw / 2, top: y - bh / 2, bottom: y + bh / 2 };
            if (!inside(b, clip) || dots.some(d => b.left < d.r.right && d.r.left < b.right && b.top < d.r.bottom && d.r.top < b.bottom)) continue;
            pick = { x, y, b }; break;
          }
          if (pick) break;
        }
        if (!pick) pick = { x: cx + dflt.x, y: cy + dflt.y, b: { left: cx + dflt.x - bw / 2, right: cx + dflt.x + bw / 2, top: cy + dflt.y - bh / 2, bottom: cy + dflt.y + bh / 2 } };
        tokens[i].style.setProperty('--nx', `${Math.round(pick.x - cx - dflt.x)}px`); tokens[i].style.setProperty('--ny', `${Math.round(pick.y - cy - dflt.y)}px`);
        taken.push({ left: pick.b.left - 3, right: pick.b.right + 3, top: pick.b.top - 3, bottom: pick.b.bottom + 3, piece: false, badge: true });
      }
    });
    if (small()) { placeSmall(pairs, { clip, walls, dots, taken: taken.slice(), centre }); return; }
    const squeezed = [], chosen = [];   // MER-145: the captions that found no clear place; MER-147: every caption's place, for the second pass
    // MER-181: `fixed` are the places a first pass chose; the second pass puts each caption back on its own, because the labels were placed round exactly those
    let ignoreCount = true;     // MER-203: Cairo's name may lie where a stack's number is (the number moves off it after); set false if some number cannot be moved clear
    const banned = new Map();   // MER-203: token index -> the sides of its caption that are not tried (see `solve`)
    const placeCaptions = (fixed = null) => tokens.forEach((t, i) => {
      const cap = qs('.token-label', t);
      if (!cap.offsetWidth) return;                      // this frame shows no captions
      const pr = pieces[i], cr = cap.getBoundingClientRect(), w = cr.width, hgt = cr.height, cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2;
      // twelve places round the piece: four centred on a side, then each side with the caption flush to either end of the piece's edge; the
      // same twelve again at six rings out to CAPTION_AWAY px, where the near ones are taken (a crowd of stops round Qus leaves none close in).
      // MER-147: never further than CAPTION_AWAY, covering or not (play a016, a092: a stack's landed 190 px away, by Gao); a caption set apart is tied
      // to its piece by a leader, and a place whose leader would cross a stop's label or another piece is not a clear one; where every place is
      // crowded the one that covers least wins, and the labels are placed again round it
      const sides = {};
      for (const g of [0, 16, 32, 48, 64, 80, CAPTION_AWAY]) {
        const at = (name, left, top) => { sides[g ? `${name}+${g}` : name] = { left, top }; };
        at('below', cx - w / 2, pr.bottom + g); at('above', cx - w / 2, pr.top - hgt - g);
        at('right', pr.right + g, cy - hgt / 2); at('left', pr.left - w - g, cy - hgt / 2);
        at('below-start', pr.left, pr.bottom + g); at('below-end', pr.right - w, pr.bottom + g);
        at('above-start', pr.left, pr.top - hgt - g); at('above-end', pr.right - w, pr.top - hgt - g);
        at('right-top', pr.right + g, pr.top); at('right-bottom', pr.right + g, pr.bottom - hgt);
        at('left-top', pr.left - w - g, pr.top); at('left-bottom', pr.left - w - g, pr.bottom - hgt);
      }
      if (banned.has(i)) { const left = Object.keys(sides).filter(n => !banned.get(i).has(n)); if (left.length) for (const n of banned.get(i)) delete sides[n]; }
      const box = s => ({ left: s.left, right: s.left + w, top: s.top, bottom: s.top + hgt });
      const others = taken.filter(q => !(q.piece && q.left === pr.left && q.top === pr.top) && q.owner !== i);
      // the leader of a place: from the piece's centre to the nearest point of the caption, as a line of points four px apart
      const leaderHits = (name, r, list) => {
        if (!name.includes('+')) return 0;
        const px = Math.max(r.left, Math.min(cx, r.right)), py = Math.max(r.top, Math.min(cy, r.bottom)), n = Math.max(1, Math.ceil(Math.hypot(px - cx, py - cy) / 4));
        return list.filter(q => { for (let j = 0; j <= n; j++) { const x = cx + (px - cx) * j / n, y = cy + (py - cy) * j / n; if (x > q.left && x < q.right && y > q.top && y < q.bottom) return true; } return false; }).length;
      };
      const crossable = [...placed, ...others.filter(q => q.piece), ...dots.map(d => d.r)];
      const kept = fixed?.find(q => q.i === i);
      let won = kept ? { name: kept.name, r: kept.r } : null, clearlyFound = true;
      const fits = r => inside(r, clip) && !walls.some(q => hits(r, q));
      if (!won) for (const [name, s] of Object.entries(sides)) {
        const r = box(s);
        if (!fits(r) || others.some(q => hits(r, q)) || dots.some(d => hits(r, d.r)) || leaderHits(name, r, crossable)) continue;
        won = { name, r }; break;
      }
      // nowhere clear: the place that covers least (a piece counts three times, a leader across a label or piece 4,000, a dot 30,000: the labels are placed again round a caption that lies over one, and a dot is never moved), inside
      // the picture if any is, and never just the first
      if (!won) {
        clearlyFound = false;
        const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        let best = Infinity;
        for (const [name, s] of Object.entries(sides)) {
          const r = box(s);
          const cost = others.reduce((n, q) => n + area(r, q) * (q.piece ? 3 : 4), 0) + dots.filter(d => hits(r, d.r)).length * 30000 + leaderHits(name, r, crossable) * 4000 + (fits(r) ? 0 : 1e7);
          if (cost < best) { best = cost; won = { name, r }; }
        }
      }
      {
        // every caption's box and leader are kept: if any caption had to lie over something, the labels are placed again round all of them, so no label
        // takes a place another caption was counting on (a stack's leader crossed Damascus's label; Tunis's label lay under Yusuf's caption)
        const px = Math.max(won.r.left, Math.min(cx, won.r.right)), py = Math.max(won.r.top, Math.min(cy, won.r.bottom)), n = won.name.includes('+') ? Math.ceil(Math.hypot(px - cx, py - cy) / 6) : 0;
        chosen.push({ i, r: won.r, name: won.name, lead: Array.from({ length: n + 1 }, (_, j) => { const x = cx + (px - cx) * j / Math.max(n, 1), y = cy + (py - cy) * j / Math.max(n, 1); return { left: x - 3, right: x + 3, top: y - 3, bottom: y + 3 }; }).slice(n ? 0 : 1) });
        if (!clearlyFound) squeezed.push(i);
      }
      t.dataset.side = won.name;
      // MER-190: the token is drawn at 1/k inside the layer's k, so a px of its own is a screen px; a caption's place and its leader's length take no k
      // (they were multiplied by it, and a zoomed group grown to a wide frame, where captions show, put each one 300 to 600 px from its piece)
      cap.style.left = `${won.r.left - cx}px`; cap.style.top = `${won.r.top - cy}px`; cap.style.transform = 'none';
      taken.push({ ...won.r, piece: false });
      // a caption set apart from its piece is tied to it by a line from the piece's centre to the nearest point of the caption
      const lead = qs('.token-leader', t);
      if (won.name.includes('+')) {
        const px = Math.max(won.r.left, Math.min(cx, won.r.right)), py = Math.max(won.r.top, Math.min(cy, won.r.bottom));
        lead.style.width = `${Math.hypot(px - cx, py - cy)}px`; lead.style.transform = `rotate(${Math.atan2(py - cy, px - cx)}rad)`; lead.hidden = false;
      } else lead.hidden = true;
    });
    // ---- 2. labels, then captions. The house's, the selected stop's and the stops a party stands on choose first; a caption has a dozen
    // places round its piece and a label of a crowded stop has few, so the captions choose last, among what the labels leave.
    for (const p of pairs) p.label.hidden = false;   // a redraw must measure every label whole, not the 0 by 0 of one a pass hid
    const marks = pairs.map(p => ({ p, at: centre(p.dot), w: p.label.offsetWidth, h: p.label.offsetHeight })).sort((a, b) => a.p.rank - b.p.rank);
    const placed = [];
    // MER-170: `anchor` is the box this label has when nothing is out (its resting place). A label that has to give its resting place up takes the
    // nearest free place to it, in the first tier that has one, not the first free place in the list (which was the other side of its dot)
    const placeLabel = (m, anchor = null) => {
      // its own side, then every side close in, then every side one step further out (a crowd of dots on a phone leaves no room beside them)
      const out2 = Object.values(SIDES).map(t => ({ ...t, dx: t.dx * 1.7, dy: t.dy * 1.7 })), out3 = Object.values(SIDES).map(t => ({ ...t, dx: t.dx * 3.4, dy: t.dy * 3.4 }));
      // MER-147: and last, the label slid along each side of its dot, at four gaps out to MAX_AWAY (a crowded phone leaves the plain sides no room, and a label
      // that may lie no further than MAX_AWAY has to find the gap that is there)
      const slid = [];
      for (const gap of [4, 16, 28, MAX_AWAY]) for (const f of [-0.35, 0.35, -0.2, 0.2]) {
        slid.push({ dx: 0, dy: -gap, ax: -0.5 + f, ay: -1 }, { dx: 0, dy: gap, ax: -0.5 + f, ay: 0 }, { dx: -gap, dy: 0, ax: -1, ay: -0.5 + f }, { dx: gap, dy: 0, ax: 0, ay: -0.5 + f });
      }
      const tries = [m.p.side, ...Object.values(SIDES), ...out2, ...out3, ...slid].filter(Boolean);
      let won = null;
      // a label over the edge of a token's piece still reads, a label over a caption does not, so the last tier alone covers one. MER-147: no tier lets
      // a label cover another stop's dot (c007: Tuat's dot lay under Cairo's label) and none lets it lie further than MAX_AWAY from its own; a label with
      // no such place is hidden and its dot keeps the name
      // Each tier is [no dot, what it may cover, reach]: 'all' covers nothing, 'core' the edge of a piece but not its middle (a label is drawn above
      // the piece, and a token that sits under a name is lost), 'pieces' any piece but no caption, 'any' a caption too. A stack's number is never under a
      // label except in Cairo's last two tiers. MER-147: Cairo's label alone may reach half as far again off a phone, and alone has a last resort that
      // covers a dot (it is never hidden: play a092 had a token on it once two trips were out)
      const keep = !!m.p.label.dataset.keep, wideFrame = !small();
      const tiers = keep
        ? [{ dots: false, cover: 'all' }, { dots: false, cover: 'core' }, { dots: false, cover: 'pieces' }, ...(wideFrame ? [{ dots: false, cover: 'core', reach: 1.5 }] : []),
          { dots: false, cover: 'any' }, { dots: false, cover: 'any', badge: true }, { dots: true, cover: 'any', badge: true }]
        : [{ dots: false, cover: 'all' }, { dots: false, cover: 'core' }, { dots: false, cover: 'pieces' }, { dots: true, cover: 'pieces' }];   // a stop's label never lies over a caption: it is hidden first (the dot keeps the name)
      const mid = q => { const k = (q.right - q.left) / 4; return { left: q.left + k, right: q.right - k, top: q.top + k, bottom: q.bottom - k }; };
      // MER-193: the tiers that cover nothing, or only a piece's edge, are tried first with that rule; then every tier without it, as before (MER-181: a stop a
      // trip stands on never loses its name; MER-147: a strict place that covered a stack would win over a free one that is a little nearer another dot)
      // The rule is the house's and its near neighbours' (a dot within MAX_AWAY of the house's): every party leaves from the house, so its pieces crowd there and
      // that is where the play saw names swap; elsewhere a label keeps its old places (map-labels-trips: applied to every label it moved Aleppo's, by a chain)
      const houseDot = dots.find(o => o.el.classList.contains('home')), hc = houseDot && { x: (houseDot.r.left + houseDot.r.right) / 2, y: (houseDot.r.top + houseDot.r.bottom) / 2 };
      const nearHouse = keep || (hc && Math.hypot(hc.x - m.at.x, hc.y - m.at.y) <= MAX_AWAY);
      for (const strict of nearHouse ? [true, false] : [false]) {
      if (won) break;
      for (const { dots: overDots, cover, reach = 1, badge = false } of tiers) {
        if (strict && (overDots || (cover !== 'all' && cover !== 'core'))) continue;
        let fewest = Infinity, near = Infinity;      // a tier that may cover dots takes the cheapest side, not the first
        const nearness = r => anchor ? Math.hypot((r.left + r.right - anchor.left - anchor.right) / 2, (r.top + r.bottom - anchor.top - anchor.bottom) / 2) : 0;
        for (const t of tries) {
          const left = m.at.x + t.dx + t.ax * m.w, top = m.at.y + t.dy + t.ay * m.h;
          const r = { left, top, right: left + m.w, bottom: top + m.h };
          if (!inside(r, clip) || walls.some(w => hits(r, w)) || placed.some(q => hits(r, q))) continue;
          if (away(r, m.at) > MAX_AWAY * reach) continue;
          // MER-193 (M4h play 2 problem 7, b026-sent, a047-con-sent; play 3 b006-map, a051-sent): with two parties on Cairo at 1366 "Cairo" stood 14 px from
          // Alexandria's dot and 20 from its own, so it read as Alexandria's name. As on a phone (placeSmall), a place is taken only if the label's own dot is the
          // nearest dot to it, in a first pass over every tier (`strict`)
          if (strict && dots.some(o => o.el !== m.p.dot && away(r, { x: (o.r.left + o.r.right) / 2, y: (o.r.top + o.r.bottom) / 2 }) <= away(r, m.at))) continue;
          if (taken.some(q => q.lead && hits(r, q))) continue;   // a caption's leader is never under a label, in any tier: the label is hidden first
          // MER-203: only Cairo's name ignores a stack's number (it was an obstacle to it, since MER-145: Cairo's name, which must stay by its own dot, found no place beside a stack's
          // number and stood over Alexandria's dot, which lost its own name). The number moves off any label once the labels are final (moveCounts, below), so it is still never under one
          // where a place is clear; every other name keeps the rule, or Damascus's moved onto the piece.
          if (!badge && !(keep && ignoreCount) && taken.some(q => q.badge && hits(r, q))) continue;   // MER-145: a stack's number is never under a label, in any tier (the contrast case read paper on paper)
          // a side that must cover dots covers the cheapest: a dot costs more the further it is from the label's own (a far dot under a name reads as that
          // name's stop: Tuat's under Cairo's label, c007); counted for the sort only when dots may be covered
          const hitDots = dots.filter(o => o.el !== m.p.dot && hits(r, o.r)), under = hitDots.length ? hitDots.reduce((n, o) => n + 1 + Math.hypot((o.r.left + o.r.right) / 2 - m.at.x, (o.r.top + o.r.bottom) / 2 - m.at.y) / 30, 0) : 0;
          if (!overDots && under) continue;
          if (taken.some(q => (cover === 'all' || (cover !== 'any' && !q.piece && !q.badge) || (cover === 'core' && q.piece)) && hits(r, cover === 'core' && q.piece ? mid(q) : q))) continue;
          if (!overDots && !anchor) { won = { t, r }; break; }
          const d = nearness(r);
          if (!overDots ? d < near : under < fewest || (under === fewest && d < near)) { fewest = under; near = d; won = { t, r }; }
        }
        if (won) break;
      }
      }
      show(m, won);
    };
    const show = (m, won) => {
      const el = m.p.label;
      el.hidden = !won;
      if (won) {
        placed.push({ ...won.r, el });
        taken.push({ ...won.r, piece: false });
        el.style.setProperty('--dx', String(won.t.dx)); el.style.setProperty('--dy', String(won.t.dy));
        el.style.setProperty('--ax', `${won.t.ax * 100}%`); el.style.setProperty('--ay', `${won.t.ay * 100}%`);
      }
    };
    // MER-145: a caption that had to lie over a label (a stack's is 310 px wide, and a crowd of stops round Cairo leaves it no clear place within 90 px of its
    // piece) takes its least-covering place, and the labels are placed again round it: a label has sides to choose from, a caption of that size has none
    const base = taken.slice();
    // MER-170 (play a015, a036; MER-163 found the flips and did not find why): labels were placed one after another, each taking the first free place in
    // its list, so when a party's piece moved one label (Qus's, by a stack), a label placed after it found a better place of its own free (Aydhab's, above
    // its dot) and took it, and the next one after that (Jeddah's) lost the place it had and moved too, with nothing on their old places. Now the places
    // the labels have when nothing is out are found first (m.rest, the same choice as before for an empty map); then a label keeps its resting place
    // unless a piece, a stack's number, a caption or its leader, or another stop's dot is on it, and only the labels that cannot keep theirs choose again,
    // each the nearest free place to its own. If that hides a label the old way would have shown, the old way is used for that state.
    taken.length = 0; placed.length = 0;
    for (const m of marks) {
      placeLabel(m);
      const el = m.p.label;
      m.rest = el.hidden ? null : { ...placed[placed.length - 1], t: { dx: Number(el.style.getPropertyValue('--dx')), dy: Number(el.style.getPropertyValue('--dy')), ax: parseFloat(el.style.getPropertyValue('--ax')) / 100, ay: parseFloat(el.style.getPropertyValue('--ay')) / 100 } };
      if (m.rest) { delete m.rest.el; m.rest.dots = dots.some(o => o.el !== m.p.dot && hits(m.rest, o.r)); }
    }
    let reservedNow = [], again = new Set();   // `again`: labels that choose again though their resting place is free (the ring below)
    const stays = (m, a) => inside(a, clip) && !walls.some(w => hits(a, w)) && !placed.some(q => hits(a, q)) && !taken.some(q => hits(a, q)) && (a.dots || !dots.some(o => o.el !== m.p.dot && hits(a, o.r)));
    // `first` are the labels that an earlier try left without a place: they choose before the others that must move
    const layout = (anchored, first = []) => {
      taken.length = 0; taken.push(...base, ...reservedNow); placed.length = 0;
      const moving = [];
      // the house's label chooses before the others keep theirs, as it always has (it is never hidden, and no token may lie on it: the others yield to it)
      const house = marks.filter(m => m.p.rank === 0), others = marks.filter(m => m.p.rank !== 0);
      for (const m of house) { if (anchored && m.rest && stays(m, m.rest)) show(m, { t: m.rest.t, r: m.rest }); else placeLabel(m, anchored ? m.rest : null); }
      for (const m of others) { if (anchored && m.rest && stays(m, m.rest) && !again.has(m)) show(m, { t: m.rest.t, r: m.rest }); else moving.push(m); }
      moving.sort((a, b) => first.includes(b) - first.includes(a));
      for (const m of moving) placeLabel(m, anchored ? m.rest : null);
      return marks.filter(m => m.p.label.hidden);
    };
    const run = (reserved, fixed = null) => {
      reservedNow = reserved;
      let lost = layout(true);
      // a label with no place left (the labels that moved took its places) goes first in the next try; three tries, then the old way if it hides fewer
      for (let i = 0, tried = new Set(); lost.length && i < 3 && !lost.every(m => tried.has(m)); i++) { lost.forEach(m => tried.add(m)); lost = layout(true, [...tried]); }
      // MER-193: before the old way, the labels near the lost ones choose again round them, each the nearest free place to its own, a wider ring each time
      // (as placeSmall does): Cairo's name, kept nearest its own dot, took Qus's resting place at 1366, and the old way then moved eight names with nothing on theirs
      for (const ring of lost.length ? [70, 140] : []) {
        again = new Set(marks.filter(m => m.rest && lost.some(q => q !== m && Math.hypot(q.at.x - m.at.x, q.at.y - m.at.y) <= ring)));
        const tried = layout(true, [...lost]);
        again = new Set();
        if (!tried.length) { lost = tried; break; }
      }
      if (lost.length) { const was = lost.length, anchoredHidden = lost; if (layout(false).length >= was) layout(true, [...anchoredHidden]); }
      squeezed.length = 0; chosen.length = 0; placeCaptions(fixed);
    };
    // MER-203 (M4i play problem 2): a stack's caption is 300 px wide and, in the crowd round Cairo, the place that "covers least" can be one the labels' resting places are on;
    // the labels then yield to it and one loses its name (Alexandria's at 1920, Aydhab's at 1366). Where a label is lost, the caption's chosen side is struck off and the
    // placing is done again, up to eight times, keeping the try that hides fewest names (then the one that leaves Cairo's name by its own dot).
    const solve = () => {
      run([]);
      const sq = [...squeezed], at = chosen.map(q => ({ i: q.i, name: q.name }));
      if (squeezed.length) { const first = chosen.map(q => ({ ...q })); run(first.flatMap(q => [{ ...q.r, piece: false, owner: q.i }, ...q.lead.map(b => ({ ...b, piece: false, owner: q.i, lead: true }))]), first); }
      const hiddenNames = marks.filter(m => m.p.label.hidden).length;
      const house = marks.find(m => m.p.label.dataset.keep), hr = house && !house.p.label.hidden && house.p.label.getBoundingClientRect();
      const lone = hr && dots.some(o => o.el !== house.p.dot && away(hr, { x: (o.r.left + o.r.right) / 2, y: (o.r.top + o.r.bottom) / 2 }) <= away(hr, house.at)) ? 1 : 0;
      return { sq, at, score: hiddenNames * 10 + lone };
    };
    const all = () => {
    let tried = solve();
    if (tried.sq.length && tried.score >= 10) {
      let best = { score: tried.score, bans: new Map() };
      for (let n = 0; n < 8 && tried.score >= 10; n++) {
        for (const q of tried.at) if (tried.sq.includes(q.i)) banned.set(q.i, new Set([...(banned.get(q.i) ?? []), q.name]));
        tried = solve();
        if (tried.score < best.score) best = { score: tried.score, bans: new Map([...banned].map(([i, v]) => [i, new Set(v)])) };
        if (!tried.sq.length) break;
      }
      if (tried.score > best.score) { banned.clear(); for (const [i, v] of best.bans) banned.set(i, v); solve(); }
    }
    };
    all(); moveCounts();
    // a number that no place round its piece leaves clear of every name would be under one (the contrast case): then Cairo's name keeps the old rule and the whole placing is done again
    if (tokens.some(t => Number(t.dataset.count) > 1 && placed.some(q => hits(qs('.token-count', t).getBoundingClientRect(), q)))) { ignoreCount = false; banned.clear(); all(); moveCounts(); }
    /** MER-203: a stack's number sits at its piece's top right (css). Where a final label or caption lies on it, it takes the first of the places round its piece, from the top right by
        twelve directions at three distances, that is inside the picture and clear of every dot, label and caption (as on a phone, MER-181); where there is none it stays. */
    function moveCounts() {
      const clear = [...taken.filter(q => !q.piece && !q.badge), ...dots.map(d => d.r)];
      tokens.forEach((t, i) => {
        if (Number(t.dataset.count) < 2) return;
        const nb = qs('.token-count', t); t.style.removeProperty('--nx'); t.style.removeProperty('--ny');
        const own = nb.getBoundingClientRect(), bw = own.width, bh = own.height;
        if (!clear.some(q => hits(own, q))) return;
        const r = pieces[i], cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx0 = own.left + bw / 2 - cx, dy0 = own.top + bh / 2 - cy;
        // the first place round the piece with no label, caption or dot on it takes the number; where there is none it stays at its own place
        const clearNoDots = taken.filter(q => !q.piece && !q.badge);
        const cost2 = b => clearNoDots.reduce((n, q) => n + (hits(b, q) ? 1 : 0), 0) + dots.reduce((n, d) => n + (hits(b, d.r) ? 3 : 0), 0);
        let best = null;
        scan: for (const R of [18, 26, 34, 42, 52, 62]) for (const deg of [-45, -15, -75, 15, -105, 45, -135, 75, -165, 105, 135, 165, -30, -60, 0, -90, 30, 60, 90, 120, 150, 180, -120, -150]) {
          const x = cx + R * Math.cos(deg * Math.PI / 180), y = cy + R * Math.sin(deg * Math.PI / 180), b = { left: x - bw / 2, right: x + bw / 2, top: y - bh / 2, bottom: y + bh / 2 };
          if (!inside(b, clip)) continue;
          const c = cost2(b);
          if (!c) { best = { x, y }; break scan; }   // only a wholly clear place: a number moved to one that is merely less crowded still lay under a name (the contrast case)
        }
        if (best) { t.style.setProperty('--nx', `${Math.round(best.x - cx - dx0)}px`); t.style.setProperty('--ny', `${Math.round(best.y - cy - dy0)}px`); }
      });
    }
  }

  /** MER-181 (M4h play problem 9): on a phone the picture is 390 px wide and carries fifteen names. The greedy placing above left "Hormuz" on
      Tabriz's dot, "Famagusta" on the Delta's and the Delta's own name over Iraq, and hid Tabriz once two trips were out. Here the labels are
      found together: a label never covers another stop's dot, never lies on another label, a stack's number or the middle of a piece, and
      only a place whose own dot is the nearest dot to it (so it reads as that stop's) or that has a short line back to its dot may be taken;
      the line crosses no dot, label or piece. The house's label chooses first; each label keeps the place it has with nobody out unless a
      piece or number is on it (MER-170), and a label that must move takes the nearest free place to its own. A label with no place at all is
      hidden and its dot keeps the name. `env`: { clip, walls, dots, taken, centre } from placeLabels. */
  function placeSmall(pairs, { clip, walls, dots, taken, centre }) {
    const FRACS = [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1], GAPS = [4, 8, 12, 18, 24, 30, 36, 44, 52, 60, 70], FAR = 70;
    const mid = q => { const w = (q.right - q.left) / 4; return { left: q.left + w, right: q.right - w, top: q.top + w, bottom: q.bottom - w }; };
    const solid = taken.filter(q => q.piece), numbers = taken.filter(q => q.badge);
    const centres = dots.map(d => ({ d, x: (d.r.left + d.r.right) / 2, y: (d.r.top + d.r.bottom) / 2 }));
    const marks = pairs.map(p => ({ p, at: centre(p.dot), w: p.label.offsetWidth, h: p.label.offsetHeight })).sort((a, b) => a.p.rank - b.p.rank);
    for (const p of pairs) { p.label.hidden = false; p.lead.hidden = true; }
    const sampleLine = (from, to) => { const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4)); return Array.from({ length: n + 1 }, (_, j) => ({ x: from.x + (to.x - from.x) * j / n, y: from.y + (to.y - from.y) * j / n })); };
    const pin = (pt, r, g = 0) => pt.x > r.left - g && pt.x < r.right + g && pt.y > r.top - g && pt.y < r.bottom + g;
    // MER-193 (M4h play 2 problem 7, c015-map1, c031-map3, c055-map, c065-three; play 3 c012-sent, z3-whole): "Tabriz" lay on the wooden frame 45 px from its dot with no
    // line, nearer Famagusta's name than its own dot. A label whose box is not wholly on the map's own face (mapEdge, the picture's inner wall, moved and scaled with
    // the picture) is tied to its dot by a line, as a far one is; the line's cost keeps a place on the face first wherever one is free.
    const ir = img.getBoundingClientRect(), edge = mapEdge();
    const onFace = (x, y) => { const px = (x - ir.left) / ir.width * 100, py = (y - ir.top) / ir.height * 100; return py >= edge.top && py <= edge.bottom && px >= edge.left(py) && px <= edge.right(py); };
    const onMap = r => !ir.width || [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].every(([x, y]) => onFace(x, y));
    /** every place a label may take, with what it costs; `withPieces`: whether the pieces and numbers count (not for the places at rest) */
    const candidates = (m, withPieces) => {
      const list = [], seen = new Set(), reachMax = m.p.rank === 0 ? FAR * 1.6 : FAR - 10;
      const add = t => {
        const left = m.at.x + t.dx + t.ax * m.w, top = m.at.y + t.dy + t.ay * m.h, r = { left, top, right: left + m.w, bottom: top + m.h };
        const key = `${Math.round(left)},${Math.round(top)}`;
        if (seen.has(key)) return;
        seen.add(key);
        if (!inside(r, clip) || walls.some(w => hits(r, w))) return;
        const hitDots = dots.filter(o => o.el !== m.p.dot && hits(r, o.r)), covered = hitDots.length;
        if (covered && (m.p.rank !== 0 || !m.coverOk)) return;   // the house's name is never hidden: with no clear place at all it takes one that covers a dot
        const reach = away(r, m.at);
        if (reach > reachMax) return;
        const reads = centres.every(o => o.d.el === m.p.dot || away(r, o) > reach + 1);
        let line = null;
        if (!reads || reach > MAX_AWAY || !onMap(r)) {
          const to = { x: Math.max(r.left, Math.min(m.at.x, r.right)), y: Math.max(r.top, Math.min(m.at.y, r.bottom)) };
          const pts = sampleLine(m.at, to).filter(pt => Math.hypot(pt.x - m.at.x, pt.y - m.at.y) > 9);
          if (pts.some(pt => centres.some(o => o.d.el !== m.p.dot && pin(pt, o.d.r, 1)))) return;
          line = { from: m.at, to, pts, across: withPieces ? solid.filter(q => pts.some(pt => pin(pt, q))).length : 0 };
        }
        let cost = reach * 0.5 + (line ? 200 + reach + line.across * 1000 : 0) + covered * 20000 + hitDots.reduce((n, o) => n + Math.hypot((o.r.left + o.r.right) / 2 - m.at.x, (o.r.top + o.r.bottom) / 2 - m.at.y) * 100, 0) - (t === m.p.side ? 5 : 0);
        if (withPieces) {
          for (const q of solid) if (hits(r, mid(q))) cost += 1000; else if (hits(r, q)) cost += 60;
          for (const q of numbers) if (hits(r, q)) { if (m.p.rank !== 0) return; cost += 5000; }   // only the house's name may lie on a stack's number, and only with nowhere else
        }
        list.push({ t, r, line, cost });
      };
      if (m.p.side) add(m.p.side);
      for (const t of Object.values(SIDES)) add(t);
      for (const g of GAPS) {
        for (const f of FRACS) { add({ dx: g, dy: 0, ax: 0, ay: -f }); add({ dx: -g, dy: 0, ax: -1, ay: -f }); add({ dx: 0, dy: -g, ax: -f, ay: -1 }); add({ dx: 0, dy: g, ax: -f, ay: 0 }); }
        add({ dx: g, dy: -g, ax: 0, ay: -1 }); add({ dx: g, dy: g, ax: 0, ay: 0 }); add({ dx: -g, dy: -g, ax: -1, ay: -1 }); add({ dx: -g, dy: g, ax: -1, ay: 0 });
      }
      return list;
    };
    const clash1 = (c, q) => hits(c.r, q.r) || (c.line && c.line.pts.some(pt => pin(pt, q.r, 1))) || (q.line && q.line.pts.some(pt => pin(pt, c.r, 1)));
    const mapOf = new Map(marks.map(m => [m, null]));
    /** Place `movers` round `fixed` (placed candidates); `anchor`: each mover's resting place, so the nearest free place wins. The label with the fewest places
        left goes next (a crowd's labels first), and a layout that leaves a label none is given up on at once; true if every mover was placed. */
    const solve = (movers, fixed, withPieces, anchor, skip) => {
      for (const m of movers) {
        m.coverOk = false;
        m.cs = candidates(m, withPieces).filter(c => !fixed.some(q => clash1(c, q)));
        if (!m.cs.length && m.p.rank === 0) { m.coverOk = true; m.cs = candidates(m, withPieces).filter(c => !fixed.some(q => clash1(c, q))); }
        const a = anchor && m.rest ? m.rest.r : null;
        const far = c => (a ? Math.hypot((c.r.left + c.r.right - a.left - a.right) / 2, (c.r.top + c.r.bottom - a.top - a.bottom) / 2) : 0);
        const key = c => (a ? c.cost - c.cost % 1000 + far(c) * 0.01 : c.cost);
        m.cs.sort((x, y) => key(x) - key(y));
      }
      const pick = new Map();
      let nodes = 0, skipNow = false;
      const go = (doms, put) => {
        if (++nodes > 200000) return false;
        let next = null;
        for (const [m, dom] of doms) {
          if (!dom.length) {
            if (skipNow && m.p.rank !== 0) { pick.set(m, null); const rest = new Map(doms); rest.delete(m); if (go(rest, put)) return true; pick.delete(m); }
            return false;
          }
          if (!next || dom.length < doms.get(next).length) next = m;
        }
        if (!next) return true;
        const rest = new Map(doms); rest.delete(next);
        for (const c of doms.get(next)) {
          pick.set(next, c);
          if (go(new Map([...rest].map(([m, d]) => [m, d.filter(x => !clash1(x, c))])), [...put, c])) return true;
          pick.delete(next);
        }
        return false;
      };
      const start = () => new Map(movers.map(m => [m, m.cs]));
      // every name shown if any layout shows them all; only then may a label be given up (never the house's)
      let ok = go(start(), fixed);
      if (!ok && skip) { nodes = 0; pick.clear(); skipNow = true; ok = go(start(), fixed); }
      if (!ok) {   // out of budget: each label in turn takes its cheapest free place, the rest are hidden
        pick.clear();
        const put = [...fixed];
        for (const m of movers.slice().sort((x, y) => (x.p.rank === 0 ? 0 : 1) - (y.p.rank === 0 ? 0 : 1) || x.cs.length - y.cs.length)) { const c = m.cs.find(c => !put.some(q => clash1(c, q))); pick.set(m, c ?? null); if (c) put.push(c); }
        ok = [...pick.values()].every(Boolean);
      }
      for (const [m, c] of pick) mapOf.set(m, c);
      return ok;
    };
    const free = (m, c) => c && !solid.some(q => hits(c.r, mid(q))) && !numbers.some(q => hits(c.r, q)) && !(c.line && c.line.across);
    // the places with nobody out
    solve(marks, [], false, false, true);
    for (const m of marks) m.rest = mapOf.get(m);
    if (solid.length) {
      const keep = marks.filter(m => m.rest && free(m, m.rest)), move = marks.filter(m => !keep.includes(m));
      // keepers first, as they were; if the rest cannot all be placed round them, the keepers choose again too (the nearest place to their own)
      const kept = keep.map(m => ({ ...m.rest, m }));
      for (const m of keep) mapOf.set(m, m.rest);
      // if the rest cannot be placed round them, the keepers nearest the movers choose again too (anchored, so each takes the place nearest its own), a wider ring each time
      let done = solve(move, kept, true, true, false);
      for (const ring of done ? [] : [70, 140, Infinity]) {
        const again = keep.filter(m => move.some(q => Math.hypot(q.at.x - m.at.x, q.at.y - m.at.y) <= ring)), still = keep.filter(m => !again.includes(m));
        if (solve([...move, ...again], still.map(m => ({ ...m.rest, m })), true, true, ring === Infinity)) break;
      }
    }
    for (const m of marks) {
      const c = mapOf.get(m), el = m.p.label, lead = m.p.lead;
      el.hidden = !c; lead.hidden = true;
      if (!c) continue;
      el.style.setProperty('--dx', String(c.t.dx)); el.style.setProperty('--dy', String(c.t.dy));
      el.style.setProperty('--ax', `${c.t.ax * 100}%`); el.style.setProperty('--ay', `${c.t.ay * 100}%`);
      if (c.line) {
        const len = Math.hypot(c.line.to.x - c.line.from.x, c.line.to.y - c.line.from.y);
        lead.style.width = `${len}px`; lead.style.transform = `scale(calc(1 / var(--k, 1))) rotate(${Math.atan2(c.line.to.y - c.line.from.y, c.line.to.x - c.line.from.x)}rad)`; lead.hidden = false;
      }
    }
    // MER-193: a name or a name's line may lie on a stack's number (the house's name as its last resort; a line is not kept off numbers), and then the number
    // read paper on paper (a "4" at 1:1). Such a number takes the first place round its piece that is inside the picture and clear of every dot, name and line.
    // (a name's line back to its dot is paper-coloured too: map-names at 390 had Famagusta's line across a "4")
    const names = [...marks.filter(m => !m.p.label.hidden).map(m => m.p.label), ...marks.filter(m => !m.p.lead.hidden).map(m => m.p.lead)].map(e => e.getBoundingClientRect());
    for (const t of qsa('.token', layer)) {
      const nb = qs('.token-count', t);
      if (!nb) continue;
      const b0 = nb.getBoundingClientRect();
      if (!names.some(q => hits(b0, q))) continue;
      const pr = qs('.token-piece', t).getBoundingClientRect(), cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2, bw = b0.width, bh = b0.height;
      const nx = parseFloat(t.style.getPropertyValue('--nx')) || 0, ny = parseFloat(t.style.getPropertyValue('--ny')) || 0;
      const was = { x: b0.left + bw / 2, y: b0.top + bh / 2 };
      // (a crowd may leave no such place: then one that lies on a dot but under no name, as a number that reads beats a dot that shows)
      outer: for (const overDots of [false, true]) for (const R of [18, 26, 34, 42, 52]) for (let deg = -180; deg < 180; deg += 15) {
        const x = cx + R * Math.cos(deg * Math.PI / 180), y = cy + R * Math.sin(deg * Math.PI / 180), b = { left: x - bw / 2, right: x + bw / 2, top: y - bh / 2, bottom: y + bh / 2 };
        if (!inside(b, clip) || (!overDots && dots.some(d => hits(b, d.r))) || names.some(q => hits(b, q))) continue;
        t.style.setProperty('--nx', `${Math.round(nx + x - was.x)}px`); t.style.setProperty('--ny', `${Math.round(ny + y - was.y)}px`);
        break outer;
      }
    }
  }

  // ---- a press on the picture goes to the nearest stop within 48 px
  frame.addEventListener('click', e => {
    let best = null, bestD = NEAR + 1;
    for (const d of qsa('.dot', layer)) {
      const r = d.getBoundingClientRect(), dd = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      if (dd < bestD) { best = d; bestD = dd; }
    }
    if (!best) return;
    if (best.dataset.cluster) { setZoom(best.dataset.cluster); focusDetails(); return; }
    select(best.dataset.stop);
    focusDetails();
  });

  /** A press on the picture lands on nothing focusable, and the button that was pressed may have just
      been hidden, so focus would drop to the body (DESIGN 6: it never does). It goes to the stop's
      details: the board's heading where the board is on screen, else the stop list, which holds the selection. */
  function focusDetails() {
    const shown = boardTitle.checkVisibility?.() ?? boardTitle.offsetParent !== null;
    (shown ? boardTitle : list).focus();
  }

  // ---- Tab stays on the map table: past the last control it comes round to the first, and back
  const tabbables = root => qsa('button, [href], [tabindex]', root).filter(n =>
    !n.disabled && !n.hidden && n.tabIndex >= 0 && (n.checkVisibility?.() ?? n.offsetParent !== null));
  el.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.defaultPrevented) return;
    const root = pricesBox.classList.contains('open') ? pricesBox : el;
    const stops = tabbables(root);
    if (!stops.length) return;
    const first = stops[0], last = stops[stops.length - 1], here = document.activeElement;
    if (!e.shiftKey && here === last) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && (here === first || here === boardTitle || here === qs('#prices-head', pricesBox))) { e.preventDefault(); last.focus(); }
  });

  // ---- the stop list is a listbox: arrows move, typeahead jumps, Enter selects
  const order = () => stops.slice().sort((a, b) => (a.id === home ? -1 : b.id === home ? 1 : a.name.localeCompare(b.name)));
  function stopStatus(s) {
    if (s.id === home) return 'Your house';
    const f = firstLegState(app, s.id);
    if (!f) return 'No road yet';
    return f.open ? '' : `Closed until ${f.next ?? 'later'}`;
  }
  function drawList() {
    list.replaceChildren(...order().map(s => {
      const st = stopStatus(s);
      return h('div', { class: 'option', role: 'option', id: `stop-${s.id}`, 'aria-selected': s.id === selected ? 'true' : 'false', dataset: { stop: s.id },
        onclick: () => { select(s.id); list.focus({ preventScroll: true }); } },
      h('span', { class: 'name' }, s.name), st ? h('span', { class: 'status' }, st) : null);
    }));
    markLit();
  }
  function markLit(scroll = true) {
    list.setAttribute('aria-activedescendant', `stop-${lit}`);
    for (const o of qsa('[role="option"]', list)) o.classList.toggle('lit', o.dataset.stop === lit);
    const o = qs(`#stop-${lit}`, list);
    if (!o || !scroll) return;
    const top = o.offsetTop, bottom = top + o.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      // stop on a row boundary, so the first row in view is a whole row and not a blank strip of one
      const need = bottom - list.clientHeight;
      list.scrollTop = [...list.children].find(c => c.offsetTop >= need)?.offsetTop ?? need;
    }
  }
  function listKey(e) {
    const ids = order().map(s => s.id), i = ids.indexOf(lit);
    // MER-124: an arrow selects the stop it lands on, so the heading, the prices and Outfit follow it (a keyboard player had to press Enter
    // on every stop and the heading kept naming the old one); `select` redraws the options, and the list keeps its focus
    const go = j => { e.preventDefault(); lit = ids[(j + ids.length) % ids.length]; select(lit, { keepFocus: true }); list.focus({ preventScroll: true }); markLit(); };   // markLit again: the board redraw can change the list's height
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(ids.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(lit, { keepFocus: true }); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // typeahead: the letters typed within a second jump to the first stop that starts with them
      const t = performance.now();
      typed = t - typedAt > 1000 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
      typedAt = t;
      const hit = order().find(s => s.name.toLowerCase().startsWith(typed));
      if (hit) { e.preventDefault(); select(hit.id, { keepFocus: true }); list.focus({ preventScroll: true }); markLit(); }
    }
  }

  // ---- the price board
  let allPrices = false;       // the full table of the selected stop, one press away from Best known trades
  function drawBoard() {
    const v = app.view(), s = stopOf(content, selected), isHome = selected === home;
    boardTitle.textContent = `Prices in ${s.name}`;
    pricesBtn.textContent = 'Prices and best trades';
    const goods = Object.keys(s.sells ?? {});
    const cell = p => (p?.p == null ? h('span', { class: 'nonews' }, 'no news') : [h('strong', null, dinars(p.p)), h('span', { class: 'when' }, ` ${p.written}, ${p.ageWords}`)]);
    const rows = goods.map(g => {
      const name = (content.goods.find(x => x.id === g)?.name ?? g);
      return h('tr', null,
        h('th', { scope: 'row' }, name),
        h('td', { dataset: { label: s.name }, class: 'here' }, cell(v.prices[selected]?.[g])),
        isHome ? null : h('td', { dataset: { label: homeLabel() }, class: 'there' }, cell(v.prices[home]?.[g])));
    });
    const trades = v.bestTrades ?? [];
    const best = trades.length
      ? h('ol', { class: 'trades', id: 'best-trades' }, trades.map(t => h('li', { class: 'trade', dataset: { stop: t.stop, good: t.good } },
        h('strong', null, t.text), ' ',
        h('span', { class: 'when' }, `${t.road}, about ${t.seasons} ${t.seasons === 1 ? 'season' : 'seasons'}. News ${t.ageWords === 'this season' ? 'from this season' : t.ageWords}; the road is ${t.riskWord}.`))))
      : h('p', { class: 'none', id: 'best-trades', dataset: { why: noTradesWhy(app, v).id } }, noTradesWhy(app, v).text);
    const table = h('table', { class: 'prices', id: 'prices' },
      h('caption', { class: 'visually-hidden' }, `Prices for each good ${s.name} trades, with the season the news was written and how old it is`),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Good'), h('th', { scope: 'col' }, s.name), isHome ? null : h('th', { scope: 'col' }, homeLabel()))),
      h('tbody', null, rows));
    pricesBox.replaceChildren(
      h('h3', { class: 'prices-head', id: 'prices-head', tabindex: '-1' }, 'Best known trades'),
      h('p', { class: 'prices-note', id: 'best-note' }, 'The widest gaps the house has news of, from the prices it last heard.'),
      best,
      h('button', { class: 'button all-prices', type: 'button', id: 'btn-all-prices', 'aria-expanded': allPrices ? 'true' : 'false', 'aria-controls': 'prices-all',
        onclick: () => { allPrices = !allPrices; drawBoard(); qs('#btn-all-prices', pricesBox)?.focus(); } },
      allPrices ? `Hide the prices in ${s.name}` : `Every price in ${s.name}`),
      h('div', { id: 'prices-all', class: 'prices-all', hidden: allPrices ? null : '' }, allPrices ? [
        table,
        h('p', { class: 'prices-note' }, 'A price with no news has not reached the house yet. Letters from far stops arrive late.')] : null),
      h('div', { class: 'panel-actions prices-close' }, h('button', { class: 'button', type: 'button', id: 'prices-close', onclick: () => closePrices() }, 'Close')));
    const o = outfitState(selected);
    outfitBtn.textContent = isHome ? 'Outfit an expedition' : `Outfit an expedition to ${s.name}`;
    outfitBtn.setAttribute('aria-disabled', o.ok ? 'false' : 'true');
    reason.textContent = o.reason;
    reason.hidden = o.ok;
  }
  const homeLabel = () => stopName(content, home);

  /** Phone upright: the price board is a full-screen dialog opened by its button, never a drag. */
  const upright = () => matchMedia('(max-width: 700px) and (min-height: 501px)').matches;
  let pricesOpener = null;
  function openPrices() {
    pricesOpener = pricesBtn;
    pricesBox.classList.add('open');
    pricesBox.setAttribute('role', 'dialog'); pricesBox.setAttribute('aria-modal', 'true'); pricesBox.setAttribute('aria-labelledby', 'prices-head');
    qs('#prices-head', pricesBox).focus();
  }
  function closePrices() {
    pricesBox.classList.remove('open');
    pricesBox.removeAttribute('role'); pricesBox.removeAttribute('aria-modal'); pricesBox.removeAttribute('aria-labelledby');
    pricesOpener?.focus();
  }

  function select(id, { keepFocus = false } = {}) {
    if (!stopOf(content, id)) return;
    selected = id; lit = id;
    if (zoom && clusterOf(id) !== zoom) zoom = clusterOf(id) && clusters().includes(clusterOf(id)) && small() ? clusterOf(id) : null;
    drawMap(); drawList(); drawBoard();
    app.say(`${stopName(content, id)} selected.`);
    if (!keepFocus && !upright()) { /* the press stays where it was; the board is already on screen */ }
  }

  // ---- the page
  function drawBar() {
    const v = app.view();
    date.textContent = `${cap(v.season)} ${v.year}`;
    money.textContent = dinars(v.money);
  }
  /** MER-163 (M4g play problem 15): where the list fills the height the page leaves it (the upright phone) its box ended in the middle of a row, so the
      last row showed half. Measured as the page lays it out, then cut down to whole rows (the list scrolls by whole rows, css scroll-snap). */
  function snapList() {
    list.style.removeProperty('flex'); list.style.removeProperty('height');
    if (!list.checkVisibility?.() || !matchMedia('(max-width: 700px) and (min-height: 501px)').matches) return;
    const row = qs('.option', list)?.getBoundingClientRect().height;
    if (!row || list.scrollHeight <= list.clientHeight) return;
    const rows = Math.max(2, Math.floor((list.clientHeight - 2) / row));
    list.style.flex = 'none'; list.style.height = `${rows * row + 2}px`;
  }
  function draw() { drawBar(); drawMap(); drawList(); drawBoard(); snapList(); }

  // The toast takes no taps (css) and goes after TOAST_MS, so on a phone it never stands between a
  // finger and Outfit or Back to the desk (MER-71, finding 10). A screen reader has it from the live region.
  let toastTimer = 0;
  function hideToast() { clearTimeout(toastTimer); toast.hidden = true; }
  function showToast(text) {
    toast.textContent = text; toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, TOAST_MS);
    app.say(text);
  }

  // ---- leaving the map. MER-147 (CI, PR #620: Esc after a keyboard Send left the walk on the map, at #map with the board's heading focused): closing the
  // sheet steps the history back from #outfit to #map (app.js outfitClosed), and the browser takes that step some time after the close, not at it. A leave
  // asked for in between pushed #desk, the step then landed on #map and the page went back to the map. So a leave asked for while the step is on its way
  // waits for it, and is made the moment it lands (or after a second, if it never does).
  let stepping = false, leaveWaits = false;
  function settleStep() {
    if (!stepping) return;
    stepping = false;
    if (leaveWaits) { leaveWaits = false; if (!gone) nav.toDesk(); }
  }
  function holdLeave() {
    stepping = true;
    addEventListener('popstate', settleStep, { once: true });
    setTimeout(() => { removeEventListener('popstate', settleStep); settleStep(); }, 1000);
  }
  function leave() {
    if (stepping) { leaveWaits = true; return; }
    nav.toDesk();
  }

  // ---- the outfit sheet, over the map; its hash is #outfit and its draft lives only here
  function showOutfit() {
    if (outfit) return;
    const stopId = pendingStop ?? selected;
    pendingStop = null;
    opener = document.activeElement;
    const view = createOutfit(app, {
      stopId,
      onSent: ({ agent, stop }) => {
        closeOutfit();
        draw();
        showToast(`${agent.name} set out for ${stop.name}. Watch the desk for a letter from the road.`);
      },
      onCancel: () => closeOutfit(),
      onDesk: () => { closeOutfit(false); nav.toDesk(); },
    });
    outfit = { stopId, view };
    document.body.append(view.dialog);
    view.dialog.addEventListener('close', () => {
      if (outfit?.view !== view) return;
      outfit = null; view.destroy();
      if (location.hash === '#outfit') holdLeave();
      nav.outfitClosed();
      // MER-138 (play b015): focus goes back to the button that opened the sheet unless that button is dead now (after Send nobody is free, so Outfit
      // says "Nobody is free" and takes no press): then it goes to the stop list, which is always there and always works
      const live = b => b?.isConnected && b.getAttribute('aria-disabled') !== 'true' && !b.disabled && b.checkVisibility?.() !== false;
      (live(opener) ? opener : live(outfitBtn) ? outfitBtn : list).focus({ preventScroll: true });
    });
    view.dialog.showModal();
    qs('h2', view.dialog).focus();
  }
  let pendingStop = null;
  function closeOutfit() { if (outfit?.view.dialog.open) outfit.view.dialog.close(); }
  function hideOutfit() {
    if (!outfit) return;
    const o = outfit; outfit = null;
    if (o.view.dialog.open) o.view.dialog.close();
    o.view.destroy();
  }

  // ---- the keyboard (DESIGN 6): Esc steps back out of the map table
  function key(e) {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return false;
    if (document.querySelector('dialog[open]')) return false;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (pricesBox.classList.contains('open')) closePrices();
      else if (zoom) setZoom(null);
      else leave();
      return true;
    }
    return false;
  }

  // ---- load the geography, then draw
  const onResize = () => { if (geo) drawMap(); snapList(); };
  addEventListener('resize', onResize);
  draw();
  // the stops are placed and the map marked ready only once the page's own fonts are in: labels measured on the fallback font were placed
  // again when the font arrived and moved a token 6 px after the map said it was ready (CI, PR #617). LAND-4g: `ready` waits only for faces
  // already asked for, and a face is asked for when text first uses it (a stack's caption, PR #622: placed on the fallback font, it shrank 5 to
  // 21 px when its face came, and stood 95 and 111 px from its piece), so every face of the page is loaded before the first placement
  const allFaces = document.fonts ? Promise.all([...document.fonts].map(f => f.load().catch(() => null))) : null;
  Promise.all([loadGeo(), document.fonts?.ready, allFaces]).then(([g]) => {
    if (gone) return;
    geo = g;
    for (const s of g.stops) pos[s.id] = { x: s.x / g.w * 100, y: s.y / g.h * 100 };
    for (const s of stops) {
      if (pos[s.id]) continue;
      const p = project(g, s.lat, s.lon);
      pos[s.id] = { x: p.x / g.w * 100, y: p.y / g.h * 100 };
    }
    draw();
    frame.dataset.ready = '1';
    el.dataset.ready = '1';
    // the desk's one-press paper (DESIGN 7) asks for the sheet on the first stop: open it over this map
    const first = app.outfitFor ?? null;
    app.outfitFor = null;
    if (first && stopOf(content, first)) {
      if (first !== selected) select(first, { keepFocus: true });
      const o = outfitState(first);
      if (o.ok) nav.openOutfit(first); else showToast(o.reason);
    }
  });
  // label widths change when the page's own font arrives, and the placement was measured before it
  document.fonts?.ready.then(() => { if (!gone && geo) { drawMap(); snapList(); } });
  // and any face that still arrives later places labels and captions again, measured on the font they are drawn in
  const onFontsLoaded = () => { if (!gone && geo) { drawMap(); snapList(); } };
  document.fonts?.addEventListener('loadingdone', onFontsLoaded);

  return {
    el, key, draw,
    hasDraft: () => !!outfit || pendingStop !== null,
    prepareOutfit: stopId => { pendingStop = stopId; },
    showOutfit, hideOutfit,
    focusFirst: () => boardTitle.focus(),
    destroy() { gone = true; clearTimeout(toastTimer); removeEventListener('resize', onResize); document.fonts?.removeEventListener('loadingdone', onFontsLoaded); hideOutfit(); },
  };
}
