// node test/audio.mjs
//
// Blue Hour Trail's ending at the lookout (AU24), against a stub AudioContext
// that records the node graph. Whether it sounds right is for a person with
// ears; this checks what the code asks the browser to make: that arrival is
// one event per visit (and none from a page that starts there), that the
// drone's third rises a semitone over 6 s while the minor-key voices fall
// away, that exactly one low note follows and only if the walker is still
// there and the sound is on, that the horn phrase is held back and a phrase
// already sounding is faded, and that the music stage is a gain of exactly 1
// at a full slider and its level survives storage that throws. No browser, no
// port. Exits non-zero on any failure (#13).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.join(HERE, '..');
const load = f => import(pathToFileURL(path.join(PROJECT, 'js', f)).href);
const { Soundscape, musicGain } = await load('audio.js');
const { createEnding } = await load('ending.js');
const { loadMusic, saveMusic, loadMuted, saveMuted, MUSIC_KEY, MUTE_KEY } = await load('mutestore.js');

// The spec's numbers, written here and not imported: a test that reads its bounds from the module it checks cannot catch the module moving them (#34).
const SIX = 6, SEMITONE = 100;

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
};
const group = n => console.log(`\n${n}`);
const near = (a, b, tol) => Math.abs(a - b) <= tol;

class Param {
  constructor(v = 0) { this.value = v; this.calls = []; }
  setValueAtTime(v, t) { this.calls.push(['set', v, t]); this.value = v; }
  linearRampToValueAtTime(v, t) { this.calls.push(['lin', v, t]); }
  exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); }
  setTargetAtTime(v, t, k) { this.calls.push(['target', v, t, k]); this.value = v; }
}
class StubCtx {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = { kind: 'destination', out: [] }; this.nodes = []; }
  node(kind, extra = {}) {
    const n = { kind, out: [], connect(to) { n.out.push(to); return to; }, start(t) { n.startAt = t; }, stop() {}, ...extra };
    this.nodes.push(n); return n;
  }
  createGain() { return this.node('gain', { gain: new Param(1) }); }
  createOscillator() { return this.node('osc', { frequency: new Param(440), detune: new Param(0), type: 'sine' }); }
  createBiquadFilter() { return this.node('filter', { frequency: new Param(350), Q: new Param(1), type: 'lowpass' }); }
  createStereoPanner() { return this.node('pan', { pan: new Param(0) }); }
  createDelay() { return this.node('delay', { delayTime: new Param(0) }); }
  createBufferSource() { return this.node('source', { buffer: null, loop: false, playbackRate: new Param(1) }); }
  createBuffer(ch, n) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { getChannelData: c => d[c] }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
}
function make({ muted = false, level = 100 } = {}) {
  const sc = new Soundscape();
  sc.setMuted(muted);
  sc.setMusicLevel(level);
  const ctx = new StubCtx();
  sc.init(ctx);
  return { sc, ctx };
}
const calm = { moving: false, surface: 'dirt', fogT: 0.3, altT: 0.9, creekDist: 999, waterfallDist: 999, birdsSilent: false, windStill: false, watched: true, lamp: false };
// Advance the game clock and the audio clock together, one frame at a time.
function frames(x, seconds, dt = 1 / 30, state = calm) {
  for (let t = 0; t < seconds - 1e-9; t += dt) { x.ctx.currentTime += dt; x.sc.update(dt, state); }
}
const lastTarget = param => { const c = param.calls.filter(k => k[0] === 'target').at(-1); return c ? c[1] : param.value; };
const celloOscs = ctx => ctx.nodes.filter(n => n.kind === 'osc' && n.type === 'sawtooth' && near(n.frequency.value, 73.42, 0.01));

