// audio.js — SFX/ambience registry + player. Browser-only (Web Audio), same
// spirit as materials.js: one place that maps a short key to a file on disk,
// everything else just calls playSfx()/startLoop() by key.
//
// AU02 (#1095): every file is decoded once into an AudioBuffer and played as
//   BufferSource -> the key's own GainNode (its TRIM and the call site's
//   number) -> one master GainNode (the volume slider, or 0 when muted) -> out.
// An <audio> element's .volume is ignored by iOS Safari, and a GainNode is not,
// so the mix of #942 is now heard on an iPad as well. One-shots start a fresh
// source per play, so overlapping triggers (two tickets landing close
// together) don't cut each other off. Loops (ambience, QTE sizzle/pour) keep
// one source per key that is started, faded and stopped. The MP3 beside each
// OGG is asked for first (older iPad Safari cannot decode Vorbis) and the OGG
// is the fallback. The context starts suspended until a user gesture; the
// start overlay's click calls resume().
//
// Where each file came from is audio/SOURCES.md.
//
// AU03 (TG-111): the music. Three original pieces under audio/music/ (composed
// in tools/music/compose.py, rendered by tools/music/make-music.mjs, each file
// at -21 LUFS): the day's bar band, the night's TV bed and the fourth
// quarter's swell. They play on a music bus of their own,
//   BufferSource -> the piece's GainNode (its MUSIC_TRIM, and the crossfade)
//   -> the music bus GainNode (the duck) -> the same master GainNode -> out,
// so the mute and the volume slider govern the music as they do everything
// else. setMusic() crossfades between the day and the night over 3 s; a
// kickoff or final-whistle stinger ducks the bus 10 dB for 2.5 s. Nothing
// plays before the start click: setMusic() only records what is wanted until
// resume() has made the context.

const BASE = "audio/";

const SFX = {
  orderDing:      "sfx/order-ding.ogg",
  ticketReady:    "sfx/ticket-ready-bell.ogg",
  cashRegister:   "cash-register.ogg",
  uiClick:        "sfx/ui/ui-click.ogg",
  uiOpen:         "sfx/ui/ui-station-open.ogg",
  uiClose:        "sfx/ui/ui-station-close.ogg",
  qteHit:         "sfx/qte/qte-hit-perfect.ogg",
  qteMiss:        "sfx/qte/qte-miss.ogg",
  crowdGroan:     "sfx/events/crowd-groan.ogg",
  crowdCheer:     "sfx/events/crowd-cheer.ogg",
  stormOut:       "sfx/events/patron-storm-out.ogg",
  footstepA:      "sfx/footsteps/step-wood-a.ogg",
  footstepB:      "sfx/footsteps/step-wood-b.ogg",
  // AU28: four more takes, each one of the two above moved by under 3 % in
  // pitch, trimmed and EQ'd (tools/derive-steps.mjs, audio/SOURCES.md)
  footstepC:      "sfx/footsteps/step-wood-c.ogg",
  footstepD:      "sfx/footsteps/step-wood-d.ogg",
  footstepE:      "sfx/footsteps/step-wood-e.ogg",
  footstepF:      "sfx/footsteps/step-wood-f.ogg",
  stingerKickoff: "sfx/events/stinger-kickoff.ogg",
  stingerFinal:   "sfx/events/stinger-final-whistle.ogg",
};

const MUSIC = {
  musicDay:   "music/day-bar-band-loop.ogg",
  musicNight: "music/night-tv-bed-loop.ogg",
  musicSwell: "music/q4-swell.ogg",
};
const MUSIC_LOOPS = ["musicDay", "musicNight"];

const LOOPS = {
  barBed: "ambience/bar-bed-crowded-pub-loop.ogg",
  sizzle: "sfx/qte/qte-sizzle-loop.ogg",
  pour:   "sfx/qte/qte-pour-loop.ogg",
};

// The mix (#942). Every sound is played at TRIM[key] times the master volume
// times whatever the call site passes, which is 1 everywhere but the staff's
// cash register. The trims are what level the files against each other: the
// files as vendored sit 22.6 dB apart (the final whistle's loudest 400 ms
// reads -4.0 LUFS and the UI click's -26.6), and an <audio> element can only
// turn a file down. audio/levels.json holds each file's measured loudness,
// test/smoke-mix.mjs multiplies it by gainFor() and fails when a role leaves
// its band, and the README's "The mix" has the table before and after.
// Nobody had listened to these numbers when they were written.
export const MASTER = 0.8;

