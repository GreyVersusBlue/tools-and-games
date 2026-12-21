// Procedural audio — no asset files needed (D6: it stays synthesized).
// A soft ship hum, interaction clicks and chimes, and (AU15) a mute that is
// remembered, a sparse generative bell bed, an air recycler and a hull tick.
//
// Everything goes through one master gain. The mute takes it to 0 and is saved
// under its own key, MUTE_KEY, as {"muted":true}: a new key, never a field in
// the game save, so no existing key changes (#36). Sound starts ON, the way it
// always did (D2); the first title click makes the context and calls resume().
// A missing AudioContext or blocked localStorage never throws: the game plays
// on silent, and the mute then holds for the visit only.
//
// createAudio() is the whole thing with its edges injected (the context
// class, the storage, the random source, the timers) so test/audio.mjs can run
// it against a recording stub and tools/audio-levels.mjs can render it offline;
// the page uses the one default instance exported at the bottom.
//
// No raw saw or square reaches the output: the airlock and the scan go through
// a lowpass, and the noise (air, hull tick) goes through a lowpass or a
// bandpass. test/audio.mjs walks the node graph to prove it.

export const MUTE_KEY = 'aphelion-sound';

// The generative bed. A bell every 8 to 20 s, a hull tick every 20 to 60 s.
export const BELL_MIN = 8, BELL_MAX = 20;
export const HULL_MIN = 20, HULL_MAX = 60;

// B-flat Dorian (Bb C Db Eb F G Ab) from Bb3 to Bb5, as MIDI numbers.
// The hum is a B-flat too (58.27 Hz is Bb1).
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
export const BELL_NOTES = [];
for (let oct = 0; oct <= 2; oct++) for (const d of DORIAN) { const m = 58 + 12 * oct + d; if (m <= 82) BELL_NOTES.push(m); }
export const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

// Where the levels sit (tuned by tools/audio-levels.mjs, which fails outside
// its bands). Peak amplitude of one bell's fundamental, and the gains of the
// air layer and the hull tick.
export const BELL_GAIN = 0.9;       // one bell voice, before the bed gain
export const BED_FULL = 0.28;       // the bed's gain at comfort 1
export const AIR_FULL = 0.05;       // the air layer's gain at comfort 1
export const TICK_GAIN = 0.06;      // the hull tick's thunk
export const TICK_CLICK = 0.05;     // and its metal click

/** 0.43..1 as comfort goes 0..1: the same shape the hum's own level has,
 *  (0.012 + 0.016x) / 0.028. */
export const comfortScale = x => (0.012 + 0.016 * clamp01(x)) / 0.028;
/** The bed's lowpass drifts with comfort: a dark bed when the ship is poorly, a brighter one when it is well. */
export const bedCutoff = x => 700 + 2300 * clamp01(x);

function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : (+x || 0); }

export const bellDelay = rand => BELL_MIN + (BELL_MAX - BELL_MIN) * clamp01(rand());
export const hullDelay = rand => HULL_MIN + (HULL_MAX - HULL_MIN) * clamp01(rand());

/** The schedule of the bed, as pure data. advance(upTo) returns, in time
 *  order, every event that falls due up to `upTo` (seconds on the audio
 *  clock). Nothing else decides when a bell or a tick sounds, so the test can
 *  run ten minutes of it without a context. */
export function makeSequencer(rand, t0 = 0) {
  let nextBell = t0 + bellDelay(rand);
  let nextHull = t0 + hullDelay(rand);
  let at = 7; // an index into BELL_NOTES (Bb4)
  return {
    advance(upTo) {
      const out = [];
      for (;;) {
        const b = nextBell <= upTo, h = nextHull <= upTo;
        if (!b && !h) break;
        if (b && (!h || nextBell <= nextHull)) {
          // A walk, not a leap: up to three scale steps either way, never the same note twice.
          let step = 1 + Math.floor(clamp01(rand()) * 3);
          if (rand() < 0.5) step = -step;
          at = Math.max(0, Math.min(BELL_NOTES.length - 1, at + step));
          out.push({ kind: 'bell', t: nextBell, midi: BELL_NOTES[at], freq: midiHz(BELL_NOTES[at]), pan: (rand() - 0.5) * 0.7, vel: 0.7 + 0.3 * rand() });
          nextBell += bellDelay(rand);
        } else {
          out.push({ kind: 'hull', t: nextHull, offset: rand() });
          nextHull += hullDelay(rand);
        }
      }
      return out;
    },
  };
}

/** The saved mute: true only for {"muted":true}; anything missing or unreadable is "sound on". */
export function readMuted(storage) {
  try {
    const raw = storage && storage.getItem(MUTE_KEY);
    if (!raw) return false;
    const v = JSON.parse(raw);
    return !!(v && v.muted === true);
  } catch { return false; }
}

