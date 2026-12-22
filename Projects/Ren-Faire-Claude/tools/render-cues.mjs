// render-cues.mjs: every synthesized sound in js/audio.js, rendered offline.
//
//   node tools/render-cues.mjs <out-dir>
//
// Opens the page's own js/audio.js in headless Chromium (the site's shared
// harness, Tools/board-check/harness.mjs), hands createAudio() an
// OfflineAudioContext, plays each cue once and writes what came out as a
// 16-bit mono WAV in <out-dir>. Then it measures each one:
//   horn, coin, hammer   sample peak, at or below -3 dBFS (audio wishlist
//                        rule 2: an SFX)
//   crowd-full           a 10 s day report at a full gate, the bed stopped at
//   crowd-thin           9 s; ffmpeg's ebur128 integrated loudness. The full
//                        gate is the bed's loudest, and is held to the music
//                        bed band, -23 to -20 LUFS (rule 2); the thin gate
//                        must come out quieter than the full one.
// Writes <out-dir>/levels.json. Adapted from Daredevil's
// tools/render-cues.mjs (copied, #17).
//
// Exits non-zero when a cue renders silent or misses its band (#13).
// Not a build step; nothing here ships.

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
// [name, seconds to render]
const JOBS = [['horn', 2.4], ['coin', 0.6], ['hammer', 0.6], ['crowd-full', 10], ['crowd-thin', 10]];

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  return buf;
}

function lufs(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-hide_banner', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const tail = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  const m = tail.match(/I:\s+(-?[\d.]+) LUFS/);
  return m ? Number(m[1]) : NaN;
}

const server = await serve(PORT);
const browser = await launch();
let bad = 0;
const levels = {};
try {
  const page = await prepPage(browser, `http://127.0.0.1:${PORT}`);
  await page.goto(`http://127.0.0.1:${PORT}/Projects/Ren-Faire-Claude/README.md`);
  for (const [name, secs] of JOBS) {
    const data = await page.evaluate(async ({ name, secs, RATE }) => {
      const off = new OfflineAudioContext(1, Math.ceil(secs * RATE), RATE);
      const mod = await import('/Projects/Ren-Faire-Claude/js/audio.js');
      const a = mod.createAudio({ makeContext: () => off, storage: null, unlocked: true, fetchArrayBuffer: () => new Promise(() => {}) });
      if (name.startsWith('crowd-')) {
        a.setScreen('report', { fill: name === 'crowd-full' ? 1 : 0.3 });
        off.suspend(9).then(() => { a.setScreen('other'); off.resume(); });
      } else a[name]();
      const out = await off.startRendering();
      return Array.from(out.getChannelData(0));
    }, { name, secs, RATE });
    const file = path.join(OUT, `${name}.wav`);
    fs.writeFileSync(file, wav(data));
    const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    const row = { peak_dbfs: Math.round(db * 10) / 10 };
    let flag = !(db > -60) || db > -3;
    if (name.startsWith('crowd-')) {
      row.lufs = lufs(file);
      row.tail_silent = data.slice(Math.ceil(9.9 * RATE)).every(v => v === 0);
      if (name === 'crowd-full') flag = flag || !(row.lufs >= -23 && row.lufs <= -20);
      flag = flag || !row.tail_silent;
    }
    levels[name] = row;
    if (flag) bad++;
    console.log(`${name.padEnd(11)} peak ${db.toFixed(1)} dBFS${row.lufs !== undefined ? `  ${row.lufs} LUFS  silent after stop: ${row.tail_silent}` : ''}${flag ? '  FAIL' : ''}`);
  }
  if (levels['crowd-thin'] && levels['crowd-full'] && !(levels['crowd-thin'].lufs < levels['crowd-full'].lufs)) {
    bad++; console.log('crowd-thin is not quieter than crowd-full  FAIL');
  }
  fs.writeFileSync(path.join(OUT, 'levels.json'), JSON.stringify(levels, null, 2) + '\n');
  await page.close();
} finally {
  await browser.close().catch(() => {});
  server.close();
}
process.exit(bad ? 1 : 0);
