// audio.mjs — Throneshard's bed and music levels (AU05), checked without a browser. Run through data.mjs:
//
//   node Projects/throneshard/test/data.mjs
//
// assets/audio/levels.json holds the measured loudness of each bed and music file. This re-measures the files with
// ffmpeg's ebur128 and fails when one has left its band, when river.mp3 grows past its size cap, when the forest and
// river beds would sit more than 6 dB apart at the mixer's mid-map gains (file LUFS + 20*log10(gain), the gains read
// from the game's own src/audio/ambienceMix.js), when the two music tracks are more than 1 dB apart, or when the
// per-frame update stops calling _bird() with the forest file loaded.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const dB = (g) => 20 * Math.log10(g);

function measure(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.error) return null;
  const tail = r.stderr.slice(r.stderr.lastIndexOf('Integrated loudness'));
  const num = (re) => Number((tail.match(re) || [])[1]);
  return { lufs: num(/I:\s+(-?[\d.]+) LUFS/), truePeak: num(/Peak:\s+(-?[\d.]+) dBFS/) };
}
function channels(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(r.stdout.trim());
}

export async function audioChecks({ ok, load, root }) {
  const dir = path.join(root, 'assets/audio');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'levels.json'), 'utf8'));
  const { riverMixAt, riverGain, forestGain, birdDue, BIRD_PER_SECOND } = await load('src/audio/ambienceMix.js');

  const have = spawnSync('ffmpeg', ['-version']).status === 0;
  ok(have, 'ffmpeg is on PATH (the levels are measured, not trusted)');
  const lufs = {};
  for (const [rel, want] of Object.entries(manifest.files)) {
    const file = path.join(dir, rel);
    ok(fs.existsSync(file), `${rel} exists`);
    ok(/\.mp3$/.test(rel), `${rel} is an MP3`);
    if (want.maxBytes) ok(fs.statSync(file).size <= want.maxBytes, `${rel} is at most ${want.maxBytes} bytes`, `got ${fs.statSync(file).size}`);
    if (want.channels && have) ok(channels(file) === want.channels, `${rel} has ${want.channels} channel(s)`, `got ${channels(file)}`);
    if (!have) continue;
    const m = measure(file);
    lufs[rel] = m.lufs;
    ok(Math.abs(m.lufs - want.lufs) <= want.bandDb, `${rel}: ${want.lufs} +/- ${want.bandDb} LUFS`, `got ${m.lufs}`);
    if (want.truePeakMaxDb !== undefined) ok(m.truePeak <= want.truePeakMaxDb, `${rel}: peak at or below ${want.truePeakMaxDb} dBFS`, `got ${m.truePeak}`);
  }

  // Forest and river at the mixer's mid-map gains.
  if (have) {
    const mix = manifest.ambienceMidMap.riverMix;
    const forest = lufs['ambience/forest.mp3'] + dB(forestGain(mix));
    const river = lufs['ambience/river.mp3'] + dB(riverGain(mix));
    const gap = Math.abs(forest - river);
    console.log(`  ambience mid-map: forest ${forest.toFixed(1)} LUFS, river ${river.toFixed(1)} LUFS, gap ${gap.toFixed(1)} dB`);
    ok(gap <= manifest.ambienceMidMap.maxGapDb, `forest and river within ${manifest.ambienceMidMap.maxGapDb} dB at mid-map gains`, `gap ${gap.toFixed(2)} dB`);
    const music = Math.abs(lufs['music/battle_theme_a.mp3'] - lufs['music/town_theme.mp3']);
    ok(music <= manifest.musicMaxGapDb, `the two music tracks are within ${manifest.musicMaxGapDb} dB`, `gap ${music.toFixed(2)} dB`);
  }
  // the mix is a function of the position: the river is 0 away from the bank and 1 on it
  ok(riverMixAt(40, 40) === 1 && riverMixAt(0, 100) === 0, 'riverMix is 1 on the bank (x == z) and 0 far from it');

  // _bird runs once per 3 s on average, with the forest file loaded (no synthBirds flag).
  ok(Math.abs(BIRD_PER_SECOND - 1 / 3) < 1e-9, 'birds: one call per 3 s on average', `got ${BIRD_PER_SECOND}`);
  ok(birdDue(1, 0.3) && !birdDue(1, 0.4), 'birdDue is true below 1/3 per second and false above');
  const { AudioSystem } = await load('src/audio/AudioSystem.js');
  const calls = [];
  const gainNode = { gain: { setTargetAtTime() {} } };
  const fake = {
    ctx: { state: 'running', currentTime: 1 }, game: { running: true, matchOver: true, time: 10 },
    _bedsStarted: true, _hornDone: true, _pumpAnnouncer() {}, music: { nextAt: 1e9 },
    listener: () => ({ x: 10, z: 10 }),
    amb: { forest: { gain: gainNode, synthBirds: false }, river: { gain: gainNode } },
    _bird(dest, gain) { calls.push(gain); },
  };
  const real = Math.random;
  try {
    Math.random = () => 0; // always due
    AudioSystem.prototype.update.call(fake, 0.1);
    ok(calls.length === 1, 'update calls _bird with the forest file loaded', `got ${calls.length} calls`);
    ok(calls[0] > 0 && calls[0] <= 0.04, 'the bird call is low gain when the file plays', `got ${calls[0]}`);
    Math.random = () => 0.999; // never due
    AudioSystem.prototype.update.call(fake, 0.1);
    ok(calls.length === 1, 'update does not call _bird when the roll is above the rate');
  } finally { Math.random = real; }
}
