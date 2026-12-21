// render-cues.mjs: every synthesized sound in js/audio.js, rendered offline.
//
//   node Projects/orbital/tools/render-cues.mjs <out-dir>
//
// Loads the page's own audio.js in headless Chromium (the shared harness),
// hands create() an OfflineAudioContext, plays each cue once, and writes what
// came out as a 16-bit mono WAV in <out-dir>. It prints each file's sample
// peak (dBFS) and, through ffmpeg's ebur128, its integrated loudness (LUFS)
// and true peak, and writes levels.json. The bands are the audio wishlist's
// rule 2: a cue peaks at or below -3 dBFS; the pad, a bed, sits at -20 to -23
// LUFS integrated with a true peak at or below -1 dBTP; the gravity tone's
// peak is its -30 dB (-30.0 +/- 1.5 dBFS here, because a sine and its fifth
// through a lowpass sum a hair above one voice).
// Adapted from Daredevil's tools/render-cues.mjs (copied, #17).
//
// Exits non-zero when anything is silent or outside its band (#13). Not a
// build step; nothing here ships. Needs ffmpeg on PATH for the loudness half.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const OUT = process.argv[2];
if (!OUT || OUT.startsWith('--')) { console.error('usage: render-cues.mjs <out-dir>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

const { serve, launch, prepPage } = await import(pathToFileURL(path.join(ROOT, 'Tools', 'board-check', 'harness.mjs')).href);
const PORT = 8197;
const RATE = 44100;
// [name, seconds to render, kind]
const JOBS = [
  ['launch', 1.0, 'cue'], ['win', 2.2, 'cue'], ['crash', 0.9, 'cue'], ['lost', 2.4, 'cue'], ['tick', 0.15, 'cue'],
  ['tick-fast', 1.0, 'cue'], ['tone', 8.0, 'tone'], ['pad', 60.0, 'pad'], ['flight', 30.0, 'flight'],
];

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++)
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return buf;
}
// RMS (dB) of the 100 to 700 Hz band of a stretch of a file: the band the
// gravity tone and the pad share.
function bandRms(file, start, end) {
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af',
    `atrim=start=${start}:end=${end},highpass=f=100,lowpass=f=700,astats=metadata=1:reset=0`, '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...(r.stderr || '').matchAll(/RMS level dB:\s+(-?[\d.]+)/g)].pop();
  return m ? +m[1] : null;
}
function ebur128(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const tail = (r.stderr || '').split('Summary:').pop();
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(tail), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(tail);
  return { lufs: I ? +I[1] : null, truePeak: P ? +P[1] : null };
}

