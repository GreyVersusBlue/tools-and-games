// node tools/audio-levels.mjs [--out dir] [--before path/to/old-audio.js]
//
// The sound's levels, measured offline (AU14, ranked rule 2): every cue the
// game makes is rendered through an OfflineAudioContext in the board-check
// browser, once on its own, and its peak read off the samples. SFX peaks must
// sit at or below -3 dBFS and the new cues within 3 dB of the game's existing
// ones. Exits non-zero when a band is broken.
//
// `--out dir` also writes each cue as a 16-bit mono WAV (the review folder's
// MP3s are made from these with ffmpeg). `--before file` renders the horns
// from an older audio.js too, as <archetype>-before, for the A/B.
//
// A tool for a person to run, not a CI job: it starts a browser and binds a
// port, so it runs under the suites lock.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, prepPage } from '../../../Tools/board-check/harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out'), BEFORE = arg('--before');
const NOW = fs.readFileSync(path.join(HERE, '..', 'js', 'audio.js'), 'utf8');
const SR = 44100;

const PEAK_MAX = -3;       // dBFS: a new cue's ceiling
const BAND = 3;            // dB: a new cue is within this of an existing one's peak

const HORN_NAMES = ['standard', 'granny', 'aggressive', 'tourist', 'trucker', 'student', 'rideshare', 'motorcade', 'procession'];
const EXISTING = ['crash', 'click', 'chirp'];
const NEW = ['jingle-clear', 'jingle-lost', 'ping'];

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const page = await prepPage(browser, BASE, { width: 400, height: 300, dsf: 1 });
await page.goto(`${BASE}/Projects/signal-city/sprites.html`, { waitUntil: 'load' });   // any page on the origin

// One render: a module's source, a cue name, a length in seconds. Returns the samples.
const render = (src, cue, seconds) => page.evaluate(async ({ src, cue, seconds, SR }) => {
  const mod = await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
  oc.resume = () => Promise.resolve();
  const s = new mod.Sound({ Ctx: function () { return oc; } });
  s.start();
  if (cue.startsWith('horn:')) s.horn(cue.slice(5), 0);
  else if (cue === 'crash') s.crash(0);
  else if (cue === 'click') s.click(0);
  else if (cue === 'chirp') s.chirp(0, 'call');
  else if (cue === 'jingle-clear') s.jingle(0, true);
  else if (cue === 'jingle-lost') s.jingle(0, false);
  else if (cue === 'ping') s.ping(0, 'buy');
  const buf = await oc.startRendering();
  return Array.from(buf.getChannelData(0));
}, { src, cue, seconds, SR });

const peakDb = x => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return 20 * Math.log10(m || 1e-9); };
const rmsDb = x => { let t = 0; for (const v of x) t += v * v; return 10 * Math.log10(t / x.length || 1e-18); };

function wav(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}
const save = (name, x) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name + '.wav'), wav(x)); } };

const rows = [];
const row = (label, x) => { const r = { label, peak: peakDb(x), rms: rmsDb(x) }; rows.push(r); console.log(`  ${label.padEnd(24)} peak ${r.peak.toFixed(1).padStart(6)} dBFS   rms ${r.rms.toFixed(1).padStart(6)} dB`); return r; };

console.log('\nthe existing cues');
const ex = {};
for (const c of EXISTING) { const x = await render(NOW, c, 1); ex[c] = row(c, x); save(c, x); }
console.log('\nthe horns, after');
const horn = {};
for (const a of HORN_NAMES) { const x = await render(NOW, 'horn:' + a, 1.5); horn[a] = row('horn ' + a, x); save(`horn-${a}-after`, x); }
let before = {};
if (BEFORE) {
  console.log('\nthe horns, before');
  const old = fs.readFileSync(BEFORE, 'utf8');
  for (const a of HORN_NAMES) { const x = await render(old, 'horn:' + a, 1.5); before[a] = row('horn ' + a + ' (before)', x); save(`horn-${a}-before`, x); }
}
console.log('\nthe new cues');
const nw = {};
for (const c of NEW) { const x = await render(NOW, c, 2.5); nw[c] = row(c, x); save(c, x); }

await browser.close();
server.close();

// the bands
const exPeaks = EXISTING.map(c => ex[c].peak);
const lo = Math.min(...exPeaks) - BAND, hi = Math.max(...exPeaks) + BAND;
let bad = 0;
const check = (cond, what) => { if (!cond) bad++; console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}`); };
console.log(`\nthe bands: peaks at or below ${PEAK_MAX} dBFS, and inside the SPAN of the existing cues' peaks (${Math.min(...exPeaks).toFixed(1)} to ${Math.max(...exPeaks).toFixed(1)} dBFS) widened by ${BAND} dB each way; the existing cues are far apart, so this is a wide band and not a match to one cue`);
for (const c of NEW) check(nw[c].peak <= PEAK_MAX && nw[c].peak >= lo && nw[c].peak <= hi, `${c} ${nw[c].peak.toFixed(1)} dBFS`);
for (const a of HORN_NAMES) check(horn[a].peak <= PEAK_MAX && horn[a].peak >= lo && horn[a].peak <= hi, `horn ${a} ${horn[a].peak.toFixed(1)} dBFS`);
if (BEFORE) for (const a of HORN_NAMES) check(horn[a].rms <= before[a].rms - 1, `horn ${a} is softer: rms ${horn[a].rms.toFixed(1)} against ${before[a].rms.toFixed(1)} dB before (at least 1 dB down)`);
if (BEFORE) for (const a of HORN_NAMES) check(Math.abs(horn[a].peak - before[a].peak) <= BAND, `horn ${a} moved ${(horn[a].peak - before[a].peak).toFixed(1)} dB from before (within ${BAND})`);
process.exit(bad ? 1 : 0);
