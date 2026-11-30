// Finding things, in a real browser: node test/browser/search.mjs
//
// The search box in the top bar finds rooms by number, teacher, subject and
// label on every floor, is worked by keys alone, and choosing a result goes
// to the floor, brings the room to the middle and marks it. The same happens
// for the address #building/<floorId>?room=<roomId>, which the Schedule
// section's "Show" uses.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

import { openPlanner, go, loadModule } from './harness.mjs';
import { planReady, state, floorIs } from './draw-pointer.mjs';

let session;
let page;

const text = (selector) => page.$eval(selector, (el) => el.textContent);
const project = () => page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project)));
// the results; the "And n more" row is an option too, but a disabled one (SV2-159)
const options = () => page.$$eval('#search-results [role="option"]:not([aria-disabled="true"])', (all) => all.map((each) => each.textContent));
// the list, or the line that stands where it would be when nothing is found
const listOpen = () => page.evaluate(() => !document.getElementById('search-results').hidden || !document.getElementById('search-results-none').hidden);

async function roomNumbered(number) {
  const now = await project();
  for (const floor of now.building.floors) {
    const room = floor.spaces.find((space) => space.kind === 'room' && space.number === number);
    if (room) return { ...room, floorId: floor.id, floorName: floor.name, width: floor.width };
  }
  throw new Error('no room ' + number);
}

// What the plan shows of a room: is it selected, marked, and in the middle?
function shown(room) {
  return page.evaluate((wanted) => {
    const editor = document.querySelector('.bld').editor;
    const xs = wanted.cells.map((cell) => cell % wanted.width);
    const ys = wanted.cells.map((cell) => Math.floor(cell / wanted.width));
    const middle = editor.view.toCell(editor.view.width / 2, editor.view.height / 2);
    return {
      floorId: editor.floor.id,
      selection: editor.selection.slice(),
      marked: editor.finder.marked ? editor.finder.marked.cells.slice().sort((a, b) => a - b) : null,
      offX: Math.abs(middle.x - (Math.min(...xs) + Math.max(...xs) + 1) / 2),
      offY: Math.abs(middle.y - (Math.min(...ys) + Math.max(...ys) + 1) / 2),
    };
  }, room);
}

async function assertShown(room) {
  await page.waitForFunction((id) => document.querySelector('.bld') && document.querySelector('.bld').editor.selection[0] === id, { timeout: 5000 }, room.id);
  const seen = await shown(room);
  assert.equal(seen.floorId, room.floorId, 'the floor did not change to the room\'s');
  assert.deepEqual(seen.selection, [room.id]);
  assert.deepEqual(seen.marked, room.cells.slice().sort((a, b) => a - b), 'the room is not marked');
  assert.ok(seen.offX < 0.01 && seen.offY < 0.01, 'the room is not in the middle of the window: ' + seen.offX + ', ' + seen.offY);
}

