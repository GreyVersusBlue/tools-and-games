// render-cues.mjs: every synthesized sound in js/sound.js, rendered offline (AU12).
//
//   node Projects/absalom-inheritance/tools/render-cues.mjs <out-dir>
//
// Loads the page's own js/sound.js in headless Chromium (the shared harness),
// hands createSound() an OfflineAudioContext, plays each cue once, and writes
// what came out as a 16-bit mono WAV in <out-dir>. It prints each file's sample
// peak (dBFS) and, through ffmpeg's ebur128, its loudness and true peak, and
// writes levels.json. The band is the audio wishlist's rule 2 for a sound
// effect: peak at or below -3 dBFS, and the cues within 3 dB of each other
// (the game had no sound before, so they are measured against one another).
// Adapted from Torchbearer's tools/render-cues.mjs (copied, #17).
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
const PORT = 8198;
const RATE = 44100;
// [name, seconds to render, the cue id to play, the event it is played for]
const JOBS = [
  ['crit', 1.2, 'crit'], ['hit', 0.6, 'hit'], ['miss', 0.7, 'miss'], ['fumble', 1.0, 'fumble'],
  ['chime', 1.5, 'chime'], ['step', 1.4, 'step', { type: 'moved', path: [1, 2, 3, 4, 5] }],
  ['spell', 1.0, 'spell'], ['cond-on', 0.8, 'cond-on'], ['cond-off', 0.8, 'cond-off'],
  ['death', 1.2, 'death'], ['woke', 1.0, 'woke'], ['combat-start', 1.2, 'combat-start'],
  ['combat-end', 1.4, 'combat-end'], ['area', 0.8, 'area'], ['gate', 1.6, 'gate'],
  ['page', 0.6, 'page'], ['victory', 2.4, 'victory'], ['defeat', 2.4, 'defeat'],
];
// A busy turn: a hit, a spell and a chime asked for at the same instant. Not in
// the band check (three cues at once is a sum, not a cue); reported so the
// worst realistic stack is known.
const STACKS = [['stack-hit-spell-chime', 1.6, ['hit', 'spell', 'chime']]];
const STACK = new Set(STACKS.map(s => s[0]));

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
  await page.goto(`http://127.0.0.1:${PORT}/Projects/absalom-inheritance/js/sound.js`);
  const ALL = [...JOBS.map(([n, s, id, ev]) => [n, s, [[id, ev]]]), ...STACKS.map(([n, s, ids]) => [n, s, ids.map(i => [i])])];
  for (const [name, secs, calls] of ALL) {
    const b64 = await page.evaluate(async ({ secs, calls, RATE }) => {
      const { createSound } = await import('/Projects/absalom-inheritance/js/sound.js');
      const off = new OfflineAudioContext(1, Math.ceil(secs * RATE), RATE);
      const a = createSound({ makeContext: () => off, storage: () => null, muted: false });
      a.prepare();
      for (const [id, ev] of calls) a.play(id, ev);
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
    else if (db > -3 && !STACK.has(name)) flag = 'peaks above -3 dBFS';
    else if (lastLoud >= data.length - 2) flag = 'still sounding at the end of the render; lengthen it';
    if (flag) bad++;
    console.log(`${name.padEnd(12)} peak ${db.toFixed(1)} dBFS  ${e.lufs} LUFS  tp ${e.truePeak}  sounds ${sounding}s${flag ? '  FAIL ' + flag : ''}`);
  }
  // the six roll cues and the page turn sit within 3 dB of each other
  const singles = Object.entries(levels).filter(([n]) => !STACK.has(n)).map(([, v]) => v.peakDbfs);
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
