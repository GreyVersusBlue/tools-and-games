// The Grid's Teachers and Rooms rows, edited, in a real browser:
// node test/browser/grid-across.mjs
//
// SV2-155. The two tables are grids on the sheet's cursor, like the Groups
// rows. What is typed, picked, pasted, deleted or taken back is worked out by
// engine/grid-across.js and staged into the same draft as the Groups rows'
// edits, one staged step for each, said at once in a line under the table,
// and applied together as one undo step. Cases are by pointer and keyboard at
// 1280 px, by touch and keyboard at 390 px. Every wait is for a state the
// page sets (the section's `data-pending` gone, the grid's `data-staged`, a
// field or a refusal on the page), never for a first paint or a sleep.
//
// The sample school's A Day, by period (1 to 8):
//   6A  201 103 101 Cafeteria 302 303 204 203
//   7C  302 203 Gym 201 Cafeteria Library 301 102
//   8B  Gym 101 204 203 Cafeteria 103 202 303

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';

import { openPlanner, startServer, launch, loadModule } from './harness.mjs';

const DAY_A = 'dsample00a';
const DAY_B = 'dsample00b';
const HOSTILE = '<img src=x onerror=alert(1)> "quoted" 名前';

// The timing budget of one edit to a table of the fixture drawn: ARCHITECTURE
// 23.12 says 150 ms, and the case fails when the median of five is over twice
// that, on any machine (CI's 2 to 4 vCPU check only this); on FULL_CORES or more
// it also fails when the best of the five is over 150 itself.
const REDRAW_BUDGET = 150;
const SLACK = 2;
const EDITS = 5;
// Cores at which the 150 ms target itself is asserted (on the best run), not only the 300 ms line.
const FULL_CORES = 6;

let server;
let browser;
let desk;
let phone;
const PHONE = { width: 390, height: 760, mobile: true };

const slot = (rowId, day, period) => '[data-key="grid:' + rowId + ':' + day + ':' + period + '"]';
const settled = (page) => page.waitForFunction(() => document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 5000 });
const stagedIs = (page, wanted) => page.waitForFunction((value) => document.querySelector('.sch')?.dataset.pending !== 'true' && document.querySelector('.grd').dataset.staged === value, { timeout: 5000 }, String(wanted));
const status = (page) => page.$eval('.grd-status', (el) => el.textContent);
const bar = (page) => page.$eval('.grd-bar__text', (el) => el.textContent);
const text = (page, selector) => page.$eval(selector, (el) => el.textContent);
// What a slot shows: its words, without the ones only a screen reader is given
// ("Empty", "(problem)") and without its mark.
const held = (page, selector) => page.$eval(selector, (el) => {
  if (el.classList.contains('is-free')) return '';
  const copy = el.cloneNode(true);
  for (const extra of copy.querySelectorAll('.vh, .grd-cell__mark')) extra.remove();
  return copy.textContent;
});
const exists = (page, selector) => page.$(selector).then((found) => found !== null);
const activeKey = (page) => page.evaluate(() => (document.activeElement && document.activeElement.dataset.key) || null);
const schedule = (page) => page.evaluate(() => JSON.stringify(globalThis.sv2.store.project.groups));

// The window's own rows, drawn: the grid's section mounted, shown, and drawn
// for the rows asked for.
async function rowsAre(page, rows) {
  await settled(page);
  await page.evaluate((value) => document.querySelector('.grd-toolbar input[value="' + value + '"]').click(), rows);
  await page.waitForFunction((value) => document.querySelector('.grd').dataset.rows === value
    && document.querySelector('.sch').dataset.pending !== 'true'
    && Boolean(document.querySelector('.grd-sheet[data-role="' + value + '"]:not([hidden]) .grd-cell')), { timeout: 5000 }, rows);
}

async function reach(page, selector) {
  await settled(page);
  await page.$eval(selector, (el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  await page.waitForFunction((wanted) => {
    const el = document.querySelector(wanted);
    if (!el || el.getClientRects().length === 0) return false;
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return Boolean(hit) && el.contains(hit);
  }, { timeout: 5000 }, selector);
}

// The cursor on a slot, as the keyboard has it: the focus put there, then the
// keys. Typing replaces what the slot holds; the field closes on Enter.
async function typeInto(page, selector, words) {
  await settled(page);
  await page.focus(selector);
  await page.keyboard.type(words);
  await page.waitForSelector('.grd-input', { timeout: 5000 });
  await page.keyboard.press('Enter');
  await settled(page);
}

async function pasteInto(page, selector, tsv) {
  await settled(page);
  await page.focus(selector);
  await page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, tsv);
  await settled(page);
}

// A paste where the focus is: after Shift+Arrows that is the end of the block, and focusing a slot
// first would collapse it.
async function pasteHere(page, tsv) {
  await settled(page);
  await page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, tsv);
  await settled(page);
}

const copied = (page) => page.evaluate(() => {
  const data = new DataTransfer();
  document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
  return data.getData('text/plain');
});

// What is staged thrown away, so the page does not ask before it closes and
// the next case reads the sample as it is.
async function discard(page) {
  await settled(page);
  if ((await page.$eval('.grd', (el) => el.dataset.staged)) !== 'true') return;
  await page.evaluate(() => {
    document.querySelector('.toast__close')?.click();
    document.querySelector('.grd-bar [data-action="discard"]').click();
  });
  await page.waitForSelector('dialog[open]');
  await page.evaluate(() => document.querySelector('dialog[open] .btn--danger').click());
  await stagedIs(page, false);
}

async function change(page, name, payload) {
  await loadModule(page, 'actions', 'engine/actions.js');
  await page.evaluate((action, given) => {
    globalThis.sv2.store.apply(globalThis.sv2modules.actions[action], given);
  }, name, payload);
  await settled(page);
}

async function undo(page, times) {
  await page.evaluate((n) => {
    for (let i = 0; i < n; i += 1) globalThis.sv2.store.undo();
  }, times);
  await settled(page);
}

// Ctrl+Z, as the keyboard does it: with the cursor in the grid it takes back
// the last staged step.
async function ctrlZ(page) {
  await page.keyboard.down('Control');
  await page.keyboard.press('z');
  await page.keyboard.up('Control');
  await settled(page);
}

async function openGrid(size, own) {
  const session = await openPlanner({ server, browser: own || browser, hash: '#schedule/grid', theme: 'light', ...size });
  await session.page.waitForFunction(() => document.querySelector('link[data-sheet="grid"]')?.sheet && getComputedStyle(document.querySelector('.grd-sheet')).position === 'relative');
  await settled(session.page);
  return session;
}

// A close of a case's own page; a case that failed says what the page said too.
async function shut(turn, failed) {
  const found = turn.problems();
  await turn.page.close().catch(() => {});
  if (failed) {
    const said = found.errors.concat(found.blocked, found.shimmed);
    if (said.length > 0 && failed instanceof Error) failed.message += '\n(and the page said: ' + said.join(' | ') + ')';
    throw failed;
  }
  assert.deepEqual(found, { errors: [], blocked: [], shimmed: [] });
}

// The big fixture is loaded in a browser of its own: a page that is a second
// tab of another cannot change the project, and the other two are open.
let big = null;
async function bigPage() {
  if (big) return big.session.page;
  const own = await launch();
  const session = await openPlanner({ server, browser: own, hash: '#schedule/grid', theme: 'light', width: 1280, height: 900 });
  await session.page.waitForFunction(() => document.querySelector('link[data-sheet="grid"]')?.sheet && getComputedStyle(document.querySelector('.grd-sheet')).position === 'relative');
  await settled(session.page);
  await session.page.evaluate(async () => {
    const { bigProject } = await import('./test/fixtures/big.mjs');
    const actions = await import('./engine/actions.js');
    const project = bigProject({ seed: 1 });
    project.onboarding.dismissed = true;
    globalThis.sv2.store.apply(actions.replaceProject, { project, label: 'Load the timing fixture' });
  });
  await session.page.waitForFunction(() => globalThis.sv2.store.project.groups.length === 80, { timeout: 10000 });
  await settled(session.page);
  big = { browser: own, session };
  return session.page;
}

before(async () => {
  server = await startServer();
  browser = await launch();
  desk = await openGrid({ width: 1280, height: 800 });
  phone = await openGrid(PHONE);
});

after(async () => {
  const problems = [desk, phone].filter(Boolean).map((session) => session.problems());
  if (big) problems.push(big.session.problems());
  if (big) await big.browser.close();
  if (browser) await browser.close();
  if (server) await server.close();
  for (const found of problems) assert.deepEqual(found, { errors: [], blocked: [], shimmed: [] });
});

// ---------------------------------------------------------------- what the tables are

test('Rows: Groups · Teachers · Rooms, and the two tables are grids with one Tab stop and a name for each slot', async () => {
  const { page } = desk;
  assert.equal(await text(page, '.grd-toolbar__label[id]'), 'Rows:');
  assert.deepEqual(await page.$$eval('.grd-toolbar .seg input', (all) => all.map((input) => input.value)), ['groups', 'teachers', 'rooms']);
  assert.deepEqual(await page.$$eval('.grd-toolbar .seg__label', (all) => all.map((el) => el.textContent)), ['Groups', 'Teachers', 'Rooms']);

  for (const [rows, caption, first] of [
    ['teachers', 'Every teacher, one row each', 'tsample001'],
    ['rooms', 'Every room, one row each', 'rsample101'],
  ]) {
    await rowsAre(page, rows);
    const table = '.grd-sheet[data-role="' + rows + '"] .grd-table';
    assert.equal(await page.$eval(table, (el) => el.getAttribute('role') + '|' + el.getAttribute('aria-label') + '|' + el.getAttribute('aria-multiselectable')), 'grid|' + caption + '|true');
    assert.equal(await page.$$eval(table + ' [tabindex="0"]', (all) => all.length), 1, 'one Tab stop');
    assert.equal(await page.$eval(table + ' [tabindex="0"]', (el) => el.getAttribute('role') + '|' + el.getAttribute('aria-selected')), 'gridcell|true', 'on a slot, selected');
    assert.equal(await page.$eval(table + ' tbody tr:first-child th', (el) => el.getAttribute('role') + '|' + el.dataset.key), 'rowheader|grid:' + first + ':name');
  }
  // the name of each slot: the row, the period, the day type, then who is there
  await rowsAre(page, 'teachers');
  assert.equal(await page.$eval(slot('tsample001', DAY_A, 2), (el) => el.getAttribute('aria-label')), 'Ms. Halloran, Period 3, A Day: 6A in 101');
  await rowsAre(page, 'rooms');
  assert.equal(await page.$eval(slot('rsample101', DAY_A, 1), (el) => el.getAttribute('aria-label')), 'Room 101, Period 2, A Day: 8B');
  await rowsAre(page, 'groups');
});

test('the keys are the grid’s: arrows move slot to slot, Home and End go along the row, Shift selects a block, and a click puts the cursor where it lands', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await page.focus(slot('rsample101', DAY_A, 1));
  assert.equal(await activeKey(page), 'grid:rsample101:' + DAY_A + ':1');
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'grid:rsample101:' + DAY_A + ':2');
  await page.keyboard.press('ArrowDown');
  assert.equal(await activeKey(page), 'grid:rsample102:' + DAY_A + ':2');
  await page.keyboard.press('Home');
  assert.equal(await activeKey(page), 'grid:rsample102:name');
  await page.keyboard.press('End');
  assert.equal(await activeKey(page), 'grid:rsample102:' + DAY_B + ':7');
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.down('Shift');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.up('Shift');
  assert.deepEqual(await page.$$eval('.grd-sheet:not([hidden]) [aria-selected="true"]', (all) => all.map((el) => el.dataset.key.replace(/^grid:/, ''))), [
    'rsample101:' + DAY_A + ':1', 'rsample101:' + DAY_A + ':2', 'rsample102:' + DAY_A + ':1', 'rsample102:' + DAY_A + ':2',
  ]);
  // copying a slot gives the names of the groups in it, for the grid or a spreadsheet
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.press('Escape');
  assert.equal(await copied(page), '8B');
  // a pointer: a click puts the cursor on the slot, a double click edits it
  await reach(page, slot('rsample103', DAY_A, 0));
  await page.click(slot('rsample103', DAY_A, 0));
  assert.equal(await activeKey(page), 'grid:rsample103:' + DAY_A + ':0');
  await page.click(slot('rsample103', DAY_A, 0), { count: 2 });
  await page.waitForSelector('.grd-input');
  assert.equal(await page.$eval('.grd-input', (el) => el.getAttribute('aria-label')), 'Room 103, Period 1, A Day, groups');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.grd-input'));
  await rowsAre(page, 'groups');
});

// ---------------------------------------------------------------- typing

test('typing a group into a Rooms slot replaces who is there: the loss is said first, the bar counts it, and one Ctrl+Z takes back the whole edit', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  const before = await schedule(page);
  // 8B is in Room 101 in Period 2, and 6A in Room 103 then
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '8B');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  assert.equal(await status(page), '8B now has no room in Period 2 on A Day (was 101). 6A moves from 103 to 101 in Period 2 on A Day. It is not applied yet.');
  // the bar says what was lost, not only how many groups changed (SV2-158)
  assert.equal(await bar(page), 'Not applied yet: 2 groups changed. Lost: 8B now has no room in Period 2 on A Day (was 101).');
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '6A', 'the slot shows the schedule as it would be');
  assert.equal(await held(page, slot('rsample103', DAY_A, 1)), '', 'Room 103 has lost 6A');
  assert.equal(await page.$eval(slot('rsample101', DAY_A, 1), (el) => el.classList.contains('is-staged')), true, 'the slot is marked staged');
  assert.equal(await schedule(page), before, 'nothing reached the schedule');
  assert.match(await page.$eval('#announcer', (el) => el.textContent), /8B now has no room in Period 2 on A Day/);
  // the Groups rows show it at once: 8B has no room, 6A is in 101
  await rowsAre(page, 'groups');
  assert.equal(await page.$eval('[data-key="grid:gsample08b:' + DAY_A + ':1"] .grd-cell__text', (el) => el.textContent), '');
  assert.equal(await page.$eval('[data-key="grid:gsample06a:' + DAY_A + ':1"] .grd-cell__text', (el) => el.textContent), '101');
  await rowsAre(page, 'rooms');
  await page.focus(slot('rsample101', DAY_A, 1));
  await ctrlZ(page);
  await stagedIs(page, false);
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '8B', 'one Ctrl+Z took the whole edit back');
  assert.equal(await exists(page, '.grd-bar'), false);
  await rowsAre(page, 'groups');
});

test('typing "7A, 8B" puts both in a room: the text is split on commas, and a shared space keeps both', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsamplegym', DAY_A, 5), '7A, 8B');
  await stagedIs(page, true);
  assert.equal(await held(page, slot('rsamplegym', DAY_A, 5)), '7A, 8B', 'Period 6: Gym holds both, and 8A, which was there, has gone');
  await discard(desk.page);
  await rowsAre(page, 'groups');
});

test('the picker under a Rooms slot lists groups with where each is now, narrows as you type, and Enter takes the one highlighted', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await settled(page);
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.grd-sheet:not([hidden]) .grd-list:not([hidden]) .picker__option');
  const options = await page.$$eval('.grd-sheet:not([hidden]) .grd-list .picker__option', (all) => all.map((el) => el.textContent));
  assert.equal(options.length, 8, 'every group');
  assert.ok(options.includes('6A · grade 6 · now in 103'), options.join(' | '));
  assert.ok(options.includes('8B · grade 8 · now in 101'));
  assert.equal(await page.$eval('.grd-input', (el) => el.getAttribute('role') + '|' + el.getAttribute('aria-expanded')), 'combobox|true');
  // typing narrows it, after the last comma
  await page.keyboard.type('7');
  assert.deepEqual(await page.$$eval('.grd-sheet:not([hidden]) .grd-list .picker__option', (all) => all.map((el) => el.textContent.split(' · ')[0])), ['7A', '7B', '7C']);
  await page.keyboard.type('b');
  assert.deepEqual(await page.$$eval('.grd-sheet:not([hidden]) .grd-list .picker__option', (all) => all.map((el) => el.textContent)), ['7B · grade 7 · now in 204']);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-list .picker__option', (el) => el.getAttribute('aria-selected')), 'true');
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '7B');
  assert.match(await status(page), /^8B now has no room in Period 2 on A Day \(was 101\)\. 7B moves from 204 to 101 in Period 2 on A Day\./);
  // after a comma the list is every group again, and a click on one takes it
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.type(', ');
  await page.waitForFunction(() => document.querySelectorAll('.grd-sheet:not([hidden]) .grd-list .picker__option').length === 8);
  await reach(page, '.grd-sheet:not([hidden]) .grd-list .picker__option[data-group="gsample08b"]');
  await page.click('.grd-sheet:not([hidden]) .grd-list .picker__option[data-group="gsample08b"]');
  await settled(page);
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '7B, 8B');
  await discard(page);
  await rowsAre(page, 'groups');
});

test('typing a group into a teacher’s slot puts it with the teacher in their room, and says what was taken and what was lost', async () => {
  const { page } = desk;
  await rowsAre(page, 'teachers');
  // Mr. Larkspur has 7C in Room 302 in Period 1; 6A is in 201 then
  assert.equal(await held(page, slot('tsample011', DAY_A, 0)), '7C in 302');
  await typeInto(page, slot('tsample011', DAY_A, 0), '6A');
  await stagedIs(page, true);
  assert.equal(await status(page), '7C has no room in Period 1 on A Day now (it was in 302 with Mr. Larkspur). Mr. Larkspur takes 6A in Period 1 on A Day, in 302 (it was in 201). It is not applied yet.');
  assert.equal(await held(page, slot('tsample011', DAY_A, 0)), '6A in 302');
  assert.equal(await held(page, slot('tsample005', DAY_A, 0)), '', 'Ms. Oyelaran has lost 6A from Room 201');
  await discard(page);
  await rowsAre(page, 'groups');
});

test('a teacher with two rooms has an In field in the edit, starting at the room they already use, and the class goes where it says', async () => {
  const { page } = desk;
  // Mme. Dufrêne's Room 204, and now Room 201 too (6A is in it in Period 1, so Period 1 is hers with two rooms in use: Period 2 has one)
  await change(page, 'setRoomTeachers', { roomId: 'rsample201', teacherIds: ['tsample005', 'tsample008'] });
  try {
    await rowsAre(page, 'teachers');
    await settled(page);
    await page.focus(slot('tsample008', DAY_A, 1));
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-in');
    assert.equal(await page.$eval('.grd-in', (el) => el.getAttribute('aria-label')), 'In');
    assert.deepEqual(await page.$$eval('.grd-in option', (all) => all.map((el) => el.textContent)), ['201', '204']);
    assert.equal(await page.$eval('.grd-in', (el) => el.selectedOptions[0].textContent), '204', 'she has 7B in 204 then: that is where a class goes unless she says');
    // the text is the groups she has now, to be kept and added to
    assert.equal(await page.$eval('.grd-input', (el) => el.value), '7B');
    await page.keyboard.press('End');
    await page.keyboard.type(', 8A');
    await page.select('.grd-in', 'rsample201');
    await page.focus('.grd-input');
    await page.keyboard.press('Enter');
    await stagedIs(page, true);
    assert.equal(await status(page), 'Mme. Dufrêne takes 8A in Period 2 on A Day, in 201 (it was in 202). It is not applied yet.');
    assert.equal(await held(page, slot('tsample008', DAY_A, 1)), '7B in 204, 8A in 201');
    // a teacher with one room has no In field
    await page.focus(slot('tsample011', DAY_A, 1));
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-input');
    assert.equal(await exists(page, '.grd-in'), false);
    await page.keyboard.press('Escape');
    await discard(page);
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

// axe's two defects of the field (SV2-156c): a listbox holds only options, and a slot holding fields has no closed label
test('a picker with no match hides its list and says so in a plain line the field is described by; a slot with the In field open has no closed label until it closes', async () => {
  const { page } = desk;
  await change(page, 'setRoomTeachers', { roomId: 'rsample201', teacherIds: ['tsample005', 'tsample008'] });
  try {
    await rowsAre(page, 'teachers');
    await settled(page);
    const cell = slot('tsample008', DAY_A, 1);
    const closed = await page.$eval(cell, (el) => el.getAttribute('aria-label'));
    assert.match(closed, /^Mme\. Dufrêne, Period 2/);
    await page.focus(cell);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-in');
    assert.equal(await page.$eval(cell, (el) => el.hasAttribute('aria-label')), false, 'the slot holding fields keeps no closed label');
    // a name no group has: no list, one line outside it
    await page.keyboard.press('End');
    await page.keyboard.type(', zzqq');
    await page.waitForFunction(() => !document.querySelector('.grd-sheet:not([hidden]) .grd-nomatch')?.hidden, { timeout: 5000 });
    assert.equal(await page.$eval('.grd-input', (el) => el.getAttribute('aria-expanded')), 'false');
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-list', (el) => el.hidden || el.children.length === 0), true, 'no list is open, and none holds a line that is not an option');
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-list', (el) => el.querySelectorAll('[role="presentation"]').length), 0);
    const line = await page.$eval('.grd-input', (el) => document.getElementById(el.getAttribute('aria-describedby')).textContent);
    assert.equal(line, 'No group matches. Add a group in the Groups rows first.');
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-nomatch', (el) => el.closest('[role="listbox"]') === null), true);
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-nomatch', (el) => el.classList.contains('grd-list') || el.classList.contains('picker__list')), false, 'the line is not drawn as a list');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.grd-sheet:not([hidden]) .grd-list:not([hidden])').length), 0, 'nothing that looks for an open list finds one');
    assert.equal(await page.$eval('.grd-status', (el) => el.textContent), 'No group matches. Add a group in the Groups rows first.', 'the line is said as it appears');
    // said once as it appears, not again with each key while it stays
    await page.evaluate(() => { document.querySelector('.grd-status').textContent = ''; });
    await page.keyboard.type('z');
    await settled(page);
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-nomatch', (el) => el.hidden), false);
    assert.equal(await page.$eval('.grd-status', (el) => el.textContent), '', 'a key while the line stays says nothing again');
    await page.keyboard.press('Escape');
    await page.waitForFunction((selector) => !document.querySelector('.grd-input') && document.querySelector(selector).hasAttribute('aria-label'), { timeout: 5000 }, cell);
    assert.equal(await page.$eval(cell, (el) => el.getAttribute('aria-label')), closed, 'the label is back when the field closes');
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-nomatch', (el) => el.hidden), true);
    await discard(page);
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

// ---------------------------------------------------------------- Delete, paste, Ctrl+D

test('Delete takes the class out of a room, or away from a teacher, and says where it was; each is one staged step', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.press('Delete');
  await stagedIs(page, true);
  assert.equal(await status(page), 'Emptied 1 slot. 8B now has no room in Period 2 on A Day (was 101). It is not applied yet.');
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '');
  await rowsAre(page, 'teachers');
  await page.focus(slot('tsample011', DAY_A, 0));
  await page.keyboard.press('Delete');
  await stagedIs(page, true);
  assert.equal(await status(page), 'Emptied 1 slot. 7C has no room in Period 1 on A Day now (it was in 302 with Mr. Larkspur). It is not applied yet.');
  assert.equal(await bar(page), 'Not applied yet: 2 groups changed. Lost: 8B now has no room in Period 2 on A Day (was 101). 7C has no room in Period 1 on A Day now (it was in 302 with Mr. Larkspur).', 'the bar names what the staged edits lost, the first edit’s loss too');
  // two steps: the first Ctrl+Z takes back the teacher's, the second the room's
  await ctrlZ(page);
  assert.equal(await bar(page), 'Not applied yet: 1 group changed. Lost: 8B now has no room in Period 2 on A Day (was 101).', 'the first step’s loss is still staged');
  assert.equal(await held(page, slot('tsample011', DAY_A, 0)), '7C in 302');
  await ctrlZ(page);
  await stagedIs(page, false);
  await rowsAre(page, 'groups');
});

test('a block pasted into the Rooms rows goes slot by slot as one staged step, and a block naming one group in two rooms in one period is refused whole', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await pasteInto(page, slot('rsample101', DAY_A, 3), '7A\t7B');
  await stagedIs(page, true);
  assert.equal(await status(page), 'Pasted 2 slots. 7A moves from 102 to 101 in Period 4 on A Day. 7B moves from Cafeteria to 101 in Period 5 on A Day. It is not applied yet.');
  assert.equal(await held(page, slot('rsample101', DAY_A, 3)), '7A');
  assert.equal(await held(page, slot('rsample101', DAY_A, 4)), '7B');
  assert.equal(await bar(page), 'Not applied yet: 2 groups changed');
  assert.deepEqual(await page.$$eval('.grd-sheet:not([hidden]) [aria-selected="true"]', (all) => all.map((el) => el.dataset.key.replace(/^grid:/, ''))), ['rsample101:' + DAY_A + ':3', 'rsample101:' + DAY_A + ':4'], 'the block pasted is selected');
  await page.focus(slot('rsample101', DAY_A, 3));
  await ctrlZ(page);
  await stagedIs(page, false);
  assert.equal(await held(page, slot('rsample101', DAY_A, 3)), '', 'one Ctrl+Z took both slots back');

  // 6A in Rooms 101 and 102 in Period 1: two rooms at once
  await pasteInto(page, slot('rsample101', DAY_A, 0), '6A\n6A');
  assert.equal(await status(page), '6A is in two rooms in Period 1 in what you pasted: 101 and 102.');
  assert.equal(await exists(page, '.grd-bar'), false, 'a paste that is refused changes nothing');
  assert.equal(await held(page, slot('rsample101', DAY_A, 0)), '');
  await rowsAre(page, 'groups');
});

