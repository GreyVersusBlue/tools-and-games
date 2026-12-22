// node test/audio-browser.mjs
//
// Blue Hour Trail's ending at the lookout and its music slider (AU24), in real
// Chromium through ?debug. The soundscape's arriveLookout / leaveLookout are
// wrapped so every call is recorded (a spy on the module, not a listener):
// walking to the bench must arrive once however many frames the walker stands
// there, leaving must end the visit, walking back must start another, the real
// audio clock must carry the drone's third up a semitone in 6 s and then play
// one note, and a mute must make the whole thing silent. The slider is driven
// with the keyboard like a visitor would: it moves, persists, survives a
// reload, scales the music stage, and does not turn the camera. Exits non-zero
// on any failure (#13).

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { serve, launch, prepPage } =
  await import(pathToFileURL(path.join(HERE, '..', '..', '..', 'Tools', 'board-check', 'harness.mjs')).href);

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
  return cond;
};
const group = name => console.log(`\n${name}`);

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const URL = `${BASE}/Projects/blue-hour-trail/?debug`;
const browser = await launch();

const boot = async (page, { reload = false } = {}) => {
  if (reload) await page.reload({ waitUntil: 'load' });
  else await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('#scene');
  await page.waitForFunction(() => typeof window.__bh?.audio?.arriveLookout === 'function');
};
const start = async page => {
  await page.click('#overlay');
  await page.waitForSelector('#overlay.hidden', { state: 'attached' });
  await page.waitForFunction(() => window.__bh.audio.ctx?.state === 'running');
};
const frames = (page, n) => page.evaluate(n => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

try {
  const page = await prepPage(browser, BASE, { width: 640, height: 400, dsf: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await boot(page);
  await start(page);
  await page.evaluate(() => {
    const a = window.__bh.audio, calls = { arrive: 0, leave: 0, arriveRet: [] };
    window.__spy = calls;
    const ra = a.arriveLookout.bind(a), rl = a.leaveLookout.bind(a);
    // Every frame's (audio seconds since the arrival call, resolution reported): the clock is the audio clock, so a slow software-GL frame rate cannot skew it.
    calls.samples = [];
    const ru = a.update.bind(a);
    a.update = (dt, st) => { ru(dt, st); if (a._res && a._res.dir > 0) calls.samples.push([a.ctx.currentTime - a._res.t0, a.musicState().resolve, a.musicState().thirdCents]); };
    a.arriveLookout = () => { calls.arrive++; const r = ra(); calls.arriveRet.push(r); return r; };
    a.leaveLookout = () => { calls.leave++; return rl(); };
  });
  const spy = () => page.evaluate(() => ({ ...window.__spy }));
  const music = () => page.evaluate(() => window.__bh.music());
  const layout = await page.evaluate(() => window.__bh.layout());
  const bench = layout.bench;
  const far = await page.evaluate(() => { const t = window.__bh.trail(); return t[Math.floor(t.length / 2)]; });

  group('walking up fires nothing; the bench fires once');
  await page.evaluate(p => window.__bh.teleport(p.x, p.z), far);
  await frames(page, 30);
  ok((await spy()).arrive === 0, 'the middle of the trail: no arrival');
  await page.evaluate(b => window.__bh.teleport(b.x, b.z), bench);
  await frames(page, 90);
  let s = await spy();
  ok(s.arrive === 1 && s.arriveRet[0] === true, 'at the bench one arrival is made, and it begins the resolution', JSON.stringify(s));
  ok((await music()).resolve > 0, 'the audio clock has started the drone moving');

  group('the real clock: a semitone in 6 s, then one note');
  await page.waitForFunction(() => window.__bh.music().resolve >= 1, { timeout: 15000 });
  const samples = await page.evaluate(() => window.__spy.samples);
  const m1 = await music();
  ok(m1.thirdCents > 101 && m1.thirdCents < 103, 'the third has risen 100 cents', m1.thirdCents.toFixed(1));
  const during = samples.filter(([el]) => el < 6);
  ok(during.length >= 3 && during.every(([el, r]) => Math.abs(r - Math.min(1, el / 6)) < 0.02), 'on the real audio clock the resolution is elapsed / 6 s, frame by frame (to within 0.1 s)', `${during.length} frames`);
  ok(during.some(([el, r, c]) => r > 0.1 && r < 0.9 && c > 10 && c < 95), 'and passes through the middle of the semitone on the way', JSON.stringify(during.find(([el, r]) => r > 0.1 && r < 0.9)));
  await page.waitForFunction(() => window.__bh.music().cellos >= 1, { timeout: 5000 });
  await frames(page, 240);
  const m2 = await music();
  ok(m2.cellos === 1, 'one low note, and four more seconds of frames at the rail add none', String(m2.cellos));
  ok((await spy()).arrive === 1, 'and still one arrival call');
  ok(m2.voices.ab2 === 0 && m2.voices.eb2 === 0, 'the tritone and the minor 2nd are off', JSON.stringify([m2.voices.ab2, m2.voices.eb2]));

  group('leaving ends the visit, coming back begins another');
  await page.evaluate(p => window.__bh.teleport(p.x, p.z), far);
  await frames(page, 30);
  s = await spy();
  ok(s.leave === 1 && s.arrive === 1, 'walking down fires one leave');
  await page.evaluate(b => window.__bh.teleport(b.x, b.z), bench);
  await frames(page, 30);
  s = await spy();
  ok(s.arrive === 2 && s.arriveRet[1] === true, 'walking back up is a second arrival');

  group('the music slider');
  const sl = () => page.evaluate(() => ({
    value: document.getElementById('music-vol').value,
    stored: (() => { try { return localStorage.getItem('blue-hour.music'); } catch { return 'unreadable'; } })(),
    level: window.__bh.audio.musicLevel,
    stage: window.__bh.audio._musicLevelGain?.gain.value ?? null,
    label: document.getElementById('music-vol').getAttribute('aria-label'),
    text: document.getElementById('music-wrap').textContent.trim(),
  }));
  let v = await sl();
  ok(v.value === '100' && v.stage === 1 && v.stored === null, 'it starts full, the stage is 1, nothing is stored yet', JSON.stringify(v));
  ok(v.label === 'Music volume' && v.text === 'Music', 'it is labelled');
  await page.evaluate(() => document.getElementById('music-vol').focus());
  const yaw0 = await page.evaluate(() => window.__bh.yaw());
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await frames(page, 20);
  v = await sl();
  ok(v.value === '80' && v.level === 80 && v.stored === '80', 'four presses of the left arrow take it to 80 and store it', JSON.stringify(v));
  ok(Math.abs(v.stage - 0.64) < 0.01, 'the music stage follows (80 is 0.64)', v.stage.toFixed(3));
  ok((await page.evaluate(() => window.__bh.yaw())) === yaw0, 'and the camera did not turn');
  // W and F reach the walk while the slider has focus (they were dead before).
  const keyFlow = await page.evaluate(() => {
    const down = c => document.getElementById('music-vol').dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true, cancelable: true }));
    const up = c => document.getElementById('music-vol').dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
    const seen = {};
    const spy = e => { seen[e.code] = true; };
    document.addEventListener('keydown', spy);
    for (const c of ['KeyW', 'KeyF', 'ArrowLeft', 'Home', 'PageUp']) down(c);
    document.removeEventListener('keydown', spy);
    for (const c of ['KeyW', 'KeyF', 'ArrowLeft', 'Home', 'PageUp']) up(c);
    return seen;
  });
  ok(keyFlow.KeyW === true && keyFlow.KeyF === true, 'W and F still reach the walk while the slider has focus', JSON.stringify(keyFlow));
  ok(!keyFlow.ArrowLeft && !keyFlow.Home && !keyFlow.PageUp, 'and the slider\'s own keys do not');
  // the pointer lets go: focus is given back
  await page.evaluate(() => { const el = document.getElementById('music-vol'); el.focus(); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
  ok(await page.evaluate(() => document.activeElement !== document.getElementById('music-vol')), 'letting go of the slider with the pointer blurs it');
  await page.evaluate(() => document.getElementById('music-vol').focus());
  await page.keyboard.press('Home'); await frames(page, 20);
  v = await sl();
  ok(v.value === '0' && v.stage < 0.01 && v.stored === '0', 'Home silences the music (0)', JSON.stringify(v));
  ok((await page.evaluate(() => window.__bh.masterGain())) > 0.8, 'but not the master: the footsteps and the wind are not on that slider');
  await page.keyboard.press('End'); await frames(page, 20);
  v = await sl();
  ok(v.value === '100' && v.stage > 0.99 && v.stored === '100', 'End is full again, and full is the level it always was', JSON.stringify(v));
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
  await boot(page, { reload: true });
  v = await sl();
  ok(v.value === '50' && v.level === 50 && v.stored === '50', 'after a reload it is still 50, before the walk starts', JSON.stringify(v));
  await start(page);
  v = await sl();
  ok(Math.abs(v.stage - 0.25) < 0.01, 'and the music stage is built at 0.25 once the walk starts', v.stage.toFixed(3));
  ok(await page.evaluate(() => localStorage.getItem('blue-hour.muted')) === null, 'the mute key was never touched by the slider');

  group('a mute silences the ending');
  await page.evaluate(() => {
    const a = window.__bh.audio, calls = { arrive: 0 };
    window.__spy = calls;
    const ra = a.arriveLookout.bind(a);
    a.arriveLookout = () => { calls.arrive++; return ra(); };
    document.getElementById('mute-btn').click();
  });
  await frames(page, 10);
  const far2 = far;
  await page.evaluate(p => window.__bh.teleport(p.x, p.z), far2); await frames(page, 20);
  await page.evaluate(b => window.__bh.teleport(b.x, b.z), bench);
  await page.waitForFunction(() => window.__bh.music().resolve >= 1, { timeout: 15000 });
  await frames(page, 30);
  const mm = await music();
  ok(mm.cellos === 0 && (await page.evaluate(() => window.__bh.audio._celloCount || 0)) === 0, 'muted: the drone resolves but no note is made');
  ok((await page.evaluate(() => window.__bh.masterGain())) === 0, 'the master is at 0');

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await page.close();
} finally {
  await browser.close();
  server.close?.();
}

console.log(`\n${passed + failed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
