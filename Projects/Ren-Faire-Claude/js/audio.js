// audio.js — Faire Weekend's sound (AU13 of the audio wishlist).
//
// Synthesized here, in the browser:
//   horn    the gate horn when the gates open: two sawtooth pairs a hair
//           apart through a lowpass that opens on the attack (brass-like),
//           with a vibrato that comes in on the held note
//   coin    two bright pings and a short shimmer: money spent
//   hammer  two mallet strikes (a falling thud and a knock): something built
//   crowd   a looped noise bed (two band-passed murmurs that drift) under the
//           day report: it swells as the report comes up and settles to a
//           hum, louder for a fuller gate, and fades when the report goes
// The jig is a rendered MP3 (tools/music/), looped on the management screens
// (the planning phase: Office, Backstage, Fair Floor) and nowhere else.
//
// Nothing is made before the first pointer or key press, and that press calls
// resume(); the listeners stay until the context is running, so a resume()
// that iOS refused is asked again on the next tap. Every sound goes through
// one master gain; the mute takes it to 0 and is saved under its own key,
// `faire-weekend-sound`, which is new (the save's `renn-faire-sim-save-v1` is
// untouched, #36). Sound starts ON (D2 of the audio wishlist).
//
// `createAudio()` takes its context, storage and fetch from the caller so the
// Node tests can hand it a recording fake and tools/render-cues.mjs an
// OfflineAudioContext. main.js makes the page's one instance and calls its
// cues as `sound.<cue>()`, so a test can spy on the object.
// Adapted from Daredevil's js/audio.js (copied, not imported: #17).

export const SOUND_KEY = 'faire-weekend-sound';
// 32 bars of 12/8 at 120 to the dotted quarter, rounded to the sample at
// 44.1 kHz as tools/music/render.py cut it.
export const JIG_LOOP_SECONDS = 2822400 / 44100;
export const JIG_URL = new URL('../assets/audio/jig.mp3', import.meta.url).href;

// The crowd's arc, in seconds from the report coming up: a swell to the peak,
// then a settle to SETTLE of it, held until the report goes.
export const CROWD = { rise: 2.5, settleBy: 7, settle: 0.45, fade: 0.8, minPeak: 0.24, maxPeak: 0.54 };

const BUILD = new Set(['commitPlot', 'commitAll', 'moveTo', 'demolishPlot']);
const SIGN = new Set(['contract', 'hireVendor', 'contractCrew', 'signOffer']);
const SPEND = new Set(['launchCampaign', 'release', 'releaseCrew', 'fireVendor']);

/**
 * The cue an action earns, or null. `ok` is false when the action was
 * refused (a flash, nothing changed). Building (a commit, a paid relocation,
 * a teardown with a fee) hammers when it cost something; signing an act,
 * vendor or crew clinks; a campaign or an early-release fee clinks when cash
 * went down; opening the gates blows the horn.
 */
export function cueFor(action, ok, cashBefore, cashAfter) {
  if (!ok) return null;
  if (action === 'openGates') return 'horn';
  const spent = Number.isFinite(cashBefore) && Number.isFinite(cashAfter) && cashAfter < cashBefore;
  if (BUILD.has(action)) return spent ? 'hammer' : null;
  if (SIGN.has(action)) return 'coin';
  if (SPEND.has(action)) return spent ? 'coin' : null;
  return null;
}

/** Which screen a phase is, for sound: the planning desk is `manage` (the
 *  jig), a day report with its result is `report` (the crowd), and the
 *  weekend-end, victory and game-over stubs are `other` (quiet). */
export function screenFor(phase, hasResult) {
  if (phase === 'report') return hasResult ? 'report' : 'manage';
  if (phase === 'victory' || phase === 'gameOver' || phase === 'weekendEnd') return 'other';
  return 'manage';
}

/** How full the gate was, 0 to 1: the guests admitted against the gate's
 *  capacity. A result without the numbers reads as 0.6. */
export function crowdFill(result) {
  const a = result && Number(result.attendance), c = result && Number(result.gateCapacity);
  if (!(a >= 0) || !(c > 0)) return 0.6;
  return Math.min(Math.max(a / c, 0), 1);
}