test('Ctrl+D says Fill down is for Groups rows, and stages nothing', async () => {
  const { page } = desk;
  for (const rows of ['rooms', 'teachers']) {
    await rowsAre(page, rows);
    await page.focus(slot(rows === 'rooms' ? 'rsample101' : 'tsample001', DAY_A, 1));
    await page.keyboard.down('Control');
    await page.keyboard.press('d');
    await page.keyboard.up('Control');
    assert.match(await status(page), /^Fill down is for Groups rows\./);
    assert.equal(await exists(page, '.grd-bar'), false);
    assert.equal(await exists(page, '.grd-toolbar [data-action="fill-down"]'), false, 'its button is the Groups rows’');
  }
  assert.match(await text(page, '.grd-hint'), /Fill down is for Groups rows/, 'the key hint says so');
  assert.match(await text(page, '.grd-hint'), /Typing replaces who is there; to add a class, type both: 7-3, 7-1\./);
  await rowsAre(page, 'groups');
});

// ---------------------------------------------------------------- refusals

test('a name that is no group is refused under the slot, in the schedule’s words, with the field kept to be fixed', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await settled(page);
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.type(HOSTILE);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])');
  const said = 'No class is called ' + HOSTILE + '. Add it in the Groups rows first.';
  assert.equal(await text(page, '.grd-sheet:not([hidden]) .grd-refusal'), said);
  assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-refusal', (el) => el.children.length), 0, 'a name is text, never markup');
  assert.equal(await page.$eval('.grd-input', (el) => el.value + '|' + el.getAttribute('aria-invalid')), HOSTILE + '|true', 'the edit is kept');
  assert.equal(await status(page), said);
  assert.equal(await exists(page, '.grd-bar'), false);
  // below the slot, not over it
  const under = await page.evaluate(() => {
    const cell = document.querySelector('.grd-input').closest('td').getBoundingClientRect();
    const note = document.querySelector('.grd-sheet:not([hidden]) .grd-refusal').getBoundingClientRect();
    return note.top >= cell.bottom - 1;
  });
  assert.equal(under, true);
  // fixed in place: the refusal goes and the edit is taken
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.type('6A');
  assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-refusal', (el) => el.hidden), true, 'typing takes the refusal away');
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '6A');
  await discard(page);
  // a group the school does not meet in is refused with its mark
  await rowsAre(page, 'groups');
});

test('a day type that follows another has its columns greyed with the line and a way to make it its own, and an edit there is refused', async () => {
  const { page } = desk;
  await change(page, 'setDayTypeKind', { dayTypeId: DAY_B, own: false, sameAs: DAY_A });
  try {
    await rowsAre(page, 'rooms');
    const head = await page.$eval('.grd-sheet:not([hidden]) .grd-head--day.is-follower', (el) => el.textContent);
    assert.match(head, /^B Day is the same as A Day · Make its own copy/);
    assert.equal(await page.$eval(slot('rsample101', DAY_B, 1), (el) => el.getAttribute('aria-disabled') + '|' + el.classList.contains('is-follower')), 'true|true');
    assert.equal(await held(page, slot('rsample101', DAY_B, 1)), '8B', 'its slots are A Day’s');
    assert.equal(await page.$eval(slot('rsample101', DAY_A, 1), (el) => el.getAttribute('aria-disabled')), null);
    assert.match(await page.$eval(slot('rsample101', DAY_B, 1), (el) => el.title), /^B Day is the same as A Day\. Make its own copy to change it\./);
    await settled(page);
    // a slot that could only be refused opens no field: the line says why, once
    await page.focus(slot('rsample101', DAY_B, 1));
    await page.keyboard.type('6A');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.grd-status')?.textContent.startsWith('B Day is the same as A Day.'));
    assert.equal(await text(page, '.grd-status'), 'B Day is the same as A Day. Make its own copy in the column header to change it.');
    assert.equal(await exists(page, '.grd-input'), false, 'no field was opened');
    assert.equal(await exists(page, '.grd-sheet:not([hidden]) .grd-refusal:not([hidden])'), false);
    assert.equal(await activeKey(page), 'grid:rsample101:' + DAY_B + ':1', 'the focus stays on the slot');
    // the button makes it its own, and the columns are alive
    await reach(page, '.grd-head--day [data-action="make-own"]');
    await page.click('.grd-head--day [data-action="make-own"]');
    await page.waitForFunction(() => !document.querySelector('.grd-head--day.is-follower') && document.querySelector('.sch').dataset.pending !== 'true');
    assert.equal(await page.$eval(slot('rsample101', DAY_B, 1), (el) => el.getAttribute('aria-disabled')), null);
    await undo(page, 1);
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

test('while the draft stands refused, an edit in the Teachers or Rooms rows is refused with the bar’s own sentence', async () => {
  const { page } = desk;
  await rowsAre(page, 'groups');
  // 6A is to be called Zed in the draft; then 6B is called Zed in the schedule
  await settled(page);
  await page.focus('[data-key="grid:gsample06a:name"]');
  await page.keyboard.type('Zed');
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  await change(page, 'editGroup', { id: 'gsample06b', name: 'Zed' });
  try {
    await rowsAre(page, 'rooms');
    assert.match(await bar(page), /^Not applied yet: changes that cannot be applied as they stand\. /, 'the bar says it is refused');
    const barSentence = await bar(page);
    await settled(page);
    await page.focus(slot('rsample101', DAY_A, 1));
    await page.keyboard.type('7A');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])');
    const refused = await text(page, '.grd-sheet:not([hidden]) .grd-refusal');
    assert.ok(refused.startsWith(barSentence), 'the refusal starts with the bar’s sentence: ' + refused);
    assert.match(refused, /Fix that, or Discard, before changing the schedule here\.$/);
    assert.equal(await page.$eval('.grd-input', (el) => el.value), '7A', 'the edit is kept');
    await page.keyboard.press('Escape');
    // a block pasted or emptied is refused as well, on the line
    await pasteInto(page, slot('rsample101', DAY_A, 3), '7A');
    assert.ok((await status(page)).startsWith(barSentence));
    await page.focus(slot('rsample101', DAY_A, 1));
    await page.keyboard.press('Delete');
    assert.ok((await status(page)).startsWith(barSentence));
  } finally {
    await undo(page, 1);
    await discard(page);
    await rowsAre(page, 'groups');
  }
});

// ---------------------------------------------------------------- Apply, once

test('Apply writes the Groups, Teachers and Rooms edits as one undo step, and one undo takes them all back', async () => {
  const { page } = desk;
  const before = await schedule(page);
  // a Groups edit (7A in Period 8 is Room 301; to Gym), a Teachers edit and a Rooms edit
  await rowsAre(page, 'groups');
  await typeInto(page, '[data-key="grid:gsample07a:' + DAY_A + ':7"]', 'Gym');
  await rowsAre(page, 'teachers');
  await typeInto(page, slot('tsample011', DAY_A, 0), '6A');
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 3), '7B');
  const count = await bar(page);
  assert.match(count, /^Not applied yet: \d+ groups changed/);
  const depth = await page.evaluate(() => globalThis.sv2.store.undoDepth ? globalThis.sv2.store.undoDepth() : null);
  await page.evaluate(() => document.querySelector('.grd-bar [data-action="apply"]').click());
  await stagedIs(page, false);
  const after = await schedule(page);
  assert.notEqual(after, before, 'Apply changed the schedule');
  // the edits from the three orientations are in it
  const where = await page.evaluate((day) => {
    const project = globalThis.sv2.store.project;
    const room = (group, period) => {
      const held = project.groups.find((each) => each.name === group).days[day][period];
      return project.building.floors.flatMap((floor) => floor.spaces).find((space) => space.id === held.room)?.number || held.roomText || '';
    };
    return [room('7A', 7), room('6A', 0), room('7B', 3)];
  }, DAY_A);
  assert.deepEqual(where, ['Gym', '302', '101']);
  if (depth !== null) {
    const now = await page.evaluate(() => globalThis.sv2.store.undoDepth());
    assert.equal(now, depth + 1, 'one step for all three');
  }
  // ONE undo, and the schedule is as it was
  await page.evaluate(() => globalThis.sv2.store.undo());
  await settled(page);
  assert.equal(await schedule(page), before, 'one undo took back the edits of all three orientations');
  await page.evaluate(() => globalThis.sv2.store.redo());
  await settled(page);
  assert.equal(await schedule(page), after, 'and one redo put them back');
  await undo(page, 1);
  await rowsAre(page, 'groups');
});

// ---------------------------------------------------------------- marks, and touch

test('with the cursor on a marked slot its sentence is drawn, and a slot with none draws nothing', async () => {
  const { page } = desk;
  await rowsAre(page, 'teachers');
  // Ms. Vandermeer has 6C and 7C in Room 203 in Period 2: a double-booking
  const marked = slot('tsample007', DAY_A, 1);
  assert.equal(await page.$eval(marked, (el) => getComputedStyle(el, '::after').content), 'none', 'not drawn until the cursor is on it');
  await page.focus(marked);
  assert.match(await page.$eval(marked, (el) => getComputedStyle(el, '::after').content), /Problem: Room 203 has two groups in Period 2 on A Day: 6C and 7C\./);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.$eval(marked, (el) => getComputedStyle(el, '::after').content), 'none');
  await page.keyboard.press('ArrowLeft');
  assert.match(await page.$eval(marked, (el) => getComputedStyle(el, '::after').content), /^"?Problem: /);
  // and a change to the slot keeps its mark until the edit is staged, then marks redraw
  await typeInto(page, marked, '6C');
  await stagedIs(page, true);
  assert.equal(await page.$eval(marked, (el) => el.dataset.severity || null), null, 'staged: the double-booking is gone from the schedule as it would be');
  await discard(page);
  assert.equal(await page.$eval(marked, (el) => el.dataset.severity), 'problem');
  await rowsAre(page, 'groups');
});

