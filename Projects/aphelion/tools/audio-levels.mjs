// node tools/audio-levels.mjs [--out dir] [--before path/to/old-audio.js] [--seconds 300]
//
// Aphelion's sound levels, measured offline (AU15, ranked rule 2). Every cue and
// layer is rendered through an OfflineAudioContext in the board-check browser:
//   - the five blips that did not change (click, step, done, chime, water) and
//     the airlock and scan, before (--before, defaults to audio.js as of 3ca7ae79, the commit before AU15)
//     and after the lowpass;
//   - the hull tick, a new SFX;
//   - the beds: the hum, the bell bed, the air layer, and all of them together,
//     at full comfort and full slider, for --seconds (default 300) of the
//     sequencer's own schedule.
// Bands, and the tool exits non-zero when one is broken:
//   SFX peak <= -3 dBFS, and inside the span of the existing blips' peaks
//   widened by 3 dB; the airlock and the scan within 3 dB of their old peaks;
//   the bell bed -20 to -23 LUFS integrated, true peak <= -1 dBTP. The whole stack is
//   reported, not banded: the constant hum fills the gaps between bells, and the
//   gated integrated loudness of the stack then reads about 4 dB under the bells'
//   own (the hum is the game's existing level and is left alone).
// LUFS and true peak come from ffmpeg's ebur128 (on PATH on Huginn).
//
// A tool for a person to run, not a CI job: it starts a browser and binds a
// port, so it runs under the suites lock.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve, launch, prepPage } from '../../../Tools/board-check/harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out') || path.join(os.homedir(), '.cache', 'selector-scratch', 'aphelion-levels');
const SECONDS = +(arg('--seconds') || 300);
const NOW = fs.readFileSync(path.join(HERE, '..', 'src', 'audio.js'), 'utf8');
const BEFORE_SRC = arg('--before')
  ? fs.readFileSync(arg('--before'), 'utf8')
  : spawnSync('git', ['show', '3ca7ae79:Projects/aphelion/src/audio.js'], { cwd: path.join(HERE, '..', '..', '..'), encoding: 'utf8' }).stdout;
const SR = 44100;
const PEAK_MAX = -3, BAND = 3, TP_MAX = -1;

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const page = await prepPage(browser, BASE, { width: 400, height: 300, dsf: 1 });
await page.goto(`${BASE}/Projects/aphelion/README.md`, { waitUntil: 'load' });

// One render, as 16-bit PCM base64 per channel in chunks, so a five-minute stereo run crosses the bridge in pieces.
async function render({ src, kind, cue, seconds, layers, comfort }) {
  const info = await page.evaluate(async ({ src, kind, cue, seconds, layers, comfort, SR }) => {
    const mod = await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const oc = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
    oc.resume = () => Promise.resolve();
    let s = 1;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };   // a fixed seed: the same bells every run
    if (kind === 'old') {
      window.AudioContext = function () { return oc; };
      mod.initAudio();
      mod.sfx[cue]();
    } else {
      const a = mod.createAudio({ ctx: oc, storage: null, rand, autoPump: false, layers });
      a.initAudio();
      if (comfort != null) a.setHumLevel(comfort);
      if (kind === 'blip') a.sfx[cue]();
      else if (kind === 'hull') a.voices.hull(0.05, 0.3);
      else if (kind === 'bed') a.pump(seconds);
    }
    const buf = await oc.startRendering();
    const ch = [buf.getChannelData(0), buf.getChannelData(1)];
    window.__pcm = ch.map(d => { const o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) o[i] = Math.round(Math.max(-1, Math.min(1, d[i])) * 32767); return o; });
    return { n: buf.length };
  }, { src, kind, cue, seconds, layers, comfort, SR });
  const chans = [];
  for (let c = 0; c < 2; c++) {
    const parts = [];
    for (let at = 0; at < info.n; at += 2_000_000) {
      const b64 = await page.evaluate((c, at) => { const a = window.__pcm[c].subarray(at, at + 2_000_000); let s = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }, c, at);
      parts.push(Buffer.from(b64, 'base64'));
    }
    chans.push(new Int16Array(Buffer.concat(parts).buffer.slice(0)));
  }
  return chans;
}

