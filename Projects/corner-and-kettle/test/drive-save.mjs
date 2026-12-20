// drive-save.mjs — Corner & Kettle in a real browser, with real clicks.
//
//   node Projects/corner-and-kettle/test/drive-save.mjs
//
// The Node suite next door (smoke-save.mjs) drives the save schema directly and
// is blind to the wiring: whether the module script actually ran, whether the
// bar mounted, whether an import redraws the shop. That is what this is for.
// Every beat here is something that only breaks in a browser.
//
// Imports the shared harness from Tools/board-check read-only — same launch
// flags, so requestAnimationFrame keeps running in a window nobody is looking
// at (v7 §6). Without those flags the clock stalls and the progress bars on the
// Base and Milk stations never fire their callbacks, which reads exactly like a
// broken game.
//
// Exits non-zero on any missed beat (locked decision #13).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Outside the repo on purpose. Four of the files this writes are deliberately
// corrupt JSON, and `npm run check`'s integrity sweep parses every .json in the
// tree — a fixture in here reads as a broken unit and fails a clean repo.
const OUT = path.join(os.tmpdir(), 'corner-and-kettle-test');
// 8123 checks/shoot, 8124 play-castle, 8125 previews, 8126 games.
const PORT = 8131;
const BASE = `http://127.0.0.1:${PORT}`;
const PAGE = `${BASE}/Projects/corner-and-kettle/`;
const KEY = 'cornerKettleSave_v1';

const harness = path.resolve(HERE, '..', '..', '..', 'Tools', 'board-check', 'harness.mjs');
if (!fs.existsSync(harness)) {
  console.error(`Cannot find the shared harness at ${harness}`);
  process.exit(1);
}
const drive = path.resolve(HERE, '..', '..', '..', 'Tools', 'board-check', 'drive.mjs');
// Windows reads a bare C:\... import as URL scheme `c:` and refuses it (v7 §7).
const { serve, launch, prepPage } = await import(pathToFileURL(harness).href);
const { waitFor } = await import(pathToFileURL(drive).href);

/* ---------- harness ---------- */

