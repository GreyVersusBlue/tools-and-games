// node test/audio.mjs
//
// Aphelion's sound (AU15), against a stub AudioContext that records the node
// graph. Whether it sounds right is for a person with ears; this checks what the
// code asks the browser to make: that no raw square, saw or noise reaches the
// output, that the mute is remembered and cannot throw, that resume() is
// called, and that the bell bed and the hull tick keep to their intervals over
// ten minutes. Exits non-zero on any failure (#13).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.join(HERE, '..');
const A = await import(pathToFileURL(path.join(PROJECT, 'src', 'audio.js')).href);
const { createAudio, makeSequencer, MUTE_KEY, BELL_NOTES, midiHz, readMuted } = A;

// The spec's numbers, written here and not imported: a test that reads its bounds from the module it checks cannot catch the module moving them (#34).
const BELL_MIN = 8, BELL_MAX = 20, HULL_MIN = 20, HULL_MAX = 60;

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
};
const group = n => console.log(`\n${n}`);

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---- the stub: every node keeps what it was connected to, so the graph can be walked ----
class Param {
  constructor(v = 0) { this.value = v; this.calls = []; }
  setValueAtTime(v, t) { this.calls.push(['set', v, t]); this.value = v; }
  linearRampToValueAtTime(v, t) { this.calls.push(['lin', v, t]); }
  exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); }
  setTargetAtTime(v, t, k) { this.calls.push(['target', v, t, k]); this.value = v; }
}
let resumes = 0;
class StubCtx {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 8000; this.destination = { kind: 'destination', out: [] }; this.nodes = []; }
  node(kind, extra = {}) {
    const n = { kind, out: [], connect(to) { n.out.push(to); return to; }, start() {}, stop() {}, ...extra };
    this.nodes.push(n); return n;
  }
  createGain() { return this.node('gain', { gain: new Param(1) }); }
  createOscillator() { return this.node('osc', { frequency: new Param(440), type: 'sine' }); }
  createBiquadFilter() { return this.node('filter', { frequency: new Param(350), Q: new Param(1), type: 'lowpass' }); }
  createStereoPanner() { return this.node('pan', { pan: new Param(0) }); }
  createConvolver() { return this.node('convolver', { buffer: null }); }
  createBufferSource() { return this.node('source', { buffer: null, loop: false }); }
  createBuffer(ch, n) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { getChannelData: c => d[c] }; }
  resume() { resumes++; this.state = 'running'; return Promise.resolve(); }
}
const mkStore = (seed = {}) => ({ d: { ...seed }, setItem(k, v) { this.d[k] = String(v); }, getItem(k) { return this.d[k] ?? null; } });
const make = (o = {}) => createAudio({ Ctx: StubCtx, storage: mkStore(), rand: mulberry32(7), autoPump: false, ...o });

// The raw-wave sources that reach the destination without a filter in the way.
// A square or saw needs a lowpass; noise needs a lowpass or a bandpass (it is
// wideband). Sines and triangles are soft already.
function unfiltered(ctx) {
  const bad = [];
  for (const o of ctx.nodes) {
    const raw = (o.kind === 'osc' && ['square', 'sawtooth'].includes(o.type)) || o.kind === 'source';
    if (!raw) continue;
    const need = o.kind === 'source' ? ['lowpass', 'bandpass'] : ['lowpass'];
    const seen = new Set();
    const walk = n => {
      if (!n || seen.has(n)) return false;
      seen.add(n);
      if (n === ctx.destination) return true;
      if (n.kind === 'filter' && need.includes(n.type)) return false;
      return (n.out || []).some(walk);
    };
    if (walk(o)) bad.push(`${o.kind}${o.type !== 'sine' && o.kind === 'osc' ? ' ' + o.type : ''}`);
  }
  return bad;
}
// Every oscillator or source can reach the destination at all (a dead node proves nothing). The 0.05 Hz LFO is left out: it drives a filter's frequency, not the output.
const reachesOut = (ctx, pred) => ctx.nodes.filter(pred).every(o => { const seen = new Set(); const walk = n => !!n && !seen.has(n) && (seen.add(n), n === ctx.destination || (n.out || []).some(walk)); return walk(o); });

