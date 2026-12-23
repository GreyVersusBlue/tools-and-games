// AU25: the birth cue's level, measured offline. Browser (Chromium), file://, one page.
//
//   node levels.mjs                (from Projects/hearth/test; pass/fail, about ten seconds)
//   node levels.mjs --out <dir>    also writes birth-<season>.wav (16-bit, 44.1 kHz) for review; the folder must exist
//
// Each cue is run through the page's own code on an OfflineAudioContext (the same nodes, the same sfxG bus into a master gain of 1, nothing
// else playing) and the rendered samples are measured. Two bands, from the rules for the audio rows: the cue's peak is at or below -3 dBFS,
// and it is within 3 dB of Hearth's existing one-shot cues (the median of their peaks: the way tune, the lullaby, the bell, the plink, the
// chirp, the gull, the axe, the nail, the creak, a splash). Guard-rails (#34), each broken once: BIRTH_VOL .7 puts it over -3 dBFS; .02 puts it
// more than 3 dB under the existing cues; the check that a cue was made at all fails if birthCue() is not called.
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = pathToFileURL(path.join(HERE, '..', 'index.html')).href;
const outI = process.argv.indexOf('--out'), OUT = outI >= 0 ? process.argv[outI + 1] : null;
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + detail}`); if (!ok) failed++; }
const db = x => 20 * Math.log10(Math.max(x, 1e-9));

const LAUNCH = {};
const browser = await chromium.launch(LAUNCH).catch(() => chromium.launch({ ...LAUNCH, executablePath: '/opt/pw-browsers/chromium' }));
const page = await (await browser.newContext()).newPage();
await page.goto(GAME);
await page.waitForFunction(() => !!window.__hearth);
await page.waitForFunction(() => window.__hearth.sheet.ready || !!window.__hearth.sheet.fail);

// render(name, code, secs): `code` runs with AC an offline context, sfxG/ambG/master wired, audioOn true, the view over the origin (so place() is 1)
const render = (code, secs, season) => page.evaluate(({ code, secs, season }) => {
  const sr = 44100;
  { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }   // the noise cues draw from Math.random: a fixed sequence keeps their peaks, and so the median, from moving between runs
  AC = new OfflineAudioContext(2, Math.ceil(sr * secs), sr);
  master = AC.createGain(); master.connect(AC.destination);
  sfxG = AC.createGain(); sfxG.connect(master); ambG = AC.createGain(); ambG.connect(master);
  nBuf = noiseBuf(); audioOn = true; cueQuiet = false; lastBirthCue = -1e9; sfxN = 0; lastKnock = -1e9;
  cur.x = 10; cur.y = 10; storm = false; rain = false; wx = 'clear';
  if (season) { let d = 0; while (sea() !== season && d < 4000) dayCount = ++d; }
  (0, eval)(code);
  return AC.startRendering().then(buf => { const L = buf.getChannelData(0), R = buf.getChannelData(1); let pk = 0;
    for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
    return { pk, L: Array.from(L), R: Array.from(R) }; });
}, { code, secs, season });

const existing = {
  'the way tune': 'wayTune()', 'the lullaby': 'lullaby(10,10)', 'the bell': 'bell(1)', 'a plink': 'plink()', 'a chirp': 'chirp()', 'a gull': 'gullCry(10,10)',
  'the axe': 'thock(10,10)', 'a nail': 'hammer(10,10)', 'a creak': 'creak(10,10)', 'a splash': 'splash(10,10)',
};
const pk = {};
for (const [k, code] of Object.entries(existing)) { pk[k] = (await render(code, 6)).pk; console.log(`  ${k.padEnd(14)} peak ${db(pk[k]).toFixed(1)} dBFS`); }
const sorted = Object.values(pk).sort((a, b) => a - b), med = (sorted[4] + sorted[5]) / 2;
console.log(`  median of the existing cues: ${db(med).toFixed(1)} dBFS (${Object.keys(pk).length} cues)`);
check('there are ten existing cues measured and all of them sounded', Object.values(pk).length === 10 && Object.values(pk).every(v => v > 1e-4), JSON.stringify(pk));

const WAV = (L, R) => { const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(44100 * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
  return b; };
for (const season of ['spring', 'summer', 'autumn', 'winter']) {
  const r = await render('birthCue()', 3, season);
  const d = db(r.pk), dm = d - db(med);
  console.log(`  birth cue, ${season}: peak ${d.toFixed(1)} dBFS (${dm >= 0 ? '+' : ''}${dm.toFixed(1)} dB against the median of the existing cues)`);
  check(`birth cue, ${season}: it sounded`, r.pk > 1e-3, `peak ${r.pk}`);
  check(`birth cue, ${season}: peak at or below -3 dBFS`, d <= -3, `${d.toFixed(2)} dBFS`);
  check(`birth cue, ${season}: peak within 3 dB of the existing cues' median`, Math.abs(dm) <= 3, `${dm.toFixed(2)} dB`);
  check(`birth cue, ${season}: it ends quietly (the last 50 ms are under -60 dBFS)`, db(Math.max(...r.L.slice(-2205).map(Math.abs), ...r.R.slice(-2205).map(Math.abs))) < -60);
  if (OUT) fs.writeFileSync(path.join(OUT, `birth-${season}.wav`), WAV(r.L, r.R));
}
await browser.close();
console.log(failed ? `\nFAIL: ${failed} level checks failed` : '\nPASS: the birth cue is inside its levels');
process.exit(failed ? 1 : 0);
