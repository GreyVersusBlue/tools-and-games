// node tools/audio-levels.mjs [--out dir]
//
// Golden Hour's cue levels, measured offline (AU23, ranked rule 2). Every cue is
// rendered through an OfflineAudioContext in the board-check browser, through the
// real master gain (0.9) and the open muffle filter, with the beds (surf, wind)
// turned off so only the cue is in the file. The game's existing cues are
// measured the same way, over several seeds of Math.random (they draw from it;
// the new ones do not), and the bands are:
//   - the two finds (shell tink, page turn): peak <= -3 dBFS and inside the span
//     of the existing event cues' peaks, widened by 3 dB;
//   - the lighthouse horn and the night pluck: at least 6 dB under the quietest
//     find, and inside the span of the existing ambient night cues (crickets,
//     owl, cave drip, curlew), widened by 3 dB, so they are not lost;
//   - the night line over 130 s of the module's own schedule: reported.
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
const OUT = arg('--out') || path.join(os.homedir(), '.cache', 'selector-scratch', 'golden-hour-levels');
const SR = 44100;
const PEAK_MAX = -3, BAND = 3, UNDER = 6;
const SEEDS = [1, 2, 3, 4, 5, 6];

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const page = await prepPage(browser, BASE, { width: 400, height: 300, dsf: 1 });
await page.goto(`${BASE}/Projects/golden-hour-beach/README.md`, { waitUntil: 'load' });

// One render: a cue (or the night line) through a fresh Soundscape on an offline context. Returns 16-bit PCM, stereo.
async function render({ cue, seed, seconds, night }) {
  const info = await page.evaluate(async ({ cue, seed, seconds, night, SR }) => {
    const mod = await import('/Projects/golden-hour-beach/js/audio.js');
    let s = seed;
    const realRandom = Math.random;
    Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    try {
      const oc = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
      let now = 0;
      Object.defineProperty(oc, 'currentTime', { get: () => now });
      Object.defineProperty(oc, 'state', { get: () => 'running' });
      const sc = new mod.Soundscape();
      sc.init(oc);
      for (const g of [sc.bedGain, sc.washGain, sc.windGain]) g.gain.value = 0;   // the beds out: only the cue
      sc.setNight(1);
      sc._caveT = 1; sc._fireProx = 1;
      sc.caveSend.gain.value = 0.85;   // the cave's reverb send, open, so the drip is measured as heard in the cave
      const times = [];
      if (night) {
        const dt = 1 / 30;
        const real = sc._pluck.bind(sc);
        sc._pluck = () => { times.push(now); return real(); };
        for (; now < seconds - 3; now += dt) sc._tickNightLayer(dt);   // the layer alone: update() would add every cricket and gull too
      } else {
        const call = {
          shellTink: () => sc.shellTink('cockle'), shellTinkGlass: () => sc.shellTink('seaglass'),
          pageTurn: () => sc.pageTurn(), horn: () => sc.lighthouseHorn(0.3), hornNear: () => sc.lighthouseHorn(1),
          pluck: () => sc._pluck(),
          plink: () => sc.plink(0, 1), thud: () => sc.thud(), splash: () => sc.splash(),
          croak: () => sc.croak(0), bark: () => sc.bark(0, 1), peep: () => sc.peep(0, 1),
          squabble: () => sc.squabble(), gull: () => sc._gullCry(), footstep: () => sc._footstep(),
          footstepWood: () => { sc.setSurface('wood'); sc._footstep(); },
          curlew: () => sc.curlew(0), owl: () => sc._owlHoot(), cricket: () => sc._cricketChirp(),
          drip: () => sc._drip(), crackle: () => sc._cracklePop(),
        }[cue];
        call();
      }
      const buf = await oc.startRendering();
      const ch = [buf.getChannelData(0), buf.getChannelData(1)];
      window.__pcm = ch.map(d => { const o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) o[i] = Math.round(Math.max(-1, Math.min(1, d[i])) * 32767); return o; });
      return { n: buf.length, times };
    } finally { Math.random = realRandom; }
  }, { cue, seed, seconds, night, SR });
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
const peakDb = ch => { let m = 0; for (const d of ch) for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); return 20 * Math.log10((m || 1) / 32767); };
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
    const { ch } = await render({ cue: name, seed, seconds });
    const p = peakDb(ch);
    if (p > worst) { worst = p; keep = ch; }
  }
  rows[name] = worst;
  wavFile(path.join(OUT, name + '.wav'), keep);
  console.log(`  ${name.padEnd(14)} peak ${worst.toFixed(1).padStart(6)} dBFS`);
}

