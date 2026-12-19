// node test/sound.mjs
//
// MER-207 (AU01): the Sound switch plays real CC0 desk sounds. Three parts.
//   1. The manifest: every file exists, is MP3, is CC0, and is short; the licence text sits beside them.
//   2. js/ui/sound.js with a stand-in Web Audio: nothing is fetched or made while Sound is off or before
//      the first press, one load after both, a toggle off silences and a toggle on restores.
//   3. The page, in a browser on port 8194: a spy on `sound.play` sees each wired moment fire once with
//      Sound on, and nothing with Sound off or before the first press. The files are asserted, not heard.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, eq, ok, done } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIR = path.join(ROOT, 'assets', 'sound');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const { createSound } = await import(pathToFileURL(path.join(ROOT, 'js', 'ui', 'sound.js')).href);

// The moments the page wires (desk.js) and the id each one plays.
const WIRED = ['stamp', 'coins', 'page', 'bowl', 'letter', 'home'];

/** True when the bytes start an MP3: an ID3 tag, or a frame sync (11 set bits) with MPEG layer III. */
export function isMp3(buf) {
  if (buf.length < 4) return false;
  if (buf.toString('latin1', 0, 3) === 'ID3') return true;
  return buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && ((buf[1] >> 1) & 3) === 1;
}

/** Every problem found, as strings; an empty list is a pass. */
export function check(m, dir) {
  const bad = [];
  const ids = new Set(), files = new Set();
  if (!Array.isArray(m) || !m.length) return ['the manifest is not a list with entries'];
  for (const e of m) {
    const at = e.id ?? e.file ?? '(no id)';
    if (typeof e.id !== 'string' || !e.id) bad.push(`${at}: no id`);
    if (ids.has(e.id)) bad.push(`${at}: duplicate id`);
    ids.add(e.id); files.add(e.file);
    const s = e.source ?? {};
    for (const k of ['library', 'libraryId', 'title', 'author']) if (typeof s[k] !== 'string' || !s[k].trim()) bad.push(`${at}: source.${k} is missing`);
    if (s.licence !== 'CC0') bad.push(`${at}: licence is "${s.licence}", not CC0`);
    if (/https?:|www\./i.test(JSON.stringify(e))) bad.push(`${at}: a web address is in the entry`);
    if (typeof e.use !== 'string' || !e.use.trim()) bad.push(`${at}: no use`);
    const limit = e.id === 'bowl' ? 4 : 2;
    if (!(e.seconds > 0) || e.seconds > limit) bad.push(`${at}: ${e.seconds} s is over its ${limit} s`);
    let buf;
    try { buf = fs.readFileSync(path.join(dir, e.file)); } catch { bad.push(`${at}: file ${e.file} is missing`); continue; }
    if (!e.file.endsWith('.mp3') || !isMp3(buf)) bad.push(`${at}: ${e.file} is not an MP3`);
    // 96 kbps mono is 12,000 bytes a second, so the size says whether the listed length is the file's own (a frame of slack each side)
    const est = buf.length * 8 / 96000;
    if (Math.abs(est - e.seconds) > 0.25) bad.push(`${at}: the file is about ${est.toFixed(2)} s, the entry says ${e.seconds}`);
  }
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.mp3') && !files.has(f)) bad.push(`${f}: an MP3 in the folder with no manifest entry`);
  return bad;
}

// ---- 1. the manifest

