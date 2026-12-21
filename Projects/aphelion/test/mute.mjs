// node test/mute.mjs
//
// The mute on the real page (AU15): the HUD button is there and named Mute,
// clicking it (and the M key) flips aria-pressed and writes the new
// `aphelion-sound` key, and a reload finds it still muted before anything is
// clicked. test/audio.mjs holds the audio graph side with a stub; this holds
// the page. Exits non-zero on any failure (#13). Port 8180.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { serve, launch, prepPage } =
  await import(pathToFileURL(path.join(HERE, '..', '..', '..', 'Tools', 'board-check', 'harness.mjs')).href);

const PORT = 8180;
const BASE = `http://127.0.0.1:${PORT}`;
const PAGE = `${BASE}/Projects/aphelion/`;
const KEY = 'aphelion-sound';

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
};

const server = await serve(PORT);
const browser = await launch();
try {
  const page = await prepPage(browser, BASE, { width: 1000, height: 700, dsf: 1 });
  const state = () => page.evaluate(k => {
    const b = document.getElementById('sound-toggle');
    return { exists: !!b, name: b && b.textContent.trim(), pressed: b && b.getAttribute('aria-pressed'), stored: localStorage.getItem(k), keys: Object.keys(localStorage).sort().join() };
  }, KEY);
  const load = async () => { await page.goto(PAGE, { waitUntil: 'load' }); await page.waitForSelector('#sound-toggle'); await page.waitForFunction(() => document.getElementById('sound-toggle').title.length > 0); };

  console.log('\nthe mute on the page');
  await page.goto(PAGE, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await load();
  let s = await state();
  ok(s.exists && s.name === 'Mute', 'the HUD has a button named Mute', s.name);
  ok(s.pressed === 'false' && s.stored === null, 'sound starts on, nothing saved (D2)', `pressed ${s.pressed}, stored ${s.stored}`);

  await page.click('#title');                                  // the first gesture makes the context
  await page.waitForSelector('#title.hidden', { hidden: false });
  await new Promise(r => setTimeout(r, 1800));                  // the title card fades out first
  await page.evaluate(() => document.exitPointerLock());        // a locked pointer sends its clicks to the canvas: the player pressed Esc first (M needs no unlock)
  await new Promise(r => setTimeout(r, 300));
  await page.click('#sound-toggle');
  s = await state();
  ok(s.pressed === 'true' && s.stored === '{"muted":true}', 'clicking it mutes and saves', `pressed ${s.pressed}, stored ${s.stored}`);

  await load();
  s = await state();
  ok(s.pressed === 'true', 'after a reload it is still muted, before any click', `pressed ${s.pressed}`);

  await page.keyboard.press('KeyM');
  s = await state();
  ok(s.pressed === 'false' && s.stored === '{"muted":false}', 'M unmutes and saves', `pressed ${s.pressed}, stored ${s.stored}`);
  await page.keyboard.press('KeyM');
  s = await state();
  ok(s.pressed === 'true', 'M mutes again');
  await load();
  s = await state();
  ok(s.pressed === 'true', 'and that survives a second reload');
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
