// music.js: plays the rendered cues in ../music, one at a time, with a
// crossfade. Loop files carry a quarter second of themselves at each end, so
// the loop points below join cleanly whatever delay an mp3 decoder adds.
import { CUES } from "./cues.js";
const PAD = 0.25, FADE = 1.2, LEVEL = 0.55;
let ctx = null, on = true, want = null, playing = null;
const cache = new Map();

async function load(cue) {
  if (!cache.has(cue)) {
    cache.set(cue, fetch(new URL(`../music/${cue}.mp3`, import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)));
    // A decoded cue is about 30 MB, so keep only the two most recent.
    for (const k of [...cache.keys()].slice(0, -2)) cache.delete(k);
  }
  return cache.get(cue);
}
function stop() {
  if (!playing) return;
  const { src, gain } = playing, t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + FADE);
  src.stop(t + FADE + 0.05); playing = null;
}
async function update() {
  if (!ctx) return;
  if (!on || !want) { stop(); return; }
  if (playing?.cue === want) return;
  const cue = want; let buf;
  try { buf = await load(cue); } catch { cache.delete(cue); return; }
  if (cue !== want || !on || playing?.cue === cue) return;
  stop();
  const src = ctx.createBufferSource(), gain = ctx.createGain(), [len, loops] = CUES[cue];
  src.buffer = buf;
  if (loops) { src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + len; }
  gain.gain.setValueAtTime(0, ctx.currentTime); gain.gain.linearRampToValueAtTime(LEVEL, ctx.currentTime + FADE);
  src.connect(gain).connect(ctx.destination); src.start(0, loops ? PAD : 0);
  playing = { cue, src, gain };
}
export const music = {
  unlock() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); update(); } if (ctx.state === "suspended") ctx.resume(); },
  pause(away) { if (ctx) away ? ctx.suspend() : ctx.resume(); },
  play(cue) { if (cue && !CUES[cue]) throw new Error("no cue " + cue); want = cue; update(); },
  setEnabled(v) { on = v; update(); },
  // Four rising celesta-ish notes when something is found.
  chime() {
    if (!ctx || !on) return;
    [784, 988, 1175, 1568].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.09;
      o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.7);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.75);
    });
  },
  get state() { return { on, want, playing: playing?.cue ?? null }; },
};