test('every manifest file exists, is an MP3, is CC0, is short, and names its pack and file', () => {
  const bad = check(manifest, DIR);
  ok(bad.length === 0, bad.join('\n  '));
});
test('the manifest carries every id the page plays, and the Kenney pack and file as libraryId', () => {
  const ids = manifest.map(e => e.id);
  for (const id of WIRED) ok(ids.includes(id), `no file for "${id}"`);
  for (const e of manifest) {
    eq(e.source.library, 'Kenney', e.id);
    ok(/^(RPG Audio|Impact Sounds|Interface Sounds)\/[A-Za-z0-9_]+\.ogg$/.test(e.source.libraryId), `${e.id}: libraryId "${e.source.libraryId}" is not pack/file`);
  }
});
test('Kenney\'s licence text sits beside the files and names CC0', () => {
  const t = fs.readFileSync(path.join(DIR, 'LICENSE.txt'), 'utf8');
  ok(/Creative Commons Zero/.test(t) && /CC0/.test(t), 'LICENSE.txt does not name CC0');
  ok(!/https?:|www\./i.test(t), 'LICENSE.txt holds a web address');
});
test('the checker itself fails a bad entry: not CC0, a missing file, not an MP3, too long', () => {
  const good = manifest[0];
  const run = patch => check([{ ...good, ...patch, source: { ...good.source, ...(patch.source ?? {}) } }], DIR).filter(b => !/no manifest entry/.test(b)).length;
  eq(run({}), 0);
  ok(run({ source: { licence: 'CC-BY' } }) > 0, 'CC-BY passed');
  ok(run({ file: 'nothing.mp3' }) > 0, 'a missing file passed');
  ok(run({ file: 'manifest.json' }) > 0, 'a JSON file passed as an MP3');
  ok(run({ seconds: 2.5 }) > 0, 'a 2.5 s file passed');
});

// ---- 2. sound.js with a stand-in Web Audio

function rig({ on = false, bad = [] } = {}) {
  const log = { fetches: [], contexts: 0, resumes: 0, starts: [], stops: 0 };
  class Ctx {
    constructor() { log.contexts++; this.state = 'suspended'; this.currentTime = 10; this.destination = {}; }
    resume() { log.resumes++; this.state = 'running'; return Promise.resolve(); }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createBufferSource() {
      const s = { connect() {}, start: t => log.starts.push({ id: s.buffer.id, at: t }), stop: () => { log.stops++; }, onended: null };
      return s;
    }
    decodeAudioData(bytes, ok_) { const b = { id: bytes.id }; ok_(b); return Promise.resolve(b); }
  }
  const base = new URL('file:///x/sound/');
  const s = createSound({
    audio: Ctx, base,
    getJson: async u => { log.fetches.push(String(u)); return manifest; },
    getBytes: async u => {
      log.fetches.push(String(u));
      const f = path.basename(new URL(u).pathname);
      if (bad.includes(f)) throw new Error('404');
      return { id: manifest.find(e => e.file === f).id };
    },
  });
  const flags = { on };
  const page = { fns: [], addEventListener(type, fn) { this.fns.push([type, fn]); } };
  s.attach(() => flags.on, page);
  const press = (trusted = true) => { for (const [, fn] of page.fns.filter(([t]) => t === 'pointerdown')) fn({ isTrusted: trusted }); };
  return { s, log, flags, press };
}

