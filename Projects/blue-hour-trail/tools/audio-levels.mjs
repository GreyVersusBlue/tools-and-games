// node tools/audio-levels.mjs [--out dir]
//
// Blue Hour Trail's levels, measured offline (AU24, ranked rule 2). Each cue is
// rendered through an OfflineAudioContext in the board-check browser, through
// the real master gain (0.9) and the open fog filter, with the beds turned off
// so only the cue is in the file. The game's existing cues are measured the same
// way (they draw Math.random: the loudest of six seeds is kept). Bands:
//   - the ending's cello note: peak <= -3 dBFS, inside the span of the existing
//     event cues' peaks widened by 3 dB, and within 3 dB of the horn phrase it
//     sits beside (the music's own existing level);
//   - the drone, with and without the ending, is reported (LUFS, peak) at a
//     full slider; and the whole ending excerpt (arrival, the third rising, the
//     note) is written for the outbox. A half slider is checked to be exactly
//     12 dB down (0.25 as a gain is -12.04 dB).
// A tool for a person to run, not a CI job: it starts a browser and binds a
// port, so it runs under the suites lock. Exits non-zero when a band breaks.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve, launch, prepPage } from '../../../Tools/board-check/harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out') || path.join(os.homedir(), '.cache', 'selector-scratch', 'blue-hour-levels');
const SR = 44100;
const PEAK_MAX = -3, BAND = 3;
const SEEDS = [1, 2, 3, 4, 5, 6];

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const page = await prepPage(browser, BASE, { width: 400, height: 300, dsf: 1 });
await page.goto(`${BASE}/Projects/blue-hour-trail/README.md`, { waitUntil: 'load' });

// mode: 'cue' (one call), 'ending' (the excerpt: drone running, arrival at 3 s), 'drone' (the drone alone, no ending)
async function render({ mode, cue, seed, seconds, level }) {
  const info = await page.evaluate(async ({ mode, cue, seed, seconds, level, SR }) => {
    const mod = await import('/Projects/blue-hour-trail/js/audio.js');
    let s = seed;
    const realRandom = Math.random;
    Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    try {
      const oc = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
      let now = 0;
      Object.defineProperty(oc, 'currentTime', { get: () => now });
      Object.defineProperty(oc, 'state', { get: () => 'running' });
      const sc = new mod.Soundscape();
      sc.setMusicLevel(level ?? 100);
      sc.init(oc);
      const dummy = { gain: { value: 0, setTargetAtTime() {}, setValueAtTime() {} } };
      for (const k of ['_windGain', '_canopyGain', '_creekGain', '_fallGain']) { sc[k].gain.value = 0; sc[k] = dummy; }   // the beds out: silent at the node, and update() cannot raise them
      sc._musicBus.gain.cancelScheduledValues?.(0);
      sc._musicBus.gain.value = 1;                                   // past the 35 s fade-in
      const state = { moving: false, surface: 'dirt', fogT: 0.3, altT: 0.9, creekDist: 999, waterfallDist: 999, birdsSilent: false, windStill: false, watched: true, lamp: false };
      const times = {};
      if (mode === 'cue') {
        ({
          footstep: () => sc._footstep('dirt'), woodpecker: () => sc.bird('woodpecker'), birdCall: () => sc._birdCall(),
          chime: () => sc.chime(), lowSting: () => sc.lowSting(), owl: () => sc.owlHoot(), elk: () => sc.elkBugle(),
          wolf: () => sc.wolfHowl(), crow: () => sc.crowCaw(), deerThump: () => sc.deerThump(), rustle: () => sc.rustle(1),
          branchSnap: () => sc.branchSnap(), stoneFall: () => sc.stoneFall({ from: 0, to: 1 }), phantomSteps: () => sc.phantomSteps(3),
          radio: () => sc.radioSquelch({}), horn: () => sc._motif(0.9), cello: () => sc._cello(),
        })[cue]();
      } else {
        const dt = 1 / 30;
        const real = sc._cello.bind(sc);
        sc._cello = () => { times.cello = now; real(); };
        for (; now < seconds - 0.001; now += dt) {
          if (mode === 'ending' && times.arrive === undefined && now >= 3) { times.arrive = now; sc.arriveLookout(); }
          sc.update(dt, state);
          if (now === 0) { sc._motifTimer = 1e9; sc._birdTimer = 1e9; }   // no phrase and no birds in the excerpt: the drone and the note are what is measured
        }
      }
      const buf = await oc.startRendering();
      const ch = [buf.getChannelData(0), buf.getChannelData(1)];
      window.__pcm = ch.map(d => { const o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) o[i] = Math.round(Math.max(-1, Math.min(1, d[i])) * 32767); return o; });
      return { n: buf.length, times };
    } finally { Math.random = realRandom; }
  }, { mode, cue, seed, seconds, level, SR });
  const chans = [];
  for (let c = 0; c < 2; c++) {
    const parts = [];
    for (let at = 0; at < info.n; at += 2_000_000) {
      const b64 = await page.evaluate((c, at) => { const a = window.__pcm[c].subarray(at, at + 2_000_000); let s = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }, c, at);
      parts.push(Buffer.from(b64, 'base64'));
    }
    chans.push(new Int16Array(Buffer.concat(parts).buffer.slice(0)));
  }
  return { ch: chans, times: info.times };
}

