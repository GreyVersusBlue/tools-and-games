// audio.mjs — Integer Foundry's sound (AU22), plain Node, no browser, no ffmpeg.
//
//   node Projects/integer-foundry/test/audio.mjs
//
// Exits non-zero on any miss (#13). js/audio.js is handed a fake AudioContext, a
// fake storage and a clock the test moves, so every assertion reads what the
// module did, not a copy of it (#34). The cues are pure samples (renderCue), so
// the levels are measured here on the very samples the page plays. What needs
// the real page (the button, the real tick(), a reload) is test/audio-browser.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = await import(pathToFileURL(path.join(HERE, '..', 'js', 'audio.js')).href);
const html = fs.readFileSync(path.join(HERE, '..', '..', 'integer-foundry.html'), 'utf8');
const src = fs.readFileSync(path.join(HERE, '..', 'js', 'audio.js'), 'utf8');

let pass = 0, fail = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { pass++; console.log('  ok   ' + what); }
  else { fail++; console.error('  FAIL ' + what + (detail ? '  ' + detail : '')); }
};
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const db = x => 20 * Math.log10(x);

/* ------------------------------------------------------------ the fakes */
function fakeContext({ refuseResume = false } = {}) {
  const ctx = {
    state: 'suspended', sampleRate: 44100, resumed: 0, started: [], destination: { kind: 'destination' }, gains: [],
    resume() { ctx.resumed++; if (!refuseResume) ctx.state = 'running'; return Promise.resolve(); },
    createGain() { const n = { gain: { value: 1 }, out: [], connect(d) { n.out.push(d); } }; ctx.gains.push(n); return n; },
    createBuffer: (ch, len) => { const d = new Float32Array(len); return { length: len, data: d, getChannelData: () => d }; },
    createBufferSource() { const s = { buffer: null, connect(d) { s.to = d; }, start(at) { ctx.started.push({ buffer: s.buffer, to: s.to, at }); } }; return s; },
  };
  return ctx;
}
const memStorage = (seed = {}) => { const m = { ...seed }; return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
function rig({ storage = memStorage(), visible = () => true, ctxOpts } = {}) {
  const r = { ctx: null, made: 0, t: 0, storage };
  r.s = A.createFoundrySound({
    storage, visible, now: () => r.t,
    makeContext: () => { r.made++; r.ctx = fakeContext(ctxOpts); return r.ctx; },
  });
  return r;
}

/* ------------------------------------------------------- the pitch mapping */
console.log('the pitch of a delivery');
const PENT = new Set([0, 2, 4, 7, 9]);
const semis = f => 12 * Math.log2(f / 261.6256);
const samples = [0, 1, 2, 3, 5, 8, 13, 100, 1000, 4095, 5000, 1e6, 1e15, 1e300, Number.MAX_VALUE, Infinity, 0.5, 2.7,
  -1, -2, -7, -100, -1e6, -1e300, -Infinity, NaN, -0, '12', '', null, undefined, {}, [], 12n, -9n, 'abc'];
let allFinite = true, allOnScale = true, inRange = true;
for (const v of samples) {
  const f = A.chimeHz(v), d = A.chimeDegree(v);
  const sm = Math.round(semis(f));
  if (!Number.isFinite(f) || !Number.isInteger(d) || d < 0 || d > A.MAX_DEGREE) allFinite = false;
  if (Math.abs(semis(f) - sm) > 1e-6 || !PENT.has(((sm % 12) + 12) % 12)) allOnScale = false;
  if (f < 120 || f > 1400) inRange = false;
}
ok(allFinite, 'every value, however odd (NaN, Infinity, huge, negative, a string, a bigint), maps to a whole step 0..12');
ok(allOnScale, 'every pitch is a note of the C pentatonic scale');
ok(inRange, 'every pitch sits between 120 and 1400 Hz');
{
  const pos = [0, 1, 2, 3, 5, 8, 13, 100, 1000, 4095, 5000, 1e6, 1e300, Infinity].map(A.chimeHz);
  ok(pos.every((f, i) => i === 0 || f >= pos[i - 1]), 'a bigger value never sounds lower');
  eq([A.chimeDegree(1e300), A.chimeDegree(Infinity), A.chimeDegree(1e9)], [12, 12, 12], 'the top of the range is a ceiling, not a climb');
  ok(A.chimeHz(-5) < A.chimeHz(5) && Math.abs(A.chimeHz(5) / A.chimeHz(-5) - 2) < 1e-9, 'a negative value is the same note an octave lower');
  ok(A.chimeHz(1) < A.chimeHz(1000), 'a small value is lower than a large one');
  eq([A.chimeHz(7), A.chimeHz(7)], [A.chimeHz(7), A.chimeHz(7)], 'the same value is the same pitch');
}

/* ------------------------------------------------------------------ levels */
console.log('levels, measured on the samples the page plays');
const peakOf = d => { let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return p; };
const rmsOf = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); };
for (const rate of [44100, 48000]) {
  const peaks = {};
  for (const id of A.CUE_IDS) {
    const d = A.renderCue(id, rate, A.chimeHz(30));
    peaks[id] = db(peakOf(d));
    ok(d.every(Number.isFinite), `${id} @${rate}: every sample is a number`);
    ok(peaks[id] <= -3, `${id} @${rate}: peak ${peaks[id].toFixed(2)} dBFS is at or below -3`);
    ok(d.length / rate <= 10 && d.length / rate > 0.05, `${id} @${rate}: ${(d.length / rate).toFixed(2)} s is a sensible length`);
    const tail = peakOf(d.subarray(d.length - Math.floor(0.005 * rate)));
    ok(Math.abs(d[0]) < 0.02 && tail < 0.001, `${id} @${rate}: starts and ends at silence (no click)`);
  }
  const one = ['place', 'blocked', 'purchase', 'prestige'].map(i => peaks[i]);
  ok(Math.max(...one) - Math.min(...one) <= 3, `@${rate}: place, blocked, purchase and prestige peak within 3 dB of each other`, one.map(x => x.toFixed(1)).join(' '));
  const chimePeaks = Array.from({ length: 13 }, (_, k) => db(peakOf(A.renderCue('chime', rate, A.chimeHz(2 ** k - 1)))));
  ok(chimePeaks.every(p => p <= -3), `@${rate}: the chime at all 13 pitches peaks at or below -3`);
  ok(Math.min(...one) - Math.max(...chimePeaks) >= 6, `@${rate}: the chime sits 6 dB or more under the stings`, `${(Math.min(...one) - Math.max(...chimePeaks)).toFixed(1)} dB`);
  const stings = ['purchase', 'prestige'].map(i => db(rmsOf(A.renderCue(i, rate))));
  const chimeRms = db(rmsOf(A.renderCue('chime', rate, 523.25)));
  ok(chimeRms + 6 <= Math.min(...stings), `@${rate}: by RMS too the chime is 6 dB or more under the stings`, `${chimeRms.toFixed(1)} vs ${stings.map(x => x.toFixed(1))}`);
}
{
  const a = A.renderCue('prestige', 44100), b = A.renderCue('prestige', 44100);
  ok(a.length === b.length && a.every((x, i) => x === b[i]), 'a render is the same every time (no random source)');
  const rnd = Math.random; Math.random = () => { throw new Error('Math.random was called'); };
  let threw = null;
  try { for (const id of A.CUE_IDS) A.renderCue(id, 44100, 440); const r = rig(); r.s.set(true); r.s.cue('place'); r.s.deliver(5); } catch (e) { threw = e.message; }
  Math.random = rnd;
  ok(threw === null, 'no cue, no throttle and no switch ever calls Math.random', threw || '');
  ok(!/Math\.random/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'audio.js does not even mention Math.random outside comments');
}