console.log('\nthe game\'s existing cues (loudest of 6 seeds)');
const EVENT = ['plink', 'thud', 'splash', 'croak', 'bark', 'peep', 'squabble', 'gull', 'footstep', 'footstepWood'];
const AMBIENT = ['curlew', 'owl', 'cricket', 'drip'];
for (const c of EVENT) await cue(c, 1.5);
for (const c of AMBIENT) await cue(c, 2.5);
await cue('crackle', 0.5);
console.log('\nthe new cues');
for (const c of ['shellTink', 'shellTinkGlass', 'pageTurn']) await cue(c, 1.5);
for (const c of ['horn', 'hornNear']) await cue(c, 4);
await cue('pluck', 3);

console.log('\nthe night line, 130 s of the module\'s own schedule (nightT 1)');
const night = await render({ night: true, seconds: 130, seed: 1 });
const nf = path.join(OUT, 'night-line.wav');
wavFile(nf, night.ch);
const nl = lufs(nf);
const gaps = night.times.slice(1).map((t, i) => t - night.times[i]);
console.log(`  ${night.times.length} plucks at ${night.times.map(t => t.toFixed(1)).join(', ')} s; gaps ${gaps.map(g => g.toFixed(1)).join(', ')}`);
console.log(`  sample peak ${peakDb(night.ch).toFixed(1)} dBFS, ${nl.I.toFixed(1)} LUFS integrated (mostly silence between notes), true peak ${nl.tp.toFixed(1)} dBTP`);
await browser.close();
server.close();

let bad = 0;
const check = (cond, what) => { if (!cond) bad++; console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}`); };
const evP = EVENT.map(k => rows[k]), amP = AMBIENT.map(k => rows[k]);
const evLo = Math.min(...evP) - BAND, evHi = Math.max(...evP) + BAND;
const amLo = Math.min(...amP) - BAND, amHi = Math.max(...amP) + BAND;
console.log(`\nbands: finds <= ${PEAK_MAX} dBFS and in ${evLo.toFixed(1)} to ${evHi.toFixed(1)} (event cues ${Math.min(...evP).toFixed(1)} to ${Math.max(...evP).toFixed(1)}, +-${BAND} dB)`);
const finds = ['shellTink', 'shellTinkGlass', 'pageTurn'];
for (const k of finds) check(rows[k] <= PEAK_MAX && rows[k] >= evLo && rows[k] <= evHi, `${k} ${rows[k].toFixed(1)} dBFS`);
const quietestFind = Math.min(...finds.map(k => rows[k]));
console.log(`horn and pluck: at least ${UNDER} dB under the quietest find (${quietestFind.toFixed(1)}), inside ${amLo.toFixed(1)} to ${amHi.toFixed(1)} (ambient night cues ${Math.min(...amP).toFixed(1)} to ${Math.max(...amP).toFixed(1)}, +-${BAND} dB)`);
for (const k of ["horn", "hornNear"]) check(rows[k] <= rows.shellTink - UNDER && rows[k] >= amLo && rows[k] <= amHi, `${k} ${rows[k].toFixed(1)} dBFS (at least ${UNDER} dB under the shell tink ${rows.shellTink.toFixed(1)})`);
for (const k of ["pluck"]) check(rows[k] <= quietestFind - UNDER && rows[k] >= amLo && rows[k] <= amHi, `${k} ${rows[k].toFixed(1)} dBFS`);
check(gaps.every(g => g >= 20 && g <= 40) && night.times.length >= 3 && night.times[0] >= 20, `the night line's gaps and first note are inside 20-40 s`);
console.log(`\nWAVs in ${OUT}`);
process.exit(bad ? 1 : 0);