group('arrival is one event per visit');
{
  const bench = { x: 10, z: 20 };
  const e = createEnding(bench);
  const ev = [];
  const step = (x, z) => { const r = e.update(x, z); if (r) ev.push(r); };
  step(bench.x, bench.z + 80);                     // the first frame, far away
  for (let i = 0; i < 600; i++) step(bench.x, bench.z + 80 - i * 0.1);   // the climb
  ok(ev.length === 0, 'walking up the trail fires nothing', ev.join());
  step(bench.x, bench.z + 4);
  ok(ev.join() === 'arrive', 'reaching the bench fires one arrival');
  for (let i = 0; i < 600; i++) step(bench.x + Math.sin(i) * 3, bench.z + Math.cos(i) * 3);   // standing about the rail
  ok(ev.join() === 'arrive', 'ten seconds of frames at the lookout fire nothing more (never per frame)');
  step(bench.x, bench.z + 12);
  ok(ev.join() === 'arrive', 'stepping 12 m off is not leaving (hysteresis)');
  step(bench.x, bench.z + 25);
  ok(ev.join() === 'arrive,leave', 'past 20 m the visit is over');
  step(bench.x, bench.z + 4);
  ok(ev.join() === 'arrive,leave,arrive', 'walking back up is a second visit');
  const fresh = createEnding(bench);
  const evs = [fresh.update(bench.x, bench.z + 2), fresh.update(bench.x, bench.z + 2), fresh.update(bench.x + 1, bench.z)];
  ok(evs.every(x => x === null) && fresh.inside(), 'a page that starts AT the lookout (a reload past the end) arrives silently');
  ok(fresh.update(bench.x, bench.z + 30) === 'leave' && fresh.update(bench.x, bench.z + 2) === 'arrive', 'and only a real walk away and back arrives');
}

group('the drone moves from D minor to D major over 6 s');
{
  const x = make();
  frames(x, 2);
  const f3 = x.sc._droneOsc.f3;
  ok(near(f3.frequency.value, 174.61, 0.01) && near(lastTarget(f3.detune), 2, 0.5), 'before arrival the third is F (174.61 Hz, +2 cents): D minor');
  ok(x.sc.arriveLookout() === true, 'arriving starts the resolution');
  const t0 = x.ctx.currentTime;
  const samples = {};
  for (let t = 0; t <= 7.01; t += 1 / 30) {
    x.ctx.currentTime = t0 + t; x.sc.update(1 / 30, calm);
    for (const s of [0, 3, 6, 7]) if (Math.abs(t - s) < 1 / 60) samples[s] = lastTarget(f3.detune);
  }
  ok(near(samples[0], 2, 4), 'at arrival it has not moved', `${samples[0]?.toFixed(1)} cents`);
  ok(near(samples[3], 2 + SEMITONE / 2, 6), 'half way through, 3 s in, it is half a semitone up', `${samples[3]?.toFixed(1)} cents`);
  ok(near(samples[6], 2 + SEMITONE, 2) && near(samples[7], 2 + SEMITONE, 0.01), 'at 6 s it has risen one semitone (F to F#, D major) and stays', `${samples[6]?.toFixed(1)}, ${samples[7]?.toFixed(1)} cents`);
  const st = x.sc.musicState();
  ok(near(st.resolve, 1, 1e-9) && near(st.thirdCents, 2 + SEMITONE, 1e-9), 'musicState reports the resolution complete');
  const dr = x.sc._drone;
  ok(near(lastTarget(dr.eb2.gain), 0, 1e-9) && near(lastTarget(dr.ab2.gain), 0, 1e-9), 'the minor 2nd and the tritone are gone by then (the altitude unease lets go)', `${lastTarget(dr.eb2.gain)}, ${lastTarget(dr.ab2.gain)}`);
  const minor = make(); frames(minor, 40);
  ok(lastTarget(minor.sc._drone.ab2.gain) > 0.01 && lastTarget(minor.sc._drone.eb2.gain) > 0.01, 'while it is still D minor at the summit they are sounding (so the test above is not vacuous)');
  ok(lastTarget(dr.f3.gain) > lastTarget(minor.sc._drone.f3.gain), 'and the third itself is louder once it is major');
}