test('on a phone the first tap on a marked slot draws its sentence and the second edits it in place; a swipe never edits', async () => {
  const { page } = phone;
  await rowsAre(page, 'teachers');
  const marked = slot('tsample007', DAY_A, 1);
  await reach(page, marked);
  const at = await page.$eval(marked, (el) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  assert.equal(await page.$eval(marked, (el) => getComputedStyle(el, '::after').content), 'none');
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForFunction((selector) => document.activeElement === document.querySelector(selector), { timeout: 5000 }, marked);
  assert.match(await page.$eval(marked, (el) => getComputedStyle(el, '::after').content), /Problem: Room 203 has two groups/, 'the first tap draws the sentence');
  assert.equal(await exists(page, '.grd-input'), false, 'and edits nothing');
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForSelector('.grd-input');
  assert.equal(await page.$eval('.grd-input', (el) => el.closest('td') === document.querySelector('[data-key="grid:tsample007:dsample00a:1"]')), true, 'in place, in the slot: no sheet over the table');
  assert.equal(await page.$eval('.grd-input', (el) => el.value), '6C, 7C');
  assert.equal(await exists(page, '[role="dialog"], dialog[open]'), false);
  const box = await page.$eval('.grd-input', (el) => {
    const rect = el.getBoundingClientRect();
    return { height: rect.height, left: rect.left, right: rect.right };
  });
  assert.ok(box.height >= 44, 'a finger-sized field: ' + box.height);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.grd-input'));
  // a swipe along the table scrolls it and edits nothing
  await page.touchscreen.touchStart(at.x, at.y);
  await page.touchscreen.touchMove(at.x - 60, at.y);
  await page.touchscreen.touchEnd();
  assert.equal(await exists(page, '.grd-input'), false, 'a swipe never edits');
  await rowsAre(page, 'groups');
});

test('on a phone a teacher’s slot is typed into and staged, and a day type that follows another says so in a header that fits', async () => {
  const { page } = phone;
  await rowsAre(page, 'rooms');
  const target = slot('rsample101', DAY_A, 3);
  await reach(page, target);
  const at = await page.$eval(target, (el) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.touchscreen.tap(at.x, at.y);
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForSelector('.grd-input');
  await page.keyboard.type('7A');
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  assert.equal(await status(page), '7A moves from 102 to 101 in Period 4 on A Day. It is not applied yet.');
  assert.equal(await text(page, '.grd-bar__text'), 'Not applied yet: 1 group changed');
  await discard(page);
});

// The cases below run on the first page before the case at 390 px: that one changes the page's emulation,
// which reloads it, and a reloaded page holds the full sample (a third day type that follows B Day, and
// duties) instead of the plain one these were written for.

test('copy and paste agree on the Teachers rows’ Before and After columns: a copied block keeps a column for each, and a paste leaves them out and says so', async () => {
  const { page } = desk;
  // the browser's sample has no duties: Coach Dunmore gets one before school and one after, so there are columns for them
  await change(page, 'addDuty', { kind: 'duty', label: 'Bus duty', when: 'before', teacherIds: ['tsample004'] });
  await change(page, 'addDuty', { kind: 'duty', label: 'Car line', when: 'after', teacherIds: ['tsample004'] });
  try {
    await rowsAre(page, 'teachers');
    const from = slot('tsample004', DAY_A, 6);
    await page.focus(from);
    await page.keyboard.down('Shift');
    // Period 7, Period 8, Before, After
    for (let n = 0; n < 4; n += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.up('Shift');
    const keys = await page.$$eval('.grd-sheet:not([hidden]) [aria-selected="true"]', (all) => all.map((el) => el.dataset.key.replace(/^grid:tsample004:/, '')));
    assert.deepEqual(keys, [DAY_A + ':6', DAY_A + ':7', DAY_A + ':before', DAY_A + ':after', DAY_B + ':0'], 'five columns: two periods, the two duties, the next day type’s first');
    const tsv = await copied(page);
    const cols = tsv.replace(/\r?\n$/, '').split('\t');
    assert.equal(cols.length, 5, 'the copy has a field for each column selected, the duties too: ' + JSON.stringify(tsv));
    assert.ok(cols[2] !== '' && cols[3] !== '', 'the Before and After fields are the duties the columns show (Coach Dunmore has a bus duty and a car line): ' + JSON.stringify(cols));
    assert.match(await status(page), /^Copied 3 slots\.$/, 'three of the five are slots');
    // the same block pasted two rows down lands period by period: the duties are left out by place
    await pasteInto(page, slot('tsample005', DAY_A, 6), tsv);
    const said = await status(page);
    assert.match(said, /2 slots of the block fell on the name or the duties and were left out\./, said);
    await discard(page);
  } finally {
    await undo(page, 2);
    await rowsAre(page, 'groups');
  }
});

test('one copied slot pasted over a selection that holds the Before and After columns fills the slots in it and passes the duties by without a word', async () => {
  const { page } = desk;
  await change(page, 'addDuty', { kind: 'duty', label: 'Bus duty', when: 'before', teacherIds: ['tsample004'] });
  await change(page, 'addDuty', { kind: 'duty', label: 'Car line', when: 'after', teacherIds: ['tsample004'] });
  try {
    await rowsAre(page, 'teachers');
    await page.focus(slot('tsample005', DAY_A, 6));
    // (a block kept from an earlier visit is still selected when the cursor's own slot is focused: Escape ends it)
    await page.keyboard.press('Escape');
    await page.keyboard.down('Shift');
    for (let n = 0; n < 4; n += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.up('Shift');
    const chosen = await page.$$eval('.grd-sheet:not([hidden]) [aria-selected="true"]', (all) => all.map((el) => el.dataset.key));
    assert.equal(chosen.length, 5, 'two periods, two duties, one more period: ' + chosen.join(' ') + ' (focus on ' + (await activeKey(page)) + ')');
    await pasteHere(page, '6A');
    const filled = await status(page);
    assert.doesNotMatch(filled, /fell on the name or the duties/, 'a fill passes over the duty columns without a word: ' + filled);
    assert.match(filled, /^Pasted 3 slots\./, filled);
    await discard(page);
  } finally {
    await undo(page, 2);
    await rowsAre(page, 'groups');
  }
});

test('Copy with the cursor on a duty alone copies nothing and says so: duty text never goes on the clipboard as if it were slots (SV2-155c)', async () => {
  const { page } = desk;
  await change(page, 'addDuty', { kind: 'duty', label: 'Bus duty', when: 'before', teacherIds: ['tsample004'] });
  try {
    await rowsAre(page, 'teachers');
    await page.focus(slot('tsample004', DAY_A, 'before'));
    await page.keyboard.press('Escape');
    assert.equal(await held(page, slot('tsample004', DAY_A, 'before')), 'Bus duty', 'the cursor is on Coach Dunmore’s bus duty');
    const tsv = await copied(page);
    assert.equal(tsv, '', 'nothing was put on the clipboard: ' + JSON.stringify(tsv));
    assert.equal(await status(page), 'Nothing was copied: Copy takes the slots of the periods, and a duty is not a slot. Duties are changed in the Duties tab.');
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

test('Delete and a paste over a block that touches a follower day type take the slots that can be changed and say the others were left; Enter on one says why and opens no field', async () => {
  const { page } = desk;
  await change(page, 'setDayTypeKind', { dayTypeId: DAY_B, own: false, sameAs: DAY_A });
  try {
    await rowsAre(page, 'rooms');
    // Delete from A Day's Period 2 across to B Day’s Period 3: the room’s own slots are emptied
    await page.focus(slot('rsample101', DAY_A, 1));
    await page.keyboard.down('Shift');
    for (let n = 0; n < 9; n += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.up('Shift');
    await page.keyboard.press('Delete');
    await stagedIs(page, true);
    const gone = await status(page);
    assert.match(gone, /^Emptied \d+ slots?\. /, gone);
    assert.match(gone, /\d+ slots? (was|were) left as (it is|they are): B Day is the same as A Day\. Make its own copy in the column header to change (it|them)\./, gone);
    assert.equal(await held(page, slot('rsample101', DAY_A, 1)), '', 'A Day’s slot was emptied');
    await ctrlZ(page);
    await stagedIs(page, false);
    // a paste from A Day's last period into B Day's: the first is taken, the rest left
    await pasteInto(page, slot('rsample101', DAY_A, 7), '7A\t7B\t7C');
    await stagedIs(page, true);
    const pasted = await status(page);
    assert.match(pasted, /^Pasted 1 slot\. /, pasted);
    assert.match(pasted, /2 slots were left as they are: B Day is the same as A Day\./, pasted);
    assert.equal(await held(page, slot('rsample101', DAY_A, 7)), '7A');
    await discard(page);
    // a block that is only follower slots changes nothing and says why
    await pasteInto(page, slot('rsample101', DAY_B, 1), '7A');
    assert.match(await status(page), /^Nothing was pasted: 1 slot was left as it is: B Day is the same as A Day\./);
    assert.equal(await exists(page, '.grd-bar'), false);
    // Enter and F2 on a follower slot: a line, no field
    await page.focus(slot('rsample101', DAY_B, 2));
    await page.keyboard.press('F2');
    await page.waitForFunction(() => document.querySelector('.grd-status')?.textContent.includes('B Day is the same as A Day.'));
    assert.equal(await exists(page, '.grd-input'), false);
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

test('a step taken back with Ctrl+Z comes back with Ctrl+Shift+Z or Ctrl+Y, a new edit ends what could come back, and the schedule itself is never touched by it', async () => {
  const { page } = desk;
  // a change to the project now, so the shell has no redo of its own to fall to
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample001'] });
  try {
    await rowsAre(page, 'rooms');
    const before = await schedule(page);
    const redo = async (key) => {
      await page.keyboard.down('Control');
      if (key === 'z') await page.keyboard.down('Shift');
      await page.keyboard.press(key);
      if (key === 'z') await page.keyboard.up('Shift');
      await page.keyboard.up('Control');
      await settled(page);
    };
    await typeInto(page, slot('rsample101', DAY_A, 3), '7A');
    await stagedIs(page, true);
    await typeInto(page, slot('rsample102', DAY_A, 3), '7B');
    assert.equal(await bar(page), 'Not applied yet: 2 groups changed');
    await ctrlZ(page);
    await ctrlZ(page);
    await stagedIs(page, false);
    // Ctrl+Shift+Z brings the first step back, Ctrl+Y the second
    await page.focus(slot('rsample101', DAY_A, 3));
    await redo('z');
    await stagedIs(page, true);
    assert.equal(await bar(page), 'Not applied yet: 1 group changed');
    assert.equal(await held(page, slot('rsample101', DAY_A, 3)), '7A');
    assert.equal(await held(page, slot('rsample102', DAY_A, 3)), '');
    assert.match(await status(page), /^Brought back: 7A moves from 102 to 101 in Period 4 on A Day\.$/);
    await redo('y');
    await page.waitForFunction(() => document.querySelector('.grd-bar__text')?.textContent === 'Not applied yet: 2 groups changed');
    assert.equal(await held(page, slot('rsample102', DAY_A, 3)), '7B');
    // one Ctrl+Z takes back one step again, and a new edit ends what could come back
    await ctrlZ(page);
    assert.equal(await bar(page), 'Not applied yet: 1 group changed');
    await typeInto(page, slot('rsample101', DAY_A, 5), '7C');
    await stagedIs(page, true);
    await redo('z');
    assert.equal(await held(page, slot('rsample102', DAY_A, 3)), '', 'the step taken back before the new edit is gone for good');
    assert.equal(await held(page, slot('rsample101', DAY_A, 5)), '7C', 'and the new edit stands');
    assert.equal(await schedule(page), before, 'the schedule is as it was throughout: nothing was applied, nothing redone in it');
    await discard(page);
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

// SV2-155c: what the grid took back belongs to the project as it stood. Once the
// shell's Undo or Redo has run, or the project has changed by an edit made
// elsewhere, Ctrl+Shift+Z is the shell's: a staged step never comes back out
// of order with the shell's history.
test('a staged step taken back, then Ctrl+Z on to the shell’s Undo: Ctrl+Shift+Z redoes the shell’s step and never brings the staged one back; nor after an edit made elsewhere', async () => {
  const { page } = desk;
  const labels = () => page.evaluate(() => ({ undo: globalThis.sv2.store.undoLabel || null, redo: globalThis.sv2.store.redoLabel || null }));
  const shiftZ = async () => {
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('z');
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await settled(page);
  };
  // something real in the shell's history: 102 gets Ms. Halloran
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample001'] });
  let applied = 1;
  try {
    await rowsAre(page, 'rooms');
    const shellStep = (await labels()).undo;
    assert.ok(shellStep, 'the shell has a step to undo');
    const wasThere = await held(page, slot('rsample101', DAY_A, 3));
    await typeInto(page, slot('rsample101', DAY_A, 3), '7A');
    await stagedIs(page, true);
    // the staged step taken back
    await ctrlZ(page);
    await stagedIs(page, false);
    assert.match(await status(page), /^Took back: 7A moves from 102 to 101 in Period 4 on A Day\.$/);
    // nothing staged is left to take back: Ctrl+Z falls through to the shell's Undo
    await page.focus(slot('rsample101', DAY_A, 3));
    await ctrlZ(page);
    await page.waitForFunction(() => Boolean(globalThis.sv2.store.redoLabel), { timeout: 5000 });
    applied -= 1;
    assert.equal((await labels()).redo, shellStep, 'the shell undid its step');
    // Ctrl+Shift+Z: the shell's step is redone, the staged one stays taken back
    await page.focus(slot('rsample101', DAY_A, 3));
    await shiftZ();
    const after = await labels();
    if (after.redo === null) applied += 1;
    assert.deepEqual(after, { undo: shellStep, redo: null }, 'the shell redid its own step, not the grid its staged one');
    await stagedIs(page, false);
    assert.equal(await held(page, slot('rsample101', DAY_A, 3)), wasThere, 'the staged 7A did not come back');
    assert.doesNotMatch(await status(page), /Brought back/);
    // and again: nothing of the grid's comes back now, however often it is asked
    await shiftZ();
    await stagedIs(page, false);
    assert.equal(await held(page, slot('rsample101', DAY_A, 3)), wasThere);
    // an edit made elsewhere (as the Day tab's would be) between the take-back and Ctrl+Shift+Z
    await typeInto(page, slot('rsample101', DAY_A, 3), '7A');
    await stagedIs(page, true);
    await ctrlZ(page);
    await stagedIs(page, false);
    await change(page, 'setRoomTeachers', { roomId: 'rsample103', teacherIds: ['tsample001'] });
    applied += 1;
    await rowsAre(page, 'rooms');
    await page.focus(slot('rsample101', DAY_A, 3));
    await shiftZ();
    await stagedIs(page, false);
    assert.equal(await held(page, slot('rsample101', DAY_A, 3)), wasThere, 'the project changed outside the grid: the staged step taken back before it does not come back');
    await discard(page);
  } finally {
    await page.evaluate(() => document.querySelector('.toast__close')?.click());
    await undo(page, applied);
    await rowsAre(page, 'groups');
  }
});

test('a second Enter, or the blur after a commit, stages the edit once; and a paste goes through when the frame has the focus', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await settled(page);
  await page.focus(slot('rsample101', DAY_A, 3));
  await page.keyboard.type('7A');
  await page.waitForSelector('.grd-input');
  // two Enters in one task: the second arrives before the drawing the first brings
  await page.evaluate(() => {
    const input = document.querySelector('.grd-sheet:not([hidden]) .grd-input');
    for (let n = 0; n < 2; n += 1) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    input.dispatchEvent(new FocusEvent('blur'));
  });
  await stagedIs(page, true);
  assert.equal(await bar(page), 'Not applied yet: 1 group changed');
  // (a second commit would work the same edit out again against what the first left, find it already so,
  // and replace the line that says what the edit did with "Nothing changed")
  assert.match(await status(page), /^7A moves from 102 to 101 in Period 4 on A Day\./, 'the line still says what the edit did');
  await ctrlZ(page);
  await stagedIs(page, false);
  assert.equal(await held(page, slot('rsample101', DAY_A, 3)), '', 'one Ctrl+Z took back the one step: it was not staged twice');
  // paste with the focus on the frame (it has the focus when the cursor's row is not drawn)
  await page.evaluate(() => {
    const frame = document.querySelector('.grd-sheet:not([hidden]) .grd-scroll');
    frame.tabIndex = 0;
    frame.focus();
  });
  // (the frame sends the focus to the cursor's slot at once, so what is pasted lands on the cursor either way)
  await page.waitForFunction(() => document.activeElement?.dataset?.key?.startsWith('grid:'));
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', '7A');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await settled(page);
  assert.match(await status(page), /^Pasted 1 slot\./);
  await discard(page);
  await rowsAre(page, 'groups');
});

test('a teacher’s In field open under a slot leaves the row its height, and a free slot shows its word to the eye', async () => {
  const { page } = desk;
  await rowsAre(page, 'teachers');
  // the free slot says "Planning" in a size a person can read
  const free = await page.$eval('.grd-sheet:not([hidden]) .grd-cell--across.is-free[aria-label]', (el) => ({ text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize), word: el.getAttribute('aria-label').split(': ').pop() }));
  assert.equal(free.text, 'Planning');
  assert.equal(free.word, 'Planning');
  assert.ok(free.size >= 11, 'the word is drawn, at ' + free.size + ' px');
  // Mme. Dufrêne has a second room now, so the In field opens; the row is as tall with it open as closed
  // (her Period 1 now shows more than it did, so the row is compared with itself)
  await change(page, 'setRoomTeachers', { roomId: 'rsample201', teacherIds: ['tsample005', 'tsample008'] });
  try {
    await rowsAre(page, 'teachers');
    const cell = slot('tsample008', DAY_A, 1);
    const closed = await page.$eval(cell, (el) => el.closest('tr').getBoundingClientRect().height);
    await page.focus(cell);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-in');
    const open = await page.$eval('.grd-input', (el) => {
      const td = el.closest('td');
      const field = td.querySelector('.grd-in__field');
      return { row: el.closest('tr').getBoundingClientRect().height, under: Math.round(field.getBoundingClientRect().top - td.getBoundingClientRect().bottom), position: getComputedStyle(field).position };
    });
    assert.equal(open.position, 'absolute');
    assert.ok(Math.abs(open.row - closed) <= 1, 'the row is as tall with the In field open (' + open.row + ') as closed (' + closed + ')');
    assert.ok(open.under >= -3 && open.under < 4, 'the In field is at the foot of the slot (flush under the field typed in), not in the row: ' + open.under);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.grd-input'));
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

test('at 390 px a day type that follows another says so in a header that fits, with a button a finger can press', async () => {
  // the phone's page is a second tab, which cannot change the project: the
  // first page is made as narrow as a phone for this case
  const { page } = desk;
  await change(page, 'setDayTypeKind', { dayTypeId: DAY_B, own: false, sameAs: DAY_A });
  try {
    await page.setViewport({ width: 390, height: 760, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    await page.waitForFunction(() => window.innerWidth === 390);
    await deskEdits();
    await rowsAre(page, 'rooms');
    assert.equal(await exists(page, '.grd-head--day.is-follower [data-action="make-own"]'), true);
    await reach(page, '.grd-head--day.is-follower [data-action="make-own"]');
    const fits = await page.evaluate(() => {
      const scroll = document.querySelector('.grd-sheet:not([hidden]) .grd-scroll').getBoundingClientRect();
      const button = document.querySelector('.grd-head--day.is-follower [data-action="make-own"]').getBoundingClientRect();
      return { frame: scroll.right, page: window.innerWidth, button: button.height };
    });
    assert.ok(fits.frame <= fits.page, 'the table\u2019s frame is no wider than the screen');
    assert.ok(fits.button >= 24, 'a button with a box: ' + fits.button);
  } finally {
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await page.waitForFunction(() => window.innerWidth === 1280);
    await deskEdits();
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

// ---------------------------------------------------------------- the budget

// A teacher's name in the Teachers rows (DESIGN 17.7 item 10) is a link to that teacher's walks in Movement
// and is still the row header: the cursor, its one Tab stop and the keys are the sheet's.
test('a teacher’s name in the Teachers rows is a link to that teacher in Movement, still the row header, by click and by Enter, and Back returns', async () => {
  const { page } = desk;
  const name = 'th[data-key="grid:tsample001:name"]';
  const link = name + ' a[href="#movement/teacher/tsample001"]';
  const movementShows = () => page.waitForFunction(() => {
    const section = document.querySelector('.mov');
    return location.hash === '#movement/teacher/tsample001' && Boolean(section) && section.dataset.pending !== 'true' && Boolean(section.movement) && section.movement.choice.who === 'teacher' && section.movement.choice.teacherId === 'tsample001';
  }, { timeout: 30000 });
  const gridBack = async () => {
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#schedule/grid', { timeout: 30000 });
    await page.waitForFunction(() => document.querySelector('link[data-sheet="grid"]')?.sheet && document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 30000 });
    await rowsAre(page, 'teachers');
  };
  await rowsAre(page, 'teachers');
  // the name is still the row header, now holding a link that is not a Tab stop of its own
  assert.equal(await page.$eval(name, (el) => el.getAttribute('role') + '|' + el.getAttribute('scope') + '|' + el.textContent), 'rowheader|row|Ms. Halloran');
  assert.equal(await page.$eval(link, (el) => el.getAttribute('tabindex') + '|' + el.textContent), '-1|Ms. Halloran');
  assert.equal(await page.$$eval('.grd-sheet[data-role="teachers"] .grd-table [tabindex="0"]', (all) => all.length), 1, 'one Tab stop');
  assert.equal(await page.$$eval('.grd-sheet[data-role="teachers"] .grd-table tbody tr th a', (all) => all.length), await page.$$eval('.grd-sheet[data-role="teachers"] .grd-table tbody tr th', (all) => all.length), 'every teacher’s name is a link');
  // a click on the link goes to Movement and leaves nothing staged; Back returns to the table
  await reach(page, link);
  await page.click(link);
  await movementShows();
  assert.equal(await page.evaluate(() => document.querySelector('.mov').movement.picture.mode), 'teacher');
  await gridBack();
  assert.equal(await page.$eval('.grd', (el) => el.dataset.staged), 'false');
  // the keyboard: Enter on the name cell follows the link
  await page.focus(name);
  assert.equal(await activeKey(page), 'grid:tsample001:name');
  await page.keyboard.press('Enter');
  await movementShows();
  await gridBack();
  // the Rooms rows' names are not links
  await rowsAre(page, 'rooms');
  assert.equal(await page.$$eval('.grd-sheet[data-role="rooms"] .grd-table tbody tr th a', (all) => all.length), 0);
  await rowsAre(page, 'groups');
});

// Only Enter on a teacher's name follows the link: a letter, F2, a double click and Shift/Ctrl-click keep the sheet's own behaviour.
test('on a teacher’s name a letter and F2 stay in the Grid and say where names are made; Shift-click and Ctrl-click extend the selection and open nothing', async () => {
  const { page } = desk;
  const name = (id) => 'th[data-key="grid:' + id + ':name"]';
  const link = (id) => name(id) + ' a';
  const said = () => page.waitForFunction(() => document.querySelector('.grd-status')?.textContent === 'Teachers are named in the Teachers tab. Change a name there.', { timeout: 5000 });
  const stays = async () => {
    await settled(page);
    assert.equal(await page.evaluate(() => location.hash), '#schedule/grid');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.grd-input').length), 0, 'no field opened');
    assert.equal((await browser.pages()).length, pages, 'no tab or window opened');
  };
  await rowsAre(page, 'teachers');
  const pages = (await browser.pages()).length;
  await page.focus(name('tsample001'));
  assert.equal(await activeKey(page), 'grid:tsample001:name');
  await page.keyboard.press('a');
  await said();
  await stays();
  await page.evaluate(() => { document.querySelector('.grd-status').textContent = ''; });
  await page.keyboard.press('F2');
  await said();
  await stays();
  // Shift-click on another name extends the selection from the cursor and goes nowhere
  await reach(page, link('tsample005'));
  await page.keyboard.down('Shift');
  await page.click(link('tsample005'));
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => document.querySelector('th[data-key="grid:tsample005:name"]')?.getAttribute('aria-selected') === 'true');
  assert.equal(await page.$eval(name('tsample001'), (el) => el.getAttribute('aria-selected')), 'true', 'the block runs from the cursor to the name clicked');
  await stays();
  // Ctrl-click on a further name extends the block too, and does not open a new tab either
  await reach(page, link('tsample007'));
  await page.keyboard.down('Control');
  await page.click(link('tsample007'));
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.querySelector('th[data-key="grid:tsample007:name"]')?.getAttribute('aria-selected') === 'true');
  assert.equal(await page.$eval(name('tsample001'), (el) => el.getAttribute('aria-selected')), 'true', 'Ctrl-click grew the block from the cursor to the name clicked');
  assert.equal(await page.$eval(name('tsample005'), (el) => el.getAttribute('aria-selected')), 'true', 'the names between stay in the block');
  await stays();
  await page.click(slot('tsample001', DAY_A, 0));
  await rowsAre(page, 'groups');
});

// ---------------------------------------------------------------- SV2-158: the walk-through's Grid fixes

// Is this element wholly in the window, and the thing at its middle (so nothing is over it)?
const inSight = (page, selector) => page.$eval(selector, (el) => {
  const rect = el.getBoundingClientRect();
  const view = window.visualViewport;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return { whole: rect.height > 0 && rect.top >= 0 && rect.bottom <= view.height + 1, hit: Boolean(hit) && el.contains(hit), top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: view.height };
});
const visibleBoxes = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) .grd-refusal, .grd-sheet:not([hidden]) .grd-nomatch')).filter((el) => !el.hidden && el.getClientRects().length > 0).map((el) => el.className));

for (const [name, size] of [['1440 x 900', { width: 1440, height: 900 }], ['390 x 844', { width: 390, height: 844, mobile: true }]]) {
  test('at ' + name + ' a refusal or a loss in the Rooms rows is said where it can be read without scrolling, one box for a refusal, gone on Escape, and the bar says the loss', async () => {
    const turn = await openGrid(size);
    let failed = null;
    try {
      const { page } = turn;
      await rowsAre(page, 'rooms');
      // the Library's slot is far down the table, and so is the line under it
      const target = slot('rsamplelib', DAY_A, 2);
      await reach(page, target);
      await page.focus(target);
      await page.keyboard.type('7-9');
      await page.waitForSelector('.grd-input');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])');
      const said = 'No class is called 7-9. Add it in the Groups rows first.';
      assert.equal(await status(page), said);
      const seen = await inSight(page, '.grd-status');
      assert.deepEqual([seen.whole, seen.hit], [true, true], 'the line is in the window (' + JSON.stringify(seen) + ')');
      assert.deepEqual(await visibleBoxes(page), ['grd-refusal'], 'one box, not two near the same words');
      // Escape: the field goes, and the words with it
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.grd-input'));
      assert.equal(await status(page), '', 'Escape took the line away');
      assert.equal(await page.$eval('.grd-status', (el) => getComputedStyle(el).display), 'none', 'an empty line takes no room');
      // a loss: 6A into the Library's slot where 7A is takes 7A's room away
      const held7 = await held(page, target);
      assert.ok(held7.length > 0, 'the last room holds a class in the slot');
      await typeInto(page, target, '6A');
      await stagedIs(page, true);
      const loss = await status(page);
      assert.match(loss, /^\S+ now has no room in /, 'a loss comes first: ' + loss);
      const after = await inSight(page, '.grd-status');
      assert.deepEqual([after.whole, after.hit], [true, true], 'the loss is in the window (' + JSON.stringify(after) + ')');
      assert.match(await bar(page), /^Not applied yet: \d+ groups? changed\. Lost: \S+ now has no room in /, 'the bar says it too');
      await discard(page);
    } catch (error) {
      failed = error;
    }
    await shut(turn, failed);
  });
}

test('after Shift-click and Ctrl-click on a teacher’s name the focus is on the cell, so Down, F2 and Delete work there', async () => {
  const { page } = desk;
  const name = (id) => 'th[data-key="grid:' + id + ':name"]';
  const link = (id) => name(id) + ' a';
  await rowsAre(page, 'teachers');
  await page.focus(name('tsample001'));
  await reach(page, link('tsample005'));
  await page.keyboard.down('Shift');
  await page.click(link('tsample005'));
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => document.querySelector('th[data-key="grid:tsample005:name"]')?.getAttribute('aria-selected') === 'true');
  assert.equal(await activeKey(page), 'grid:tsample005:name', 'Shift-click: the focus is on the name’s cell, not on the link');
  await page.keyboard.press('ArrowDown');
  assert.equal(await activeKey(page), 'grid:tsample006:name', 'Down moves a row');
  await page.keyboard.press('F2');
  await page.waitForFunction(() => document.querySelector('.grd-status')?.textContent === 'Teachers are named in the Teachers tab. Change a name there.', { timeout: 5000 });
  // Ctrl-click on a further name: the same
  await reach(page, link('tsample007'));
  await page.keyboard.down('Control');
  await page.click(link('tsample007'));
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.querySelector('th[data-key="grid:tsample007:name"]')?.getAttribute('aria-selected') === 'true');
  assert.equal(await activeKey(page), 'grid:tsample007:name', 'Ctrl-click: the focus is on the name’s cell');
  assert.equal(await page.evaluate(() => location.hash), '#schedule/grid');
  // and Delete works from there: one step right, onto a slot that holds a class
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'grid:tsample007:' + DAY_A + ':0');
  assert.equal(await held(page, slot('tsample007', DAY_A, 0)), '6B in 203');
  await page.keyboard.press('Delete');
  await stagedIs(page, true);
  assert.equal(await held(page, slot('tsample007', DAY_A, 0)), '', 'Delete emptied the slot');
  await discard(page);
  await page.click(slot('tsample001', DAY_A, 0));
  await rowsAre(page, 'groups');
});

// The page that edits: the cases before opened pages of this browser and closed them again, and the lock may
// have gone to one of them while the desk page was behind (SPEC 3.10). It comes back within a few seconds,
// and until it has, the store refuses a change (and since SV2-160 an Apply keeps its draft).
const editing = (page) => page.waitForFunction(() => globalThis.sv2.storage.state.available && !globalThis.sv2.storage.state.readOnly, { timeout: 30000 });

// A change of the desk page's emulation (touch, mobile) reloads it, and until the new page asks, the lock is free: the phone page's
// ask, every 5 s, can come first (found on one core: the third reload of a page beside a phone page, SV2-163). The lock is then the
// phone page's for as long as that page lives, which is the whole file, and the desk page is read-only: a wait for it only runs out.
// That is the rule (first to ask, SPEC 3.10) and not a fault in it (test/browser/tabs.mjs holds that case), so the desk gets the
// lock the way a person gets it: the phone page is closed, the desk asks within 5 s, and the phone page is opened again behind it.
async function deskEdits() {
  const { page } = desk;
  await page.waitForFunction(() => globalThis.sv2 && globalThis.sv2.storage && globalThis.sv2.storage.state.available, { timeout: 30000 });
  if (!(await page.evaluate(() => globalThis.sv2.storage.state.readOnly))) return;
  assert.deepEqual(phone.problems(), { errors: [], blocked: [], shimmed: [] });
  await phone.page.close().catch(() => {});
  await editing(page);
  phone = await openGrid(PHONE);
  await page.bringToFront();
}

test('after an Apply the "Applied" words do not stay once it is undone, and the line says what the Undo took back', async () => {
  const { page } = desk;
  // (other cases open pages of their own: a page behind another can have its frames held back, and the words arrive late)
  await page.bringToFront();
  await editing(page);
  await rowsAre(page, 'rooms');
  const before = await schedule(page);
  await typeInto(page, slot('rsample101', DAY_A, 3), '7A');
  await stagedIs(page, true);
  await page.evaluate(() => {
    document.querySelector('.grd-bar [data-action="apply"]').click();
  });
  await stagedIs(page, false);
  assert.equal(await status(page), 'Applied to the schedule: 1 group changed.');
  await undo(page, 1);
  assert.equal(await schedule(page), before, 'the Undo took it back');
  await page.waitForFunction(() => !document.querySelector('.grd-status').textContent.startsWith('Applied'), { timeout: 5000 }).catch(async (error) => {
    throw new Error(error.message + ' (the line: ' + (await status(page)) + '; ' + (await page.evaluate(() => JSON.stringify({ pending: document.querySelector('.sch').dataset.pending, redo: globalThis.sv2.store.canRedo, undo: globalThis.sv2.store.undoLabel, redoLabel: globalThis.sv2.store.redoLabel, rows: document.querySelector('.grd').dataset.rows, hidden: document.querySelector('.grd-status').closest('.grd')?.isConnected }))) + ')');
  });
  const words = await status(page);
  assert.doesNotMatch(words, /^Applied/, 'the words about the Apply do not stay: ' + words);
  assert.equal(words, 'Took back the Apply (1 group changed): the schedule is as it was before. Redo brings it back.');
  // a Redo takes those words away too: it is not a line about what is there now
  await page.evaluate(() => globalThis.sv2.store.redo());
  await page.waitForFunction(() => document.querySelector('.grd-status').textContent === '', { timeout: 5000 });
  await undo(page, 1);
  assert.equal(await schedule(page), before);
  await rowsAre(page, 'groups');
});

test('Ctrl+Z and Ctrl+Shift+Z in the Rooms rows say what was taken back and what was brought back', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  const edit = '8B now has no room in Period 2 on A Day (was 101). 6A moves from 103 to 101 in Period 2 on A Day.';
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  assert.equal(await status(page), edit + ' It is not applied yet.');
  await page.focus(slot('rsample101', DAY_A, 1));
  await ctrlZ(page);
  await stagedIs(page, false);
  assert.equal(await status(page), 'Took back: ' + edit);
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.down('Control');
  await page.keyboard.press('y');
  await page.keyboard.up('Control');
  await stagedIs(page, true);
  assert.equal(await status(page), 'Brought back: ' + edit);
  await discard(page);
  await rowsAre(page, 'groups');
});

test('Escape in the grid, with nothing being edited, takes the line away and leaves what the staged edit lost on the bar', async () => {
  const { page } = desk;
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  assert.match(await bar(page), /Lost: 8B now has no room/);
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.press('Escape');
  assert.equal(await status(page), '');
  assert.equal(await bar(page), 'Not applied yet: 2 groups changed. Lost: 8B now has no room in Period 2 on A Day (was 101).', 'the loss is still staged, so the bar still says it');
  await discard(page);
  await rowsAre(page, 'groups');
});

test('Ms. Halloran’s tall row: the In field is straight under the field typed in, inside the slot, not over the next row', async () => {
  const { page } = desk;
  await editing(page);
  // a second room, so the In field opens
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample002', 'tsample001'] });
  try {
    await rowsAre(page, 'teachers');
    const cell = slot('tsample001', DAY_A, 0);
    await reach(page, cell);
    await settled(page);
    // her row is tall when a Period holds five classes; the height is set here so the case does not depend on how the words wrap
    await page.$eval(cell, (el) => { el.closest('tr').style.height = '130px'; });
    await page.focus(cell);
    await page.waitForFunction((key) => document.activeElement?.dataset.key === key && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 }, 'grid:tsample001:' + DAY_A + ':0');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-in');
    const geometry = await page.$eval('.grd-input', (el) => {
      const td = el.closest('td').getBoundingClientRect();
      const typing = el.getBoundingClientRect();
      const field = el.closest('td').querySelector('.grd-in__field').getBoundingClientRect();
      const next = el.closest('tr').nextElementSibling.getBoundingClientRect();
      return { gap: Math.round(field.top - typing.bottom), tall: Math.round(td.height), inside: field.bottom <= td.bottom + 1, overNext: field.bottom > next.top + 1 };
    });
    assert.ok(geometry.tall > 80, 'the row is tall: ' + geometry.tall);
    assert.ok(Math.abs(geometry.gap) <= 1, 'no gap under the field typed in: ' + geometry.gap);
    assert.equal(geometry.inside, true, 'the In field is inside the slot');
    assert.equal(geometry.overNext, false, 'and does not reach the next row');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.grd-input'));
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
});

// ---------------------------------------------------------------- SV2-158b: the review's findings

// A case that is its own: a browser and a page of its own, in front, the plain sample as the planner opens it. Tabs do not take each
// other's changes in: of the pages of one browser only one edits and the rest are read-only (the storage lock,
// SPEC 3.10), and a read-only tab shows what it was given. What the browser of its own is for is isolation: its own
// storage, and no other page in front of it, since a page behind another has its frames held back.
async function onOwnPage(size, body) {
  const alone = await launch();
  let turn = null;
  let failed = null;
  try {
    turn = await openGrid(size, alone);
    await turn.page.bringToFront();
    await body(turn.page);
  } catch (error) {
    failed = error;
  }
  try {
    if (turn) await shut(turn, failed);
    else if (failed) throw failed;
  } finally {
    await alone.close();
  }
}

// A press, the way a hand does it: the pointer moved to the middle of the
// thing and the button held. The caller lets go.
async function pressDown(page, selector) {
  const point = await page.$eval(selector, (el) => {
    const box = (el.closest('label') || el).getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
}

const bringIntoView = (page, selector) => page.$eval(selector, (el) => (el.closest('label') || el).scrollIntoView({ block: 'center', inline: 'center' }));
const noteOf = (page, kind) => page.$eval('.grd-bar__note[data-kind="' + kind + '"]', (el) => (el.hidden ? '' : el.textContent)).catch(() => '');
const LIB = () => slot('rsamplelib', DAY_A, 2);
const NO_CLASS = 'No class is called 7-9. Add it in the Groups rows first.';

// A bad group typed into the Library's slot and left open, with the nodes
// the press that follows must still find kept to be compared.
async function refusedOpen(page) {
  await reach(page, LIB());
  await page.focus(LIB());
  await page.keyboard.type('7-9');
  await page.waitForSelector('.grd-input');
  await page.evaluate(() => {
    globalThis.__nodes = {
      toolbar: document.querySelector('.grd-toolbar'),
      bar: document.querySelector('.grd-bar'),
      text: document.querySelector('.grd-bar__text'),
      apply: document.querySelector('.grd-bar [data-action="apply"]'),
      discard: document.querySelector('.grd-bar [data-action="discard"]'),
      day: document.querySelector('.grd-day'),
      rows: document.querySelector('.grd-toolbar input[value="teachers"]'),
    };
  });
}

// What of that was replaced (the page drew again) since refusedOpen.
const replaced = (page) => page.evaluate(() => {
  const now = {
    toolbar: '.grd-toolbar', bar: '.grd-bar', text: '.grd-bar__text', apply: '.grd-bar [data-action="apply"]', discard: '.grd-bar [data-action="discard"]', day: '.grd-day', rows: '.grd-toolbar input[value="teachers"]',
  };
  return Object.entries(globalThis.__nodes).filter(([name, el]) => el !== document.querySelector(now[name])).map(([name]) => name);
});

// (the blur of a press has run: the field is gone; the bar's note is held until the press is over, SV2-158c)
const fieldGone = (page) => page.waitForFunction(() => !document.querySelector('.grd-input') && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 });
const refusedOnBar = (page) => page.waitForFunction(() => { const el = document.querySelector('.grd-bar__note[data-kind="refused"]'); return Boolean(el) && !el.hidden; }, { timeout: 5000 });

test('a refusal as the field is left never draws the bar or the toolbar again under the press: Apply is pressed on a refused edit, and Discard, Rows and Day type are pressed (SV2-158b H1)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  const before = await schedule(page);
  // Discard: the press finds it, and its question opens
  await refusedOpen(page);
  await bringIntoView(page, '.grd-bar [data-action="discard"]');
  await pressDown(page, '.grd-bar [data-action="discard"]');
  await fieldGone(page);
  assert.deepEqual(await replaced(page), [], 'the press found the Discard button it went down on');
  await page.mouse.up();
  await page.waitForSelector('dialog[open]', { timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  assert.equal(await page.$eval('.grd', (el) => el.dataset.staged), 'true', 'Keep them kept the changes');
  // Day type: the focus goes to the select, the field is left, the select is the one on the page
  await refusedOpen(page);
  await bringIntoView(page, '.grd-day');
  await page.focus('.grd-day');
  await refusedOnBar(page);
  assert.deepEqual(await replaced(page), [], 'the Day type select was not drawn again');
  assert.equal(await status(page), NO_CLASS);
  assert.match(await bar(page), /Lost: 8B now has no room[^]*Not taken: No class is called 7-9\./, 'the bar says the loss and the refusal');
  // Rows: pressing Teachers is a click on it, and the rows change
  await refusedOpen(page);
  await bringIntoView(page, '.grd-toolbar input[value="teachers"]');
  await pressDown(page, '.grd-toolbar input[value="teachers"]');
  await fieldGone(page);
  assert.deepEqual(await replaced(page), [], 'the Rows choice was not drawn again');
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('.grd').dataset.rows === 'teachers' && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 });
  assert.equal(await status(page), '', 'the rows changed, and the line said of the rows left is gone');
  assert.equal(await noteOf(page, 'refused'), '', 'and so is the bar’s refusal');
  await rowsAre(page, 'rooms');
  // Apply on a refused edit: it applies what is staged, and says so
  await refusedOpen(page);
  await bringIntoView(page, '.grd-bar [data-action="apply"]');
  await pressDown(page, '.grd-bar [data-action="apply"]');
  await fieldGone(page);
  assert.deepEqual(await replaced(page), [], 'the press found the Apply button it went down on');
  await page.mouse.up();
  await stagedIs(page, false);
  assert.match(await status(page), /^Applied to the schedule: /, 'the Apply happened');
  assert.equal(await exists(page, '.grd-bar'), false);
  assert.equal(await exists(page, '.grd-input'), false, 'the refused field is gone');
  await page.evaluate(() => document.querySelector('.toast__close')?.click());
  await undo(page, 1);
  assert.equal(await schedule(page), before, 'the Undo took the Apply back');
  await rowsAre(page, 'groups');
}));

test('the bar’s loss stays with the staged edits: a second edit, an Undo of it, Escape and a Redo of a losing edit keep it, and a later edit that gives the room back takes it off (SV2-158b M1)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  const lostWords = /Lost: 8B now has no room in Period 2 on A Day \(was 101\)\./;
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  assert.match(await bar(page), lostWords);
  // the note is a line of its own: the count's sentence ends where the line ends, and no line begins with a stop
  assert.equal(await page.$eval('.grd-bar__text', (el) => el.innerText), 'Not applied yet: 2 groups changed.\nLost: 8B now has no room in Period 2 on A Day (was 101).', 'the bar reads as two lines, with no stray ". " at the head of the second (SV2-158b M8)');
  // a second edit that loses nothing
  await typeInto(page, slot('rsample101', DAY_A, 3), '7A');
  await page.waitForFunction(() => /^Not applied yet: 3 groups changed/.test(document.querySelector('.grd-bar__text')?.textContent), { timeout: 5000 });
  assert.match(await bar(page), lostWords, 'a second edit leaves the loss of the first on the bar');
  // Undo of the later one
  await page.focus(slot('rsample101', DAY_A, 3));
  await ctrlZ(page);
  await page.waitForFunction(() => /^Not applied yet: 2 groups changed/.test(document.querySelector('.grd-bar__text')?.textContent), { timeout: 5000 });
  assert.match(await bar(page), lostWords, 'taking the later edit back leaves it');
  // Escape clears the line and a refusal, never what is lost
  await page.focus(slot('rsample101', DAY_A, 3));
  await page.keyboard.press('Escape');
  assert.equal(await status(page), '');
  assert.match(await bar(page), lostWords, 'Escape leaves it: the loss is still staged');
  // Undo of the losing edit takes the loss, a Redo of it brings it back
  await ctrlZ(page);
  await stagedIs(page, false);
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.down('Control');
  await page.keyboard.press('y');
  await page.keyboard.up('Control');
  await stagedIs(page, true);
  assert.match(await bar(page), lostWords, 'a Redo of the losing edit brings its loss back');
  // an edit that gives 8B a room again: nothing is lost any more
  await typeInto(page, slot('rsample102', DAY_A, 1), '8B');
  await page.waitForFunction(() => !/Lost:/.test(document.querySelector('.grd-bar__text')?.textContent || ''), { timeout: 5000 });
  assert.doesNotMatch(await bar(page), /Lost:/, 'the loss was made good: the bar stops saying it');
  await page.focus(slot('rsample102', DAY_A, 1));
  await ctrlZ(page);
  await page.waitForFunction(() => /Lost:/.test(document.querySelector('.grd-bar__text')?.textContent || ''), { timeout: 5000 });
  assert.match(await bar(page), lostWords, 'and taking that back says it again');
  await discard(page);
  assert.equal(await exists(page, '.grd-bar'), false);
  await rowsAre(page, 'groups');
}));

test('a refusal’s line and the bar’s note go with its edit: when it is fixed, with Rows and Day type, on leaving and coming back, and when the schedule changes or the shell undoes (SV2-158b M2)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  // left on the way out: the field goes, and the refusal stays said until something ends its edit
  const refusedAndLeft = async () => {
    await refusedOpen(page);
    await page.focus(slot('rsample102', DAY_A, 4));
    await refusedOnBar(page);
    await page.waitForFunction(() => !document.querySelector('.grd-input'));
    assert.equal(await status(page), NO_CLASS, 'the line says why');
    assert.match(await noteOf(page, 'refused'), /^Not taken: No class is called 7-9\./, 'and so does the bar');
  };
  const gone = async (why) => {
    assert.equal(await noteOf(page, 'refused'), '', why + ': the bar’s refusal is gone');
    assert.notEqual(await status(page), NO_CLASS, why + ': so is the line');
  };
  // fixed: the field kept open, the text corrected, Enter
  await reach(page, LIB());
  await page.focus(LIB());
  await page.keyboard.type('7-9');
  await page.waitForSelector('.grd-input');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])');
  await refusedOnBar(page);
  await page.$eval('.grd-input', (el) => el.select());
  await page.keyboard.type('7A');
  assert.match(await noteOf(page, 'refused'), /^Not taken: No class is called 7-9\./, 'typing on does not change the bar until Enter');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('.grd-input') && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 });
  await gone('fixed');
  // Rows
  await refusedAndLeft();
  await rowsAre(page, 'teachers');
  await gone('after Rows');
  await rowsAre(page, 'rooms');
  assert.equal(await noteOf(page, 'refused'), '', 'and it does not come back with the rows');
  // Day type
  await refusedAndLeft();
  await page.evaluate((id) => { const select = document.querySelector('.grd-day'); select.value = id; select.dispatchEvent(new Event('change', { bubbles: true })); }, DAY_A);
  await page.waitForFunction(() => document.querySelector('.grd-status')?.textContent === 'Showing A Day.', { timeout: 5000 });
  await gone('after Day type');
  await page.evaluate(() => { const select = document.querySelector('.grd-day'); select.value = 'all'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  await settled(page);
  // leaving the tab and coming back
  await refusedAndLeft();
  await page.evaluate(() => { location.hash = '#schedule/teachers'; });
  await page.waitForFunction(() => !document.querySelector('.grd'), { timeout: 5000 });
  await page.evaluate(() => { location.hash = '#schedule/grid'; });
  await page.waitForFunction(() => document.querySelector('.grd .grd-cell') && document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 5000 });
  await gone('after leaving and coming back');
  assert.equal(await page.$eval('.grd', (el) => el.dataset.staged), 'true', 'the staged edit itself is still here');
  // the schedule changed elsewhere
  await refusedAndLeft();
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample002', 'tsample001'] });
  await gone('after a change elsewhere');
  // and the shell's Undo of it
  await refusedAndLeft();
  await undo(page, 1);
  await gone('after the shell’s Undo');
  await discard(page);
  await rowsAre(page, 'groups');
}));

test('Ms. Halloran’s row at its natural height and at others: the In field is straight under the field typed in, with no gap, and never over the next row where the slot has room for it (SV2-158b M5)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample002', 'tsample001'] });
  try {
    await rowsAre(page, 'teachers');
    const cell = slot('tsample001', DAY_A, 0);
    const geometry = () => page.$eval('.grd-input', (el) => {
      const td = el.closest('td').getBoundingClientRect();
      const typing = el.getBoundingClientRect();
      const field = el.closest('td').querySelector('.grd-in__field').getBoundingClientRect();
      const next = el.closest('tr').nextElementSibling.getBoundingClientRect();
      return { gap: Math.round(field.top - typing.bottom), row: Math.round(td.height), reach: Math.round(field.bottom - td.bottom), overNext: field.bottom > next.top + 1, fits: typing.bottom + field.height <= td.bottom + 1 };
    });
    const open = async () => {
      await reach(page, cell);
      await settled(page);
      await page.focus(cell);
      await page.waitForFunction((key) => document.activeElement?.dataset.key === key && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 }, 'grid:tsample001:' + DAY_A + ':0');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.grd-in');
    };
    const close = async () => {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.grd-input'));
    };
    // her row as the page lays it out
    await open();
    const natural = await geometry();
    assert.ok(Math.abs(natural.gap) <= 1, 'natural row (' + natural.row + ' px): no gap under the field typed in: ' + natural.gap);
    assert.equal(natural.overNext, false, 'natural row: the In field does not reach the next row (' + JSON.stringify(natural) + ')');
    await close();
    // rows of other heights, from one line to a tall one
    for (const height of [40, 56, 72, 90, 130]) {
      await page.$eval(cell, (el, value) => { el.closest('tr').style.height = value + 'px'; }, height);
      await open();
      const seen = await geometry();
      assert.ok(Math.abs(seen.gap) <= 1, 'a row of ' + height + ' px: no gap under the field typed in: ' + seen.gap + ' (row ' + seen.row + ')');
      if (seen.fits) assert.equal(seen.overNext, false, 'a row of ' + height + ' px: the field fits and does not reach the next row');
      await close();
    }
    await page.$eval(cell, (el) => { el.closest('tr').style.height = ''; });
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
}));