let passed = 0;
const failures = [];
const t = {
  ok(cond, label, detail) {
    if (cond) { passed++; process.stdout.write(`  ok    ${label}${detail ? ` — ${detail}` : ''}\n`); return true; }
    failures.push(label + (detail ? ` — ${detail}` : ''));
    process.stdout.write(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}\n`);
    return false;
  },
  section(name) { process.stdout.write(`\n${name}\n`); },
};
const wait = ms => new Promise(r => setTimeout(r, ms));
// `--a11y` runs section 15 alone, on its own page: the cues and the reduced-
// motion rules, about ten seconds instead of the whole file.
const ONLY_A11Y = process.argv.includes('--a11y');
// `--pace` runs section 16 alone the same way: the pace switch on the board.
const ONLY_PACE = process.argv.includes('--pace');
// `--focus` runs sections 17 to 19 alone: the board, the queue, the
// stations row and the open station's panel keeping the keyboard on a redraw.
const ONLY_FOCUS = process.argv.includes('--focus');
// `--guide` runs section 20 alone: the first-shift guide, start to finish.
const ONLY_GUIDE = process.argv.includes('--guide');
// `--sound` runs section 21 alone: which cue each event fires, the first tap
// waking the audio, the café loop decoding and looping, and the mute (AU04).
const ONLY_SOUND = process.argv.includes('--sound');

/**
 * Click a control inside the chalkboard. The panel is a ~3,000 px scroll
 * container, so a row near the bottom sits far outside the viewport: a bare
 * page.click() on the Legacy section's buttons landed on nothing and reported
 * nothing, which is how section 14 first "passed" a purchase that never
 * happened. Scroll it into the middle of the panel first, then click it with
 * the real mouse, so hit-testing still applies.
 */
async function clickInChalkboard(page, selector) {
  await page.$eval(selector, el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await wait(150);
  await page.click(selector);
}

/** The blob on disk, parsed. Only for things a reload has to survive (#39). */
const savedState = p => p.evaluate(k => {
  const raw = localStorage.getItem(k);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}, KEY);

/** Answer a file picker. Has to be registered before the click that opens it. */
async function setFiles(page, file, trigger) {
  if (page.__engine === 'puppeteer') {
    const [chooser] = await Promise.all([page.waitForFileChooser(), trigger()]);
    await chooser.accept([file]);
    return;
  }
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger()]);
  await chooser.setFiles(file);
}

/** Re-hook the export path. A reload throws the last hook away. */
const hookExport = p => p.evaluate(() => {
  window.__exports = [];
  const create = URL.createObjectURL.bind(URL);
  URL.createObjectURL = blob => { blob.text().then(txt => window.__exports.push(txt)); return create(blob); };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!this.download) return click.call(this); };
});

/** Boot the page onto whatever is in storage, waiting for the module to run. */
async function boot(p, { wipe = false } = {}) {
  await p.goto(PAGE, { waitUntil: 'load' });
  if (wipe) {
    await p.evaluate(k => localStorage.removeItem(k), KEY);
    await p.goto(PAGE, { waitUntil: 'load' });
  }
  // The debug hook is the last thing the module assigns, so it is the signal
  // that a `type="module"` script actually parsed and ran.
  await waitFor(p, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  await p.waitForSelector('#save-bar button[data-gvb="export"]');
}

fs.mkdirSync(OUT, { recursive: true });
const server = await serve(PORT);
const browser = await launch();
const p = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });

try {
  sections: {
  if (ONLY_A11Y || ONLY_PACE || ONLY_FOCUS || ONLY_GUIDE || ONLY_SOUND) break sections;
  /* ---------- 1. the page boots at all ---------- */

  t.section('1. the module script runs');
  await boot(p, { wipe: true });
  t.ok(true, 'a type="module" script parsed and ran to the end');
  const day1 = await p.$eval('#dayNum', el => el.textContent);
  t.ok(day1 === '1', 'a wiped browser opens on day 1', `day ${day1}`);
  t.ok((await p.$$('#save-bar button')).length === 2,
    'the save bar mounted export and import, and no third eraser next to New Game');
  const kinds = await p.$$eval('#save-bar button', els => els.map(e => e.dataset.gvb));
  t.ok(kinds.join(',') === 'export,import', 'each button carries its data-gvb', kinds.join(','));
  t.ok((await p.$$('#newGameBtn')).length === 1, 'the game keeps its own New Game button');

  /* ---------- 2. fonts and offsite ---------- */

  t.section('2. vendored fonts, nothing offsite');
  const html = fs.readFileSync(path.resolve(HERE, '..', 'index.html'), 'utf8');
  t.ok(!html.includes('fonts.googleapis.com'), 'the page has zero fonts.googleapis.com hits');
  const faces = await p.evaluate(() => Promise.all([
    ['400', 'Kalam'], ['700', 'Kalam'], ['400', 'Quicksand'], ['600', 'Quicksand'],
    ['700', 'Quicksand'], ['400', '"Space Mono"'], ['700', '"Space Mono"'],
  ].map(([w, f]) => document.fonts.load(`${w} 1rem ${f}`).then(l => `${f} ${w} ${l.length ? 'ok' : 'MISSING'}`))));
  t.ok(faces.every(f => f.endsWith('ok')), 'all seven vendored faces resolve', faces.join(', '));
  const woff = await p.evaluate(() => performance.getEntriesByType('resource')
    .filter(r => r.name.endsWith('.woff2')).map(r => r.name.split('/').pop()));
  t.ok(woff.length === 7 && woff.every(n => n.includes('-latin-')),
    'served from corner-and-kettle/fonts, not a CDN', `${woff.length} files`);
  // page.__blocked is NOT the check for a font hotlink: prepPage fulfills
  // Google Fonts requests locally before the blocked list is written.
  t.ok(p.__blocked.length === 0, 'nothing offsite was refused either', p.__blocked.join(' ') || 'none');

  /* ---------- 2b. the cup and food sheet ---------- */

  t.section('2b. the cups and plates are drawn from the sheet (#810)');
  const sheetState = await waitFor(p, () => window.__CK_DEBUG__.sheet !== 'loading', { timeout: 10000 })
    .then(() => p.evaluate(() => window.__CK_DEBUG__.sheet), () => 'loading');
  t.ok(sheetState === 'loaded', 'the page loaded cups.png itself', sheetState);
  const sheetRes = await p.evaluate(() => performance.getEntriesByType('resource')
    .filter(r => r.name.endsWith('/assets/sprites/cups.png')).map(r => r.name));
  t.ok(sheetRes.length >= 1 && sheetRes[0].startsWith(BASE + '/Projects/corner-and-kettle/'),
    'from this project, not anywhere else', sheetRes.join(' ') || 'never requested');
  const bubbles = await p.$$eval('.customer .bubble', els => els.map(e => ({
    images: e.querySelectorAll('image').length,
    href: e.querySelector('image')?.getAttribute('href') || '',
  })));
  t.ok(bubbles.length > 0 && bubbles.every(b => b.images >= 1 && b.href.endsWith('/assets/sprites/cups.png')),
    'every waiting customer\'s bubble draws from the sheet', JSON.stringify(bubbles.map(b => b.images)));

  // A sheet that will not load says so. The page's own loader is pointed at
  // a file that is not there, before the module runs.
  const p404 = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await p404.evaluateOnNewDocument(() => {
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, get() { return d.get.call(this); },
      set(v) { d.set.call(this, String(v).replace('cups.png', 'cups-not-here.png')); },
    });
  });
  const errors = [];
  p404.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p404.goto(PAGE, { waitUntil: 'load' });
  await waitFor(p404, () => window.__CK_DEBUG__ && window.__CK_DEBUG__.sheet !== 'loading', { timeout: 10000 }).catch(() => {});
  const failed = await p404.evaluate(() => ({ sheet: window.__CK_DEBUG__?.sheet,
    toast: [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' | ') }));
  t.ok(failed.sheet === 'failed' && /cup pictures did not load/.test(failed.toast),
    'a sheet that will not load is a toast, not a blank cup', JSON.stringify(failed));
  t.ok(errors.some(e => e.includes('corner-and-kettle: the cup and food sheet did not load')),
    'and a console error naming the file', errors.filter(e => e.startsWith('corner-and-kettle')).join(' ') || 'none');
  await p404.close();

  /* ---------- 3. actually play ---------- */

  t.section('3. build a drink and serve it');
  // Force a simple hot drink into station 1 so the beat is deterministic:
  // a random order might be food, or want a syrup that isn't unlocked.
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'oat', syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o);
    d.tryAcceptCustomer(o.id);
  });
  await p.waitForSelector('.slot .ticket');
  const ticket = await p.$eval('.slot .ticket', el => el.innerText.replace(/\n/g, ' / '));
  t.ok(/Latte/.test(ticket) && /Oat Milk, steamed/.test(ticket), 'the ticket lists what the cup needs', ticket);
  t.ok(await p.$eval('.slot .servebtn', el => el.disabled), 'Serve is disabled on an empty cup');
  // A disabled control is never mute (#341): it names what the cup needs first.
  const emptyLabel = await p.$eval('.slot .servebtn', el => el.getAttribute('aria-label'));
  t.ok(/Nothing to serve yet/.test(emptyLabel) && /1 espresso shot/.test(emptyLabel) && /Oat Milk, steamed/.test(emptyLabel),
    'and its label says what the cup still needs', emptyLabel);

  const moneyBefore = await p.evaluate(() => window.__CK_DEBUG__.state.money);
  // The S key used to call serveSlot() straight past the disabled button.
  await p.keyboard.press('s');
  await wait(150);
  const afterS = await p.evaluate(() => ({ money: window.__CK_DEBUG__.state.money, serving: !!window.__CK_DEBUG__.state.slots[0]?.serving }));
  t.ok(afterS.money === moneyBefore && !afterS.serving, 'pressing S on the empty cup serves nothing either',
    `$${moneyBefore} -> $${afterS.money}`);

  // Base: pull a shot. This is a runProgress() button — the callback only fires
  // if requestAnimationFrame is running, which is the whole reason for the
  // no-backgrounding flags.
  await p.click('.stationTab[data-tab="base"]');
  await p.click('#btnEspresso');
  await waitFor(p, () => window.__CK_DEBUG__.state.slots[0].cup.shots >= 1, { timeout: 5000 });
  t.ok(true, 'Pull Espresso Shot ran its progress bar to the end and landed a shot');

  await p.click('.stationTab[data-tab="milk"]');
  await p.click('[data-milk="oat"]');
  // Shot in, oat milk poured cold: a real attempt, one line short. The button
  // says so in its text, its style and its name (#341), against the DOM (#39).
  const short = await p.$eval('.slot .servebtn', el => ({ text: el.textContent.trim(), disabled: el.disabled,
    short: el.classList.contains('short'), label: el.getAttribute('aria-label') }));
  t.ok(short.text === 'Serve 1/2' && !short.disabled && short.short, 'a short cup reads "Serve 1/2", enabled, styled as a warning',
    `${short.text}${short.disabled ? ' (disabled)' : ''}${short.short ? ' .short' : ''}`);
  t.ok(/Still missing: Oat Milk, steamed\./.test(short.label), 'and names exactly what is missing', short.label);
  const dotTabs = await p.$$eval('.stationTab', els => els.filter(e => e.querySelector('.needdot')).map(e => e.dataset.tab).join(','));
  t.ok(dotTabs === 'milk', 'the only tab with a still-needed dot is Milk', dotTabs || 'none');
  await p.click('#btnSteam');
  await waitFor(p, () => window.__CK_DEBUG__.state.slots[0].cup.milkSteamed, { timeout: 5000 });
  t.ok(true, 'Steam Milk ran its progress bar to the end');

  const done = await p.evaluate(() => window.__CK_DEBUG__.orderIsComplete(window.__CK_DEBUG__.state.slots[0]));
  t.ok(done, 'the ticket is complete');
  const dots = await p.$$eval('.stationTab .needdot', els => els.length);
  t.ok(dots === 0, 'and no station tab still shows a needed-work dot', `${dots} dots`);
  const full = await p.$eval('.slot .servebtn', el => ({ text: el.textContent.trim(), short: el.classList.contains('short') }));
  t.ok(full.text === 'Serve' && !full.short, 'and the button is plain "Serve" again', full.text);

  await p.click('.slot .servebtn');
  await wait(900);
  const moneyAfter = await p.evaluate(() => window.__CK_DEBUG__.state.money);
  t.ok(moneyAfter > moneyBefore, 'serving it paid', `$${moneyBefore} -> $${moneyAfter}`);
  t.ok(await p.evaluate(() => window.__CK_DEBUG__.state.combo >= 1), 'and started a streak');
  t.ok(await p.evaluate(() => window.__CK_DEBUG__.state.slots[0] === null), 'the station cleared');

  // Now serve one short on purpose, and check the scorer paid what the button said.
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'whole', syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o);
    d.tryAcceptCustomer(o.id);
  });
  await p.click('.stationTab[data-tab="base"]');
  await p.click('#btnEspresso');
  await waitFor(p, () => window.__CK_DEBUG__.state.slots[0]?.cup.shots >= 1, { timeout: 5000 });
  await p.click('.stationTab[data-tab="milk"]');
  await p.click('[data-milk="whole"]');
  const shortText = await p.$eval('.slot .servebtn', el => el.textContent.trim());
  const acc0 = await p.evaluate(() => ({ sum: window.__CK_DEBUG__.state.dayStats.accuracySum, n: window.__CK_DEBUG__.state.dayStats.accuracyCount }));
  await p.click('.slot .servebtn');
  await wait(200);
  const acc1 = await p.evaluate(() => ({ sum: window.__CK_DEBUG__.state.dayStats.accuracySum, n: window.__CK_DEBUG__.state.dayStats.accuracyCount,
    combo: window.__CK_DEBUG__.state.combo }));
  const scored = Math.round((acc1.sum - acc0.sum) * 1000) / 1000;
  t.ok(shortText === 'Serve 1/2' && acc1.n === acc0.n + 1 && scored === 0.5,
    'serving the "Serve 1/2" cup scored it at exactly 1/2', `${shortText}, ratio ${scored}`);
  t.ok(acc1.combo === 0, 'and a short cup ends the streak, as it always has');
  await wait(700);

  // A Frappe by hand, the way the Blend station's hint says: a shot, milk, then
  // blend. Blending kept an espresso base as 'espresso', so the ticket's
  // "Blended base" line could never tick and a hand-built Frappe topped out at
  // 2/3 (#343). Only a barista, who sets the base directly, could finish one.
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'frappe', price: 65,
      custom: { milk: 'skim', syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o);
    d.tryAcceptCustomer(o.id);
  });
  await p.click('.stationTab[data-tab="base"]');
  await p.click('#btnEspresso');
  await waitFor(p, () => window.__CK_DEBUG__.state.slots[0]?.cup.shots >= 1, { timeout: 5000 });
  await p.click('.stationTab[data-tab="milk"]');
  await p.click('[data-milk="skim"]');
  await p.click('.stationTab[data-tab="blend"]');
  await p.click('#btnBlend');
  await waitFor(p, () => window.__CK_DEBUG__.state.slots[0]?.cup.blended, { timeout: 5000 });
  await wait(100);
  const frappe = await p.$eval('.slot .servebtn', el => el.textContent.trim());
  t.ok(frappe === 'Serve' && await p.evaluate(() => window.__CK_DEBUG__.orderIsComplete(window.__CK_DEBUG__.state.slots[0])),
    'a Frappe built by hand (shot, milk, blend) is complete', frappe);
  await p.evaluate(() => { const s = window.__CK_DEBUG__.state; s.slots[0] = null; });

  /* ---------- 4. the clock runs and a day ends ---------- */

  t.section('4. the day loop');
  const phase0 = await p.$eval('#phaseLabel', el => el.textContent);
  await p.evaluate(() => { window.__CK_DEBUG__.state.shiftElapsed = 34000 * 1.2; });
  await wait(400);
  const phase1 = await p.$eval('#phaseLabel', el => el.textContent);
  t.ok(phase0 === 'Dawn' && phase1 === 'Morning Rush', 'the clock advances the phase', `${phase0} -> ${phase1}`);

  // Warp to the end of the shift and let the loop notice.
  await p.evaluate(() => { window.__CK_DEBUG__.state.shiftElapsed = 34000 * 4 - 50; });
  await waitFor(p, () => document.getElementById('modalOverlay').classList.contains('show'),
    { timeout: 8000 });
  const summary = await p.$eval('#modalBody', el => el.innerText.replace(/\n+/g, ' / '));
  t.ok(/Drinks served/.test(summary) && /Reputation/.test(summary), 'the day-end summary is built', summary.slice(0, 110));
  t.ok(await p.$eval('#modalTitle', el => el.textContent) === 'Day 1 Complete!', 'titled with the day that just ended');
  const savedAtDayEnd = await savedState(p);
  t.ok(savedAtDayEnd && savedAtDayEnd.__v === 1, 'end of day wrote a versioned save', `__v ${savedAtDayEnd?.__v}`);

  await p.click('#modalBtn');
  await wait(300);
  t.ok(await p.$eval('#dayNum', el => el.textContent) === '2', 'Start Next Shift opens day 2');
  t.ok(await p.evaluate(() => window.__CK_DEBUG__.state.shiftElapsed < 1000), 'with the clock back at Dawn');

  /* ---------- 5. the save round trip ---------- */

  t.section('5. play, reload, same shop');
  // A shop worth losing: bought recipe, third station, staff, a preset, a regular.
  const warped = await p.evaluate(() => {
    const d = window.__CK_DEBUG__, s = d.state;
    s.day = 9; s.money = 4210; s.reputation = 71;
    s.unlockedRecipes.add('frappe'); s.unlockedSyrups.add('mocha');
    s.upgrades.add('grinder'); s.upgrades.add('music');
    s.slots = [null, null, null];
    s.loyaltyLevel = 1; s.comboShields = 2; s.shieldsPurchased = 2;
    s.baristas = [{ id: 'b1', name: 'Juno', level: 2, skill: { bar: 1, kitchen: 0, register: 0 }, morale: 80, training: null, working: true, targetSlot: null, acc: 0 }];
    s.presets = [{ id: 'p1', name: 'Oat Vanilla Latte', cup: { base: 'espresso', shots: 2, milk: 'oat',
      milkSteamed: true, syrup: 'vanilla', toppings: ['whip'], ice: false, blended: false } }];
    s.regulars = { Nora: { order: { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'oat', syrup: 'vanilla', toppings: ['whip'], ice: false } },
      visits: 4, lastDay: 8, satisfaction: 72, tolerance: 1.16, stopped: false } };
    d.saveState();
    return { day: s.day, money: s.money };
  });

  await p.goto(PAGE, { waitUntil: 'load' });
  await waitFor(p, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  const back = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { day: s.day, money: s.money, stations: s.slots.length, staff: s.baristas.length,
      staffLevel: s.baristas[0]?.level, staffSkillBar: s.baristas[0]?.skill?.bar,
      presetShots: s.presets[0]?.cup.shots, presetName: s.presets[0]?.name,
      regulars: Object.keys(s.regulars), nora: s.regulars.Nora,
      frappe: s.unlockedRecipes.has('frappe'), grinder: s.upgrades.has('grinder'),
      loyalty: s.loyaltyLevel, shields: s.comboShields, rep: s.reputation };
  });
  t.ok(back.day === 9 && back.money === warped.money, 'day and takings survived the reload', `day ${back.day}, $${back.money}`);
  t.ok(back.stations === 3, 'the bought third station survived');
  t.ok(back.staff === 1 && back.staffLevel === 2 && back.staffSkillBar === 1, 'Juno came back a bar-trained Senior');
  // targetSlot and acc are deliberately not saved, so assert that on the blob:
  // the live values are fair game for the game loop the moment the page boots,
  // and reading them a beat later is a race, not a check (#39).
  const blob = await savedState(p);
  t.ok(blob.baristas[0].targetSlot === undefined && blob.baristas[0].acc === undefined,
    'a staffer\'s claimed slot and step timer are not persisted');
  t.ok(back.presetShots === 2 && back.presetName === 'Oat Vanilla Latte', 'the preset survived intact');
  // Not an exact key match: init rebuilds the queue with three random orders and
  // any of them can mint a new named regular, so `=== 'Nora'` is a coin flip
  // dressed as an assertion (locked decision #40).
  t.ok(back.regulars.includes('Nora'), 'Nora is still a regular', back.regulars.join(',') || 'none');
  t.ok(back.nora?.order?.recipeId === 'latte' && back.nora?.order?.custom?.milk === 'oat'
    && back.nora?.order?.custom?.toppings?.join(',') === 'whip',
    'with her standing order intact', JSON.stringify(back.nora?.order?.custom));
  // >= 4, not === 4: init() rebuilds the queue with three random orders and,
  // same coin flip as the name match above, one of them can be Nora walking
  // in again, which bumps her visit count for real (#40, #349). Tolerance
  // only moves on a serve, so it survives exactly.
  t.ok((back.nora?.visits ?? 0) >= 4 && Math.abs((back.nora?.tolerance ?? 0) - 1.16) < 1e-9,
    'and her visit count and tolerance too (#349)', `visits ${back.nora?.visits}, tolerance ${back.nora?.tolerance}`);
  t.ok(back.frappe && back.grinder, 'bought recipe and equipment survived');
  t.ok(back.loyalty === 1 && back.shields === 2 && back.rep === 71, 'loyalty, shields and reputation survived');
  t.ok(await p.$eval('#dayNum', el => el.textContent) === '9', 'and the topbar says day 9 too');
  t.ok((await p.$$('.customer')).length > 0, 'the queue was rebuilt, so the shop is playable');

  /* ---------- 6. export to a file ---------- */

  t.section('6. export');
  await hookExport(p);
  await p.click('#chalkToggle');
  await wait(400);
  await p.click('#save-bar [data-gvb="export"]');
  await waitFor(p, () => window.__exports && window.__exports.length > 0, { timeout: 5000 });
  const text = await p.evaluate(() => window.__exports[0]);
  let env = null;
  try { env = JSON.parse(text); } catch (e) { /* asserted below */ }
  t.ok(!!env && env.format === 'gvb-save', 'Export save wrote a gvb-save envelope');
  t.ok(env?.game === 'corner-and-kettle' && env?.version === 1, 'stamped with the game and version',
    `${env?.game} v${env?.version}`);
  t.ok(env?.state?.day === 9 && env?.state?.money === warped.money, 'holding the shop as it stands',
    `day ${env?.state?.day}, $${env?.state?.money}`);
  t.ok(env?.state?.presets?.[0]?.cup?.shots === 2, 'including the preset');
  const exportFile = path.join(OUT, 'ck-export.json');
  fs.writeFileSync(exportFile, text);
  t.ok(fs.statSync(exportFile).size > 200, 'and it is a real file on disk', `${fs.statSync(exportFile).size} bytes`);

  /* ---------- 7. a cleared browser, then import ---------- */

  t.section('7. cleared browser, imported file');
  await boot(p, { wipe: true });
  t.ok(await p.evaluate(() => window.__CK_DEBUG__.state.day) === 1, 'wiped back to day 1 before importing');
  await p.click('#chalkToggle');
  await wait(400);
  await setFiles(p, exportFile, () => p.click('#save-bar [data-gvb="import"]'));
  await wait(900);
  const imported = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { day: s.day, money: s.money, stations: s.slots.length, staff: s.baristas[0]?.name,
      preset: s.presets[0]?.name, regulars: Object.keys(s.regulars), queue: s.queue.length };
  });
  t.ok(imported.day === 9 && imported.money === warped.money, 'importing the file restored the shop over a wiped save',
    `day ${imported.day}, $${imported.money}`);
  t.ok(imported.stations === 3 && imported.staff === 'Juno' && imported.preset === 'Oat Vanilla Latte',
    'stations, staff and presets all came back');
  t.ok(imported.regulars.includes('Nora'), 'and so did the regular', imported.regulars.join(',') || 'none');
  t.ok(imported.queue > 0, 'the import redrew a playable queue rather than an empty counter');
  t.ok(await p.$eval('#dayNum', el => el.textContent) === '9', 'the topbar redrew to the imported day');
  t.ok((await savedState(p)).day === 9, 'and the import was written to storage, so a reload keeps it');

  /* ---------- 8. a corrupt file is refused ---------- */

  t.section('8. a corrupt file is refused');
  const badFiles = {
    'ck-corrupt-truncated.json': '{"format":"gvb-save","game":"corner-and-kettle","version":1,"state":{"day":9,',
    'ck-corrupt-shape.json': JSON.stringify({ format: 'gvb-save', game: 'corner-and-kettle', version: 1,
      state: { day: 'banana', money: 'free' } }),
    'ck-corrupt-othergame.json': JSON.stringify({ format: 'gvb-save', game: 'closing-time', version: 1,
      state: { day: 40, money: 90000, unlockedRecipes: [] } }),
    'ck-corrupt-notasave.json': JSON.stringify({ hello: 'world' }),
  };
  for (const [name, body] of Object.entries(badFiles)) {
    const f = path.join(OUT, name);
    fs.writeFileSync(f, body);
    await setFiles(p, f, () => p.click('#save-bar [data-gvb="import"]'));
    await wait(700);
    const still = await p.evaluate(() => ({ day: window.__CK_DEBUG__.state.day, money: window.__CK_DEBUG__.state.money }));
    t.ok(still.day === 9 && still.money === warped.money, `${name} was refused and the shop is untouched`,
      `still day ${still.day}, $${still.money}`);
  }
  const toastText = await p.$$eval('#toastWrap .toast', els => els.map(e => e.textContent).join(' | '));
  t.ok(/not a valid corner-and-kettle save/i.test(toastText), 'and the player was told why', toastText.slice(0, 90));
  t.ok(p.__errs.filter(e => e.startsWith('pageerror')).length === 0,
    'no uncaught error anywhere in the four refusals', p.__errs.join(' | ') || 'clean');

  /* ---------- 9. a save written before this session's changes ---------- */

  t.section('9. a save from the old hand-rolled writer');
  // Byte-for-byte what the previous saveState() wrote: no __v, and staff as a
  // single baristaLevel from the build before that. Seeded, then reloaded.
  const legacy = {
    day: 14, money: 6100,
    unlockedRecipes: ['drip', 'americano', 'latte', 'cappuccino', 'icedcoffee', 'mocha', 'caramelmac'],
    unlockedSyrups: ['vanilla', 'caramel', 'mocha'],
    unlockedToppings: ['whip', 'cinnamon'],
    unlockedFoods: ['croissant', 'bagel', 'muffin'],
    stationCount: 3, muted: true, baristaLevel: 2,
    regulars: { Otis: { food: true, foodId: 'bagel', price: 26 } },
    presets: [{ id: 'pOld', name: 'Legacy Latte', cup: { base: 'espresso', milk: 'whole' } }],
  };
  await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, legacy]);
  await p.goto(PAGE, { waitUntil: 'load' });
  await waitFor(p, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  const old = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { day: s.day, money: s.money, stations: s.slots.length, muted: s.muted,
      staff: s.baristas.length, staffName: s.baristas[0]?.name, staffLevel: s.baristas[0]?.level,
      rep: s.reputation, prestige: s.prestigeLevel, loyalty: s.loyaltyLevel,
      trigger: s.eventTriggerAt, upgrades: [...s.upgrades].length,
      presetShots: s.presets[0]?.cup.shots, presetToppings: s.presets[0]?.cup.toppings,
      regularIsFood: s.regulars.Otis?.order?.isFood, regularFoodId: s.regulars.Otis?.order?.foodId };
  });
  t.ok(old.day === 14 && old.money === 6100, 'an unversioned save still boots', `day ${old.day}, $${old.money}`);
  t.ok(old.stations === 3 && old.muted === true, 'stations and the mute setting survived');
  t.ok(old.staff === 1 && old.staffName === 'Pip' && old.staffLevel === 2,
    'baristaLevel migrated to one Senior with a name', `${old.staffName} L${old.staffLevel}`);
  t.ok(old.rep === 50 && old.prestige === 0 && old.loyalty === 0 && old.upgrades === 0,
    'every field added since filled in');
  t.ok(Number.isFinite(old.trigger) && old.trigger > 0,
    'the day\'s event time was rolled rather than left undefined', String(old.trigger));
  t.ok(old.presetShots === 0, 'a preset cup with no shots repaired to 0, not undefined', String(old.presetShots));
  t.ok(Array.isArray(old.presetToppings) && old.presetToppings.length === 0,
    'and its missing toppings list repaired to []');
  t.ok(old.regularIsFood === true && old.regularFoodId === 'bagel',
    'a regular saved with the old `food` flag reads as a food order');

  // The two bugs this guards, both from the same legacy preset:
  //   cup.toppings missing -> applyPreset's [...src.toppings] throws, so the
  //     preset silently does nothing at all
  //   cup.shots missing    -> cup.shots++ is NaN, NaN >= 1 is false forever,
  //     and the base line on the ticket can never be ticked off
  // Assert the apply LANDED before asserting the arithmetic. Without that first
  // check this beat passes when the spread throws, because a thrown applyPreset
  // leaves the untouched newCup() behind — which has shots: 0 already.
  const errsBefore = p.__errs.length;
  const applied = await p.evaluate(() => {
    const d = window.__CK_DEBUG__, s = d.state;
    s.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'whole', syrup: undefined, toppings: [], ice: false } });
    s.queue.push(o);
    d.tryAcceptCustomer(o.id);
    document.querySelector('.stationTab[data-tab="presets"]').click();
    let threw = null;
    try { document.querySelector('[data-apply-preset="pOld"]').click(); }
    catch (e) { threw = String(e); }
    const cup = s.slots[0].cup;
    const before = cup.shots;
    cup.shots++;
    return { threw, landed: cup.base === 'espresso' && cup.milk === 'whole',
      before, after: cup.shots, satisfiable: cup.shots >= 1 };
  });
  await wait(200);
  // An exception thrown inside a click handler never reaches the .click() call
  // site — it surfaces as an uncaught window error instead, which is why the
  // try/catch above cannot be the check. Watch the page's error stream.
  const newErrs = p.__errs.slice(errsBefore);
  t.ok(!applied.threw && newErrs.length === 0, 'applying a legacy preset raised nothing',
    newErrs.join(' | ') || 'clean');
  t.ok(applied.landed, 'and it actually landed on the cup rather than doing nothing');
  t.ok(applied.before === 0 && applied.after === 1 && applied.satisfiable,
    'then pulling a shot gives 1, not NaN', `${applied.before} -> ${applied.after}`);

  /* ---------- 10. a hand-edited save can't take the loop down ---------- */

  t.section('10. a hand-edited save that used to freeze the game');
  // loyaltyLevel indexes LOYALTY_UPGRADES on every spawn and every serve. An
  // out-of-range value threw inside the rAF loop, which is a frozen shop.
  await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, {
    day: 4, money: 800, unlockedRecipes: ['drip', 'latte'], unlockedFoods: [],
    loyaltyLevel: 9, comboShields: 99, reputation: 5000, stationCount: 2.5,
    baristas: [{ id: 'x', level: 7 }, { id: 'y', level: 1 }, { id: 'z', level: 1 }, { id: 'w', level: 1 }],
    // "Nonesuch" is deliberately not one of REGULAR_NAMES. Keying the broken
    // regular on a real name makes the "was it dropped" check a coin flip,
    // because init's three random orders can mint a fresh one of those and put
    // the name straight back (locked decision #40).
    regulars: { Nonesuch: { isFood: false, recipeId: 'pumpkinspice' }, Gideon: { isFood: false, recipeId: 'latte' } },
    presets: [{ id: 'p', name: 'x' }],
    dailyModifierId: 'nonsense', upgrades: ['teleporter'],
  }]);
  await p.goto(PAGE, { waitUntil: 'load' });
  await waitFor(p, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  const clamped = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { loyalty: s.loyaltyLevel, shields: s.comboShields, rep: s.reputation,
      stations: s.slots.length, staff: s.baristas.length, staffLevel: s.baristas[0]?.level,
      regulars: Object.keys(s.regulars), modifier: s.dailyModifierId,
      upgrades: [...s.upgrades], presetToppings: s.presets[0]?.cup?.toppings,
      foods: [...s.unlockedFoods] };
  });
  t.ok(clamped.loyalty === 2, 'loyaltyLevel 9 clamped to the table length', String(clamped.loyalty));
  t.ok(clamped.shields === 3 && clamped.rep === 100, 'shields and reputation clamped');
  t.ok(clamped.stations === 3, 'stationCount 2.5 rounded — new Array(2.5) throws outright', String(clamped.stations));
  t.ok(clamped.staff === 3 && clamped.staffLevel === 1, 'the roster clamped to the cap and the bad tier read as Junior');
  t.ok(!clamped.regulars.includes('Nonesuch') && clamped.regulars.includes('Gideon'),
    'the regular wanting a recipe that does not exist was dropped, the one next to them kept',
    clamped.regulars.join(','));
  t.ok(clamped.modifier === null && clamped.upgrades.length === 0, 'unknown modifier and upgrade ids dropped');
  t.ok(Array.isArray(clamped.presetToppings), 'a preset with no cup at all got one');
  t.ok(clamped.foods.length === 2, 'an emptied food menu was unioned back to the starters — rand([]) is undefined');

  // Now let it actually run: spawns and serves are where the throws happened.
  await p.evaluate(() => { window.__CK_DEBUG__.state.shiftElapsed = 34000 * 1.1; });
  await wait(2500);
  const alive = await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    const before = d.state.shiftElapsed;
    return new Promise(r => setTimeout(() => r({
      moved: d.state.shiftElapsed > before, queue: d.state.queue.length,
    }), 1200));
  });
  t.ok(alive.moved, 'the game loop is still running after loading that save');
  t.ok(alive.queue > 0, 'and customers are still spawning', `${alive.queue} in the queue`);
  t.ok(p.__errs.filter(e => e.startsWith('pageerror')).length === 0,
    'no uncaught page error across the whole run', p.__errs.join(' | ') || 'clean');

  /* ---------- 11. New Game ---------- */

  t.section('11. New Game');
  // The chalkboard slides in from off-screen, so both New Game and the save bar
  // sit outside the viewport until it is opened. Playwright still calls them
  // "visible" and then times out trying to click, which is a confusing failure
  // for the next person: open the panel first.
  await p.evaluate(() => { window.confirm = () => true; });
  await p.click('#chalkToggle');
  await wait(500);
  await p.click('#newGameBtn');
  await wait(600);
  const fresh = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { day: s.day, money: s.money, stations: s.slots.length, staff: s.baristas.length,
      recipes: [...s.unlockedRecipes].length, queue: s.queue.length, trigger: s.eventTriggerAt };
  });
  t.ok(fresh.day === 1 && fresh.money === 60, 'New Game reopens on day 1 with the starting float',
    `day ${fresh.day}, $${fresh.money}`);
  t.ok(fresh.stations === 2 && fresh.staff === 0 && fresh.recipes === 5, 'and the day-one shop');
  t.ok(fresh.queue > 0, 'with a queue already forming');
  t.ok(fresh.trigger > 0, 'and an event time rolled, not 0 — a 0 fires the day\'s event at Dawn',
    String(fresh.trigger));
  t.ok((await savedState(p)).day === 1, 'the fresh shop was written to storage');

  /* ---------- 12. keyboard and screen reader ---------- */

  t.section('12. keyboard and screen reader');
  await boot(p, { wipe: true });
  const a11y = await p.evaluate(() => {
    const headings = [...document.querySelectorAll('h1,h2,h3')].map(h => +h.tagName[1]);
    const custs = [...document.querySelectorAll('.customer')];
    return {
      headings,
      custCount: custs.length,
      custAreButtons: custs.every(c => c.tagName === 'BUTTON'),
      custLabels: custs.map(c => c.getAttribute('aria-label')),
      toastLive: document.getElementById('toastWrap').getAttribute('aria-live'),
      emojiOnlyUnnamed: [...document.querySelectorAll('button')].filter(b =>
        /^[\p{Emoji}️\s]+$/u.test(b.textContent.trim()) && !b.getAttribute('aria-label')).length,
    };
  });
  t.ok(a11y.headings.every((lvl, i) => i === 0 ? lvl === 1 : lvl - a11y.headings[i - 1] <= 1),
    'heading levels never skip a step', a11y.headings.join(' → '));
  t.ok(a11y.custCount > 0 && a11y.custAreButtons,
    'every waiting customer is a real button, so the queue is keyboard-reachable',
    `${a11y.custCount} customers`);
  t.ok(a11y.custLabels.every(l => l && /waiting for .+patience left/.test(l)),
    'each one is named with the order and how long they will wait',
    a11y.custLabels[0]?.slice(0, 76));
  t.ok(a11y.toastLive === 'polite', 'the toast strip is a live region', String(a11y.toastLive));
  t.ok(a11y.emojiOnlyUnnamed === 0, 'no emoji-only button is left without an accessible name');

  // Tab to the first customer and take their order with the keyboard alone.
  const taken = await p.evaluate(async () => {
    const first = document.querySelector('.customer');
    first.focus();
    const focused = document.activeElement === first;
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    first.click();  // what Enter on a <button> does natively
    await new Promise(r => setTimeout(r, 200));
    return { focused, inStation: !!window.__CK_DEBUG__.state.slots.find(s => s !== null) };
  });
  t.ok(taken.focused, 'a customer can take focus');
  t.ok(taken.inStation, 'and Enter on them puts the order into a station');

  /* ---------- 12b. both hands on the keys (Phase 8) ---------- */

  t.section('12b. both hands on the keys');
  // Start from a known cup so the beats below are about the keyboard and not
  // about which order the queue happened to spawn.
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.slots = d.state.slots.map(() => null);
    d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'oat', syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o);
    d.tryAcceptCustomer(o.id);
  });
  await p.waitForSelector('.slot .ticket');
  await p.click('.stationTab[data-tab="base"]');

  /**
   * The legend and the bindings, read separately off the page. The phase's
   * claim is that they come from one array; two readings that disagree is the
   * failure it is written against, so neither side re-derives the other here.
   */
  const keyMap = () => p.evaluate(() => ({
    legend: [...document.querySelectorAll('#keyLegend .legendRow')].map(r => r.textContent.trim()),
    // key and the words printed next to it, as one string per entry. Keys
    // alone are too weak to catch a legend that has stopped reading the
    // buttons: a hardcoded "Q W E" matches the Base tab's real keys exactly
    // (#147 — a claim the comparison cannot distinguish is worth nothing).
    legendPairs: [...document.querySelectorAll('#keyLegend .legendRow')].slice(1)
      .flatMap(r => [...r.querySelectorAll('.kk')].map(k =>
        `${k.textContent.trim().toLowerCase()}=${k.parentElement.textContent.slice(k.textContent.length).trim()}`)),
    legendOff: [...document.querySelectorAll('#keyLegend .legendRow .off .kk')].map(k => k.textContent.trim().toLowerCase()),
    btns: [...document.querySelectorAll('#stationsAll .actionbtn')].map(b => ({
      name: b.textContent.trim(),
      key: b.getAttribute('aria-keyshortcuts'),
      nokey: b.hasAttribute('data-nokey'),
      disabled: b.disabled,
      title: b.title,
    })),
  }));

  const base = await keyMap();
  t.ok(/^Keys/.test(base.legend[0]) && /serve the focused station/.test(base.legend[0])
    && /previous \/ next station/.test(base.legend[0]),
    'the legend is on screen and names the keys that are not the panel\'s', base.legend[0]);
  t.ok(base.btns.length === 3 && base.btns.every(b => b.key),
    'every control in the Base tab carries aria-keyshortcuts',
    base.btns.map(b => `${b.key}=${b.name}`).join(' '));
  t.ok(base.btns.map(b => b.key).join('') === 'qwe',
    'and they are the first letters of the map, in the order they are rendered',
    base.btns.map(b => b.key).join(''));
  const pairsOf = m => m.btns.filter(b => !b.nokey).map(b => `${b.key}=${b.name}`).join(' · ');
  t.ok(base.legendPairs.join(' · ') === pairsOf(base),
    'the legend prints exactly the keys the buttons answer to, and names the same controls',
    `legend [${base.legendPairs.join(' · ')}] vs buttons [${pairsOf(base)}]`);
  t.ok(base.btns.every(b => b.title.includes(`Shortcut: ${b.key.toUpperCase()}`)),
    'and each button says its own key on hover', base.btns[0].title);

  // Build the drink with nothing but keystrokes: 1 for the Base tab, the key
  // the page says pulls a shot, 2 for Milk, the key for oat, the key to steam.
  const shotKey = base.btns.find(b => /Pull Espresso Shot/.test(b.name)).key;
  await p.keyboard.press('1');
  await p.keyboard.press(shotKey);
  // Caught rather than awaited bare: a key that does nothing is the failure
  // this beat exists for, and an uncaught TimeoutError kills the process
  // before the twelve beats below it get to say anything.
  const landed = await waitFor(p, () => window.__CK_DEBUG__.state.slots[0].cup.shots >= 1,
    { timeout: 5000 }).then(() => true, () => false);
  t.ok(landed, `pressing ${shotKey.toUpperCase()} ran the progress bar and landed a shot`);

  await p.keyboard.press('2');
  const milk0 = await keyMap();
  const steam0 = milk0.btns.find(b => /Steam Milk/.test(b.name));
  t.ok(steam0.disabled && !!steam0.key && milk0.legendOff.includes(steam0.key),
    'Steam Milk is bound before it is usable, and the legend shows it dimmed rather than skipping it',
    `key ${steam0.key}, ${milk0.legendOff.length} dimmed`);
  // A key on a disabled control does nothing. What this actually guards is
  // that pressKey clicks the button rather than reaching past it to the
  // handler: the disabled refusal is the DOM's, and a version of pressKey
  // that dispatched its own click event would steam an empty cup. That is the
  // shape of the bug the S key had before #341.
  //
  // Waited out of the page's own clock, not a guessed number: Steam Milk is a
  // progress-bar button, so a 200 ms wait reports "nothing happened" about a
  // bar that had 700 ms left to run and passes against a pressKey that has
  // stopped honouring the gate entirely.
  const steamMs = await p.evaluate(() => window.__CK_DEBUG__.sim.cupActionMs('steamMilk'));
  await p.keyboard.press(steam0.key);
  await wait(steamMs + 500);
  t.ok(await p.evaluate(() => !window.__CK_DEBUG__.state.slots[0].cup.milkSteamed),
    'and pressing its key with no milk in the cup steams nothing', `waited ${steamMs + 500}ms`);

  const oatKey = milk0.btns.find(b => /Oat Milk/.test(b.name)).key;
  await p.keyboard.press(oatKey);
  await wait(150);
  t.ok(await p.evaluate(() => window.__CK_DEBUG__.state.slots[0].cup.milk === 'oat'),
    `${oatKey.toUpperCase()} poured the oat milk`);
  const milk1 = await keyMap();
  const steamKey = milk1.btns.find(b => /Steam Milk/.test(b.name)).key;
  t.ok(steamKey === steam0.key && !milk1.legendOff.includes(steamKey),
    'Steam Milk keeps its key and loses the dim once milk is in the cup — the map does not shift under the hand',
    `${steam0.key} -> ${steamKey}`);
  await p.keyboard.press(steamKey);
  const steamed = await waitFor(p, () => window.__CK_DEBUG__.state.slots[0].cup.milkSteamed,
    { timeout: 5000 }).then(() => true, () => false);
  t.ok(steamed, `${steamKey.toUpperCase()} steamed it`);

  const ready = await p.$eval('.slot .servebtn', el => el.textContent.trim());
  t.ok(ready === 'Serve', 'the cup the keyboard built reads as complete on the button', ready);
  const keyMoney = await p.evaluate(() => window.__CK_DEBUG__.state.money);
  await p.keyboard.press('s');
  await wait(900);
  const servedByKey = await p.evaluate(() => ({
    money: window.__CK_DEBUG__.state.money,
    slot: window.__CK_DEBUG__.state.slots[0],
  }));
  t.ok(servedByKey.money > keyMoney && servedByKey.slot === null,
    'a full drink built and served with the keyboard alone paid and cleared the station',
    `$${keyMoney} -> $${servedByKey.money}`);

  // [ and ] across the stations. The DOM is the assertion (#39): the focus
  // ring is a class on the slot, and the station panel follows it.
  const slotFocus = () => p.evaluate(() => ({
    idx: window.__CK_DEBUG__.state.focusedSlot,
    dom: [...document.querySelectorAll('#slots .slot')].findIndex(el => el.classList.contains('focused')),
    count: document.querySelectorAll('#slots .slot').length,
  }));
  const f0 = await slotFocus();
  await p.keyboard.press(']');
  await wait(120);
  const f1 = await slotFocus();
  await p.keyboard.press('[');
  await wait(120);
  const f2 = await slotFocus();
  t.ok(f0.count >= 2 && f1.idx === (f0.idx + 1) % f0.count && f2.idx === f0.idx,
    '] moves the focused station on and [ moves it back', `${f0.idx} -> ${f1.idx} -> ${f2.idx}`);
  t.ok(f1.dom === f1.idx && f2.dom === f2.idx,
    'and the focus ring in the DOM followed both times', `ring on slot ${f1.dom} then ${f2.dom}`);
  // Wrapping, so the last station is one press from the first.
  await p.evaluate(n => { window.__CK_DEBUG__.state.focusedSlot = n - 1; window.__CK_DEBUG__.renderAll(); }, f0.count);
  await p.keyboard.press(']');
  await wait(120);
  t.ok((await slotFocus()).idx === 0, '] wraps from the last station to the first');

  // A recipe bought without its own syrup says so on the board, and a cup
  // with a shot too many says so at the Base station (#913). The rules are
  // smoke-sim.mjs section 17's; this is the page drawing them.
  const boardRow = () => p.evaluate(() => {
    const short = document.querySelector('#chalkContent [data-recipe-short="mocha"]');
    const row = [...document.querySelectorAll('#chalkContent .chalk-item')].find(el => /Mocha \(\$55\)/.test(el.textContent));
    return { short: short ? short.textContent.replace(/\s+/g, ' ').trim() : null, row: row ? row.textContent.replace(/\s+/g, ' ').trim() : null,
      button: !!(row && row.querySelector('button')) };
  });
  await p.evaluate(() => { const d = window.__CK_DEBUG__; d.state.money = 9999; d.renderAll(); });
  const board0 = await boardRow();
  await p.evaluate(() => { const d = window.__CK_DEBUG__; d.doUnlock('recipe', 'mocha'); d.renderAll(); });
  await wait(150);
  const board1 = await boardRow();
  t.ok(board0.button && board0.short === null, 'before it is bought, Mocha is an Unlock button on the board', board0.row);
  t.ok(board1.short !== null && /nobody orders it until you buy Mocha syrup \(\$35\), below/.test(board1.short) && !board1.button && !/✓/.test(board1.short),
    'bought with its syrup not bought, the row says what to buy and carries no tick', board1.short);
  const baseHint = async shots => p.evaluate(shots => {
    const d = window.__CK_DEBUG__;
    d.state.slots[0] = null; d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'ristretto', price: 42, custom: { milk: undefined, syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o); d.tryAcceptCustomer(o.id);
    d.state.focusedSlot = 0; d.state.stationTab = 'base';
    Object.assign(d.state.slots[0].cup, { base: 'espresso', shots });
    d.renderAll();
    return [...document.querySelectorAll('.stationBlock .draghint')].map(el => el.textContent.replace(/\s+/g, ' ').trim()).find(x => /Shots in cup/.test(x)) || null;
  }, shots);
  const hint1 = await baseHint(1), hint2 = await baseHint(2);
  t.ok(hint1 !== null && /Shots in cup: 1/.test(hint1) && !/the ticket asks for/.test(hint1), 'a Ristretto with its one shot has a plain Base hint', hint1);
  t.ok(hint2 !== null && /Shots in cup: 2/.test(hint2) && /the ticket asks for 1: 🗑️ Dump starts the cup over/.test(hint2),
    'a second shot in it says the ticket asked for 1 and that Dump is the way back', hint2);

  // An unlock is a button, a key and a legend row in one render. A syrup
  // bought mid-shift used to leave the legend saying what it said before.
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.slots[0] = null;
    d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'oat', syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o);
    d.tryAcceptCustomer(o.id);
    d.state.focusedSlot = 0;
    d.renderAll();
  });
  await p.keyboard.press('4');
  const syrup0 = await keyMap();
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.money = 9999;
    d.doUnlock('syrup', 'mocha');
  });
  await wait(150);
  const syrup1 = await keyMap();
  t.ok(syrup1.btns.length === syrup0.btns.length + 1
    && syrup1.btns.some(b => /Mocha/.test(b.name) && b.key),
    'an unlocked syrup arrives already bound',
    `${syrup0.btns.length} -> ${syrup1.btns.length} controls`);
  t.ok(syrup1.legendPairs.join(' · ') === pairsOf(syrup1) && /Mocha/.test(syrup1.legend[1]),
    'and the legend redrew with it, still naming exactly the keys the buttons hold',
    syrup1.legend[1]);
  const board2 = await boardRow();
  t.ok(board2.short === null && board2.row !== null && /✓/.test(board2.row), 'and with the syrup bought the Mocha row on the board is a tick again', board2.row);

  // The widest tab the game can build: six presets, each with a delete button
  // beside it. Thirteen controls, ten keys — the deleters opt out so that the
  // six that apply a preset and Save Current all keep one.
  await p.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.presets = ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => ({
      id: 'p' + i, name: 'Build ' + n,
      cup: { base: null, shots: 0, milk: null, milkSteamed: false, syrup: null,
        toppings: [], ice: false, blended: false },
    }));
    d.renderAll();
  });
  await p.keyboard.press('7');
  const presets = await keyMap();
  const bound = presets.btns.filter(b => !b.nokey);
  const deleters = presets.btns.filter(b => b.nokey);
  t.ok(bound.length === 7 && bound.every(b => b.key) && bound.length <= 10,
    'six presets plus Save Current all fit the map', `${bound.length} bound of ${presets.btns.length}`);
  t.ok(deleters.length === 6 && deleters.every(b => !b.key),
    'and the six deleters take no key from them', `${deleters.length} opted out`);
  t.ok(presets.legendPairs.join(' · ') === pairsOf(presets),
    'the legend on the widest tab still matches the buttons exactly',
    presets.legendPairs.join(' · '));
  await p.evaluate(() => { const d = window.__CK_DEBUG__; d.state.presets = []; d.state.slots[0] = null; d.renderAll(); });

  /* ---------- 14. the reopen ledger, and the Legacy board ---------- */

  t.section('14. the reopen ledger and the Legacy board (#360)');
  // Seed a shop worth losing: day 12, money in the till, upgrades, a barista,
  // reputation. The ledger's whole job is to name those before they go.
  await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, {
    day: 12, money: 4000, unlockedRecipes: ['drip', 'americano', 'latte', 'cappuccino', 'icedcoffee', 'mocha'],
    unlockedFoods: ['croissant', 'bagel'], unlockedSyrups: ['vanilla', 'caramel'], unlockedToppings: ['whip', 'cinnamon'],
    stationCount: 2, reputation: 70, loyaltyLevel: 1, comboShields: 2,
    upgrades: ['music', 'grinder'],
    baristas: [{ id: 'b1', name: 'Pip', level: 2, skill: { bar: 1, kitchen: 0, register: 0 }, morale: 60, working: true }],
    meta: { beans: 0, unlocks: [] }, layoutId: 'corner',
  }]);
  await p.goto(PAGE, { waitUntil: 'load' });
  await waitFor(p, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  await p.click('#chalkToggle');
  await wait(400);

  // The reopen row is a button now, not a window.confirm behind one. A stub
  // that records and refuses is installed rather than left alone: with the
  // real dialog the click hangs until the CDP timeout, which is a five-minute
  // protocol error instead of a named failure. Refusing also means a page that
  // did still reach for confirm() never opens the ledger, so both assertions
  // below say so plainly. (A reload throws the stub away, hence here and not
  // in section 11.)
  await p.evaluate(() => {
    window.__confirms = [];
    window.confirm = msg => { window.__confirms.push(String(msg)); return false; };
  });
  const reopenBtn = await p.$('[data-prestige]');
  t.ok(!!reopenBtn, 'the chalkboard offers a Reopen button on day 12');
  const rowText = await p.$eval('[data-prestige]', el => el.closest('.chalk-item').textContent.replace(/\s+/g, ' ').trim());
  t.ok(/\d+ beans?/.test(rowText), 'and the row says what closing now pays, before it is clicked', rowText.slice(0, 110));

  // Through the panel's own scroll, like every other row down here: a bare
  // click died "not clickable" on one run in two at load 5 to 6 (#878's run
  // and #913's), with the row a third of the way down a sliding panel.
  await clickInChalkboard(p, '[data-prestige]');
  await wait(300);
  const shown = await p.evaluate(() => {
    const o = document.getElementById('reopenOverlay');
    return {
      open: o.classList.contains('show'),
      body: document.getElementById('reopenBody').textContent.replace(/\s+/g, ' ').trim(),
      layouts: [...document.querySelectorAll('#reopenLayouts [data-layout]')].map(b => ({ id: b.dataset.layout, disabled: b.disabled })),
      day: window.__CK_DEBUG__.state.day,
      money: window.__CK_DEBUG__.state.money,
      confirms: window.__confirms || [],
    };
  });
  t.ok(shown.open, 'clicking it opens the ledger rather than reopening the shop');
  t.ok(shown.confirms.length === 0, 'and asks through the page, not a window.confirm',
    shown.confirms.join(' | ') || 'confirm() never called');
  t.ok(shown.day === 12 && shown.money === 4000, 'and nothing has happened to the shop yet',
    `day ${shown.day}, $${shown.money}`);
  t.ok(/4,?000 in the till/.test(shown.body), 'the ledger names the till it would empty', shown.body.slice(0, 90));
  t.ok(/Day 12 back to day 1/.test(shown.body), 'and the day it would reset');
  t.ok(/2 equipment, ambiance and business upgrades/.test(shown.body), 'and the upgrades');
  t.ok(/1 barista/.test(shown.body), 'and the barista');
  t.ok(/Reputation 70 back to 50/.test(shown.body), 'and the reputation');
  t.ok(/beans/.test(shown.body), 'and what it pays out');
  t.ok(shown.layouts.length >= 2, 'every layout is offered', shown.layouts.map(l => l.id).join(','));
  t.ok(shown.layouts[0].id === 'corner' && !shown.layouts[0].disabled, "day one's is always pickable");
  t.ok(shown.layouts.filter(l => l.disabled).length >= 1,
    'and the ones above this level are disabled, not hidden',
    shown.layouts.filter(l => l.disabled).map(l => l.id).join(','));

  // Cancelling leaves the shop exactly where it was.
  await p.click('#reopenCancel');
  await wait(250);
  const cancelled = await p.evaluate(() => ({
    open: document.getElementById('reopenOverlay').classList.contains('show'),
    day: window.__CK_DEBUG__.state.day, money: window.__CK_DEBUG__.state.money,
  }));
  t.ok(!cancelled.open && cancelled.day === 12 && cancelled.money === 4000,
    'cancelling closes the ledger and changes nothing', `day ${cancelled.day}, $${cancelled.money}`);

  // Reopen for real, into the base layout, and check both the DOM and the save.
  await p.click('[data-prestige]');
  await wait(250);
  await p.click('#reopenLayouts [data-layout="corner"]');
  await wait(600);
  const after = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { open: document.getElementById('reopenOverlay').classList.contains('show'),
      day: s.day, money: s.money, level: s.prestigeLevel, beans: s.meta.beans,
      layout: s.layoutId, upgrades: s.upgrades.size, staff: s.baristas.length,
      dayLabel: document.getElementById('dayNum').textContent };
  });
  t.ok(!after.open, 'picking a layout closes the ledger');
  t.ok(after.day === 1 && after.money === 80 && after.level === 1,
    'and the shop reopened at level 1 on day 1 with $80', `day ${after.day}, $${after.money}, level ${after.level}`);
  t.ok(after.dayLabel === '1', 'the topbar redrew to day 1', after.dayLabel);
  t.ok(after.upgrades === 0 && after.staff === 0, 'the upgrades and the barista went, as the ledger said');
  // 5 for the eleven days past the first, 3 for reputation 70.
  t.ok(after.beans === 8, 'and the beans the ledger promised arrived', `${after.beans} beans`);

  // Only what a reload has to survive is asserted against the save (#39).
  const savedAfter = await savedState(p);
  t.ok(savedAfter && savedAfter.meta && savedAfter.meta.beans === 8,
    'the beans are in the save, not only on screen', JSON.stringify(savedAfter && savedAfter.meta));
  t.ok(savedAfter && savedAfter.layoutId === 'corner', 'so is the layout the run opened in');
  t.ok(savedAfter && savedAfter.prestigeLevel === 1, 'so is the level');

  // The Legacy board spends them, and a reload keeps what they bought.
  const legacyTree = await p.$$eval('[data-buy-meta]', els => els.map(e => ({ id: e.dataset.buyMeta, disabled: e.disabled, label: e.textContent.trim() })));
  t.ok(legacyTree.length >= 4, 'the Legacy section lists the tree', legacyTree.map(l => l.id).join(','));
  t.ok(legacyTree.some(l => !l.disabled), 'with at least one affordable on 8 beans',
    legacyTree.filter(l => !l.disabled).map(l => l.id).join(','));
  t.ok(legacyTree.every(l => /\d+/.test(l.label)), 'and every button prints its bean price', legacyTree[0] && legacyTree[0].label);
  const gatedBtn = legacyTree.find(l => l.id === 'menuColdbrew');
  t.ok(gatedBtn && gatedBtn.disabled, 'a gated entry is disabled until its parent is bought');

  await clickInChalkboard(p, '[data-buy-meta="thirdCounter"]');
  await wait(500);
  const spent = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { beans: s.meta.beans, owns: [...s.meta.unlocks], money: s.money };
  });
  t.ok(spent.beans === 4 && spent.owns.includes('thirdCounter'),
    'buying one takes beans, not dollars', `${spent.beans} beans left, $${spent.money}`);
  t.ok(spent.money === 80, 'the till is untouched by a bean purchase', `$${spent.money}`);
  const savedSpent = await savedState(p);
  t.ok(savedSpent.meta.beans === 4 && savedSpent.meta.unlocks.includes('thirdCounter'),
    'and the purchase reached the save at once, not on the next autosave tick');

  await p.goto(PAGE, { waitUntil: 'load' });
  await waitFor(p, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  const reloaded = await p.evaluate(() => {
    const s = window.__CK_DEBUG__.state;
    return { beans: s.meta.beans, owns: [...s.meta.unlocks], level: s.prestigeLevel, layout: s.layoutId };
  });
  t.ok(reloaded.beans === 4 && reloaded.owns.includes('thirdCounter'),
    'a reload comes back holding the beans and the unlock', `${reloaded.beans} beans, ${reloaded.owns.join(',')}`);
  t.ok(reloaded.level === 1 && reloaded.layout === 'corner', 'and the level and layout it reopened in');

  // The keyboard must not reach the shop through the ledger: the digits switch
  // station tabs, and an overlay the player has to answer should swallow them.
  // Day 12 again so the reopen row is back, and asked to repaint: setting the
  // day by hand changes nothing the game did, so nothing redraws on its own.
  await p.evaluate(() => { window.__CK_DEBUG__.state.day = 12; window.__CK_DEBUG__.renderAll(); });
  // The reload closed the chalkboard, and a panel translated off-screen has no
  // clickable point at all — not the same failure as a row scrolled out of
  // view, and not one scrollIntoView can fix. Open it first (section 11).
  await p.click('#chalkToggle');
  await wait(400);
  t.ok(await p.$eval('#chalkboard', el => el.classList.contains('open')), 'the chalkboard reopens after a reload');
  await clickInChalkboard(p, '[data-prestige]');
  await wait(250);
  const tabBefore = await p.evaluate(() => window.__CK_DEBUG__.state.stationTab);
  await p.keyboard.press('4');
  await wait(200);
  const tabAfter = await p.evaluate(() => window.__CK_DEBUG__.state.stationTab);
  t.ok(tabBefore === tabAfter, 'a digit pressed over the ledger does not switch station tabs behind it',
    `${tabBefore} -> ${tabAfter}`);
  await p.click('#reopenCancel');
  await wait(200);

  t.ok(p.__errs.filter(e => e.startsWith('pageerror')).length === 0,
    'and no uncaught page error through any of it', p.__errs.join(' | ') || 'clean');

  /* ---------- 13. mobile ---------- */

  t.section('13. mobile at 375x812');
  const mp = await prepPage(browser, BASE, { width: 375, height: 812, dsf: 2, mobile: true });
  await mp.goto(PAGE, { waitUntil: 'load' });
  await waitFor(mp, () => !!window.__CK_DEBUG__, { timeout: 10000 });
  const mob = await mp.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    slots: document.querySelectorAll('.slot').length,
    tabs: document.querySelectorAll('.stationTab').length,
    barButtons: document.querySelectorAll('#save-bar button').length,
  }));
  t.ok(mob.overflow <= 1, 'the page does not scroll sideways on a phone', `${mob.overflow}px overflow`);
  t.ok(mob.slots === 2 && mob.tabs === 7, 'both stations and all seven tabs render');
  t.ok(mob.barButtons === 2, 'and the save bar is reachable there too');
  await mp.close();
  }

  /* ---------- 15. without colour, and without motion ---------- */
  // What the page used to say by hue alone (#916), read off the DOM as text,
  // attributes and computed shapes, and prefers-reduced-motion (#917) on the
  // page's real stylesheet. Its own page and a wiped save, so `--a11y` can run
  // it alone.

  a11y: {
  if (ONLY_PACE || ONLY_FOCUS || ONLY_GUIDE || ONLY_SOUND) break a11y;
  t.section('15. without colour, and without motion (#916, #917)');
  const ap = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(ap, { wipe: true });
  const reduceMotion = on => ap.__engine === 'puppeteer'
    ? ap.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }])
    : ap.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
  await reduceMotion(false);

  // Two orders the test wrote: a Latte with oat milk and vanilla, and a bagel.
  const ids = await ap.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.queue = [];
    const a = d.generateOrder();
    Object.assign(a, { isFood: false, isRegular: false, recipeId: 'latte', price: 45,
      custom: { milk: 'oat', syrup: 'vanilla', toppings: [], ice: false } });
    const b = d.generateOrder();
    Object.assign(b, { isFood: true, isRegular: false, foodId: 'bagel', price: 26 });
    d.state.queue.push(a, b);
    d.renderAll();
    return { a: a.id, b: b.id };
  });
  const titles = await ap.$$eval('.customer', els => els.map(e => e.title));
  t.ok(titles[0] === 'Wants: Latte, Oat Milk, Vanilla syrup' && titles[1] === 'Wants: Bagel',
    'a queue card says its order in words on hover, the syrup and the milk included', titles.join(' | '));

  await ap.evaluate(id => window.__CK_DEBUG__.tryAcceptCustomer(id), ids.a);
  await ap.waitForSelector('.slot .ticket');
  /** Everything section 15 reads off the counter, in one pass. */
  const counter = () => ap.evaluate(() => {
    const d = window.__CK_DEBUG__;
    const slot = d.state.slots[d.state.focusedSlot];
    return {
      notes: [...document.querySelectorAll('.slot')].map(el => el.querySelector('.cupnote')?.textContent ?? null),
      current: [...document.querySelectorAll('.slot')].map(el => el.getAttribute('aria-current')),
      marks: [...document.querySelectorAll('.slot')].map(el => {
        const cs = getComputedStyle(el, '::before');
        return cs.content === 'none' ? 0 : parseFloat(cs.borderLeftWidth) || 0;
      }),
      need: slot ? [...d.sim.stationsNeedingWork(slot)].sort().join(',') : '',
      tabs: [...document.querySelectorAll('.stationTab')].map(el => ({
        id: el.dataset.tab,
        dot: !!el.querySelector('.needdot'),
        ring: el.querySelector('.needdot') ? getComputedStyle(el.querySelector('.needdot')).boxShadow : 'none',
        said: /, still needed$/.test(el.textContent),
        hover: /still needs something here/.test(el.title),
        hiddenWidth: el.querySelector('.sronly') ? el.querySelector('.sronly').getBoundingClientRect().width : 0,
        pressed: el.getAttribute('aria-pressed'),
        active: el.classList.contains('active'),
      })),
      lines: [...document.querySelectorAll('.slot.focused .ticket .want li')].map(li => ({
        text: li.textContent, done: li.classList.contains('done'),
        bullet: getComputedStyle(li, '::before').content, struck: getComputedStyle(li).textDecorationLine,
      })),
    };
  });
  const dotted = c => c.tabs.filter(x => x.dot).map(x => x.id).sort().join(',');

  let c = await counter();
  t.ok(c.notes[0] === 'Empty cup', 'an empty cup says so under its picture', String(c.notes[0]));
  t.ok(c.current[0] === 'true' && c.current[1] === null, 'the focused station is marked aria-current, the other is not', c.current.join(' | '));
  t.ok(c.marks[0] === 8 && c.marks[1] === 0, 'and carries a corner mark the other does not (a shape, not a border colour)', c.marks.join(' | '));
  t.ok(c.need === 'base,milk,syrup' && dotted(c) === c.need, 'the dots are on the three tabs the ticket needs', `${dotted(c)} against ${c.need}`);
  t.ok(c.tabs.every(x => x.said === x.dot && x.hover === x.dot), 'a tab with a dot says "still needed" in its name and on hover, and a tab without does not',
    c.tabs.map(x => `${x.id}:${x.dot ? 'dot' : '-'}${x.said ? '+said' : ''}${x.hover ? '+hover' : ''}`).join(' '));
  t.ok(c.tabs.filter(x => x.dot).every(x => x.ring !== 'none' && x.hiddenWidth <= 1), 'the dot is ringed, and its words take no room on screen',
    c.tabs.filter(x => x.dot).map(x => `${x.ring} ${x.hiddenWidth}px`)[0]);
  t.ok(c.tabs.every(x => x.pressed === String(x.active)) && c.tabs.filter(x => x.pressed === 'true').length === 1,
    'aria-pressed is true on the open tab and false on the other six');

  // A shot and cold oat milk through the sim's own action table.
  await ap.evaluate(() => {
    const d = window.__CK_DEBUG__, slot = d.state.slots[0];
    d.sim.cupAction(slot, 'pullShot'); d.sim.cupAction(slot, 'pickMilk', 'oat');
    d.state.stationTab = 'milk';
    d.renderAll();
  });
  c = await counter();
  t.ok(c.notes[0] === '1 espresso shot · Oat Milk', 'the line under the cup reads what is in it', String(c.notes[0]));
  t.ok(dotted(c) === 'milk,syrup' && c.need === 'milk,syrup', 'the Base dot is gone with its words', dotted(c));
  const doneLine = c.lines.find(l => l.done), openLine = c.lines.find(l => !l.done);
  t.ok(doneLine && /✓/.test(doneLine.bullet) && /line-through/.test(doneLine.struck) && /espresso shot/.test(doneLine.text),
    'a finished ticket line is ticked and struck through', doneLine ? `${doneLine.bullet} ${doneLine.struck}` : 'none done');
  t.ok(openLine && /•/.test(openLine.bullet) && !/line-through/.test(openLine.struck), 'and an open one is a bullet, not struck',
    openLine ? `${openLine.bullet} ${openLine.struck}` : 'none open');
  const milks = await ap.$$eval('[data-milk]', els => els.map(e => `${e.dataset.milk}:${e.getAttribute('aria-pressed')}:${e.classList.contains('selected')}`).join(' '));
  t.ok(/oat:true:true/.test(milks) && (milks.match(/:false:false/g) || []).length === 3, 'the picked milk is aria-pressed, the other three are not', milks);

  // The plate's picture is the bagel either way; only the words change.
  await ap.evaluate(id => window.__CK_DEBUG__.tryAcceptCustomer(id), ids.b);
  await waitFor(ap, () => document.querySelectorAll('.slot .ticket').length === 2, { timeout: 3000 });
  c = await counter();
  const plateArt = () => ap.$eval('.slot.focused .cupwrap', el => el.innerHTML);
  const artBefore = await plateArt();
  t.ok(c.notes[1] === 'Nothing plated yet', 'an unplated food order says nothing is plated', String(c.notes[1]));
  t.ok(c.current[0] === null && c.current[1] === 'true' && c.marks[0] === 0 && c.marks[1] === 8, 'the mark and aria-current moved with the focus', `${c.current.join(' | ')} / ${c.marks.join(' | ')}`);
  await ap.evaluate(() => { const d = window.__CK_DEBUG__; d.sim.cupAction(d.state.slots[1], 'plateFood', 'bagel'); d.renderAll(); });
  c = await counter();
  t.ok(c.notes[1] === 'Plated: Bagel' && artBefore === await plateArt(), 'plated, the words change and the picture does not', String(c.notes[1]));
  const foods = await ap.$$eval('[data-food]', els => els.map(e => `${e.dataset.food}:${e.getAttribute('aria-pressed')}`).join(' '));
  t.ok(/bagel:true/.test(foods) && /croissant:false/.test(foods), 'and the plated food\'s button is aria-pressed', foods);

  // ---- reduced motion ----
  /** Put every animated state on screen at once and read what the stylesheet
   *  makes of it, synchronously, so no redraw can take the classes away. */
  const motion = () => ap.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.stationTab = 'base'; d.state.focusedSlot = 0;
    d.state.queue.push(d.generateOrder());
    d.renderAll();
    const toast = document.createElement('div');
    toast.className = 'toast'; toast.textContent = 'section 15';
    document.getElementById('toastWrap').appendChild(toast);
    const slots = document.querySelectorAll('.slot');
    slots[0].classList.add('serving'); slots[1].classList.add('baristaWorking');
    const cust = document.querySelector('.customer');
    cust.classList.add('served');
    const cs = (el) => getComputedStyle(el);
    const secs = v => v.split(',').map(x => parseFloat(x) || 0).reduce((a, b) => Math.max(a, b), 0);
    const moving = [...document.querySelectorAll('*')].filter(el =>
      cs(el).animationName !== 'none' || secs(cs(el).transitionDuration) > 0)
      .map(el => (el.id ? '#' + el.id : '.' + [...el.classList].join('.')));
    const out = {
      moving: [...new Set(moving)].sort(),
      toast: { anim: cs(toast).animationName, opacity: cs(toast).opacity },
      serving: { anim: cs(slots[0]).animationName, opacity: cs(slots[0]).opacity },
      pulse: { anim: cs(slots[1]).animationName, ring: cs(slots[1]).boxShadow },
      served: { anim: cs(cust).animationName, opacity: cs(cust).opacity },
      chalk: secs(cs(document.getElementById('chalkboard')).transitionDuration),
      bar: secs(cs(document.querySelector('.progressfill')).transitionDuration),
    };
    // The board opens instantly or it slides: read where it is in the same
    // task as the click, before a frame can move it.
    const board = document.getElementById('chalkboard');
    document.getElementById('chalkToggle').click();
    out.boardLeft = Math.round(board.getBoundingClientRect().left);
    out.viewport = document.documentElement.clientWidth;
    document.getElementById('chalkToggle').click();
    toast.remove();
    d.state.queue.pop();
    d.renderAll();
    return out;
  });
  const withMotion = await motion();
  t.ok(withMotion.toast.anim === 'toastpop' && withMotion.serving.anim === 'slotServed' && withMotion.pulse.anim === 'baristaPulse'
    && withMotion.served.anim === 'walkoff' && withMotion.chalk === 0.35,
    'with motion wanted, the four animations and the board\'s slide are all there (the control)',
    `${withMotion.toast.anim} ${withMotion.serving.anim} ${withMotion.pulse.anim} ${withMotion.served.anim} ${withMotion.chalk}s`);
  t.ok(withMotion.moving.length >= 9 && withMotion.boardLeft >= withMotion.viewport, 'and the board is still off screen in the task that opened it',
    `${withMotion.moving.length} kinds of moving element, board at ${withMotion.boardLeft} of ${withMotion.viewport}`);

  await reduceMotion(true);
  const still = await motion();
  t.ok(still.moving.length === 0, 'under prefers-reduced-motion no element has an animation or a transition', still.moving.join(' ') || 'none');
  t.ok(still.toast.anim === 'none' && still.toast.opacity === '1', 'a toast does not animate and is fully visible', `${still.toast.anim} opacity ${still.toast.opacity}`);
  t.ok(still.serving.anim === 'none' && still.serving.opacity === '0.45', 'a served station dims in place', `${still.serving.anim} opacity ${still.serving.opacity}`);
  t.ok(still.pulse.anim === 'none' && still.pulse.ring !== 'none', 'a barista\'s station keeps a steady ring instead of a pulse', still.pulse.ring);
  t.ok(still.served.anim === 'none' && still.served.opacity === '0', 'a served customer is gone without the walk-off');
  t.ok(still.chalk === 0 && still.bar === 0 && still.boardLeft < still.viewport, 'the board is open in the task that opened it',
    `board at ${still.boardLeft} of ${still.viewport}`);

  // And the shop plays the same: a timed button lands, a serve pays, the
  // clock clears the station and the toast leaves on its timer.
  await ap.evaluate(() => {
    const d = window.__CK_DEBUG__, slot = d.state.slots[0];
    d.state.focusedSlot = 0; d.state.stationTab = 'milk';
    d.sim.cupAction(slot, 'pickSyrup', 'vanilla');
    d.renderAll();
  });
  await ap.click('#btnSteam');
  await waitFor(ap, () => window.__CK_DEBUG__.state.slots[0].cup.milkSteamed, { timeout: 5000 });
  t.ok(true, 'Steam Milk still runs its bar to the end and lands');
  c = await counter();
  t.ok(c.notes[0] === '1 espresso shot · Oat Milk, steamed · Vanilla syrup' && dotted(c) === '', 'the finished cup reads as its ticket and no tab has a dot', String(c.notes[0]));
  const moneyThen = await ap.evaluate(() => window.__CK_DEBUG__.state.money);
  await ap.click('.slot.focused .servebtn');
  const paid = await ap.evaluate(() => ({ money: window.__CK_DEBUG__.state.money,
    toast: [...document.querySelectorAll('.toast')].map(e => `${e.textContent} @${getComputedStyle(e).opacity}`).join(' | ') }));
  t.ok(paid.money > moneyThen && /Served! \+\d+.* @1/.test(paid.toast), 'the serve pays and its toast is readable at once', `$${moneyThen} -> $${paid.money}, ${paid.toast}`);
  await waitFor(ap, () => window.__CK_DEBUG__.state.slots[0] === null, { timeout: 4000 });
  t.ok(true, 'the clock clears the served station, with no animation to wait on');
  await wait(2500);
  t.ok(await ap.$$eval('.toast', els => els.filter(e => /Served!/.test(e.textContent)).length) === 0, 'and the toast leaves on its timer');
  t.ok(ap.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', ap.__errs.join(' | ') || 'clean');
  await ap.close();
  }

  /* ---------- 16. the pace switch ---------- */
  // Busy Corner and Quiet Corner on the Menu Board (#947). What the two paces
  // do to the door and the wait is smoke-sim.mjs section 20; this is the
  // wiring only a page has: the control, the keyboard, the save, a reload, an
  // old save, a file out and back, and New Game. Its own page and a wiped
  // save, so `--pace` can run it alone.

  pace: {
  if (ONLY_A11Y || ONLY_FOCUS || ONLY_GUIDE || ONLY_SOUND) break pace;
  t.section('16. the pace switch on the Menu Board (#947)');
  const pp = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(pp, { wipe: true });
  const board = () => pp.evaluate(() => {
    const d = window.__CK_DEBUG__, box = document.getElementById('paceBox');
    const btns = [...document.querySelectorAll('#paceRows [data-pace]')];
    return {
      pace: d.state.pace, door: d.sim.spawnFactor(), wait: d.sim.patienceFactor(),
      role: box && box.getAttribute('role'),
      groupName: box && document.getElementById(box.getAttribute('aria-labelledby'))?.textContent.trim(),
      inContent: !!document.querySelector('#chalkContent [data-pace]'),
      btns: btns.map(b => ({ id: b.dataset.pace, tag: b.tagName, pressed: b.getAttribute('aria-pressed'), text: b.textContent.trim(),
        label: b.getAttribute('aria-label'), keys: b.getAttribute('aria-keyshortcuts'), tabindex: b.tabIndex, marked: !!b.__mark,
        row: b.closest('.chalk-item').textContent.replace(/\s+/g, ' ').trim(),
        anim: getComputedStyle(b).animationName, trans: getComputedStyle(b).transitionDuration })),
      note: document.getElementById('paceNote')?.textContent || '',
      focus: document.activeElement?.dataset?.pace || document.activeElement?.tagName,
      toasts: [...document.querySelectorAll('.toast')].map(e => e.textContent),
      queue: JSON.stringify(d.state.queue.map(c => [c.id, c.patienceMax])),
    };
  });
  const btn = (b, id) => b.btns.find(x => x.id === id) || {};

  let b = await board();
  t.ok(b.role === 'group' && b.groupName === 'Pace', 'the board has a group named Pace', `${b.role} "${b.groupName}"`);
  t.ok(b.btns.length === 2 && b.btns.every(x => x.tag === 'BUTTON' && x.tabindex === 0), 'holding two real buttons, both in the tab order');
  t.ok(!b.inContent, 'outside the part of the board that is rebuilt on every redraw');
  t.ok(b.pace === 'busy' && (await savedState(pp)).pace === 'busy', 'a wiped browser opens on Busy Corner, in the state and in the save');
  t.ok(btn(b, 'busy').pressed === 'true' && btn(b, 'busy').text === '✓ On' && btn(b, 'quiet').pressed === 'false' && btn(b, 'quiet').text === 'Switch',
    'which one is on is the button\'s words and aria-pressed, not a colour', `${btn(b, 'busy').text} / ${btn(b, 'quiet').text}`);
  t.ok(/Quiet Corner Customers come about a quarter less often and wait half again as long\./.test(btn(b, 'quiet').row), 'the Quiet Corner row says in words what it changes', btn(b, 'quiet').row);
  t.ok(/^Switch: Quiet Corner\. Customers come/.test(btn(b, 'quiet').label || '') && /^On: Busy Corner\./.test(btn(b, 'busy').label || ''), 'each button is named for its pace, starting with the word printed on it', btn(b, 'quiet').label);
  t.ok(/^Busy Corner is on\./.test(b.note) && /next customer/.test(b.note) && /Prices, tips, reputation and beans/.test(b.note), 'the note says which is on, when a switch starts and what no pace changes', b.note);
  t.ok(b.btns.every(x => x.keys === null), 'neither button claims a shortcut key');
  t.ok(b.btns.every(x => x.anim === 'none' && x.trans === '0s'), 'and neither animates or transitions, with motion on');

  // Mid-shift, by keyboard. The three customers boot seated are in line.
  await pp.click('#chalkToggle');
  await wait(500);
  await pp.evaluate(() => { const q = document.querySelector('[data-pace="quiet"]'); q.__mark = true; q.focus(); });
  const lineBefore = b.queue, doorBefore = b.door, waitBefore = b.wait;
  t.ok(JSON.parse(lineBefore).length >= 3, 'three customers are in line before the switch', lineBefore);
  await pp.keyboard.press('Enter');
  await wait(200);
  b = await board();
  t.ok(b.pace === 'quiet', 'Enter on the focused button switches to Quiet Corner', b.pace);
  t.ok(btn(b, 'quiet').pressed === 'true' && btn(b, 'quiet').text === '✓ On' && btn(b, 'busy').pressed === 'false' && btn(b, 'busy').text === 'Switch', 'both buttons say so');
  t.ok(/^Quiet Corner is on\./.test(b.note), 'and so does the note', b.note);
  t.ok(b.focus === 'quiet' && btn(b, 'quiet').marked, 'the keyboard is still on the same button, which was not rebuilt', String(b.focus));
  t.ok(b.toasts.some(x => x === 'Quiet Corner from the next customer on. Customers come about a quarter less often and wait half again as long.'), 'a toast says when it starts and what it changes', b.toasts.join(' | '));
  t.ok(JSON.parse(b.queue).slice(0, 3).every((c, i) => JSON.stringify(c) === JSON.stringify(JSON.parse(lineBefore)[i])), 'nobody already in line had their patience rewritten', b.queue);
  t.ok(Math.abs(b.door / doorBefore - 1.3) < 1e-9 && Math.abs(b.wait / waitBefore - 1.5) < 1e-9, 'the page\'s own sim has the door 1.3 times slower and the wait 1.5 times longer',
    `door ${doorBefore} -> ${b.door}, wait ${waitBefore} -> ${b.wait}`);
  t.ok((await savedState(pp)).pace === 'quiet', 'and the switch was written to storage at once');

  // Pressing it again changes nothing, and no key anywhere else is a pace key.
  await pp.keyboard.press('Enter');
  await wait(150);
  b = await board();
  t.ok(b.pace === 'quiet' && b.toasts.some(x => x === 'Quiet Corner is already on'), 'Enter on the pace already on is refused in words', b.toasts.join(' | '));
  await pp.evaluate(() => document.activeElement.blur());
  for (const k of 'abcdefghijklmnopqrstuvwxyz0123456789[]'.split('')) await pp.keyboard.press(k);
  await wait(150);
  t.ok((await board()).pace === 'quiet', 'no letter, digit or bracket typed at the shop switches the pace');

  // A reload keeps it.
  await boot(pp);
  b = await board();
  t.ok(b.pace === 'quiet' && btn(b, 'quiet').pressed === 'true' && /^Quiet Corner is on\./.test(b.note), 'after a reload the shop is still on Quiet Corner and the board says so', `${b.pace}, ${b.note}`);

  // A file out, and back into a browser that is on the other pace.
  await hookExport(pp);
  await pp.click('#chalkToggle');
  await wait(400);
  await pp.click('#save-bar [data-gvb="export"]');
  await waitFor(pp, () => window.__exports && window.__exports.length > 0, { timeout: 5000 });
  const paceText = await pp.evaluate(() => window.__exports[0]);
  let paceEnv = null;
  try { paceEnv = JSON.parse(paceText); } catch (e) { /* asserted below */ }
  t.ok(paceEnv?.state?.pace === 'quiet', 'an exported file carries the pace', String(paceEnv?.state?.pace));
  const quietFile = path.join(OUT, 'ck-pace-quiet.json');
  fs.writeFileSync(quietFile, paceText);
  // The same file as a build before the field would have written it.
  const oldFile = path.join(OUT, 'ck-pace-old.json');
  const oldEnv = JSON.parse(paceText); delete oldEnv.state.pace; oldEnv.state.day = 4;
  fs.writeFileSync(oldFile, JSON.stringify(oldEnv));
  await setFiles(pp, oldFile, () => pp.click('#save-bar [data-gvb="import"]'));
  await wait(900);
  b = await board();
  t.ok(await pp.evaluate(() => window.__CK_DEBUG__.state.day) === 4, 'a file with no pace field imports');
  t.ok(b.pace === 'busy' && btn(b, 'busy').pressed === 'true' && /^Busy Corner is on\./.test(b.note), 'as Busy Corner, over a shop that was on Quiet Corner, and the board follows', `${b.pace}, ${b.note}`);
  t.ok((await savedState(pp)).pace === 'busy', 'and that is what was written to storage');
  await setFiles(pp, quietFile, () => pp.click('#save-bar [data-gvb="import"]'));
  await wait(900);
  b = await board();
  t.ok(b.pace === 'quiet' && btn(b, 'quiet').pressed === 'true', 'the file exported on Quiet Corner imports as Quiet Corner', b.pace);

  // A save from before the field, in storage: the game it was saved in.
  await pp.evaluate(k => localStorage.setItem(k, JSON.stringify({ day: 5, money: 700, unlockedRecipes: ['drip', 'latte'] })), KEY);
  await boot(pp);
  b = await board();
  t.ok(await pp.evaluate(() => window.__CK_DEBUG__.state.day) === 5 && b.pace === 'busy' && btn(b, 'busy').text === '✓ On', 'an old save in storage loads as Busy Corner', `${b.pace}`);
  t.ok(b.door === 1 - 4 * 0.05 && b.wait === 1 - 4 * 0.03, 'with day five\'s door and wait as they have always been', `door ${b.door}, wait ${b.wait}`);

  // New Game keeps the pace the player has on. Switched with the mouse here.
  await pp.evaluate(() => { window.confirm = () => true; });
  await pp.click('#chalkToggle');
  await wait(500);
  await pp.click('[data-pace="quiet"]');
  await wait(150);
  t.ok((await board()).pace === 'quiet', 'a click switches it too');
  // New Game seats three customers. Which pace the state was on at each of
  // those three calls is read off the sim's own generateOrder.
  await pp.evaluate(() => {
    const d = window.__CK_DEBUG__, gen = d.sim.generateOrder;
    window.__paceAtSeat = [];
    d.sim.generateOrder = () => { window.__paceAtSeat.push(d.state.pace); return gen(); };
  });
  await pp.click('#newGameBtn');
  await wait(600);
  b = await board();
  const seated = await pp.evaluate(() => window.__paceAtSeat.slice(0, 3).join(','));
  t.ok(await pp.evaluate(() => window.__CK_DEBUG__.state.day) === 1 && b.pace === 'quiet', 'New Game opens day one on the pace that was on', `${b.pace}`);
  t.ok(b.toasts.some(x => x === 'New shop, day one ☕ (Quiet Corner)'), 'and its toast names it', b.toasts.join(' | '));
  t.ok(seated === 'quiet,quiet,quiet', 'the three customers New Game seats walk into a shop already on Quiet Corner', seated);
  t.ok((await savedState(pp)).pace === 'quiet' && (await savedState(pp)).day === 1, 'the new shop was saved on it');
  const quietDoor = b.door;
  await pp.click('[data-pace="busy"]');
  await wait(150);
  b = await board();
  t.ok(b.pace === 'busy' && (await savedState(pp)).pace === 'busy' && Math.abs(quietDoor / b.door - 1.3) < 1e-9, 'and a click on Busy Corner puts the new shop back on today\'s game', `${b.pace}, door ${quietDoor} -> ${b.door}`);
  t.ok(pp.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', pp.__errs.join(' | ') || 'clean');
  await pp.close();
  }

  /* ---------- 17. the Menu Board keeps the keyboard ---------- */
  // Everything under the pace switch was written as one innerHTML on every
  // redraw, so a player who had tabbed to a button lost it to the next sale
  // and the next Tab started again from the top of the page (#968). The board
  // is now patched in place: a button that does the same thing as before is
  // the same element, with its focus, its place in the tab order and its name.
  // The DOM is the assertion (#39), and what the board shows is held to a
  // fresh build of the same rows after every step.

  focus: {
  if (ONLY_A11Y || ONLY_PACE || ONLY_GUIDE || ONLY_SOUND) break focus;
  t.section('17. the Menu Board keeps the keyboard across a redraw (#968)');
  const fp = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(fp, { wipe: true });
  await fp.evaluate(() => { window.confirm = () => true; });
  // Money and one hand on staff, so the Staff rows have their buttons.
  await fp.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.money = 5000; d.doUnlock('hireBarista'); d.state.money = 5000; d.renderAll();
  });
  await fp.click('#chalkToggle');
  await wait(500);
  const here = () => fp.evaluate(() => {
    const a = document.activeElement;
    const btns = [...document.querySelectorAll('#chalkContent button')];
    return {
      marked: !!(a && a.__mark), inBoard: !!(a && a.closest && a.closest('#chalkContent')), tag: a && a.tagName,
      name: a ? (a.getAttribute('aria-label') || a.textContent.replace(/\s+/g, ' ').trim()).slice(0, 60) : '',
      idx: btns.indexOf(a), tabindex: a ? a.tabIndex : null, count: btns.length,
    };
  });
  // The board as it stands against the rows a fresh build writes, attribute
  // order aside. A patch that left a stale `disabled` or an old price behind
  // fails here and not only on a person's screen.
  const faithful = () => fp.evaluate(() => {
    const d = window.__CK_DEBUG__;
    if (typeof d.chalkboardHtml !== 'function') return { same: false, why: 'no chalkboardHtml on __CK_DEBUG__' };
    const norm = root => [...root.childNodes].map(n => n.nodeType === 3 ? n.nodeValue
      : n.nodeType === 1 ? `<${n.tagName} ${[...n.attributes].map(a => `${a.name}=${a.value}`).sort().join(' ')}>${norm(n)}</${n.tagName}>` : '').join('');
    const tpl = document.createElement('template');
    tpl.innerHTML = d.chalkboardHtml();
    const a = norm(document.getElementById('chalkContent')), b = norm(tpl.content);
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return { same: a === b, why: a === b ? '' : `first difference at ${i}: "${a.slice(i, i + 60)}" against "${b.slice(i, i + 60)}"` };
  });

  // Tab from the pace switch into the board.
  await fp.focus('[data-pace="quiet"]');
  let tabs = 0;
  for (; tabs < 6 && !(await here()).inBoard; tabs++) await fp.keyboard.press('Tab');
  await fp.evaluate(() => { document.activeElement.__mark = true; });
  let h0 = await here();
  t.ok(h0.inBoard && h0.tag === 'BUTTON' && h0.tabindex === 0, 'Tab from the pace switch reaches a button on the board', `${tabs} Tab, "${h0.name}"`);
  let f = await faithful();
  t.ok(f.same, 'the board on first paint is exactly the rows a fresh build writes', f.why);

  await fp.evaluate(() => window.__CK_DEBUG__.renderAll());
  let h = await here();
  t.ok(h.marked && h.inBoard, 'a redraw leaves the keyboard on the same button, which was not rebuilt', `${h.tag} "${h.name}"`);
  t.ok(h.name === h0.name && h.idx === h0.idx && h.tabindex === 0, 'with the same name and the same place in the tab order', `"${h.name}" at ${h.idx} of ${h.count}`);

  // A purchase somewhere else changes money, prices and what is affordable.
  await fp.evaluate(() => {
    const d = window.__CK_DEBUG__, s = d.sim.content.SYRUPS.find(x => !d.state.unlockedSyrups.has(x.id));
    d.doUnlock('syrup', s.id);
  });
  h = await here();
  t.ok(h.marked && h.name === h0.name, 'a purchase made elsewhere on the board leaves the keyboard where it was', `"${h.name}"`);
  f = await faithful();
  t.ok(f.same, 'and the board shows exactly what a fresh build shows after it', f.why);

  // A row that appears above the button (an event) moves nothing under it.
  await fp.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.activeEvent = { id: 'rush', until: d.state.shiftElapsed + 60000 }; d.renderAll();
  });
  h = await here();
  const eventRow = await fp.evaluate(() => /Event active/.test(document.getElementById('chalkContent').textContent));
  t.ok(eventRow && h.marked && h.idx === h0.idx, 'a row added above it (an event) leaves the keyboard on the same button', `event row ${eventRow}, "${h.name}"`);
  f = await faithful();
  t.ok(f.same, 'with the event row drawn as a fresh build draws it', f.why);
  await fp.evaluate(() => { const d = window.__CK_DEBUG__; d.state.activeEvent = null; d.renderAll(); });
  h = await here();
  t.ok(h.marked && !(await fp.evaluate(() => /Event active/.test(document.getElementById('chalkContent').textContent))), 'and its going does too', `"${h.name}"`);

  // A row that loses nodes: the reopen row from open (its <b> bean count, a
  // button) back to locked (one line of words, a padlock).
  const reopenRow = () => fp.evaluate(() => document.querySelector('#chalkContent [data-row="reopen"]')?.innerHTML.replace(/\s+/g, ' ') || '');
  await fp.evaluate(() => { const d = window.__CK_DEBUG__; d.__day = d.state.day; d.state.day = d.sim.content.PRESTIGE_MIN_DAY; d.renderAll(); });
  const opened = await reopenRow();
  await fp.evaluate(() => { const d = window.__CK_DEBUG__; d.state.day = d.__day; d.renderAll(); });
  const closed = await reopenRow();
  f = await faithful();
  t.ok(/<b>/.test(opened) && !/<b>/.test(closed) && f.same, 'a row that loses words and a button (reopen, open then locked) is left with none of them', f.why || closed.slice(0, 80));
  h = await here();
  t.ok(h.marked, 'and the keyboard stayed where it was through both', `"${h.name}"`);

  // The tab order is the board's order: Tab and Shift+Tab after a redraw.
  await fp.keyboard.press('Tab');
  const h1 = await here();
  t.ok(h1.inBoard && h1.idx === h0.idx + 1, 'Tab after a redraw goes to the next button on the board', `${h0.idx} -> ${h1.idx} "${h1.name}"`);
  await fp.evaluate(() => window.__CK_DEBUG__.renderAll());
  await fp.keyboard.down('Shift'); await fp.keyboard.press('Tab'); await fp.keyboard.up('Shift');
  h = await here();
  t.ok(h.marked, 'and Shift+Tab after another redraw comes back to the first one', `"${h.name}"`);

  // A button whose words change with what it toggles keeps the keyboard.
  await fp.evaluate(() => { const b = document.querySelector('#chalkContent [data-schedule-barista]'); b.__sched = true; b.focus(); });
  const sched = () => fp.evaluate(() => {
    const a = document.activeElement, d = window.__CK_DEBUG__;
    return { same: !!(a && a.__sched), text: a ? a.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : '', working: d.state.baristas[0].working !== false };
  });
  let s0 = await sched();
  await fp.keyboard.press('Enter');
  await wait(150);
  let s1 = await sched();
  t.ok(s0.working && !s1.working && /^Off today/.test(s1.text), 'Enter on "Give day off" gives the day off and the button says so', `${s0.text} -> ${s1.text}`);
  t.ok(s1.same, 'and the keyboard is still on that button', s1.text);
  await fp.keyboard.press('Enter');
  await wait(150);
  s1 = await sched();
  t.ok(s1.same && s1.working && /^Working/.test(s1.text), 'Enter again calls them back in, on the same button', s1.text);
  f = await faithful();
  t.ok(f.same, 'and the board is still exactly a fresh build', f.why);

  // A button whose purchase changed is a new element, so Enter held down
  // cannot buy the next station on the strength of having bought this one.
  const st = await fp.evaluate(() => {
    const b = document.querySelector('#chalkContent [data-unlock-station]'); b.__st = true; b.focus();
    return { slots: window.__CK_DEBUG__.state.slots.length, was: b.dataset.unlockStation };
  });
  await fp.keyboard.press('Enter');
  await wait(150);
  const st2 = await fp.evaluate(() => {
    const a = document.activeElement, n = document.querySelector('#chalkContent [data-unlock-station]');
    return { slots: window.__CK_DEBUG__.state.slots.length, kept: !!(a && a.__st), next: n ? n.dataset.unlockStation : null, nextOld: !!(n && n.__st) };
  });
  t.ok(st2.slots === st.slots + 1 && st2.next !== st.was, 'Enter on a station unlock buys it and the row offers the next one', `${st.slots} -> ${st2.slots} slots, button ${st.was} -> ${st2.next}`);
  t.ok(!st2.kept && !st2.nextOld, 'on a new button, not the one the keyboard pressed', `kept ${st2.kept}`);

  // Real play: a shift running for two seconds redraws the board as it likes.
  await fp.evaluate(() => { document.querySelector('#chalkContent [data-schedule-barista]').focus(); });
  await wait(2000);
  s1 = await sched();
  t.ok(s1.same, 'two seconds of the shift running leave the keyboard on the board', s1.text);
  t.ok(fp.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', fp.__errs.join(' | ') || 'clean');
  await fp.close();
  }

  /* ---------- 18. the queue and the stations row keep the keyboard ---------- */
  // Both were emptied and rebuilt with createElement on every redraw, and the
  // queue redraws whenever the shop does anything, so a customer or a station
  // button the player had tabbed to was gone within a second and the next Tab
  // started from the top of the page. Both are patched in place now, the way
  // the Menu Board is (section 17), and held to a fresh build after each step.

  queue: {
  if (ONLY_A11Y || ONLY_PACE || ONLY_GUIDE || ONLY_SOUND) break queue;
  t.section('18. the queue and the stations row keep the keyboard across a redraw');
  const qp = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(qp, { wipe: true });
  await qp.evaluate(() => { window.confirm = () => true; });
  // Whoever has the keyboard, tagged by what the player would hear.
  const where = () => qp.evaluate(() => {
    const a = document.activeElement;
    const inQ = !!(a && a.closest && a.closest('#queueRow')), inS = !!(a && a.closest && a.closest('#slots'));
    const peers = inQ ? [...document.querySelectorAll('#queueRow button')] : [...document.querySelectorAll('#slots button')];
    return {
      marked: !!(a && a.__mark), inQ, inS, tag: a && a.tagName,
      name: a ? (a.getAttribute('aria-label') || a.textContent.replace(/\s+/g, ' ').trim()).slice(0, 70) : '',
      idx: peers.indexOf(a),
      // From the whole label: a regular's is long enough to cut it off `name`.
      pat: a ? ((a.getAttribute('aria-label') || '').match(/(\d+)% patience/) || [])[1] || null : null,
    };
  });
  // The row as it stands against a fresh build of it, attribute order and
  // comments aside, measured in one task so no frame runs in between.
  const fresh = (id, fn) => qp.evaluate((id, fn) => {
    const d = window.__CK_DEBUG__;
    if (typeof d[fn] !== 'function') return { same: false, why: `no ${fn} on __CK_DEBUG__` };
    const norm = root => [...root.childNodes].map(n => n.nodeType === 3 ? n.nodeValue
      : n.nodeType === 1 ? `<${n.tagName} ${[...n.attributes].map(a => `${a.name}=${a.value}`).sort().join(' ')}>${norm(n)}</${n.tagName}>` : '').join('');
    const tpl = document.createElement('template');
    tpl.innerHTML = d[fn]();
    const a = norm(document.getElementById(id)), b = norm(tpl.content);
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return { same: a === b, why: a === b ? '' : `first difference at ${i}: "${a.slice(i, i + 60)}" against "${b.slice(i, i + 60)}"` };
  }, id, fn);
  const queueFresh = () => fresh('queueRow', 'queueHtml');
  const slotsFresh = () => fresh('slots', 'slotsHtml');

  // The queue. Tab from the top of the page to the first customer.
  await qp.evaluate(() => { document.activeElement && document.activeElement.blur(); });
  let tabs = 0;
  for (; tabs < 40 && !(await where()).inQ; tabs++) await qp.keyboard.press('Tab');
  await qp.evaluate(() => { document.activeElement.__mark = true; });
  const q0 = await where();
  t.ok(q0.inQ && q0.tag === 'BUTTON' && q0.idx === 0, 'Tab from the top of the page reaches the first customer in the queue', `${tabs} Tab, "${q0.name}"`);
  let f = await queueFresh();
  t.ok(f.same, 'the queue on first paint is exactly what a fresh build writes', f.why);

  await qp.evaluate(() => window.__CK_DEBUG__.renderAll());
  let q = await where();
  t.ok(q.marked && q.inQ && q.idx === 0, 'a redraw leaves the keyboard on the same customer, which was not rebuilt', `"${q.name}"`);

  // The shift running: patience drains, so the label and the bar move.
  await wait(2500);
  q = await where();
  f = await queueFresh();
  t.ok(q.marked && q.idx === 0, 'two and a half seconds of the shift running leave the keyboard on that customer', `"${q.name}"`);
  t.ok(f.same && q.pat !== null && q.pat !== q0.pat, 'whose label now says the patience left, as a fresh build does', `${q0.pat}% -> ${q.pat}%${f.why ? ', ' + f.why : ''}`);

  // A customer arriving behind and one taken from beside it.
  await qp.evaluate(() => { const d = window.__CK_DEBUG__; d.state.queue.push(d.generateOrder()); d.renderAll(); });
  q = await where();
  t.ok(q.marked && q.idx === 0, 'a customer arriving at the back leaves the keyboard where it was', `"${q.name}"`);
  const took = await qp.evaluate(() => { const d = window.__CK_DEBUG__, id = d.state.queue[1].id; d.tryAcceptCustomer(id); return d.state.slots.some(s => s && s.customer.id === id); });
  q = await where();
  f = await queueFresh();
  t.ok(took && q.marked && q.idx === 0, 'the customer beside it taken to a station leaves the keyboard where it was', `"${q.name}"`);
  t.ok(f.same, 'and the queue is exactly a fresh build after it', f.why);

  // The tab order is the queue's order after a redraw.
  await qp.keyboard.press('Tab');
  const q1 = await where();
  t.ok(q1.inQ && q1.idx === 1, 'Tab after a redraw goes to the next customer', `${q.idx} -> ${q1.idx} "${q1.name}"`);
  await qp.evaluate(() => window.__CK_DEBUG__.renderAll());
  await qp.keyboard.down('Shift'); await qp.keyboard.press('Tab'); await qp.keyboard.up('Shift');
  q = await where();
  t.ok(q.marked, 'and Shift+Tab after another redraw comes back to the first', `"${q.name}"`);

  // Enter takes the order. The customer leaves the queue, so the element goes
  // with them; where the keyboard lands then is reported, not ruled on.
  const before = await qp.evaluate(() => window.__CK_DEBUG__.state.slots.filter(Boolean).length);
  await qp.keyboard.press('Enter');
  await wait(150);
  const after = await qp.evaluate(() => {
    const d = window.__CK_DEBUG__, a = document.activeElement;
    return { n: d.state.slots.filter(Boolean).length, at: a === document.body ? 'body' : a && a.tagName };
  });
  t.ok(after.n === before + 1, 'Enter on that customer takes the order to a station', `${before} -> ${after.n} stations busy; keyboard then on ${after.at}`);

  // The stations row. Station 1 holds an order; Tab into it from the queue.
  await qp.focus('#queueRow button:last-child');
  tabs = 0;
  for (; tabs < 10 && !(await where()).inS; tabs++) await qp.keyboard.press('Tab');
  await qp.evaluate(() => { document.activeElement.__mark = true; });
  const s0 = await where();
  t.ok(s0.inS && s0.tag === 'BUTTON', 'Tab from the queue reaches a button on a station', `${tabs} Tab, "${s0.name}"`);
  f = await slotsFresh();
  t.ok(f.same, 'the stations row is exactly what a fresh build writes', f.why);
  await qp.evaluate(() => window.__CK_DEBUG__.renderAll());
  let s = await where();
  t.ok(s.marked && s.inS && s.idx === s0.idx, 'a redraw leaves the keyboard on the same station button', `"${s.name}"`);

  // Work on the cup changes the ticket, the cup and the Serve button.
  const serve0 = await qp.evaluate(() => document.querySelector('#slots .servebtn').outerHTML.slice(0, 200));
  await qp.evaluate(() => { const d = window.__CK_DEBUG__; const sl = d.state.slots.find(Boolean); for (let i = 0; i < 12 && d.autoAssistStep(sl); i++); d.renderAll(); });
  const serve1 = await qp.evaluate(() => document.querySelector('#slots .servebtn').outerHTML.slice(0, 200));
  s = await where();
  f = await slotsFresh();
  t.ok(serve0 !== serve1 && s.marked && s.idx === s0.idx, 'the cup made up changes the Serve button and leaves the keyboard where it was', `"${s.name}"`);
  t.ok(f.same && !/disabled/.test(serve1), 'with Serve enabled, as a fresh build draws it', f.why || serve1.slice(0, 80));

  // A barista starting on that station puts a line above the buttons.
  await qp.evaluate(() => {
    const d = window.__CK_DEBUG__; d.state.money = 5000; d.doUnlock('hireBarista');
    const b = d.state.baristas[0], idx = d.state.slots.findIndex(Boolean); b.targetSlot = idx; d.renderAll();
  });
  const chip = await qp.evaluate(() => !!document.querySelector('#slots .baristaChip'));
  s = await where();
  f = await slotsFresh();
  t.ok(chip && s.marked && s.idx === s0.idx && f.same, 'a barista line added above it leaves the keyboard on the same button', `chip ${chip}, "${s.name}"${f.why ? ', ' + f.why : ''}`);
  // A day off, or the next tick puts them straight back on the station.
  await qp.evaluate(() => { const d = window.__CK_DEBUG__, b = d.state.baristas[0]; b.working = false; b.targetSlot = null; d.renderAll(); });
  s = await where();
  f = await slotsFresh();
  t.ok(s.marked && f.same && !(await qp.evaluate(() => !!document.querySelector('#slots .baristaChip'))), 'and its going does too', `"${s.name}"${f.why ? ', ' + f.why : ''}`);

  // An order landing on another station changes that station only.
  await qp.evaluate(() => { const d = window.__CK_DEBUG__; d.state.queue.push(d.generateOrder()); d.tryAcceptCustomer(d.state.queue[0].id); });
  s = await where();
  f = await slotsFresh();
  const busy = await qp.evaluate(() => window.__CK_DEBUG__.state.slots.filter(Boolean).length);
  t.ok(busy === 2 && s.marked && f.same, 'an order taken to the other station leaves the keyboard where it was', `${busy} busy, "${s.name}"${f.why ? ', ' + f.why : ''}`);

  // Two seconds of the shift with the keyboard on Release.
  await qp.evaluate(() => { const b = document.querySelector('#slots [data-act="release"]') || document.querySelector('#slots .clearbtn'); b.__rel = true; b.focus(); });
  await wait(2000);
  const rel = await qp.evaluate(() => { const a = document.activeElement; return !!(a && a.__rel); });
  t.ok(rel, 'two seconds of the shift running leave the keyboard on the station', 'Release');
  // Enter on Release sends the order back; the station's buttons go with it.
  const q2 = await qp.evaluate(() => window.__CK_DEBUG__.state.queue.length);
  await qp.keyboard.press('Enter');
  await wait(150);
  const r2 = await qp.evaluate(() => {
    const d = window.__CK_DEBUG__, a = document.activeElement;
    return { q: d.state.queue.length, at: a === document.body ? 'body' : a && a.tagName };
  });
  f = await slotsFresh();
  t.ok(r2.q === q2 + 1 && f.same, 'Enter on Release sends the order back to the queue', `${q2} -> ${r2.q} waiting; keyboard then on ${r2.at}${f.why ? ', ' + f.why : ''}`);

  // The station tab bar, over an order. A redraw, the tab chosen by Enter
  // and the cup changing under it all leave the keyboard on the same tab.
  const tabsFresh = () => fresh('stationTabs', 'stationTabsHtml');
  await qp.evaluate(() => { const d = window.__CK_DEBUG__; d.state.queue.push(d.generateOrder()); d.tryAcceptCustomer(d.state.queue[0].id); d.renderAll(); });
  const onTab = () => qp.evaluate(() => {
    const a = document.activeElement;
    return { marked: !!(a && a.__tab), tab: a && a.dataset ? a.dataset.tab : null, pressed: a ? a.getAttribute('aria-pressed') : null,
      idx: [...document.querySelectorAll('#stationTabs button')].indexOf(a) };
  });
  const firstTab = await qp.evaluate(() => { const b = document.querySelector('#stationTabs button:not(.active)'); b.__tab = true; b.focus(); return b.dataset.tab; });
  f = await tabsFresh();
  t.ok(f.same, 'the station tab bar is exactly what a fresh build writes', f.why);
  await qp.evaluate(() => window.__CK_DEBUG__.renderAll());
  let tb = await onTab();
  t.ok(tb.marked && tb.tab === firstTab, 'a redraw leaves the keyboard on the same station tab', `${firstTab} -> ${tb.tab}`);
  await qp.keyboard.press('Enter');
  await wait(150);
  tb = await onTab();
  f = await tabsFresh();
  t.ok(tb.marked && tb.pressed === 'true' && f.same, 'Enter on it opens that tab, on the same button, now pressed', `${tb.tab} pressed ${tb.pressed}${f.why ? ', ' + f.why : ''}`);
  await qp.evaluate(() => { const d = window.__CK_DEBUG__, sl = d.state.slots[d.state.focusedSlot]; if (sl) d.autoAssistStep(sl); d.renderAll(); });
  tb = await onTab();
  f = await tabsFresh();
  t.ok(tb.marked && f.same, 'the cup changing under it leaves the keyboard where it was', `${tb.tab}${f.why ? ', ' + f.why : ''}`);
  t.ok(qp.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', qp.__errs.join(' | ') || 'clean');
  await qp.close();
  }

  /* ---------- 19. the open station's buttons keep the keyboard ---------- */
  // The panel under the tab bar was one innerHTML on every redraw, so a
  // button the player had tabbed to (a milk, Steam Milk, a syrup) was gone at
  // the next one. It is patched in place now (#972), with three things held
  // that a copy of section 18 would not hold: a timed button acts on the cup
  // in the station when it is clicked, its bar keeps its width across a
  // redraw and empties when it fills, and the key letters read off the panel
  // are the ones a fresh build gives, which `stationsHtml` carries.

  panel: {
  if (ONLY_A11Y || ONLY_PACE || ONLY_GUIDE || ONLY_SOUND) break panel;
  t.section("19. the open station's buttons keep the keyboard across a redraw");
  const sp = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(sp, { wipe: true });
  await sp.evaluate(() => { window.confirm = () => true; window.prompt = () => 'Test Build'; });
  const at = () => sp.evaluate(() => {
    const a = document.activeElement;
    const btns = [...document.querySelectorAll('#stationsAll button')];
    return {
      marked: !!(a && a.__mark), inPanel: !!(a && a.closest && a.closest('#stationsAll')), tag: a && a.tagName,
      name: a ? a.textContent.replace(/\s+/g, ' ').trim().slice(0, 50) : '', key: a && a.getAttribute ? a.getAttribute('aria-keyshortcuts') : null,
      idx: btns.indexOf(a), tabindex: a ? a.tabIndex : null, count: btns.length,
    };
  });
  // The panel against a fresh build, key letters included, in one task.
  const panelFresh = () => sp.evaluate(() => {
    const d = window.__CK_DEBUG__;
    if (typeof d.stationsHtml !== 'function') return { same: false, why: 'no stationsHtml on __CK_DEBUG__' };
    const norm = root => [...root.childNodes].map(n => n.nodeType === 3 ? n.nodeValue
      : n.nodeType === 1 ? `<${n.tagName} ${[...n.attributes].map(a => `${a.name}=${a.value}`).sort().join(' ')}>${norm(n)}</${n.tagName}>` : '').join('');
    const tpl = document.createElement('template');
    tpl.innerHTML = d.stationsHtml();
    const a = norm(document.getElementById('stationsAll')), b = norm(tpl.content);
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return { same: a === b, why: a === b ? '' : `first difference at ${i}: "${a.slice(i, i + 60)}" against "${b.slice(i, i + 60)}"` };
  });
  // A drink: a food order has no milk to steam and no presets to save.
  await sp.evaluate(() => {
    const d = window.__CK_DEBUG__;
    let o; for (let i = 0; i < 100 && (!o || o.isFood); i++) o = d.generateOrder();
    d.state.queue.push(o);
    d.tryAcceptCustomer(d.state.queue[d.state.queue.length - 1].id); d.renderAll();
    document.querySelector('#stationTabs [data-tab="milk"]').click();
  });

  // Tab from the station tab bar into the panel: the first milk.
  await sp.focus('#stationTabs button:last-child');
  let tabs = 0;
  for (; tabs < 10 && !(await at()).inPanel; tabs++) await sp.keyboard.press('Tab');
  await sp.evaluate(() => { document.activeElement.__mark = true; });
  const m0 = await at();
  t.ok(m0.inPanel && m0.tag === 'BUTTON' && m0.idx === 0 && m0.key === 'q', 'Tab from the tab bar reaches the first button in the open station', `${tabs} Tab, "${m0.name}" key ${m0.key}`);
  let f = await panelFresh();
  t.ok(f.same, 'the panel on first paint is exactly what a fresh build writes, key letters and all', f.why);

  await sp.evaluate(() => window.__CK_DEBUG__.renderAll());
  let m = await at();
  t.ok(m.marked && m.inPanel, 'a redraw leaves the keyboard on the same button, which was not rebuilt', `${m.tag} "${m.name}"`);
  t.ok(m.name === m0.name && m.idx === m0.idx && m.tabindex === 0 && m.key === m0.key, 'with the same name, the same key and the same place in the tab order', `"${m.name}" ${m.key} at ${m.idx} of ${m.count}`);
  await wait(1500);
  m = await at();
  t.ok(m.marked, 'a second and a half of the shift running leaves it there', `"${m.name}"`);

  // Enter picks that milk: the button is pressed now, on the same element,
  // and Steam Milk below it is enabled.
  await sp.keyboard.press('Enter');
  await wait(150);
  m = await at();
  f = await panelFresh();
  const steamOn = await sp.evaluate(() => !document.getElementById('btnSteam').disabled);
  t.ok(m.marked && steamOn && await sp.evaluate(() => document.activeElement.getAttribute('aria-pressed') === 'true'), 'Enter picks the milk, on the same button, now pressed, and Steam Milk is enabled', `"${m.name}"`);
  t.ok(f.same, 'and the panel is exactly a fresh build after it', f.why);

  // Tab order after a redraw.
  await sp.keyboard.press('Tab');
  const m1 = await at();
  t.ok(m1.inPanel && m1.idx === m0.idx + 1, 'Tab after a redraw goes to the next button in the panel', `${m0.idx} -> ${m1.idx} "${m1.name}"`);
  await sp.evaluate(() => window.__CK_DEBUG__.renderAll());
  await sp.keyboard.down('Shift'); await sp.keyboard.press('Tab'); await sp.keyboard.up('Shift');
  m = await at();
  t.ok(m.marked, 'and Shift+Tab after another redraw comes back to the first', `"${m.name}"`);

  // A timed button: Enter on Steam Milk runs the bar. A redraw halfway
  // leaves the keyboard on it and the bar where it had got to; the bar
  // empties when it fills, and the milk is steamed. The width line alone
  // cannot tell a patch that strips the bar's width from one that keeps it:
  // the bar's next frame writes it back before the line reads it. The fresh
  // build line after it is the one that fails when the width is not kept.
  const ms = await sp.evaluate(() => {
    const b = document.getElementById('btnSteam'); b.__steam = true; b.focus();
    return window.__CK_DEBUG__.sim.cupActionMs('steamMilk');
  });
  const barW = () => sp.evaluate(() => {
    const el = document.getElementById('milkProgress');
    return { w: el ? parseFloat(el.style.width || '0') : -1, kept: !!(document.activeElement && document.activeElement.__steam) };
  });
  await sp.keyboard.press('Enter');
  await wait(Math.round(ms / 2));
  const b1 = await barW();
  await sp.evaluate(() => window.__CK_DEBUG__.renderAll());
  const b2 = await barW();
  f = await panelFresh();
  t.ok(b1.w > 10 && b1.w < 100 && b2.w >= b1.w && b2.kept, 'a redraw halfway through Steam Milk leaves the bar where it had got to and the keyboard on the button', `${b1.w.toFixed(0)}% -> ${b2.w.toFixed(0)}%, kept ${b2.kept}`);
  t.ok(f.same, 'with the bar drawn at that width by a fresh build too', f.why);
  await wait(Math.round(ms / 2) + 400);
  const b3 = await barW();
  const steamed = await sp.evaluate(() => { const d = window.__CK_DEBUG__; return d.state.slots[d.state.focusedSlot].cup.milkSteamed === true; });
  t.ok(steamed && b3.w === 0 && b3.kept, 'when it fills the milk is steamed, the bar is empty again and the keyboard is still on Steam Milk', `steamed ${steamed}, bar ${b3.w}%`);

  // The cup a timed button acts on is the one in the station when it is
  // clicked: a cup put in after the last redraw takes the shot.
  await sp.evaluate(() => document.querySelector('#stationTabs [data-tab="base"]').click());
  const shotMs = await sp.evaluate(() => window.__CK_DEBUG__.sim.cupActionMs('pullShot'));
  await sp.evaluate(() => {
    const d = window.__CK_DEBUG__, sl = d.state.slots[d.state.focusedSlot];
    window.__oldCup = sl.cup; sl.cup = JSON.parse(JSON.stringify(sl.cup)); window.__newCup = sl.cup;
    window.__shots = [window.__oldCup.shots, window.__newCup.shots];
    document.getElementById('btnEspresso').click();
  });
  await wait(shotMs + 400);
  let cups = await sp.evaluate(() => [window.__shots, [window.__oldCup.shots, window.__newCup.shots]]);
  t.ok(cups[1][1] === cups[0][1] + 1 && cups[1][0] === cups[0][0], 'a shot pulled after the cup changed lands in the cup in the station, not the one the panel was drawn with', `old ${cups[0][0]} -> ${cups[1][0]}, new ${cups[0][1]} -> ${cups[1][1]}`);
  // And held until the bar fills: a cup swapped in halfway does not get it.
  await sp.evaluate(() => {
    const d = window.__CK_DEBUG__, sl = d.state.slots[d.state.focusedSlot];
    window.__oldCup = sl.cup;
    document.getElementById('btnEspresso').click();
  });
  await wait(Math.round(shotMs / 2));
  await sp.evaluate(() => {
    const d = window.__CK_DEBUG__, sl = d.state.slots[d.state.focusedSlot];
    window.__shots = [window.__oldCup.shots, 0]; sl.cup = JSON.parse(JSON.stringify(sl.cup)); sl.cup.shots = 0; window.__newCup = sl.cup; d.renderAll();
  });
  await wait(Math.round(shotMs / 2) + 400);
  cups = await sp.evaluate(() => [window.__shots, [window.__oldCup.shots, window.__newCup.shots]]);
  t.ok(cups[1][0] === cups[0][0] + 1 && cups[1][1] === 0, 'a shot whose cup is swapped out halfway lands in the cup it was clicked on', `clicked ${cups[0][0]} -> ${cups[1][0]}, swapped in ${cups[1][1]}`);
  f = await panelFresh();
  t.ok(f.same, 'and the panel is exactly a fresh build after both', f.why);

  // A button whose meaning changed is a new element. Saving a preset puts
  // one in front of Save Current, so the keyboard on it goes; where it lands
  // is reported, not ruled on.
  await sp.evaluate(() => { document.querySelector('#stationTabs [data-tab="presets"]').click(); const b = document.getElementById('btnSavePreset'); b.__save = true; b.focus(); });
  const pre = await sp.evaluate(() => window.__CK_DEBUG__.state.presets.length);
  await sp.keyboard.press('Enter');
  await wait(150);
  const post = await sp.evaluate(() => {
    const a = document.activeElement, d = window.__CK_DEBUG__;
    return { n: d.state.presets.length, kept: !!(a && a.__save), at: a === document.body ? 'body' : a && a.tagName };
  });
  f = await panelFresh();
  t.ok(post.n === pre + 1 && f.same, 'Enter on Save Current saves a preset and the panel is a fresh build after it', `${pre} -> ${post.n} presets; keyboard kept ${post.kept}, then on ${post.at}${f.why ? ', ' + f.why : ''}`);
  t.ok(sp.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', sp.__errs.join(' | ') || 'clean');
  await sp.close();
  }

  // ---- 20. the first-shift guide (#1042) ----
  // A new game starts it, an old save never does, and it is finished by doing
  // the things, never by waiting.

  guide: {
  if (ONLY_A11Y || ONLY_PACE || ONLY_FOCUS || ONLY_SOUND) break guide;
  t.section('20. the first-shift guide (#1042)');
  const gp = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(gp, { wipe: true });
  await gp.evaluate(() => { window.confirm = () => true; });
  const strip = () => gp.evaluate(() => {
    const el = document.getElementById('guideStrip'), sk = document.getElementById('guideSkip');
    const a = document.activeElement;
    return {
      shown: !el.hidden && getComputedStyle(el).display !== 'none',
      text: document.getElementById('guideText').textContent,
      count: document.getElementById('guideCount').textContent,
      skipTag: sk.tagName, skipText: sk.textContent.trim(),
      active: a === document.body ? 'body' : (a.id || a.className || a.tagName),
      seen: window.__CK_DEBUG__.state.guideSeen,
      anim: getComputedStyle(el).animationName, trans: getComputedStyle(el).transitionDuration,
      inSky: !!el.closest('#skystrip'),
      before: !!(el.compareDocumentPosition(document.getElementById('queueRow')) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  let g = await strip();
  t.ok(g.shown && g.inSky && g.before, 'a new game shows the strip above the queue', g.text);
  t.ok(g.count === '1 of 5' && /customer/i.test(g.text), 'on the first cue, which names the customer', g.count);
  t.ok(g.skipTag === 'BUTTON' && /skip/i.test(g.skipText), 'Skip is a real button', g.skipText);
  t.ok(g.active === 'body', 'and the page did not take the keyboard to put it there', g.active);
  // Time alone moves nothing.
  await wait(2500);
  g = await strip();
  t.ok(g.count === '1 of 5', 'two and a half seconds of a running shift do not advance it', g.count);

  // Tab reaches Skip, in order, without help.
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await gp.keyboard.press('Tab');
    reached = await gp.evaluate(() => document.activeElement && document.activeElement.id === 'guideSkip');
  }
  t.ok(reached, 'Tab reaches Skip');
  await gp.evaluate(() => document.activeElement.blur());

  // Do the things.
  await gp.click('#queueRow .customer');
  await wait(150);
  g = await strip();
  t.ok(g.count === '2 of 5' && /base/i.test(g.text), 'taking a customer to a station is the first cue done', g.text);
  await gp.evaluate(() => {
    const d = window.__CK_DEBUG__, slot = d.state.slots.find(Boolean);
    d.sim.cupAction(slot, slot.food ? 'plateFood' : 'pullShot', slot.food ? slot.customer.foodId : undefined);
    d.renderAll();
  });
  await wait(100);
  g = await strip();
  t.ok(/^[34] of 5$/.test(g.count), 'a base or plate made moves it on (a drink that is only a base is already met, so it may be 4)', g.count);
  await gp.evaluate(() => {
    const d = window.__CK_DEBUG__, slot = d.state.slots.find(Boolean);
    for (const r of d.sim.getOrderRequirements(slot.customer).filter(r => !r.check(slot))) r.apply(slot);
    d.renderAll();
  });
  await wait(100);
  g = await strip();
  t.ok(g.count === '4 of 5' && /serve/i.test(g.text), 'the ticket met moves it to Serve', g.text);
  await gp.click('.slot.focused [data-act="serve"]');
  await wait(200);
  g = await strip();
  t.ok(g.count === '5 of 5' && /Menu Board/.test(g.text), 'serving is done by pressing Serve, and the last cue is the Menu Board', g.text);
  t.ok(g.seen === false && ((await savedState(gp)) || {}).guideSeen !== true, 'it is not marked seen until the end');
  await gp.click('#chalkToggle');
  await wait(300);
  g = await strip();
  t.ok(!g.shown && g.seen === true, 'opening the Menu Board ends it and marks it seen', `shown ${g.shown}`);
  t.ok((await savedState(gp)).guideSeen === true, 'and that is written to storage at once');
  await boot(gp);
  g = await strip();
  t.ok(!g.shown, 'a reload does not bring it back');

  // Bring it back from the Menu Board.
  await gp.click('#chalkToggle');
  await wait(400);
  await clickInChalkboard(gp, '#guideBtn');
  await wait(300);
  g = await strip();
  const boardOpen = await gp.$eval('#chalkboard', el => el.classList.contains('open'));
  t.ok(g.shown && g.count === '1 of 5' && g.seen === false, 'the Menu Board button brings it back at the first cue', g.count);
  t.ok(!boardOpen, 'and closes the board so the strip can be seen');

  // Skip, from the keyboard.
  await gp.focus('#guideSkip');
  await gp.keyboard.press('Enter');
  await wait(300);
  g = await strip();
  t.ok(!g.shown && g.seen === true, 'Enter on Skip ends it', g.active);
  t.ok(g.active !== 'body', 'and the keyboard goes to a control that is still there, not to the page', g.active);
  t.ok((await savedState(gp)).guideSeen === true, 'Skip is saved');

  // The flag travels with an export.
  await hookExport(gp);
  await gp.click('#chalkToggle');
  await wait(400);
  await gp.click('#save-bar [data-gvb="export"]');
  await waitFor(gp, () => window.__exports && window.__exports.length > 0, { timeout: 5000 });
  const ex = JSON.parse(await gp.evaluate(() => window.__exports[0]));
  t.ok(ex.state && ex.state.guideSeen === true, 'an exported file carries guideSeen', String(ex.state && ex.state.guideSeen));
  const unseen = { ...ex, state: { ...ex.state, guideSeen: false } };
  const importFile = path.join(OUT, 'ck-guide-unseen.json');
  fs.writeFileSync(importFile, JSON.stringify(unseen));
  await setFiles(gp, importFile, () => gp.click('#save-bar [data-gvb="import"]'));
  await wait(600);
  g = await strip();
  t.ok(g.shown && g.count === '1 of 5', 'and an imported file that says unseen starts it', g.count);

  // New Game starts it; an old save does not.
  await gp.evaluate(() => { window.confirm = () => true; document.getElementById('guideSkip').click(); });
  await gp.evaluate(() => { const c = document.getElementById('chalkboard'); if (!c.classList.contains('open')) c.classList.add('open'); });
  await clickInChalkboard(gp, '#newGameBtn');
  await wait(600);
  g = await strip();
  t.ok(g.shown && g.count === '1 of 5' && g.seen === false, 'New Game starts it again', g.count);
  await gp.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, {
    day: 9, money: 900, unlockedRecipes: ['drip', 'latte'], stationCount: 2,
  }]);
  await boot(gp);
  g = await strip();
  t.ok(!g.shown && g.seen === true, 'a save written before the flag existed loads as seen, with no strip', `day ${await gp.$eval('#dayNum', e => e.textContent)}`);

  // Without motion.
  await gp.evaluate(() => window.__CK_DEBUG__.guide.restart());
  await (gp.emulateMediaFeatures
    ? gp.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    : gp.emulateMedia({ reducedMotion: 'reduce' }));
  g = await strip();
  t.ok(g.shown && g.anim === 'none' && /^0s(, 0s)*$/.test(g.trans), 'the strip has no animation and no transition, with or without the setting', `${g.anim} / ${g.trans}`);
  t.ok(gp.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', gp.__errs.join(' | ') || 'clean');
  await gp.close();
  }

  // ---- 21. sound (AU04, #1104) ----
  // Which cue each event fires, spied on the page's own player (the cue's
  // graph is smoke-sound.mjs's); the first tap waking the context; the café
  // loop decoding in Chromium to a loop that joins; and the mute silencing
  // the music and surviving a reload.
  sound: {
  if (ONLY_A11Y || ONLY_PACE || ONLY_FOCUS || ONLY_GUIDE) break sound;
  t.section('21. sound: the cues on their events, the first tap, the café loop, the mute');
  const sp = await prepPage(browser, BASE, { width: 1280, height: 1000, dsf: 1 });
  await boot(sp, { wipe: true });
  const pre = await sp.evaluate(() => ({ ctx: window.__CK_DEBUG__.sound.context, unlocked: window.__CK_DEBUG__.sound.unlocked }));
  t.ok(pre.ctx === null && pre.unlocked === false, 'before any tap there is no audio context at all', JSON.stringify(pre));
  // The spy: count each cue's calls on the page's own player, then call
  // through, so the real cue still runs.
  await sp.evaluate(() => {
    const s = window.__CK_DEBUG__.sound;
    window.__cues = { doorBell: 0, coin: 0, dayEnd: 0, serve: 0 };
    for (const k of Object.keys(window.__cues)) {
      const real = s[k];
      s[k] = (...a) => { window.__cues[k]++; return real(...a); };
    }
  });
  const cues = () => sp.evaluate(() => ({ ...window.__cues }));
  await sp.mouse.click(5, 300);
  const woke = await waitFor(sp, () => { const s = window.__CK_DEBUG__.sound; return s.context && s.context.state === 'running'; }, { timeout: 5000 }).then(() => true, () => false);
  t.ok(woke, 'the first tap makes the context and resume() takes it to running',
    await sp.evaluate(() => { const c = window.__CK_DEBUG__.sound.context; return c ? c.state : 'no context'; }));
  const playing = await waitFor(sp, () => window.__CK_DEBUG__.sound.musicPlaying, { timeout: 15000 }).then(() => true, () => false);
  t.ok(playing, 'and the café loop starts under the shop', `music gain ${await sp.evaluate(() => window.__CK_DEBUG__.sound.musicGain)}`);

  // A customer through the door rings the bell, once each.
  const q0 = await sp.evaluate(() => { const d = window.__CK_DEBUG__; d.state.queue.length = 1; d.renderAll(); return { q: d.state.queue.length, id: d.state.nextCustomerId }; });
  const c0 = await cues();
  const rang = await waitFor(sp, () => window.__cues.doorBell >= 1, { timeout: 15000 }).then(() => true, () => false);
  const q1 = await sp.evaluate(() => ({ q: window.__CK_DEBUG__.state.queue.length, id: window.__CK_DEBUG__.state.nextCustomerId }));
  const c1 = await cues();
  t.ok(rang && c1.doorBell - c0.doorBell === q1.id - q0.id, 'a customer coming in rings the door bell, one ring a customer',
    `${c1.doorBell - c0.doorBell} rings, ${q1.id - q0.id} new customers`);

  // A sale clinks: one coin per serve, alongside the serve tone.
  await sp.evaluate(() => {
    const d = window.__CK_DEBUG__;
    d.state.queue = [];
    const o = d.generateOrder();
    Object.assign(o, { isFood: false, recipeId: 'latte', price: 45,
      custom: { milk: 'whole', syrup: undefined, toppings: [], ice: false } });
    d.state.queue.push(o);
    d.tryAcceptCustomer(o.id);
  });
  await sp.click('.stationTab[data-tab="base"]');
  await sp.click('#btnEspresso');
  await waitFor(sp, () => window.__CK_DEBUG__.state.slots[0]?.cup.shots >= 1, { timeout: 5000 });
  await sp.click('.stationTab[data-tab="milk"]');
  await sp.click('[data-milk="whole"]');
  const c2 = await cues();
  await sp.click('.slot .servebtn');
  await wait(200);
  const c3 = await cues();
  t.ok(c3.coin - c2.coin === 1 && c3.serve - c2.serve === 1, 'a sale plays the coin once, with the serve tone', `coin +${c3.coin - c2.coin}, serve +${c3.serve - c2.serve}`);
  t.ok(c3.dayEnd === 0, 'and the day-end fall has not played mid-shift', `${c3.dayEnd}`);

  // The end of the shift plays the fall, once, as the modal opens.
  await sp.evaluate(async () => {
    const { SHIFT_MS } = await import('/Projects/corner-and-kettle/js/content.js');
    window.__CK_DEBUG__.state.shiftElapsed = SHIFT_MS - 200;
  });
  const ended = await waitFor(sp, () => document.getElementById('modalOverlay').classList.contains('show'), { timeout: 10000 }).then(() => true, () => false);
  await wait(300);
  const c4 = await cues();
  t.ok(ended && c4.dayEnd === 1, 'the end of the shift plays the day-end fall once', `modal ${ended}, dayEnd ${c4.dayEnd}`);

  // The loop as Chromium decodes it: its length, and the join.
  const dec = await sp.evaluate(async () => {
    const { MUSIC_URL, MUSIC_LOOP_SECONDS } = await import('/Projects/corner-and-kettle/js/sound.js');
    const bytes = await (await fetch(MUSIC_URL)).arrayBuffer();
    const off = new OfflineAudioContext(2, 44100, 44100);
    const buf = await off.decodeAudioData(bytes);
    const n = Math.round(MUSIC_LOOP_SECONDS * buf.sampleRate);
    let join = 0, steps = [];
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      join = Math.max(join, Math.abs(d[0] - d[n - 1]));
      for (let i = 1; i < n; i += 7) steps.push(Math.abs(d[i] - d[i - 1]));
    }
    steps.sort((a, b) => a - b);
    return { seconds: buf.duration, loop: MUSIC_LOOP_SECONDS, channels: buf.numberOfChannels, join, p99: steps[Math.floor(steps.length * 0.99)] };
  });
  t.ok(dec.channels === 2 && Math.abs(dec.seconds - dec.loop) < 0.05, 'the loop decodes in Chromium to stereo, 32 bars long within 50 ms', `${dec.seconds.toFixed(4)} s against ${dec.loop.toFixed(4)}`);
  t.ok(dec.join <= dec.p99, 'and its last sample runs into its first with a step no bigger than the music\'s own', `join ${dec.join.toFixed(5)}, p99 step ${dec.p99.toFixed(5)}`);

  // The mute: the music to 0, no cue, and both through a reload.
  await sp.evaluate(() => document.getElementById('modalOverlay').classList.remove('show'));
  await sp.click('#muteToggle');
  await wait(200);
  const m1 = await sp.evaluate(() => { const s = window.__CK_DEBUG__.sound; return { gain: s.musicGain, muted: window.__CK_DEBUG__.state.muted }; });
  t.ok(m1.muted === true && m1.gain === 0, 'the mute button takes the music to 0', JSON.stringify(m1));
  await boot(sp);
  const m2 = await sp.evaluate(() => ({ btn: document.getElementById('muteToggle').textContent, muted: window.__CK_DEBUG__.state.muted }));
  t.ok(m2.muted === true && m2.btn === '🔇', 'the mute survives a reload', JSON.stringify(m2));
  t.ok((await savedState(sp)).muted === true, 'because it is in the save');
  await sp.mouse.click(5, 300);
  await wait(1500);
  const m3 = await sp.evaluate(() => { const s = window.__CK_DEBUG__.sound; return { unlocked: s.unlocked, playing: s.musicPlaying, gain: s.musicGain }; });
  t.ok(m3.unlocked && !m3.playing && m3.gain === 0, 'muted, a tap wakes the audio and still plays no music', JSON.stringify(m3));
  await sp.click('#muteToggle');
  const back = await waitFor(sp, () => window.__CK_DEBUG__.sound.musicPlaying && Math.abs(window.__CK_DEBUG__.sound.musicGain - 0.4) < 1e-6, { timeout: 15000 }).then(() => true, () => false);
  t.ok(back, 'unmuting starts the loop at its gain of 0.4', JSON.stringify(await sp.evaluate(() => ({ p: window.__CK_DEBUG__.sound.musicPlaying, g: window.__CK_DEBUG__.sound.musicGain }))));
  t.ok((await savedState(sp)).muted === false, 'and the save says so');
  t.ok(sp.__errs.filter(e => e.startsWith('pageerror')).length === 0, 'no uncaught page error through any of it', sp.__errs.join(' | ') || 'clean');
  await sp.close();
  }

} finally {
  await p.close().catch(() => {});
  await browser.close().catch(() => {});
  server.close();
}

process.stdout.write(`\n${passed} checks, ${failures.length} failed\n`);
if (failures.length) {
  for (const f of failures) process.stdout.write(`  FAIL  ${f}\n`);
  process.exit(1);
}
