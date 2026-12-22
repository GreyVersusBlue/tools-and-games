// node test/audio.mjs
//
// Golden Hour's small finds and night line (AU23), against a stub AudioContext
// that records the node graph. Whether it sounds right is for a person with
// ears; this checks what the code asks the browser to make: that the night line
// is silent until nightT passes its threshold and then plays a note every 20 to
// 40 s, on pentatonic notes, without drawing Math.random; that a mute or a
// suspended context schedules nothing and leaves nothing owed; that the horn
// and the tink obey the same rules. No browser, no port. Exits non-zero on any
// failure (#13).

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = await import(pathToFileURL(path.join(HERE, '..', 'js', 'audio.js')).href);
const { Soundscape, NIGHT_SCALE } = A;

// The spec's numbers, written here and not imported: a test that reads its bounds from the module it checks cannot catch the module moving them (#34).
const MIN = 20, MAX = 40, THRESHOLD = 0.6;
const HORN_TURNS_LO = 4, HORN_TURNS_HI = 7;      // the lamp's turns between two horns
// D major pentatonic, D4 to A5, in pitch classes: D E F# A B.
const PENTA_PC = new Set([2, 4, 6, 9, 11]);
const pitchClass = hz => ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12;

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
};
const group = n => console.log(`\n${n}`);

class Param {
  constructor(v = 0) { this.value = v; this.calls = []; }
  setValueAtTime(v, t) { this.calls.push(['set', v, t]); this.value = v; }
  linearRampToValueAtTime(v, t) { this.calls.push(['lin', v, t]); }
  exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); }
  setTargetAtTime(v, t, k) { this.calls.push(['target', v, t, k]); this.value = v; }
}
class StubCtx {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = { kind: 'destination' }; this.nodes = []; }
  node(kind, extra = {}) {
    const n = { kind, started: null, connect(to) { return to; }, start(t) { n.started = t; }, stop() {}, ...extra };
    this.nodes.push(n); return n;
  }
  createGain() { return this.node('gain', { gain: new Param(1) }); }
  createOscillator() { return this.node('osc', { frequency: new Param(440), type: 'sine' }); }
  createBiquadFilter() { return this.node('filter', { frequency: new Param(350), Q: new Param(1), type: 'lowpass' }); }
  createStereoPanner() { return this.node('pan', { pan: new Param(0) }); }
  createConvolver() { return this.node('convolver', { buffer: null }); }
  createBufferSource() { return this.node('source', { buffer: null, loop: false, playbackRate: new Param(1) }); }
  createBuffer(ch, n) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { getChannelData: c => d[c] }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
}
function make({ muted = false, state = 'running' } = {}) {
  const sc = new Soundscape();
  sc.setMuted(muted);
  const ctx = new StubCtx();
  ctx.state = state;
  sc.init(ctx);
  return { sc, ctx };
}
const oscs = ctx => ctx.nodes.filter(n => n.kind === 'osc');

// Count every Math.random draw made while fn runs.
function countRandom(fn) {
  const real = Math.random; let n = 0;
  Math.random = () => { n++; return real(); };
  try { fn(); } finally { Math.random = real; }
  return n;
}

// Drive the night line: update() every frame for `seconds`, with the clock the notes would be scheduled on kept in step. Returns the times of the new notes.
function run(sc, ctx, seconds, { dt = 1 / 30, nightT = 1 } = {}) {
  const times = [];
  const real = sc._pluck.bind(sc);
  sc._pluck = () => { times.push(ctx.currentTime); return real(); };
  sc.setNight(nightT);
  for (let t = 0; t < seconds; t += dt) { ctx.currentTime += dt; sc._tickNightLayer(dt); }
  sc._pluck = real;
  return times;
}

