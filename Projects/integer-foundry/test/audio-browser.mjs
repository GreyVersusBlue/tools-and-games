// audio-browser.mjs — Integer Foundry's sound, on the real page (AU22).
//
//   node Projects/integer-foundry/test/audio-browser.mjs
//
// Exits non-zero on any miss (#13). test/audio.mjs holds the module's own
// numbers (pitch map, levels, the throttle) in plain Node; this drives the page:
// the "Sound" button, what a reload keeps, and the real tick(), clicks, shop and
// Meltdown calling the real module, which plays through a fake AudioContext that
// records every source it starts.
//
// Time is the test's. Before the page loads an init script replaces the 550 ms
// tick interval with a list the test calls by hand, and performance.now with a
// counter the test moves, so "60 simulated seconds" is 110 ticks and 60 000
// virtual ms, in no real time at all. Math.random is a seeded generator so two
// runs of the same factory are comparable.
//
// Borrows Tools/board-check's harness, like browser.mjs. Nothing is installed
// under Projects/.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, prepPage } from '../../../Tools/board-check/harness.mjs';
import { waitFor } from '../../../Tools/board-check/drive.mjs';
import { foundrySlot } from '../js/state.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8128; // browser.mjs is 8127
const BASE = `http://127.0.0.1:${PORT}`;
const URL_PAGE = BASE + '/Projects/integer-foundry.html';
const SAVE_KEY = 'integer-foundry-save-v1';
const SOUND_KEY = 'integer-foundry-sound-v1';