const server = await serve(PORT);
const browser = await launch();
let bad = 0;
const levels = {};
try {
  const page = await prepPage(browser, `http://127.0.0.1:${PORT}`);
  await page.goto(`http://127.0.0.1:${PORT}/Projects/orbital/js/audio.js`);
  for (const [name, secs, kind] of JOBS) {
    const b64 = await page.evaluate(async ({ name, secs, kind, RATE }) => {
      await import('/Projects/orbital/js/audio.js');
      const S = globalThis.OrbitalSound;
      const off = new OfflineAudioContext(1, Math.ceil(secs * RATE), RATE);
      const a = S.create({ makeContext: () => off });
      a.prepare();
      if (kind === 'pad') a.unlock();
      else if (kind === 'flight') {
        // the pad alone for 12 s, then a steady 220 Hz tone (a probe holding
        // its distance from a well) to the end: the pad's duck under it
        a.unlock();
        off.suspend(12).then(() => { a.setTone(220); off.resume(); });
      }
      else if (kind === 'tone') {
        // a flyby: surface distance 360 down to 0 and back over 6 s, the pitch
        // set every 50 ms the way game.js sets it once a frame
        const step = 0.05;
        for (let t = 0; t <= 6.5; t += step) {
          off.suspend(Math.round(t / step) * step).then(() => {
            const d = t > 6 ? null : 360 * Math.abs(1 - t / 3);
            a.setTone(d == null ? null : S.toneHzFor(d));
            off.resume();
          });
        }
      } else if (name === 'tick-fast') {
        // a hard drag: a tick requested every 10 ms for a second
        for (let t = 0; t < 1; t += 0.01) {
          off.suspend(Math.round(t / 0.01) * 0.01 + 0.0001).then(() => { a.tick(1); off.resume(); });
        }
      } else if (name === 'tick') a.tick(1);
      else a.cue(name);
      const out = await off.startRendering();
      const d = out.getChannelData(0), bytes = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
      let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    }, { name, secs, kind, RATE });
    const raw = Buffer.from(b64, 'base64');
    const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    let peak = 0, ticks = 0;
    for (let i = 0; i < data.length; i++) { const v = Math.abs(data[i]); if (v > peak) peak = v; }
    if (name === 'tick-fast') { // pips counted: a rising edge over 0.05 after 3 ms of quiet
      let quiet = 0;
      for (let i = 0; i < data.length; i++) { if (Math.abs(data[i]) > 0.05) { if (quiet > 0.003 * RATE) ticks++; quiet = 0; } else quiet++; }
    }
    const db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    const file = path.join(OUT, `${name}.wav`);
    fs.writeFileSync(file, wav(data));
    const e = ebur128(file);
    levels[name] = { peakDbfs: Math.round(db * 10) / 10, lufs: e.lufs, truePeakDbfs: e.truePeak, seconds: secs };
    if (name === 'tick-fast') levels[name].pips = ticks;
    let flag = '';
    if (!(db > -60)) flag = 'silent';
    else if (name === 'pad') { if (!(e.lufs <= -20 && e.lufs >= -23) || e.truePeak > -1) flag = 'outside -20..-23 LUFS / -1 dBTP'; }
    else if (name === 'tone') { if (db > -28.5 || db < -31.5) flag = 'not -30 dB'; }
    else if (db > -3) flag = 'peaks above -3 dBFS';
    if (name === 'tick-fast' && !(ticks <= 17 && ticks >= 8)) flag = `${ticks} pips in 1 s, want 8..17 (cap 16 a second)`;
    if (flag) bad++;
    console.log(`${name.padEnd(10)} peak ${db.toFixed(1)} dBFS  ${e.lufs} LUFS  tp ${e.truePeak}${name === 'tick-fast' ? '  pips ' + ticks : ''}${flag ? '  FAIL ' + flag : ''}`);
  }
  // the tone against the pad in their shared band, in flight
  const f = path.join(OUT, 'flight.wav');
  const padAlone = bandRms(f, 8, 12), mix = bandRms(f, 18, 30);
  const toneBand = bandRms(path.join(OUT, 'tone.wav'), 0.3, 6.2);
  const dur = Math.pow(10, mix / 10) - Math.pow(10, toneBand / 10);   // pad + tone power, less the tone's
  const padDucked = 10 * Math.log10(Math.max(dur, 1e-12));
  levels.band100to700 = { padRmsDb: padAlone, padDuckedRmsDb: Math.round(padDucked * 10) / 10, toneRmsDb: toneBand,
    toneOverPadInFlightDb: Math.round((toneBand - padDucked) * 10) / 10, mixInFlightRmsDb: mix };
  console.log('band 100-700 Hz RMS: pad', padAlone, 'dB, pad ducked in flight', levels.band100to700.padDuckedRmsDb,
    'dB, tone', toneBand, 'dB, tone minus pad in flight', levels.band100to700.toneOverPadInFlightDb, 'dB');
  if (!(levels.band100to700.toneOverPadInFlightDb >= -8)) { bad++; console.log('  FAIL the tone is more than 8 dB under the pad in its band'); }
  fs.writeFileSync(path.join(OUT, 'levels.json'), JSON.stringify(levels, null, 2) + '\n');
  await page.close();
} finally {
  await browser.close().catch(() => {});
  server.close();
}
process.exit(bad ? 1 : 0);