test('Sound off: a press fetches nothing and makes no audio context', async () => {
  const r = rig({ on: false });
  r.press();
  await r.s.ready;
  eq([r.log.fetches.length, r.log.contexts], [0, 0]);
  eq(r.s.play('page'), false);
  eq(r.log.starts.length, 0);
});
test('Sound on but no press yet: nothing is fetched, nothing is made, nothing plays', async () => {
  const r = rig({ on: true });
  r.s.refresh();
  await r.s.ready;
  eq([r.log.fetches.length, r.log.contexts], [0, 0]);
  eq(r.s.cue('stamp'), false);
  eq(r.log.starts.length, 0);
});
test('a script\'s click is not a press', async () => {
  const r = rig({ on: true });
  r.press(false);
  await r.s.ready;
  eq([r.s.heard, r.log.fetches.length, r.log.contexts], [false, 0, 0]);
});
test('the first press with Sound on resumes the context and loads the manifest and each file once', async () => {
  const r = rig({ on: true });
  r.press();
  await r.s.ready;
  eq(r.log.contexts, 1);
  ok(r.log.resumes >= 1, 'ctx.resume() was not called on the press');
  eq(r.log.fetches.length, 1 + manifest.length, 'one manifest and one fetch per file');
  eq([...r.s.loaded].sort(), manifest.map(e => e.id).sort());
  r.press(); r.press(); await r.s.ready;
  eq(r.log.fetches.length, 1 + manifest.length, 'later presses fetch nothing more');
  eq(r.log.contexts, 1);
});
test('a loaded sound plays through the one gain, after its delay', async () => {
  const r = rig({ on: true });
  r.press(); await r.s.ready;
  eq(r.s.cue('bowl'), true);
  eq(r.s.cue('letter', { delay: 1.2 }), true);
  eq(r.log.starts, [{ id: 'bowl', at: 10 }, { id: 'letter', at: 11.2 }]);
  eq(r.s.cue('no-such-sound'), false);
});
test('turning Sound off silences what is playing and plays nothing; turning it on restores without a second fetch', async () => {
  const r = rig({ on: true });
  r.press(); await r.s.ready;
  r.s.cue('stamp'); r.s.cue('coins');
  const fetched = r.log.fetches.length;
  r.flags.on = false; r.s.refresh();
  eq(r.log.stops, 2, 'both playing sounds were stopped');
  eq(r.s.cue('page'), false);
  eq(r.log.starts.length, 2, 'nothing started while off');
  r.flags.on = true; r.s.refresh(); await r.s.ready;
  eq(r.s.cue('page'), true);
  eq(r.log.starts.length, 3);
  eq(r.log.fetches.length, fetched, 'restoring needs no fetch');
});
test('Sound turned on after the first press loads then, and not before', async () => {
  const r = rig({ on: false });
  r.press(); await r.s.ready;
  eq(r.log.fetches.length, 0);
  r.flags.on = true; r.s.refresh(); await r.s.ready;
  eq(r.log.fetches.length, 1 + manifest.length);
  eq(r.s.cue('home'), true);
});
test('a file that will not load is silent and the rest still play', async () => {
  const r = rig({ on: true, bad: ['coins.mp3'] });
  r.press(); await r.s.ready;
  eq(r.s.cue('coins'), false);
  eq(r.s.cue('stamp'), true);
});
test('no Web Audio at all is silence, not an error', async () => {
  const s = createSound({ audio: undefined, getJson: async () => manifest, getBytes: async () => ({}) });
  s.attach(() => true, { addEventListener(t, fn) { if (t === 'pointerdown') fn({ isTrusted: true }); } });
  await s.ready;
  eq(s.cue('page'), false);
});

// ---- 3. the page: the spy on sound.play

const { serve, launch, prepPage } = await import(pathToFileURL(path.join(ROOT, '..', '..', 'Tools', 'board-check', 'harness.mjs')).href);
const eng = await import(pathToFileURL(path.join(ROOT, 'js', 'engine', 'index.js')).href);
const { loadContent } = await import(pathToFileURL(path.join(ROOT, 'js', 'data.js')).href);
const { SAVE_VERSION } = await import(pathToFileURL(path.join(ROOT, 'js', 'engine', 'state.js')).href);
const content = eng.validateContent(await loadContent('cairo', { fs: await import('node:fs/promises') }));
const SEED = 1324, PORT = 8194;
const BASE = `http://127.0.0.1:${PORT}`;
const GAME = `${BASE}/Projects/Merchant/?test=1&seed=${SEED}`;
const FIRSTC = { 'opening-letter': 'begin', 'first-expedition': 'wait', 'linen-neighbour': 'keep' };

// plan of the first trip, as the journey suite makes it
const planFor = (s, stop) => {
  const home = content.city.home;
  const free = content.agents.filter(a => s.agents[a.id]?.hired && s.agents[a.id].where === home && !s.expeditions.some(x => x.agent === a.id));
  const route = eng.routeFor(s, content, stop)?.route.id;
  const plain = eng.suggestPlan(s, content, stop);
  if (plain) return plain;
  for (const a of free) { const p = route && eng.proposePlan(s, content, a.id, route); if (p && !p.why) return p; }
  return null;
};
const afterFirst = () => {
  let s = eng.newGame(content, { seed: SEED, length: 'acts', house: 'spice' });
  for (const p of s.desk) if (p.state === 'open') {
    s = eng.choose(s, content, p.id, FIRSTC[p.ref]);
    if (p.ref === 'first-expedition') s = eng.outfit(s, content, planFor(s, 'damascus'));
  }
  return s;
};
const answerAll = s => {
  for (const p of s.desk.filter(p => p.state === 'open')) {
    const c = eng.paperChoices(s, content, p.id).find(x => { try { eng.choose(s, content, p.id, x.id); return true; } catch { return false; } });
    if (c) s = eng.choose(s, content, p.id, c.id);
  }
  return s;
};
const open = s => s.desk.filter(p => p.state === 'open');
// the desk the season after `s` would open on, the engine's own
const homeBefore = () => {   // a state with every paper answered whose End the season opens a return paper
  let s = afterFirst();
  for (let i = 0; i < 12; i++) {
    s = answerAll(s);
    const e = eng.endSeason(s, content);
    if (open(e).some(p => p.kind === 'return')) return { before: s, after: e };
    s = e.phase === 'interlude' ? eng.openSeason(e, content) : e;
  }
  throw new Error('setup: no trip came home in 12 seasons');
};
const letterBefore = () => {
  const s = answerAll(afterFirst()), x = s.expeditions[0];
  s.post.push({ id: 'first-road-letter', kind: 'question', expedition: x.id, agent: x.agent, stop: 'damascus', standing: false, written: s.t, lag: 2, arrive: s.t + 1 });
  return { before: s, after: eng.endSeason(s, content) };
};
const interludeBefore = () => {   // the state at "Years pass": the page's Open the house plays the page turn
  let s = afterFirst();
  for (let i = 0; i < 30; i++) {
    s = answerAll(s);
    s = eng.endSeason(s, content);
    if (s.phase === 'interlude') return { state: s, after: eng.openSeason(s, content) };
  }
  throw new Error('setup: no interlude in 30 seasons');
};

