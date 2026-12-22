// render-cues.mjs — every cue in js/audio.js as a 16-bit mono WAV (AU22).
//
//   node Projects/integer-foundry/test/render-cues.mjs <out-dir>
//
// Pure samples, no browser. Prints each cue's peak, RMS and (when ffmpeg is on
// PATH, which is optional) ebur128 loudness; writes levels.json. It also renders
// "flood.wav": eight seconds of a factory delivering three orders every 550 ms
// through the real throttle, so the chime rate can be heard. Not a build step;
// nothing here ships.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const OUT = process.argv[2];
if (!OUT) { console.error('usage: render-cues.mjs <out-dir>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const A = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js', 'audio.js')).href);
const RATE = 44100;

function wav(file, d) {
  const buf = Buffer.alloc(44 + d.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + d.length * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(d.length * 2, 40);
  for (let i = 0; i < d.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, buf);
}
const levels = {};
function measure(name, d) {
  let peak = 0, sum = 0;
  for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; }
  const file = path.join(OUT, `${name}.wav`);
  wav(file, d);
  let lufs = null;
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  if (!r.error) { const m = /I:\s+(-?[\d.]+) LUFS/.exec((r.stderr || '').split('Summary:').pop()); lufs = m ? +m[1] : null; }
  levels[name] = { peakDbfs: +(20 * Math.log10(peak)).toFixed(1), rmsDbfs: +(10 * Math.log10(sum / d.length)).toFixed(1), lufs, seconds: +(d.length / RATE).toFixed(2) };
  console.log(`${name.padEnd(16)} peak ${levels[name].peakDbfs} dBFS  rms ${levels[name].rmsDbfs}  ${lufs ?? 'n/a'} LUFS  ${levels[name].seconds}s`);
}
for (const id of ['place', 'blocked', 'purchase', 'prestige']) measure(id, A.renderCue(id, RATE));
for (const v of [0, 1, 5, 100, 5000, 1e12, -5]) measure(`chime_${String(v).replace('-', 'neg').replace('+', '')}`, A.renderCue('chime', RATE, A.chimeHz(v)));
// the flood: deliveries 3 a tick, 550 ms apart, through the real player's throttle
{
  const secs = 8, out = new Float32Array(secs * RATE);
  let t = 0, last = -Infinity, played = 0, asked = 0;
  const cache = new Map();
  for (let tick = 0; tick * 550 < secs * 1000 - 1000; tick++) {
    t = tick * 550;
    for (let k = 0; k < 3; k++) {
      asked++;
      if (t - last < A.CHIME_MIN_GAP_MS) continue;
      last = t; played++;
      const hz = A.chimeHz((tick * 3 + k) * 4 + 1);
      if (!cache.has(hz)) cache.set(hz, A.renderCue('chime', RATE, hz));
      const c = cache.get(hz), i0 = Math.floor(t / 1000 * RATE);
      for (let i = 0; i < c.length && i0 + i < out.length; i++) out[i0 + i] += c[i];
    }
  }
  console.log(`flood: ${asked} deliveries asked, ${played} played`);
  measure('flood', out);
}
fs.writeFileSync(path.join(OUT, 'levels.json'), JSON.stringify(levels, null, 2) + '\n');
