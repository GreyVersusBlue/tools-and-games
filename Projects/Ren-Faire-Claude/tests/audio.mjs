// tests/audio.mjs — Faire Weekend's sound (AU13 of the audio wishlist).
//
// Plain Node with jsdom, like the other suites here: `node tests/audio.mjs`,
// and `npm test` runs it. Exits non-zero on any failure (#13). The cues are
// asserted by spying on the object main.js calls (`window.__faire.sound`),
// not by listening (audio wishlist "Applies to every row"); the context is a
// recording fake, so a test can see a source start and stop.
//
//   1. js/audio.js on its own: which action earns which cue, which phase is
//      which screen, the crowd's peak from the gate's fill, the saved mute
//   2. the page: the first gesture makes the context and resumes it; the jig
//      plays on the management screens; Open the Gates blows the horn; the
//      crowd bed starts with the day report and stops when it goes; a signing
//      clinks; a commit hammers (a refused action is section 1's cueFor table)
//   3. the mute: the #hud button takes the master to 0, is saved under its
//      own key, leaves the save's key alone, and survives a reload
//   4. no AudioContext: the game boots, opens the gates and reports, silent
//   5. blocked localStorage: reading it throws, and the game still boots,
//      plays and mutes
//   6. the jig file: it exists, is an MP3, is the one render.py measured
//      (sha256), at -22 +/- 1 LUFS with a true peak at or below -1 dBTP, and
//      its loop join is no bigger than the music's own 99th-percentile step
//
// The synthesized cues' peaks are measured in a real browser by
// tools/render-cues.mjs (an OfflineAudioContext); jsdom has no Web Audio.

import { JSDOM, VirtualConsole } from 'jsdom';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const mod = p => pathToFileURL(path.join(root, p)).href;

let pass = 0, fail = 0;
function assert(cond, msg) {
  if (cond) { pass++; }
  else { fail++; console.error(`FAIL: ${msg}`); }
}

const A = await import(mod('js/audio.js'));
const SAVE_KEY = 'renn-faire-sim-save-v1';