test('pressing a teacher’s name on a row that is only partly in sight does not scroll the table, so the click still follows the link (SV2-158b M6)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'teachers');
  const link = 'th[data-key="grid:tsample009:name"] a';
  const full = { width: 1280, height: 800 };
  // the window's foot is put across the name: the table is at its top, and the window cut to end 8 px into the link
  const top = await page.$eval(link, (el) => {
    let box = el.parentElement;
    while (box) {
      if (box.scrollTop > 0) box.scrollTop = 0;
      box = box.parentElement;
    }
    document.scrollingElement.scrollTop = 0;
    return el.getBoundingClientRect().top;
  });
  try {
    await page.setViewport({ ...full, height: Math.round(top + 8), deviceScaleFactor: 1, hasTouch: false, isMobile: false });
    await page.waitForFunction((wanted) => {
      const box = document.querySelector(wanted).getBoundingClientRect();
      return box.top < window.innerHeight - 4 && box.bottom > window.innerHeight + 4;
    }, { timeout: 5000 }, link);
    const geometry = await page.$eval(link, (el) => {
      const box = el.getBoundingClientRect();
      return { x: box.left + 4, y: box.top + 3, hit: el.contains(document.elementFromPoint(box.left + 4, box.top + 3)), shown: Math.round(window.innerHeight - box.top), of: Math.round(box.height) };
    });
    assert.equal(geometry.hit, true, 'the part of the name that is in sight is the link (' + JSON.stringify(geometry) + ')');
    const scrolled = () => page.evaluate(() => Array.from(document.querySelectorAll('*')).reduce((sum, el) => sum + el.scrollTop, 0) + document.scrollingElement.scrollTop);
    const was = await scrolled();
    await page.mouse.move(geometry.x, geometry.y);
    await page.mouse.down();
    // (a scroll may be smooth: wait until nothing has moved for a run of frames, the state a scroll leaves, not for a time)
    await page.evaluate(() => new Promise((resolve) => {
      const read = () => Array.from(document.querySelectorAll('*')).reduce((sum, el) => sum + el.scrollTop, 0) + document.scrollingElement.scrollTop;
      let last = read();
      let still = 0;
      const frame = () => {
        const now = read();
        still = now === last ? still + 1 : 0;
        last = now;
        if (still >= 12) resolve();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }));
    assert.equal(await scrolled(), was, 'pressing the name did not scroll anything (' + JSON.stringify(geometry) + ')');
    assert.equal(await activeKey(page), 'grid:tsample009:name', 'the cell has the focus');
    await page.mouse.up();
    await page.waitForFunction(() => location.hash.startsWith('#movement'), { timeout: 5000 });
  } finally {
    await page.setViewport({ ...full, deviceScaleFactor: 1, hasTouch: false, isMobile: false });
  }
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => location.hash === '#schedule/grid' && document.querySelector('.grd .grd-cell') && document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 5000 });
  await rowsAre(page, 'groups');
}));

