// audio.js — Daredevil's sound (AU08 of the audio wishlist).
//
// Everything but the hub theme is synthesized here, in the browser:
//   engine  two sawtooths a hair apart through a lowpass, pitched 60-220 Hz
//           by the bike's speed on the ground (and its speed through the air)
//   wind    looped noise through a lowpass that opens the longer the bike is
//           airborne, and fades when it lands
//   land    a thump (a falling sine and a dull knock); a rough landing is the
//           same thump, lower and longer
//   crash   a crunch (band-passed noise over a low thud)
//   stings  one per result band, each 2 s or less: perfect, messy, clipped, crash
//   click   a short tick on a story or hub choice
// The hub theme is a rendered MP3 (tools/music/), played in a loop on the hub
// screen and nowhere else: dialogue scenes are silent.
//
// Nothing is made before the first pointer or key press, and that press calls
// resume(); the listeners stay until the context is running, so a resume()
// that iOS refused is asked again on the next tap. Every sound goes through
// one master gain; the mute takes it to 0 and is saved under its own key,
// `daredevil-sound`, which is new (the save's `daredevil-save-v1` is untouched,
// #36). Sound starts ON (D2 of the audio wishlist).
//
// `createAudio()` takes its context, storage and fetch from the caller so the
// Node tests can hand it a recording fake and tools/render-cues.mjs an
// OfflineAudioContext. engine.js makes the page's one instance.

export const SOUND_KEY = 'daredevil-sound';
export const ENGINE_MIN_HZ = 60;
export const ENGINE_MAX_HZ = 220;
// 32 bars at 132 bpm, rounded to the sample at 44.1 kHz as tools/music/render.py cut it.
export const THEME_LOOP_SECONDS = 2565818 / 44100;
export const THEME_URL = new URL('../audio/music/hub-theme.mp3', import.meta.url).href;
export const BANDS = ['perfect', 'messy', 'clipped', 'crash'];

/** The engine's pitch for a speed: 60 Hz standing, 220 Hz flat out. */
export function engineHzFor(speed, vmax) {
  const f = vmax > 0 ? Math.min(Math.max(speed / vmax, 0), 1) : 0;
  return ENGINE_MIN_HZ + (ENGINE_MAX_HZ - ENGINE_MIN_HZ) * f;
}

/** The wind's lowpass cutoff for a time in the air: 300 Hz at take-off, 3.3 kHz after 1.2 s. */
export function windCutoffFor(airT) {
  return 300 + 3000 * Math.min(Math.max(airT / 1.2, 0), 1);
}

/** Which of the four bands a stunt-run result is in. The bands are the ones
 *  Milestone 1's router names (m1_stunt_perfect, _messy, _clipped, a crash):
 *  a SUCCESS of `perfectAt` or more (80, Milestone 1's line; Milestone 3
 *  passes its own clean-triumph line, 85), any other SUCCESS, a PARTIAL, a FAIL. */
export function bandOf(res, perfectAt = 80) {
  const r = res && res.result, s = (res && res.score) || 0;
  if (r === 'SUCCESS') return s >= perfectAt ? 'perfect' : 'messy';
  if (r === 'PARTIAL') return 'clipped';
  return 'crash';
}

/** The page's localStorage, or null. Reading `localStorage` itself throws a
 *  SecurityError where site data is blocked or in a sandboxed frame, and this
 *  runs as engine.js loads, so an unguarded read stopped the whole game. */
export function defaultStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; }
  catch { return null; }
}

/** Where the theme's loop sits in a decoded buffer, in seconds. A decoder
 *  that honours the MP3's gapless header (Chromium, Firefox) returns exactly
 *  the loop, and it runs 0 to THEME_LOOP_SECONDS. One that does not (older
 *  Safari) returns the encoder delay as silence in front and padding behind,
 *  `duration - THEME_LOOP_SECONDS` in all: the loop then starts at the first
 *  sample that is music, no later than that excess, and is THEME_LOOP_SECONDS
 *  long, so the join stays where the cut put it. */