async function type(words) {
  await page.click('#search', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.keyboard.type(words);
}

before(async () => {
  session = await openPlanner({ hash: '#project' });
  page = session.page;
  await page.waitForSelector('#search[data-search="ready"]');
});

after(async () => {
  if (session) await session.close();
});

test('the search box is a combobox with a list of its own, closed until something is typed', async () => {
  assert.equal(await page.$eval('#search', (el) => [el.getAttribute('role'), el.getAttribute('aria-expanded'), el.getAttribute('aria-controls')].join(' ')), 'combobox false search-results');
  assert.equal(await page.$eval('#search-results', (el) => el.getAttribute('role') + ':' + el.hidden), 'listbox:true');
});

test('from another section, a room number finds the room, and Enter goes to its floor, puts it in the middle and marks it', async () => {
  const room = await roomNumbered('203');
  await type('203');
  assert.equal(await listOpen(), true);
  assert.equal(await page.$eval('#search', (el) => el.getAttribute('aria-expanded')), 'true');
  const found = await options();
  assert.equal(found.length, 1);
  assert.match(found[0], /^Room 203 .*Floor 2$/);
  assert.equal(await page.$eval('#search', (el) => el.getAttribute('aria-activedescendant')), 'search-results-0');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.surface__layout').dataset.section === 'building');
  await planReady(page);
  assert.equal((await state(page)).hash, '#building/' + room.floorId + '?room=' + room.id);
  await assertShown(room);
  assert.equal(await page.$eval('#search', (el) => el.value), '', 'the box kept what was typed');
  assert.equal(await listOpen(), false);
  assert.equal(await text('#inspector-title'), 'Room 203');
  assert.equal(await text('.bld-floors__tab[aria-selected="true"] .bld-floors__name'), 'Floor 2');
});

test('a teacher\'s name finds their room on another floor, and the arrow keys move through the list', async () => {
  const now = await project();
  const room = await roomNumbered('101');
  const teacher = now.teachers.find((each) => each.id === room.teacherIds[0]);
  await type('m');
  const many = await options();
  assert.ok(many.length > 2, 'one letter found ' + many.length);
  // "And n more" is an option that cannot be chosen, never a presentation item in the listbox (SV2-159)
  assert.deepEqual(await page.$$eval('#search-results > li', (all) => all.filter((el) => el.getAttribute('role') !== 'option').length), 0);
  assert.equal(await page.$$eval('#search-results [aria-disabled="true"]', (all) => all.length), many.length === 12 ? 1 : 0);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.$eval('#search', (el) => el.getAttribute('aria-activedescendant')), 'search-results-1');
  assert.equal(await page.$$eval('#search-results [aria-selected="true"]', (all) => all.map((each) => each.id).join()), 'search-results-1');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.$eval('#search', (el) => el.getAttribute('aria-activedescendant')), 'search-results-' + (many.length - 1), 'Up from the first did not go to the last');
  assert.equal((await state(page)).floor, 'Floor 2', 'the arrows moved something other than the list');

  await type(teacher.name.split(' ').pop().toUpperCase());
  const found = await options();
  assert.equal(found.length, 1);
  assert.ok(found[0].startsWith('Room 101') && found[0].includes(teacher.name));
  await page.keyboard.press('Enter');
  await floorIs(page, 'Floor 1');
  await assertShown(room);
});

test('a subject and an other space\'s label are found, and a result is chosen with the pointer', async () => {
  const now = await project();
  const room = await roomNumbered('101');
  const subject = now.subjects.find((each) => each.id === room.subjectId);
  await type(subject.name);
  assert.ok((await options()).some((option) => option.startsWith('Room 101')), 'the subject did not find its room');
  let other = null;
  for (const floor of now.building.floors) {
    const space = floor.spaces.find((each) => each.kind === 'other' && each.label !== '');
    if (space && floor.id !== room.floorId) other = { ...space, floorId: floor.id, floorName: floor.name, width: floor.width };
  }
  if (!other) {
    const floor = now.building.floors[0];
    const space = floor.spaces.find((each) => each.kind === 'other' && each.label !== '');
    other = { ...space, floorId: floor.id, floorName: floor.name, width: floor.width };
  }
  await type(other.label);
  const at = await page.$eval('#search-results [role="option"]', (el) => {
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, label: el.firstChild.textContent };
  });
  assert.equal(at.label, other.label);
  await page.mouse.click(at.x, at.y);
  await assertShown(other);
});

test('Escape closes the list and keeps the focus and what was typed; nothing found is said in a sentence', async () => {
  await type('zzqq');
  assert.equal(await page.$('#search-results [role="option"]'), null);
  assert.equal(await text('#search ~ .picker__empty:not([hidden])'), 'No room or space in the building matches “zzqq”. Search looks at room numbers, teachers, subjects, wings and labels.');
  // nothing found is a paragraph beside the list, never an item in it (SV2-159)
  assert.deepEqual(await page.evaluate(() => {
    const list = document.getElementById('search-results');
    const input = document.getElementById('search');
    return { listHidden: list.hidden, items: list.children.length, expanded: input.getAttribute('aria-expanded'), described: input.getAttribute('aria-describedby'), tag: document.getElementById('search-results-none').tagName, inside: list.contains(document.getElementById('search-results-none')) };
  }), { listHidden: true, items: 0, expanded: 'false', described: 'search-results-none', tag: 'P', inside: false });
  await page.keyboard.press('Enter');
  assert.equal(await listOpen(), true, 'Enter on nothing closed the list');
  await page.keyboard.press('Escape');
  assert.equal(await listOpen(), false);
  assert.equal(await page.evaluate(() => document.activeElement.id + ':' + document.activeElement.value), 'search:zzqq');
  await page.keyboard.press('ArrowDown');
  assert.equal(await listOpen(), true, 'Down did not open the list again');
  await type('');
  assert.equal(await listOpen(), false);
});