group('the night line waits for the threshold');
{
  const { sc, ctx } = make();
  const before = run(sc, ctx, 600, { nightT: THRESHOLD });     // exactly at the threshold is not past it
  ok(before.length === 0, `no note in ten minutes at nightT ${THRESHOLD}`, `${before.length}`);
  const dusk = run(sc, ctx, 600, { nightT: 0.3 });
  ok(dusk.length === 0, 'and none at dusk (nightT 0.3)');
  ok(sc.lastPluck === undefined, 'nothing was ever built');
  const start = ctx.currentTime;
  const after = run(sc, ctx, 600, { nightT: THRESHOLD + 0.01 });
  ok(after.length > 0, `notes begin once nightT passes ${THRESHOLD}`, `${after.length} in ten minutes`);
  ok(after[0] - start >= MIN && after[0] - start <= MAX, 'the first note is 20-40 s after the threshold, not at once', `${(after[0] - start).toFixed(1)} s`);
}

group('the interval is 20 to 40 s');
{
  for (const dt of [1 / 60, 1 / 30, 0.1, 0.25]) {
    const { sc, ctx } = make();
    const t = run(sc, ctx, 3600, { dt });
    const gaps = t.slice(1).map((x, i) => x - t[i]);
    ok(t.length >= 3600 / MAX - 1 && t.length <= 3600 / MIN + 1, `dt ${dt.toFixed(3)}: ${t.length} notes in an hour`);
    ok(t[0] >= MIN && t[0] <= MAX + 1e-6 && gaps.every(g => g >= MIN - 1e-6 && g <= MAX + 1e-6),
      `dt ${dt.toFixed(3)}: every gap and the first note inside ${MIN}-${MAX} s`, `min ${Math.min(...gaps).toFixed(2)} max ${Math.max(...gaps).toFixed(2)}`);
  }
}

group('the notes are pentatonic, and nobody else\'s tune');
{
  const { sc, ctx } = make();
  const hz = [];
  const real = sc._pluck.bind(sc);
  sc._pluck = () => { const r = real(); hz.push(r.hz); return r; };
  sc.setNight(1);
  for (let t = 0; t < 7200; t += 1 / 30) { ctx.currentTime += 1 / 30; sc._tickNightLayer(1 / 30); }
  ok(hz.length > 150, 'two hours of night', `${hz.length} notes`);
  ok(hz.every(f => PENTA_PC.has(pitchClass(f))), 'every note is D, E, F#, A or B');
  ok(hz.every(f => f >= 290 && f <= 890), 'and sits between D4 and A5');
  ok(hz.slice(1).every((f, i) => f !== hz[i]), 'no note repeats the one before');
  ok(new Set(hz).size >= 7, 'the line uses most of the scale', `${new Set(hz).size} distinct`);
  // Not a quotation: no fixed phrase. The line is a seeded walk, so any four-note window should rarely recur.
  const seen = new Map();
  for (let i = 0; i + 5 <= hz.length; i++) { const k = hz.slice(i, i + 5).join(); seen.set(k, (seen.get(k) || 0) + 1); }
  const most = Math.max(...seen.values());
  ok(most <= 5 && seen.size > 100, 'no five-note phrase comes round again and again', `commonest window ${most} times, ${seen.size} distinct`);
  // Each pluck is made of sines only.
  const o = oscs(ctx);
  ok(o.every(n => n.type === 'sine'), 'every oscillator the line made is a sine');
}

group('it draws no Math.random, and is the same every time');
{
  const a = make(), b = make();
  const draws = countRandom(() => { run(a.sc, a.ctx, 1200); });
  ok(draws === 0, 'twenty minutes of night line draw Math.random zero times', `${draws} draws`);
  const m = make(), n = make();
  const A1 = run(m.sc, m.ctx, 900), B1 = run(n.sc, n.ctx, 900);
  ok(A1.length > 5 && A1.join() === B1.join(), 'two soundscapes play the same notes at the same times (the module\'s own seed)');
  const hornDraws = countRandom(() => { const h = make(); h.sc.setNight(1); h.sc.lighthouseHorn(0.5); h.sc.shellTink('whelk'); h.sc.pageTurn(); });
  const pageOnly = countRandom(() => { const h = make(); h.sc.shellTink('whelk'); h.sc.pageTurn(); });
  const initOnly = countRandom(() => { make(); });
  ok(hornDraws === initOnly && pageOnly === initOnly, 'the tink, the page turn and the horn draw none either (only init does, for the existing noise buffer)', `${hornDraws} / ${pageOnly} / ${initOnly}`);
}

