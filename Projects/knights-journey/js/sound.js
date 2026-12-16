// sound.js — every sound in the game is made in the browser with the Web Audio
// API, so there are no audio files to license or download. Off by default;
// nothing here makes a noise until the player turns sound on.

let ctx = null;
let enabled = false;
let beatTimer = 0;
let beatRate = 1; // beats per second

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

// a short low thump: a sine dropping in pitch with a fast decay
function thump(at, { freq = 70, gain = 0.5, len = 0.18 } = {}) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(freq * 1.6, at);
  o.frequency.exponentialRampToValueAtTime(freq, at + len * 0.6);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}

// a burst of filtered noise: the wax seal pressing down, or a candle going out
function hiss(at, { len = 0.12, gain = 0.25, freq = 900, q = 0.7 } = {}) {
  const a = audio();
  if (!a) return;
  const frames = Math.floor(a.sampleRate * len);
  const buf = a.createBuffer(1, frames, a.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < frames; i++) {
    seed = (seed * 16807) % 2147483647; // fixed-seed noise, same every time
    data[i] = ((seed / 2147483647) * 2 - 1) * (1 - i / frames);
  }
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

export const sound = {
  get on() { return enabled; },
  set(on) {
    enabled = on;
    if (on) audio();
    else this.stopHeart();
  },
  seal() {
    if (!enabled || !audio()) return;
    const t = ctx.currentTime;
    hiss(t, { len: 0.09, gain: 0.35, freq: 600 });
    thump(t + 0.02, { freq: 90, gain: 0.35, len: 0.14 });
  },
  candleOut() {
    if (!enabled || !audio()) return;
    hiss(ctx.currentTime, { len: 0.5, gain: 0.18, freq: 2200, q: 0.4 });
  },
  // lub-dub, repeating; call setHeartRate to speed it up as tension rises
  startHeart(rate = 1.1) {
    if (!enabled || !audio()) return;
    beatRate = rate;
    this.stopHeart();
    const beat = () => {
      if (!enabled) return;
      const t = ctx.currentTime;
      thump(t, { freq: 58, gain: 0.32, len: 0.16 });
      thump(t + 0.22, { freq: 52, gain: 0.22, len: 0.16 });
      beatTimer = setTimeout(beat, 1000 / beatRate);
    };
    beat();
  },
  setHeartRate(rate) { beatRate = rate; },
  stopHeart() { clearTimeout(beatTimer); beatTimer = 0; },
};