/** The crowd bed's peak gain for a fill. */
export function crowdPeak(fill) {
  const f = Math.min(Math.max(Number(fill) || 0, 0), 1);
  return CROWD.minPeak + (CROWD.maxPeak - CROWD.minPeak) * f;
}

/** The page's localStorage, or null. Reading `localStorage` itself throws a
 *  SecurityError where site data is blocked or in a sandboxed frame, and this
 *  runs as main.js loads. */
export function defaultStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; }
  catch { return null; }
}

/** Where the jig's loop sits in a decoded buffer, in seconds. A decoder that
 *  honours the MP3's gapless header (Chromium, Firefox) returns exactly the
 *  loop. One that does not (older Safari) puts the encoder delay in front as
 *  silence: the loop then starts at the first sample that is music, no later
 *  than that excess, and is JIG_LOOP_SECONDS long. */
export function jigLoopPoints(buffer) {
  const extra = buffer.duration - JIG_LOOP_SECONDS;
  if (!(extra > 0.0005)) return { start: 0, end: Math.min(JIG_LOOP_SECONDS, buffer.duration) };
  const rate = buffer.sampleRate || 44100;
  const maxLead = Math.floor(extra * rate);
  const chans = [];
  for (let c = 0; c < (buffer.numberOfChannels || 1); c++) chans.push(buffer.getChannelData(c));
  let lead = maxLead;
  for (let i = 0; i <= maxLead; i++) {
    if (chans.some(d => Math.abs(d[i]) > 1e-3)) { lead = i; break; }
  }
  const start = lead / rate;
  return { start, end: start + JIG_LOOP_SECONDS };
}

/** The saved mute, or ON for anything missing or unreadable. */
export function readMuted(storage) {
  try {
    const raw = storage && storage.getItem(SOUND_KEY);
    if (!raw) return false;
    const v = JSON.parse(raw);
    return !!(v && v.muted === true);
  } catch { return false; }
}

function defaultContext() {
  const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!C) throw new Error('no AudioContext');
  return new C();
}