function wavFile(file, ch) {
  const n = ch[0].length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(ch[0][i], 44 + i * 4); b.writeInt16LE(ch[1][i], 46 + i * 4); }
  fs.writeFileSync(file, b);
}
const peakDb = ch => { let m = 0; for (const d of ch) for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); return 20 * Math.log10((m || 1) / 32767); };
function lufs(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const t = r.stderr || '';
  const I = t.match(/Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/), P = t.match(/True peak:\s*\n\s*Peak:\s*(-?[\d.]+) dBFS/);
  return { I: I ? +I[1] : NaN, tp: P ? +P[1] : NaN };
}

fs.mkdirSync(OUT, { recursive: true });
const rows = {};
const save = (name, ch) => wavFile(path.join(OUT, name + '.wav'), ch);
const cueRow = (name, ch) => { rows[name] = { peak: peakDb(ch) }; save(name, ch); console.log(`  ${name.padEnd(22)} peak ${rows[name].peak.toFixed(1).padStart(6)} dBFS`); };

console.log('\nblips that did not change');
for (const c of ['click', 'step', 'done', 'chime', 'water']) cueRow(c, await render({ src: NOW, kind: 'blip', cue: c, seconds: 1.5 }));
console.log('\nairlock and scan, before and after');
for (const c of ['airlock', 'scan']) {
  cueRow(c + '-before', await render({ src: BEFORE_SRC, kind: 'old', cue: c, seconds: 2.5 }));
  cueRow(c + '-after', await render({ src: NOW, kind: 'blip', cue: c, seconds: 2.5 }));
}
console.log('\nthe hull tick');
cueRow('hull-tick', await render({ src: NOW, kind: 'hull', seconds: 1 }));

console.log(`\nthe beds, ${SECONDS} s each, comfort 1, full slider (ffmpeg ebur128)`);
const beds = {};
for (const [name, layers] of [['hum', { hum: true, bed: false, air: false }], ['bells', { hum: false, bed: true, air: false }], ['air', { hum: false, bed: false, air: true }], ['stack', { hum: true, bed: true, air: true }]]) {
  const ch = await render({ src: NOW, kind: 'bed', seconds: SECONDS, layers, comfort: 1 });
  save('bed-' + name, ch);
  beds[name] = { ...lufs(path.join(OUT, 'bed-' + name + '.wav')), peak: peakDb(ch) };
  console.log(`  ${name.padEnd(8)} ${beds[name].I.toFixed(1).padStart(6)} LUFS   true peak ${beds[name].tp.toFixed(1).padStart(6)} dBTP   sample peak ${beds[name].peak.toFixed(1).padStart(6)} dBFS`);
}
await browser.close();
server.close();

let bad = 0;
const check = (cond, what) => { if (!cond) bad++; console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}`); };
const ex = ['click', 'step', 'done', 'chime', 'water', 'airlock-before', 'scan-before'].map(k => rows[k].peak);
const lo = Math.min(...ex) - BAND, hi = Math.max(...ex) + BAND;
console.log(`\nthe bands: SFX peak <= ${PEAK_MAX} dBFS and in ${lo.toFixed(1)} to ${hi.toFixed(1)} (the existing blips' span ${Math.min(...ex).toFixed(1)} to ${Math.max(...ex).toFixed(1)}, widened ${BAND} dB)`);
for (const k of ['airlock-after', 'scan-after', 'hull-tick']) check(rows[k].peak <= PEAK_MAX && rows[k].peak >= lo && rows[k].peak <= hi, `${k} ${rows[k].peak.toFixed(1)} dBFS`);
for (const c of ['airlock', 'scan']) check(Math.abs(rows[c + '-after'].peak - rows[c + '-before'].peak) <= BAND, `${c} moved ${(rows[c + '-after'].peak - rows[c + '-before'].peak).toFixed(1)} dB from before (within ${BAND})`);
const loudest = Math.max(...ex);
console.log(`the bell bed: peak ${loudest.toFixed(1)} to ${(loudest + BAND).toFixed(1)} dBFS (the loudest existing blip, up to ${BAND} dB over), integrated loudness above the hum's ${beds.hum.I.toFixed(1)} LUFS, true peak <= ${TP_MAX} dBTP`);
check(beds.bells.peak <= loudest + BAND && beds.bells.peak >= loudest, `bells peak ${beds.bells.peak.toFixed(1)} dBFS`);
check(beds.bells.I > beds.hum.I, `bells ${beds.bells.I.toFixed(1)} LUFS over the hum's ${beds.hum.I.toFixed(1)}`);
check(beds.bells.tp <= TP_MAX, `bells true peak ${beds.bells.tp.toFixed(1)} dBTP`);
console.log(`\nWAVs in ${OUT}`);
process.exit(bad ? 1 : 0);