group('then one low cello note, once');
{
  const x = make();
  frames(x, 3);
  x.sc.arriveLookout();
  frames(x, SIX - 0.5);
  ok(x.sc.musicState().cellos === 0 && celloOscs(x.ctx).length === 0, 'no note before the 6 s are up');
  frames(x, 1);
  const saws = celloOscs(x.ctx);
  ok(x.sc.musicState().cellos === 1 && saws.length === 2, 'one note after it: two detuned saws at D2 (73.42 Hz)', `${saws.length} saws`);
  const low = x.ctx.nodes.filter(n => n.kind === 'osc' && n.frequency.value > 70 && n.frequency.value < 74 && n.type === 'sawtooth');
  ok(low.every(o => o.out.length), 'each reaches a filter (never a raw saw to the output)');
  const lp = x.ctx.nodes.find(n => n.kind === 'filter' && n.out.some(o => o.kind === 'gain' && o.gain.calls.some(c => c[0] === 'lin' && c[1] === 0.028)));
  ok(!!lp && lp.type === 'lowpass', 'through a lowpass');
  frames(x, 120);
  ok(x.sc.musicState().cellos === 1, 'two more minutes of frames at the lookout: still one note (never per frame)');
  ok(x.sc.arriveLookout() === false && x.sc.musicState().cellos === 1, 'a repeated arrival call while the visit stands does nothing');
  // leave and return: a new visit, a new note
  x.sc.leaveLookout();
  x.sc.update(0, calm);                                        // the very same instant: the move has not started back yet
  ok(x.sc.musicState().cellos === 1, 'leaving at the instant the note began does not play it again');
  frames(x, 14);
  ok(near(x.sc.musicState().resolve, 0, 1e-9) && near(lastTarget(x.sc._droneOsc.f3.detune), 2, 0.5), 'leaving drifts the drone back to minor');
  x.sc.arriveLookout();
  frames(x, 7);
  ok(x.sc.musicState().cellos === 2, 'the next visit, two minutes on, gets its own note');
  // pacing in and out: the drone resolves each time, the note is not repeated inside 90 s
  const y0 = make();
  frames(y0, 2); y0.sc.arriveLookout(); frames(y0, 7);
  ok(y0.sc.musicState().cellos === 1, 'a visit: one note');
  y0.sc.leaveLookout(); frames(y0, 14); y0.sc.arriveLookout(); frames(y0, 7);
  ok(near(y0.sc.musicState().resolve, 1, 1e-9) && y0.sc.musicState().cellos === 1, 'back 14 s later the drone resolves again but the note is not repeated');
  y0.sc.leaveLookout(); frames(y0, 20); y0.sc.arriveLookout(); frames(y0, 7);
  ok(y0.sc.musicState().cellos === 1, 'a third visit inside the 90 s is quiet too (about 60 s after the note)');
  y0.sc.leaveLookout(); frames(y0, 40); y0.sc.arriveLookout(); frames(y0, 7);
  ok(y0.sc.musicState().cellos === 2, 'once 90 s have passed since the note, the next visit gets its own');
  // walking away before the move finishes: no note at the foot of the mountain
  const y = make();
  frames(y, 2); y.sc.arriveLookout(); frames(y, 3); y.sc.leaveLookout(); frames(y, 30);
  ok(y.sc.musicState().cellos === 0, 'a walker who leaves inside the 6 s never hears the note');
}