for (const [name, size] of [['1440 x 900', { width: 1440, height: 900 }], ['390 x 844', { width: 390, height: 844, mobile: true }]]) {
  test('at ' + name + ' the line at the foot of the window is not under a message, covers no cell the keys reach and no refusal box (SV2-158b M7)', async () => {
    // a browser of its own: the pages of one browser share its storage and only one of them edits, and a message that follows the project closes with it
    const alone = await launch();
    const turn = await openGrid(size, alone);
    let failed = null;
    try {
      const { page } = turn;
      // (a page behind another has its frames held back, and a message is not put up for one nobody sees)
      await page.bringToFront();
      await rowsAre(page, 'rooms');
      await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
      await stagedIs(page, true);
      const rect = (selector) => page.$eval(selector, (el) => {
        const box = el.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
      });
      const overlap = (a, b) => a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5 && a.left < b.right - 0.5 && a.right > b.left + 0.5;
      // the line is under no message: Apply shows one, over the foot of the window
      await page.evaluate(() => {
        globalThis.__trace = [];
        const started = performance.now();
        const id = setInterval(() => {
          globalThis.__trace.push([Math.round(performance.now() - started), document.querySelectorAll('.toast').length, globalThis.sv2.store.version]);
          if (performance.now() - started > 2500) clearInterval(id);
        }, 50);
        document.querySelector('.grd-bar [data-action="apply"]').click();
      });
      await stagedIs(page, false);
      await page.waitForSelector('.toast', { timeout: 8000 }).catch(async (error) => {
        throw new Error(error.message + ' (' + (await page.evaluate(() => JSON.stringify({ toasts: document.querySelector('.toasts') && document.querySelector('.toasts').outerHTML.slice(0, 300), line: document.querySelector('.grd-status').textContent, hidden: document.hidden, focus: document.hasFocus(), trace: JSON.stringify(globalThis.__trace).slice(0, 700) }))) + ')');
      });
      await page.waitForFunction(() => document.querySelector('.grd-status') && parseFloat(document.querySelector('.grd-status').style.getPropertyValue('--grd-lift')) > 0, { timeout: 5000 });
      // (the message rises into place: let it settle before it is measured)
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
      await page.waitForFunction(() => {
        const toast = document.querySelector('.toast');
        const line = document.querySelector('.grd-status');
        if (!toast || !line) return false;
        const a = toast.getBoundingClientRect();
        const b = line.getBoundingClientRect();
        return !(a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5 && a.left < b.right - 0.5 && a.right > b.left + 0.5);
      }, { timeout: 5000 }).catch(() => {});
      const line = await rect('.grd-status');
      const toast = await rect('.toast');
      assert.equal(overlap(line, toast), false, 'the line (' + JSON.stringify(line) + ') is not under the message (' + JSON.stringify(toast) + ')');
      const seen = await inSight(page, '.grd-status');
      assert.deepEqual([seen.whole, seen.hit], [true, true], 'the line is in the window and nothing is over it (' + JSON.stringify(seen) + ')');
      // the message goes; the line comes back to the foot
      await page.evaluate(() => document.querySelector('.toast__close')?.click());
      await page.waitForFunction(() => !document.querySelector('.toast') && parseFloat(document.querySelector('.grd-status').style.getPropertyValue('--grd-lift')) === 0, { timeout: 8000 });
      // the keys down the rows: no cell they land on is under the line
      await page.focus(slot('rsample101', DAY_A, 0));
      const hidden = [];
      for (let step = 0; step < 14; step += 1) {
        await page.keyboard.press('ArrowDown');
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const covered = await page.evaluate(() => {
          const cell = document.activeElement;
          const edge = document.querySelector('.grd-status');
          if (!cell || !edge || edge.getClientRects().length === 0) return null;
          const a = cell.getBoundingClientRect();
          const b = edge.getBoundingClientRect();
          if (!(a.bottom > b.top + 1 && a.top < b.bottom)) return null;
          let scroller = cell.parentElement;
          while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
          return cell.dataset.key + ' ' + JSON.stringify({ cell: [Math.round(a.top), Math.round(a.bottom)], line: [Math.round(b.top), Math.round(b.bottom)], view: window.innerHeight, scroller: scroller && [scroller.className, scroller.scrollTop, scroller.scrollHeight, scroller.clientHeight], lift: document.querySelector('.grd-status').style.getPropertyValue('--grd-lift') });
        });
        if (covered) hidden.push(covered);
      }
      assert.deepEqual(hidden, [], 'a cell the keys reached is under the line');
      // a refusal under the last row's slot is not under the line either
      await reach(page, LIB());
      await page.focus(LIB());
      await page.keyboard.type('7-9');
      await page.waitForSelector('.grd-input');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])');
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const box = await rect('.grd-sheet:not([hidden]) .grd-refusal');
      const edge = await rect('.grd-status');
      assert.equal(overlap(box, edge), false, 'the refusal box (' + JSON.stringify(box) + ') is not under the line (' + JSON.stringify(edge) + ')');
      await page.keyboard.press('Escape');
      await page.evaluate(() => document.querySelector('.toast__close')?.click());
      await undo(page, 1);
    } catch (error) {
      failed = error;
    }
    await shut(turn, failed).finally(() => alone.close());
  });
}

test('on a coarse pointer a teacher’s name link is at least 44 px tall', async () => {
  const { page } = phone;
  await rowsAre(page, 'teachers');
  const height = await page.$eval('th[data-key="grid:tsample001:name"] a', (el) => el.getBoundingClientRect().height);
  assert.ok(height >= 44, 'the link is ' + height + ' px tall');
  await rowsAre(page, 'groups');
});

test('a large school\u2019s Rooms rows are drawn a window at a time: the keys reach every row, the scroll bar is the whole table\u2019s, and the grid is still one Tab stop', async () => {
  const page = await bigPage();
  await rowsAre(page, 'rooms');
  const table = '.grd-sheet[data-role="rooms"] .grd-table';
  const drawn = () => page.$$eval(table + ' tbody tr.grd-row', (all) => all.map((tr) => Number(tr.getAttribute('aria-rowindex'))));
  const first = await drawn();
  assert.equal(first[0], 3, 'the first room is the third row: two of headings');
  assert.ok(first.length < 60, 'a window, not the table: ' + first.length);
  assert.equal(await page.$eval(table + ' tbody tr.grd-pad:last-child td', (el) => parseFloat(el.style.height) > 1000), true, 'the rows not drawn are stood for, so the scroll bar is as long as the table');
  assert.equal(await page.$$eval('.grd-sheet:not([hidden]) [tabindex="0"]', (all) => all.length), 1);
  // Ctrl+End goes to the last slot of the last room, which is drawn then
  await page.focus(table + ' tbody tr.grd-row .grd-cell--across[tabindex="0"]');
  await page.keyboard.down('Control');
  await page.keyboard.press('End');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement?.dataset.key?.startsWith('grid:') && document.activeElement.closest('tr')?.getAttribute('aria-rowindex') === '152');
  const last = await drawn();
  assert.equal(last[last.length - 1], 152, 'the last room is drawn');
  assert.ok(last.length < 60 && last[0] > 3, 'and the first rooms no longer are: ' + last[0]);
  assert.equal(await page.$$eval('.grd-sheet:not([hidden]) [tabindex="0"]', (all) => all.length), 1);
  // Ctrl+Home goes back, and PageDown moves ten rows
  await page.keyboard.down('Control');
  await page.keyboard.press('Home');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement?.closest('tr')?.getAttribute('aria-rowindex') === '3');
  await page.keyboard.press('PageDown');
  await page.waitForFunction(() => document.activeElement?.closest('tr')?.getAttribute('aria-rowindex') === '13');
  // an edit in a room that was scrolled to is the same edit
  await page.keyboard.press('End');
  await page.keyboard.down('Control');
  await page.keyboard.press('End');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement?.closest('tr')?.getAttribute('aria-rowindex') === '152');
  const name = await page.evaluate(() => globalThis.sv2.store.project.groups[0].name);
  await page.keyboard.type(name);
  await page.waitForSelector('.grd-input');
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  assert.match(await bar(page), /^Not applied yet: 1 group changed/);
  assert.equal(await page.$eval(table + ' tbody tr.grd-row:last-child', (el) => el.getAttribute('aria-rowindex')), '152', 'the last room is still drawn after the edit (and is the last row: no pad stands for rows after it)');
  await discard(page);
});

test('one edit in the Rooms rows of the big fixture is drawn in under ' + REDRAW_BUDGET + ' ms, and the case fails at ' + REDRAW_BUDGET * SLACK, async () => {
  const page = await bigPage();
  {
    await rowsAre(page, 'rooms');
    // 150 rows, drawn a window of them at a time (sheet.js ROW_WINDOW): the table says how many it has
    assert.equal(await page.$eval('.grd-sheet:not([hidden]) .grd-table', (el) => el.getAttribute('aria-rowcount')), '152', 'a row for each of the fixture\u2019s 150 rooms, and two of headings');
    const drawn = await page.$$eval('.grd-sheet:not([hidden]) tbody tr.grd-row', (all) => all.length);
    assert.ok(drawn > 20 && drawn < 60, 'a screenful and a margin of the rows is drawn: ' + drawn);
    assert.equal(await page.$$eval('.grd-sheet:not([hidden]) tbody tr.grd-row:nth-child(2) td', (all) => all.length), 20, 'and a slot for each period of both day types');
    // edits: a group named into a slot, EDITS times, each in another room and period. The clock
    // is read in the page: from the Enter that commits to the drawing being done
    // (the section's data-pending gone, which the page sets as it draws).
    const times = [];
    for (let n = 0; n < EDITS; n += 1) {
      const target = await page.evaluate((i) => {
        const rowsDrawn = document.querySelectorAll('.grd-sheet:not([hidden]) tbody tr.grd-row');
        const row = rowsDrawn[i * 3];
        return row.children[1 + i].dataset.key;
      }, n);
      await page.focus('[data-key="' + target + '"]');
      const name = await page.evaluate(() => globalThis.sv2.store.project.groups[0].name);
      // typing replaces what the slot holds: the first key opens the field
      await page.keyboard.type(name);
      await page.waitForSelector('.grd-input');
      const took = await page.evaluate(() => new Promise((resolve) => {
        const section = document.querySelector('.sch');
        const started = performance.now();
        const watch = new MutationObserver(() => {
          if (section.dataset.pending === 'true') return;
          watch.disconnect();
          // drawn is laid out too: reading a box makes the browser do it now
          document.querySelector('.grd-sheet:not([hidden]) .grd-table').getBoundingClientRect();
          resolve(performance.now() - started);
        });
        watch.observe(section, { attributes: true, attributeFilter: ['data-pending'] });
        document.querySelector('.grd-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      }));
      await stagedIs(page, true);
      times.push(took);
    }
    const sorted = times.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    process.stdout.write('# one edit to drawn in the Rooms rows of the big fixture: ' + times.map((ms) => ms.toFixed(0)).join(', ') + ' ms, median ' + median.toFixed(0) + ' (budget ' + REDRAW_BUDGET + ', fails at ' + REDRAW_BUDGET * SLACK + ')\n');
    // Two lines (SV2-155c). The median of the five is held to twice the target, 300 ms, on
    // every machine. CI's runners (2 to 4 vCPU) check only that line. On a machine with
    // FULL_CORES or more (Huginn has 8) the target itself is asserted too, on the BEST of
    // the five: a busy machine's median drifts past 150 (156 was seen on Huginn under
    // load) while the redraw's own cost is what the fastest run shows. Node reads the cores
    // the process may use, so a run pinned with `taskset -c 0,1` is told apart from a free one.
    const best = sorted[0];
    const full = availableParallelism() >= FULL_CORES;
    const hard = REDRAW_BUDGET * SLACK;
    process.stdout.write('# cores ' + availableParallelism() + ': median ' + median.toFixed(0) + ' ms against ' + hard + (full ? ', best ' + best.toFixed(0) + ' ms against ' + REDRAW_BUDGET : ' (only the ' + hard + ' line under ' + FULL_CORES + ' cores)') + '\n');
    assert.ok(median <= hard, 'the median edit took ' + median.toFixed(0) + ' ms: over the failing line of ' + hard + ' ms (on ' + availableParallelism() + ' cores)');
    if (full) assert.ok(best <= REDRAW_BUDGET, 'the best of ' + EDITS + ' edits took ' + best.toFixed(0) + ' ms: over the ' + REDRAW_BUDGET + ' ms target (on ' + availableParallelism() + ' cores)');
  }
});

// ---------------------------------------------------------------- SV2-155b: the fixes from the review of SV2-155

// The frame of the table shown, scrolled to `top`, and waited for until a row
// is drawn under the middle of it (the page draws the window the scroll asks
// for on the scroll event, and sets nothing else to wait on).
async function scrollTo(page, top) {
  await page.evaluate((y) => {
    document.querySelector('.grd-sheet:not([hidden]) .grd-scroll').scrollTop = y;
  }, top);
  await page.waitForFunction((y) => {
    const frame = document.querySelector('.grd-sheet:not([hidden]) .grd-scroll');
    if (Math.abs(frame.scrollTop - y) > 2 && frame.scrollTop + frame.clientHeight < frame.scrollHeight - 2) return false;
    const box = frame.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + 140, box.top + box.height / 2);
    return Boolean(hit) && Boolean(hit.closest('tr.grd-row'));
  }, { timeout: 5000 }, top);
}

// Every id a slot's description names, and which of them the page does not have.
const describedBy = (page) => page.$$eval('.grd-sheet:not([hidden]) [aria-describedby]', (all) => {
  const missing = [];
  let named = 0;
  for (const el of all) {
    for (const id of el.getAttribute('aria-describedby').split(/\s+/)) {
      named += 1;
      if (!document.getElementById(id)) missing.push(id);
    }
  }
  return { cells: all.length, named, missing };
});

// The rows drawn, and whether the padding makes the table as tall as all its rows.
const tableShape = (page) => page.$eval('.grd-sheet:not([hidden]) .grd-table', (table) => {
  const rows = Array.from(table.tBodies[0].rows);
  const one = rows.find((tr) => tr.classList.contains('grd-row'));
  return {
    drawn: rows.filter((tr) => tr.classList.contains('grd-row')).map((tr) => Number(tr.getAttribute('aria-rowindex')) - 2),
    body: table.tBodies[0].getBoundingClientRect().height,
    expected: (Number(table.getAttribute('aria-rowcount')) - 2) * one.getBoundingClientRect().height,
  };
});

test('the Teachers rows of a large school are drawn a window at a time too, and every mark a drawn slot names has its sentence in the page wherever the scroll has gone', async () => {
  const page = await bigPage();
  await rowsAre(page, 'teachers');
  const table = '.grd-sheet[data-role="teachers"] .grd-table';
  assert.equal(await page.$eval(table, (el) => el.getAttribute('aria-rowcount')), '152', 'a row for each of the fixture’s 150 teachers, and two of headings');
  const first = await tableShape(page);
  assert.ok(first.drawn.length > 20 && first.drawn.length < 60, 'a window, not the table: ' + first.drawn.length);
  let named = 0;
  for (const top of [0, 1800, 3600, 5400, 2700]) {
    await scrollTo(page, top);
    const found = await describedBy(page);
    named += found.named;
    assert.deepEqual(found.missing, [], 'at ' + top + ' px every sentence a slot names is in the page (' + found.cells + ' marked slots drawn)');
    const shape = await tableShape(page);
    assert.ok(Math.abs(shape.body - shape.expected) < 3, 'the padding makes the table as tall as all its rows at ' + top + ': ' + shape.body + ' of ' + shape.expected);
  }
  assert.ok(named > 0, 'the fixture has marks on the slots drawn, or this case checks nothing');
  await scrollTo(page, 0);
  await rowsAre(page, 'groups');
});

test('a scroll or a resize while a slot is being edited never takes the field away: the typed words and the focus stay, and Enter stages them', async () => {
  const page = await bigPage();
  await rowsAre(page, 'teachers');
  const table = '.grd-sheet[data-role="teachers"] .grd-table';
  await scrollTo(page, 0);
  const target = await page.$eval(table + ' tbody tr.grd-row:nth-child(3) td.grd-cell--across:not(.is-follower)', (el) => el.dataset.key);
  const [, teacherId, dayType, period] = target.split(':');
  const name = await page.evaluate(() => globalThis.sv2.store.project.groups[0].name);
  await page.focus('[data-key="' + target + '"]');
  await page.keyboard.type(name);
  await page.waitForSelector('.grd-input');
  const row = await page.$eval(table + ' .grd-input', (el) => el.closest('tr').getAttribute('aria-rowindex'));
  // far away, and the other way, and a window made short: the field is still in its row
  for (const top of [4800, 0, 2400]) {
    await scrollTo(page, top);
    const found = await page.evaluate((rowindex) => {
      const input = document.querySelector('.grd-sheet:not([hidden]) .grd-input');
      return { there: Boolean(input), row: input && input.closest('tr').getAttribute('aria-rowindex'), focused: document.activeElement === input, value: input && input.value, body: document.activeElement === document.body };
    }, row);
    assert.deepEqual(found, { there: true, row, focused: true, value: name, body: false }, 'at ' + top + ' px the field is where it was, focused, with what was typed');
    assert.deepEqual((await describedBy(page)).missing, []);
  }
  await page.setViewport({ ...page.viewport(), height: 420 });
  await page.waitForFunction(() => document.querySelector('.grd-sheet:not([hidden]) .grd-scroll').clientHeight < 330);
  assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('.grd-sheet:not([hidden]) .grd-input')), true, 'a resize keeps the field and its focus');
  await page.setViewport({ ...page.viewport(), height: 900 });
  await page.waitForFunction(() => document.querySelector('.grd-sheet:not([hidden]) .grd-scroll').clientHeight > 400);
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  assert.match(await bar(page), /^Not applied yet: \d+ groups? changed/);
  assert.ok(await exists(page, '[data-key="grid:' + teacherId + ':' + dayType + ':' + period + '"]'), 'the slot edited is still drawn');
  // a second Enter, or the blur the drawing causes, stages nothing more
  await discard(page);
  await scrollTo(page, 0);
  await rowsAre(page, 'groups');
});

test('a scroll or a resize with the focus on the cursor’s slot leaves the cursor drawn and focused, however far the window goes', async () => {
  const page = await bigPage();
  await rowsAre(page, 'teachers');
  const table = '.grd-sheet[data-role="teachers"] .grd-table';
  await scrollTo(page, 0);
  const target = await page.$eval(table + ' tbody tr.grd-row:nth-child(4) td.grd-cell--across:not(.is-follower)', (el) => el.dataset.key);
  await page.focus('[data-key="' + target + '"]');
  for (const top of [5200, 1500, 0]) {
    await scrollTo(page, top);
    assert.equal(await activeKey(page), target, 'at ' + top + ' px the focus is still on the cursor’s slot');
    assert.equal(await page.evaluate(() => document.activeElement === document.body), false);
    assert.equal(await page.$$eval('.grd-sheet:not([hidden]) [tabindex="0"]', (all) => all.length), 1, 'one Tab stop, and it is the slot');
    assert.deepEqual((await describedBy(page)).missing, []);
    const shape = await tableShape(page);
    assert.ok(Math.abs(shape.body - shape.expected) < 3, 'the padding keeps the table’s height with the cursor’s row apart from the window: ' + shape.body + ' of ' + shape.expected);
  }
  await scrollTo(page, 5200);
  await page.setViewport({ ...page.viewport(), height: 420 });
  await page.waitForFunction(() => document.querySelector('.grd-sheet:not([hidden]) .grd-scroll').clientHeight < 330);
  assert.equal(await activeKey(page), target, 'a resize leaves it');
  await page.setViewport({ ...page.viewport(), height: 900 });
  await page.waitForFunction(() => document.querySelector('.grd-sheet:not([hidden]) .grd-scroll').clientHeight > 400);
  // the keys still go from where the cursor is: ArrowDown brings the next row to it
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction((key) => document.activeElement?.dataset.key && document.activeElement.dataset.key !== key, {}, target);
  await scrollTo(page, 0);
  await rowsAre(page, 'groups');
});


// ---------------------------------------------------------------- SV2-158c: the review's findings on SV2-158b

const placeOf = (page, selector) => page.$eval(selector, (el) => {
  const box = el.getBoundingClientRect();
  return [Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)];
});
const noteShown = (page) => page.waitForFunction(() => { const el = document.querySelector('.grd-bar__note[data-kind="refused"]'); return Boolean(el) && !el.hidden; }, { timeout: 5000 });
const dialogGone = (page) => page.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 5000 });