test('the line that says nothing was found is as wide as the list and in its place, and a long word typed wraps inside it (SV2-159b)', async () => {
  const box = (id) => page.$eval('#' + id, (el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { left, top, width, height, spills: el.scrollWidth > el.clientWidth };
  });
  const still = (id) => page.$eval('#' + id, (el) => Promise.all(el.getAnimations().map((each) => each.finished)).then(() => {}));
  await type('10');
  await still('search-results');
  const list = await box('search-results');
  const remPx = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  assert.equal(list.width, 26 * remPx);
  await type('zzqq');
  const note = await box('search-results-none');
  assert.deepEqual([note.left, note.width], [list.left, list.width], 'the line is not where the list is, or not as wide');
  assert.ok(Math.abs(note.top - list.top) < 1, 'the line is not at the list\'s top');
  assert.ok(note.height < 6 * remPx, 'the line is ' + note.height + ' px tall');
  await page.$eval('#search', (el) => {
    el.value = 'z'.repeat(2000);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const long = await box('search-results-none');
  assert.deepEqual([long.width, long.spills], [list.width, false], 'a long word spills sideways');
  assert.ok(long.height <= 15 * remPx, 'a long word made the line ' + long.height + ' px tall');
  await type('');
});

test('Up and Down while nothing is found do not say it again, and a press of the "And n more" row keeps the focus and the list (SV2-159b)', async () => {
  await type('zzqq');
  await page.waitForFunction(() => document.getElementById('announcer').textContent === 'Nothing found.', { timeout: 5000 });
  await page.evaluate(() => {
    globalThis.saidAgain = 0;
    new MutationObserver(() => { globalThis.saidAgain += 1; }).observe(document.getElementById('announcer'), { childList: true, characterData: true, subtree: true });
  });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  // longer than the announcer takes to write a line
  await page.evaluate(() => new Promise((resolve) => { setTimeout(resolve, 400); }));
  assert.equal(await page.evaluate(() => globalThis.saidAgain), 0, 'the line was said again');
  assert.equal(await listOpen(), true);
  await type('m');
  const more = await page.$('#search-results-more');
  assert.ok(more, 'the case needs more results than the list shows');
  await more.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
  const at = await more.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  assert.equal(await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('#search-results-more')), at), true, 'the row is not under its own middle');
  await page.mouse.click(at.x, at.y);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'search', 'the press took the focus from the box');
  assert.equal(await page.$eval('#search-results', (el) => el.hidden), false, 'the press shut the list');
  await page.keyboard.press('Escape');
  await type('');
});

test('Ctrl+F from the plan goes to the box, and a tool letter typed there is a letter', async () => {
  await page.focus('#plan');
  const tool = (await state(page)).tool;
  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
  await page.keyboard.type('gym');
  assert.equal((await state(page)).tool, tool, 'a letter typed into the search box changed the tool');
  assert.equal((await options())[0].startsWith('Gym'), true);
  await page.keyboard.press('Enter');
  await assertShown(await roomNumbered('Gym'));
});

test('a name typed with markup in it is found and shown as text', async () => {
  const room = await roomNumbered('102');
  await page.evaluate(async (id) => {
    const actions = await import('./engine/actions.js');
    globalThis.sv2.store.apply(actions.setRoomFields, { roomId: id, number: 'Lab <img src=x onerror=alert(1)>' });
  }, room.id);
  await type('<img');
  assert.equal(await page.$eval('#search-results [role="option"] .bld-search__name', (el) => el.textContent), 'Lab <img src=x onerror=alert(1)>');
  assert.equal(await page.$('#search-results img'), null, 'a room\'s name was read as markup');
  await page.keyboard.press('Escape');
  await type('');
  await page.click('#undo');
});

