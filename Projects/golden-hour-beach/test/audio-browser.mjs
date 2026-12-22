// node test/audio-browser.mjs
//
// Golden Hour's small finds (AU23), each on its real event, in real Chromium
// through ?debug. The soundscape's cue methods are wrapped so every call and
// its return value are recorded (a spy on the module, not a listener): E over a
// shell must tink once with that shell's kind, J must turn a page on each real
// open and close, the lighthouse beam coming round at night must ask for the
// horn and by day must not, and a mute must make every one of them decline.
// The night line is driven through the real update() path against the real
// context. Exits non-zero on any failure (#13).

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
const browser = await launch();

try {
  const page = await prepPage(browser, BASE, { width: 640, height: 400, dsf: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`${BASE}/Projects/golden-hour-beach/?debug`, { waitUntil: 'load' });
  await page.waitForSelector('#scene');
  await page.waitForFunction(() => typeof window.__gh?.audio?.shellTink === 'function');
  await page.click('#overlay');
  await page.waitForSelector('#overlay.hidden', { state: 'attached' });
  await page.waitForFunction(() => window.__gh.audio.ctx?.state === 'running');

  // Wrap the cues. window.__spy.calls is [{name, args, ret}] in order.
  await page.evaluate(() => {
    const a = window.__gh.audio, calls = [];
    window.__spy = { calls, reset: () => { calls.length = 0; } };
    for (const name of ['shellTink', 'pageTurn', 'lighthouseHorn', '_pluck']) {
      const real = a[name].bind(a);
      a[name] = (...args) => { const ret = real(...args); calls.push({ name, args, ret }); return ret; };
    }
  });
  const calls = name => page.evaluate(n => window.__spy.calls.filter(c => c.name === n), name);
  const reset = () => page.evaluate(() => window.__spy.reset());
  const frames = n => page.evaluate(n => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const pressE = async () => { await page.keyboard.down('KeyE'); await frames(3); await page.keyboard.up('KeyE'); await frames(3); };

  group('a shell examined tinks, once, with its kind');
  const shells = await page.evaluate(() => window.__gh.shells);
  ok(shells.length === 40, 'forty shells are on the beach', String(shells.length));
  const sh = shells[0];
  await page.evaluate(s => { window.__gh.teleport(s.x, s.z); }, sh);
  await frames(5);
  await reset();
  await pressE();
  let c = await calls('shellTink');
  ok(c.length === 1 && c[0].args[0] === sh.kind && c[0].ret === true, 'E over a shell calls shellTink once with the shell\'s kind and it plays', JSON.stringify(c));
  await reset();
  await pressE();
  c = await calls('shellTink');
  ok(c.length === 0, 'setting it back (E again) makes no tink');
  await frames(60);

  group('the journal turns a page on each real open and close');
  await reset();
  await page.keyboard.press('KeyJ'); await frames(3);
  ok((await calls('pageTurn')).length === 1 && (await calls('pageTurn'))[0].ret === true, 'J opens the journal: one page turn');
  await page.keyboard.press('KeyJ'); await frames(3);
  ok((await calls('pageTurn')).length === 2, 'J closes it: a second');
  await page.keyboard.press('Escape'); await frames(3);
  ok((await calls('pageTurn')).length === 2, 'Escape with the journal already closed turns nothing');
  await page.evaluate(() => document.getElementById('journal-btn').click()); await frames(3);
  await page.keyboard.press('Escape'); await frames(3);
  ok((await calls('pageTurn')).length === 4, 'the book button opens it and Escape closes it: two more');

  group('the lighthouse horn follows the beam, at night only');
  // Bring the beam to a hair before the angle the next horn is due at (the lighthouse says where that is).
  const comeRound = () => page.evaluate(() => { const l = window.__gh.lighthouse; l.angle = l.nextHornAt - 0.005; });
  const turnsAhead = () => page.evaluate(() => { const l = window.__gh.lighthouse; return (l.nextHornAt - l.angle) / (Math.PI * 2); });
  await page.evaluate(() => window.__gh.setSunT(0));
  await frames(5);
  await reset();
  await comeRound(); await frames(8);
  ok((await calls('lighthouseHorn')).length === 0, 'by day the beam coming round asks for no horn');
  await page.evaluate(() => window.__gh.setSunT(1e6));
  await frames(5);
  const nightT = await page.evaluate(() => window.__gh.audio._nightT);
  ok(nightT > 0.6, 'the walk is at night', nightT.toFixed(2));
  await reset();
  await comeRound(); await frames(8);
  c = await calls('lighthouseHorn');
  ok(c.length === 1 && c[0].ret === true && typeof c[0].args[0] === 'number' && c[0].args[0] >= 0 && c[0].args[0] <= 1, 'at night one horn is asked for, with a 0..1 nearness, and it plays', JSON.stringify(c));
  await reset();
  await frames(120);
  ok((await calls('lighthouseHorn')).length === 0, 'and it is not asked again every frame');
  const gaps = [];  // measured a few frames after each horn, so up to a fifth of a turn has gone by
  for (let i = 0; i < 5; i++) { await reset(); await comeRound(); await frames(8); if ((await calls('lighthouseHorn')).length !== 1) gaps.push(NaN); gaps.push(await turnsAhead()); }
  ok(gaps.every(g => g >= 3.7 && g <= 7.01), 'five horns in a row each wait 4 to 7 more turns', gaps.map(g => g.toFixed(2)).join(' '));
  ok(Math.max(...gaps) - Math.min(...gaps) > 0.3, 'and the waits differ');

  group('the night line runs on the real update path');
  const ticks = await page.evaluate(async () => {
    const a = window.__gh.audio; window.__spy.reset();
    a._pluckTimer = 0.2;                                  // as if 20 s had run; the loop's own dt takes it down
    await new Promise(r => { let n = 0; const f = () => (++n > 30 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    return window.__spy.calls.filter(c => c.name === '_pluck').length;
  });
  ok(ticks === 1, 'the running game loop plays a note when the line\'s timer runs out', String(ticks));
  const day = await page.evaluate(async () => {
    window.__gh.setSunT(0); const a = window.__gh.audio; a._pluckTimer = 0.2; window.__spy.reset();
    await new Promise(r => { let n = 0; const f = () => (++n > 30 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    return { notes: window.__spy.calls.filter(c => c.name === '_pluck').length, timer: a._pluckTimer };
  });
  ok(day.notes === 0 && day.timer === null, 'back in daylight the timer is dropped and nothing plays', JSON.stringify(day));

  group('a mute silences every one of them');
  await page.evaluate(() => window.__gh.setSunT(1e6));
  await page.evaluate(() => document.getElementById('mute-btn').click());
  await frames(5);
  await reset();
  await page.evaluate(s => window.__gh.teleport(s.x, s.z), sh);
  await frames(5);
  await pressE();
  await page.keyboard.press('KeyJ'); await frames(3);
  await page.keyboard.press('KeyJ'); await frames(3);
  await comeRound(); await frames(8);
  const all = await page.evaluate(() => window.__spy.calls.filter(c => c.name !== '_pluck'));
  const names = new Set(all.map(c => c.name));
  ok(names.has('shellTink') && names.has('pageTurn') && names.has('lighthouseHorn'), 'every event still fired its cue call while muted', [...names].join(', '));
  ok(all.every(c => c.ret === false), 'and every one declined (nothing scheduled)', JSON.stringify(all.map(c => [c.name, c.ret])));
  const armed = await page.evaluate(async () => {
    window.__gh.audio._pluckTimer = 0.1; window.__spy.reset();
    await new Promise(r => { let n = 0; const f = () => (++n > 30 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    return { notes: window.__spy.calls.filter(c => c.name === '_pluck').length, timer: window.__gh.audio._pluckTimer };
  });
  ok(armed.notes === 0 && armed.timer === null, 'the night line plays nothing while muted and holds no timer', JSON.stringify(armed));

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await page.close();
} finally {
  await browser.close();
  server.close?.();
}

console.log(`\n${passed + failed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