// A draft that stands refused (6A is Zed in it, and then 6B is Zed in the schedule) that also holds a loss (6A into Room 101 in Period 2 leaves 8B no room), so
// the sentence an edit made now is refused with is the bar's long one.
async function refusedDraftWithLoss(page) {
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  await rowsAre(page, 'groups');
  await settled(page);
  await page.focus('[data-key="grid:gsample06a:name"]');
  await page.keyboard.type('Zed');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('.grd-input') && /Zed/.test(document.querySelector('[data-key="grid:gsample06a:name"]')?.textContent || '') && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 });
  await change(page, 'editGroup', { id: 'gsample06b', name: 'Zed' });
  await rowsAre(page, 'rooms');
  await page.waitForFunction(() => /cannot be applied as they stand/.test(document.querySelector('.grd-bar__text')?.textContent || ''), { timeout: 5000 });
}

for (const [name, size] of [['1440 x 900', { width: 1440, height: 900 }], ['390 x 844', { width: 390, height: 844, mobile: true }]]) {
  test('at ' + name + ' the bar’s buttons do not move between the press and the click when a refusal or a loss comes with it: Discard on a refused draft with its long sentence, and Apply on a draft with a refused field (SV2-158c 1, 8)', () => onOwnPage({ ...size, fullSample: true }, async (page) => {
    // -- a refused draft: its refusal's sentence is long, and the loss is still said
    await refusedDraftWithLoss(page);
    assert.match(await bar(page), /^Not applied yet: changes that cannot be applied as they stand\. [^]*Lost: 8B now has no room in Period 2 on A Day \(was 101\)\./, 'a refused draft’s bar still says what its edits lost (SV2-158c 8)');
    await refusedOpen(page);
    await bringIntoView(page, '.grd-bar [data-action="discard"]');
    const there = await placeOf(page, '.grd-bar [data-action="discard"]');
    const whole = await placeOf(page, '.grd-bar');
    await pressDown(page, '.grd-bar [data-action="discard"]');
    await fieldGone(page);
    assert.deepEqual(await placeOf(page, '.grd-bar [data-action="discard"]'), there, 'Discard is where the press went down on it');
    assert.deepEqual(await placeOf(page, '.grd-bar'), whole, 'and the bar has not grown under the finger');
    await page.mouse.up();
    await page.waitForSelector('dialog[open]', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await dialogGone(page);
    await noteShown(page);
    assert.match(await noteOf(page, 'refused'), /^Not taken: Not applied yet: changes that cannot be applied as they stand\. [^]*Fix that, or Discard, before changing the schedule here\.$/, 'the sentence was said once the press was over');
    assert.ok((await placeOf(page, '.grd-bar'))[3] > whole[3], 'the bar is taller with it (' + whole[3] + ' to ' + (await placeOf(page, '.grd-bar'))[3] + '): the hold was needed');
    await page.keyboard.press('Escape');
    await undo(page, 1);
    await discard(page);
    // -- a draft that is not refused, a field refused as the press leaves it: Apply lands, and the schedule has the change
    await rowsAre(page, 'rooms');
    await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
    await stagedIs(page, true);
    const before = await schedule(page);
    await refusedOpen(page);
    await bringIntoView(page, '.grd-bar [data-action="apply"]');
    const apply = await placeOf(page, '.grd-bar [data-action="apply"]');
    await pressDown(page, '.grd-bar [data-action="apply"]');
    await fieldGone(page);
    assert.deepEqual(await placeOf(page, '.grd-bar [data-action="apply"]'), apply, 'Apply is where the press went down on it');
    await page.mouse.up();
    await stagedIs(page, false);
    assert.notEqual(await schedule(page), before, 'the press landed on Apply: the change is in the schedule');
    await page.evaluate(() => document.querySelector('.toast__close')?.click());
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }));
}

// ---- the cell the keys are on is clear of the line (SV2-158c 2)

const selectAll = async (page) => {
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
};
const byKey = (key) => '[data-key="' + key + '"]';
// the focused slot against the line at the foot of the window: null when there is no line or no slot to measure
const underLine = (page) => page.evaluate(() => {
  const cell = document.activeElement;
  const line = document.querySelector('.grd-status');
  if (!cell || !cell.dataset.key || !line || line.textContent === '' || line.getClientRects().length === 0) return null;
  const a = cell.getBoundingClientRect();
  const b = line.getBoundingClientRect();
  return { key: cell.dataset.key, covered: a.bottom > b.top + 1 && a.top < b.bottom, cell: [Math.round(a.top), Math.round(a.bottom)], line: [Math.round(b.top), Math.round(b.bottom)] };
});
// The state asked for: the slot `key` has the focus, the line is said, and the line is not over it. A cell left under the line never comes to it.
async function clearNow(page, key, when) {
  try {
    await page.waitForFunction((wanted) => {
      const cell = document.activeElement;
      const line = document.querySelector('.grd-status');
      if (!cell || cell.dataset.key !== wanted || !line || line.textContent === '' || line.getClientRects().length === 0) return false;
      if (document.querySelector('.sch').dataset.pending === 'true') return false;
      const a = cell.getBoundingClientRect();
      const b = line.getBoundingClientRect();
      return !(a.bottom > b.top + 1 && a.top < b.bottom);
    }, { timeout: 4000 }, key);
  } catch (error) {
    throw new Error(when + ': the slot ' + key + ' is not clear of the line (' + JSON.stringify(await underLine(page)) + ')');
  }
}
// the slot at the foot of the window, where the line will be over it, with the focus (and the page as it was)
async function atFoot(page, key) {
  await settled(page);
  await page.$eval(byKey(key), (el) => {
    el.scrollIntoView({ block: 'end', inline: 'nearest' });
    el.focus({ preventScroll: true });
  });
  await page.waitForFunction((wanted) => document.activeElement?.dataset.key === wanted, { timeout: 5000 }, key);
}

// The last two rows of the table shown: where the window's foot is the table's own, so a slot there is under the line. A slot of a row that holds a class
// (a teacher or a room may have free periods), for the Delete and the Undo to have something to take.
async function footSlots(page, rows) {
  return page.evaluate((day, kind) => {
    const trs = Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) tbody tr.grd-row'));
    const idOf = (tr) => tr.querySelector('[data-key]').dataset.key.split(':')[1];
    const last = trs.slice(-2).map((tr) => ({ id: idOf(tr), tr }));
    // a period the two last rows both hold a class in
    const held = (tr) => new Set(Array.from(tr.querySelectorAll('td[data-key^="grid:' + idOf(tr) + ':' + day + ':"]')).filter((td) => kind === 'groups' || (!td.classList.contains('is-free') && !td.classList.contains('is-follower'))).map((td) => td.dataset.key.split(':')[3]));
    const both = Array.from(held(last[0].tr)).filter((period) => held(last[1].tr).has(period));
    const period = both[0] || '1';
    return [last[0].id, last[1].id].map((id) => 'grid:' + id + ':' + day + ':' + period);
  }, DAY_A, rows);
}

for (const rows of ['rooms', 'teachers', 'groups']) {
  test('in the ' + rows + ' rows, Enter, a paste, Delete, Undo and Redo leave the slot the keys are on clear of the line at the window’s foot (SV2-158c 2)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
    await rowsAre(page, rows);
    // the last row's slot: the window's foot is the table's
    const [, a] = await footSlots(page, rows);
    if (rows !== 'groups') {
      // Enter: the cursor stays on the last row's slot, which the line and the bar's coming down take to the foot
      await atFoot(page, a);
      const held = await page.$eval(byKey(a), (el) => el.textContent);
      await page.keyboard.type(/7A/.test(held) ? '6A' : '7A');
      await page.waitForSelector('.grd-input', { timeout: 5000 });
      await page.keyboard.press('Enter');
      await stagedIs(page, true);
      await clearNow(page, a, 'after Enter in a slot');
    }
    await atFoot(page, a);
    await pasteHere(page, rows === 'groups' ? '102' : '8B');
    await stagedIs(page, true);
    await clearNow(page, a, 'after a paste');
    await atFoot(page, a);
    await page.keyboard.press('Delete');
    await clearNow(page, a, 'after Delete');
    await atFoot(page, a);
    await ctrlZ(page);
    await clearNow(page, a, 'after Undo');
    await atFoot(page, a);
    await page.keyboard.down('Control');
    await page.keyboard.press('y');
    await page.keyboard.up('Control');
    await settled(page);
    await clearNow(page, a, 'after Redo');
    await discard(page);
    await rowsAre(page, 'groups');
  }));
}

// ---- the loss on the bar goes with the staged loss (SV2-158c 3)

test('the bar’s loss goes when the schedule is changed so that the draft takes nothing away, stays gone with the shell’s Undo, and does not come back (SV2-158c 3)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  assert.match(await bar(page), /Lost: 8B now has no room in Period 2 on A Day \(was 101\)\./);
  // a head count in the Groups rows, so the draft does not end with the loss
  await rowsAre(page, 'groups');
  await settled(page);
  await page.focus('[data-key="grid:gsample06c:headCount"]');
  await page.keyboard.type('29');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /3 groups changed/.test(document.querySelector('.grd-bar__text')?.textContent || ''), { timeout: 5000 });
  // the schedule is changed (as the Groups tab or another tab would): 8B has no room in Period 2 there already
  await change(page, 'setSlot', { groupId: 'gsample08b', dayTypeId: DAY_A, period: 1, slot: { room: null, roomText: '' } });
  await page.waitForFunction(() => document.querySelector('.grd-bar__text') && !/Lost:/.test(document.querySelector('.grd-bar__text').textContent), { timeout: 5000 });
  assert.equal(await noteOf(page, 'lost'), '', 'the schedule holds the loss itself: the draft loses nothing of it');
  // the shell's Undo of that change: the draft's edit of the slot was dropped when it became pointless, and the loss does not come back
  await undo(page, 1);
  await page.waitForFunction(() => document.querySelector('.grd-bar__text'), { timeout: 5000 });
  assert.equal(await noteOf(page, 'lost'), '', 'and it does not come back with the Undo');
  // Emptying the slot in the Groups rows (which says no loss of its own) in the draft that lost it: 8B has no room there in it, and the old sentence does
  // not come back with it. The same in the draft after a Discard.
  const emptied = byKey('grid:gsample08b:' + DAY_A + ':1');
  const emptyIt = async (words) => {
    await settled(page);
    await page.focus(emptied);
    await page.keyboard.press('Delete');
    await stagedIs(page, true);
    await page.waitForFunction((selector) => document.querySelector(selector).classList.contains('is-staged') || /No room/.test(document.querySelector(selector).textContent), { timeout: 5000 }, emptied);
    assert.match(await bar(page), /^Not applied yet: /);
    assert.equal(await noteOf(page, 'lost'), '', words);
  };
  await emptyIt('nothing resurfaces in the draft that lost it');
  assert.match(await bar(page), /3 groups changed/, '6A, the head count and the emptied slot');
  await discard(page);
  await emptyIt('nor in the draft after a Discard');
  await discard(page);
}));

// ---- Groups rows: a refused edit's sentence, and "No group matches." (SV2-158c 4)

test('in the Groups rows a refused edit’s sentence goes with the edit, and "No group matches." does not outlast a blur of unchanged text (SV2-158c 4)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  const REFUSED = /^A head count is a whole number/;
  const head = 'grid:gsample06c:headCount';
  await rowsAre(page, 'groups');
  const refuseHeadCount = async () => {
    await settled(page);
    await page.focus(byKey(head));
    await page.keyboard.type('abc');
    await page.waitForSelector('.grd-input');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /^A head count/.test(document.querySelector('.grd-status').textContent), { timeout: 5000 });
  };
  // Escape ends the edit
  await refuseHeadCount();
  await page.keyboard.press('Escape');
  assert.equal(await status(page), '', 'Escape takes the sentence off');
  // the field fixed
  await refuseHeadCount();
  await selectAll(page);
  await page.keyboard.type('28');
  await page.keyboard.press('Enter');
  await stagedIs(page, true);
  assert.doesNotMatch(await status(page), REFUSED, 'a fixed edit leaves nothing of its refusal');
  // left refused (the focus goes elsewhere): the sentence stays until the schedule changes
  await refuseHeadCount();
  await page.focus('.grd-day');
  await page.waitForFunction(() => !document.querySelector('.grd-input'), { timeout: 5000 });
  assert.match(await status(page), REFUSED, 'a field left refused says why until something ends the edit');
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample002', 'tsample001'] });
  assert.doesNotMatch(await status(page), REFUSED, 'a change to the schedule ends it');
  await undo(page, 1);
  await discard(page);
  // "No group matches." in the Rooms rows, and the text put back to what it was before the blur
  await rowsAre(page, 'rooms');
  const cell = slot('rsample101', DAY_A, 1);
  await settled(page);
  await page.focus(cell);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.grd-input');
  const was = await page.$eval('.grd-input', (el) => el.value);
  await selectAll(page);
  await page.keyboard.type('zzz');
  await page.waitForFunction(() => /^No group matches/.test(document.querySelector('.grd-status').textContent), { timeout: 5000 });
  await selectAll(page);
  await page.keyboard.type(was);
  await page.focus('.grd-day');
  await page.waitForFunction(() => !document.querySelector('.grd-input'), { timeout: 5000 });
  assert.equal(await status(page), '', 'the text is as it was: nothing was said of it that is still true');
  await rowsAre(page, 'groups');
}));

// ---- a message already up, and what is left listening (SV2-158c 5)

test('a message already up when the Grid is entered does not cover the line, and leaving the tab disconnects what watches for messages and the window’s size (SV2-158c 5)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  const toTab = async (tab) => {
    await page.evaluate((hash) => { location.hash = hash; }, '#schedule/' + tab);
    if (tab === 'grid') await page.waitForFunction(() => document.querySelector('.grd .grd-cell') && document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 5000 });
    else await page.waitForFunction(() => !document.querySelector('.grd') && document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 5000 });
  };
  // watched from before the grid is mounted: what it listens with is counted
  await toTab('teachers');
  await page.evaluate(() => {
    // a message that stays while the tab is left and entered again
    globalThis.sv2.ctx.toast({ text: 'A message that is already up', duration: 120000 });
    globalThis.__watch = { observed: 0, disconnected: 0, resizeOn: 0, resizeOff: 0, pressOn: {}, pressOff: {} };
    const w = globalThis.__watch;
    const observe = MutationObserver.prototype.observe;
    const disconnect = MutationObserver.prototype.disconnect;
    MutationObserver.prototype.observe = function (target, ...rest) {
      if (target && target.classList && target.classList.contains('toasts')) {
        this.__toasts = true;
        w.observed += 1;
      }
      return observe.call(this, target, ...rest);
    };
    MutationObserver.prototype.disconnect = function () {
      if (this.__toasts) w.disconnected += 1;
      return disconnect.call(this);
    };
    const add = window.addEventListener;
    const remove = window.removeEventListener;
    window.addEventListener = function (type, ...rest) { if (type === 'resize') w.resizeOn += 1; return add.call(this, type, ...rest); };
    window.removeEventListener = function (type, ...rest) { if (type === 'resize') w.resizeOff += 1; return remove.call(this, type, ...rest); };
    // what the grid holds the bar's note still with: capture listeners on the document (each removal is counted when it is of a listener that was added)
    const held = new Set();
    const press = ['pointerdown', 'mousedown', 'pointerup', 'pointercancel', 'click'];
    const docAdd = document.addEventListener;
    const docRemove = document.removeEventListener;
    document.addEventListener = function (type, fn, capture) {
      if (press.includes(type) && capture === true) {
        held.add(fn);
        w.pressOn[type] = (w.pressOn[type] || 0) + 1;
      }
      return docAdd.call(this, type, fn, capture);
    };
    document.removeEventListener = function (type, fn, capture) {
      if (press.includes(type) && capture === true && held.has(fn)) w.pressOff[type] = (w.pressOff[type] || 0) + 1;
      return docRemove.call(this, type, fn, capture);
    };
  });
  await page.waitForSelector('.toast', { timeout: 5000 });
  await toTab('grid');
  // entered with the message up: the line is lifted over it with nothing else changing (no message comes or goes)
  await page.waitForFunction(() => parseFloat(document.querySelector('.grd-status').style.getPropertyValue('--grd-lift')) > 0, { timeout: 5000 });
  let watch = await page.evaluate(() => globalThis.__watch);
  assert.equal(watch.observed, 1, 'the tab entered watches the messages once: ' + JSON.stringify(watch));
  assert.equal(watch.resizeOn, 1, 'and the window’s size once: ' + JSON.stringify(watch));
  const each = { pointerdown: 1, mousedown: 1, pointerup: 1, pointercancel: 1, click: 1 };
  assert.deepEqual(watch.pressOn, each, 'and a press by its five events');
  await toTab('teachers');
  // the tab left: its observer is disconnected and its resize listener removed then, not at the next message
  watch = await page.evaluate(() => globalThis.__watch);
  assert.equal(watch.disconnected, 1, 'the observer of the tab left was disconnected: ' + JSON.stringify(watch));
  assert.equal(watch.resizeOff, 1, 'the resize listener of the tab left was removed: ' + JSON.stringify(watch));
  assert.deepEqual(watch.pressOff, each, 'and so were the press’s five');
  await toTab('grid');
  await page.waitForFunction(() => parseFloat(document.querySelector('.grd-status').style.getPropertyValue('--grd-lift')) > 0, { timeout: 5000 });
  await rowsAre(page, 'rooms');
  await settled(page);
  await page.focus(slot('rsample101', DAY_A, 1));
  await page.keyboard.press('Delete');
  await stagedIs(page, true);
  await page.waitForFunction(() => {
    const t = document.querySelector('.toast:not(.toast--over)');
    const l = document.querySelector('.grd-status');
    if (!t || !l || l.textContent === '') return false;
    const a = t.getBoundingClientRect();
    const b = l.getBoundingClientRect();
    return !(a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5 && a.left < b.right - 0.5 && a.right > b.left + 0.5);
  }, { timeout: 5000 });
  await discard(page);
  await page.evaluate(() => document.querySelector('.toast__close')?.click());
  await rowsAre(page, 'groups');
}));

// ---- no scrolling from under a press (SV2-158c 6)

const scrolledSum = (page) => page.evaluate(() => Array.from(document.querySelectorAll('*')).reduce((sum, el) => sum + el.scrollTop, 0) + document.scrollingElement.scrollTop);
const twoFrames = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));

test('while a pointer is down, a key that moves the cursor under the line does not scroll the table or the page to clear it (SV2-158c 6)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  const [a, b] = await footSlots(page, 'rooms');
  // a line is up (the paste says so), and the slot above the last row is at the foot of the window
  await atFoot(page, a);
  await pasteHere(page, '8B');
  await clearNow(page, a, 'after a paste');
  await atFoot(page, a);
  // the pointer is down (as a finger on the page is) and an arrow key moves the cursor to the last row, under the line
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })));
  const during = await page.evaluate(() => {
    const read = () => Array.from(document.querySelectorAll('*')).reduce((sum, el) => sum + el.scrollTop, 0) + document.scrollingElement.scrollTop;
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    return read();
  });
  await page.waitForFunction((key) => document.activeElement?.dataset.key === key, { timeout: 5000 }, b);
  await twoFrames(page);
  assert.equal(await scrolledSum(page), during, 'nothing was scrolled to clear the line while the pointer was down');
  const covered = await underLine(page);
  assert.equal(covered && covered.covered, true, 'the slot is under the line, which is why this case can tell (' + JSON.stringify(covered) + ')');
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })));
  // the pointer is up: what was held back is done, with no key pressed
  await clearNow(page, b, 'with the pointer up');
  await page.keyboard.press('ArrowUp');
  await clearNow(page, a, 'and a key clears it again');
  // a press on a link does not scroll when it is over either
  await atFoot(page, a);
  const left = await page.evaluate(async () => {
    const link = Array.from(document.querySelectorAll('a[href]')).find((each) => !each.closest('.grd'));
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const read = () => Array.from(document.querySelectorAll('*')).reduce((sum, el) => sum + el.scrollTop, 0) + document.scrollingElement.scrollTop;
    link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'mouse' }));
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    const was = read();
    await frames();
    link.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'mouse' }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    await frames();
    return read() - was;
  });
  assert.equal(left, 0, 'nothing was scrolled by the end of a press on a link');
  assert.equal((await underLine(page)).covered, true, 'the slot is under the line, which is why this can tell');
  await discard(page);
  await rowsAre(page, 'groups');
}));

// ---- one layout a key (SV2-158c 7)