group('muted, suspended, or never started: nothing is owed');
{
  const m = make({ muted: true });
  frames(m, 2); m.sc.arriveLookout(); frames(m, 10);
  ok(m.sc.musicState().cellos === 0 && celloOscs(m.ctx).length === 0, 'muted (the remembered mute): the move happens, the note is not made');
  m.sc.setMuted(false); frames(m, 60);
  ok(m.sc.musicState().cellos === 0, 'and unmuting later does not play it late');
  const s = make(); s.ctx.state = 'suspended';
  frames(s, 1); s.sc.arriveLookout(); frames(s, 10);
  ok(s.sc.musicState().cellos === 0, 'a suspended context makes no note');
  const n = new Soundscape();
  ok(n.arriveLookout() === false && n.leaveLookout() === false, 'before init (no gesture yet) both calls are quiet no-ops');
}

group('the horn phrase is held back, not clashed with');
{
  const x = make();
  frames(x, 50);                                              // past the 45 s the first phrase waits
  const phrases = [];
  const real = x.sc._motif.bind(x.sc);
  x.sc._motif = a => { phrases.push(x.ctx.currentTime); real(a); };
  x.sc.arriveLookout();
  x.sc._motifTimer = 0.1;                                      // a phrase is due
  frames(x, 60);
  ok(phrases.length === 0, 'a phrase that was due plays nothing for a minute at the lookout');
  ok(x.sc._motifTimer === 0.1, 'and its clock stood still, so nothing is owed in a burst');
  x.sc._motifTimer = -5;                                       // one already overdue (it was waiting out a duck) must not slip out either
  frames(x, 5);
  ok(phrases.length === 0, 'a phrase already overdue is held too');
  x.sc._motifTimer = 0.1;
  x.sc.leaveLookout();
  frames(x, 11);
  ok(phrases.length === 0, 'still held while the drone is drifting back (11 s of 12)');
  frames(x, 3);
  ok(phrases.length === 1, 'once it is D minor again the phrase that was due plays, once', `${phrases.length}`);
  // a phrase already sounding is faded
  const y = make();
  frames(y, 50);
  y.sc._motifTimer = 0.01;
  frames(y, 1);
  const out = y.sc._motifOut;
  ok(!!out && y.sc._motifEnd > y.ctx.currentTime, 'a phrase is sounding');
  y.sc.arriveLookout();
  ok(out.gain.calls.some(c => c[0] === 'target' && c[1] === 0), 'arriving fades it out');
  const z = make();
  frames(z, 50);
  z.sc.arriveLookout();
  ok(z.sc._motifOut === undefined, 'with nothing sounding, nothing is faded');
}