group('the graph: nothing raw reaches the output');
{
  const a = make();
  a.initAudio();
  const ctx = a.context();
  a.sfx.airlock(); a.sfx.scan(); a.sfx.click(); a.sfx.step(); a.sfx.done(); a.sfx.chime(); a.sfx.water();
  a.pump(700);                                       // 700 s of bells and ticks, scheduled
  const saws = ctx.nodes.filter(n => n.kind === 'osc' && n.type === 'sawtooth').length;
  const squares = ctx.nodes.filter(n => n.kind === 'osc' && n.type === 'square').length;
  const sources = ctx.nodes.filter(n => n.kind === 'source').length;
  ok(saws === 1 && squares === 2, 'the airlock saw and both scan squares were made', `${saws} saw, ${squares} squares`);
  ok(sources > 10, 'the air layer and many hull ticks were made (noise sources)', `${sources}`);
  const bad = unfiltered(ctx);
  ok(bad.length === 0, 'no unfiltered square, saw or noise reaches the destination', bad.join(', '));
  ok(reachesOut(ctx, n => (n.kind === 'osc' && n.frequency.value > 1) || n.kind === 'source'), 'every oscillator and source does reach the destination (the walk is not vacuous)');
  ok(ctx.destination.out.length === 0 && ctx.nodes.filter(n => n.out.includes(ctx.destination)).length === 1,
    'the master gain is the only node wired to the destination');
}

group('the mute');
{
  const store = mkStore();
  const a = make({ storage: store });
  ok(a.isMuted() === false, 'sound starts ON with nothing saved (D2)');
  a.initAudio();
  const master = () => a.context().nodes.find(n => n.out.includes(a.context().destination));
  ok(master().gain.value === 1, 'master gain is 1 when not muted');
  ok(a.setMuted(true) === true && a.isMuted(), 'setMuted(true) mutes');
  ok(store.d[MUTE_KEY] === '{"muted":true}', 'the mute is written under its own key', MUTE_KEY);
  ok(master().gain.value === 0, 'the master gain goes to 0');
  const b = make({ storage: store });                 // a reload: a new instance on the same storage
  ok(b.isMuted() === true, 'a reload finds it still muted');
  b.initAudio();
  const mb = b.context().nodes.find(n => n.out.includes(b.context().destination));
  ok(mb.gain.value === 0, 'and the new context starts silent, before any click');
  b.toggleMute();
  ok(JSON.parse(store.d[MUTE_KEY]).muted === false && make({ storage: store }).isMuted() === false, 'unmuting is remembered too');
  ok(readMuted({ getItem: () => '{broken' }) === false, 'a corrupt saved value reads as sound on');
  ok(Object.keys(store.d).join() === MUTE_KEY, 'nothing else was written to storage (no existing key touched)');
}

group('nothing throws without storage or without an AudioContext');
{
  let threw = null;
  try {
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    const a = make({ storage: blocked });
    a.initAudio(); a.setMuted(true); a.toggleMute(); a.setHumLevel(0.3); a.sfx.airlock(); a.pump(100);
    ok(true, 'blocked localStorage: init, mute, toggle and cues do not throw');
    const b = make({ storage: () => { throw new Error('reading the property throws'); } });
    b.setMuted(true);
    ok(b.isMuted() === true, 'a storage getter that throws: the mute holds for the visit');
    const c = make({ Ctx: null });
    c.initAudio(); c.setHumLevel(0.5); c.sfx.click(); c.sfx.airlock(); c.setMuted(true); c.pump(10); c.wake();
    ok(c.context() === null && c.isMuted() === true, 'no AudioContext: everything is a no-op and the mute still works');
    const d = make({ Ctx: class { constructor() { throw new Error('refused'); } } });
    d.initAudio(); d.sfx.click();
    ok(d.context() === null, 'a context that refuses to be made leaves the game silent, not broken');
    const e = createAudio({ autoPump: false });       // the real defaults under Node: no window at all
    e.initAudio(); e.setMuted(false); e.sfx.scan();
    ok(e.context() === null, 'no window at all (Node): defaults resolve to nothing, no throw');
  } catch (err) { threw = err; }
  ok(threw === null, 'none of that threw', threw && String(threw));
}

group('resume() on the gesture');
{
  resumes = 0;
  const a = make();
  a.initAudio();
  ok(resumes === 1 && a.context().state === 'running', 'initAudio resumes the new context', `${resumes} call`);
  a.context().state = 'suspended';
  a.initAudio();
  ok(resumes === 2, 'a second initAudio (a second gesture) resumes a context the browser suspended');
  a.context().state = 'suspended';
  a.setMuted(true);
  ok(resumes === 3, 'the mute click is a gesture too and resumes');
  a.context().state = 'running';
  a.initAudio();
  ok(resumes === 3, 'a running context is not resumed again');
}

