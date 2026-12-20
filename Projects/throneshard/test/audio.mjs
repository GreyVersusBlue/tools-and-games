// audio.mjs — Throneshard's bed and music levels (AU05), checked without a browser. Run through data.mjs:
//
//   node Projects/throneshard/test/data.mjs
//
// assets/audio/levels.json holds the measured loudness of each bed and music file. This re-measures the files with
// ffmpeg's ebur128 and fails when one has left its band, when river.mp3 grows past its size cap, when the forest and
// river beds would sit more than 6 dB apart at the mixer's mid-map gains (file LUFS + 20*log10(gain), the gains read
// from the game's own src/audio/ambienceMix.js), when the two music tracks are more than 1 dB apart, or when the
// per-frame update stops calling _bird() with the forest file loaded.
//
// AU06 (scoreChecks, below): the score's eight files (hash, -20 +/- 1 LUFS, true peak, the MP3s under 5 MB, one bar
// grid), the announcer at least 6 dB over the music in an offline mix at the game's gains, the fight flag, the
// director under a scripted flag and a scripted 40-minute match, and AudioSystem driving it from scripted heroes.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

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
    _bedsStarted: true, _hornDone: true, _pumpAnnouncer() {}, _musicTick() {}, music: { nextAt: 1e9 },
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

  await scoreChecks({ ok, load, root, have });
}

// ------------------------------------------------------------------ AU06: the score
// Throneshard's own music (tools/music/compose.py, rendered by tools/music/make-music.mjs): the files, their levels
// and lengths, the announcer over the music in an offline mix at the game's own gains, and the state machine in
// src/audio/musicState.js, driven by a scripted flag and, through AudioSystem, by scripted heroes.
const SCORE_TARGET = -20;
const SCORE_BAND_DB = 1; // AU06: each file -20 +/- 1 LUFS
const SCORE_MP3_MAX_BYTES = 5_000_000; // AU06: under 5 MB of new MP3
const ANNOUNCER_OVER_MUSIC_DB = 6; // AU06: the announcer at least 6 dB over the music

