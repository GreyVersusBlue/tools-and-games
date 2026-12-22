#!/usr/bin/env node
// test/tools/sound.mjs — the two sound controls AU27 added, on real pages.
//
//   node test/tools/sound.mjs
//
// 1. A SAVED standalone walk remembers its volume and mute under `sg-walk-sound`:
//    set, reload, still set; and from a page where storage THROWS (file:// in
//    some browsers refuses even the read of window.localStorage) the controls
//    still work and nothing errors.
// 2. The editor's tick for placing walls and doors is off by default and the
//    editor makes no AudioContext until it is turned on; turned on, a wall and
//    a door each tick once; remembered as on across a reload, with the context
//    made at the first tick rather than at boot; turned off, silent again.
//
// Outside `node --test`, like test/tools/run.mjs, because it needs a browser
// (exit 2 without Playwright). The AudioContext is a counting stub, so nothing
// plays and no audio device is needed. Exit 0 all passed, 1 something failed.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT = dirname(dirname(HERE));
const REPO = dirname(dirname(PROJECT));

async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* keep looking */ }
  try {
    const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
    return createRequire(join(root, 'x'))('playwright');
  } catch { /* keep looking */ }
  return null;
}
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};
let walkHtml = null;
function startServer() {
  const server = createServer(async (req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    if (p === '/__walk.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(walkHtml); return; }
    const file = p.startsWith('/assets/') && !p.startsWith('/assets/models/') ? join(REPO, p) : join(PROJECT, p);
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const pw = await loadPlaywright();
if (!pw) { console.log('playwright is not installed; this check needs it (optional tooling).'); process.exit(2); }

// A saved walk: the sample school spliced into the committed template, exactly
// what the export does minus the baked light.
const { buildSampleSchool } = await import(pathToFileURL(join(PROJECT, 'js', 'sample.js')));
const { serialize } = await import(pathToFileURL(join(PROJECT, 'js', 'save-load.js')));
const { encodeShare } = await import(pathToFileURL(join(PROJECT, 'js', 'share.js')));
const { spliceDesign } = await import(pathToFileURL(join(PROJECT, 'tools', 'export-walk.mjs')));
walkHtml = spliceDesign(await readFile(join(PROJECT, 'walk-template.html'), 'utf8'),
  await encodeShare(serialize(buildSampleSchool(), { omitOverlay: true })));
const scratch = await mkdtemp(join(tmpdir(), 'sg-walk-'));
const walkFile = join(scratch, 'walk.html');
await writeFile(walkFile, walkHtml);

let passed = 0, failed = 0;
const ok = (cond, what, detail = '') => {
  if (cond) { passed++; console.log(`  ok    ${what}${detail ? '  ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${what}${detail ? '  ' + detail : ''}`); }
};

// A context that counts: nothing plays.
const STUB = `
window.__ac = { made: 0, started: 0 };
window.AudioContext = window.webkitAudioContext = class {
  constructor() { window.__ac.made++; this.state = 'running'; this.sampleRate = 44100; this.destination = {}; }
  resume() { return Promise.resolve(); }
  createBuffer(c, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  createBufferSource() { return { connect() {}, start() { window.__ac.started++; } }; }
};
`;

const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const watch = (page) => {
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
};
try {
  // ------------------------------------------------ 1. the saved walk
  console.log('\nthe saved standalone walk');
  const ctx1 = await browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 0.5 });
  const wp = await ctx1.newPage(); watch(wp);
  const openWalk = async () => {
    await wp.goto(`${base}/__walk.html`, { waitUntil: 'load' });
    await wp.waitForFunction('window.walkApp && window.walkApp.audio', { timeout: 120000 });
  };
  const snap = () => wp.evaluate(() => ({
    vol: window.walkApp.audio.volume, muted: window.walkApp.audio.muted,
    slider: document.getElementById('walk-volume').value,
    label: document.getElementById('walk-volume-value').textContent,
    pressed: document.getElementById('walk-mute').getAttribute('aria-pressed'),
    stored: localStorage.getItem('sg-walk-sound'), keys: Object.keys(localStorage).join(','),
  }));
  await openWalk();
  let s = await snap();
  ok(s.vol === 0.7 && s.muted === false && s.slider === '70' && s.pressed === 'true' && s.stored === null, 'a first visit starts at 70%, on (aria-pressed true), nothing stored', JSON.stringify(s));
  await wp.evaluate(() => { const v = document.getElementById('walk-volume'); v.value = '30'; v.dispatchEvent(new Event('input', { bubbles: true })); });
  s = await snap();
  ok(Math.abs(s.vol - 0.3) < 1e-9 && s.label === '30%' && JSON.parse(s.stored).volume === 0.3, 'moving the slider sets the walk volume and stores it', s.stored);
  await wp.evaluate(() => document.getElementById('walk-mute').click());
  s = await snap();
  ok(s.muted === true && s.pressed === 'false' && JSON.parse(s.stored).muted === true && JSON.parse(s.stored).volume === 0.3, 'Mute is stored beside the volume, which stays 0.3', s.stored);
  await openWalk();
  s = await snap();
  ok(Math.abs(s.vol - 0.3) < 1e-9 && s.muted === true && s.slider === '30' && s.pressed === 'false', 'after a reload the walk is still at 30% and muted', JSON.stringify(s));
  ok(s.keys === 'sg-walk-sound', 'it wrote only its own new key', s.keys);
  await wp.evaluate(() => document.getElementById('walk-mute').click());
  await openWalk();
  s = await snap();
  ok(s.muted === false && Math.abs(s.vol - 0.3) < 1e-9, 'unmuting restores the volume and that is remembered too');
  await wp.evaluate(() => localStorage.setItem('sg-walk-sound', '{"volume":"loud","muted":"yes"}'));
  await openWalk();
  s = await snap();
  ok(s.vol === 0.7 && s.muted === false, 'a damaged record is repaired to the defaults', JSON.stringify(s));
  // the sheet's own keys (the walk's key handler used to swallow arrows and Space while it was open)
  await openWalk();
  await wp.evaluate(() => { localStorage.removeItem('sg-walk-sound'); });
  await openWalk();
  await wp.focus('#walk-volume');
  await wp.keyboard.press('ArrowLeft'); await wp.keyboard.press('ArrowLeft');
  s = await snap();
  ok(s.slider === '68' && Math.abs(s.vol - 0.68) < 1e-9, 'ArrowLeft twice on the focused slider moves it from 70 to 68', s.slider);
  await wp.keyboard.press('ArrowRight');
  s = await snap();
  ok(s.slider === '69' && JSON.parse(s.stored).volume === 0.69, 'ArrowRight moves it up one and that is stored', s.slider);
  await wp.focus('#walk-mute');
  await wp.keyboard.press('Space');
  s = await snap();
  ok(s.muted === true && s.pressed === 'false', 'Space on the Sound button mutes it', JSON.stringify(s));
  ok(await wp.evaluate(() => document.getElementById('walk-mute').textContent.trim()) === '🔊 Sound', 'and its label stays "Sound": only aria-pressed changes');
  await wp.keyboard.press('Space');
  s = await snap();
  ok(s.muted === false && s.pressed === 'true', 'Space again unmutes');
  await wp.focus('#walk-seated');
  const seat0 = await wp.evaluate(() => document.getElementById('walk-seated').getAttribute('aria-pressed'));
  await wp.keyboard.press('Space');
  const seat1 = await wp.evaluate(() => document.getElementById('walk-seated').getAttribute('aria-pressed'));
  ok(seat0 !== seat1, 'Space presses the sit-in-the-chair button too', `${seat0} to ${seat1}`);
  ok(errors.length === 0, 'no page errors on the walk', errors.join(' | '));

  // storage that throws, on the file:// page itself
  const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 0.5 });
  await ctx2.addInitScript(`Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });`);
  const fp = await ctx2.newPage(); watch(fp);
  await fp.goto(pathToFileURL(walkFile).href, { waitUntil: 'load' });
  await fp.waitForFunction('window.walkApp && window.walkApp.audio', { timeout: 120000 });
  await fp.evaluate(() => { const v = document.getElementById('walk-volume'); v.value = '20'; v.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('walk-mute').click(); });
  const t = await fp.evaluate(() => ({ vol: window.walkApp.audio.volume, muted: window.walkApp.audio.muted }));
  ok(Math.abs(t.vol - 0.2) < 1e-9 && t.muted === true, 'from a file:// page whose storage throws, the controls still work for the visit', JSON.stringify(t));
  ok(errors.length === 0, 'and the page raised no error', errors.join(' | '));
  await ctx2.close(); await ctx1.close();

  // ------------------------------------------------ 2. the editor tick
  console.log('\nthe editor tick');
  const ctx3 = await browser.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 0.5 });
  await ctx3.addInitScript(`try { localStorage.setItem('sg-welcome-seen', '1'); } catch {}`);
  await ctx3.addInitScript(STUB);
  const ep = await ctx3.newPage(); watch(ep);
  const HELP = `window.__w2c = (x, z) => { const cam = window.app.renderApi.editCamera; const V = cam.position.constructor; const v = new V(x, 0, z).project(cam); const r = document.getElementById('view').getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }; 1`;
  const boot = async () => {
    await ep.goto(`${base}/`, { waitUntil: 'load' });
    await ep.waitForFunction('window.app && window.app.state && window.app.renderApi', { timeout: 120000 });
    await ep.waitForTimeout(1200);
    await ep.evaluate(HELP);
  };
  const click = async (x, z) => {
    const c = await ep.evaluate(([a, b]) => window.__w2c(a, b), [x, z]);
    await ep.mouse.move(c.x, c.y); await ep.mouse.down(); await ep.waitForTimeout(80); await ep.mouse.up(); await ep.waitForTimeout(300);
  };
  const pick = (t) => ep.evaluate((n) => { document.querySelector(`#toolbar .tool[data-tool="${n}"]`).click(); return 1; }, t);
  const ac = () => ep.evaluate(() => ({ ...window.__ac, on: document.getElementById('audio-tick').checked, stored: localStorage.getItem('sg-editor-tick') }));
  const wall = async (x0, x1, z) => { await pick('wall'); await click(x0, z); await click(x1, z); await ep.keyboard.press('Escape'); };
  const door = async (x, z, kind) => { await pick('door'); await ep.evaluate((k) => { window.app.editor.setDoorKind(k); return 1; }, kind); await click(x, z); };

  await boot();
  let a = await ac();
  ok(a.on === false && a.stored === null && a.made === 0, 'a first visit: the tick is off and no AudioContext exists', JSON.stringify(a));
  await wall(36, 76, 56);
  await door(48, 56, 'single');
  a = await ac();
  ok(a.made === 0 && a.started === 0, 'placing a wall and a door with the tick off makes no context and no tick', JSON.stringify(a));
  await ep.evaluate(() => { const c = document.getElementById('audio-tick'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
  a = await ac();
  ok(a.made === 1 && a.stored === '1', 'turning it on makes the context (the gesture) and stores the choice under sg-editor-tick', JSON.stringify(a));
  await wall(36, 76, 68);
  a = await ac();
  ok(a.started === 1, 'a wall placed now ticks once', JSON.stringify(a));
  await door(48, 68, 'single');
  a = await ac();
  ok(a.started === 2, 'a door placed now ticks once', JSON.stringify(a));
  await door(64, 68, 'window');
  a = await ac();
  ok(a.started === 3, 'a window cut into the wall ticks too', JSON.stringify(a));
  await pick('door'); await click(64, 68);                          // the same kind on the same spot takes it back out
  a = await ac();
  ok(a.started === 3, 'taking a window out again is silent', JSON.stringify(a));
  await boot();
  a = await ac();
  ok(a.on === true && a.made === 0, 'a reload remembers it is on but still makes no context at boot', JSON.stringify(a));
  await wall(36, 76, 84);
  a = await ac();
  ok(a.made === 1 && a.started === 1, 'the first wall after the reload makes the context and ticks', JSON.stringify(a));
  await ep.evaluate(() => { const c = document.getElementById('audio-tick'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });
  await wall(36, 76, 100);
  a = await ac();
  ok(a.started === 1 && a.stored === null, 'turned off again, a new wall is silent and the choice is forgotten', JSON.stringify(a));
  ok(errors.length === 0, 'no page errors in the editor', errors.join(' | '));
  await ctx3.close();
} finally {
  await browser.close();
  server.close();
  await rm(scratch, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