function defaultStorage() {
  try { return window.localStorage || null; } catch { return null; }   // reading the property throws when storage is blocked
}
function defaultCtxClass() {
  try { return window.AudioContext || window.webkitAudioContext || null; } catch { return null; }
}

export function createAudio(opts = {}) {
  const {
    Ctx = defaultCtxClass,          // a class, or a function returning one (resolved at init)
    ctx: given = null,              // an already-made context (the offline renders)
    storage = defaultStorage,       // an object with getItem/setItem, or a function returning one
    rand = Math.random,
    layers = { hum: true, bed: true, air: true },   // the offline level tool renders one layer at a time
    autoPump = true,                // false: the caller runs pump(upTo) itself (tests, offline renders)
    setInt = (f, ms) => setInterval(f, ms),
  } = opts;

  const store = (() => { try { return typeof storage === 'function' ? storage() : storage; } catch { return null; } })();
  let muted = readMuted(store);
  let ctx = null, master = null, humGain = null, bedGain = null, bedFilter = null, airGain = null;
  let bellBus = null, noiseBuf = null, seq = null, comfort = 1;

  function wake() {
    // resume() on the gesture: a context made before one, or put to sleep by the browser, starts here.
    try {
      if (ctx && ctx.state !== 'running' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch { /* nothing to wake */ }
  }

  function reverbIR(seconds = 4.5) {
    const sr = ctx.sampleRate || 44100, n = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let y = 0;
      for (let i = 0; i < n; i++) {
        y += 0.3 * ((rand() * 2 - 1) - y);                    // a one-pole lowpass: a dark room
        d[i] = y * Math.exp(-6.9 * i / n);                    // 60 dB down over the length
      }
    }
    return buf;
  }

  function build() {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);

    // Ship hum: two detuned low sines through a lowpass (unchanged).
    humGain = ctx.createGain();
    humGain.gain.value = layers.hum === false ? 0 : 0.028;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 220;
    humGain.connect(lp).connect(master);
    for (const f of [58.27, 58.9, 116.5]) { // ~B-flat, slightly detuned
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = f > 100 ? 0.3 : 1;
      o.connect(g).connect(humGain);
      o.start();
    }

    // The bed: bells into a lowpass that drifts with comfort, dry and through a long reverb.
    bellBus = ctx.createGain();
    bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass'; bedFilter.frequency.value = bedCutoff(comfort); bedFilter.Q.value = 0.5;
    bedGain = ctx.createGain();
    bedGain.gain.value = layers.bed === false ? 0 : BED_FULL * comfortScale(comfort);
    const verb = ctx.createConvolver();
    verb.buffer = reverbIR();
    const wet = ctx.createGain(); wet.gain.value = 0.9;
    bellBus.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedFilter.connect(verb); verb.connect(wet); wet.connect(bedGain);
    bedGain.connect(master);

    // The air recycler: looped noise, band-limited, its top drifting slowly.
    const sr = ctx.sampleRate || 44100;
    noiseBuf = ctx.createBuffer(1, sr * 2, sr);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rand() * 2 - 1;
    const air = ctx.createBufferSource();
    air.buffer = noiseBuf; air.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160;
    const alp = ctx.createBiquadFilter(); alp.type = 'lowpass'; alp.frequency.value = 700; alp.Q.value = 0.7;
    airGain = ctx.createGain(); airGain.gain.value = layers.air === false ? 0 : AIR_FULL * comfortScale(comfort);
    air.connect(hp); hp.connect(alp); alp.connect(airGain); airGain.connect(master);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.05;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 220;
    lfo.connect(lfoDepth); lfoDepth.connect(alp.frequency);
    air.start(); lfo.start();

    seq = makeSequencer(rand, ctx.currentTime || 0);
  }

  // ---- the voices ----
  function bell(t, freq, pan, vel) {
    const out = ctx.createGain();
    out.gain.value = 1;
    let tail = out;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); tail = p;
    }
    tail.connect(bellBus);
    // A struck bell: the fundamental, a bright partial and a thin high one, each dying faster.
    for (const [mult, amp, dur] of [[1, 1, 6.5], [2.0, 0.22, 3.5], [3.01, 0.07, 1.8]]) {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(BELL_GAIN * vel * amp, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  function hullTick(t, offset) {
    // A thunk in the plating and a small metal click, both short.
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 118;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(TICK_GAIN, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.27);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 5;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(TICK_CLICK, t + 0.002);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(bp); bp.connect(ng); ng.connect(master);
    n.start(t, Math.min(1.5, 1.5 * offset)); n.stop(t + 0.08);
  }

  /** Schedule everything the sequencer says is due up to `upTo` on the audio
   *  clock. A note that is already more than a second late (a hidden tab's
   *  throttled timer) is dropped, not played in a heap. */
  function pump(upTo) {
    if (!ctx || !seq) return [];
    const evs = seq.advance(upTo);
    for (const e of evs) {
      if (e.t < ctx.currentTime - 1) continue;
      try {
        if (e.kind === 'bell') bell(Math.max(e.t, ctx.currentTime), e.freq, e.pan, e.vel);
        else hullTick(Math.max(e.t, ctx.currentTime), e.offset);
      } catch { /* a voice failing never stops the next */ }
    }
    return evs;
  }

  function initAudio() {
    if (ctx) { wake(); return; }
    try {
      if (given) ctx = given;
      else {
        let C = Ctx;
        if (typeof C === 'function' && !C.prototype) C = C();          // an arrow returning the class
        if (!C) throw new Error('no AudioContext');
        ctx = new C();
      }
      build();
      wake();
      if (autoPump) {
        pump(ctx.currentTime + 4);
        setInt(() => pump(ctx.currentTime + 4), 1000);
      }
    } catch (e) { ctx = null; master = humGain = bedGain = bedFilter = airGain = null; }
  }

  function setHumLevel(x) { // 0..1 comfort: a quieter, thinner hum, and a darker, lower bed, when systems are low
    comfort = clamp01(x);
    if (!ctx || !humGain) return;
    const t = ctx.currentTime;
    if (layers.hum !== false) humGain.gain.setTargetAtTime(0.012 + 0.016 * comfort, t, 0.5);
    if (layers.bed !== false) bedGain.gain.setTargetAtTime(BED_FULL * comfortScale(comfort), t, 2);
    if (layers.air !== false) airGain.gain.setTargetAtTime(AIR_FULL * comfortScale(comfort), t, 2);
    bedFilter.frequency.setTargetAtTime(bedCutoff(comfort), t, 6);   // the slow drift
  }

  function blip(freq, dur, gain, type = 'sine', when = 0, cutoff = 0) {
    if (!ctx || !master) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.7;
      g.connect(f); f.connect(master);
    } else g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  const sfx = {
    click()  { blip(1400, 0.06, 0.05, 'triangle'); },
    step()   { blip(320, 0.10, 0.06, 'sine'); blip(480, 0.12, 0.04, 'sine', 0.09); },
    done()   { blip(523, 0.25, 0.06); blip(659, 0.3, 0.06, 'sine', 0.12); blip(784, 0.5, 0.05, 'sine', 0.24); },
    chime()  { blip(880, 0.6, 0.04); blip(660, 0.8, 0.03, 'sine', 0.2); },
    water()  { blip(900, 0.08, 0.04, 'sine'); blip(700, 0.1, 0.03, 'sine', 0.06); blip(1100, 0.09, 0.03, 'sine', 0.12); },
    airlock(){ blip(180, 0.9, 0.06, 'sawtooth', 0, AIRLOCK_CUTOFF); blip(90, 1.2, 0.05, 'sine', 0.1); },
    scan()   { blip(1200, 0.1, 0.03, 'square', 0, SCAN_CUTOFF); blip(1500, 0.1, 0.03, 'square', 0.15, SCAN_CUTOFF); },
  };

  function setMuted(m) {
    muted = !!m;
    try { if (store) store.setItem(MUTE_KEY, JSON.stringify({ muted })); } catch { /* blocked storage: the mute holds for this visit */ }
    if (ctx && master) {
      try { master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); } catch { /* nothing to set */ }
    }
    wake();                // the click that muted or unmuted is a gesture too
    return muted;
  }

  return {
    initAudio, setHumLevel, sfx, setMuted, pump, wake,
    voices: { bell: (t, freq, pan = 0, vel = 1) => bell(t, freq, pan, vel), hull: (t, offset = 0.3) => hullTick(t, offset) },   // for the offline renders
    isMuted: () => muted,
    toggleMute: () => setMuted(!muted),
    context: () => ctx,
  };
}

export const AIRLOCK_CUTOFF = 420;   // Hz: the airlock's saw keeps its 180 Hz body and loses the buzz
export const SCAN_CUTOFF = 1800;     // Hz: the scan's square keeps its pitch and loses the edge

/** The HUD mute: a native button whose name is always "Mute" (its text), with
 *  aria-pressed true while muted. A name that swapped between "Sound on" and
 *  "Sound off" beside a flipping aria-pressed read as "Sound off, pressed" to a
 *  screen reader; Torchbearer's fix pass (TG-116) settled on this pattern. */
export function mountMute(a, btn) {
  if (!btn) return () => {};
  const paint = () => {
    const m = a.isMuted();
    btn.setAttribute('aria-pressed', m ? 'true' : 'false');
    btn.title = m ? 'Sound is off (click or press M to turn it on)' : 'Sound is on (click or press M to mute)';
  };
  btn.addEventListener('click', () => { a.toggleMute(); paint(); });
  paint();
  return paint;
}

// The page's one instance.
const inst = createAudio();
export const { initAudio, setHumLevel, sfx, setMuted, isMuted, toggleMute } = inst;
export const audio = inst;