// The loudest 400 ms (ebur128's momentary) of an ffmpeg filter graph's output, and its integrated loudness.
function graphLoudness(inputs, graph) {
  const r = spawnSync('ffmpeg', ['-nostats', ...inputs, '-filter_complex', `${graph},ebur128`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  let maxM = -Infinity;
  for (const m of r.stderr.matchAll(/ M:\s*(-?[\d.]+)/g)) maxM = Math.max(maxM, Number(m[1]));
  const tail = r.stderr.slice(r.stderr.lastIndexOf('Integrated loudness'));
  return { maxM, lufs: Number((tail.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]) };
}

// A small seeded generator, so the 40-minute match is the same on every run.
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

async function scoreChecks({ ok, load, root, have }) {
  const dir = path.join(root, 'assets/audio');
  const score = JSON.parse(fs.readFileSync(path.join(dir, 'score-levels.json'), 'utf8'));
  const M = await load('src/audio/musicState.js');
  const { AudioSystem, SOUND_DEFS } = await load('src/audio/AudioSystem.js');
  const { EventBus } = await load('src/core/EventBus.js');
  const BAR = M.BAR_SECONDS;

  // The files: each exists, is the one score-levels.json measured (by hash), and measures -20 +/- 1 LUFS again.
  console.log('score');
  let mp3Bytes = 0;
  for (const base of ['laning_theme', 'teamfight_stem', 'victory_sting', 'defeat_sting']) {
    for (const ext of ['mp3', 'ogg']) {
      const rel = `music/${base}.${ext}`, file = path.join(dir, rel), rec = score.files[rel];
      ok(fs.existsSync(file) && !!rec, `${rel} exists and score-levels.json measured it`);
      if (!fs.existsSync(file) || !rec) continue;
      const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      ok(hash === rec.sha256, `${rel} is the file score-levels.json measured`, 're-run tools/music/make-music.mjs');
      if (ext === 'mp3') mp3Bytes += fs.statSync(file).size;
      if (!have) continue;
      const m = measure(file);
      ok(Math.abs(m.lufs - SCORE_TARGET) <= SCORE_BAND_DB, `${rel}: ${SCORE_TARGET} +/- ${SCORE_BAND_DB} LUFS`, `got ${m.lufs}`);
      ok(m.truePeak <= -1, `${rel}: true peak at or below -1 dBTP`, `got ${m.truePeak}`);
    }
  }
  ok(mp3Bytes < SCORE_MP3_MAX_BYTES, `the score's MP3s total under ${SCORE_MP3_MAX_BYTES} bytes`, `got ${mp3Bytes}`);
  console.log(`  score MP3s: ${mp3Bytes} bytes`);

  // One bar grid: the theme is 64 bars of 92 bpm 4/4, and two passes of the 32-bar 138 bpm 6/4 stem are one theme pass.
  const theme = score.files['music/laning_theme.mp3']?.join, stem = score.files['music/teamfight_stem.mp3']?.join;
  const fs44 = 44100;
  ok(theme && Math.abs(theme.lengthSamples / fs44 - M.THEME_BARS * BAR) <= 0.005, 'the theme loop is 64 bars at 92 bpm, within 5 ms', `${theme?.lengthSamples} samples`);
  ok(stem && theme && 2 * stem.lengthSamples === theme.lengthSamples, 'two stem loops are exactly one theme loop, to the sample (no drift)', `${2 * stem?.lengthSamples} vs ${theme?.lengthSamples} samples`);
  ok(Math.abs(6 * 60 / 138 - BAR) < 1e-12, 'a 6/4 bar at 138 bpm lasts exactly a 4/4 bar at 92 bpm');

  // The game plays these files, and no longer the two CC0 tracks (which stay in the folder, unused).
  ok(M.SCORE_FILES.theme === 'music/laning_theme' && M.SCORE_FILES.stem === 'music/teamfight_stem', 'the score plays the laning theme and the teamfight stem');
  ok(SOUND_DEFS.victory.files?.[0] === 'music/victory_sting.mp3' && SOUND_DEFS.victory.bus === 'music', 'the victory cue is the victory sting, on the music bus', JSON.stringify(SOUND_DEFS.victory));
  ok(SOUND_DEFS.defeat.files?.[0] === 'music/defeat_sting.mp3' && SOUND_DEFS.defeat.bus === 'music', 'the defeat cue is the defeat sting, on the music bus', JSON.stringify(SOUND_DEFS.defeat));
  const src = fs.readFileSync(path.join(root, 'src/audio/AudioSystem.js'), 'utf8');
  ok(!/['"`]music\/(town_theme|battle_theme_a)\.mp3['"`]/.test(src), 'AudioSystem.js no longer names the two CC0 tracks');
  ok(fs.existsSync(path.join(dir, 'music/town_theme.mp3')) && fs.existsSync(path.join(dir, 'music/battle_theme_a.mp3')), 'the two CC0 tracks are still in the folder');

  // The offline mix: each announcer clip at its game gain (integrated) against the loudest 400 ms of the music at the
  // game's default music volume, ducked under the voice, in each segment (theme calm, theme in a fight, the bridge).
  if (have) {
    const set = new AudioSystem({}).settings;
    const db = (g) => 20 * Math.log10(g);
    const T = path.join(dir, `${M.SCORE_FILES.theme}.mp3`), S = path.join(dir, `${M.SCORE_FILES.stem}.mp3`);
    let music = -Infinity;
    for (const [seg, st] of [['theme', 'laning'], ['theme', 'fight'], ['bridge', 'fight']]) {
      const g = M.gainsFor(seg, st), k = set.music * M.VOICE_DUCK;
      const r = g.stem > 0 && g.theme > 0
        ? graphLoudness(['-i', T, '-stream_loop', '1', '-i', S], `[0]volume=${g.theme * k}[a];[1]volume=${g.stem * k}[b];[a][b]amix=inputs=2:normalize=0:duration=first`)
        : graphLoudness(['-i', g.theme > 0 ? T : S], `[0]volume=${(g.theme || g.stem) * k}`);
      console.log(`  music under the voice, ${seg} ${st}: loudest 400 ms ${r.maxM.toFixed(1)} LUFS`);
      music = Math.max(music, r.maxM);
    }
    let quiet = { lufs: Infinity };
    for (const [name, def] of Object.entries(SOUND_DEFS)) {
      if (!name.startsWith('ann_')) continue;
      for (const f of def.files) {
        const l = measure(path.join(dir, f)).lufs + db(def.vol * set.voice);
        if (l < quiet.lufs) quiet = { lufs: l, name };
      }
    }
    const gap = quiet.lufs - music;
    console.log(`  quietest announcer line ${quiet.name} ${quiet.lufs.toFixed(1)} LUFS, ${gap.toFixed(1)} dB over the music`);
    ok(gap >= ANNOUNCER_OVER_MUSIC_DB, `every announcer line is at least ${ANNOUNCER_OVER_MUSIC_DB} dB over the music`, `${quiet.name}: ${gap.toFixed(2)} dB`);
    for (const [sting, line] of [['victory', 'ann_win'], ['defeat', 'ann_lose']]) {
      if (!SOUND_DEFS[sting].files) continue; // already failed above
      // the sting is on the music bus itself, not under the duck
      const s = graphLoudness(['-i', path.join(dir, SOUND_DEFS[sting].files[0])], `[0]volume=${SOUND_DEFS[sting].vol * set.music}`);
      const v = measure(path.join(dir, SOUND_DEFS[line].files[0])).lufs + db(SOUND_DEFS[line].vol * set.voice);
      ok(v - s.maxM >= ANNOUNCER_OVER_MUSIC_DB, `${line} is at least ${ANNOUNCER_OVER_MUSIC_DB} dB over the ${sting} sting`, `${(v - s.maxM).toFixed(2)} dB`);
    }
  }

  // The fight flag.
  const hero = { alive: true, team: 'sunward', position: { x: 0, z: 0 } };
  const foe = (x, extra = {}) => ({ alive: true, team: 'duskward', position: { x, z: 0 }, ...extra });
  ok(M.fightFlag({ hero, heroes: [hero, foe(10), foe(-12)] }), 'two enemy heroes within 16 units: a fight');
  ok(!M.fightFlag({ hero, heroes: [hero, foe(10)] }), 'one enemy hero within 16 units: not a fight');
  ok(!M.fightFlag({ hero, heroes: [hero, foe(10), foe(17)] }), 'a second enemy hero 17 units off: not a fight');
  ok(!M.fightFlag({ hero, heroes: [hero, foe(10), foe(5, { alive: false })] }), 'a dead enemy hero does not count');
  ok(!M.fightFlag({ hero, heroes: [hero, foe(10), foe(5, { data: { isIllusion: true } })] }), 'an illusion does not count');
  ok(M.fightFlag({ hero, heroes: [hero], gameTime: 10, lastHitAt: 7.1 }), 'hurt by an enemy hero 2.9 s ago: a fight');
  ok(!M.fightFlag({ hero, heroes: [hero], gameTime: 10, lastHitAt: 6.9 }), 'hurt 3.1 s ago: not a fight');
  ok(!M.fightFlag({ hero: { ...hero, alive: false }, heroes: [foe(1), foe(2)] }), 'no fight while the player is dead');
  ok(M.fightFlag({ hero, heroes: [hero], gameTime: 10, lastDealtAt: 7.1 }), 'the player hurt an enemy hero 2.9 s ago: a fight');
  ok(!M.fightFlag({ hero, heroes: [hero], gameTime: 10, lastDealtAt: 6.9 }), 'the player hurt an enemy hero 3.1 s ago: not a fight');
  const enemyHero = { kind: 'hero', team: 'duskward' };
  ok(M.heroBehind(enemyHero) === enemyHero && M.heroBehind({ kind: 'creep', owner: enemyHero }) === enemyHero
    && M.heroBehind({ kind: 'hero', data: { illusionOf: enemyHero } }) === enemyHero && M.heroBehind({ kind: 'creep' }) === null,
  'heroBehind: the hero, its summon, its illusion; a creep is nobody');
  ok(M.nextBarLine(10, 10) === 10 && Math.abs(M.nextBarLine(10, 10.01) - (10 + BAR)) < 1e-9 && Math.abs(M.nextBarLine(10, 10 + 2 * BAR) - (10 + 2 * BAR)) < 1e-9,
    'nextBarLine: on a bar line it is that bar, just past it the next');

  ok(M.MIN_STATE_SECONDS === 8, 'a music state lasts at least 8 s (AU06)', `got ${M.MIN_STATE_SECONDS}`);

  // The director, driven by a scripted flag: a fight at 20.3 s lands on the next bar line; the calm that follows
  // 2.7 s later waits out the 8 s minimum and then lands on a bar line too.
  {
    const d = new M.MusicDirector({ rand: () => 0.5 });
    const acts = [];
    acts.push(...d.start(0));
    const flag = (t) => t >= 20.3 && t < 23;
    for (let t = 0; t <= 60; t = Math.round((t + 0.05) * 100) / 100) for (const a of d.update(t, flag(t))) acts.push({ ...a, t });
    const g = acts.filter((a) => a.type === 'gains');
    const onGrid = (at) => Math.abs((at / BAR) - Math.round(at / BAR)) < 1e-6;
    ok(g.length === 2, 'a fight and its end: two crossfades', JSON.stringify(g.map((a) => [a.t, a.at])));
    ok(g[0] && g[0].gains.stem === M.GAIN.stem && g[0].at >= 20.3 && g[0].at - 20.3 <= BAR && onGrid(g[0].at), 'the stem comes in on the first bar line after the fight starts', JSON.stringify(g[0]));
    ok(g[1] && g[1].gains.stem === 0 && g[1].at - g[0].at >= M.MIN_STATE_SECONDS && g[1].at - (g[0].at + M.MIN_STATE_SECONDS) <= BAR && onGrid(g[1].at),
      'the fight state lasts 8 s, then the stem goes on the next bar line', JSON.stringify(g[1]));
  }

  // A fight that runs past the end of a theme pass gets the bridge; when it ends mid-bridge the theme comes back on
  // the bar and runs to the theme buffer's loop point (bar 64, a phrase end), where the pad takes over.
  {
    const d = new M.MusicDirector({ rand: () => 0.5 });
    d.start(0);
    const T = M.THEME_BARS * BAR, acts = [];
    const flag = (t) => t >= 150 && t < 200;
    for (let t = 0; t <= 400; t = Math.round((t + 0.05) * 100) / 100) for (const a of d.update(t, flag(t))) acts.push({ ...a, grid: d.gridStart });
    const inter = acts.find((a) => a.type === 'interlude');
    const pieces = d.pieces.map((p) => p.piece).join(' ');
    ok(/^theme bridge theme interlude/.test(pieces), 'a fight past the pass end: theme, bridge, theme, interlude', pieces);
    ok(inter && Math.abs((inter.at - inter.grid) / T - Math.round((inter.at - inter.grid) / T)) < 1e-9 && inter.at - 200 >= M.MIN_RETURN_BARS * BAR,
      'the theme back from a bridge fades into the pad at the buffer\'s loop point', JSON.stringify(inter && { at: inter.at, grid: inter.grid, loops: (inter.at - inter.grid) / T }));
  }
  // And a fight that outlasts the whole bridge: the theme comes back at the bridge's end (loop bar 33) and still
  // fades into the pad at the loop point once the fight is over.
  {
    const d = new M.MusicDirector({ rand: () => 0.5 });
    d.start(0);
    const T = M.THEME_BARS * BAR, acts = [];
    const flag = (t) => t >= 150 && t < 300;
    for (let t = 0; t <= 500; t = Math.round((t + 0.05) * 100) / 100) for (const a of d.update(t, flag(t))) acts.push({ ...a, grid: d.gridStart });
    const inter = acts.find((a) => a.type === 'interlude');
    const pieces = d.pieces.map((p) => p.piece).join(' ');
    const bridgeEnd = d.pieces[2]?.at;
    ok(/^theme bridge theme interlude/.test(pieces) && Math.abs(bridgeEnd - (T + M.STEM_BARS * BAR)) < 1e-6, 'a fight through the whole bridge: the theme returns at the bridge\'s end', `${pieces} at ${bridgeEnd}`);
    ok(inter && Math.abs((inter.at - inter.grid) / T - Math.round((inter.at - inter.grid) / T)) < 1e-9,
      'and the fade into the pad after it is at the buffer\'s loop point', JSON.stringify(inter && { at: inter.at, loops: (inter.at - inter.grid) / T }));
  }
  // The interlude's end honours the 8 s minimum: a fight flag 2 s into a state does not start the theme with the stem.
  {
    const d = new M.MusicDirector({ rand: () => 0.5 });
    d.start(0);
    Object.assign(d, { segment: 'interlude', state: 'laning', stateSince: 98, segmentEnd: 100, pending: null });
    const [a] = d.update(100, true);
    ok(a?.type === 'start' && a.gains.stem === 0 && d.state === 'laning', 'the interlude ends 2 s into the calm: the theme starts calm though the flag says fight', JSON.stringify(a));
    const later = [];
    for (let t = 100.05; t <= 112; t = Math.round((t + 0.05) * 100) / 100) later.push(...d.update(t, true));
    const g = later.find((x) => x.type === 'gains');
    ok(g && g.gains.stem > 0 && g.at >= 98 + M.MIN_STATE_SECONDS && g.at - (98 + M.MIN_STATE_SECONDS) <= BAR, 'and the stem comes in on the first bar line once the 8 s are up', JSON.stringify(g));
  }

  // A 40-minute match: calm spells of 20 to 150 s, fights of 3 to 40 s, and one long fight of 200 s (a theme pass
  // ends inside it, so the bridge plays). No segment follows itself; the state follows the flag within one bar
  // whenever the 8 s minimum allows; every crossfade is on a bar line of the running grid; no state is shorter
  // than 8 s.
  {
    const rand = seeded(1109);
    const spans = [];
    for (let t = 0, fight = false, n = 0; t < 2400; fight = !fight, n++) {
      const len = fight ? (n === 9 ? 200 : 3 + rand() * 37) : 20 + rand() * 130;
      spans.push({ from: t, to: t + len, fight });
      t += len;
    }
    const flagAt = (t) => spans.find((s) => t >= s.from && t < s.to)?.fight ?? false;
    const d = new M.MusicDirector({ rand: seeded(7) });
    d.start(0);
    const dt = 1 / 30;
    let late = 0, offGrid = 0, offLoop = 0, short = 0, lastFlip = 0, prevFlag = false, lastState = d.state, lastStateAt = 0, worst = 0;
    for (let i = 1; i * dt <= 2400; i++) {
      const t = i * dt, f = flagAt(t);
      if (f !== prevFlag) { prevFlag = f; lastFlip = t; }
      for (const a of d.update(t, f)) {
        if (a.type === 'gains' && Math.abs((a.at - d.gridStart) / BAR - Math.round((a.at - d.gridStart) / BAR)) > 1e-6) offGrid++;
        const loops = (a.at - d.gridStart) / (M.THEME_BARS * BAR);
        if (a.type === 'interlude' && Math.abs(loops - Math.round(loops)) > 1e-6) offLoop++;
      }
      if (d.state !== lastState) { if (d.stateSince - lastStateAt < M.MIN_STATE_SECONDS - 1e-6) short++; lastState = d.state; lastStateAt = d.stateSince; }
      const want = f ? 'fight' : 'laning';
      // how long the state has disagreed with a flag that has held still, beyond what the 8 s minimum explains
      if (d.state !== want) {
        const owed = t - Math.max(lastFlip, lastStateAt + M.MIN_STATE_SECONDS);
        if (owed > worst) worst = owed;
        if (owed > BAR + M.LOOKAHEAD_SECONDS + dt) late++;
      }
    }
    const seq = d.pieces.map((p) => p.piece);
    const repeats = seq.filter((p, i) => i > 0 && p === seq[i - 1]).length;
    console.log(`  40-minute match: ${spans.filter((s) => s.fight).length} fights, ${seq.length} segments (${['theme', 'bridge', 'interlude'].map((k) => `${seq.filter((p) => p === k).length} ${k}`).join(', ')}), worst lag ${worst.toFixed(2)} s`);
    ok(repeats === 0, 'in a 40-minute match no piece plays twice in a row', seq.join(' '));
    ok(seq.includes('theme') && seq.includes('interlude') && seq.includes('bridge'), 'the 40-minute match reaches the theme, the interlude and the bridge', seq.join(' '));
    ok(late === 0, 'the state follows the fight flag within one bar, once 8 s in a state have passed', `${late} late frames, worst ${worst.toFixed(2)} s`);
    ok(offGrid === 0, 'every crossfade in the 40-minute match lands on a bar line', `${offGrid} off the grid`);
    ok(offLoop === 0, 'every fade into the pad in the 40-minute match is at the theme buffer\'s loop point', `${offLoop} mid-loop`);
    ok(short === 0, 'no state in the 40-minute match lasts under 8 s', `${short} short`);
  }

  // AudioSystem drives the director from the live game: scripted heroes walk up to the player and away, an enemy hero
  // hits him, a creep hits him. The spies record the crossfades AudioSystem schedules.
  {
    const bus = new EventBus();
    const me = { kind: 'hero', alive: true, team: 'sunward', position: { x: 0, z: 0 } };
    const e1 = { kind: 'hero', alive: true, team: 'duskward', position: { x: 60, z: 0 } };
    const e2 = { kind: 'hero', alive: true, team: 'duskward', position: { x: 70, z: 0 } };
    const game = { bus, player: { hero: me, team: 'sunward' }, heroes: [me, e1, e2], time: 0, running: true, matchOver: false };
    const a = new AudioSystem(game);
    a._hookBus();
    const ctx = { state: 'running', currentTime: 0 };
    a.ctx = ctx;
    const ramps = [], starts = [];
    a._loadScore = async () => { a.music.buffers = { theme: { duration: M.THEME_BARS * BAR }, stem: { duration: M.STEM_BARS * BAR } }; return true; };
    a._startScore = (at, gains) => starts.push({ at, gains });
    a._rampScore = (at, gains) => ramps.push({ at, gains, t: ctx.currentTime });
    a._fadeScore = () => {};
    a._pad = () => ({ stop() {} });
    a.music.nextAt = 0;
    a._musicTick();
    await new Promise((r) => setTimeout(r, 0));
    const grid = starts[0]?.at;
    ok(starts.length === 1 && a.music.director, 'the score starts once its files are in');
    const creep = { kind: 'creep', alive: true, team: 'duskward', position: { x: 3, z: 0 } };
    for (let t = 0.05; t <= 140; t = Math.round((t + 0.05) * 100) / 100) {
      ctx.currentTime = t; game.time = t;
      e1.position.x = t >= 30 && t < 50 ? 8 : 60;
      e2.position.x = t >= 30 && t < 50 ? -9 : 70;
      if (t >= 70 && t <= 72 && Math.abs(t * 2 - Math.round(t * 2)) < 1e-6) bus.emit('unit:damaged', { unit: me, source: e1, amount: 40 });
      if (t >= 90 && t <= 95 && Math.abs(t - Math.round(t)) < 1e-6) bus.emit('unit:damaged', { unit: me, source: { kind: 'creep', team: 'duskward' }, amount: 20 });
      if (t >= 100 && t <= 101 && Math.abs(t * 2 - Math.round(t * 2)) < 1e-6) bus.emit('unit:damaged', { unit: e1, source: me, amount: 60 });
      if (t >= 118 && t <= 125 && Math.abs(t - Math.round(t)) < 1e-6) bus.emit('unit:damaged', { unit: creep, source: me, amount: 60 });
      a._musicTick();
    }
    const onGrid = (at) => Math.abs((at - grid) / BAR - Math.round((at - grid) / BAR)) < 1e-6;
    const [r1, r2, r3, r4, r5, r6, ...rest] = ramps;
    console.log(`  AudioSystem crossfades at ${ramps.map((r) => `${r.at.toFixed(2)} (stem ${r.gains.stem})`).join(', ')}`);
    ok(r1 && r1.gains.stem > 0 && r1.at >= 30 && r1.at - 30 <= BAR && onGrid(r1.at), 'two enemy heroes walk up: the stem comes in on the next bar line', JSON.stringify(r1));
    ok(r2 && r2.gains.stem === 0 && r2.at >= 50 && r2.at - 50 <= BAR && onGrid(r2.at), 'they walk away: the stem goes on the next bar line', JSON.stringify(r2));
    ok(r3 && r3.gains.stem > 0 && r3.at >= 70 && r3.at - 70 <= BAR && onGrid(r3.at), 'an enemy hero hits the player: the stem comes in on the next bar line', JSON.stringify(r3));
    ok(r4 && r3 && r4.gains.stem === 0 && r4.at - r3.at >= M.MIN_STATE_SECONDS && r4.at - (r3.at + M.MIN_STATE_SECONDS) <= BAR && onGrid(r4.at),
      'the hits stop (the last at 72 s holds the flag to 75 s): the stem goes on the first bar line 8 s into the fight', JSON.stringify(r4));
    ok(r5 && r5.gains.stem > 0 && r5.at >= 100 && r5.at - 100 <= BAR && onGrid(r5.at), 'the player hits an enemy hero: the stem comes in on the next bar line', JSON.stringify(r5));
    ok(r6 && r6.gains.stem === 0 && r6.at - r5.at >= M.MIN_STATE_SECONDS && r6.at - (r5.at + M.MIN_STATE_SECONDS) <= BAR, 'and goes 8 s into the fight, on a bar line', JSON.stringify(r6));
    ok(rest.length === 0, 'a creep hitting the player, or the player hitting a creep, is not a fight', JSON.stringify(rest));
    ok(a._heroDealtAt === 101, 'the last hit the player dealt an enemy hero is what the flag remembers', `got ${a._heroDealtAt}`);
    ok(a._heroHitAt === 72, 'the last enemy-hero hit is what the flag remembers', `got ${a._heroHitAt}`);
  }

  // _rampScore: the crossfade starts on the bar line and lasts one beat, on the theme's and the stem's gains.
  {
    const calls = [];
    const param = (k) => ({ value: 0, cancelAndHoldAtTime: (t) => calls.push([k, 'hold', t]), linearRampToValueAtTime: (v, t) => calls.push([k, 'ramp', v, t]) });
    const fake = { music: { theme: { gain: { gain: param('theme') } }, stem: { gain: { gain: param('stem') } } } };
    AudioSystem.prototype._rampScore.call(fake, 10, { theme: 0.6, stem: 0.75 });
    const want = [['theme', 'hold', 10], ['theme', 'ramp', 0.6, 10 + M.XFADE_SECONDS], ['stem', 'hold', 10], ['stem', 'ramp', 0.75, 10 + M.XFADE_SECONDS]];
    ok(JSON.stringify(calls) === JSON.stringify(want), '_rampScore holds each gain at the bar line and ramps over one beat', JSON.stringify(calls));
  }

  // _startScore: both sources loop from one start time, and the stem's loopEnd is exactly half the theme's duration.
  {
    const made = [];
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} });
    const fake = {
      ctx: { createGain: () => ({ gain: param(), connect() {} }), createBufferSource: () => { const s = { connect() {}, start(at) { s.at = at; } }; made.push(s); return s; } },
      musicOut: {}, music: { buffers: { theme: { duration: 166.9566 }, stem: { duration: 83.47 } } },
    };
    AudioSystem.prototype._startScore.call(fake, 12, { theme: 0.8, stem: 0 });
    const [th, st] = made;
    ok(th?.loop && st?.loop && th.at === 12 && st.at === 12, 'the theme and the stem loop and start together', JSON.stringify(made));
    ok(st?.loopStart === 0 && st?.loopEnd === 166.9566 / 2 && th?.loopEnd === undefined, 'the stem loops at exactly half the theme (its loopEnd), not at its own end', JSON.stringify(st));
  }

  // The announcer ducks the music: _play of an ann_ line calls _duckMusicForVoice, a sound effect does not.
  {
    globalThis.AudioBuffer ??= class AudioBuffer {};
    const node = () => ({ gain: { value: 0, setTargetAtTime() {}, cancelScheduledValues() {} }, playbackRate: { value: 1 }, connect(x) { return x ?? node(); }, disconnect() {}, start() {}, stop() {} });
    const a = new AudioSystem({ bus: new EventBus() });
    a.ctx = { state: 'running', currentTime: 5, createGain: node, createBufferSource: node };
    a.buses = { voice: node(), sfx: node(), ui: node(), music: node() };
    a.reverbSend = node();
    const buf = Object.assign(new AudioBuffer(), { duration: 1.1 });
    a.buffers.set('announcer/fight_0.ogg', buf);
    a.buffers.set('sfx/chop.ogg', buf);
    const ducks = [];
    a._duckMusicForVoice = (t, dur) => ducks.push([t, dur]);
    const real = globalThis.setTimeout;
    globalThis.setTimeout = () => 0; // _play's cleanup timer
    try {
      a.play('ann_fight');
      a.play('crit');
    } finally { globalThis.setTimeout = real; }
    ok(ducks.length === 1 && ducks[0][0] === 5 && Math.abs(ducks[0][1] - 1.1) < 0.05, 'an announcer line ducks the music for its length; a sound effect does not', JSON.stringify(ducks));
  }
}