function wavFile(file, ch) {
  const n = ch[0].length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(ch[0][i], 44 + i * 4); b.writeInt16LE(ch[1][i], 46 + i * 4); }
  fs.writeFileSync(file, b);
}
const peakDb = (ch, from = 0, to = Infinity) => { let m = 0; for (const d of ch) for (let i = from; i < Math.min(d.length, to); i++) m = Math.max(m, Math.abs(d[i])); return 20 * Math.log10((m || 1) / 32767); };
function lufs(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const t = r.stderr || '';
  const I = t.match(/Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/), P = t.match(/True peak:\s*\n\s*Peak:\s*(-?[\d.]+) dBFS/);
  return { I: I ? +I[1] : NaN, tp: P ? +P[1] : NaN };
}

fs.mkdirSync(OUT, { recursive: true });
const rows = {};
async function cue(name, seconds) {
  let worst = -Infinity, keep = null;
  for (const seed of SEEDS) {
    const { ch } = await render({ mode: 'cue', cue: name, seed, seconds });
    const p = peakDb(ch);
    if (p > worst) { worst = p; keep = ch; }
  }
  rows[name] = worst;
  wavFile(path.join(OUT, name + '.wav'), keep);
  console.log(`  ${name.padEnd(14)} peak ${worst.toFixed(1).padStart(6)} dBFS`);
}

console.log('\nthe game\'s existing cues (loudest of 6 seeds)');
const EVENT = ['footstep', 'woodpecker', 'birdCall', 'chime', 'lowSting', 'owl', 'elk', 'wolf', 'crow', 'deerThump', 'rustle', 'branchSnap', 'stoneFall', 'phantomSteps', 'radio'];
for (const c of EVENT) await cue(c, 6);
console.log('\nthe horn phrase (existing music) and the new note');
await cue('horn', 16);
await cue('cello', 9);

console.log('\nthe ending excerpt and the drone, full slider (fog .3, summit, being watched)');
const drone = await render({ mode: 'drone', seed: 1, seconds: 20 });
wavFile(path.join(OUT, 'drone-only.wav'), drone.ch);
const dl = lufs(path.join(OUT, 'drone-only.wav'));
const end = await render({ mode: 'ending', seed: 1, seconds: 18 });
wavFile(path.join(OUT, 'ending-excerpt.wav'), end.ch);
const el = lufs(path.join(OUT, 'ending-excerpt.wav'));
console.log(`  arrival at ${end.times.arrive.toFixed(1)} s, the note at ${end.times.cello.toFixed(1)} s`);
console.log(`  drone only      ${dl.I.toFixed(1)} LUFS, true peak ${dl.tp.toFixed(1)} dBTP, sample peak ${peakDb(drone.ch).toFixed(1)} dBFS`);
console.log(`  ending excerpt  ${el.I.toFixed(1)} LUFS, true peak ${el.tp.toFixed(1)} dBTP, sample peak ${peakDb(end.ch).toFixed(1)} dBFS`);
const half = await render({ mode: 'drone', seed: 1, seconds: 20, level: 50 });
const halfDelta = peakDb(half.ch) - peakDb(drone.ch);
console.log(`  half slider     sample peak ${halfDelta.toFixed(2)} dB against full`);
await browser.close();
server.close();

let bad = 0;
const check = (cond, what) => { if (!cond) bad++; console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}`); };
const evP = EVENT.map(k => rows[k]);
const lo = Math.min(...evP) - BAND, hi = Math.max(...evP) + BAND;
console.log(`\nbands: peak <= ${PEAK_MAX} dBFS and in ${lo.toFixed(1)} to ${hi.toFixed(1)} (event cues ${Math.min(...evP).toFixed(1)} to ${Math.max(...evP).toFixed(1)}, +-${BAND} dB), and within ${BAND} dB of the horn phrase (${rows.horn.toFixed(1)})`);
check(rows.cello <= PEAK_MAX && rows.cello >= lo && rows.cello <= hi, `cello ${rows.cello.toFixed(1)} dBFS`);
check(Math.abs(rows.cello - rows.horn) <= BAND, `cello is ${(rows.cello - rows.horn).toFixed(1)} dB from the horn phrase`);
check(peakDb(end.ch) <= PEAK_MAX, `the whole ending excerpt peaks at ${peakDb(end.ch).toFixed(1)} dBFS`);
check(Math.abs(halfDelta + 12.04) < 0.5, `a half slider is ${halfDelta.toFixed(2)} dB (0.25 as a gain is -12.04)`);
console.log(`\nWAVs in ${OUT}`);
process.exit(bad ? 1 : 0);