group('the music stage and its slider');
{
  ok(musicGain(100) === 1, 'a full slider is a gain of exactly 1: the music is the level it always was');
  ok(musicGain(0) === 0 && musicGain(50) === 0.25 && musicGain(200) === 1 && musicGain(-5) === 0, 'half is a quarter, zero is silence, out of range is clamped');
  const x = make();
  const stage = x.sc._musicLevelGain;
  ok(stage.gain.value === 1, 'built at a full slider it is 1');
  const walk = (from, to, seen = new Set()) => { if (from === to) return true; if (seen.has(from)) return false; seen.add(from); return (from.out || []).some(n => walk(n, to, seen)); };
  ok(walk(x.sc._musicDuck, stage) && stage.out.includes(x.sc.master), 'the drone, the horn and the ending note go through it to the master');
  const wind = x.ctx.nodes.find(n => n.kind === 'source');
  ok(!walk(wind, stage), 'the wind, the footsteps and the birds do not');
  x.sc.setMusicLevel(40);
  ok(near(lastTarget(stage.gain), 0.16, 1e-9) && x.sc.musicLevel === 40, 'the slider moves it (40 is 0.16)');
  const pre = make({ level: 25 });
  ok(near(pre.sc._musicLevelGain.gain.value, 0.0625, 1e-9), 'a level set before the context exists is applied when it is built');
  // storage
  const store = { d: {}, getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, v) { this.d[k] = String(v); } };
  ok(loadMusic(store) === 100, 'nothing stored: full');
  ok(saveMusic(store, 35) === true && store.d[MUSIC_KEY] === '35' && loadMusic(store) === 35, 'the level is stored and read back');
  ok(MUSIC_KEY === 'blue-hour.music' && MUSIC_KEY !== MUTE_KEY && MUTE_KEY === 'blue-hour.muted', 'under its own new key; the mute key is as it was');
  saveMusic(store, 400); ok(store.d[MUSIC_KEY] === '100', 'a write is clamped to 0-100');
  for (const [raw, want] of [['37', 35], ['38', 40], ['2', 0], ['3', 5], ['98', 100], ['100', 100], ['0', 0], ['55', 55], ['62', 60], ['63', 65]]) {
    store.d[MUSIC_KEY] = raw;
    ok(loadMusic(store) === want && loadMusic(store) % 5 === 0, `a stored ${raw} is rounded to the slider's step: ${want}`);
  }
  saveMusic(store, 37); ok(store.d[MUSIC_KEY] === '35', 'a write is rounded to the step too');
  for (const bad of ['', 'loud', '-5', '101', '1e2', '35.5', null]) { store.d[MUSIC_KEY] = bad; if (bad === null) delete store.d[MUSIC_KEY]; ok(loadMusic(store) === 100, `a stored ${JSON.stringify(bad)} reads as full`); }
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  ok(loadMusic(blocked) === 100 && saveMusic(blocked, 20) === false && loadMusic(null) === 100 && saveMusic(null, 20) === false, 'blocked or missing storage: full, and no throw');
  const keys = new Set(); const spy = { getItem: () => null, setItem: k => keys.add(k) };
  saveMuted(spy, true); saveMusic(spy, 10);
  ok([...keys].sort().join() === 'blue-hour.music,blue-hour.muted', 'the two writes touch exactly those two keys');
  ok(loadMuted({ getItem: () => '1' }) === true, 'the mute reads as it did (AU16 unchanged)');
}

group('the page wires the slider');
{
  const html = fs.readFileSync(path.join(PROJECT, 'index.html'), 'utf8');
  const main = fs.readFileSync(path.join(PROJECT, 'js', 'main.js'), 'utf8');
  const css = fs.readFileSync(path.join(PROJECT, 'css', 'style.css'), 'utf8');
  ok(/<label[^>]*id="music-wrap"[^>]*for="music-vol"[\s\S]*<span>Music<\/span>[\s\S]*<input type="range" id="music-vol"[^>]*aria-label="Music volume"[^>]*>/.test(html), 'a native range input, labelled Music, with an aria-label');
  ok(/min="0"[^>]*max="100"|max="100"[^>]*min="0"/.test(html.match(/<input type="range"[^>]*>/)[0]) && /value="100"/.test(html), 'it runs 0 to 100 and starts at 100');
  ok(html.indexOf('id="mute-btn"') < html.indexOf('id="music-wrap"') && /#music-wrap\s*{[^}]*right: 66px/.test(css), 'it sits beside the mute button');
  ok(/SLIDER_KEYS = new Set\(\['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'\]\)/.test(main) && /keydown', e => \{ if \(SLIDER_KEYS\.has\(e\.code\)\) e\.stopPropagation\(\); \}\)/.test(main), 'only its own keys (arrows, Home, End, PageUp, PageDown) are stopped, not every key');
  ok(/pointerup', \(\) => \{ if \(sliderDrag\) \{ sliderDrag = false; musicVol\.blur\(\)/.test(main), 'and it lets go of focus when the pointer lets go of it');
  ok(/saveMusic\(siteStorage, audio\.musicLevel\)/.test(main) && /audio\.setMusicLevel\(loadMusic\(siteStorage\)\)/.test(main), 'it saves on input and loads before the audio is built');
  ok(/audio\.arriveLookout\(\)/.test(main) && /audio\.leaveLookout\(\)/.test(main) && /ending\.update\(controls\.pos\.x, controls\.pos\.z\)/.test(main), 'main.js calls the ending from the arrival event, not from a per-frame state');
}

console.log(`\n${passed + failed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