// ---------------------------------------------------------------------
// 1. the module on its own
// ---------------------------------------------------------------------
{
  const { cueFor, screenFor, crowdFill, crowdPeak, readMuted, SOUND_KEY, CROWD } = A;
  assert(SOUND_KEY === 'faire-weekend-sound', 'the mute has its own new key, faire-weekend-sound');
  assert(SOUND_KEY !== SAVE_KEY, 'the mute key is not the save key (#36)');

  assert(cueFor('openGates', true, 5000, 5400) === 'horn', 'openGates earns the horn');
  assert(cueFor('commitPlot', true, 5000, 4200) === 'hammer', 'a paid commit hammers');
  assert(cueFor('commitAll', true, 5000, 3000) === 'hammer', 'commit-all hammers');
  assert(cueFor('moveTo', true, 5000, 5000) === null, 'a free move of a planned plot is silent');
  assert(cueFor('moveTo', true, 5000, 4700) === 'hammer', 'a paid relocation hammers');
  assert(cueFor('contract', true, 5000, 5000) === 'coin', 'signing an act clinks');
  assert(cueFor('hireVendor', true, 5000, 5000) === 'coin', 'hiring a vendor clinks');
  assert(cueFor('contractCrew', true, 5000, 5000) === 'coin', 'contracting a crew clinks');
  assert(cueFor('signOffer', true, 5000, 5000) === 'coin', 'signing a negotiated offer clinks');
  assert(cueFor('launchCampaign', true, 5000, 4400) === 'coin', 'a campaign clinks');
  assert(cueFor('release', true, 5000, 5000) === null, 'a free release is silent');
  assert(cueFor('release', true, 5000, 4900) === 'coin', 'an early-release fee clinks');
  assert(cueFor('contract', false, 5000, 5000) === null, 'a refused signing plays nothing');
  assert(cueFor('commitPlot', false, 5000, 5000) === null, 'a refused commit plays nothing');
  for (const quiet of ['nextDay', 'selectBuild', 'negotiate', 'resolveBeat', 'renamePlot', 'mapFit'])
    assert(cueFor(quiet, true, 5000, 4000) === null, `${quiet} plays no cue`);

  assert(screenFor('plan', false) === 'manage', 'the planning phase is a management screen');
  assert(screenFor('report', true) === 'report', 'a day report with its result is the report screen');
  assert(screenFor('report', false) === 'manage', 'a report phase with no result renders the desk, so it is management');
  for (const p of ['victory', 'gameOver', 'weekendEnd']) assert(screenFor(p, true) === 'other', `${p} is quiet`);

  assert(crowdFill({ attendance: 300, gateCapacity: 600 }) === 0.5, 'the fill is attendance over gate capacity');
  assert(crowdFill({ attendance: 900, gateCapacity: 600 }) === 1, 'the fill tops out at 1');
  assert(crowdFill(null) === 0.6, 'no result reads as 0.6');
  assert(crowdPeak(0) === CROWD.minPeak && crowdPeak(1) === CROWD.maxPeak, 'the crowd peak runs minPeak to maxPeak');
  assert(crowdPeak(1) > crowdPeak(0.3), 'a fuller gate swells louder');

  const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };
  assert(readMuted(mem()) === false, 'no saved mute: sound starts ON (D2)');
  assert(readMuted(mem({ [SOUND_KEY]: '{"muted":true}' })) === true, 'a saved mute reads as muted');
  assert(readMuted(mem({ [SOUND_KEY]: 'not json' })) === false, 'a garbled mute reads as ON');
  assert(readMuted({ getItem() { throw new Error('SecurityError'); } }) === false, 'a storage that throws reads as ON');

  // the arc: the crowd's gain swells to the peak, then settles
  const ctx = fakeContext();
  const a = A.createAudio({ makeContext: () => ctx, storage: null, unlocked: true, fetchArrayBuffer: async () => new ArrayBuffer(8) });
  a.setScreen('report', { fill: 1 });
  const out = ctx.gains.find(g => g.gain.events.some(e => e[0] === 'linear' && e[1] === CROWD.maxPeak));
  assert(!!out, 'the crowd bed ramps to its peak for a full gate');
  const ramps = out ? out.gain.events.filter(e => e[0] === 'linear') : [];
  assert(ramps.length >= 2 && ramps[0][1] === CROWD.maxPeak && ramps[0][2] === CROWD.rise
    && Math.abs(ramps[1][1] - CROWD.maxPeak * CROWD.settle) < 1e-9 && ramps[1][2] === CROWD.settleBy,
    `the crowd swells to the peak at ${CROWD.rise} s and settles to ${CROWD.settle} of it by ${CROWD.settleBy} s`);
}

// ---------------------------------------------------------------------
// The fake: records every node, every ramp and every start/stop.
// ---------------------------------------------------------------------
function fakeParam(v = 0) {
  return {
    value: v, events: [],
    setValueAtTime(x, t) { this.value = x; this.events.push(['set', x, t]); },
    linearRampToValueAtTime(x, t) { this.value = x; this.events.push(['linear', x, t]); },
    exponentialRampToValueAtTime(x, t) { this.value = x; this.events.push(['exp', x, t]); },
    setTargetAtTime(x, t) { this.value = x; this.events.push(['target', x, t]); },
    cancelScheduledValues(t) { this.events.push(['cancel', t]); },
  };
}
function fakeContext() {
  const ctx = {
    state: 'suspended', currentTime: 0, sampleRate: 44100, resumed: 0,
    destination: { kind: 'destination' },
    gains: [], sources: [], oscillators: [], decoded: 0,
    resume() { this.resumed++; this.state = 'running'; return Promise.resolve(); },
    createGain() { const g = node('gain'); g.gain = fakeParam(1); ctx.gains.push(g); return g; },
    createBiquadFilter() { const f = node('filter'); f.frequency = fakeParam(350); f.Q = fakeParam(1); return f; },
    createOscillator() { const o = node('osc'); o.frequency = fakeParam(440); o.started = false; o.start = function () { this.started = true; }; o.stop = function () { this.stopped = true; }; ctx.oscillators.push(o); return o; },
    createBuffer(ch, len, rate) { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: c => d[c] }; },
    createBufferSource() {
      const s = node('source'); s.buffer = null; s.loop = false; s.started = false; s.stopped = false;
      s.start = function () { this.started = true; }; s.stop = function () { this.stopped = true; };
      ctx.sources.push(s); return s;
    },
    decodeAudioData(buf, ok) {
      ctx.decoded++;
      const b = { duration: A.JIG_LOOP_SECONDS, sampleRate: 44100, numberOfChannels: 2, getChannelData: () => new Float32Array(16), jig: true };
      if (ok) ok(b);
      return Promise.resolve(b);
    },
  };
  function node(kind) { return { kind, to: [], connect(n) { this.to.push(n); return n; }, disconnect() {} }; }
  return ctx;
}