group('a mute, a suspended context or a hidden tab owes nothing');
{
  // muted from the start (the remembered mute): nothing is ever scheduled
  const m = make({ muted: true });
  const t = run(m.sc, m.ctx, 1200);
  ok(t.length === 0, 'muted: no note in twenty minutes');
  ok(m.sc.shellTink() === false && m.sc.pageTurn() === false && m.sc.lighthouseHorn(1) === false, 'muted: tink, page turn and horn all decline');
  const nodesAfterCues = m.ctx.nodes.length;
  m.sc.shellTink(); m.sc.pageTurn(); m.sc.lighthouseHorn(1);
  ok(m.ctx.nodes.length === nodesAfterCues, 'muted: the cues built no nodes at all');

  // muted partway: the timer is dropped, unmute starts a fresh 20-40 s, never a burst
  const p = make();
  run(p.sc, p.ctx, 100);
  p.sc._pluckTimer = 1;                    // a note owed in a second, when the mute lands
  p.sc.setMuted(true);
  const during = run(p.sc, p.ctx, 600);
  ok(during.length === 0, 'muted partway: silence for ten minutes');
  p.sc.setMuted(false);
  const start = p.ctx.currentTime;
  const after = run(p.sc, p.ctx, 100);
  ok(after.length >= 2 && after[0] - start >= MIN, 'unmuted: the first note is a fresh 20 s or more away, nothing was queued', `${after.map(x => (x - start).toFixed(1)).join(', ')}`);
  ok(after.slice(1).every((x, i) => x - after[i] >= MIN - 1e-6), 'and they are never bunched');

  // a suspended context (a tab the browser has put to sleep)
  const s = make({ state: 'suspended' });
  ok(run(s.sc, s.ctx, 600).length === 0 && s.sc.shellTink() === false, 'suspended context: no notes, no tink');

  // a hidden tab: no frames, then one long frame on return
  const h = make();
  run(h.sc, h.ctx, 100);
  h.sc._pluckTimer = 0.1;                  // a note about to sound, when the tab is hidden
  h.sc.pauseNight();                       // main.js calls this on visibilitychange
  ctxJump(h, 3600);
  const back = [];
  const real = h.sc._pluck.bind(h.sc);
  h.sc._pluck = () => { back.push(h.ctx.currentTime); return real(); };
  h.sc._tickNightLayer(3600);              // the one frame after an hour away, uncapped by the caller
  ok(back.length === 0, 'after an hour hidden, the first frame back plays nothing');
  for (let i = 0; i < 600; i++) { h.ctx.currentTime += 1 / 30; h.sc._tickNightLayer(1 / 30); }
  ok(back.length === 0, 'and the next twenty seconds are still quiet (a fresh interval, not an owed note)', `${back.length}`);
  // even with no pauseNight call, one huge dt can fire at most one note
  const h2 = make();
  run(h2.sc, h2.ctx, 100);
  let n2 = 0; const r2 = h2.sc._pluck.bind(h2.sc); h2.sc._pluck = () => { n2++; return r2(); };
  h2.sc._tickNightLayer(7200);
  ok(n2 === 0, 'a single 2-hour frame advances the timer by at most a quarter second (no burst)', `${n2}`);
}
function ctxJump(x, s) { x.ctx.currentTime += s; }

group('update() runs the night line each frame');
{
  const { sc, ctx } = make();
  let ticks = 0; const real = sc._tickNightLayer.bind(sc);
  sc._tickNightLayer = dt => { ticks++; real(dt); };
  const notes = [];
  const rp = sc._pluck.bind(sc); sc._pluck = () => { notes.push(1); return rp(); };
  sc.setNight(1);
  for (let i = 0; i < 3600; i++) { ctx.currentTime += 1 / 30; sc.update(1 / 30, 0, false, 0); }
  ok(ticks === 3600 && notes.length >= 3, 'every update() frame ticks it, and notes come out of the real loop', `${ticks} ticks, ${notes.length} notes in two minutes`);
}