export const TRIM = {
  // order and ticket cues, the QTE result, the two stingers: 26 LUFS under
  // full scale at the master above, each within 1 dB
  orderDing:      0.28,
  ticketReady:    0.60,
  cashRegister:   0.25,
  qteHit:         0.18,
  qteMiss:        0.56,
  stingerKickoff: 0.85,
  stingerFinal:   0.10,
  // the panels and buttons, 4 dB under the cues
  uiClick:        0.85,
  uiOpen:         0.14,
  uiClose:        0.14,
  // the crowd, each of the three 12 to 13 dB down on what it was. A walkout
  // is 13 seconds long and three can be sounding at once.
  crowdGroan:     0.25,
  // the cheer on a Mules win: added after that cut, never heard, and set
  // level with the groan it stands in for (within 0.1 dB)
  crowdCheer:     0.34,
  stormOut:       0.22,
  // a boot on the boards, TG-37: never heard. Two takes of one step, played
  // by playStep() at most a few a second (walk.js Footfalls), and set well
  // under the crowd since it is the crowd's own feet. The two takes are
  // 7 dB apart as vendored, so B is turned down to A's level, and A keeps
  // 1.9 dB of headroom in case Devon wants them louder.
  footstepA:      0.80,
  footstepB:      0.36,
  // the four derived takes, each within 0.2 dB of the take it came from
  // (audio/derived-steps.json), so each keeps that take's trim: C and D are
  // A's, E and F are B's, nudged by what they measured
  footstepC:      0.81,
  footstepD:      0.81,
  footstepE:      0.36,
  footstepF:      0.36,
  barBed:         0.08,
  // the two QTE loops, level with each other and as they were (0.55)
  sizzle:         0.60,
  pour:           0.60,
};

// The music (AU03). Each file measures -21 LUFS; these put it under the
// game's own cues: at the master volume above, the day loop's programme
// loudness is -37.8 LUFS, the night bed's -42.9 and the swell's -39.4, so the
// order ding (-26.0 at its loudest 400 ms) stays at least 6 dB over any of
// them at their loudest, and over the night bed and the swell together
// (test/smoke-mix.mjs holds that). Nobody has heard these numbers.
export const MUSIC_TRIM = {
  musicDay:   0.18,
  musicNight: 0.10,
  musicSwell: 0.15,
};
export const CROSSFADE_SEC = 3;
export const DUCK_DB = -10;
export const DUCK_SEC = 2.5;
/** The cues the music ducks under. */
export const DUCKED_BY = ["stingerKickoff", "stingerFinal"];

const ctxState = { ctx: null, master: null, bus: null };
let musicWant = null;  // the loop the phase asks for: "musicDay", "musicNight" or null
let musicVoice = null; // { key, src, gain } of the loop playing or loading
const musicStarts = []; // every music source started, in order, for the suites
let ducks = 0;
let masterVol = MASTER;
let muted = false;

const buffers = {};   // key -> Promise<AudioBuffer|null>, started once per key
const loopState = {}; // key -> { vol, playing, src, gain }

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

/** What a key's own gain node is set to: its trim times the call site's number.
 *  The master gain (the slider, or 0 muted) is separate and comes after. */
export function gainFor(key, vol = 1) {
  return clamp01(vol * (TRIM[key] ?? 1));
}

/** The gain the master node holds right now. */
export function masterGain() { return muted ? 0 : masterVol; }

/** Every key that has a file: the OGG, its MP3 sibling and whether it loops. For the measuring tools and the suites. */
export function files() {
  const out = {};
  for (const k in SFX) out[k] = { file: BASE + SFX[k], mp3: BASE + SFX[k].replace(/\.ogg$/, ".mp3"), loop: false };
  for (const k in LOOPS) out[k] = { file: BASE + LOOPS[k], mp3: BASE + LOOPS[k].replace(/\.ogg$/, ".mp3"), loop: true };
  return out;
}

/** The three pieces of music: the OGG, its MP3 sibling and whether it loops. */
export function musicFiles() {
  const out = {};
  for (const k in MUSIC) out[k] = { file: BASE + MUSIC[k], mp3: BASE + MUSIC[k].replace(/\.ogg$/, ".mp3"), loop: MUSIC_LOOPS.includes(k) };
  return out;
}

/** The audio context, built on first need, or null where there is none. */
function context() {
  if (ctxState.ctx) return ctxState.ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  try {
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = masterGain();
    master.connect(ctx.destination);
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(master);
    ctxState.ctx = ctx; ctxState.master = master; ctxState.bus = bus;
  } catch { return null; }
  return ctxState.ctx;
}