let checks = 0, failures = 0;
const t = {
  ok(cond, label, detail = '') {
    checks++;
    if (cond) console.log(`  ok    ${label}${detail ? '  ' + detail : ''}`);
    else { failures++; console.log(`  FAIL  ${label}${detail ? '  ' + detail : ''}`); }
  },
};
const eq = (a, b, label) => t.ok(JSON.stringify(a) === JSON.stringify(b), label, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const group = s => console.log('\n' + s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ----------------------------------------------------------- the init script */
/** Runs before the page's own scripts, in the page. */
function initScript(opts) {
  window.__t = 0;
  if (opts.virtual) performance.now = () => window.__t;
  window.__tickFns = [];
  if (opts.manual) {
    const real = window.setInterval.bind(window);
    window.setInterval = (f, ms, ...rest) => (ms === 550 ? (window.__tickFns.push(f), 9999) : real(f, ms, ...rest));
  }
  let a = 0x9e3779b9;   // mulberry32: the same stream every load
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  window.confirm = () => true;
  if (opts.denyStorage) Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
  const ac = window.__ac = { made: 0, resumed: 0, started: [], gains: 0 };
  window.AudioContext = window.webkitAudioContext = class {
    constructor() { ac.made++; this.state = 'suspended'; this.sampleRate = 44100; this.destination = {}; }
    resume() { ac.resumed++; if (ac.resumed > (opts.refuseResumes || 0)) this.state = 'running'; return Promise.resolve(); }
    createGain() { ac.gains++; return { gain: { value: 1 }, connect() {} }; }
    createBuffer(c, len) { const d = new Float32Array(len); return { length: len, getChannelData: () => d, copyToChannel: x => d.set(x) }; }
    createBufferSource() { return { buffer: null, connect() {}, start() { ac.started.push({ at: performance.now(), len: this.buffer.length }); } }; }
  };
}

async function openPage(browser, opts = {}, seed = null) {
  const p = await prepPage(browser, BASE, { width: 990, height: 600, dsf: 1 });
  const add = fn => (p.__engine === 'puppeteer' ? p.evaluateOnNewDocument(fn, opts) : p.addInitScript(fn, opts));
  await add(initScript);
  await p.goto(URL_PAGE, { waitUntil: 'load', timeout: 45000 });
  if (!opts.denyStorage) await p.evaluate(() => localStorage.clear());
  if (seed) {
    await p.evaluate(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
    await p.reload({ waitUntil: 'load', timeout: 45000 });
  }
  await p.waitForSelector('#grid .cell');
  await p.waitForSelector('#tools .tool-btn');
  return p;
}

/* ---------------------------------------------------------------- the helpers */
async function click(p, selector) {
  for (let attempt = 1; ; attempt++) {
    try { return await p.click(selector); }
    catch (e) {
      if (attempt >= 10 || !/detached from document|not clickable or not an Element/.test(String(e?.message))) throw e;
      await sleep(100);
    }
  }
}
/** Pick a tool and click a cell; the grid re-renders under a running game, so retry on a stale node. */
const put = async (p, tool, x, y) => { await click(p, `[data-tool="${tool}"]`); await click(p, `#grid .cell[data-x="${x}"][data-y="${y}"]`); };
const probe = p => p.evaluate(async () => {
  const m = await import('/Projects/integer-foundry/js/audio.js');
  const s = m.getSound(), pr = s.probe;
  return { enabled: s.enabled, played: [...pr.played], requests: [...pr.requests], asks: pr.asks, plays: pr.plays, dropped: pr.dropped, made: pr.made };
});
const ac = p => p.evaluate(() => ({ made: window.__ac.made, resumed: window.__ac.resumed, started: window.__ac.started.map(s => s.at), n: window.__ac.started.length }));
const pump = (p, n, stepMs) => p.evaluate((n, stepMs) => { for (let i = 0; i < n; i++) { window.__t += stepMs; for (const f of window.__tickFns) f(); } }, n, stepMs);
const stat = (p, id) => p.$eval(id, e => e.textContent.trim());
const btn = p => p.$eval('#sound-btn', e => ({ text: e.textContent.trim(), pressed: e.getAttribute('aria-pressed'), visible: !!e.offsetParent }));
const busiest = times => { let m = 0, j = 0; for (let i = 0; i < times.length; i++) { while (times[i] - times[j] > 1000) j++; m = Math.max(m, i - j + 1); } return m; };

/* ------------------------------------------------------------- seeded states */
const mem = () => { const m = {}; return { m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
/** A saved game, made with the game's own slot so it carries its own version stamp. */
function saved(edit) {
  const store = mem(), slot = foundrySlot(store);
  const s = slot.fresh();
  edit(s);
  slot.save(s);
  return { [SAVE_KEY]: store.m[SAVE_KEY] };
}
const put1 = (s, x, y, type, extra = {}) => { Object.assign(s.grid[y][x], { type, dir: 'E', ...extra }); };
/** Three lines, source > belt > +1 > sink, each asking for 2: all three sinks fill on the same tick. */
const threeLines = s => {
  s.unlocked.sink2 = true; s.unlocked.sink3 = true;
  [1, 2, 3].forEach((y, i) => {
    put1(s, 0, y, 'source'); put1(s, 1, y, 'belt'); put1(s, 2, y, 'add1'); put1(s, 3, y, 'sink', { sinkIndex: i });
    s.sinks[i] = { target: 2 };
  });
  s.lastSave = Date.now();
};

const server = await serve(PORT);
const browser = await launch({ headed: false });

try {
  /* ---------------------------------------------------------------- off */
  group('Sound is off until the player turns it on');
  {
    const p = await openPage(browser, { manual: true, virtual: true }, saved(threeLines));
    eq(await btn(p), { text: 'Sound', pressed: 'false', visible: true }, 'a visible button labelled "Sound", aria-pressed false');
    eq(await p.evaluate(k => localStorage.getItem(k), SOUND_KEY), null, 'nothing stored for it yet');
    await put(p, 'belt', 5, 4);
    await put(p, 'belt', 0, 1);                       // an occupied cell: a blocked placement, silently
    await pump(p, 110, 550);                          // a minute of the factory
    const orders = await stat(p, '#stat-orders');
    t.ok(Number(orders) >= 3, 'the factory ran and filled orders with sound off', `${orders} orders filled`);
    const a = await ac(p);
    eq([a.made, a.resumed, a.n], [0, 0, 0], 'no AudioContext was made, resumed or started: placing, blocking and 110 ticks with deliveries');
    eq((await probe(p)).asks, 0, 'and not one cue was even asked for');
    eq(await p.evaluate(k => localStorage.getItem(k), SOUND_KEY), null, 'still nothing stored');
    await p.close();
  }

  /* ------------------------------------------------------------- toggle */
  group('The switch');
  {
    const p = await openPage(browser, {});
    await click(p, '#sound-btn');
    eq(await btn(p), { text: 'Sound', pressed: 'true', visible: true }, 'pressing it sets aria-pressed true and keeps the label "Sound"');
    let a = await ac(p);
    eq([a.made, a.resumed], [1, 1], 'that press made the context and called resume() on it');
    eq(await p.evaluate(k => localStorage.getItem(k), SOUND_KEY), '1', 'and stored it under the new key');
    await p.reload({ waitUntil: 'load', timeout: 45000 });
    await p.waitForSelector('#sound-btn');
    eq((await btn(p)).pressed, 'true', 'after a reload it is still on');
    a = await ac(p);
    eq(a.made, 0, 'but a reload alone makes no context: that waits for a gesture');
    await put(p, 'belt', 5, 4);
    a = await ac(p);
    eq([a.made, a.resumed], [1, 1], 'the first click on the page makes it and calls resume()');
    await put(p, 'belt', 6, 4);
    eq((await ac(p)).made, 1, 'the second makes no second context');
    await click(p, '#sound-btn');
    eq([(await btn(p)).pressed, await p.evaluate(k => localStorage.getItem(k), SOUND_KEY)], ['false', '0'], 'pressing again turns it off and stores that');
    const n = (await ac(p)).n;
    await put(p, 'belt', 7, 4);
    eq((await ac(p)).n, n, 'off again: placing a tile starts no source');
    await p.reload({ waitUntil: 'load', timeout: 45000 });
    await p.waitForSelector('#sound-btn');
    eq((await btn(p)).pressed, 'false', 'and a reload keeps it off');
    await p.close();
    // iOS refuses resume() on a pointerdown: a stored "on" asks again at the next gesture, then stops asking
    const r = await openPage(browser, { refuseResumes: 1 }, { [SOUND_KEY]: '1' });
    await click(r, '#topbar h1');
    await click(r, '#topbar h1');
    eq((await ac(r)).resumed, 2, 'a refused resume() is asked again at the next gesture');
    const asked = 2;
    await click(r, '#topbar h1');
    eq([(await ac(r)).made, (await ac(r)).resumed], [1, asked], 'and once the context runs it is not asked again');
    await r.close();
    // storage the browser refuses: the page loads, the switch still works for the visit, nothing throws
    const q = await openPage(browser, { denyStorage: true }, null);
    eq((await btn(q)).pressed, 'false', 'with localStorage blocked the page loads and the switch reads off');
    await click(q, '#sound-btn');
    eq([(await btn(q)).pressed, (await ac(q)).made], ['true', 1], 'and it still turns on for the visit');
    t.ok(!(q.__errs || []).length, 'with no page errors', JSON.stringify(q.__errs || []));
    await q.close();
  }

  /* ------------------------------------------------------- each event */
  group('Each event asks for its own cue');
  {
    const p = await openPage(browser, { virtual: true }, saved(s => { s.ingots = 1000; s.lifetimeIngots = 800; }));
    await click(p, '#sound-btn');
    let pr = await probe(p);
    eq(pr.requests, [], 'turning the switch on asks for no cue');
    await put(p, 'source', 0, 0);
    eq((await probe(p)).requests.at(-1), 'place', 'placing a Source asks for "place"');
    await put(p, 'belt', 0, 0);                       // onto the Source: occupied
    eq((await probe(p)).requests.at(-1), 'blocked', 'placing on an occupied cell asks for "blocked"');
    await put(p, 'sink', 4, 0);
    eq((await probe(p)).requests.at(-1), 'place', 'placing the first Sink asks for "place"');
    await put(p, 'sink', 5, 0);                       // only one sink slot is unlocked
    eq((await probe(p)).requests.at(-1), 'blocked', 'a Sink with no free slot asks for "blocked"');
    pr = await probe(p);
    eq(pr.requests, ['place', 'blocked', 'place', 'blocked'], 'four actions, four asks, in order, nothing extra');
    await put(p, 'source', 0, 0);                     // the same tool on the same tile rotates it
    eq((await probe(p)).asks, 4, 'rotating a placed tile (same tool, same cell) is not a placement and asks for nothing');
    await put(p, 'erase', 0, 0);
    eq((await probe(p)).asks, 4, 'clearing a tile asks for nothing');
    const shopBefore = await p.$$eval('#shop .buy-btn:not([disabled])', els => els.length);
    t.ok(shopBefore > 0, 'the shop has something affordable', `${shopBefore} buyable`);
    await click(p, '#shop .buy-btn:not([disabled])');
    eq((await probe(p)).requests.at(-1), 'purchase', 'buying a shop item asks for "purchase"');
    t.ok((await probe(p)).asks === 5, 'exactly one ask for the one purchase');
    await click(p, '#prestige-btn');
    eq((await probe(p)).requests.at(-1), 'prestige', 'a Meltdown asks for "prestige"');
    pr = await probe(p);
    eq([pr.asks, pr.plays], [6, 6], 'six asks and all six played (the context was made by the Sound press)');
    const a = await ac(p);
    eq(a.n, 6, 'and the fake context started six sources');
    await p.close();
  }

  /* ------------------------------------------------- a loaded save plays nothing */
  group('A loaded save, offline progress: silence');
  {
    const seed = { ...saved(s => { s.ingots = 40; s.lifetimeIngots = 900; s.recentIngotsPerSec = 5; s.lastSave = Date.now() - 3 * 3600 * 1000; threeLines(s); s.lastSave = Date.now() - 3 * 3600 * 1000; s.recentIngotsPerSec = 5; }), [SOUND_KEY]: '1' };
    const p = await openPage(browser, { manual: true, virtual: true }, seed);
    await put(p, 'belt', 7, 5);                       // a gesture makes the context; that placement is the only ask
    await sleep(900);                                 // the "welcome back" toast fires at 400 ms
    const toast = await p.$eval('#toast', e => e.textContent);
    t.ok(/Welcome back/.test(toast), 'the offline-progress toast really did show', toast);
    const pr = await probe(p);
    eq(pr.requests, ['place'], 'the load, the toast and the offline ingots asked for no cue; only the click did');
    await p.close();
  }

  /* ----------------------------------------------- the factory, 60 seconds */
  group('A full-speed factory for 60 simulated seconds');
  {
    const seed = { ...saved(threeLines), [SOUND_KEY]: '1' };
    const p = await openPage(browser, { manual: true, virtual: true }, seed);
    await put(p, 'belt', 7, 5);                       // the gesture
    const base = (await probe(p)).asks;
    const before = Number(await stat(p, '#stat-orders'));
    // the real pace: 550 ms ticks, one minute of them
    await pump(p, 110, 550);
    const filled = Number(await stat(p, '#stat-orders')) - before;
    t.ok(filled >= 3, 'the factory filled orders', `${filled} filled`);
    const pr = await probe(p);
    eq(pr.asks - base, filled, 'every order filled asked for exactly one chime');
    const a = await ac(p);
    const chimes = a.started.slice(1);                // the first source is the click's "place"
    t.ok(chimes.length >= 1, 'and at least one chime played', `${chimes.length} played`);
    t.ok(busiest(chimes) <= 4, 'at most 4 chimes in any one second', `busiest window ${busiest(chimes)}`);
    t.ok(pr.plays - 1 + pr.dropped >= filled, 'each delivery was played or dropped, none lost', `${pr.plays - 1} played + ${pr.dropped} dropped for ${filled}`);
    t.ok(pr.dropped >= 1, 'the three sinks fill on the same tick: two of the three chimes were dropped, not queued', `${pr.dropped} dropped`);
    await p.close();
  }
  {
    // a hidden tab catching up: a thousand ticks at one instant of real time
    const seed = { ...saved(threeLines), [SOUND_KEY]: '1' };
    const p = await openPage(browser, { manual: true, virtual: true }, seed);
    await put(p, 'belt', 7, 5);
    const n0 = (await ac(p)).n;
    await pump(p, 300, 0);
    const a = await ac(p);
    const chimes = a.n - n0;
    t.ok(chimes <= 1, 'three hundred ticks in one instant of real time play at most one chime', `${chimes}`);
    const pr = await probe(p);
    t.ok(pr.asks >= 2, 'the deliveries were asked for (and mostly dropped)', `${pr.asks} asks, ${pr.dropped} dropped`);
    const n1 = a.n;
    await sleep(700);
    eq((await ac(p)).n, n1, 'nothing queued: waiting plays nothing more');
    await p.close();
  }

  /* ----------------------------------------------- the simulation is unchanged */
  group('The simulation does not notice the sound');
  {
    const snap = async on => {
      const seed = { ...saved(threeLines), ...(on ? { [SOUND_KEY]: '1' } : {}) };
      const p = await openPage(browser, { manual: true, virtual: true }, seed);
      await put(p, 'belt', 7, 5);                     // the same click in both runs (and the gesture for the sound run)
      await pump(p, 110, 550);
      await sleep(700);                               // let the 350 ms flash classes clear
      const s = await p.evaluate(() => ({
        grid: document.getElementById('grid').innerHTML, ingots: document.getElementById('stat-ingots').textContent,
        orders: document.getElementById('stat-orders').textContent, log: document.getElementById('log').innerHTML,
        needs: [...document.querySelectorAll('.sink-target')].map(e => e.textContent),
      }));
      await p.close();
      return s;
    };
    const off = await snap(false), on = await snap(true);
    t.ok(JSON.stringify(off) === JSON.stringify(on), 'the same seeded factory, a minute on, is identical with sound off and on (grid, ingots, orders, log, sinks)');
    t.ok(Number(off.orders) >= 3, 'and it was a real run', `${off.orders} orders`);
  }
} finally {
  await browser.close();
  server.close?.();
}

console.log(`\n${checks} checks, ${failures} failed`);
process.exit(failures ? 1 : 0);
