// render-cues.mjs: every synthesized sound in js/audio.js, rendered offline.
//
//   node Projects/torchbearer/tools/render-cues.mjs <out-dir>
//
// Loads the page's own js/audio.js in headless Chromium (the shared harness),
// hands createSound() an OfflineAudioContext, plays each cue once, and writes
// what came out as a 16-bit mono WAV in <out-dir>. It prints each file's sample
// peak (dBFS) and, through ffmpeg's ebur128, its loudness and true peak, and
// writes levels.json. The band is the audio wishlist's rule 2 for a sound
// effect: peak at or below -3 dBFS, and the cues within 3 dB of each other
// (Torchbearer had no sound before, so they are measured against one another).
// Adapted from Orbital's tools/render-cues.mjs (copied, #17).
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
const PORT = 8199;
const RATE = 44100;
// [name, seconds to render, calls]: a call is ['roll', d20, degree] or ['page']
const JOBS = [
  ['crit', 2.0, [['roll', 12, 3]]],
  ['success', 1.4, [['roll', 12, 2]]],
  ['failure', 1.4, [['roll', 12, 1]]],
  ['fumble', 1.6, [['roll', 5, 0]]],
  ['nat20', 2.4, [['roll', 20, 3]]],
  ['nat1', 1.6, [['roll', 1, 0]]],
  ['page-turn', 0.6, [['page']]],
  // an enemy's turn: three natural 20s asked for at once, spaced by the module
  ['burst-nat20', 4.5, [['roll', 20, 3], ['roll', 20, 3], ['roll', 20, 3]]],
];
const BURST = 'burst-nat20';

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
  await page.goto(`http://127.0.0.1:${PORT}/Projects/torchbearer/js/audio.js`);
  for (const [name, secs, calls] of JOBS) {
    const b64 = await page.evaluate(async ({ secs, calls, RATE }) => {
      const { createSound } = await import('/Projects/torchbearer/js/audio.js');
      const off = new OfflineAudioContext(1, Math.ceil(secs * RATE), RATE);
      const a = createSound({ makeContext: () => off, storage: () => null });
      a.prepare();
      for (const [kind, d20, deg] of calls) { if (kind === 'roll') a.roll(d20, deg); else a.page(); }
      const out = await off.startRendering();
      const d = out.getChannelData(0), bytes = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
      let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    }, { secs, calls, RATE });
    const raw = Buffer.from(b64, 'base64');
    const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    let peak = 0, lastLoud = 0;
    for (let i = 0; i < data.length; i++) { const v = Math.abs(data[i]); if (v > peak) peak = v; if (v > 0.002) lastLoud = i; }
    const db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    const file = path.join(OUT, `${name}.wav`);
    fs.writeFileSync(file, wav(data));
    const e = ebur128(file);
    const sounding = Math.round(lastLoud / RATE * 100) / 100;   // seconds until the last sample over -54 dBFS
    levels[name] = { peakDbfs: Math.round(db * 10) / 10, lufs: e.lufs, truePeakDbfs: e.truePeak, seconds: secs, soundsFor: sounding };
    let flag = '';
    if (!(db > -60)) flag = 'silent';
    else if (db > -3) flag = 'peaks above -3 dBFS';
    else if (lastLoud >= data.length - 2) flag = 'still sounding at the end of the render; lengthen it';
    if (flag) bad++;
    console.log(`${name.padEnd(12)} peak ${db.toFixed(1)} dBFS  ${e.lufs} LUFS  tp ${e.truePeak}  sounds ${sounding}s${flag ? '  FAIL ' + flag : ''}`);
  }
  // the six roll cues and the page turn sit within 3 dB of each other
  const singles = Object.entries(levels).filter(([n]) => n !== BURST).map(([, v]) => v.peakDbfs);
  const spread = Math.round((Math.max(...singles) - Math.min(...singles)) * 10) / 10;
  levels.spreadDb = spread;
  console.log(`spread between the cues' peaks: ${spread} dB`);
  if (!(spread <= 3)) { bad++; console.log('  FAIL the cues are more than 3 dB apart'); }
  fs.writeFileSync(path.join(OUT, 'levels.json'), JSON.stringify(levels, null, 2) + '\n');
  await page.close();
} finally {
  await browser.close().catch(() => {});
  server.close();
}
process.exit(bad ? 1 : 0);