export function themeLoopPoints(buffer) {
  const extra = buffer.duration - THEME_LOOP_SECONDS;
  if (!(extra > 0.0005)) return { start: 0, end: Math.min(THEME_LOOP_SECONDS, buffer.duration) };
  const rate = buffer.sampleRate || 44100;
  const maxLead = Math.floor(extra * rate);
  const chans = [];
  for (let c = 0; c < (buffer.numberOfChannels || 1); c++) chans.push(buffer.getChannelData(c));
  let lead = maxLead;
  for (let i = 0; i <= maxLead; i++) {
    if (chans.some(d => Math.abs(d[i]) > 1e-3)) { lead = i; break; }
  }
  const start = lead / rate;
  return { start, end: start + THEME_LOOP_SECONDS };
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

export function createAudio({
  makeContext = () => new (window.AudioContext || window.webkitAudioContext)(),
  storage = defaultStorage(),
  fetchArrayBuffer = url => fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.arrayBuffer(); }),
  unlocked = false,
} = {}) {
  let ctx = null, master = null, noise = null, unavailable = false;
  let muted = readMuted(storage);
  let engine = null, wind = null;
  let screen = null;
  let theme = null, themeLoading = null, music = null;
  const probe = { engineHz: 0, engineGain: 0, windCutoff: 0, windGain: 0, music: false, stings: [], cues: [] };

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
      // one second of white noise, shared by the wind and the crunch
      const n = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = n.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < d.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 4294967296) * 2 - 1; }
      ctx = c; master = m; noise = n;
    } catch (e) {
      ctx = null; master = null; noise = null; unavailable = true;
      console.warn('Daredevil: no Web Audio here; the game runs silent', e);
    }
    return ctx;
  }
  const ready = () => !!ctx;
  const now = () => ctx.currentTime;

  /** The first gesture: make the context and ask it to run. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    if (screen === 'hub') startMusic();
  }

  /* ------------------------------------------------------------ engine */
  function makeEngine() {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = 0;
    const a = ctx.createOscillator(), b = ctx.createOscillator();
    a.type = 'sawtooth'; b.type = 'sawtooth';
    a.frequency.value = ENGINE_MIN_HZ; b.frequency.value = ENGINE_MIN_HZ * 1.012;
    a.connect(lp); b.connect(lp); lp.connect(g); g.connect(master);
    a.start(); b.start();
    return { a, b, lp, g };
  }
  function makeWind() {
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start();
    return { src, lp, g };
  }

  /**
   * Called every frame of the stunt run with where the bike is.
   * `phase` is the run's own: approach, air, runout, crashing, recovery.
   */
  function run({ phase, speed = 0, vmax = 1, airT = 0 } = {}) {
    const on = phase === 'approach' || phase === 'air' || phase === 'runout';
    const hz = engineHzFor(speed, vmax);
    const eg = on ? 0.05 + 0.04 * Math.min(Math.max(speed / vmax, 0), 1) : 0;
    const inAir = phase === 'air';
    const cut = inAir ? windCutoffFor(airT) : 300;
    const wg = inAir ? 0.16 * Math.min(airT / 0.3, 1) : 0;
    probe.engineHz = hz; probe.engineGain = eg; probe.windCutoff = cut; probe.windGain = wg;
    if (!ready()) return;
    if (!engine) engine = makeEngine();
    if (!wind) wind = makeWind();
    const t = now();
    engine.a.frequency.setTargetAtTime(hz, t, 0.05);
    engine.b.frequency.setTargetAtTime(hz * 1.012, t, 0.05);
    engine.lp.frequency.setTargetAtTime(300 + hz * 4, t, 0.05);
    engine.g.gain.setTargetAtTime(eg, t, on ? 0.05 : 0.15);
    wind.lp.frequency.setTargetAtTime(cut, t, 0.1);
    wind.g.gain.setTargetAtTime(wg, t, inAir ? 0.1 : 0.12);
  }
  /** The run is over or left: engine and wind fade out. */
  function runStop() {
    probe.engineGain = 0; probe.windGain = 0;
    if (!ready()) return;
    const t = now();
    if (engine) engine.g.gain.setTargetAtTime(0, t, 0.15);
    if (wind) wind.g.gain.setTargetAtTime(0, t, 0.12);
  }

  /* -------------------------------------------------------------- cues */
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function tone(type, f0, f1, t, dur, peak, lpHz = 0, attack = 0.005) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); env(g, t, peak, attack, dur);
    let head = o;
    if (lpHz) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lpHz; o.connect(lp); head = lp; }
    head.connect(g); g.connect(master);
    o.start(t); o.stop(t + attack + dur + 0.05);
  }
  function burst(t, dur, peak, type, hz, q = 1) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, peak, 0.003, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  }

  /** Wheels down. `rough` is a PARTIAL landing. */
  function land(rough = false) {
    probe.cues.push(rough ? 'land-rough' : 'land');
    if (!ready()) return;
    const t = now();
    tone('sine', rough ? 110 : 130, 40, t, rough ? 0.35 : 0.25, 0.4);
    burst(t, rough ? 0.18 : 0.1, 0.25, 'lowpass', 400);
  }
  function crash() {
    probe.cues.push('crash');
    if (!ready()) return;
    const t = now();
    tone('sine', 90, 30, t, 0.45, 0.38);
    burst(t, 0.55, 0.45, 'bandpass', 1200, 0.8);
    burst(t + 0.12, 0.35, 0.3, 'bandpass', 2600, 1.2);
    burst(t + 0.26, 0.3, 0.22, 'bandpass', 800, 1);
  }
  function click() {
    probe.cues.push('click');
    if (!ready()) return;
    const t = now();
    tone('triangle', 1800, 1200, t, 0.03, 0.18, 0, 0.001);
  }

  // A4 = 440. Each sting is under 2 s from its first note to its tail.
  const STINGS = {
    // a rising major arpeggio onto a held chord, brassy squares under a lowpass
    perfect(t) {
      [[440, 0], [554.37, 0.1], [659.25, 0.2]].forEach(([f, d]) => tone('square', f, f, t + d, 0.18, 0.16, 2400));
      [440, 554.37, 659.25, 880].forEach(f => tone('sawtooth', f, f, t + 0.32, 1.1, 0.12, 2200, 0.02));
    },
    // two notes up, a fourth, and a plain triad: it went, not cleanly
    messy(t) {
      tone('triangle', 329.63, 329.63, t, 0.22, 0.28);
      tone('triangle', 440, 440, t + 0.2, 0.7, 0.26);
      tone('square', 220, 220, t + 0.2, 0.7, 0.05, 1200);
    },
    // a note that sags a semitone and a dull minor second under it
    clipped(t) {
      tone('triangle', 440, 415.3, t, 0.9, 0.28);
      tone('triangle', 233.08, 233.08, t + 0.12, 0.8, 0.14);
      tone('square', 220, 220, t + 0.12, 0.8, 0.04, 900);
    },
    // a falling slide an octave down, in two steps, through a lowpass
    crash(t) {
      tone('sawtooth', 220, 185, t, 0.4, 0.29, 1400, 0.02);
      tone('sawtooth', 185, 98, t + 0.42, 1.2, 0.32, 1100, 0.02);
    },
  };
  function sting(band) {
    probe.stings.push(band);
    if (!ready() || !STINGS[band]) return;
    STINGS[band](now() + 0.02);
  }

  /* ------------------------------------------------------------- music */
  function loadTheme() {
    if (theme || themeLoading) return themeLoading;
    themeLoading = fetchArrayBuffer(THEME_URL)
      .then(buf => new Promise((res, rej) => {
        const p = ctx.decodeAudioData(buf, res, rej);
        if (p && p.then) p.then(res, rej);
      }))
      .then(b => { theme = b; return b; })
      .catch(e => { themeLoading = null; console.warn('Daredevil: hub theme did not load', e); });
    return themeLoading;
  }
  function startMusic() {
    probe.music = true;
    if (!ready() || music) return;
    const go = () => {
      if (screen !== 'hub' || music || !theme) return;
      const src = ctx.createBufferSource();
      src.buffer = theme; src.loop = true;
      const lp = themeLoopPoints(theme);
      src.loopStart = lp.start; src.loopEnd = lp.end;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now());
      g.gain.linearRampToValueAtTime(1, now() + 0.8);
      src.connect(g); g.connect(master);
      src.start(now(), lp.start);
      music = { src, g };
    };
    if (theme) go(); else { const p = loadTheme(); if (p) p.then(go); }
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

  /** The screen the game is on. The theme plays on the hub, nothing plays
   *  over a dialogue scene, and leaving the stunt run stops the engine. */
  function setScreen(id) {
    screen = id;
    if (id === 'hub') startMusic(); else stopMusic();
    if (id !== 'minigame') runStop();
  }

  /* -------------------------------------------------------------- mute */
  function setMuted(m) {
    muted = !!m;
    try { storage && storage.setItem(SOUND_KEY, JSON.stringify({ muted })); } catch {}
    if (master) {
      const t = now();
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(muted ? 0 : 1, t);
    }
    return muted;
  }

  if (unlocked) ensure();

  return {
    unlock, run, runStop, land, crash, click, sting, setScreen, setMuted,
    isMuted: () => muted,
    get context() { return ctx; },
    get master() { return master; },
    get engine() { return engine; },
    get wind() { return wind; },
    get playing() { return !!music; },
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

/** The HUD mute: a real button, its label and aria-pressed kept in step. */
export function mountMute(a, btn) {
  const paint = () => {
    const m = a.isMuted();
    btn.setAttribute('aria-pressed', m ? 'true' : 'false');
    btn.setAttribute('aria-label', m ? 'Sound off' : 'Sound on');
    btn.title = m ? 'Sound off (click to turn on)' : 'Sound on (click to mute)';
    btn.classList.toggle('off', m);
  };
  btn.addEventListener('click', () => { a.setMuted(!a.isMuted()); paint(); });
  paint();
  return paint;
}