group('the horn comes every 4 to 7 turns, from the module\'s own generator');
{
  const { sc } = make();
  const turns = Array.from({ length: 600 }, () => sc.nextHornTurns());
  ok(turns.every(x => x >= HORN_TURNS_LO && x <= HORN_TURNS_HI), 'six hundred draws, all inside 4 to 7 turns', `${Math.min(...turns).toFixed(2)} to ${Math.max(...turns).toFixed(2)}`);
  ok(Math.min(...turns) < HORN_TURNS_LO + 0.3 && Math.max(...turns) > HORN_TURNS_HI - 0.3, 'and they use the whole range, not one value');
  ok(new Set(turns.map(x => x.toFixed(3))).size > 500, 'varied: no two draws in a row are the same pattern');
  const again = make().sc;
  ok(Array.from({ length: 20 }, () => again.nextHornTurns()).join() === turns.slice(0, 20).join(), 'the same night draws the same intervals');
  const draws = countRandom(() => { const s = make().sc; for (let i = 0; i < 50; i++) s.nextHornTurns(); });
  const base = countRandom(() => { make(); });
  ok(draws === base, 'and draws no Math.random', `${draws} / ${base}`);
}

group('the horn is made to be heard: open filter, a fundamental a small speaker can play');
{
  const { sc, ctx } = make();
  sc.setNight(1);
  const n0 = ctx.nodes.length;
  sc.lighthouseHorn(0.2);
  const made = ctx.nodes.slice(n0);
  const lp = made.find(n => n.kind === 'filter' && n.type === 'lowpass');
  ok(lp && lp.frequency.value >= 700, 'its lowpass is 700 Hz or higher', lp && `${lp.frequency.value} Hz`);
  const f0 = made.filter(n => n.kind === 'osc').map(o => o.frequency.value);
  ok(f0.length === 2 && f0.every(f => f >= 180 && f <= 260), 'two tones, both at 180 Hz or above (a small speaker plays them) and under 260', f0.join(', '));
  ok(Math.abs(f0[0] - f0[1]) < 5, 'close enough to share one third-octave band, so their power adds where the night beds are');
}

group('the cues, each on its own call');
{
  const { sc, ctx } = make();
  sc.setNight(1);
  const n0 = oscs(ctx).length;
  ok(sc.shellTink('cockle') === true, 'a tink plays');
  const tink = oscs(ctx).slice(n0);
  ok(tink.length === 2 && tink.every(o => o.type === 'sine'), 'two sine partials');
  const hz = k => { const x = make(); const b = oscs(x.ctx).length; x.sc.shellTink(k); return oscs(x.ctx)[b].frequency.value; };
  ok(hz('seaglass') > hz('sanddollar') && hz('sanddollar') > hz('cockle') && hz('cockle') > hz('whelk'), 'pitch follows the kind: glass over sand dollar over cockle over whelk');
  ok(hz('nonsense') === hz('cockle'), 'an unknown kind still tinks, at the default pitch');
  const n1 = ctx.nodes.length;
  ok(sc.pageTurn() === true && ctx.nodes.length > n1, 'a page turn plays');
  ok(sc.lighthouseHorn(0.3) === true, 'the horn plays at night');
  ctx.currentTime += 5;
  ok(sc.lighthouseHorn(0.3) === false, 'a second horn five seconds later is refused (30 s apart at least)');
  ctx.currentTime += 30;
  ok(sc.lighthouseHorn(0.3) === true, 'and allowed 30 s after that');
  const day = make();
  day.sc.setNight(0.5);
  ok(day.sc.lighthouseHorn(1) === false, 'no horn before nightT passes 0.6');
  const near = make(), far = make();
  near.sc.setNight(1); far.sc.setNight(1);
  near.sc.lighthouseHorn(1); far.sc.lighthouseHorn(0);
  const peak = c => Math.max(...c.nodes.filter(n => n.kind === 'gain').flatMap(n => n.gain.calls.map(x => x[1])));
  ok(peak(near.ctx) > peak(far.ctx), 'the horn is louder beside the tower than from far away');
  const nothing = new Soundscape();
  ok(nothing.shellTink() === false && nothing.pageTurn() === false && nothing.lighthouseHorn(1) === false && (nothing.update(1, 0, false), true), 'before init (no gesture yet) every cue is a quiet no-op');
}

console.log(`\n${passed + failed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