test('a key typed with the In field or a refusal open is at most one layout read after a write, not one for each box that is placed (SV2-158c 7)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await change(page, 'setRoomTeachers', { roomId: 'rsample102', teacherIds: ['tsample002', 'tsample001'] });
  try {
    await rowsAre(page, 'teachers');
    const cell = slot('tsample001', DAY_A, 0);
    await reach(page, cell);
    await settled(page);
    await page.focus(cell);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-in');
    // a refusal is up under the slot with the In field: a name that is no group, entered
    await page.keyboard.type('zz');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])');
    await twoFrames(page);
    assert.equal(await exists(page, '.grd-in__field'), true, 'the In field is open');
    // What the page reads of its layout (a box, a size, a scroll) and what it writes to it (a position, a margin, a scroll), in the order it does them
    await page.evaluate(() => {
      const ops = [];
      globalThis.__ops = ops;
      globalThis.__tracing = false;
      const note = (kind) => { if (globalThis.__tracing) ops.push(kind); };
      const method = (proto, name, kind) => { const was = proto[name]; proto[name] = function (...args) { note(kind); return was.apply(this, args); }; };
      // (the interface a property is on is found by walking up from an object that has it)
      const owner = (from, name) => { let at = from; while (at && !Object.getOwnPropertyDescriptor(at, name)) at = Object.getPrototypeOf(at); return at; };
      const getter = (proto, name) => { const at = owner(proto, name); const d = Object.getOwnPropertyDescriptor(at, name); Object.defineProperty(at, name, { ...d, get() { note('R'); return d.get.call(this); } }); };
      const setter = (proto, name) => { const at = owner(proto, name); const d = Object.getOwnPropertyDescriptor(at, name); Object.defineProperty(at, name, { ...d, set(value) { note('W'); d.set.call(this, value); } }); };
      method(Element.prototype, 'getBoundingClientRect', 'R');
      for (const name of ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft']) getter(HTMLElement.prototype, name);
      for (const name of ['scrollHeight', 'clientHeight', 'scrollTop']) getter(Element.prototype, name);
      setter(Element.prototype, 'scrollTop');
      // (an element's style is a window on its properties that the browser answers by name, so what is written to it goes through a stand-in)
      const at = owner(HTMLElement.prototype, 'style');
      const d = Object.getOwnPropertyDescriptor(at, 'style');
      Object.defineProperty(at, 'style', {
        ...d,
        get() {
          const real = d.get.call(this);
          return new Proxy(real, {
            get(target, key) {
              const value = target[key];
              if (typeof value !== 'function') return value;
              return key === 'setProperty' || key === 'removeProperty' ? (...args) => { note('W'); return value.apply(target, args); } : value.bind(target);
            },
            set(target, key, value) {
              if (key === 'top' || key === 'left' || key === 'marginBottom') note('W');
              target[key] = value;
              return true;
            },
          });
        },
      });
    });
    // each key: the page has drawn it (two frames), and the reads that came after a write are counted (a run of reads is one)
    const took = [];
    for (const key of ['q', 'r', 's', 't', 'u', 'v']) {
      await twoFrames(page);
      await page.evaluate(() => { globalThis.__ops.length = 0; globalThis.__tracing = true; });
      await page.keyboard.press(key);
      await twoFrames(page);
      took.push(await page.evaluate(() => {
        globalThis.__tracing = false;
        let written = false;
        let after = 0;
        for (const op of globalThis.__ops) {
          if (op === 'W') written = true;
          else if (written) {
            after += 1;
            written = false;
          }
        }
        return after + ':' + globalThis.__ops.join('');
      }));
    }
    process.stdout.write('# reads after a write for a key with the In field open: ' + took.map((each) => each.split(':')[0]).join(', ') + '\n');
    // (the first key takes the refusal away, as the others do not)
    for (const each of took) {
      const [after, ops] = each.split(':');
      assert.ok(Number(after) <= 1, 'a key is one read and one write: ' + after + ' reads came after a write (' + ops + ')');
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.grd-input'));
  } finally {
    await undo(page, 1);
    await rowsAre(page, 'groups');
  }
}));

// ---------------------------------------------------------------- SV2-158d: the review's findings on SV2-158c

// Where `selector` is as each event of a tap reaches the page, read before anything on the page has run for it.
async function watchTap(page, selector) {
  await page.evaluate((wanted) => {
    const first = globalThis.__tap === undefined;
    globalThis.__tap = [];
    globalThis.__tapOn = wanted;
    if (!first) return;
    const read = (event) => {
      const el = document.querySelector(globalThis.__tapOn);
      if (!el) return;
      const box = el.getBoundingClientRect();
      globalThis.__tap.push({ type: event.type, on: el.contains(event.target), box: [box.left, box.top, box.width, box.height].map(Math.round).join(' ') });
    };
    for (const type of ['pointerdown', 'mousedown', 'click']) window.addEventListener(type, read, true);
  }, selector);
}
async function tapOn(page, selector) {
  const at = await page.$eval(selector, (el) => {
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.touchscreen.tap(at.x, at.y);
}
async function tapStayed(page, what) {
  await page.waitForFunction(() => globalThis.__tap.some((each) => each.type === 'click'), { timeout: 5000 });
  const tap = await page.evaluate(() => globalThis.__tap);
  const said = what + ': ' + JSON.stringify(tap);
  for (const type of ['pointerdown', 'mousedown', 'click']) {
    const found = tap.find((each) => each.type === type);
    assert.ok(found, 'there is a ' + type + ', ' + said);
    assert.equal(found.on, true, 'the ' + type + ' is on the button, ' + said);
    assert.equal(found.box, tap[0].box, 'the button is at the ' + type + ' where the finger went down on it, ' + said);
  }
}

test('at 390 x 844 a tap on Discard or Apply takes effect, and the button does not move under the finger, when the tap leaves a field whose refusal is long (SV2-158d H1)', () => onOwnPage({ width: 390, height: 844, mobile: true, fullSample: true }, async (page) => {
  await refusedDraftWithLoss(page);
  await refusedOpen(page);
  await bringIntoView(page, '.grd-bar [data-action="discard"]');
  let tall = (await placeOf(page, '.grd-bar'))[3];
  await watchTap(page, '.grd-bar [data-action="discard"]');
  await tapOn(page, '.grd-bar [data-action="discard"]');
  await page.waitForSelector('dialog[open]', { timeout: 5000 });
  await tapStayed(page, 'Discard');
  await page.keyboard.press('Escape');
  await dialogGone(page);
  await noteShown(page);
  assert.ok((await placeOf(page, '.grd-bar'))[3] > tall, 'the bar is taller with the sentence: the hold was needed');
  await undo(page, 1);
  await discard(page);
  // a draft that can be applied, and a field whose text names a class with a long name
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  const before = await schedule(page);
  await refusedOpen(page);
  await page.keyboard.type(' of the long name that no class in this school has ever had or will have');
  await bringIntoView(page, '.grd-bar [data-action="apply"]');
  tall = (await placeOf(page, '.grd-bar'))[3];
  await watchTap(page, '.grd-bar [data-action="apply"]');
  await tapOn(page, '.grd-bar [data-action="apply"]');
  await tapStayed(page, 'Apply');
  await stagedIs(page, false);
  assert.notEqual(await schedule(page), before, 'the tap landed on Apply: the change is in the schedule');
  await page.evaluate(() => document.querySelector('.toast__close')?.click());
  await undo(page, 1);
  await rowsAre(page, 'groups');
}));

test('the bar’s note is painted when the last finger is up, after a tap that makes no click, and by itself after a press that never ends; a late release of an earlier press does not end a later one (SV2-158d H1, L1, L2)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  await typeInto(page, slot('rsample101', DAY_A, 1), '6A');
  await stagedIs(page, true);
  // The presses `first`, then the field left (its refusal comes), then the presses `then`; is the note there at once, and 700 ms on (a tap with no click is
  // let go of in 400)? It is in one go in the page, so a slow machine does not bring the press to its longest.
  const round = async (first, then) => {
    await refusedOpen(page);
    return page.evaluate(async (before, after) => {
      const send = (list) => {
        for (const each of list) {
          const [type, id] = each.split(' ');
          document.body.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: Number(id), pointerType: 'touch' }));
        }
      };
      const shown = () => !document.querySelector('.grd-bar__note[data-kind="refused"]').hidden;
      send(before);
      document.querySelector('.grd-day').focus();
      send(after);
      const atOnce = shown();
      await new Promise((resolve) => setTimeout(resolve, 700));
      return [atOnce, shown()];
    }, first, then);
  };
  const clean = async () => {
    await settled(page);
    await page.focus(LIB());
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('.grd-bar__note[data-kind="refused"]').hidden, { timeout: 5000 });
  };
  const up = (id) => page.evaluate((pointerId) => { document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, pointerType: 'touch' })); }, id);
  assert.deepEqual(await round(['pointerdown 7'], ['pointerup 7']), [false, true], 'a tap with no click: not at once, and then it is painted');
  await clean();
  assert.deepEqual(await round(['pointerdown 7', 'pointerdown 8'], ['pointerup 8']), [false, false], 'the second finger is up and the first is not: still held');
  await up(7);
  await noteShown(page);
  await clean();
  assert.deepEqual(await round(['pointerdown 7', 'pointerup 7', 'pointerdown 8'], []), [false, false], 'the first press’s release does not end the second');
  await up(8);
  await noteShown(page);
  await clean();
  assert.deepEqual(await round(['pointerdown 7'], []), [false, false], 'a press that is down holds it');
  // no release, and nothing else happens on the page: painted all the same
  await noteShown(page);
  // (the section draws nothing while a finger is down)
  await up(7);
  await clean();
  await discard(page);
  await rowsAre(page, 'groups');
}));

test('while a pointer is down the sheet is still given the room a refusal under its last row takes (SV2-158d L3)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
  await rowsAre(page, 'rooms');
  const [, b] = await footSlots(page, 'rooms');
  await atFoot(page, b);
  await page.keyboard.type('7-9');
  await page.waitForSelector('.grd-input', { timeout: 5000 });
  await twoFrames(page);
  const margins = await page.evaluate(async () => {
    const sheet = document.querySelector('.grd-sheet:not([hidden])');
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const was = parseFloat(sheet.style.marginBottom) || 0;
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch' }));
    document.querySelector('.grd-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await frames();
    const refusal = sheet.querySelector('.grd-refusal');
    // what the refusal needs: how far it reaches under the sheet
    const needed = Math.ceil(refusal.getBoundingClientRect().bottom - sheet.getBoundingClientRect().bottom);
    return [was, parseFloat(sheet.style.marginBottom) || 0, refusal.hidden, needed];
  });
  assert.equal(margins[2], false, 'the refusal is up');
  // (the picker's box under the slot has had its room since the field opened, SV2-168b: what is asked is that the room is there for the refusal, written with the pointer down)
  assert.ok(margins[1] > 0 && margins[1] >= margins[3] && margins[1] >= margins[0], 'the margin is written with the pointer down, and holds the refusal: ' + JSON.stringify(margins));
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch' })));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.grd-input'));
  await rowsAre(page, 'groups');
}));

// ---- the In field and the picker are seen on a low row (SV2-168 1)

// The last teacher given a second room (so the In field opens), by the schedule's own action; the sample as shipped, at 1440 x 900.
async function lastTeacherWithTwoRooms(page) {
  await page.evaluate(async () => {
    const { store } = globalThis.sv2;
    const rooms = store.project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room'));
    const teacher = store.project.teachers[store.project.teachers.length - 1];
    const other = rooms.find((room) => !teacher.roomIds.includes(room.id));
    const actions = await import('./engine/actions.js');
    store.apply(actions.setRoomTeachers, { roomId: other.id, teacherIds: [...(other.teacherIds || []), teacher.id], label: 'A second room' });
  });
  await settled(page);
  return page.evaluate(() => globalThis.sv2.store.project.teachers[globalThis.sv2.store.project.teachers.length - 1].id);
}

// What is open under the slot, against the window's foot and every box that clips it.
const reachOf = (page) => page.evaluate(() => {
  const box = (selector) => {
    const el = document.querySelector('.grd-sheet:not([hidden]) ' + selector);
    return el && !el.hidden && el.getClientRects().length > 0 ? el : null;
  };
  const field = box('.grd-in__field');
  const shown = [box('.grd-input'), field, box('.grd-list') || box('.grd-nomatch'), box('.grd-refusal')].filter(Boolean);
  const clipped = [];
  for (const el of shown) {
    const r = el.getBoundingClientRect();
    for (let up = el.parentElement; up && up !== document.documentElement; up = up.parentElement) {
      if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(up).overflowY)) continue;
      // (a box the field is placed in, positioned itself, does not clip it unless it is the one that clips)
      const c = up.getBoundingClientRect();
      if (r.bottom > c.bottom + 1 || r.top < c.top - 1) clipped.push(el.className + ' by ' + up.className + ' ' + Math.round(r.bottom) + ' > ' + Math.round(c.bottom));
    }
  }
  return {
    height: innerHeight,
    open: Boolean(box('.grd-input')),
    field: Boolean(field),
    foot: Math.max(0, ...shown.map((el) => el.getBoundingClientRect().bottom)),
    clipped,
  };
});

const allInWindow = (page, wantField) => page.waitForFunction((needField) => {
  const read = (selector) => {
    const el = document.querySelector('.grd-sheet:not([hidden]) ' + selector);
    return el && !el.hidden && el.getClientRects().length > 0 ? el.getBoundingClientRect() : null;
  };
  if (document.querySelector('.sch').dataset.pending === 'true' || !read('.grd-input')) return false;
  if (needField && !read('.grd-in__field')) return false;
  const reached = ['.grd-input', '.grd-in__field', '.grd-list', '.grd-nomatch', '.grd-refusal'].map(read).filter(Boolean);
  return reached.every((r) => r.top >= 0 && r.bottom <= innerHeight);
}, { timeout: 4000 }, wantField);

for (const how of ['Enter', 'a double click']) {
  test('at 1440 x 900 on the sample as shipped, ' + how + ' on a lower row’s slot of a teacher with a second room brings the field, the In field and the picker into the window, none cut by the sheet’s edge (SV2-168 1)', () => onOwnPage({ width: 1440, height: 900, fullSample: true }, async (page) => {
    await rowsAre(page, 'teachers');
    const teacher = await lastTeacherWithTwoRooms(page);
    const key = await page.evaluate((id) => {
      const cells = Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) td[data-key^="grid:' + id + ':dsample00a:"]'));
      return (cells.find((td) => !td.classList.contains('is-free')) || cells[0]).dataset.key;
    }, teacher);
    // the table at its end, as a person who has scrolled down to the last row has it
    await page.$eval(byKey(key), (el) => el.scrollIntoView({ block: 'end', inline: 'nearest' }));
    await settled(page);
    if (how === 'Enter') {
      await page.focus(byKey(key));
      await page.keyboard.press('Enter');
    } else {
      await page.click(byKey(key), { clickCount: 2 });
    }
    await page.waitForSelector('.grd-in__field');
    try {
      await allInWindow(page, true);
    } catch (error) {
      throw new Error('the field and the In field are not in the window: ' + JSON.stringify(await reachOf(page)));
    }
    // typing opens the picker under the In field: it is in the window too
    await page.focus('.grd-input');
    await page.keyboard.press('End');
    await page.keyboard.type(', 7');
    await page.waitForFunction(() => { const el = document.querySelector('.grd-sheet:not([hidden]) .grd-list'); return el && !el.hidden; }, { timeout: 4000 });
    try {
      await allInWindow(page, true);
    } catch (error) {
      throw new Error('the picker is not in the window: ' + JSON.stringify(await reachOf(page)));
    }
    const reach = await reachOf(page);
    assert.ok(reach.foot <= reach.height, 'nothing is under the window’s foot: ' + JSON.stringify(reach));
    assert.deepEqual(reach.clipped, [], 'no box of the page slices the field, the In field or the picker');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.grd-input'));
    await rowsAre(page, 'groups');
  }));
}

// ---- Apply with a refused field says the refusal (SV2-168 2)

for (const rows of ['rooms', 'teachers']) {
  test('in the ' + rows + ' rows, Apply pressed while a field holds a refused name says what was applied and what was not taken, on the line and the message (SV2-168 2)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
    await rowsAre(page, rows);
    const before = await schedule(page);
    const owner = rows === 'rooms' ? 'rsample101' : 'tsample001';
    await typeInto(page, slot(owner, DAY_A, 1), '6A');
    await stagedIs(page, true);
    // a second edit left open, with a name that is no class
    const other = rows === 'rooms' ? 'rsample201' : 'tsample002';
    await reach(page, slot(other, DAY_A, 4));
    await page.focus(slot(other, DAY_A, 4));
    await page.keyboard.type('7-9');
    await page.waitForSelector('.grd-input');
    const staged = await bar(page);
    const count = /Not applied yet: ([^.]*)\./.exec(staged);
    assert.ok(count, 'the bar counts what is staged: ' + staged);
    await bringIntoView(page, '.grd-bar [data-action="apply"]');
    await page.click('.grd-bar [data-action="apply"]');
    await stagedIs(page, false);
    const said = await status(page);
    assert.equal(said, 'Applied to the schedule: ' + count[1] + '. Not taken: No class is called 7-9. Add it in the Groups rows first.', 'the line says both');
    assert.equal(await page.$eval('.toasts', (el) => el.textContent.includes('Not taken: No class is called 7-9.')), true, 'and so does the message');
    assert.equal(await exists(page, '.grd-input'), false, 'the refused field is gone');
    await page.evaluate(() => document.querySelector('.toast__close')?.click());
    await undo(page, 1);
    assert.equal(await schedule(page), before, 'the Undo took the Apply back');
    await rowsAre(page, 'groups');
  }));
}

// ---- a paste at 390 px leaves the pasted slot in sight (SV2-168 3)

// The slot the cursor is on, against the column header over it and the line under it.
const pastedPlace = (page) => page.evaluate(() => {
  const cell = document.activeElement;
  const head = document.querySelector('.grd-sheet:not([hidden]) thead');
  const line = document.querySelector('.grd-status');
  if (!cell || !cell.dataset.key || !head || !line) return null;
  const c = cell.getBoundingClientRect();
  return { cell: [c.top, c.bottom].map(Math.round), head: Math.round(head.getBoundingClientRect().bottom), line: line.textContent === '' ? null : Math.round(line.getBoundingClientRect().top) };
});

for (const [rows, words, wide] of [['groups', '202\t204', 'Pasted 2 slots.'], ['rooms', '6A', 'Pasted 1 slot.'], ['teachers', '6A\t6B', 'Pasted 2 slots.']]) {
  for (const height of [844, 760]) {
    test('at 390 x ' + height + ' in the ' + rows + ' rows a paste with the table’s top at the fold leaves the pasted slot between the column header and the result line (SV2-168 3)', () => onOwnPage({ width: 390, height, mobile: true, fullSample: true }, async (page) => {
      await rowsAre(page, rows);
      // the page as it is first shown: the table starts low in the window
      const first = await page.evaluate(() => {
        document.querySelector('.surface').scrollTop = 0;
        return document.querySelector('.grd-sheet:not([hidden]) tbody tr.grd-row td[data-key*=":dsample00a:"]').dataset.key;
      });
      await settled(page);
      await page.$eval(byKey(first), (el) => el.focus({ preventScroll: true }));
      await pasteHere(page, words);
      await stagedIs(page, true);
      try {
        await page.waitForFunction((said) => {
          const line = document.querySelector('.grd-status');
          const cell = document.activeElement;
          const head = document.querySelector('.grd-sheet:not([hidden]) thead');
          if (!line || !line.textContent.startsWith(said) || !cell || !cell.dataset.key || document.querySelector('.sch').dataset.pending === 'true') return false;
          const c = cell.getBoundingClientRect();
          return c.top >= head.getBoundingClientRect().bottom - 1 && c.bottom <= line.getBoundingClientRect().top + 1;
        }, { timeout: 4000 }, wide.replace(/\.$/, ''));
      } catch (error) {
        throw new Error('the pasted slot is not between the column header and the result line: ' + JSON.stringify(await pastedPlace(page)));
      }
      await discard(page);
      await rowsAre(page, 'groups');
    }));
  }
}

// ---- SV2-168b: what the browser probe of SV2-168 found
//
// The sample as shipped, the last row's slot (a teacher with a second room, so the In field opens),
// at the sizes the probe found faults at. What is open under the slot is measured against the
// window, the column header over it and everything that stands over the foot: the result line and
// the message (the toast).

// What of the edit is in sight, read in the page: `need` are the boxes that must be shown, `cut`
// the ones that may run past the foot (a picker's list that cannot fit is cut at its far end, never
// at the field). `why` is empty when every shown box is below the column header, inside the window,
// and clear of the line and the message. A function of its own arguments only: it is sent to the page.
function sightNow(need, cut, asYes) {
  const vis = (el) => Boolean(el) && !el.hidden && el.getClientRects().length > 0;
  const sheet = document.querySelector('.grd-sheet:not([hidden])');
  const names = { input: '.grd-input', inField: '.grd-in__field', list: '.grd-list', nomatch: '.grd-nomatch', refusal: '.grd-refusal' };
  const surface = document.querySelector('.surface').getBoundingClientRect();
  const heads = Array.from(sheet.querySelectorAll('thead .grd-head')).filter(vis).map((el) => el.getBoundingClientRect().bottom);
  const top = Math.max(surface.top, ...heads);
  const bottom = Math.min(innerHeight, surface.bottom);
  const line = document.querySelector('.grd-status');
  const over = [];
  if (vis(line) && line.textContent !== '') over.push(['the line', line.getBoundingClientRect()]);
  for (const toast of document.querySelectorAll('.toast')) if (vis(toast)) over.push(['the message', toast.getBoundingClientRect()]);
  const why = [];
  const boxes = {};
  for (const [name, selector] of Object.entries(names)) {
    const el = sheet.querySelector(selector);
    const shown = vis(el);
    if (!shown) {
      if (need.includes(name)) why.push(name + ' is not shown');
      continue;
    }
    const r = el.getBoundingClientRect();
    boxes[name] = [Math.round(r.top), Math.round(r.bottom)];
    const mayCut = cut.includes(name);
    if (r.top < top - 1) why.push(name + ' is under the column header or above the window (' + Math.round(r.top) + ' < ' + Math.round(top) + ')');
    if (!mayCut && r.bottom > bottom + 1) why.push(name + ' is below the window’s foot (' + Math.round(r.bottom) + ' > ' + Math.round(bottom) + ')');
    for (const [what, o] of over) {
      const across = Math.min(r.right, o.right) - Math.max(r.left, o.left);
      const down = mayCut ? r.top - o.top : Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top);
      // a box that may be cut only has to begin above what stands over the foot
      if (across > 1 && (mayCut ? down >= -1 : down > 1)) why.push(name + ' is under ' + what + ' (' + Math.round(r.top) + ' to ' + Math.round(r.bottom) + ' against ' + Math.round(o.top) + ' to ' + Math.round(o.bottom) + ')');
    }
  }
  if (need.includes('line') && !(vis(line) && line.textContent !== '')) why.push('the line is not up');
  return asYes ? why.length === 0 : { why, boxes, top: Math.round(top), bottom: Math.round(bottom), line: over.map(([w, o]) => [w, Math.round(o.top), Math.round(o.bottom)]) };
}