group('the bell bed and the hull tick: ten minutes');
{
  const REAL = 600;
  const gaps = (ev, kind) => { const t = ev.filter(e => e.kind === kind).map(e => e.t); return { t, g: t.slice(1).map((x, i) => x - t[i]) }; };
  for (const [name, rand] of [['seed 1', mulberry32(1)], ['seed 2', mulberry32(2)], ['seed 3', mulberry32(3)], ['always 0', () => 0], ['always 1', () => 0.999999999], ['alternating', (() => { let i = 0; return () => (i++ % 2); })()]]) {
    const s = makeSequencer(rand, 0);
    const ev = [];
    for (let t = 0; t <= REAL; t += 0.25) ev.push(...s.advance(t));       // the way the live pump walks it
    const b = gaps(ev, 'bell'), h = gaps(ev, 'hull');
    ok(b.t.length >= REAL / BELL_MAX - 1 && b.t.length <= REAL / BELL_MIN + 1, `${name}: ${b.t.length} bells in 10 minutes`);
    ok(b.t[0] >= BELL_MIN && b.t[0] <= BELL_MAX && b.g.every(x => x >= BELL_MIN - 1e-9 && x <= BELL_MAX + 1e-9),
      `${name}: every bell gap, and the first, is inside ${BELL_MIN}-${BELL_MAX} s`, `min ${Math.min(...b.g).toFixed(2)} max ${Math.max(...b.g).toFixed(2)}`);
    ok(h.t.length >= REAL / HULL_MAX - 1 && h.t.length <= REAL / HULL_MIN + 1, `${name}: ${h.t.length} hull ticks in 10 minutes`);
    ok(h.t[0] >= HULL_MIN && h.t[0] <= HULL_MAX && h.g.every(x => x >= HULL_MIN - 1e-9 && x <= HULL_MAX + 1e-9),
      `${name}: every hull gap, and the first, is inside ${HULL_MIN}-${HULL_MAX} s`, `min ${Math.min(...h.g).toFixed(2)} max ${Math.max(...h.g).toFixed(2)}`);
  }
  // The real instance, through its own graph: the bells a context was asked to play.
  const a = make({ rand: mulberry32(11) });
  a.initAudio();
  const ctx = a.context();
  const ev = a.pump(REAL);
  const starts = ev.filter(e => e.kind === 'bell').map(e => e.t);
  ok(starts.length > 25, 'the instance schedules bells', `${starts.length}`);
  const BB = 10;               // Bb is pitch class 10; Dorian steps 0 2 3 5 7 9 10 above it
  const allowed = new Set([0, 2, 3, 5, 7, 9, 10].map(d => (BB + d) % 12));
  ok(ev.filter(e => e.kind === 'bell').every(e => allowed.has(e.midi % 12)), 'every bell is a note of B-flat Dorian (Bb C Db Eb F G Ab)');
  ok(BELL_NOTES.every(m => allowed.has(m % 12)) && Math.abs(midiHz(70) - 466.16) < 0.01, 'the note table is Dorian, and Bb4 is 466.16 Hz');
  const sines = ctx.nodes.filter(n => n.kind === 'osc' && n.type === 'sine').length;
  ok(sines > 3 + starts.length * 3 - 1, 'each bell is made of sine partials only', `${sines} sines`);
}

group('the bed follows comfort');
{
  const a = make();
  a.initAudio();
  const ctx = a.context();
  const bedF = ctx.nodes.find(n => n.kind === 'filter' && n.frequency.value > 2900 && n.frequency.value < 3100);
  ok(!!bedF, 'the bed filter starts open at full comfort (3 kHz)');
  a.setHumLevel(0);
  ok(bedF.frequency.value < 800, 'comfort 0 closes it', `${bedF.frequency.value} Hz`);
  a.setHumLevel(1);
  ok(bedF.frequency.value > 2900, 'comfort 1 opens it again');
  const hum = ctx.nodes.find(n => n.kind === 'gain' && n.gain.calls.length && n.gain.calls.at(-1)[1] === 0.028);
  ok(!!hum, 'the hum level still goes 0.012 to 0.028 with comfort');
  a.setHumLevel(0);
  ok(Math.abs(ctx.nodes.find(n => n.kind === 'gain' && n.gain.calls.some(c => c[0] === 'target' && Math.abs(c[1] - 0.012) < 1e-9)).gain.value - 0.012) < 1e-9, 'and 0.012 at comfort 0');
}

group('the page wires it');
{
  const html = fs.readFileSync(path.join(PROJECT, 'index.html'), 'utf8');
  const main = fs.readFileSync(path.join(PROJECT, 'src', 'main.js'), 'utf8');
  ok(/<button[^>]*id="sound-toggle"[^>]*aria-pressed="false"[^>]*>\s*Mute\s*<\/button>/.test(html), 'the HUD has a native Mute button with aria-pressed');
  ok(/mountMute\(audio,\s*document\.getElementById\('sound-toggle'\)\)/.test(main), 'main.js mounts it on the shared audio instance');
  ok(/e\.code === 'KeyM'[\s\S]{0,200}toggleMute\(\)/.test(main), 'M toggles the mute');
  ok(/UI\.onTitleClick[\s\S]{0,120}initAudio\(\)/.test(main), 'the context is still made in the title click');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
