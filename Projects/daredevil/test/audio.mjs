// audio.mjs — Daredevil's sound (AU08), plain Node, no browser.
//
//   node Projects/daredevil/test/audio.mjs
//
// Exits non-zero on any failure (#13). js/audio.js is handed a fake
// AudioContext that records every node it makes and every value it sets, so
// these assertions read the graph the module built, not a copy of its maths
// (#34). The browser half, test/smoke-audio.mjs, drives the real page: the
// stunt run at three speeds, the four result bands through the engine's own
// result card, the choice click, the theme on the hub only, the mute across a
// reload, and every cue's offline peak.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..');
globalThis.window = globalThis.window || {};   // audio.js's default makeContext names it
const A = await import(pathToFileURL(path.join(PROJECT, 'js', 'audio.js')).href);

let pass = 0, fail = 0;
const ok = (cond, what) => {
  if (cond) { pass++; console.log('  ok   ' + what); }
  else { fail++; console.error('  FAIL ' + what); }
};
const eq = (a, b, what) => ok(a === b, `${what} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

/* ------------------------------------------------------------ the fake */
function param(v = 0) {
  const p = { value: v, calls: [] };
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'])
    p[m] = (...args) => { p.calls.push([m, ...args]); if (m !== 'cancelScheduledValues') p.value = args[0]; return p; };
  return p;
}
// A decoded theme: `extraFrames` more than the loop, the first `lead` of them
// silent (an encoder delay a decoder kept), the rest music.
function fakeTheme(extraFrames = 0, lead = 0) {
  const frames = 2565818 + extraFrames;
  const head = new Float32Array(Math.max(extraFrames, lead) + 64).map((_, i) => (i < lead ? 0 : 0.2));
  return { duration: frames / 44100, sampleRate: 44100, numberOfChannels: 2, theme: true, getChannelData: () => head };
}
function fakeContext({ extraFrames = 0, lead = 0 } = {}) {
  const nodes = [];
  const node = (kind, extra = {}) => {
    const n = { kind, out: [], connect(d) { n.out.push(d); return d; }, ...extra };
    nodes.push(n); return n;
  };
  const ctx = {
    state: 'suspended', currentTime: 0, sampleRate: 8000, resumed: 0, nodes,
    destination: { kind: 'destination' },
    resume() { ctx.resumed++; ctx.state = 'running'; return Promise.resolve(); },
    createGain: () => node('gain', { gain: param(1) }),
    createBiquadFilter: () => node('filter', { type: 'lowpass', frequency: param(350), Q: param(1) }),
    createOscillator: () => node('osc', { type: 'sine', frequency: param(440), started: null, stopped: null,
      start(t = 0) { this.started = t; }, stop(t = 0) { this.stopped = t; } }),
    createBufferSource: () => node('source', { buffer: null, loop: false, loopStart: 0, loopEnd: 0, started: null, offset: 0, stopped: null,
      start(t = 0, off = 0) { this.started = t; this.offset = off; }, stop(t = 0) { this.stopped = t; } }),
    createBuffer: (ch, len, rate) => ({ duration: len / rate, getChannelData: () => new Float32Array(len) }),
    decodeAudioData: (buf, res) => { const b = fakeTheme(extraFrames, lead); res && res(b); return Promise.resolve(b); },
  };
  return ctx;
}
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m };
}
const lastTarget = p => { const c = p.calls.filter(c => c[0] === 'setTargetAtTime'); return c.length ? c[c.length - 1][1] : null; };
const make = (over = {}) => {
  const ctx = over.ctx || fakeContext();
  const storage = over.storage || memStorage();
  const a = A.createAudio({ makeContext: () => ctx, storage, fetchArrayBuffer: async () => new ArrayBuffer(16), ...over });
  return { a, ctx, storage };
};
const tick = () => new Promise(r => setTimeout(r, 0));

/* --------------------------------------------------- 1. nothing before a gesture */
console.log('\n1. lazy context, resume on the first gesture');
{
  let made = 0;
  const ctx = fakeContext();
  const a = A.createAudio({ makeContext: () => { made++; return ctx; }, storage: memStorage(), fetchArrayBuffer: async () => new ArrayBuffer(16) });
  a.run({ phase: 'approach', speed: 100, vmax: 600 });
  a.sting('perfect'); a.click(); a.land(); a.crash(); a.setScreen('hub');
  eq(made, 0, 'no AudioContext is made before the first gesture, whatever is played');
  a.unlock();
  eq(made, 1, 'the first gesture makes the one context');
  eq(ctx.resumed, 1, 'the first gesture calls resume()');
  a.unlock();
  eq(made, 1, 'a second gesture makes no second context');

  // wireGesture: the listeners stay until the context runs
  const listeners = {};
  const target = { addEventListener: (k, f) => { listeners[k] = f; }, removeEventListener: (k) => { delete listeners[k]; } };
  const ctx2 = fakeContext(); ctx2.resume = () => { ctx2.resumed++; return Promise.resolve(); };   // iOS says no
  const b = A.createAudio({ makeContext: () => ctx2, storage: memStorage() });
  A.wireGesture(b, target);
  ok(listeners.pointerdown && listeners.keydown, 'pointerdown and keydown both wake it');
  listeners.pointerdown();
  ok(!!listeners.pointerdown, 'a refused resume() keeps the listeners for the next tap');
  ctx2.state = 'running';
  listeners.keydown();
  ok(!listeners.pointerdown && !listeners.keydown, 'the listeners go once the context is running');
  eq(ctx2.resumed, 1, 'resume() asked once while suspended, not again once running');
}

/* --------------------------------------------------- 2. the engine follows speed */
console.log('\n2. the engine: a sawtooth pair through a lowpass, 60-220 Hz on speed');
{
  eq(A.engineHzFor(0, 600), 60, 'standing still is 60 Hz');
  eq(A.engineHzFor(600, 600), 220, 'flat out is 220 Hz');
  eq(A.engineHzFor(900, 600), 220, 'faster than flat out stays 220 Hz');
  const { a, ctx } = make(); a.unlock();
  const speeds = [120, 330, 540];
  const hz = [];
  for (const s of speeds) {
    a.run({ phase: 'approach', speed: s, vmax: 600 });
    hz.push(lastTarget(a.engine.a.frequency));
  }
  ok(hz[0] < hz[1] && hz[1] < hz[2], `three speeds ${speeds.join(', ')} set the oscillator to ${hz.map(h => h.toFixed(1)).join(' < ')} Hz`);
  ok(hz.every(h => h >= 60 && h <= 220), 'every target inside 60-220 Hz');
  const oscs = ctx.nodes.filter(n => n.kind === 'osc' && n.started !== null && n.stopped === null);
  eq(oscs.length, 2, 'two running oscillators');
  ok(oscs.every(o => o.type === 'sawtooth'), 'both sawtooth');
  ok(oscs.every(o => o.out[0] && o.out[0].kind === 'filter' && o.out[0].type === 'lowpass'), 'both into a lowpass');
  ok(Math.abs(lastTarget(a.engine.b.frequency) / lastTarget(a.engine.a.frequency) - 1.012) < 1e-9, 'the pair sits 1.2% apart');
  ok(lastTarget(a.engine.g.gain) > 0, 'the engine is audible on the approach');
  a.run({ phase: 'crashing', speed: 300, vmax: 600 });
  eq(lastTarget(a.engine.g.gain), 0, 'the engine goes quiet in a crash');
  a.run({ phase: 'runout', speed: 300, vmax: 600 });
  a.runStop();
  eq(lastTarget(a.engine.g.gain), 0, 'runStop() fades the engine');
  a.run({ phase: 'approach', speed: 300, vmax: 600 });
  a.setScreen('panel');
  eq(lastTarget(a.engine.g.gain), 0, 'leaving the minigame screen fades the engine');
}

/* --------------------------------------------------- 3. wind opens with airtime */
console.log('\n3. the wind: noise whose lowpass opens with airtime');
{
  const { a } = make(); a.unlock();
  a.run({ phase: 'approach', speed: 500, vmax: 600 });
  eq(lastTarget(a.wind.g.gain), 0, 'no wind on the ground');
  const cut = [];
  for (const airT of [0.1, 0.5, 1.0]) { a.run({ phase: 'air', speed: 500, vmax: 600, airT }); cut.push(lastTarget(a.wind.lp.frequency)); }
  ok(cut[0] < cut[1] && cut[1] < cut[2], `the cutoff opens with airtime: ${cut.map(c => Math.round(c)).join(' < ')} Hz`);
  ok(lastTarget(a.wind.g.gain) > 0, 'the wind is audible in the air');
  ok(a.wind.src.loop && a.wind.src.buffer, 'the wind is a looped noise buffer');
  a.run({ phase: 'runout', speed: 400, vmax: 600 });
  eq(lastTarget(a.wind.g.gain), 0, 'the wind fades on landing');
}

/* --------------------------------------------------- 4. four bands, four stings */
console.log('\n4. four result bands, four different stings');
{
  eq(A.bandOf({ result: 'SUCCESS', score: 92 }), 'perfect', 'SUCCESS 92 is perfect');
  eq(A.bandOf({ result: 'SUCCESS', score: 80 }), 'perfect', 'SUCCESS 80 is perfect (Milestone 1\'s line)');
  eq(A.bandOf({ result: 'SUCCESS', score: 79 }), 'messy', 'SUCCESS 79 is messy');
  eq(A.bandOf({ result: 'PARTIAL', score: 60 }), 'clipped', 'PARTIAL is clipped');
  eq(A.bandOf({ result: 'FAIL', score: 30 }), 'crash', 'FAIL is crash');
  eq(A.bandOf({ result: 'SUCCESS', score: 84 }, 85), 'messy', 'with Milestone 3\'s line, SUCCESS 84 is messy');
  eq(A.bandOf({ result: 'SUCCESS', score: 85 }, 85), 'perfect', 'with Milestone 3\'s line, SUCCESS 85 is perfect');
  eq(A.bandOf({ result: 'PARTIAL', score: 90 }, 85), 'clipped', 'the line moves nothing else');
  const shapes = {};
  for (const band of A.BANDS) {
    const { a, ctx } = make(); a.unlock();
    const before = ctx.nodes.length;
    a.sting(band);
    const made = ctx.nodes.slice(before).filter(n => n.kind === 'osc');
    ok(made.length > 0, `sting ${band} plays`);
    const ends = made.map(o => o.stopped - ctx.currentTime);
    ok(Math.max(...ends) <= 2, `sting ${band} is over in ${Math.max(...ends).toFixed(2)} s (2 s or less)`);
    shapes[band] = made.map(o => `${o.type}:${o.frequency.calls[0][1].toFixed(1)}@${o.started.toFixed(2)}`).join(' ');
  }
  eq(new Set(Object.values(shapes)).size, 4, 'the four stings are four different sounds');
  const { a, ctx } = make(); a.unlock();
  const n0 = ctx.nodes.length; a.sting('nonsense');
  eq(ctx.nodes.length, n0, 'an unknown band plays nothing');
}

/* --------------------------------------------------- 5. one-shot cues */
console.log('\n5. landing thump, crash crunch, click');
{
  const { a, ctx } = make(); a.unlock();
  let n0 = ctx.nodes.length; a.land(false);
  ok(ctx.nodes.slice(n0).some(n => n.kind === 'osc' && n.type === 'sine'), 'the landing thump is a falling sine');
  n0 = ctx.nodes.length; a.crash();
  ok(ctx.nodes.slice(n0).filter(n => n.kind === 'source').length >= 2, 'the crunch is noise bursts');
  ok(ctx.nodes.slice(n0).some(n => n.kind === 'filter' && n.type === 'bandpass'), 'band-passed');
  n0 = ctx.nodes.length; a.click();
  const c = ctx.nodes.slice(n0).find(n => n.kind === 'osc');
  ok(c && c.stopped - c.started < 0.1, 'the click is under 100 ms');
  // everything ends at the master gain, which is the only thing at the destination
  const master = a.master;
  const reach = n => { const seen = new Set(); const go = x => { if (!x || seen.has(x)) return false; seen.add(x); if (x === master) return true; return (x.out || []).some(go); }; return go(n); };
  ok(ctx.nodes.filter(n => n.kind === 'osc' || n.kind === 'source').every(reach), 'every sound goes through the master gain');
  ok(ctx.nodes.filter(n => n.out.includes(ctx.destination)).length === 1 && master.out.includes(ctx.destination), 'only the master reaches the destination');
}

/* --------------------------------------------------- 6. the mute */
console.log('\n6. the mute: a new key, saved, starts ON');
{
  eq(A.SOUND_KEY, 'daredevil-sound', 'the key is daredevil-sound');
  const save = fs.readFileSync(path.join(PROJECT, 'js', 'save.js'), 'utf8');
  ok(/export const KEY = 'daredevil-save-v1'/.test(save), 'the save key is still daredevil-save-v1 (#36)');
  ok(A.SOUND_KEY !== 'daredevil-save-v1', 'the sound key is not the save key');
  const storage = memStorage();
  const { a } = make({ storage });
  eq(a.isMuted(), false, 'sound starts ON (D2)');
  a.unlock();
  eq(a.master.gain.value, 1, 'unmuted master at 1');
  a.setMuted(true);
  eq(a.master.gain.value, 0, 'muted master at 0');
  eq(storage.getItem('daredevil-sound'), '{"muted":true}', 'the mute is written');
  const { a: b, ctx: c2 } = make({ storage });
  eq(b.isMuted(), true, 'a new instance on the same storage reads muted (a reload)');
  b.unlock();
  eq(c2.nodes.find(n => n === b.master).gain.value, 0, 'and builds its master at 0');
  b.setMuted(false);
  const { a: c } = make({ storage });
  eq(c.isMuted(), false, 'unmuting is saved too');
  for (const bad of ['nope', '[]', '{"muted":"yes"}', 'null']) {
    const { a: d } = make({ storage: memStorage({ 'daredevil-sound': bad }) });
    eq(d.isMuted(), false, `garbage ${bad} reads as sound ON`);
  }
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const { a: e } = make({ storage: throwing });
  let threw = false;
  try { e.setMuted(true); } catch { threw = true; }
  ok(!threw, 'setMuted() survives a storage that throws');
  eq(e.isMuted(), true, 'a storage that throws still mutes for the session');
}

/* --------------------------------------------------- 7. the theme: hub only */
console.log('\n7. the hub theme plays on the hub and nowhere else');
{
  const urls = [];
  const { a, ctx } = make({ fetchArrayBuffer: async u => { urls.push(u); return new ArrayBuffer(32); } });
  a.setScreen('hub');
  eq(urls.length, 0, 'nothing is fetched before the first gesture');
  a.unlock();
  await tick(); await tick(); await tick();
  ok(urls[0] && urls[0].endsWith('/audio/music/hub-theme.mp3'), 'the gesture on the hub fetches audio/music/hub-theme.mp3');
  eq(a.playing, true, 'and the theme plays');
  const src = ctx.nodes.find(n => n.kind === 'source' && n.buffer && n.buffer.theme);
  ok(src && src.loop, 'looped');
  ok(src && Math.abs(src.loopEnd - 2565818 / 44100) < 1e-9, `loopEnd is 32 bars at 132 bpm to the sample (${src && src.loopEnd.toFixed(4)} s)`);
  for (const id of ['panel', 'stats', 'minigame', 'end', 'title']) {
    a.setScreen('hub'); await tick();
    a.setScreen(id);
    eq(a.playing, false, `the theme stops on ${id}`);
  }
  ok(src.stopped !== null, 'the old source is stopped, not left running at 0');
  a.setScreen('hub'); await tick();
  eq(a.playing, true, 'back on the hub it plays again');
  eq(urls.length, 1, 'fetched once');
}

/* --------------------------------------------------- 7b. a decoder that keeps the encoder delay */
console.log('\n7b. a theme decoded with its encoder delay still loops on the 32 bars');
{
  const L = 2565818 / 44100;
  const exact = A.themeLoopPoints(fakeTheme(0, 0));
  ok(exact.start === 0 && Math.abs(exact.end - L) < 1e-9, 'an exact decode loops 0 to 32 bars');
  for (const [extra, lead] of [[1990, 1105], [1990, 1634], [2400, 2400]]) {
    const lp = A.themeLoopPoints(fakeTheme(extra, lead));
    ok(Math.abs(lp.start - lead / 44100) < 1e-9, `${extra} frames over with ${lead} silent in front: the loop starts at frame ${Math.round(lp.start * 44100)}`);
    ok(Math.abs(lp.end - lp.start - L) < 1e-9, `and is exactly 32 bars long`);
  }
  const ctx = fakeContext({ extraFrames: 1990, lead: 1105 });
  const { a } = make({ ctx });
  a.setScreen('hub'); a.unlock();
  await tick(); await tick(); await tick();
  const src = ctx.nodes.find(n => n.kind === 'source' && n.buffer && n.buffer.theme);
  ok(src && Math.abs(src.loopStart - 1105 / 44100) < 1e-9 && Math.abs(src.loopEnd - src.loopStart - L) < 1e-9, `the playing source loops ${src && src.loopStart.toFixed(4)} to ${src && src.loopEnd.toFixed(4)} s`);
  ok(src && Math.abs(src.offset - 1105 / 44100) < 1e-9, 'and starts at the loop start, past the silence');
}

/* --------------------------------------------------- 7c. no storage, no Web Audio */
console.log('\n7c. blocked storage and no Web Audio leave the game running, silent');
{
  // a page whose site data is blocked: reading localStorage itself throws
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError: access denied'); } });
  let a = null, threw = null;
  try { a = A.createAudio({ makeContext: () => fakeContext(), fetchArrayBuffer: async () => new ArrayBuffer(16) }); }
  catch (e) { threw = e; }
  if (desc) Object.defineProperty(globalThis, 'localStorage', desc); else delete globalThis.localStorage;
  ok(!threw && a, `createAudio() with a localStorage that throws does not throw (${threw && threw.message})`);
  eq(A.defaultStorage === undefined ? 'missing' : 'ok', 'ok', 'defaultStorage is exported');
  if (a) {
    eq(a.isMuted(), false, 'sound reads ON');
    let t2 = null;
    try { a.setMuted(true); } catch (e) { t2 = e; }
    ok(!t2 && a.isMuted() === true, 'the mute still works for the session, unsaved');
  }

  // a browser with no AudioContext at all
  const listeners = {};
  const target = { addEventListener: (k, f) => { listeners[k] = f; }, removeEventListener: (k) => { delete listeners[k]; } };
  const b = A.createAudio({ makeContext: () => { throw new TypeError('AudioContext is not a constructor'); }, storage: memStorage() });
  A.wireGesture(b, target);
  let t3 = null;
  try { listeners.pointerdown(); } catch (e) { t3 = e; }
  ok(!t3, `a gesture with no Web Audio does not throw (${t3 && t3.message})`);
  eq(b.context, null, 'no context');
  eq(b.unavailable, true, 'the module says it is unavailable');
  ok(!listeners.pointerdown && !listeners.keydown, 'the gesture listeners come off');
  let t4 = null;
  try {
    b.run({ phase: 'approach', speed: 300, vmax: 600 }); b.runStop(); b.land(); b.land(true); b.crash(); b.click();
    for (const band of A.BANDS) b.sting(band);
    b.setScreen('hub'); b.setScreen('panel'); b.setMuted(true); b.setMuted(false); b.unlock();
  } catch (e) { t4 = e; }
  ok(!t4, `every cue is a no-op without Web Audio (${t4 && t4.message})`);
  let made = 0;
  const c = A.createAudio({ makeContext: () => { made++; throw new Error('no'); }, storage: memStorage() });
  c.unlock(); c.unlock();
  eq(made, 1, 'a failed context is not retried on every gesture');
}

/* --------------------------------------------------- 8. the file */
console.log('\n8. hub-theme.mp3 against its measured levels');
{
  const dir = path.join(PROJECT, 'audio', 'music');
  const levels = JSON.parse(fs.readFileSync(path.join(dir, 'levels.json'), 'utf8'))['hub-theme.mp3'];
  const mp3 = fs.readFileSync(path.join(dir, 'hub-theme.mp3'));
  eq(crypto.createHash('sha256').update(mp3).digest('hex'), levels.mp3_sha256, 'the MP3 is the one that was measured');
  eq(mp3.length, levels.mp3_bytes, 'its size is the measured size');
  ok(Math.abs(levels.mp3_lufs - -22) <= 1, `integrated ${levels.mp3_lufs} LUFS is -22 +/- 1`);
  ok(levels.mp3_true_peak_dbtp <= -1, `true peak ${levels.mp3_true_peak_dbtp} dBTP is -1 or below`);
  eq(levels.frames, Math.round(32 * 4 * 60 / 132 * 44100), 'the loop is 32 bars at 132 bpm');
  eq(levels.frames, 2565818, 'and audio.js loops at that many frames');
  ok(levels.join_step <= levels.step_p99, `the join (${levels.join_step}) is no bigger than the music's 99th-percentile step (${levels.step_p99})`);
  ok(levels.sox_rms_ends.first10ms > 0.001 && levels.sox_rms_ends.last10ms > 0.001, 'music at both ends: no silence at the join');
  // MPEG-1 layer III frame header: 128 kbps, 44.1 kHz, joint stereo or stereo
  let i = 0;
  if (mp3.slice(0, 3).toString() === 'ID3') i = 10 + ((mp3[6] << 21) | (mp3[7] << 14) | (mp3[8] << 7) | mp3[9]);
  while (i < mp3.length - 4 && !(mp3[i] === 0xff && (mp3[i + 1] & 0xe0) === 0xe0)) i++;
  // the first frame is the Xing/Info frame and carries the same header bits
  eq((mp3[i + 2] >> 4) & 0xf, 9, 'MPEG-1 layer III bitrate index 9 = 128 kbps');
  ok(((mp3[i + 3] >> 6) & 3) !== 3, 'stereo, not mono');
  ok(!fs.existsSync(path.join(dir, 'hub-theme.ogg')), 'no OGG beside it (the game ships no OGG)');
  ok(fs.readdirSync(path.join(PROJECT, 'tools', 'music')).every(f => !f.endsWith('.wav')), 'no .wav under tools/music');
}