// ---------------------------------------------------------------------
// Booting the page, the way smoke.mjs does
// ---------------------------------------------------------------------
function memoryStorage(shared) {
  const m = shared || new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m };
}
const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script[^>]*main\.js[^>]*><\/script>/, '');
const flush = () => new Promise(r => setTimeout(r, 0));

async function boot({ storage, audio = 'fake', blockStorage = false } = {}) {
  // An exception thrown inside a click or pointerdown listener never reaches
  // the dispatching code: jsdom reports it to the virtual console as a
  // jsdomError, the way a browser reports it to the page's onerror. Kept here
  // so a test can see one.
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', e => errors.push(e));
  const dom = new JSDOM(rawHtml, { url: `file://${root}/index.html`, pretendToBeVisual: true, virtualConsole });
  const win = dom.window;
  globalThis.window = win;
  globalThis.document = win.document;
  if (blockStorage) {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new win.DOMException('The operation is insecure.', 'SecurityError'); } });
  } else {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: storage || memoryStorage() });
  }
  globalThis.confirm = () => true;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  const made = [];
  if (audio === 'fake') win.AudioContext = function () { const c = fakeContext(); made.push(c); return c; };
  let threw = null;
  try { await import(mod('js/main.js') + `?t=${Date.now()}-${Math.random()}`); }
  catch (e) { threw = e; }
  const doc = win.document;
  const click = (sel) => {
    const el = typeof sel === 'string' ? doc.querySelector(sel) : sel;
    if (!el) return false;
    el.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
    el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    return true;
  };
  return { dom, win, doc, made, click, threw, errors, sound: win.__faire && win.__faire.sound };
}

// spy: wrap each cue on the object main.js calls; the real cue still runs
function spy(sound) {
  const calls = [];
  for (const k of ['horn', 'coin', 'hammer', 'setScreen']) {
    const real = sound[k];
    sound[k] = (...args) => { calls.push([k, ...args]); return real(...args); };
  }
  return calls;
}
const named = (calls, k) => calls.filter(c => c[0] === k).length;