/* ------------------------------------------------- off by default, opt-in */
console.log('the switch');
{
  const r = rig();
  eq([r.s.enabled, r.made], [false, 0], 'a fresh player is off and made no context');
  eq(Object.keys(r.storage.m), [], 'a fresh player wrote nothing to storage');
  const asked = ['place', 'blocked', 'purchase', 'prestige'].map(c => r.s.cue(c)).concat(r.s.deliver(9));
  eq([asked, r.made, r.s.probe.requests.length], [[false, false, false, false, false], 0, 0], 'off: no cue plays, no context is made, nothing is even recorded');
  r.s.unlock();
  eq(r.made, 0, 'off: unlock() makes nothing either');
}
{
  const r = rig();
  r.s.set(true);
  eq([r.s.enabled, r.made, r.ctx.resumed], [true, 1, 1], 'turning on makes the context and calls resume() on it, in that same call');
  eq(r.storage.m, { 'integer-foundry-sound-v1': '1' }, 'it is stored under its own new key');
  eq(r.ctx.gains.filter(g => g.out.includes(r.ctx.destination)).length, 1, 'one master gain leads to the destination');
  r.s.set(true);
  eq(r.made, 1, 'turning on twice makes one context');
  r.s.set(false);
  eq([r.s.enabled, r.storage.m['integer-foundry-sound-v1']], [false, '0'], 'turning off stores that');
  const before = r.ctx.started.length;
  r.s.cue('place'); r.s.deliver(3);
  eq(r.ctx.started.length, before, 'off again: nothing starts');
}
{
  const first = rig();
  first.s.set(true);
  const again = rig({ storage: first.storage });
  eq([again.s.enabled, again.made], [true, 0], 'the next visit starts on, with no context yet');
  again.s.cue('place');
  eq(again.made, 0, 'a cue asked before any gesture still makes no context');
  eq(again.s.probe.played, [], '...and plays nothing');
  again.s.unlock();
  eq([again.made, again.ctx.resumed], [1, 1], 'the first gesture (unlock) makes it and calls resume()');
  again.s.unlock();
  eq(again.made, 1, 'a second gesture makes no second context');
  const off = rig({ storage: memStorage({ 'integer-foundry-sound-v1': '0' }) });
  eq(off.s.enabled, false, 'a stored 0 reads off');
  const junk = rig({ storage: memStorage({ 'integer-foundry-sound-v1': 'yes' }) });
  eq(junk.s.enabled, false, 'a stored value that is not 1 reads off');
}
{
  // a hostile or missing localStorage must never throw or turn the sound on
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  let r, threw = null;
  try { r = rig({ storage: boom }); r.s.set(true); r.s.cue('place'); r.s.set(false); } catch (e) { threw = e.message; }
  ok(threw === null, 'storage that throws on read and write never throws out', threw || '');
  eq(rig({ storage: boom }).s.enabled, false, 'and reads as off');
  const getter = A.createFoundrySound({ storage: () => { throw new Error('SecurityError'); }, makeContext: () => fakeContext(), now: () => 0 });
  eq(getter.enabled, false, 'a localStorage getter that throws reads as off');
  ok((() => { try { getter.set(true); return true; } catch (e) { return false; } })(), '...and turning on still works for this visit');
  ok(rig({ storage: null }).s.enabled === false, 'no storage at all reads as off');
  const noCtx = A.createFoundrySound({ storage: memStorage(), makeContext: () => null, now: () => 0 });
  ok((() => { try { noCtx.set(true); noCtx.cue('place'); noCtx.deliver(1); return true; } catch (e) { return false; } })(), 'a browser with no AudioContext does nothing, quietly');
  const refuse = rig({ ctxOpts: { refuseResume: true } });
  refuse.s.set(true);
  ok(refuse.ctx.resumed === 1, 'a context that stays suspended was still asked to resume');
}

