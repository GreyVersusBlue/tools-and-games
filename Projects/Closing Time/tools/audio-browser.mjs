// audio-browser.mjs — Closing Time's sound in the real page (AU17).
//
//   node "Projects/Closing Time/tools/audio-browser.mjs"
//
// Exits non-zero on any miss (#13). tools/audio.mjs owns the cue mapping, the
// throttle and the levels in Node; this is the wiring: the footer Mute button
// beside Export save, the real End day button reaching the module, the mute
// surviving a reload, a reload playing nothing, and the page running with
// storage blocked. Asserted against the DOM for what just happened and against
// localStorage for what a reload must keep (#39).
import { serve, launch, prepPage } from '../../../Tools/board-check/harness.mjs';
import { enter } from '../../../Tools/board-check/games.mjs';

const PORT = 8179;
const BASE = `http://127.0.0.1:${PORT}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
let checks = 0, failures = 0;
const ok = (cond, label, detail = '') => {
  checks++;
  if (cond) console.log(`  ok    ${label}${detail ? '  ' + detail : ''}`);
  else { failures++; console.log(`  FAIL  ${label}${detail ? '  ' + detail : ''}`); }
};
const pressed = page => page.evaluate(() => document.getElementById('soundBtn').getAttribute('aria-pressed'));
const probe = page => page.evaluate(() => { const s = window.__closingSound; return { cues: [...s.probe.cues], played: [...s.probe.played], started: s.started(), muted: s.muted() }; });

const server = await serve(PORT);
const browser = await launch();
try {
  const page = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  await enter(page, 'closing-time', { base: BASE });
  await page.evaluate(() => localStorage.removeItem('closingTime.sound'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#endDayBtn', { timeout: 20000 });

  const btn = await page.evaluate(() => {
    const b = document.getElementById('soundBtn'), bar = document.getElementById('save-bar');
    return { tag: b.tagName, label: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), sameRow: b.parentElement === bar.parentElement,
      after: !!(bar.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING), newGame: b.parentElement.contains(document.getElementById('newGameBtn')) };
  });
  ok(btn.tag === 'BUTTON' && btn.label === 'Mute', 'the footer has a native button labelled Mute', JSON.stringify(btn));
  ok(btn.pressed === 'false', 'sound starts on: aria-pressed is false (D2)');
  ok(btn.sameRow && btn.after, 'it sits in the footer actions, after the save bar (Export save, Import save)');
  ok(!(await probe(page)).started, 'nothing is made before the first press');

  // the real End day button
  const before = 0;
  await page.click('#endDayBtn');   // the first press: it makes the context, then the click itself runs
  await wait(250);
  let p = await probe(page);
  ok(p.started, 'the first press made the context');
  ok(p.cues.slice(before).includes('day'), 'End day asks for the day cue', JSON.stringify(p.cues.slice(before)));
  ok(p.played.filter(x => x === 'day').length === 1, '...and a batch played the page turn once', JSON.stringify(p.played));
  ok(p.played.length <= 2 + before, '...with at most one more cue behind it');

  // the mute
  await page.click('#soundBtn');
  ok(await pressed(page) === 'true', 'clicking Mute sets aria-pressed true');
  ok(await page.evaluate(() => localStorage.getItem('closingTime.sound')) === 'off', '...and writes closingTime.sound = off');
  ok(await page.evaluate(() => document.getElementById('soundBtn').textContent.trim()) === 'Mute', '...and the label stays Mute');
  ok(await page.evaluate(() => localStorage.getItem('closingTime.save.v1') !== null), 'the career is still saved under its own, unchanged key');
  await page.click('#endDayBtn'); await wait(200);
  p = await probe(page);
  ok(p.muted, 'muted: the module reports it');
  const gain = await page.evaluate(() => { const c = window.__closingSound.context(); return c ? c.state : 'none'; });
  ok(gain !== 'none', 'the context exists to be muted (master gain, not a missing context)', gain);

  // a reload: the mute holds, and loading the save plays nothing
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#endDayBtn', { timeout: 20000 });
  ok(await pressed(page) === 'true', 'after a reload the button is still pressed');
  p = await probe(page);
  ok(p.muted && p.cues.length === 0 && p.played.length === 0, 'the reload resumed the saved career and asked for no cue', JSON.stringify(p));
  await page.click('#soundBtn');
  ok(await pressed(page) === 'false' && await page.evaluate(() => localStorage.getItem('closingTime.sound')) === null, 'unmuting removes the key');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#endDayBtn', { timeout: 20000 });
  ok(await pressed(page) === 'false', 'after another reload it starts unpressed');
  p = await probe(page);
  ok(p.cues.length === 0, 'and that load asked for no cue either');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await page.close();

  // blocked storage and no Web Audio: the game still runs
  const ctx2 = await browser.createBrowserContext();
  const page2 = await ctx2.newPage();
  const errs2 = [];
  page2.on('pageerror', e => errs2.push(String(e.message || e)));
  await page2.evaluateOnNewDocument(() => {
    const real = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { if (k === 'closingTime.sound') throw new Error('SecurityError'); return real.call(this, k); };
    Storage.prototype.setItem = new Proxy(Storage.prototype.setItem, { apply(t, th, a) { if (a[0] === 'closingTime.sound') throw new Error('SecurityError'); return Reflect.apply(t, th, a); } });
    delete window.AudioContext; delete window.webkitAudioContext;
  });
  await page2.goto(BASE + '/Projects/Closing%20Time/', { waitUntil: 'load' });
  await page2.waitForSelector('.start-screen', { timeout: 20000 });
  await page2.click('[data-bk="bk_indep"]'); await wait(150);
  await page2.click('#endDayBtn'); await wait(150);
  await page2.click('#soundBtn');
  ok(await pressed(page2) === 'true', 'with blocked storage and no Web Audio the page runs, End day works and Mute still toggles');
  ok(errs2.length === 0, '...with no page errors', errs2.join(' | '));
  await page2.close(); await ctx2.close();
} finally {
  await browser.close().catch(() => {});
  server.close();
}
console.log(`\n${checks - failures} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