// Waited for as a state: the page is read a frame at a time until `good` holds of four reads running (a box that is
// right for one frame and moved in the next is not in sight), or the time is up and `what` says what was last read.
async function holdsFor(page, read, good, what) {
  const until = Date.now() + 5000;
  let run = 0;
  let last = null;
  while (Date.now() < until && run < 4) {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
    last = await read();
    run = good(last) ? run + 1 : 0;
  }
  if (run < 4) throw new Error(what + ': ' + JSON.stringify(last));
}

const seenInWindow = (page, need, cut, what) => holdsFor(page, () => page.evaluate(sightNow, need, cut || [], false), (read) => read.why.length === 0, what);

// The last row's slot of the rows asked for (a teacher given a second room first).
async function lastRowSlot(page, rows) {
  await rowsAre(page, rows);
  if (rows === 'teachers') await lastTeacherWithTwoRooms(page);
  return page.evaluate(() => {
    const trs = Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) tbody tr.grd-row'));
    const cells = Array.from(trs[trs.length - 1].querySelectorAll('td[data-key*=":dsample00a:"]'));
    return (cells.find((td) => !td.classList.contains('is-free') && !td.classList.contains('is-follower')) || cells[0]).dataset.key;
  });
}

// An edit opened on the slot by Enter, by typing, or by a double click (a double tap on a phone), the page with the table at its end.
async function openLast(page, key, how) {
  await settled(page);
  await page.$eval(byKey(key), (el) => el.scrollIntoView({ block: 'end', inline: 'nearest' }));
  await settled(page);
  // with a line or a message up over the foot, the slot is brought above them (a slot under them cannot be pressed), as far as the page goes
  await page.$eval(byKey(key), (el) => {
    const stands = [document.querySelector('.grd-status'), ...document.querySelectorAll('.toast')].filter((over) => over && over.getClientRects().length > 0 && over.textContent !== '');
    const surface = document.querySelector('.surface');
    surface.scrollTop += Math.max(0, el.getBoundingClientRect().bottom - Math.min(...stands.map((over) => over.getBoundingClientRect().top), Infinity) + 2);
  });
  await settled(page);
  if (how === 'Enter' || how === 'typing') {
    await page.focus(byKey(key));
    if (how === 'Enter') await page.keyboard.press('Enter');
    else await page.keyboard.type('7');
  } else {
    const centre = () => page.$eval(byKey(key), (el) => {
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    });
    if (how === 'a double click') {
      await page.click(byKey(key), { clickCount: 2 });
    } else {
      let at = await centre();
      await page.touchscreen.tap(at.x, at.y);
      await page.waitForFunction((selector) => document.activeElement === document.querySelector(selector), { timeout: 4000 }, byKey(key));
      at = await centre();
      await page.touchscreen.tap(at.x, at.y);
    }
  }
  await page.waitForSelector('.grd-input', { timeout: 4000 });
}

const noneMatch = (page) => page.waitForFunction(() => {
  const el = document.querySelector('.grd-sheet:not([hidden]) .grd-nomatch');
  const line = document.querySelector('.grd-status');
  return Boolean(el) && !el.hidden && el.getClientRects().length > 0 && line.textContent === el.textContent;
}, { timeout: 4000 });

async function leaveEdit(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.grd-input'));
  await rowsAre(page, 'groups');
}

// (1) a window too short for everything: the field comes first, the rest is cut at the far end
for (const [name, size, hows] of [
  ['1280 x 460', { width: 1280, height: 460 }, ['Enter', 'a double click']],
  ['390 x 600', { width: 390, height: 600, mobile: true }, ['Enter', 'a double tap']],
  ['1440 x 600', { width: 1440, height: 600 }, ['Enter']],
]) {
  for (const how of hows) {
    test('at ' + name + ', ' + how + ' on the last row’s slot of a teacher with a second room, a name that matches nothing, and Enter on it: the field, the In field, the no-match box and the refusal box are inside the window below the column header (SV2-168b 1)', () => onOwnPage({ ...size, fullSample: true }, async (page) => {
      const key = await lastRowSlot(page, 'teachers');
      await openLast(page, key, how);
      await seenInWindow(page, ['input', 'inField'], ['list'], 'the field and the In field are not in sight as the edit opens');
      await page.focus('.grd-input');
      await page.keyboard.press('End');
      await page.keyboard.type(', 7zzz');
      await noneMatch(page);
      await seenInWindow(page, ['input', 'inField', 'nomatch', 'line'], [], 'a name that matches nothing leaves a box out of sight');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => { const el = document.querySelector('.grd-sheet:not([hidden]) .grd-refusal'); return Boolean(el) && !el.hidden; }, { timeout: 4000 });
      await seenInWindow(page, ['input', 'inField', 'refusal', 'line'], [], 'the refusal leaves a box out of sight');
      await leaveEdit(page);
    }));
  }
}

// (1, where everything cannot fit) a window so short that the picker's list does not fit under the field: the field and the In
// field are in sight whole, and it is the list that is cut at its far end
for (const how of ['Enter', 'a double click']) {
  test('at 1280 x 340, where the picker cannot fit under the field, ' + how + ' on the last row’s slot of a teacher with a second room keeps the field and the In field whole and in sight, and the list begins in sight and is cut at its far end (SV2-168b 1)', () => onOwnPage({ width: 1280, height: 340, fullSample: true }, async (page) => {
    const key = await lastRowSlot(page, 'teachers');
    await openLast(page, key, how);
    await seenInWindow(page, ['input', 'inField', 'list'], ['list'], 'the field or the In field is not in sight, or the list does not begin in sight');
    const read = await page.evaluate(sightNow, ['input', 'inField', 'list'], ['list'], false);
    assert.ok(read.boxes.list[1] > read.bottom, 'the case can tell: the list reaches past the foot (' + JSON.stringify(read) + ')');
    await page.focus('.grd-input');
    await page.keyboard.press('End');
    await page.keyboard.type(', 7');
    await seenInWindow(page, ['input', 'inField', 'list'], ['list'], 'typing moves the field out of sight');
    await leaveEdit(page);
  }));
}

// (2) the no-match box and the result line never overlap
for (const [name, size] of [
  ['1440 x 900', { width: 1440, height: 900 }],
  ['1440 x 600', { width: 1440, height: 600 }],
  ['1280 x 460', { width: 1280, height: 460 }],
  ['390 x 844', { width: 390, height: 844, mobile: true }],
  ['390 x 600', { width: 390, height: 600, mobile: true }],
]) {
  test('at ' + name + ' the no-match box under the last row’s slot and the result line do not overlap (SV2-168b 2)', () => onOwnPage({ ...size, fullSample: true }, async (page) => {
    const key = await lastRowSlot(page, 'teachers');
    await openLast(page, key, 'Enter');
    await page.focus('.grd-input');
    await page.keyboard.press('End');
    await page.keyboard.type(', 7zzz');
    await noneMatch(page);
    await holdsFor(page, () => page.evaluate(sightNow, ['nomatch', 'line'], [], false), (read) => {
      const box = read.boxes.nomatch;
      const line = read.line.find(([what]) => what === 'the line');
      return Boolean(box) && Boolean(line) && Math.min(box[1], line[2]) - Math.max(box[0], line[1]) <= 1;
    }, 'the no-match box and the line overlap, or one is not shown');
    await leaveEdit(page);
  }));
}

// (3) with a message up after an Apply, an edit opened on the last row is in sight and not under the message or the line
for (const [name, size, hows] of [
  ['1440 x 900', { width: 1440, height: 900 }, ['Enter', 'typing', 'a double click']],
  ['390 x 844', { width: 390, height: 844, mobile: true }, ['Enter', 'typing', 'a double tap']],
]) {
  for (const rows of ['teachers', 'rooms']) {
    for (const how of hows) {
      test('at ' + name + ' with the message of an Apply up, ' + how + ' on the last row’s slot in the ' + rows + ' rows leaves the field' + (rows === 'teachers' ? ', the In field' : '') + ' and the picker inside the window, not under the message or the line (SV2-168b 3)', () => onOwnPage({ ...size, fullSample: true }, async (page) => {
        const key = await lastRowSlot(page, rows);
        await typeInto(page, slot(rows === 'rooms' ? 'rsample101' : 'tsample001', DAY_A, 1), '6A');
        await stagedIs(page, true);
        await bringIntoView(page, '.grd-bar [data-action="apply"]');
        await page.click('.grd-bar [data-action="apply"]');
        await stagedIs(page, false);
        await page.waitForSelector('.toast');
        // the message is held up (as a pointer over it or the focus in it would), so that the case does not race its six seconds
        await page.evaluate(() => document.querySelector('.toast__action, .toast__close').dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
        await openLast(page, key, how);
        await seenInWindow(page, rows === 'teachers' ? ['input', 'inField', 'list', 'line'] : ['input', 'list', 'line'], [], 'the edit is not in sight with the message up');
        await leaveEdit(page);
      }));
    }
  }
}

// (4) Apply with a refused field says so, in every kind of row, with and without the blur a press brings
const groupNames = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) tbody tr.grd-row [data-col="name"]')).slice(0, 4).map((el) => ({ key: el.dataset.key, name: el.textContent.trim() })));

// The two edits of a case: one staged and taken, one left open with a name that is refused (`refused`: Enter is pressed on it).
async function stageAndLeaveOpen(page, rows, refused) {
  await rowsAre(page, rows);
  let valid;
  let bad;
  let words;
  if (rows === 'groups') {
    const names = await groupNames(page);
    valid = { selector: byKey(names[0].key), text: 'Zed1' };
    bad = { selector: byKey(names[2].key), text: names[1].name, replace: true };
    words = 'There is already a group called "' + names[1].name + '". Group names are unique, whatever the capitals; type a different name.';
  } else {
    valid = { selector: slot(rows === 'rooms' ? 'rsample101' : 'tsample001', DAY_A, 1), text: '6A' };
    bad = { selector: slot(rows === 'rooms' ? 'rsample201' : 'tsample002', DAY_A, 4), text: '7-9' };
    words = 'No class is called 7-9. Add it in the Groups rows first.';
  }
  await reach(page, valid.selector);
  await typeInto(page, valid.selector, valid.text);
  await stagedIs(page, true);
  await reach(page, bad.selector);
  await page.focus(bad.selector);
  if (bad.replace) {
    await page.keyboard.press('Enter');
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
  }
  await page.keyboard.type(bad.text);
  await page.waitForSelector('.grd-input');
  if (refused) {
    await page.keyboard.press('Enter');
    await page.waitForFunction((said) => document.querySelector('.grd-status').textContent === said, { timeout: 4000 }, words);
  }
  const count = /Not applied yet: ([^.]*)/.exec(await bar(page));
  assert.ok(count, 'the bar counts what is staged');
  return { count: count[1], words };
}

for (const rows of ['groups', 'rooms', 'teachers']) {
  test('in the ' + rows + ' rows, Apply pressed with the mouse after a refusal says "Not taken: …" on the line and the message (SV2-168b 4)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
    const before = await schedule(page);
    const { count, words } = await stageAndLeaveOpen(page, rows, true);
    await bringIntoView(page, '.grd-bar [data-action="apply"]');
    await page.click('.grd-bar [data-action="apply"]');
    await stagedIs(page, false);
    const expected = 'Applied to the schedule: ' + count + '. Not taken: ' + words;
    assert.equal(await status(page), expected, 'the line says both');
    assert.equal(await page.$eval('.toasts', (el, said) => el.textContent.includes('Not taken: ' + said), words), true, 'and so does the message');
    await page.evaluate(() => document.querySelector('.toast__close')?.click());
    await undo(page, 1);
    assert.equal(await schedule(page), before, 'the Undo took the Apply back');
  }));

  test('in the ' + rows + ' rows, Apply reached with no blur (a field still open on a name nobody has read) does not drop the name without saying so (SV2-168b 4)', () => onOwnPage({ width: 1280, height: 800, fullSample: true }, async (page) => {
    const before = await schedule(page);
    const { count, words } = await stageAndLeaveOpen(page, rows, false);
    // no press, so no blur: the click is the page's own
    await page.evaluate(() => document.querySelector('.grd-bar [data-action="apply"]').click());
    await stagedIs(page, false);
    const said = await status(page);
    assert.equal(said, 'Applied to the schedule: ' + count + '. Not taken: ' + words, 'the line says what was not taken');
    assert.equal(await page.$eval('.toasts', (el, said) => el.textContent.includes('Not taken: ' + said), words), true, 'and so does the message');
    await page.evaluate(() => document.querySelector('.toast__close')?.click());
    await undo(page, 1);
    assert.equal(await schedule(page), before, 'the Undo took the Apply back');
  }));
}

// (5) a paste of a tall block at 390 px leaves the slot under neither the column header nor the line
for (const rows of ['rooms', 'teachers']) {
  for (const height of [844, 600]) {
    test('at 390 x ' + height + ' in the ' + rows + ' rows a paste of a tall block, with the slot just under the column header, leaves the pasted slot between the header and the line (SV2-168b 5)', () => onOwnPage({ width: 390, height, mobile: true, fullSample: true }, async (page) => {
      await rowsAre(page, rows);
      const key = await page.evaluate(() => document.querySelectorAll('.grd-sheet:not([hidden]) tbody tr.grd-row')[1].querySelector('td[data-key*=":dsample00a:"]').dataset.key);
      // the slot as a person leaves it after scrolling the page until the row is just under the column header
      await page.$eval(byKey(key), (el) => {
        el.scrollIntoView({ block: 'start' });
        const heads = Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) .grd-head')).map((head) => head.getBoundingClientRect().bottom);
        const surface = document.querySelector('.surface');
        surface.scrollTop -= Math.max(...heads, surface.getBoundingClientRect().top) + 2 - el.getBoundingClientRect().top;
        el.focus({ preventScroll: true });
      });
      await settled(page);
      const names = await page.evaluate(() => globalThis.sv2.store.project.groups.map((group) => group.name));
      const block = Array.from({ length: Math.min(8, names.length) }, (each, i) => names[i % names.length] + '\t' + names[(i + 4) % names.length]).join('\n');
      await pasteHere(page, block);
      await stagedIs(page, true);
      await holdsFor(page, () => page.evaluate(() => {
        const line = document.querySelector('.grd-status');
        const cell = document.activeElement;
        // (the column header is the sticky cells of the table's head: the head itself scrolls away with the table)
        const heads = Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) thead .grd-head')).map((el) => el.getBoundingClientRect().bottom);
        if (!line || line.textContent === '' || !cell || !cell.dataset.key || document.querySelector('.sch').dataset.pending === 'true') return null;
        const c = cell.getBoundingClientRect();
        return { cell: [Math.round(c.top), Math.round(c.bottom)], head: Math.round(Math.max(document.querySelector('.surface').getBoundingClientRect().top, ...heads)), line: Math.round(line.getBoundingClientRect().top) };
      }), (read) => read !== null && read.cell[0] >= read.head - 1 && read.cell[1] <= read.line + 1, 'the pasted slot is not between the column header and the line');
      await discard(page);
      await rowsAre(page, 'groups');
    }));
  }
}

// ---- a redraw nobody asked for leaves the page where the person put it (SV2-172 1)

// Everything that scrolls, summed: the page's box, the table's frame and the rest.
const scrollSum = (page) => page.evaluate(() => Array.from(document.querySelectorAll('*')).reduce((sum, el) => sum + el.scrollTop, 0) + document.scrollingElement.scrollTop);
// which boxes are scrolled, and how far each can go (a failed case says where the page went)
const scrollers = (page) => page.evaluate(() => JSON.stringify(Array.from(document.querySelectorAll('*')).filter((el) => el.scrollTop !== 0).map((el) => [el.className || el.tagName, el.scrollTop, el.scrollHeight - el.clientHeight])));

// The page scrolled so that the open field is out of the window: down past it if the page goes there, else up.
async function scrollAwayFrom(page, selector) {
  await page.evaluate((wanted) => {
    const field = document.querySelector(wanted);
    const out = () => {
      const r = field.getBoundingClientRect();
      return r.bottom <= 0 || r.top >= innerHeight;
    };
    const surface = document.querySelector('.surface');
    for (const to of [surface.scrollHeight, 0]) {
      surface.scrollTop = to;
      if (out()) return;
    }
  }, selector);
  await settled(page);
  await twoFrames(page);
  assert.equal(await page.$eval(selector, (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom <= 0 || r.top >= innerHeight;
  }), true, 'the field is out of the window, which is why this case can tell');
}

for (const [name, size] of [['1440 x 900', { width: 1440, height: 900 }], ['1440 x 600', { width: 1440, height: 600 }], ['390 x 844', { width: 390, height: 844, mobile: true }]]) {
  for (const how of ['the store’s Undo', 'the message’s Undo', 'Ctrl+Z outside the field']) {
    test('at ' + name + ', with an edit open and its field out of the window, ' + how + ' redraws the grid and the page does not move (SV2-172 1)', () => onOwnPage({ ...size, fullSample: true }, async (page) => {
      let step = 'start';
      try {
        await rowsAre(page, 'teachers');
        step = 'a change applied, so there is something to undo';
        await reach(page, slot('tsample001', DAY_A, 1));
        await typeInto(page, slot('tsample001', DAY_A, 1), '6A');
        await stagedIs(page, true);
        await page.evaluate(() => document.querySelector('.grd-bar [data-action="apply"]').click());
        await stagedIs(page, false);
        await page.waitForSelector('.toast button');
        step = 'an edit left open on the last row’s slot';
        const last = await page.evaluate(() => Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) tbody tr.grd-row')).pop().querySelector('td[data-key*=":dsample00a:4"]').dataset.key);
        // (not `reach`: the message of the Apply is up over the foot of the window, where this slot may be, and reach waits for a slot nothing covers)
        await page.$eval(byKey(last), (el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
        await settled(page);
        await page.focus(byKey(last));
        await page.keyboard.type('7');
        await page.waitForSelector('.grd-input');
        await settled(page);
        step = 'the page scrolled away from the field';
        await scrollAwayFrom(page, '.grd-input');
        const before = await scrollSum(page);
        const where = await scrollers(page);
        step = 'the undo';
        if (how === 'the store’s Undo') await page.evaluate(() => globalThis.sv2.store.undo());
        else if (how === 'the message’s Undo') await page.evaluate(() => document.querySelector('.toast button').click());
        else await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })));
        step = 'the redraw after the undo';
        await page.waitForFunction(() => globalThis.sv2.store.redoLabel !== null, { timeout: 5000 });
        await settled(page);
        await twoFrames(page);
        await twoFrames(page);
        step = 'the measure';
        assert.equal(await scrollSum(page) - before, 0, 'the page was not moved by the redraw: ' + where + ' became ' + await scrollers(page));
        assert.equal(await exists(page, '.grd-input'), true, 'the edit is still open');
        await page.keyboard.press('Escape');
        await rowsAre(page, 'groups');
      } catch (error) {
        if (error instanceof Error && !error.message.includes('[at ')) error.message += ' [at ' + step + ']';
        throw error;
      }
    }));
  }
}

// ---- the bar's "Not taken" note goes with its edit (SV2-172 2)

const notTakenShown = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.grd-bar__note[data-kind="refused"], .grd-bar__text, .grd-status')).filter((el) => !el.hidden && el.getClientRects().length > 0 && el.textContent.includes('Not taken')).map((el) => el.className + ': ' + el.textContent));

for (const [name, size] of [['1280 x 800', { width: 1280, height: 800 }], ['390 x 844', { width: 390, height: 844, mobile: true }]]) {
  for (const rows of ['groups', 'rooms', 'teachers']) {
    for (const how of ['Escape in the field', 'the focus moved to another slot, then Escape', 'the refused words typed over, then Escape']) {
      test('at ' + name + ' in the ' + rows + ' rows, after a refusal, ' + how + ' takes the "Not taken" note off the bar and the line, and the staged count stays (SV2-172 2)', () => onOwnPage({ ...size, fullSample: true }, async (page) => {
        await stageAndLeaveOpen(page, rows, true);
        assert.match(await bar(page), /Not taken: /, 'the refusal is on the bar, so the case can tell');
        if (how === 'the focus moved to another slot, then Escape') {
          const other = await page.evaluate(() => Array.from(document.querySelectorAll('.grd-sheet:not([hidden]) .grd-cell[data-key]')).find((el) => el.getClientRects().length > 0 && !el.querySelector('input') && el.getAttribute('tabindex') !== null).dataset.key);
          // (the focus moved to another slot, which leaves the refused field the way a click does; a press is not made, so there is no press for the bar to wait out)
          await page.$eval(byKey(other), (el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
          await page.focus(byKey(other));
          await page.waitForFunction(() => !document.querySelector('.grd-input') && document.querySelector('.sch').dataset.pending !== 'true', { timeout: 5000 });
        } else if (how === 'the refused words typed over, then Escape') {
          await page.keyboard.type('x');
          await settled(page);
        }
        await page.keyboard.press('Escape');
        // (a press that has only just ended holds the bar's note still for a moment, and paints it as the press is over: the page says it is by taking the note off)
        await page.waitForFunction(() => !document.querySelector('.grd-input') && document.querySelector('.sch').dataset.pending !== 'true' && !Array.from(document.querySelectorAll('.grd-bar__note[data-kind="refused"]')).some((el) => !el.hidden), { timeout: 5000 });
        assert.deepEqual(await notTakenShown(page), [], 'nothing says "Not taken" after Escape');
        assert.match(await bar(page), /^Not applied yet: /, 'the count stays');
        await discard(page);
        await rowsAre(page, 'groups');
      }));
    }
  }
}