// a desk whose first open paper has a choice that moves the money and another that does not
const moneyDesk = () => {
  let s = afterFirst();
  for (let i = 0; i < 20; i++) {
    s = answerAll(s);
    s = eng.endSeason(s, content);
    if (s.phase === 'interlude') s = eng.openSeason(s, content);
    const p = open(s)[0];
    if (!p || p.kind === 'return' || p.kind === 'lost') continue;
    const ok_ = id => { try { eng.choose(s, content, p.id, id); return true; } catch { return false; } };
    const ids = eng.paperChoices(s, content, p.id).map(c => c.id).filter(ok_);
    if (ids.some(id => eng.choose(s, content, p.id, id).money !== s.money) && ids.some(id => eng.choose(s, content, p.id, id).money === s.money)) return s;
  }
  throw new Error('setup: no desk with a paper that has both kinds of choice');
};

const server = await serve(PORT);
const browser = await launch();

/** A fresh page on `state` (or a new game when null), with the sound setting as given and the spy on `sound.play`. */
async function enter(state, { on }) {
  const page = await prepPage(browser, BASE, { width: 1366, height: 768, dsf: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource.*404/.test(m.text())) errors.push(m.text()); });
  await page.goto(GAME, { waitUntil: 'load' });
  await page.evaluate((st, v, sndOn) => {
    localStorage.clear();
    localStorage.setItem('merchant-settings', JSON.stringify({ sound: sndOn, largeText: false, reduceMotion: 'on', shortcuts: true, __v: 1 }));
    if (st) localStorage.setItem('merchant-save', JSON.stringify({ ...st, __v: v }));
  }, state ? JSON.parse(JSON.stringify(state)) : null, SAVE_VERSION, on);
  await page.goto(GAME + '#desk', { waitUntil: 'load' });
  await page.waitForSelector('#screen-desk, #screen-title', { timeout: 15000 }).catch(async e => {
    throw new Error(`${e.message} (page errors: ${errors.join(' | ') || 'none'}; page says: ${(await page.evaluate(() => document.body.innerText.slice(0, 160))).replace(/\s+/g, ' ')})`);
  });
  await page.evaluate(async () => {
    const { sound } = await import('/Projects/Merchant/js/ui/sound.js');
    window.__plays = [];
    const real = sound.play;
    sound.play = (id, o) => { window.__plays.push(id); return real(id, o); };
    window.__sound = sound;
  });
  return { page, errors, plays: () => page.evaluate(() => window.__plays.slice()), clear: () => page.evaluate(() => { window.__plays.length = 0; }) };
}
const trustedPress = page => page.mouse.click(2, 2);   // a real pointer press on the page, nowhere in particular
const loaded = page => page.evaluate(async () => { await window.__sound.ready; return window.__sound.loaded.length; });