// ---------------------------------------------------------------------
// 2. the page
// ---------------------------------------------------------------------
const shared = new Map();
{
  const t = await boot({ storage: memoryStorage(shared) });
  assert(!t.threw, `main.js boots with the sound module (${t.threw && t.threw.message})`);
  const { sound, doc, made, click } = t;
  assert(!!sound, 'main.js exposes its sound object as window.__faire.sound');
  assert(made.length === 0 && sound && !sound.context, 'no AudioContext before the first gesture');
  assert(sound.screen === 'manage', 'the boot screen is the planning desk, a management screen');

  const calls = spy(sound);
  // the first gesture: a tab click (pointerdown, then click)
  click('[data-tab="backstage"]');
  await flush();
  assert(made.length === 1, 'the first pointer press makes exactly one AudioContext');
  const ctx = made[0];
  assert(ctx && ctx.resumed >= 1 && ctx.state === 'running', 'the first gesture calls ctx.resume()');
  assert(ctx && ctx.gains[0] && ctx.gains[0].to[0] === ctx.destination, 'one master gain feeds the destination');
  await flush(); await flush();
  assert(sound.playing, 'the jig plays on the management screens after the first gesture');
  const jigSrc = ctx.sources.find(s => s.buffer && s.buffer.jig);
  assert(!!jigSrc && jigSrc.loop && jigSrc.started, 'the jig is a looping buffer source, started');

  // a signing clinks: the first act's contract button on Backstage
  const cBtn = doc.querySelector('[data-action="contract"]:not([disabled])');
  assert(!!cBtn, 'Backstage offers an act to contract');
  const before = named(calls, 'coin');
  click(cBtn);
  assert(named(calls, 'coin') === before + 1, 'contracting an act calls sound.coin() once');

  // a build hammers: plan a stall on the map, then commit it
  click('[data-tab="office"]');
  const sel = doc.querySelector('[data-action="selectBuild"]');
  assert(!!sel, 'the grounds panel offers something to build');
  click(sel);
  const cell = doc.querySelector('[data-action="placeAt"]:not([disabled])');
  assert(!!cell, 'a legal cell is offered for the build');
  click(cell);
  click('[data-tab="fairfloor"]');
  const commit = doc.querySelector('[data-action="commitPlot"]:not([disabled])');
  assert(!!commit, 'the planned plot can be committed');
  const h0 = named(calls, 'hammer');
  click(commit);
  assert(named(calls, 'hammer') === h0 + 1, 'committing a plot calls sound.hammer() once');
  assert(named(calls, 'horn') === 0, 'nothing before the gates blew the horn');

  // the gates: the horn, the crowd up, the jig down
  const s0 = calls.length;
  click('[data-action="openGates"]');
  assert(named(calls, 'horn') === 1, 'Open the Gates calls sound.horn() once');
  const hornAt = calls.findIndex(c => c[0] === 'horn');
  const reportAt = calls.findIndex((c, i) => i >= s0 && c[0] === 'setScreen' && c[1] === 'report');
  assert(reportAt > hornAt && hornAt >= s0, 'the horn sounds and then the report screen comes up');
  assert(doc.querySelector('#content').textContent.length > 0 && sound.screen === 'report', 'the day report is on screen');
  assert(sound.crowding && sound.probe.crowd, 'the crowd bed starts with the day report');
  const crowdSrcs = ctx.sources.filter(s => s.loop && !(s.buffer && s.buffer.jig) && s.started);
  assert(crowdSrcs.length >= 2, `the crowd bed is looped noise sources, started (${crowdSrcs.length})`);
  assert(!sound.playing, 'the jig stops on the report');
  assert(jigSrc && jigSrc.stopped, 'the jig source is stopped when the report comes up');
  assert(sound.probe.crowdPeak >= A.CROWD.minPeak && sound.probe.crowdPeak <= A.CROWD.maxPeak, 'the crowd peak is set from the gate');

  // the report goes: the crowd stops, the jig returns
  const next = doc.querySelector('[data-action="nextDay"]');
  assert(!!next, 'the report has its next-day button');
  click(next);
  await flush(); await flush();
  assert(!sound.crowding && !sound.probe.crowd, 'the crowd bed stops when the report goes');
  assert(crowdSrcs.length > 0 && crowdSrcs.every(s => s.stopped), 'every crowd source is stopped');
  assert(sound.playing, 'the jig comes back on the desk');
  assert(named(calls, 'horn') === 1, 'the next day blows no second horn');

  // 3. the mute
  const btn = doc.getElementById('sound-toggle');
  assert(!!btn && doc.querySelector('#hud').contains(btn), 'the mute is a button in #hud');
  // The accessible name is the text and never changes; only aria-pressed
  // says the state (a swapping label read "Sound off, pressed").
  const nameOf = (el) => el.getAttribute('aria-label') ?? el.textContent.trim();
  assert(btn && btn.tagName === 'BUTTON' && nameOf(btn) === 'Mute' && !btn.hasAttribute('aria-label'), 'the mute is a native button whose name is its text, Mute');
  assert(btn && btn.getAttribute('aria-pressed') === 'false', 'the mute starts not pressed (D2: sound starts ON)');
  const saveBefore = shared.get(SAVE_KEY);
  click(btn);
  assert(sound.isMuted(), 'clicking the mute mutes');
  assert(ctx.gains[0].gain.value === 0, 'the mute takes the master gain to 0');
  assert(shared.get(A.SOUND_KEY) === '{"muted":true}', 'the mute is saved under faire-weekend-sound');
  assert(shared.get(SAVE_KEY) === saveBefore, 'the mute leaves the save untouched');
  assert(btn.getAttribute('aria-pressed') === 'true', 'the pressed mute says aria-pressed true');
  assert(nameOf(btn) === 'Mute' && !btn.hasAttribute('aria-label'), 'the pressed mute keeps its name, Mute');
  assert(t.errors.length === 0, `no listener threw on the page (${t.errors.map(e => (e.detail || e).message).join('; ')})`);
}
{
  // the reload: same storage, a fresh page
  const t = await boot({ storage: memoryStorage(shared) });
  assert(t.sound && t.sound.isMuted(), 'the mute survives a reload');
  const btn = t.doc.getElementById('sound-toggle');
  assert(btn && btn.getAttribute('aria-pressed') === 'true' && btn.textContent.trim() === 'Mute', 'after the reload the button is Mute, still pressed');
  t.click('[data-tab="backstage"]');
  assert(t.made[0] && t.made[0].gains[0].gain.value === 0, 'after the reload the master is made at 0');
  t.click(btn);
  assert(!t.sound.isMuted() && shared.get(A.SOUND_KEY) === '{"muted":false}', 'unmuting is saved too');
  assert(btn.getAttribute('aria-pressed') === 'false' && btn.textContent.trim() === 'Mute', 'unmuted, the button is Mute, not pressed');
}