test('the address #building/<floor>?room=<room> shows the room, from inside the section and on a fresh load', async () => {
  const room = await roomNumbered('303');
  const other = await roomNumbered('101');
  await go(page, '#building/' + other.floorId);
  await floorIs(page, other.floorName);
  await go(page, '#building/' + room.floorId + '?room=' + room.id);
  await assertShown(room);
  // the address stays as it was asked for, and a change to the project does not rewrite it
  await page.evaluate(async (id) => {
    const actions = await import('./engine/actions.js');
    globalThis.sv2.store.apply(actions.setRoomFields, { roomId: id, wing: 'Top' });
  }, room.id);
  assert.equal((await state(page)).hash, '#building/' + room.floorId + '?room=' + room.id);

  // a fresh load of that address: the room is shown once the plan has a size
  await page.goto('about:blank');
  await page.goto(session.url('#building/' + room.floorId + '?room=' + room.id), { waitUntil: 'load' });
  await planReady(page);
  await assertShown(room);
});

test('an address that names a room that is gone shows the floor and marks nothing, and one with the wrong floor still finds the room', async () => {
  const room = await roomNumbered('101');
  const second = (await project()).building.floors[1];
  await go(page, '#building/' + second.id + '?room=rnotthere0');
  await floorIs(page, second.name);
  assert.equal(await page.evaluate(() => document.querySelector('.bld').editor.finder.marked), null);
  assert.deepEqual((await state(page)).selection, []);
  await go(page, '#building/' + second.id + '?room=' + room.id);
  await assertShown(room);
});

test('Show on a trap across two floors marks the cells on both: the first floor comes up, the second shows its own when it is opened (SV2-94b)', async () => {
  await loadModule(page, 'buildingChecks', 'engine/building-checks.js');
  // Stairs A up only: Floor 2 and Floor 3 have no way back down
  const where = await page.evaluate(() => {
    const next = JSON.parse(JSON.stringify(globalThis.sv2.store.project));
    next.building.connections.find((each) => each.label === 'A').direction = 'ab';
    globalThis.sv2.store.replace(next);
    const finding = globalThis.sv2modules.buildingChecks.buildingChecks(next).find((each) => each.kind === 'one-way-trap');
    return finding ? finding.where : null;
  });
  assert.ok(where && where.floors && where.floors.length === 2, 'the finding names two trapped floors');
  const [first, second] = where.floors;
  await go(page, '#building/' + (await project()).building.floors[0].id);
  await planReady(page);
  // the overlay's lines on a floor: a recording stand-in for the canvas
  const marks = (floorId) => page.evaluate((id) => {
    const editor = document.querySelector('.bld').editor;
    const floor = editor.project.building.floors.find((each) => each.id === id);
    let lines = 0;
    const g = { beginPath() {}, moveTo() { lines += 1; }, lineTo() {}, stroke() {}, set lineCap(v) {}, set strokeStyle(v) {}, set lineWidth(v) {} };
    editor.finder.overlay(g, { x: 0, y: 0, size: 10 }, floor, { card: '#fff', accent: '#00f' });
    return lines;
  }, floorId);
  const seen = await page.evaluate((target) => {
    const editor = document.querySelector('.bld').editor;
    const ok = editor.show(target);
    return { ok, floor: editor.floor.id, all: editor.finder.markedFloors.map((each) => [each.floorId, each.cells.length]) };
  }, where);
  assert.equal(seen.ok, true);
  assert.equal(seen.floor, first.floorId, 'the first floor comes up');
  assert.deepEqual(seen.all, [[first.floorId, first.cells.length], [second.floorId, second.cells.length]], 'both floors are marked');
  assert.ok(await marks(first.floorId) > 0, 'the first floor draws its mark');
  assert.ok(await marks(second.floorId) > 0, 'the second floor draws its mark too');
  // the mark is as it was before when the finding names one floor only
  const single = await page.evaluate((target) => {
    const editor = document.querySelector('.bld').editor;
    editor.show({ floorId: target.floorId, cells: target.cells });
    return editor.finder.markedFloors.map((each) => each.floorId);
  }, { floorId: first.floorId, cells: first.cells });
  assert.deepEqual(single, [first.floorId]);
  assert.ok(await marks(second.floorId) === 0, 'and the second floor shows nothing');
  await page.evaluate(() => document.querySelector('.bld').editor.finder.clear());
  assert.deepEqual(await page.evaluate(() => document.querySelector('.bld').editor.finder.markedFloors), []);
});

test('after all of that the page has logged no error', () => {
  assert.deepEqual(session.problems(), { errors: [], blocked: [], shimmed: [] });
});
