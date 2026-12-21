// sound.js — Knight's Journey's sound. Every cue is made in the browser with
// the Web Audio API; the music is two committed MP3s (one tune, a calm and a
// danger arrangement, composed for this game in tools/music/). Off by default;
// nothing here makes a noise until the player turns sound on, and no audio
// context exists before the first click or key press, which resumes it.
//
// Each cue is a function of (context, destination, time) in CUES, so the
// same code plays it live and renders it into an OfflineAudioContext for the
// tests and for tools/render-cues.mjs.

// ---------- the cues ----------

// fixed-seed noise, the same every time
function noise(a, len) {
  const frames = Math.max(1, Math.floor(a.sampleRate * len));
  const buf = a.createBuffer(1, frames, a.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < frames; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return buf;
}

// a short low thump: a sine dropping in pitch with a fast decay
function thump(a, dest, at, { freq = 70, gain = 0.5, len = 0.18 } = {}) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(freq * 1.6, at);
  o.frequency.exponentialRampToValueAtTime(freq, at + len * 0.6);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + len + 0.02);
}

// a burst of band-passed noise, fading out: the wax seal pressing down, a
// candle going out, a page turning (sweep moves the band while it sounds)
function hiss(a, dest, at, { len = 0.12, gain = 0.25, freq = 900, q = 0.7, sweep = 0, attack = 0 } = {}) {
  const src = a.createBufferSource();
  src.buffer = noise(a, len);
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(freq, at);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, at + len);
  f.Q.value = q;
  const g = a.createGain();
  if (attack) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
  } else {
    g.gain.setValueAtTime(gain, at);
  }
  g.gain.linearRampToValueAtTime(0, at + len);
  src.connect(f).connect(g).connect(dest);
  src.start(at);
}

// a sine (or other wave) with a quick attack and an exponential fall
function tone(a, dest, at, { freq, gain = 0.1, len = 0.4, type = "sine", attack = 0.005 }) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + len + 0.02);
}

// a plucked string: a triangle and a quieter sine an octave up, through a
// lowpass, falling away like a lute note
function pluck(a, dest, at, freq, { gain = 0.12, len = 1.2, dark = 1 } = {}) {
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = Math.min(6000, freq * 6 * dark);
  f.connect(dest);
  tone(a, f, at, { freq, gain, len, type: "triangle", attack: 0.004 });
  tone(a, f, at, { freq: freq * 2, gain: gain * 0.35, len: len * 0.5, attack: 0.004 });
}

const hz = midi => 440 * 2 ** ((midi - 69) / 12);
// D4 = 62
const D4 = 62;

export const STING_TONES = ["victory", "bittersweet", "sad"];

export const CUES = {
  seal(a, dest, t) {
    hiss(a, dest, t, { len: 0.09, gain: 0.35, freq: 600 });
    thump(a, dest, t + 0.02, { freq: 90, gain: 0.35, len: 0.14 });
  },
  candleOut(a, dest, t) {
    hiss(a, dest, t, { len: 0.5, gain: 0.18, freq: 2200, q: 0.4 });
  },
  // a page turning: a soft band-passed rustle rising as the page lifts, then
  // a shorter, brighter flick as it lands
  pageTurn(a, dest, t) {
    hiss(a, dest, t, { len: 0.26, gain: 0.42, freq: 1400, sweep: 3200, q: 1.1, attack: 0.06 });
    hiss(a, dest, t + 0.2, { len: 0.09, gain: 0.3, freq: 4200, q: 1.4, attack: 0.008 });
  },
  // a found prop: three high sines, rising
  sparkle(a, dest, t) {
    [2093, 2637, 3136].forEach((freq, i) => tone(a, dest, t + i * 0.07, { freq, gain: 0.11, len: 0.45 }));
  },
  // one lub-dub. The fundamental is 80 Hz (72 on the dub), with its octave and
  // a 2 kHz click on each beat, so a phone or laptop speaker that cannot play
  // 80 Hz still carries the beat.
  heartbeat(a, dest, t) {
    for (const [dt, freq, gain] of [[0, 80, 0.32], [0.22, 72, 0.22]]) {
      thump(a, dest, t + dt, { freq, gain, len: 0.16 });
      thump(a, dest, t + dt, { freq: freq * 2, gain: gain * 0.5, len: 0.12 });
      tone(a, dest, t + dt, { freq: 2000, gain: gain * 0.6, len: 0.025, attack: 0.001 });
    }
  },
  // the three ending stings, in D like the music
  victory(a, dest, t) {
    // a rising D major arpeggio onto a held chord
    [0, 7, 12, 16].forEach((s, i) => pluck(a, dest, t + i * 0.13, hz(D4 + s), { gain: 0.11, len: 0.9 }));
    for (const s of [0, 4, 7, 12]) pluck(a, dest, t + 0.62, hz(D4 + s), { gain: 0.08, len: 1.8 });
  },
  bittersweet(a, dest, t) {
    // D minor, then the bright Dorian G major, settling on a bare open fifth
    for (const s of [3, 7, 12]) pluck(a, dest, t, hz(D4 + s), { gain: 0.08, len: 1.0 });
    for (const s of [5, 9, 12]) pluck(a, dest, t + 0.55, hz(D4 + s), { gain: 0.08, len: 1.0 });
    for (const s of [-12, 7]) pluck(a, dest, t + 1.15, hz(D4 + s), { gain: 0.1, len: 1.6, dark: 0.6 });
  },
  sad(a, dest, t) {
    // a slow fall from A to D, then a low, dark D minor
    [7, 3, 2, 0].forEach((s, i) => pluck(a, dest, t + i * 0.32, hz(D4 + s), { gain: 0.1, len: 0.9, dark: 0.5 }));
    for (const s of [-12, -9, -5]) pluck(a, dest, t + 1.3, hz(D4 + s), { gain: 0.1, len: 1.8, dark: 0.4 });
  },
};