/** Call from a user gesture (the start overlay's click): wakes the context. */
export function resume() {
  const ctx = context();
  if (!ctx) return Promise.resolve(false);
  const r = ctx.state === "running" ? null : ctx.resume();
  // the music the phase asked for before there was a context, and the swell
  // decoded now rather than at the fourth quarter
  preloadMusic();
  applyMusic();
  return Promise.resolve(r).then(() => true, () => false);
}

/** "none", or the context's state: suspended until the start click, then running. */
export function contextState() { return ctxState.ctx ? ctxState.ctx.state : "none"; }

function setMasterNode() {
  const m = ctxState.master, ctx = ctxState.ctx;
  if (!m) return;
  try { m.gain.setTargetAtTime(masterGain(), ctx.currentTime, 0.01); } catch { m.gain.value = masterGain(); }
}

async function fetchDecode(ctx, url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + " " + res.status);
  return ctx.decodeAudioData(await res.arrayBuffer());
}

/** The decoded buffer for a key, once. MP3 first, the OGG if that fails. */
function load(key) {
  if (buffers[key]) return buffers[key];
  const f = files()[key] || musicFiles()[key], ctx = context();
  if (!f || !ctx) return (buffers[key] = Promise.resolve(null));
  return (buffers[key] = fetchDecode(ctx, f.mp3).catch(() => fetchDecode(ctx, f.file)).catch(() => null));
}

/** Fire a one-shot sound. vol is a 0-1 multiplier on top of the key's trim and the master volume. */
export function playSfx(key, vol = 1) {
  if (DUCKED_BY.includes(key)) duckMusic();
  if (muted || !SFX[key]) return;
  const ctx = context();
  if (!ctx) return;
  const asked = Date.now();
  load(key).then((buf) => {
    // a cue that arrives late is dropped rather than played out of its moment
    if (!buf || muted || Date.now() - asked > 1500) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = gainFor(key, vol);
    src.connect(gain); gain.connect(ctxState.master);
    src.start();
  });
}

// AU28. Six takes of the one step. Each walker (every patron, every member of
// the staff, and the player) never hears the same take twice running, and the
// choice is made here, with a little generator of its own: the game's seeded
// random numbers (engine.js's rnd) are never drawn from, so a seeded night plays
// the same with the sound on or off.
export const STEP_TAKES = ["footstepA", "footstepB", "footstepC", "footstepD", "footstepE", "footstepF"];

/** The index of the next take: any of `n` but `last` (-1 for the first step
 *  of a walker), with `r` in [0, 1) deciding which. */
export function pickTake(last, r, n = STEP_TAKES.length) {
  if (last < 0 || last >= n) return Math.min(n - 1, Math.floor(r * n));
  const k = Math.min(n - 2, Math.floor(r * (n - 1)));
  return k >= last ? k + 1 : k;
}

// mulberry32 on its own state, seeded once with a constant: no Math.random and
// no draw from the game's generator, and the same walk picks the same takes.
let stepSeed = 0x51ed270b;
function stepRandom() {
  stepSeed = (stepSeed + 0x6d2b79f5) >>> 0;
  let t = stepSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const lastTake = new WeakMap();   // walker object -> the take it last made
let lastPlayerTake = -1;

/** The take a walker should make now, remembered so it is not the next one too.
 *  `who` is the walker's own object (a patron, a staff body), or the string
 *  "player". */
export function nextStepTake(who) {
  const isObj = who !== null && typeof who === "object";
  const last = isObj ? (lastTake.get(who) ?? -1) : lastPlayerTake;
  const i = pickTake(last, stepRandom());
  if (isObj) lastTake.set(who, i); else lastPlayerTake = i;
  return STEP_TAKES[i];
}

/** One footfall. vol is walk.js's number (0-1, falling with distance for the
 *  crowd, PLAYER_STEP_VOL for the player); the mute and the trim are playSfx's. */
export function playStep(vol = 1, who = null) {
  playSfx(nextStepTake(who ?? "player"), vol);
}

/**
 * Fetch and decode one or more keys now, so the first real use is not the
 * first fetch (the storm-out clip once downloaded mid-night, the first time a
 * patron gave up). Call it once, early, after the gesture has made a context.
 */
export function preload(...keys) {
  for (const key of keys) if (SFX[key] || LOOPS[key]) load(key);
}

function startVoice(key, st) {
  const ctx = context();
  const gain = ctx.createGain(), src = ctx.createBufferSource();
  src.buffer = st.buf; src.loop = true;
  gain.gain.value = gainFor(key, st.vol);
  src.connect(gain); gain.connect(ctxState.master);
  src.start();
  st.src = src; st.gain = gain;
}

/** Start a looped bed/QTE loop. Safe to call repeatedly — no-ops if already playing. */
export function startLoop(key, vol = 1) {
  if (!LOOPS[key] || !context()) return;
  const st = loopState[key] || (loopState[key] = { vol, playing: false, src: null, gain: null, buf: null, token: 0 });
  st.vol = vol;
  if (st.gain) st.gain.gain.value = gainFor(key, vol);
  if (st.playing) return;
  st.playing = true;
  const token = ++st.token;
  load(key).then((buf) => {
    if (!buf || !st.playing || st.token !== token) return;
    st.buf = buf;
    startVoice(key, st);
  });
}

/** Stop a loop, optionally fading out over fadeSec instead of cutting hard. */
export function stopLoop(key, fadeSec = 0) {
  const st = loopState[key];
  if (!st || !st.playing) return;
  st.playing = false;
  st.token++;
  const { src, gain } = st;
  st.src = null; st.gain = null;
  if (!src) return;
  const ctx = ctxState.ctx;
  if (fadeSec > 0) {
    gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + fadeSec);
    src.stop(ctx.currentTime + fadeSec + 0.02);
  } else src.stop();
}