// -- the moments, each with Sound on after a first press
// `wants` is what the page must announce, once each: the opening or closing it plays, and whatever the engine's own next desk holds
// (a letter, a trip come home). `must` is the one id the scenario exists to show.
const arrivalsOf = after => [...(open(after).some(p => p.kind === 'letter') ? ['letter'] : []), ...(open(after).some(p => p.kind === 'return') ? ['home'] : [])];
const scenarios = [
  { name: 'End the season plays the bowl once, and a trip come home plays its sound once', ...homeBefore(), act: p => p.click('#btn-end'), lead: ['bowl'], must: 'home' },
  { name: 'a letter arriving plays its sound once', ...letterBefore(), act: p => p.click('#btn-end'), lead: ['bowl'], must: 'letter' },
  { name: 'Open the house after the years pass plays the page turn once', before: interludeBefore().state, after: interludeBefore().after, act: p => p.click('#btn-open-house'), lead: ['page'], must: 'page' },
];
for (const sc of scenarios) {
  const wants = [...sc.lead, ...arrivalsOf(sc.after)];
  ok(wants.includes(sc.must), `setup: ${sc.name}: the engine's next desk does not hold what this case is about`);
  await test(`Sound on, after a press: ${sc.name}`, async () => {
    const t = await enter(sc.before, { on: true });
    await t.page.waitForSelector(sc.must === 'page' ? '#btn-open-house' : '#btn-end');
    await trustedPress(t.page);
    ok(await loaded(t.page) === manifest.length, 'the files were not loaded by the first press');
    await t.clear();
    await sc.act(t.page);
    await t.page.evaluate(() => new Promise(r => setTimeout(r, 150)));
    eq((await t.plays()).slice().sort(), wants.slice().sort());
    eq(t.errors, []);
    await t.page.close();
  });
}

await test('Sound on: answering a paper plays the stamp once, and the coins once when the money moved', async () => {
  const t = await enter(null, { on: true });
  // a new game from the title: the opening papers are on the desk
  await t.page.evaluate(() => localStorage.removeItem('merchant-save'));
  await t.page.goto(GAME, { waitUntil: 'load' });
  await t.page.evaluate(async () => { const { sound } = await import('/Projects/Merchant/js/ui/sound.js'); window.__plays = []; const r = sound.play; sound.play = (id, o) => { window.__plays.push(id); return r(id, o); }; window.__sound = sound; });
  await t.page.waitForSelector('#btn-new');
  await t.page.click('#btn-new');
  await t.page.click('#newgame-begin');
  await t.page.waitForSelector('#screen-desk .sheet-title');
  ok(await loaded(t.page) === manifest.length, 'the press that opened New game did not load the files');
  await t.clear();
  // the engine's side: which first choice moves money and which does not, on the same seed
  const s0 = eng.newGame(content, { seed: SEED, length: 'acts', house: 'spice' });
  const moves = (p, id) => eng.choose(s0, content, p.id, id).money !== s0.money;
  const paper = open(s0)[0];
  const ids = eng.paperChoices(s0, content, paper.id).map(c => c.id).filter(id => { try { eng.choose(s0, content, paper.id, id); return true; } catch { return false; } });
  const quiet = ids.find(id => !moves(paper, id));
  ok(quiet, 'setup: the first paper has a choice that leaves the money alone');
  await t.page.click(`#choice-${paper.id}-${quiet}`);
  await t.page.waitForSelector('.sheet[data-face="back"]');
  await t.page.evaluate(() => new Promise(r => setTimeout(r, 100)));
  eq(await t.plays(), ['stamp']);
  // a desk whose raised paper has a choice that moves the money and one that does not: one page each
  const m = moneyDesk(), mid = open(m)[0].id;
  const choicesOf = st => eng.paperChoices(st, content, mid).map(c => c.id).filter(id => { try { eng.choose(st, content, mid, id); return true; } catch { return false; } });
  const pay = choicesOf(m).find(id => eng.choose(m, content, mid, id).money !== m.money), none = choicesOf(m).find(id => eng.choose(m, content, mid, id).money === m.money);
  for (const [id, want] of [[pay, ['coins', 'stamp']], [none, ['stamp']]]) {
    const t2 = await enter(m, { on: true });
    await t2.page.waitForSelector('#screen-desk .sheet-title');
    await trustedPress(t2.page); await loaded(t2.page); await t2.clear();
    await t2.page.click(`#choice-${mid}-${id}`);
    await t2.page.waitForSelector('.sheet[data-face="back"]');
    await t2.page.evaluate(() => new Promise(r => setTimeout(r, 100)));
    eq((await t2.plays()).sort(), want, `choice ${id}`);
    await t2.page.close();
  }
  eq(t.errors, []);
  await t.page.close();
});

