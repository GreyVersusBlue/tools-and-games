// render-cues.mjs: every synthesized sound in js/audio.js, rendered offline.
//
//   node Projects/daredevil/tools/render-cues.mjs <out-dir>
//
// Opens the page's own audio.js in headless Chromium (the shared harness),
// hands createAudio() an OfflineAudioContext, plays each cue once and writes
// what came out as a 16-bit mono WAV in <out-dir>, then prints each one's
// sample peak in dBFS. `ride` is a whole run: the engine from standstill to
// flat out over 3 s (run() called every 50 ms of the render through
// OfflineAudioContext.suspend), 1.2 s in the air with the wind opening, and a
// clean landing. Audio wishlist rule 2: an SFX peaks at or below -3 dBFS.
// Adapted from Corner & Kettle's tools/render-cues.mjs (copied, #17).
//
// Exits non-zero when a cue renders silent or peaks above -3 dBFS (#13).
// Not a build step; nothing here ships.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const OUT = process.argv[2];
if (!OUT || OUT.startsWith('--')) { console.error('usage: render-cues.mjs <out-dir>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

const { serve, launch, prepPage } = await import(pathToFileURL(path.join(ROOT, 'Tools', 'board-check', 'harness.mjs')).href);
const PORT = 8196;
const RATE = 44100;
// [name, seconds to render]
const JOBS = [
  ['land', 0.6], ['land-rough', 0.7], ['crash', 0.9], ['click', 0.2],
  ['sting-perfect', 2.0], ['sting-messy', 2.0], ['sting-clipped', 2.0], ['sting-crash', 2.0],
  ['ride', 5.0],
];

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  return buf;
}

const server = await serve(PORT);
const browser = await launch();
let bad = 0;
const peaks = {};
try {
  const page = await prepPage(browser, `http://127.0.0.1:${PORT}`);
  await page.goto(`http://127.0.0.1:${PORT}/Projects/daredevil/README.md`);
  for (const [name, secs] of JOBS) {
    const data = await page.evaluate(async ({ name, secs, RATE }) => {
      const off = new OfflineAudioContext(1, Math.ceil(secs * RATE), RATE);
      const mod = await import('/Projects/daredevil/js/audio.js');
      const a = mod.createAudio({ makeContext: () => off, storage: null, unlocked: true });
      if (name === 'ride') {
        const step = 0.05, vmax = 600;
        for (let t = 0; t < 4.6; t += step) {
          off.suspend(Math.round(t / step) * step).then(() => {
            if (t < 3) a.run({ phase: 'approach', speed: vmax * t / 3, vmax });
            else if (t < 4.2) a.run({ phase: 'air', speed: vmax, vmax, airT: t - 3 });
            else if (t < 4.25) { a.land(false); a.run({ phase: 'runout', speed: vmax * 0.85, vmax }); }
            else a.runStop();
            off.resume();
          });
        }
      } else if (name.startsWith('sting-')) a.sting(name.slice(6));
      else if (name === 'land-rough') a.land(true);
      else a[name]();
      const out = await off.startRendering();
      return Array.from(out.getChannelData(0));
    }, { name, secs, RATE });
    const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    peaks[name] = Math.round(db * 10) / 10;
    fs.writeFileSync(path.join(OUT, `${name}.wav`), wav(data));
    const flag = !(db > -60) || db > -3 ? '  FAIL' : '';
    if (flag) bad++;
    console.log(`${name.padEnd(16)} peak ${db.toFixed(1)} dBFS${flag}`);
  }
  fs.writeFileSync(path.join(OUT, 'peaks.json'), JSON.stringify(peaks, null, 2) + '\n');
  await page.close();
} finally {
  await browser.close().catch(() => {});
  server.close();
}
process.exit(bad ? 1 : 0);