/* ------------------------------------------------- each event, its own cue */
console.log('each cue starts its own samples');
{
  const r = rig(); r.s.set(true);
  const rate = r.ctx.sampleRate;
  const same = (buf, want) => buf.data.length === want.length && buf.data.every((x, i) => x === want[i]);
  for (const id of ['place', 'blocked', 'purchase', 'prestige']) {
    const n = r.ctx.started.length;
    ok(r.s.cue(id) === true, `${id}: cue() reports that it played`);
    eq(r.ctx.started.length, n + 1, `${id}: one source starts`);
    ok(same(r.ctx.started[n].buffer, A.renderCue(id, rate)), `${id}: the buffer is exactly renderCue('${id}')`);
    ok(r.ctx.started[n].to === r.ctx.gains[0], `${id}: it goes through the master gain`);
  }
  eq(r.s.probe.played, ['place', 'blocked', 'purchase', 'prestige'], 'the probe saw the four cues in order');
  r.t = 1000;
  for (const [v, hzWant] of [[1, A.chimeHz(1)], [1000, A.chimeHz(1000)], [-6, A.chimeHz(-6)]]) {
    r.t += 1000;
    const n = r.ctx.started.length;
    ok(r.s.deliver(v) === true, `deliver(${v}) plays`);
    ok(same(r.ctx.started[n].buffer, A.renderCue('chime', rate, hzWant)), `deliver(${v}): the buffer is the chime at ${hzWant.toFixed(1)} Hz`);
  }
  const keys = new Set(r.ctx.started.map(s => s.buffer));
  ok(keys.size === 7, 'seven plays, seven distinct pitches or cues');
  r.t += 1000; r.s.deliver(1);
  ok(r.ctx.started.at(-1).buffer === r.ctx.started[4].buffer, 'the same value reuses its rendered buffer');
  let threw = null;
  try { r.s.cue('nonsense'); } catch (e) { threw = e.message; }
  ok(threw !== null, 'an unknown cue id is an error here (the page wraps every call so it can never reach the game)');
}

