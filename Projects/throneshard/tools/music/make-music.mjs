// make-music.mjs: node tools/music/make-music.mjs [--scratch <dir>] [--only laning|teamfight|victory|defeat]
//
// AU06 (TG-112): renders the four pieces tools/music/compose.py writes and turns
// them into the files src/audio/AudioSystem.js plays from assets/audio/music/:
//   1. python3 -I compose.py --render-dir <scratch>: the .mid files beside this
//      file, and laning-x2.mid / teamfight-x2.mid (two passes) in <scratch>
//   2. fluidsynth with FluidR3_GM, one render at a time on the machine (the
//      soundfont is 148 MB in RAM): it refuses to start while `pgrep fluidsynth`
//      finds one
//   3. a loop is cut out of the second pass, so its start carries the first
//      pass's tail. The theme is 64 bars rounded to an even number of
//      samples and the teamfight stem exactly half that (TG-112 fix pass: the
//      stem used to be 137 samples short, 3 ms of drift a theme pass);
//      AudioSystem also sets the stem's loopEnd to half the theme's duration.
//      The theme starts on the rising zero crossing near its bar line where
//      the wrap from its last sample back to its first is smoothest; the
//      stem on the smoothest-wrapping sample, crossing or not (see below)
//   4. the stings are cut to 5 s with a 5 ms fade in and a 0.8 s fade out
//   5. gained to -20 LUFS integrated (tools/music/loudness.mjs), then MP3
//      (128 kbps stereo) and OGG
//   6. every file decoded again and measured; assets/audio/score-levels.json
//      gets each file's hash, size, length, loudness, sample and true peak
//      (ffmpeg's ebur128), and for a loop the join: its first and last samples
//      and sox's stat of its first and last 10 ms
// The WAVs stay in <scratch> (default ~/.cache/throneshard-music), never in the
// repo. test/audio.mjs holds score-levels.json to the files by hash and
// re-measures them. Needs python3 + mido, fluidsynth, the FluidR3_GM soundfont,
// ffmpeg and sox; CI has none of the first three and runs none of this.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure } from './loudness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2';
const TARGET = -20;
const BAR = (4 * 60) / 92; // 2.6087 s, the same at 138 bpm in 6/4
const args = process.argv.slice(2);
const SCRATCH = args.includes('--scratch') ? args[args.indexOf('--scratch') + 1] : join(homedir(), '.cache', 'throneshard-music');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
mkdirSync(SCRATCH, { recursive: true });

const PIECES = {
  laning: { out: 'music/laning_theme', loop: true, seconds: 64 * BAR },
  teamfight: { out: 'music/teamfight_stem', loop: true, seconds: 32 * BAR, halfOf: 'laning' },
  victory: { out: 'music/victory_sting', loop: false, seconds: 5 },
  defeat: { out: 'music/defeat_sting', loop: false, seconds: 5 },
};
const MP3 = ['-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-write_xing', '1'];
const OGG = ['-c:a', 'libvorbis', '-q:a', '4', '-ar', '44100'];