await test('Sound off: every moment is silent, and nothing is fetched from assets/sound', async () => {
  const x = homeBefore();
  const t = await enter(x.before, { on: false });
  const fetched = [];
  t.page.on('request', r => { if (r.url().includes('/assets/sound/')) fetched.push(r.url()); });
  await t.page.waitForSelector('#screen-desk');
  await trustedPress(t.page);
  await t.page.click('#btn-end');
  await t.page.evaluate(() => new Promise(r => setTimeout(r, 200)));
  eq(await t.plays(), []);
  eq(fetched, []);
  await t.page.close();
});

await test('Sound on but before the first press: a script\'s End the season plays nothing and fetches nothing; the first real press then loads', async () => {
  const x = homeBefore();
  const t = await enter(x.before, { on: true });
  const fetched = [];
  t.page.on('request', r => { if (r.url().includes('/assets/sound/')) fetched.push(r.url()); });
  await t.page.waitForSelector('#screen-desk');
  await t.page.evaluate(() => document.getElementById('btn-end').click());   // not a press: it has isTrusted false
  await t.page.evaluate(() => new Promise(r => setTimeout(r, 200)));
  eq(await t.plays(), [], 'a sound was asked for before any press');
  eq(fetched, [], 'a file was fetched before any press');
  await trustedPress(t.page);
  ok(await loaded(t.page) === manifest.length, 'the first real press did not load the files');
  ok(fetched.length === 1 + manifest.length, `${fetched.length} requests for sound files`);
  await t.page.close();
});

await test('the desk speaker silences and restores: off plays nothing, on plays again', async () => {
  const x = homeBefore();
  const t = await enter(x.before, { on: true });
  await t.page.waitForSelector('#btn-sound');
  eq(await t.page.$eval('#btn-sound', b => b.getAttribute('aria-pressed')), 'true');
  await t.page.click('#btn-sound');   // off (this press is also the first)
  eq(await t.page.$eval('#btn-sound', b => b.getAttribute('aria-pressed')), 'false');
  eq(await t.page.evaluate(() => window.__merchant.settings.sound), false);
  await t.clear();
  await t.page.click('#btn-end');
  await t.page.evaluate(() => new Promise(r => setTimeout(r, 150)));
  eq(await t.plays(), [], 'the speaker is off and a sound was asked for');
  await t.page.click('#btn-sound');   // on
  eq(await t.page.$eval('#btn-sound', b => b.getAttribute('aria-pressed')), 'true');
  ok(await loaded(t.page) === manifest.length, 'turning Sound on did not load the files');
  // answer something on the new desk: it must sound again
  const press = (await t.page.$('.sheet .choice:not([aria-disabled="true"])')) ? '.sheet .choice:not([aria-disabled="true"])' : '#btn-next';
  await t.clear();
  await t.page.click(press);
  await t.page.evaluate(() => new Promise(r => setTimeout(r, 150)));
  ok((await t.plays()).includes('stamp'), 'the stamp did not come back when the speaker went on');
  eq(t.errors, []);
  await t.page.close();
});

await test('the Settings switch is the same switch: off by default, on loads the files', async () => {
  const t = await enter(null, { on: false });
  await t.page.evaluate(() => localStorage.clear());
  await t.page.goto(GAME, { waitUntil: 'load' });
  await t.page.waitForSelector('#screen-title');
  eq(await t.page.evaluate(() => window.__merchant.settings.sound), false, 'Sound starts off');
  await t.page.click('#btn-settings');
  await t.page.waitForSelector('#set-sound');
  eq(await t.page.$eval('#set-sound', i => i.checked), false);
  await t.page.click('#set-sound');
  eq(await t.page.evaluate(() => window.__merchant.settings.sound), true);
  await t.page.evaluate(async () => { const { sound } = await import('/Projects/Merchant/js/ui/sound.js'); await sound.ready; });
  ok(await t.page.evaluate(async () => { const { sound } = await import('/Projects/Merchant/js/ui/sound.js'); return sound.loaded.length; }) === manifest.length, 'the Settings switch did not load the files');
  await t.page.close();
});

await browser.close();
server.close?.();
await done();
