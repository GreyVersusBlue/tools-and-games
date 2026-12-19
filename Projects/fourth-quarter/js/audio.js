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
// NOT WIRED (no source file yet, left as TODO so gaps don't get lost):
//   - music (audio/music/ is empty — Phase 1 item, later sprint)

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
  stingerKickoff: "sfx/events/stinger-kickoff.ogg",
  stingerFinal:   "sfx/events/stinger-final-whistle.ogg",
};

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
  barBed:         0.08,
  // the two QTE loops, level with each other and as they were (0.55)
  sizzle:         0.60,
  pour:           0.60,
};

const ctxState = { ctx: null, master: null };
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
    ctxState.ctx = ctx; ctxState.master = master;
  } catch { return null; }
  return ctxState.ctx;
}

/** Call from a user gesture (the start overlay's click): wakes the context. */
export function resume() {
  const ctx = context();
  if (!ctx) return Promise.resolve(false);
  const r = ctx.state === "running" ? null : ctx.resume();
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
  const f = files()[key], ctx = context();
  if (!f || !ctx) return (buffers[key] = Promise.resolve(null));
  return (buffers[key] = fetchDecode(ctx, f.mp3).catch(() => fetchDecode(ctx, f.file)).catch(() => null));
}

/** Fire a one-shot sound. vol is a 0-1 multiplier on top of the key's trim and the master volume. */
export function playSfx(key, vol = 1) {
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

let stepFlip = false;
/** One footfall: the two takes alternate. vol is walk.js Footfalls's number
 *  (0-1, falling with distance); the mute and the trim are playSfx's. */
export function playStep(vol = 1) {
  stepFlip = !stepFlip;
  playSfx(stepFlip ? "footstepA" : "footstepB", vol);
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
