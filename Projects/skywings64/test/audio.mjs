// audio.mjs - SkyWings 64's sound wake-up and mute key (AU26).
//
//   node Projects/skywings64/test/audio.mjs
//
// Opens the real page on the board-check harness and checks, in order: the first key, pointer, touch,
// click and gamepad input each call ctx.resume() and KEEP calling it while the context is not running
// (iOS does not count a pointerdown); the N hotkey toggles the master bus once per press (a held key's
// repeats do not toggle again), also in flight, shows "Sound off" / "Sound on", and is listed on the
// title, pause and briefing screens and in the settings panel; N is a key nothing else binds; the mute
// is stored as its own field in skywings64.settings.v1, separate from the volume values, survives a
// reload, and comes through the settings repair path. Exits non-zero on any failure (#13). Port 8184.
// Needs no ffmpeg and plays nothing: the context is real but nobody listens.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, prepPage } from '../../../Tools/board-check/harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'src');
const PORT = 8184;
const BASE = `http://127.0.0.1:${PORT}`;
const PAGE = `${BASE}/Projects/skywings64/index.html?quality=low&touch=1&models=0`;   // no GLBs: the reloads below would cut their blob textures off mid-load (CI page errors)
const KEY = 'skywings64.settings.v1';

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
};

// ---- the key map really leaves N free (read from the source, so a new binding on N fails here)
console.log('\nN is free');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const bound = [];
for (const f of ['core/input.js', 'core/touch.js', 'core/hud.js', 'game/hints.js', 'game/ui.js', 'main.js']) {
  if (/['"]KeyN['"]/.test(read(f))) bound.push(f);
}
const gameSrc = read('game/game.js');
const keymap = gameSrc.match(/const KEYMAP = \{[\s\S]*?\};/)[0];
ok(!/KeyN/.test(keymap) && bound.length === 0, 'KeyN is in no key map, input list or panel handler', bound.join(','));

const server = await serve(PORT);
const browser = await launch();
try {
  const page = await prepPage(browser, BASE, { width: 960, height: 540, dsf: 1 });
  const load = async (clear) => {
    await page.goto(PAGE, { waitUntil: 'load' });
    if (clear) { await page.evaluate((k) => localStorage.removeItem(k), KEY); await page.goto(PAGE, { waitUntil: 'load' }); }
    await page.waitForFunction(() => window.__qa && window.__game && window.__game.audio && window.__game.audio.ctx, { timeout: 120000 });
  };
  // replace ctx.resume by a counter that leaves the context suspended, as iOS does after a pointerdown
  const spy = () => page.evaluate(() => {
    const c = window.__game.audio.ctx;
    window.__resumes = 0;
    c.resume = () => { window.__resumes++; return Promise.resolve(); };
    Object.defineProperty(c, 'state', { configurable: true, get: () => 'suspended' });
    window.__muteCalls = [];
    const a = window.__game.audio, orig = a.setMuted.bind(a);
    a.setMuted = (m) => { window.__muteCalls.push(!!m); return orig(m); };
  });
  const resumes = () => page.evaluate(() => window.__resumes);
  const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
  const toast = () => page.evaluate(() => { const t = document.getElementById('sw-toast'); return t && t.classList.contains('show') ? t.textContent : null; });

  await load(true);
  await spy();

  console.log('\nthe first input of any kind asks for the context');
  let n = await resumes();
  await page.keyboard.press('KeyZ');                       // a key no screen binds
  ok(await resumes() > n, 'a first keydown of an unbound key calls ctx.resume', `${n} to ${await resumes()}`);
  n = await resumes();
  await page.mouse.move(300, 300); await page.mouse.down(); await page.mouse.up();
  ok(await resumes() > n, 'a pointer press calls ctx.resume');
  n = await resumes();
  await page.evaluate(() => window.dispatchEvent(new Event('touchend')));
  ok(await resumes() > n, 'a touchend (the iOS unlock) calls ctx.resume');
  n = await resumes();
  await page.evaluate(() => window.dispatchEvent(new Event('click')));
  ok(await resumes() > n, 'a click calls ctx.resume');
  n = await resumes();
  await page.evaluate(() => {
    const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 3 })) };
    navigator.getGamepads = () => [pad];
    window.__game.pollPad(1 / 60);
  });
  ok(await resumes() > n, 'a gamepad button calls ctx.resume');
  n = await resumes();
  for (let i = 0; i < 5; i++) await page.keyboard.press('KeyZ');
  ok(await resumes() >= n + 5, 'it keeps asking while the context is not running', `${await resumes() - n} asks in 5 keys`);
  await page.evaluate(() => { navigator.getGamepads = () => []; });

  console.log('\nthe mute hotkey');
  let st = await stored();
  ok(st === null || st.muted !== true, 'sound starts on, nothing muted');
  await page.keyboard.press('KeyN');
  let a = await page.evaluate(() => ({ muted: window.__game.audio.muted, calls: window.__muteCalls.slice() }));
  ok(a.muted === true && a.calls.length && a.calls[a.calls.length - 1] === true, 'N mutes the master bus', JSON.stringify(a));
  ok(await toast() === 'Sound off', 'the toast says Sound off', String(await toast()));
  st = await stored();
  ok(st && st.muted === true, 'the mute is stored as the field muted in ' + KEY);
  ok(st && st.master === 0.8 && st.music === 0.8 && st.sfx === 0.8, 'the volume values are untouched by muting', `${st && st.master}/${st && st.music}/${st && st.sfx}`);
  await page.keyboard.press('KeyN');
  a = await page.evaluate(() => ({ muted: window.__game.audio.muted, vol: window.__game.audio._volMaster }));
  ok(a.muted === false && a.vol === 0.8, 'N again unmutes and the master volume is back at 0.8', JSON.stringify(a));
  ok(await toast() === 'Sound on', 'the toast says Sound on', String(await toast()));
  st = await stored();
  ok(st && st.muted === false && st.master === 0.8, 'the stored field is false again and master is still 0.8');

  console.log('\nholding the key toggles once');
  await page.evaluate(() => { window.__muteCalls.length = 0; });
  await page.keyboard.down('KeyN');
  for (let i = 0; i < 5; i++) await page.keyboard.down('KeyN');   // each further down is a keydown with repeat:true
  await page.keyboard.up('KeyN');
  a = await page.evaluate(() => ({ calls: window.__muteCalls.length, muted: window.__game.audio.muted }));
  ok(a.calls === 1 && a.muted === true, 'six keydowns of one hold change the mute once', JSON.stringify(a));
  await page.keyboard.press('KeyN');                                // back on
  await page.keyboard.down('Control'); await page.keyboard.press('KeyN'); await page.keyboard.up('Control');
  a = await page.evaluate(() => window.__game.audio.muted);
  ok(a === false, 'Ctrl+N (a browser shortcut) does not toggle');

  console.log('\nin flight and beside the settings panel');
  await page.evaluate(() => window.__qa.start(window.__qa.MISSIONS[0].id));
  const fl = await page.evaluate(() => window.__game.state);
  await page.keyboard.press('KeyN');
  a = await page.evaluate(() => ({ s: window.__game.state, muted: window.__game.audio.muted }));
  ok(fl === 'FLIGHT' && a.muted === true, 'N mutes in flight, where the menu keys are ignored', `state ${fl}`);
  await page.keyboard.press('KeyN');
  await page.evaluate(() => { window.__game.enterTitle(); });
  await page.keyboard.press('KeyO');                                 // open settings
  const panelOn = async () => page.evaluate(() => { const t = document.querySelector('#sw-settings .tog[data-key="muted"]'); return t && t.getAttribute('aria-checked'); });
  ok(await panelOn() === 'false', 'the settings panel has a Sound off switch, off');
  await page.keyboard.press('KeyN');
  a = await page.evaluate(() => window.__game.audio.muted);
  ok(a === false && await panelOn() === 'false', 'with the panel open N is swallowed with every other game key (the switch is the control there)');
  await page.click('#sw-settings .tog[data-key="muted"]');
  a = await page.evaluate(() => ({ muted: window.__game.audio.muted, vol: window.__game.audio._volMaster }));
  ok(a.muted === true && await panelOn() === 'true' && a.vol === 0.8, 'the switch mutes, leaving the master volume at 0.8', JSON.stringify(a));
  await page.click('#sw-settings .tog[data-key="muted"]');
  a = await page.evaluate(() => window.__game.audio.muted);
  ok(a === false, 'the switch unmutes again');
  await page.keyboard.press('KeyO');

  console.log('\nthe keys are listed');
  const html = await page.evaluate(async () => {
    const ui = await import('/Projects/skywings64/src/game/ui.js');
    return { title: ui.titleHTML(), pause: ui.pauseHTML(false), brief: Object.values(ui.VEHICLE_INFO).map((v) => v.controls.some((c) => c[0] === 'N')) };
  });
  ok(/<kbd class="kbd-only">N<\/kbd><em>SOUND<\/em>/.test(html.title), 'the title lists N for sound');
  ok(/<kbd class="kbd-only">N<\/kbd><em>SOUND<\/em>/.test(html.pause), 'the pause screen lists N for sound');
  ok(html.brief.length === 3 && html.brief.every(Boolean), 'all three briefing key lists include N', JSON.stringify(html.brief));

  console.log('\nthe mute survives a reload and comes through repair');
  await page.keyboard.press('KeyN');                                 // muted, then reload
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.__game.audio && window.__game.audio.ctx);
  a = await page.evaluate(() => ({ s: window.SW_SETTINGS.muted, muted: window.__game.audio.muted, master: window.SW_SETTINGS.master }));
  ok(a.s === true && a.muted === true && a.master === 0.8, 'after a reload the game is still muted at master 0.8, before any input', JSON.stringify(a));
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ master: 0.5, muted: 'yes' })), KEY);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.__game.audio);
  a = await page.evaluate(() => ({ muted: window.SW_SETTINGS.muted, master: window.SW_SETTINGS.master }));
  ok(a.muted === false && a.master === 0.5, 'a save with a junk muted value reads as not muted and keeps its volume', JSON.stringify(a));
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ master: 0.5, music: 0.4 })), KEY);   // a save from before AU26
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.__game.audio);
  a = await page.evaluate(() => ({ muted: window.SW_SETTINGS.muted, master: window.SW_SETTINGS.master, music: window.SW_SETTINGS.music }));
  ok(a.muted === false && a.master === 0.5 && a.music === 0.4, 'an older save with no muted field loads as not muted', JSON.stringify(a));

  const errs = page.__errs || [];
  for (const e of errs) ok(false, 'page error: ' + String(e).slice(0, 200));
  const blocked = [...(page.__blocked || []), ...(page.__shimmed || [])];
  for (const b of blocked) ok(false, 'offsite request: ' + b);
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
