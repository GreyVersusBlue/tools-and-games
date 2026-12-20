// render-cues.mjs: every synthesized cue in js/sound.js, rendered offline.
//
//   node Projects/corner-and-kettle/tools/render-cues.mjs <out-dir> [--old <sound.js>]
//
// Opens the page's own sound.js in headless Chromium (the shared harness),
// hands createSound() an OfflineAudioContext, calls each cue once and writes
// what came out as a 16-bit WAV in <out-dir>, then prints each cue's sample
// peak in dBFS. `--old` renders an older copy of sound.js the same way (its
// window.AudioContext is swapped for the offline one), so a level can be
// compared with what the cue was before. Audio wishlist rule 2: an SFX peaks
// at or below -3 dBFS and within 3 dB of the game's other cues.
//
// Exits non-zero when a cue renders silent or peaks above -3 dBFS (#13).
// Not a build step; nothing here ships.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const OUT = process.argv[2];
if (!OUT || OUT.startsWith('--')) { console.error('usage: render-cues.mjs <out-dir> [--old <sound.js>]'); process.exit(2); }
const oldIdx = process.argv.indexOf('--old');
const OLD = oldIdx > 0 ? fs.readFileSync(process.argv[oldIdx + 1], 'utf8') : null;
fs.mkdirSync(OUT, { recursive: true });

const { serve, launch, prepPage } = await import(pathToFileURL(path.join(ROOT, 'Tools', 'board-check', 'harness.mjs')).href);
const PORT = 8194;
const RATE = 44100;
// [cue, argument, seconds to render]
const JOBS = [
  ['shot', undefined, 0.5], ['steam', undefined, 1.6], ['blend', undefined, 1.9],
  ['serve', true, 0.6], ['serve', false, 0.6],
  ['doorBell', undefined, 1.2], ['coin', undefined, 0.6], ['dayEnd', undefined, 2.2],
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
try {
  const page = await prepPage(browser, `http://127.0.0.1:${PORT}`);
  await page.goto(`http://127.0.0.1:${PORT}/Projects/corner-and-kettle/test/README.md`);
  const sets = [['new', null]];
  if (OLD) sets.push(['old', OLD]);
  for (const [tag, src] of sets) {
    for (const [cue, arg, secs] of JOBS) {
      const data = await page.evaluate(async ({ cue, arg, secs, src, RATE }) => {
        const off = new OfflineAudioContext(1, Math.ceil(secs * RATE), RATE);
        let player;
        if (src) {
          const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
          const mod = await import(url);
          window.AudioContext = function () { return off; };
          player = mod.createSound(() => false);
        } else {
          const mod = await import('/Projects/corner-and-kettle/js/sound.js');
          player = mod.createSound(() => false, { makeContext: () => off, unlocked: true });
        }
        if (typeof player[cue] !== 'function') return null;
        player[cue](arg);
        const out = await off.startRendering();
        return Array.from(out.getChannelData(0));
      }, { cue, arg, secs, src, RATE });
      const name = `${tag}-${cue}${arg === undefined ? '' : arg ? '-happy' : '-unhappy'}`;
      if (!data) { console.log(`${name.padEnd(22)} (no such cue)`); continue; }
      const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
      fs.writeFileSync(path.join(OUT, `${name}.wav`), wav(data));
      const flag = tag === 'new' && (!(db > -60) || db > -3) ? '  FAIL' : '';
      if (flag) bad++;
      console.log(`${name.padEnd(22)} peak ${db.toFixed(1)} dBFS${flag}`);
    }
  }
  await page.close();
} finally {
  await browser.close().catch(() => {});
  server.close();
}
process.exit(bad ? 1 : 0);