export function isLoopPlaying(key) { return !!loopState[key]?.playing; }

/** Global mute toggle — silences future one-shots and live loops alike (the master gain goes to 0). */
export function setMuted(v) {
  muted = !!v;
  setMasterNode();
}
export function isMuted() { return muted; }

export function setMasterVolume(v) {
  masterVol = clamp01(Number.isFinite(+v) ? +v : MASTER);
  setMasterNode();
}
export function getMasterVolume() { return masterVol; }

// ---- the music (AU03) ----

function preloadMusic() { for (const k in MUSIC) load(k); }

/** Ask for the day loop, the night bed, or no music (null). The change is a
 *  3 s crossfade. Before the start click this only records the wish. */
export function setMusic(key) {
  if (key !== null && !MUSIC_LOOPS.includes(key)) return;
  musicWant = key;
  if (ctxState.ctx) applyMusic();
}

/** The loop the game has asked for: "musicDay", "musicNight" or null. */
export function musicNow() { return musicWant; }

/** Every music source started so far, in order: for the suites. */
export function musicHistory() { return musicStarts.slice(); }

/** How many times the music has ducked: for the suites. */
export function duckCount() { return ducks; }

/** The gain on a piece's own node once it has faded in. */
export function musicGainFor(key) { return clamp01(MUSIC_TRIM[key] ?? 0); }

function fadeTo(param, to, at, sec) {
  if (param.cancelScheduledValues) param.cancelScheduledValues(at);
  param.setValueAtTime(param.value, at);
  param.linearRampToValueAtTime(to, at + sec);
}

function applyMusic() {
  const ctx = ctxState.ctx;
  if (!ctx) return;
  if (musicVoice && musicVoice.key === musicWant) return;
  const old = musicVoice;
  musicVoice = null;
  if (old && old.src) {
    fadeTo(old.gain.gain, 0, ctx.currentTime, CROSSFADE_SEC);
    old.src.stop(ctx.currentTime + CROSSFADE_SEC + 0.05);
  }
  if (!musicWant) return;
  const v = { key: musicWant, src: null, gain: null };
  musicVoice = v;
  load(v.key).then((buf) => {
    if (!buf || musicVoice !== v) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf; src.loop = true;
    gain.gain.value = 0;
    fadeTo(gain.gain, musicGainFor(v.key), ctx.currentTime, CROSSFADE_SEC);
    src.connect(gain); gain.connect(ctxState.bus);
    src.start();
    v.src = src; v.gain = gain;
    musicStarts.push(v.key);
  });
}

/** The fourth quarter's swell: once, on the music bus, over whatever loop is playing. */
export function playSwell() {
  const ctx = ctxState.ctx;
  if (!ctx || muted) return;
  const asked = Date.now();
  load("musicSwell").then((buf) => {
    if (!buf || muted || Date.now() - asked > 1500) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = musicGainFor("musicSwell");
    src.connect(gain); gain.connect(ctxState.bus);
    src.start();
    musicStarts.push("musicSwell");
  });
}

/** Take the music bus down DUCK_DB for DUCK_SEC, then back up over half a second. */
export function duckMusic() {
  const ctx = ctxState.ctx, bus = ctxState.bus;
  if (!ctx || !bus) return;
  const now = ctx.currentTime, low = Math.pow(10, DUCK_DB / 20), p = bus.gain;
  if (p.cancelScheduledValues) p.cancelScheduledValues(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(low, now + 0.08);
  p.setValueAtTime(low, now + DUCK_SEC);
  p.linearRampToValueAtTime(1, now + DUCK_SEC + 0.5);
  ducks++;
}
