// node test/mute.mjs
//
// The mute button remembers itself (AU16). A visitor who silences the beach
// and reloads finds it still silent; unmuting persists too; and a browser that
// blocks storage neither throws nor stops the walk. The page is booted in real
// Chromium through ?debug, and every assertion reads the page the way a visitor
// would: the button's glyph, the soundscape's flag (__gh.muted()) and the
// stored key, across a real reload.
//
// No sound is played or measured; there is no new sound, only a remembered
// mute. Exits non-zero on any failure (#13).

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { serve, launch, prepPage } =
  await import(pathToFileURL(path.join(HERE, '..', '..', '..', 'Tools', 'board-check', 'harness.mjs')).href);

const PORT = 8182;
const BASE = `http://127.0.0.1:${PORT}`;
const URL = `${BASE}/Projects/golden-hour-beach/?debug`;
const KEY = 'golden-hour.muted';
const MUTED = '\u{1F507}', LOUD = '\u{1F50A}';   // the two glyphs main.js writes (&#128263; / &#128266;)

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
  return cond;
};
const group = name => console.log(`\n${name}`);

const server = await serve(PORT);
const browser = await launch();

// What a visitor can see of the mute, and what is stored.
const state = page => page.evaluate(([key, dbg]) => ({
  glyph: document.getElementById('mute-btn').textContent.trim(),
  flag: window[dbg]?.muted?.(),
  stored: (() => { try { return window.localStorage.getItem(key); } catch { return 'unreadable'; } })(),
}), [KEY, '__gh']);

const start = async page => {
  await page.click('#overlay');
  await page.waitForSelector('#overlay.hidden', { state: 'attached' });
};
// The walk's pointer lock swallows a synthetic mouse click aimed at the button,
// so the press is the element's own click(): the same event, the same handler.
const press = page => page.evaluate(() => document.getElementById('mute-btn').click());
const boot = async (page, { reload = false } = {}) => {
  if (reload) await page.reload({ waitUntil: 'load' });
  else await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('#scene');
  await page.waitForFunction(dbg => typeof window[dbg]?.muted === 'function', {}, '__gh');
};

try {
  group('a first visit is not muted (the old default)');
  const page = await prepPage(browser, BASE, { width: 640, height: 400, dsf: 1 });
  await boot(page);
  let s = await state(page);
  ok(s.glyph === LOUD && s.flag === false, 'the button shows sound on and the soundscape is not muted', JSON.stringify(s));
  ok(s.stored === null, `nothing is stored under ${KEY} until the visitor chooses`, String(s.stored));

  group('muting persists across a reload');
  await start(page);
  await press(page);
  s = await state(page);
  ok(s.glyph === MUTED && s.flag === true && s.stored === '1', 'muting shows the muted glyph, sets the flag and stores 1', JSON.stringify(s));
  await boot(page, { reload: true });
  s = await state(page);
  ok(s.glyph === MUTED && s.flag === true, 'after a reload, before the start button, it is still muted', JSON.stringify(s));
  await start(page);
  s = await state(page);
  ok(s.glyph === MUTED && s.flag === true && s.stored === '1', 'and starting the walk does not unmute it', JSON.stringify(s));
  const gain = await page.evaluate(dbg => window[dbg].masterGain(), '__gh');
  ok(gain === 0, 'and the audio graph is built silent, so no sound leaks before the first mute press', `master gain ${gain}`);

  group('unmuting persists too');
  await press(page);
  s = await state(page);
  ok(s.glyph === LOUD && s.flag === false && s.stored === '0', 'unmuting shows sound on and stores 0', JSON.stringify(s));
  await boot(page, { reload: true });
  s = await state(page);
  ok(s.glyph === LOUD && s.flag === false, 'after a reload it is still unmuted', JSON.stringify(s));
  await page.close();

  group('blocked storage never throws and never stops the walk');
  for (const [label, script] of [
    ['getItem and setItem throw', () => {
      Storage.prototype.getItem = () => { throw new DOMException('blocked', 'SecurityError'); };
      Storage.prototype.setItem = () => { throw new DOMException('blocked', 'QuotaExceededError'); };
    }],
    ['reaching window.localStorage throws', () => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
    }],
  ]) {
    const p = await prepPage(browser, BASE, { width: 640, height: 400, dsf: 1 });
    const errs = [];
    p.on('pageerror', e => errs.push(String(e)));
    await (p.evaluateOnNewDocument ? p.evaluateOnNewDocument(script) : p.addInitScript(script));
    await boot(p);
    await start(p);
    await press(p);
    const st = await p.evaluate(dbg => ({
      glyph: document.getElementById('mute-btn').textContent.trim(),
      flag: window[dbg].muted(),
      walking: !document.getElementById('overlay').classList.contains('hidden') ? 'overlay up' : 'walking',
    }), '__gh');
    ok(errs.length === 0, `${label}: no page error`, errs.join(' | '));
    ok(st.walking === 'walking', `${label}: the start button still starts the walk`);
    ok(st.glyph === MUTED && st.flag === true, `${label}: the button still mutes for this visit`, JSON.stringify(st));
    await p.close();
  }
} finally {
  await browser.close();
  server.close?.();
}

console.log(`\n${passed + failed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