// ---------------------------------------------------------------------
// 4. no AudioContext
// ---------------------------------------------------------------------
{
  const warn = console.warn; console.warn = () => {};
  const t = await boot({ audio: 'none' });
  let threw = t.threw;
  try {
    t.click('[data-tab="backstage"]');
    t.click('[data-tab="office"]');
    t.click('[data-action="openGates"]');
    t.click('#sound-toggle');
  } catch (e) { threw = e; }
  console.warn = warn;
  const listenerErr = t.errors[0] && (t.errors[0].detail || t.errors[0]);
  assert(!threw && t.errors.length === 0, `with no AudioContext nothing throws (${(threw && threw.message) || (listenerErr && listenerErr.message)})`);
  assert(t.sound && t.sound.unavailable, 'with no AudioContext the sound is marked unavailable');
  assert(t.sound && t.sound.screen === 'report' && t.doc.querySelector('#content').innerHTML.length > 0, 'with no AudioContext the gates still open and the report renders');
}

// ---------------------------------------------------------------------
// 5. blocked localStorage
// ---------------------------------------------------------------------
{
  const warn = console.warn; console.warn = () => {};
  const t = await boot({ blockStorage: true });
  let threw = t.threw;
  try {
    t.click('[data-tab="backstage"]');
    t.click('#sound-toggle');
    t.click('[data-action="openGates"]');
  } catch (e) { threw = e; }
  console.warn = warn;
  const listenerErr = t.errors[0] && (t.errors[0].detail || t.errors[0]);
  assert(!threw && t.errors.length === 0, `with localStorage blocked nothing throws (${(threw && threw.message) || (listenerErr && listenerErr.message)})`);
  assert(t.sound && t.sound.isMuted(), 'with localStorage blocked the mute still holds for the visit');
  assert(t.made.length === 1 && t.sound.screen === 'report', 'with localStorage blocked the sound runs and the gates open');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: memoryStorage() });
}

// ---------------------------------------------------------------------
// 6. the jig file
// ---------------------------------------------------------------------
{
  const dir = path.join(root, 'assets', 'audio');
  const mp3 = path.join(dir, 'jig.mp3');
  const levels = JSON.parse(fs.readFileSync(path.join(dir, 'levels.json'), 'utf8'))['jig.mp3'];
  assert(fs.existsSync(mp3), 'assets/audio/jig.mp3 exists');
  const bytes = fs.readFileSync(mp3);
  const id3 = bytes.slice(0, 3).toString() === 'ID3';
  const sync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  assert(id3 || sync, 'jig.mp3 is an MP3 (an ID3 tag or a frame sync)');
  assert(crypto.createHash('sha256').update(bytes).digest('hex') === levels.mp3_sha256, 'jig.mp3 is the file render.py measured');
  assert(levels.mp3_lufs >= -23 && levels.mp3_lufs <= -21, `the jig is -22 +/- 1 LUFS (${levels.mp3_lufs})`);
  assert(levels.mp3_true_peak_dbtp <= -1, `the jig's true peak is at or below -1 dBTP (${levels.mp3_true_peak_dbtp})`);
  assert(levels.join_measured_on === 'decoded mp3, max of both channels' && levels.join_step <= levels.step_p99,
    `the loop join (${levels.join_step}) is no bigger than the music's p99 step (${levels.step_p99}), on the decoded MP3`);
  assert(Math.abs(levels.seconds - A.JIG_LOOP_SECONDS) < 1e-9 && levels.decoded_frames === levels.frames,
    'the loop length audio.js uses is the one render.py cut, and the MP3 decodes to exactly it');
  assert(levels.seconds >= 60 && levels.seconds <= 90, `the loop is 60 to 90 s (${levels.seconds})`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