export function createAudio({
  makeContext = defaultContext,
  storage = defaultStorage(),
  fetchArrayBuffer = url => fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.arrayBuffer(); }),
  unlocked = false,
} = {}) {
  let ctx = null, master = null, noise = null, unavailable = false;
  let muted = readMuted(storage);
  let screen = null, fill = 0.6;
  let jig = null, jigLoading = null, music = null, crowd = null;
  const probe = { cues: [], music: false, crowd: false, crowdPeak: 0, screens: [] };

  // A browser with no Web Audio (or one that refuses a context) throws here;
  // the game goes on silent, every cue a no-op, and the gesture listeners
  // come off (wireGesture reads `unavailable`).
  function ensure() {
    if (ctx || unavailable) return ctx;
    try {
      const c = makeContext();
      const m = c.createGain();
      m.gain.value = muted ? 0 : 1;
      m.connect(c.destination);
      // two seconds of pink-ish noise (white through a one-pole), shared by
      // the crowd, the coin's shimmer and the hammer's knock
      const len = c.sampleRate * 2;
      const nb = c.createBuffer(1, len, c.sampleRate);
      const d = nb.getChannelData(0);
      let seed = 24601, lp = 0;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) >>> 0;
        const w = (seed / 4294967296) * 2 - 1;
        lp = lp * 0.6 + w * 0.4;
        d[i] = lp * 1.6;
      }
      // fade the buffer's ends into each other so the loop has no click
      const x = Math.floor(c.sampleRate * 0.05);
      for (let i = 0; i < x; i++) {
        const k = i / x;
        d[i] = d[i] * k + d[len - x + i] * (1 - k);
      }
      ctx = c; master = m; noise = nb;
    } catch (e) {
      ctx = null; master = null; noise = null; unavailable = true;
      if (typeof console !== 'undefined') console.warn('Faire Weekend: no Web Audio here; the game runs silent', e && e.message);
    }
    return ctx;
  }
  const ready = () => !!ctx;
  const now = () => ctx.currentTime;

  /** The first gesture: make the context, ask it to run, and start whatever
   *  the screen it landed on plays. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    if (screen === 'manage') startMusic();
    if (screen === 'report') startCrowd();
  }

  /* -------------------------------------------------------------- cues */
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function ping(f, t, dur, peak, type = 'sine') {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const g = ctx.createGain(); env(g, t, peak, 0.002, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(t, dur, peak, type, hz, q = 1) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, peak, 0.002, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  }

  // One horn note: a detuned sawtooth pair through a lowpass whose cutoff
  // jumps on the attack and settles (the brass "blat"), with a vibrato that
  // fades in after `vibAt` seconds.
  function hornNote(f, t, dur, peak, vibAt) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(f * 2, t);
    lp.frequency.linearRampToValueAtTime(f * 7, t + 0.06);
    lp.frequency.exponentialRampToValueAtTime(f * 4, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.05);
    g.gain.linearRampToValueAtTime(peak * 0.8, t + 0.25);
    g.gain.setValueAtTime(peak * 0.8, t + dur - 0.25);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + vibAt);
    depth.gain.linearRampToValueAtTime(f * 0.012, t + vibAt + 0.4);
    vib.connect(depth);
    for (const det of [1, 1.006]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * det;
      depth.connect(o.frequency);
      o.connect(lp);
      o.start(t); o.stop(t + dur + 0.05);
    }
    lp.connect(g); g.connect(master);
    vib.start(t); vib.stop(t + dur + 0.05);
  }

  /** The gates open: a short call a fourth below, then the long note. */
  function horn() {
    probe.cues.push('horn');
    if (!ready()) return;
    const t = now() + 0.02;
    hornNote(146.83, t, 0.32, 0.30, 1);        // D3
    hornNote(196.0, t + 0.36, 1.45, 0.34, 0.45); // G3, held
  }
  /** Money spent. */
  function coin() {
    probe.cues.push('coin');
    if (!ready()) return;
    const t = now() + 0.01;
    ping(2093, t, 0.18, 0.35, 'triangle');         // C7
    ping(5651, t, 0.08, 0.1);                      // a bell partial
    ping(2794, t + 0.07, 0.32, 0.38, 'triangle');   // F7
    ping(7545, t + 0.07, 0.12, 0.08);
    burst(t + 0.07, 0.12, 0.18, 'highpass', 6000, 0.7);
  }
  /** Something built: two mallet strikes. */
  function hammer() {
    probe.cues.push('hammer');
    if (!ready()) return;
    const t = now() + 0.01;
    for (const [dt, peak] of [[0, 0.5], [0.2, 0.42]]) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(190, t + dt);
      o.frequency.exponentialRampToValueAtTime(70, t + dt + 0.14);
      const g = ctx.createGain(); env(g, t + dt, peak, 0.002, 0.16);
      o.connect(g); g.connect(master);
      o.start(t + dt); o.stop(t + dt + 0.25);
      burst(t + dt, 0.06, peak * 0.9, 'bandpass', 2300, 1.4);
    }
  }

  /* ------------------------------------------------------------- crowd */
  function startCrowd() {
    const peak = crowdPeak(fill);
    probe.crowd = true; probe.crowdPeak = peak;
    if (!ready() || crowd) return;
    const t = now();
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(peak, t + CROWD.rise);
    out.gain.linearRampToValueAtTime(peak * CROWD.settle, t + CROWD.settleBy);
    out.connect(master);
    const parts = [];
    // two murmurs, voice-band, each drifting in level on its own slow LFO,
    // and a soft low rumble of feet
    for (const [hz, q, rate, off] of [[420, 0.9, 0.31, 0], [1100, 1.3, 0.47, 0.7], [160, 0.7, 0.19, 1.3]]) {
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = hz < 200 ? 0.5 : 0.8;
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = rate;
      const ld = ctx.createGain(); ld.gain.value = 0.25;
      lfo.connect(ld); ld.connect(g.gain);
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t, off); lfo.start(t);
      parts.push(s, lfo);
    }
    crowd = { out, parts };
  }
  function stopCrowd() {
    probe.crowd = false;
    if (!crowd) return;
    const { out, parts } = crowd; crowd = null;
    const t = now();
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0, t + CROWD.fade);
    for (const p of parts) p.stop(t + CROWD.fade + 0.05);
  }

  /* ------------------------------------------------------------- music */
  function loadJig() {
    if (jig || jigLoading) return jigLoading;
    jigLoading = Promise.resolve()
      .then(() => fetchArrayBuffer(JIG_URL))
      .then(buf => new Promise((res, rej) => {
        const p = ctx.decodeAudioData(buf, res, rej);
        if (p && p.then) p.then(res, rej);
      }))
      .then(b => { jig = b; return b; })
      .catch(e => { jigLoading = null; if (typeof console !== 'undefined') console.warn('Faire Weekend: the jig did not load', e && e.message); });
    return jigLoading;
  }
  function startMusic() {
    probe.music = true;
    if (!ready() || music) return;
    const go = () => {
      if (screen !== 'manage' || music || !jig || !ctx) return;
      const src = ctx.createBufferSource();
      src.buffer = jig; src.loop = true;
      const lp = jigLoopPoints(jig);
      src.loopStart = lp.start; src.loopEnd = lp.end;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now());
      g.gain.linearRampToValueAtTime(1, now() + 0.8);
      src.connect(g); g.connect(master);
      src.start(now(), lp.start);
      music = { src, g };
    };
    if (jig) go(); else { const p = loadJig(); if (p) p.then(go); }
  }
  function stopMusic() {
    probe.music = false;
    if (!music) return;
    const { src, g } = music; music = null;
    const t = now();
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.6);
    src.stop(t + 0.65);
  }

  /** The screen the game is on (screenFor()), and for a report how full the
   *  gate was (crowdFill()). Only a change of screen does anything, so the
   *  render after every click can call this freely. */
  function setScreen(id, { fill: f } = {}) {
    if (id === screen) return;
    const was = screen;
    screen = id;
    probe.screens.push(id);
    if (id === 'report') { if (Number.isFinite(f)) fill = f; startCrowd(); }
    else if (was === 'report') stopCrowd();
    if (id === 'manage') startMusic(); else stopMusic();
  }

  /* -------------------------------------------------------------- mute */
  function setMuted(m) {
    muted = !!m;
    try { storage && storage.setItem(SOUND_KEY, JSON.stringify({ muted })); } catch { /* blocked storage: the mute holds for this visit */ }
    if (master) {
      const t = now();
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(muted ? 0 : 1, t);
    }
    return muted;
  }

  if (unlocked) ensure();

  return {
    unlock, horn, coin, hammer, setScreen, setMuted,
    startCrowd, stopCrowd,
    isMuted: () => muted,
    get context() { return ctx; },
    get master() { return master; },
    get playing() { return !!music; },
    get crowding() { return !!crowd; },
    get screen() { return screen; },
    get unavailable() { return unavailable; },
    probe,
  };
}

/**
 * The page's instance, and the gesture that wakes it. The listeners stay
 * until the context reports `running`.
 */
export function wireGesture(a, target = document) {
  const wake = () => {
    a.unlock();
    if (a.unavailable || (a.context && a.context.state === 'running')) {
      target.removeEventListener('pointerdown', wake, true);
      target.removeEventListener('keydown', wake, true);
    }
  };
  target.addEventListener('pointerdown', wake, true);
  target.addEventListener('keydown', wake, true);
  return wake;
}

/** The HUD mute: a native button whose name is always "Mute" (its text),
 *  with aria-pressed true while muted. A name that swapped between "Sound
 *  on" and "Sound off" beside a flipping aria-pressed read as "Sound off,
 *  pressed" to a screen reader; Torchbearer's fix pass (TG-116) settled on
 *  this pattern and this copies it. */
export function mountMute(a, btn) {
  if (!btn) return () => {};
  const paint = () => {
    const m = a.isMuted();
    btn.setAttribute('aria-pressed', m ? 'true' : 'false');
    btn.title = m ? 'Sound is off (click to turn it on)' : 'Sound is on (click to mute)';
  };
  btn.addEventListener('click', () => { a.setMuted(!a.isMuted()); paint(); });
  paint();
  return paint;
}