const ff = (a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

function readWav(buf) {
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString('latin1', p, p + 4), len = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: buf.readUInt16LE(p + 10), fs: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') { data = buf.subarray(p + 8, len && len !== 0xffffffff ? Math.min(buf.length, p + 8 + len) : buf.length); break; }
    p += 8 + len + (len & 1);
  }
  if (!fmt || !data || fmt.bits !== 32) throw new Error('not a 32-bit float WAV');
  const n = Math.floor(data.length / 4 / fmt.ch);
  const channels = Array.from({ length: fmt.ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) channels[c][i] = data.readFloatLE((i * fmt.ch + c) * 4);
  return { fs: fmt.fs, channels };
}
function writeWav(path, fs, channels) {
  const n = channels[0].length, ch = channels.length, data = Buffer.alloc(n * ch * 4);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) data.writeFloatLE(channels[c][i], (i * ch + c) * 4);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(fs, 24);
  h.writeUInt32LE(fs * ch * 4, 28); h.writeUInt16LE(ch * 4, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}
const decode = (src) => { const wav = join(SCRATCH, 'decoded.wav'); ff(['-i', src, '-c:a', 'pcm_f32le', wav]); return readWav(readFileSync(wav)); };

function render(mid, wav) {
  const busy = spawnSync('pgrep', ['-a', 'fluidsynth'], { encoding: 'utf8' }).stdout.trim();
  if (busy) { console.error('FAIL: a FluidSynth render is already running (one at a time on this machine):\n' + busy); process.exit(1); }
  const raw = wav.replace(/\.wav$/, '-s16.wav');
  execFileSync('fluidsynth', ['-ni', '-q', '-g', '1.0', '-F', raw, '-r', '44100', SF2, mid], { stdio: ['ignore', 'ignore', 'inherit'] });
  ff(['-i', raw, '-c:a', 'pcm_f32le', wav]);
}

/** Rising zero crossings of the summed channels within +-maxD of i. */
function crossings(chs, i, maxD) {
  const mid = (k) => chs.reduce((s, c) => s + c[k], 0);
  const out = [];
  for (let d = -maxD; d <= maxD; d++) {
    const k = i + d;
    if (k < 1 || k >= chs[0].length) continue;
    if (mid(k - 1) < 0 && mid(k) >= 0) out.push({ k, d, amp: chs.reduce((s, c) => s + Math.abs(c[k]), 0) });
  }
  if (!out.length) throw new Error('no rising zero crossing within ' + maxD + ' samples of ' + i);
  return out;
}

function soxStat(wav, a) {
  const r = spawnSync('sox', [wav, '-n', ...a, 'stat'], { encoding: 'utf8' });
  const get = (label) => { const m = r.stderr.match(new RegExp(label + ':\\s+(-?[\\d.e+-]+)')); return m ? +m[1] : null; };
  return { maxAmplitude: get('Maximum amplitude'), minAmplitude: get('Minimum amplitude'), rms: get('RMS +amplitude') };
}
function truePeak(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = r.stderr.match(/True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/);
  return m ? (m[1] === '-inf' ? null : +m[1]) : null;
}

const LEVELS = join(ROOT, 'assets', 'audio', 'score-levels.json');
const prev = existsSync(LEVELS) ? JSON.parse(readFileSync(LEVELS, 'utf8')).files : {};
const out = { ...prev };
const loopSamples = {};

execFileSync('python3', ['-I', join(HERE, 'compose.py'), '--render-dir', SCRATCH], { stdio: 'inherit' });

for (const [name, P] of Object.entries(PIECES)) {
  if (ONLY && ONLY !== name && !(ONLY === 'teamfight' && name === 'laning')) continue;
  const raw = join(SCRATCH, `${name}-render.wav`);
  render(P.loop ? join(SCRATCH, `${name}-x2.mid`) : join(HERE, `${name}.mid`), raw);
  const { fs, channels } = readWav(readFileSync(raw));
  let cut, join_ = null;
  if (P.loop) {
    const L = Math.round(P.seconds * fs);
    // The theme is 64 bars rounded to an even number of samples, the stem exactly half of that. Each starts on a
    // rising zero crossing within 400 samples of its bar line, the one where the wrap from its last sample back to
    // its first looks most like a step inside the music: on every channel, the sample after the cut against the
    // first and the last against the one before the first.
    const n = P.halfOf ? loopSamples[P.halfOf] / 2 : 2 * Math.round(L / 2);
    const wrap = (k) => channels.reduce((a, c) => a + Math.abs(c[k + n] - c[k]) + Math.abs(c[k + n - 1] - c[k - 1]), 0);
    // The stem is loud and wide at its bar line (taiko on the downbeat, the channels in opposite phase), so a
    // crossing of the summed channels is not a quiet point on either one: it starts on whichever sample within 400
    // wraps most smoothly, crossing or not (measured: a step of 0.004 at the join against 0.026 on the best crossing).
    const cands = P.halfOf ? Array.from({ length: 801 }, (_, i) => ({ k: L - 400 + i })) : crossings(channels, L, 400);
    const s = cands.reduce((a, b) => (wrap(b.k) < wrap(a.k) ? b : a)).k;
    const e = s + n;
    cut = channels.map((c) => c.slice(s, e));
    loopSamples[name] = e - s;
    join_ = { cutFromSample: s, lengthSamples: e - s, offByMs: r2(((e - s - P.seconds * fs) / fs) * 1000) };
  } else {
    const n = Math.round(P.seconds * fs), fade = Math.round(0.8 * fs), fin = Math.round(0.005 * fs);
    cut = channels.map((c) => Float32Array.from({ length: n }, (_, i) => (c[i] || 0) * Math.min(1, i / fin, (n - 1 - i) / fade)));
  }
  const m0 = measure(cut, fs);
  const g = Math.pow(10, (TARGET - m0.integrated) / 20);
  cut = cut.map((c) => c.map((v) => v * g));
  const master = join(SCRATCH, `${name}-master.wav`);
  writeWav(master, fs, cut);
  const mm = measure(cut, fs);
  if (P.loop) {
    let step = 0; for (const c of cut) for (let i = 1; i < c.length; i++) step += Math.abs(c[i] - c[i - 1]);
    step /= cut.length * (cut[0].length - 1);
    Object.assign(join_, {
      first: cut.map((c) => r2(c[0] * 1e4) / 1e4), last: cut.map((c) => r2(c[c.length - 1] * 1e4) / 1e4),
      jumpAtJoin: r2(Math.max(...cut.map((c) => Math.abs(c[0] - c[c.length - 1]))) * 1e5) / 1e5, meanStep: r2(step * 1e5) / 1e5,
      soxFirst10ms: soxStat(master, ['trim', '0', '0.01']), soxLast10ms: soxStat(master, ['trim', `${(cut[0].length / fs - 0.01).toFixed(6)}`]),
    });
  }
  for (const [kind, enc] of [['mp3', MP3], ['ogg', OGG]]) {
    const rel = `${P.out}.${kind}`;
    const dst = join(ROOT, 'assets', 'audio', rel);
    let corr = 0;
    const run = () => ff(['-i', master, ...(corr ? ['-af', `volume=${r2(corr)}dB`] : []), '-ac', '2', ...enc, '-map_metadata', '-1', dst]);
    run();
    let d = measure(decode(dst).channels, fs);
    for (let pass = 0; pass < 2 && Math.abs(d.integrated - TARGET) > 0.1; pass++) { corr += TARGET - d.integrated; run(); d = measure(decode(dst).channels, fs); }
    out[rel] = {
      sha256: sha(dst), bytes: statSync(dst).size, channels: d.channels, loop: P.loop,
      seconds: Math.round(d.seconds * 1e4) / 1e4, integrated: r2(d.integrated), momentary: r2(d.momentary), peak: r2(d.peak), truePeak: truePeak(dst),
      correctionDb: r2(corr), master: { integrated: r2(mm.integrated), momentary: r2(mm.momentary), peak: r2(mm.peak), gainDb: r2(20 * Math.log10(g)) },
      ...(join_ ? { join: join_ } : {}),
    };
    console.log(`${rel}: ${out[rel].bytes} bytes, ${out[rel].seconds} s, ${out[rel].integrated} LUFS, loudest 400 ms ${out[rel].momentary}, true peak ${out[rel].truePeak} dBTP`);
  }
}

const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
writeFileSync(LEVELS, JSON.stringify({
  what: "Throneshard's own score (AU06): the laning theme, the teamfight stem and the two stings, composed in tools/music/compose.py, rendered with FluidSynth and FluidR3_GM, cut, gained and encoded by tools/music/make-music.mjs. LUFS by tools/music/loudness.mjs on the decoded file (integrated = programme loudness, momentary = the loudest 400 ms), peak = sample peak in dBFS, truePeak = ffmpeg ebur128 in dBTP. join (the loops): where the cut was taken, its first and last samples, the jump across the join against the mean step between samples, and sox stat of the first and last 10 ms of the master WAV. test/audio.mjs reads this, fails if a file's hash is not the one here, and re-measures each file with ffmpeg.",
  target: TARGET,
  encoder: execFileSync('ffmpeg', ['-version']).toString().split('\n')[0],
  synth: spawnSync('fluidsynth', ['--version'], { encoding: 'utf8' }).stdout.split('\n')[0] + ', FluidR3_GM.sf2',
  files: sorted,
}, null, 2) + '\n');
console.log('wrote assets/audio/score-levels.json');