/* ------------------------------------------------------------- the throttle */
console.log('deliveries: at most four a second, extras dropped, never queued');
/** Count the most chimes in any closed one-second window of the played times. */
const busiest = times => { let m = 0; for (let i = 0; i < times.length; i++) { let n = 0; for (let j = i; j < times.length && times[j] - times[i] <= 1000; j++) n++; m = Math.max(m, n); } return m; };
function run(stepMs, perStep, seconds = 60, vis = () => true) {
  const r = rig({ visible: vis }); r.s.set(true);
  const times = []; let asked = 0;
  const p = r.s.probe;
  for (r.t = 0; r.t < seconds * 1000; r.t += stepMs) {
    for (let k = 0; k < perStep; k++) {
      asked++;
      const n = r.ctx.started.length;
      r.s.deliver(k * 7 + 1);
      if (r.ctx.started.length > n) times.push(r.t);
    }
  }
  return { r, times, asked, p };
}
for (const [label, step, per] of [['the real pace: 550 ms ticks, three sinks each', 550, 3], ['10x speed: a tick every 55 ms', 55, 3], ['100x: a tick every 5.5 ms', 5.5, 3], ['a tick every millisecond, 3 deliveries', 1, 3]]) {
  const { r, times, asked } = run(step, per);
  ok(busiest(times) <= 4, `${label}: at most 4 chimes in any one second over 60 s`, `busiest ${busiest(times)}`);
  ok(times.length > 60, `${label}: it still chimes (${times.length} played of ${asked} asked)`);
  eq([r.s.probe.asks, r.s.probe.plays + r.s.probe.dropped], [asked, asked], `${label}: every delivery asked its cue, and each was played or dropped (none lost silently)`);
}
{
  const { r, times } = run(0.001, 1, 5);
  ok(busiest(times) <= 4, 'a million deliveries inside five seconds still gives at most 4 a second');
}
{
  // a hidden tab's catch-up: a thousand ticks at one instant
  const r = rig(); r.s.set(true); r.t = 5000;
  for (let i = 0; i < 1000; i++) r.s.deliver(i);
  eq(r.ctx.started.length, 1, 'a thousand deliveries at one instant play exactly one chime');
  const n = r.ctx.started.length;
  r.t = 60000;
  eq(r.ctx.started.length, n, 'and nothing is queued: a minute later nothing plays on its own');
  r.s.deliver(1);
  eq(r.ctx.started.length, n + 1, 'the next real delivery plays');
  r.t = 60100; r.s.deliver(1);
  eq(r.ctx.started.length, n + 1, 'one 100 ms later is dropped');
  r.t = 60260; r.s.deliver(1);
  eq(r.ctx.started.length, n + 2, 'one 260 ms later plays');
  r.t = 10; r.s.deliver(1);
  eq(r.ctx.started.length, n + 2, 'a clock that jumps backwards drops, it does not let a burst through');
}
{
  let vis = false;
  const { times } = run(550, 3, 10, () => vis);
  eq(times.length, 0, 'a hidden tab chimes nothing');
}

/* ----------------------------------------------- the page wires it, by name */
console.log('the page');
{
  eq((html.match(/<button id="sound-btn"[^>]*>Sound<\/button>/g) || []).length, 1, 'one button, labelled "Sound"');
  ok(/<button id="sound-btn" type="button" aria-pressed="false">Sound<\/button>/.test(html), 'it starts aria-pressed="false" (off by default)');
  ok(/import \{ getSound \} from '\.\/integer-foundry\/js\/audio\.js'/.test(html), 'the page imports the module');
  const count = re => (html.match(re) || []).length;
  eq(count(/sfx\.cue\('blocked'\)/g), 2, "both blocked placements ask for 'blocked'");
  eq(count(/sfx\.cue\('place'\)/g), 1, "placeTile asks for 'place' once");
  eq(count(/sfx\.cue\('purchase'\)/g), 1, "the shop asks for 'purchase' once");
  eq(count(/sfx\.cue\('prestige'\)/g), 1, "Meltdown asks for 'prestige' once");
  eq(count(/sfx\.deliver\(/g), 1, 'one delivery site');
  ok(/sfx\.deliver\(value\);/.test(html), 'the delivery passes the delivered value');
  const tickBody = html.slice(html.indexOf('function tick()'), html.indexOf('let rateWindow'));
  ok(tickBody.includes('sfx.deliver(value)') && !/AudioContext|createBuffer|renderCue/.test(tickBody), 'tick() only asks; it builds no audio');
  ok(!/new (webkit)?AudioContext|AudioContext\(/.test(html), 'the page itself never makes a context');
  ok(!/AudioContext\(/.test(src.slice(0, src.indexOf('export function getSound'))) , 'the module makes no context at import time');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
