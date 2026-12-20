import { CFG } from './config.js';

// The period bell. School Generator's `ring` model (Projects/school-generator/
// js/sound.js BELL_PARTIALS, copied here and not imported: a project never
// reaches into another, root HISTORY.md D4 / #1098): a struck bell is seven
// partials that are not harmonics, hum an octave under the prime, the minor
// third on top of it, the higher ones dying first. The old bell here was two
// square waves at 880 and 1180 Hz, which is a buzzer.
//
// It is rendered, not played from oscillators. A function from a sample rate
// to samples means the suite can render the very bell the game plays and look
// at its spectrum without a browser (the spec's "no partial above 6 kHz louder
// than -30 dB" is a check on these samples), and the 5 kHz lowpass is applied
// to those samples, so it is in the bell and not in the room's wiring.
export const BELL_PARTIALS = [
  { ratio: 0.5,  gain: 0.55, decay: 4.6 },   // hum
  { ratio: 1.0,  gain: 1.00, decay: 3.2 },   // prime
  { ratio: 1.2,  gain: 0.72, decay: 2.4 },   // tierce
  { ratio: 1.5,  gain: 0.52, decay: 1.8 },   // quint
  { ratio: 2.0,  gain: 0.58, decay: 1.3 },   // nominal
  { ratio: 2.5,  gain: 0.28, decay: 0.8 },   // deciem
  { ratio: 3.0,  gain: 0.20, decay: 0.55 }   // undecime
];

// RBJ biquads, transposed direct form II. Q 0.7071 for the lowpass is the
// Butterworth shape a BiquadFilterNode would have given it at default Q.
function biquad(type, hz, q, sr) {
  const w = 2 * Math.PI * hz / sr, cw = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; }                       // bandpass, 0 dB peak
  const a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}
function run(c, x) {
  let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = c.b0 * v + z1;
    z1 = c.b1 * v - c.a1 * y + z2;
    z2 = c.b2 * v - c.a2 * y;
    x[i] = y;
  }
}

// Mono samples at `sampleRate`, peak scaled to CFG.audio.bell.peak. Same bell
// every time: the hammer's noise comes from a fixed-seed LCG, not Math.random.
export function renderBell(sampleRate = 44100, opts = {}) {
  const B = CFG.audio.bell;
  const hz = opts.hz ?? B.hz, rings = opts.rings ?? B.rings, gap = opts.gap ?? B.gapSeconds;
  const lowpassHz = opts.lowpassHz ?? B.lowpassHz;
  const tail = Math.max(...BELL_PARTIALS.map(p => p.decay)) + 0.1;
  const x = new Float32Array(Math.ceil(((rings - 1) * gap + tail) * sampleRate));
  let seed = 0x1badf00d;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };

  for (let n = 0; n < rings; n++) {
    const t0 = n * gap;
    const i0 = Math.round(t0 * sampleRate);
    // The hammer, before the bell it is hitting: a 50 ms band of noise at three
    // times the prime.
    const hamLen = Math.round(0.4 * sampleRate);
    const ham = new Float32Array(hamLen);
    for (let i = 0; i < hamLen; i++) ham[i] = rnd();
    run(biquad('bandpass', hz * 3, 1.4, sampleRate), ham);
    for (let i = 0; i < hamLen && i0 + i < x.length; i++) {
      x[i0 + i] += 0.5 * ham[i] * Math.exp(-6.9 * i / (0.05 * sampleRate));
    }
    for (const p of BELL_PARTIALS) {
      // The last strike rings out; the first two are cut short by the next hammer.
      const decay = p.decay * (n === rings - 1 ? 1 : 0.75);
      const f = hz * p.ratio, a = p.gain * 0.34;
      const len = Math.min(x.length - i0, Math.round((decay + 0.08) * sampleRate));
      // 6 ms attack, then the exponential fall to -64 dB over `decay` seconds.
      const k = Math.log(0.0006) / decay;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const env = t < 0.006 ? t / 0.006 : Math.exp(k * (t - 0.006));
        x[i0 + i] += a * env * Math.sin(2 * Math.PI * f * t);
      }
    }
  }

  run(biquad('lowpass', lowpassHz, Math.SQRT1_2, sampleRate), x);
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const g = peak > 0 ? B.peak / peak : 0;
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