/* --------------------------------------------------- 9. the wiring */
console.log('\n9. engine.js calls the cues where the spec says');
{
  const src = fs.readFileSync(path.join(PROJECT, 'js', 'engine.js'), 'utf8');
  const html = fs.readFileSync(path.join(PROJECT, 'index.html'), 'utf8');
  ok(/id="sound-toggle"/.test(html), 'index.html has the HUD mute button');
  ok(/mountMute\(audio, document\.getElementById\('sound-toggle'\)\)/.test(src), 'engine.js mounts it');
  ok(/wireGesture\(audio\)/.test(src), 'engine.js wires the first gesture');
  ok(/audio\.sting\(bandOf\(res, GS\.afterMinigameHandler === handleStuntRunM3 \? 85 : 80\)\)/.test(src), 'the result card passes Milestone 3 its 85 line');
  const m3 = src.slice(src.indexOf('function handleStuntRunM3'), src.indexOf('function handleStuntRunM4'));
  ok(/outcome === 'SUCCESS' && score >= 85\)\{\s*goToScene\('m3_triumph_clean'\)/.test(m3), 'which is the line handleStuntRunM3 sends to its clean triumph');
  ok(/audio\.setScreen\(id\)/.test(src.slice(src.indexOf('function showScreen'), src.indexOf('function showScreen') + 800)), 'showScreen tells the audio which screen');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