// ---------- the music ----------
// One tune in two arrangements. `bar` is a bar's length in seconds, so a
// crossfade can carry on from the same bar of the tune in the other piece.
export const MUSIC = {
  calm: { url: new URL("../audio/music/journey.mp3", import.meta.url).href, bar: 2.5 },
  danger: { url: new URL("../audio/music/journey-danger.mp3", import.meta.url).href, bar: 3 },
};
export const FADE = 2; // seconds, each crossfade
const MUSIC_GAIN = 1;  // the files are at -22 LUFS (rule 2); played as made

// ---------- the live state ----------
let ctx = null;
let gestured = false;
let enabled = false;
let beatTimer = 0;
let beatRate = 1; // beats per second
let wanted = "none"; // the mood the page last asked for: calm, danger or none
let current = null;  // { mood, src, gain, start } of the piece playing
const buffers = {};
let loading = null;
const fades = [];    // every crossfade scheduled, for the tests: { from, to, at }

function audio() {
  if (!gestured) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

// No context before the first click or key press (rule 7). The press that
// turns sound on is itself that gesture: this listener runs first.
function unlock() {
  if (gestured) return;
  gestured = true;
  for (const ev of ["pointerdown", "keydown", "click"]) document.removeEventListener(ev, unlock, true);
  if (enabled) { audio(); applyMood(); }
}
if (typeof document !== "undefined") {
  for (const ev of ["pointerdown", "keydown", "click"]) document.addEventListener(ev, unlock, true);
}

function load() {
  if (loading) return loading;
  loading = Promise.all(Object.entries(MUSIC).map(async ([mood, m]) => {
    const res = await fetch(m.url);
    if (!res.ok) throw new Error(`${m.url}: ${res.status}`);
    buffers[mood] = await ctx.decodeAudioData(await res.arrayBuffer());
  })).catch(() => { loading = null; throw new Error("music unavailable"); });
  return loading;
}

function stopPiece(p, at) {
  p.gain.gain.cancelScheduledValues(at);
  p.gain.gain.setValueAtTime(p.gain.gain.value, at);
  p.gain.gain.linearRampToValueAtTime(0, at + FADE);
  try { p.src.stop(at + FADE + 0.05); } catch { /* already stopped */ }
}

function applyMood() {
  if (!enabled || !audio()) return;
  const mood = wanted;
  if ((current?.mood ?? "none") === mood) return;
  if (mood !== "none" && !buffers[mood]) {
    load().then(applyMood, () => {});
    return;
  }
  const t = ctx.currentTime;
  // where the tune is now, in bars, so the other piece picks up from there
  let bars = 0;
  if (current) {
    const m = MUSIC[current.mood];
    bars = ((t - current.start) / m.bar) % (buffers[current.mood].duration / m.bar);
    stopPiece(current, t);
  }
  fades.push({ from: current?.mood ?? "none", to: mood, at: t });
  current = null;
  if (mood === "none") return;
  const buf = buffers[mood];
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(MUSIC_GAIN, t + FADE);
  src.connect(gain).connect(ctx.destination);
  const offset = (bars * MUSIC[mood].bar) % buf.duration;
  src.start(t, offset);
  current = { mood, src, gain, start: t - offset };
}

function play(cue) {
  if (!enabled || !audio()) return;
  CUES[cue](ctx, ctx.destination, ctx.currentTime);
}

export const sound = {
  get on() { return enabled; },
  set(on) {
    enabled = on;
    if (on) { audio(); applyMood(); return; }
    this.stopHeart();
    if (current && ctx) {
      current.gain.gain.cancelScheduledValues(ctx.currentTime);
      current.gain.gain.setValueAtTime(0, ctx.currentTime);
      try { current.src.stop(); } catch { /* already stopped */ }
    }
    current = null;
  },
  // the music for what is on screen: "calm", "danger" (a scene in drama.js's
  // DANGER) or "none" (an ending, where the sting plays alone). A change
  // crossfades over FADE seconds; the same mood again changes nothing.
  mood(m) {
    wanted = m;
    applyMood();
  },
  seal() { play("seal"); },
  candleOut() { play("candleOut"); },
  pageTurn() { play("pageTurn"); },
  sparkle() { play("sparkle"); },
  // tone is one of STING_TONES, from drama.js's ENDING_TONE
  sting(tone) {
    if (!STING_TONES.includes(tone)) return;
    play(tone);
  },
  // lub-dub, repeating; call setHeartRate to speed it up as tension rises
  startHeart(rate = 1.1) {
    if (!enabled || !audio()) return;
    beatRate = rate;
    this.stopHeart();
    const beat = () => {
      if (!enabled) return;
      CUES.heartbeat(ctx, ctx.destination, ctx.currentTime);
      beatTimer = setTimeout(beat, 1000 / beatRate);
    };
    beat();
  },
  setHeartRate(rate) { beatRate = rate; },
  stopHeart() { clearTimeout(beatTimer); beatTimer = 0; },
  // read-only, for the tests: what is playing and every crossfade so far
  debug() {
    return { wanted, playing: current?.mood ?? "none", fades: fades.slice(), loaded: Object.keys(buffers) };
  },
};
