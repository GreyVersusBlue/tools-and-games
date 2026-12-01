// What the W8 walk-through found in Movement, in a real browser: node test/browser/movement-w8-fixes.mjs
//
// SV2-157 (DESIGN 17.3, 17.4, 17.6, 17.7). Each case is one thing a person saw: a ring left on the map after a filter that
// matches nothing, "Nobody walks into" said of a room that is not the subject's, the first line of the crowd-aware lens
// naming the room, the teacher's Travel time table cut off, Show me not moving the map, the phone's first line running to
// five lines, the focus falling to the page after a link was used, the cell card's two counts that read alike, the legend
// pushed off the first screen, and the small ones (the teacher picker's empty line, the Going-to hint under the wrong
// control, the Routes line, the corridor sentence with nothing to point at, the Usual column, a Play that is off, the
// teacher chip). The school is the plain sample, the two-halls building where the lens moves groups, or the sample with a
// teacher in two rooms for several periods.
//
// Every wait is on a state the page sets: the section's `data-pending` gone and its state for the store's project, its
// `data-crowd` state, a control's box the same two frames running. Never a first paint and never a sleep.

import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { openPlanner, atRest, launch, startServer, loadModule } from './harness.mjs';
import { plainSchool } from '../engine/helpers.mjs';

const DESKTOP = { name: '1440', width: 1440, height: 900, phone: false };
const PHONE = { name: '390', width: 390, height: 844, phone: true };
const HALLORAN = 'tsample001';
const clone = (value) => JSON.parse(JSON.stringify(value));

let browser;
let server;

before(async () => {
  server = await startServer();
  browser = await launch();
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
});

// ---- the schools

// every second teacher given a second room, so there are teacher walks; no bell times and 30 s of passing time, so Ms. Halloran's walk is late
function late() {
  const project = clone(plainSchool());
  const rooms = project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room'));
  project.teachers.forEach((teacher, i) => {
    if (i % 2) return;
    const other = rooms[(i * 7 + 3) % rooms.length];
    if (!other || teacher.roomIds.includes(other.id)) return;
    teacher.roomIds.push(other.id);
    other.teacherIds = [...(other.teacherIds || []), teacher.id];
  });
  for (const dayType of project.dayTypes) if (dayType.own) dayType.bells = dayType.bells.map(() => ({ start: '', end: '' }));
  project.settings.defaultPassingSeconds = 30;
  return project;
}

// Ms. Halloran in two rooms in the same period, in four periods: four notes
function doubleBooked() {
  const project = late();
  const day = project.dayTypes[0].id;
  const [one, two] = project.groups;
  for (const period of [1, 2, 3, 4]) {
    for (const group of [one, two]) group.days[day][period] = { ...group.days[day][period], teacherIds: [HALLORAN] };
    one.days[day][period] = { ...one.days[day][period], room: project.groups[2].days[day][period].room };
    two.days[day][period] = { ...two.days[day][period], room: project.groups[3].days[day][period].room };
  }
  return project;
}

// Room 303 has no class on A Day
function emptied() {
  const project = clone(plainSchool());
  const day = project.dayTypes[0].id;
  for (const group of project.groups) {
    group.days[day] = group.days[day].map((slot) => (slot.room === 'rsample303' ? { ...slot, room: 'rsample302' } : slot));
  }
  return project;
}

// ---- the page

// What a reader left on this browser (the controls opened or folded, sv2:device) outlives a page, and a first visit is not one if an earlier
// case pressed Change: the key is taken out before each page opens (SV2-167)
async function forgetDevice() {
  const blank = await browser.newPage();
  try {
    await blank.goto(server.base + '/forget-device', { waitUntil: 'domcontentloaded' }).catch(() => {});
    await blank.evaluate(() => localStorage.removeItem('sv2:device'));
  } finally {
    await blank.close();
  }
}

async function open(size, school) {
  await forgetDevice();
  const session = await openPlanner({ hash: '#movement', theme: 'light', width: size.width, height: size.height, mobile: size.phone, browser, server });
  const { page } = session;
  if (school === 'halls') {
    await loadModule(page, 'halls', 'test/fixtures/buildings/two-halls.mjs');
    await page.evaluate(async () => {
      const { store } = globalThis.sv2;
      const next = globalThis.sv2modules.halls.twoHalls();
      next.settings.theme = store.project.settings.theme;
      store.replace(next);
      await store.derived.results().catch(() => null);
    });
  } else {
    await page.evaluate(async (next) => {
      const { store } = globalThis.sv2;
      next.settings.theme = store.project.settings.theme;
      store.replace(next);
      await store.derived.results().catch(() => null);
    }, school || clone(plainSchool()));
  }
  await settled(page);
  return session;
}

async function settled(page) {
  await page.waitForFunction(() => {
    const section = document.querySelector('.mov');
    if (!section || section.dataset.styled !== 'true' || section.dataset.pending === 'true' || !section.movement) return false;
    const movement = section.movement;
    return movement.state !== null && movement.state.results !== null && movement.state.project === globalThis.sv2.store.project && movement.view.width > 0;
  }, { timeout: 30000 });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function crowd(page, state) {
  await page.waitForFunction((wanted) => document.querySelector('.mov')?.dataset.crowd === wanted, { timeout: 60000 }, state);
  await settled(page);
}

const change = async (page, patch) => {
  await page.evaluate((next) => document.querySelector('.mov').movement.change(next), patch);
  await settled(page);
};
const line = (page) => page.$eval('#movement-line .mov-line__words', (el) => el.textContent.replace(/\s+/g, ' ').trim());
const text = (page, selector) => page.$eval(selector, (el) => el.textContent.replace(/\s+/g, ' ').trim());
const choice = (page) => page.evaluate(() => JSON.parse(JSON.stringify(document.querySelector('.mov').movement.choice)));

// the first line's height as a count of its own lines
const linesOfFirst = (page) => page.$eval('#movement-line .mov-line__words', (el) => {
  const style = getComputedStyle(el);
  return Math.round(el.getBoundingClientRect().height / parseFloat(style.lineHeight));
});

async function openControls(page) {
  const open = await page.$eval('[data-action="change"]', (el) => el.getAttribute('aria-expanded') === 'true');
  if (!open) await page.click('[data-action="change"]');
  await page.waitForFunction(() => !document.querySelector('.mov-controls').hidden);
  await settled(page);
}

async function inspectorTab(page, id) {
  const folded = await page.$eval('#inspector-toggle', (el) => el.getAttribute('aria-expanded') === 'false').catch(() => false);
  if (folded) await page.click('#inspector-toggle');
  await page.waitForSelector('#inspector [role="tab"][data-tab="' + id + '"]');
  await page.click('#inspector [role="tab"][data-tab="' + id + '"]');
  await page.waitForFunction((wanted) => document.querySelector('#inspector [role="tab"][aria-selected="true"]')?.dataset.tab === wanted, {}, id);
}

const marksInk = (page) => page.evaluate(() => {
  const canvas = document.querySelector('.mov-marks');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
  return count;
});

// ---- (2) no ring or highlight stays after a filter that matches nothing

describe('a filter that matches nothing leaves nothing of the last picture on the map (1440)', () => {
  let session;
  let page;
  before(async () => {
    session = await open(DESKTOP, emptied());
    page = session.page;
  });
  after(async () => {
    if (session) await session.close();
  });

  test('the rings and the chosen place of Hotspots are gone from the map, and come back with the filter cleared', async () => {
    await inspectorTab(page, 'hotspots');
    await page.waitForSelector('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
    await page.click('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
    await settled(page);
    const panel = () => page.evaluate(() => {
      const hotspots = document.querySelector('#inspector [data-panel="hotspots"]').hotspots;
      return { selected: hotspots.selected, rings: hotspots.rings.length };
    });
    const before = await panel();
    assert.ok(before.selected !== null && before.rings > 0, 'the case needs a place chosen and rings on the map: ' + JSON.stringify(before));
    assert.ok(await marksInk(page) > 0, 'the marks have ink before the filter');
    const drawnBefore = await page.$eval('.mov-marks', (el) => Number(el.dataset.drawn));
    await change(page, { toRoomId: 'rsample303' });
    assert.equal(await line(page), 'Room 303 has no class on A Day.');
    // the marks' canvas is drawn again with nothing on it: the settled state, not a frame in between
    await page.waitForFunction((was) => Number(document.querySelector('.mov-marks').dataset.drawn) > was && document.querySelector('#inspector [data-panel="hotspots"]').hotspots.rings.length === 0, { timeout: 10000 }, drawnBefore);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const after = await panel();
    assert.deepEqual(after, { selected: null, rings: 0 }, 'a ring or a chosen place is still held');
    assert.equal(await marksInk(page), 0, 'the marks’ canvas still has ink: a ring or an outline from the picture before');
    await change(page, { toRoomId: null });
    await page.waitForFunction(() => document.querySelector('#inspector [data-panel="hotspots"]').hotspots.rings.length > 0, { timeout: 10000 });
    assert.deepEqual(session.problems(), { errors: [], blocked: [], shimmed: [] });
  });

  test('a place chosen under one filter is not outlined again when the filter comes back empty and is cleared, whatever tab was shown', async () => {
    await inspectorTab(page, 'hotspots');
    await page.waitForSelector('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
    await page.click('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
    await settled(page);
    // the panel's own element is out of the page while another tab is on show: its place is the section's hotspots mark's, read
    // through the movement's marks (the panel hangs its readings on its element, which the section keeps)
    const held = () => page.evaluate(() => document.querySelector('.mov').movement.hotspotsPanel().hotspots.selected);
    assert.notEqual(await held(), null, 'a place is chosen');
    // another tab is on show while the filter comes and goes: the Hotspots panel is not told of the change then
    await inspectorTab(page, 'summary');
    await change(page, { toRoomId: 'rsample303' });
    assert.equal(await line(page), 'Room 303 has no class on A Day.');
    await change(page, { toRoomId: null });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await held(), null, 'the place chosen before the filter is chosen again after it');
  });
});

describe('a place chosen in Hotspots is not marked as chosen once the filters changed (1440, SV2-157b)', () => {
  test('its row loses aria-current when Going to changes, and the panel holds no place', async () => {
    const session = await open(DESKTOP, 'halls');
    try {
      const { page } = session;
      // a room that a group walks into: the room of the first group's last period
      const room = await page.evaluate(() => {
        const { project } = globalThis.sv2.store;
        const slots = project.groups[0].days[project.dayTypes[0].id];
        return slots[slots.length - 1].room;
      });
      await change(page, { toRoomId: room });
      await inspectorTab(page, 'hotspots');
      await page.waitForSelector('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
      await page.click('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
      await settled(page);
      assert.equal(await page.$$eval('#inspector .mov-hot__row[aria-current]', (rows) => rows.length), 1, 'the case needs one place chosen');
      await change(page, { toRoomId: null });
      await page.waitForFunction(() => document.querySelectorAll('#inspector .mov-hot__row').length > 0 && document.querySelector('.mov').movement.picture.choice.toRoomId === null, { timeout: 10000 });
      await settled(page);
      const now = await page.evaluate(() => ({
        marked: document.querySelectorAll('#inspector .mov-hot__row[aria-current]').length,
        selected: document.querySelector('.mov').movement.hotspotsPanel().hotspots.selected,
      }));
      assert.deepEqual(now, { marked: 0, selected: null }, 'a row still says it is the chosen place');
    } finally {
      await session.close();
    }
  });
});

// ---- (3) "Nobody walks into" is true and grammatical

describe('the sentence for a room asked for as a subject it is not (1440)', () => {
  let session;
  let page;
  before(async () => {
    session = await open(DESKTOP);
    page = session.page;
  });
  after(async () => {
    if (session) await session.close();
  });

  test('Room 204 and English: 204 is not an English room, and nobody is said to be there', async () => {
    const found = await page.evaluate(() => {
      const project = document.querySelector('.mov').movement.state.project;
      const room = project.building.floors.flatMap((floor) => floor.spaces).find((space) => space.kind === 'room' && space.number === '204');
      const english = project.subjects.find((subject) => subject.name === 'English');
      const own = project.subjects.find((subject) => subject.id === room.subjectId);
      return { roomId: room.id, englishId: english ? english.id : null, own: own ? own.name : null };
    });
    assert.ok(found.englishId, 'the sample has an English subject');
    assert.equal(found.own, 'World Languages', 'Room 204 is a World Languages room in the sample');
    await change(page, { toRoomId: found.roomId, subjectId: found.englishId });
    const said = await line(page);
    assert.equal(said, 'Room 204 is not an English room, so no walk into it counts here.');
    assert.ok(!/6A/.test(said), 'a group is named as being in a room it is in for one period only');
    assert.ok(!/ a English/.test(said));
    await change(page, { toRoomId: null, subjectId: null });
  });
});

// ---- (4), (9), (10), (11): crowd-aware

describe('the crowd-aware lens at 1440', () => {
  let session;
  let page;
  before(async () => {
    session = await open(DESKTOP, 'halls');
    page = session.page;
    await change(page, { routes: 'crowd' });
    await crowd(page, 'ready');
  });
  after(async () => {
    if (session) await session.close();
  });

  test('with Going to set the first line names the room', async () => {
    const room = await page.evaluate(() => {
      const project = document.querySelector('.mov').movement.state.project;
      const found = project.building.floors.flatMap((floor) => floor.spaces).find((space) => space.kind === 'room' && space.number === '1E');
      return found.id;
    });
    await change(page, { toRoomId: room });
    await crowd(page, 'ready');
    assert.match(await line(page), /^Crowd-aware routes for walks into Room 1E on A Day: /);
    assert.match(await line(page), /A what-if: checks use the usual routes\.$/);
    await change(page, { toRoomId: null });
    await crowd(page, 'ready');
    assert.match(await line(page), /^Crowd-aware routes on A Day: /, 'the room goes from the line with the filter');
  });

  test('the corridor sentence is there because a way round was found', async () => {
    const moved = await page.evaluate(() => document.querySelector('.mov').movement.picture.changed.length);
    assert.ok(moved > 0, 'the two-halls school moves groups');
    assert.equal(await page.$eval('[data-part="crowd-note"]', (el) => el.hidden), false);
    assert.match(await text(page, '[data-part="crowd-note"]'), /spare corridor room/);
  });

  test('at 1440 by 900 with the controls open the legend is on the first screen', async () => {
    await openControls(page);
    await page.evaluate(() => { document.querySelector('main').scrollTop = 0; });
    const place = await page.evaluate(() => {
      const legend = document.querySelector('.mov-legend:not([hidden]):not([inert])') || document.querySelector('.mov-legend-line:not([hidden])');
      const box = legend.getBoundingClientRect();
      return { bottom: box.bottom, top: box.top, high: innerHeight, which: legend.className };
    });
    assert.ok(place.bottom <= place.high, 'the legend (' + place.which + ') ends at ' + Math.round(place.bottom) + ' px, under the ' + place.high + ' px screen');
  });

  // SV2-167: Day type, Bells and Routes share one row, so the Routes line stands beside its choice, in the rest of the row: three lines of
  // the small type, in a block no taller than the control beside it (it was five lines, then two on the label's row of a row of its own)
  test('the Routes line is three lines at most at 1440, beside its choice, and the block is no taller than a control', async () => {
    const seen = await page.evaluate(() => {
      const hint = document.querySelector('.mov-routes__hint');
      const style = getComputedStyle(hint);
      const block = document.querySelector('[data-control="routes"]');
      const choice = block.querySelector('.seg');
      const day = document.querySelector('[data-control="day"]').closest('.mov-ctl');
      const box = hint.getBoundingClientRect();
      const within = block.getBoundingClientRect();
      return { lines: Math.round(box.height / parseFloat(style.lineHeight)), block: within.height, day: day.getBoundingClientRect().height, beside: box.left >= choice.getBoundingClientRect().right - 1, inside: box.top >= within.top - 1 && box.bottom <= within.bottom + 1 };
    });
    assert.ok(seen.lines <= 3, 'the Routes line is ' + seen.lines + ' lines');
    assert.ok(seen.block <= seen.day + 20, 'the Routes block is ' + seen.block + ' px high beside a ' + seen.day + ' px control');
    assert.equal(seen.beside, true, 'the Routes line is not beside its choice');
    assert.equal(seen.inside, true, 'the Routes line hangs out of its block');
  });

  // the hint of Rooms of subject is a column beside the select it is about, at 1400 px and wider, in the row of the filters (a row of its own
  // under both was the cost of 23 px of the map); two lines at most
  test('the Going-to hint stands beside Rooms of subject, which it is about, in the same row, and is two lines at most', async () => {
    const seen = await page.evaluate(() => {
      const hint = document.querySelector('.mov-ctl__hint--filters');
      const subject = document.querySelector('[data-control="subject"]');
      const going = document.querySelector('[data-control="going-to"]');
      const style = getComputedStyle(hint);
      const box = hint.getBoundingClientRect();
      return { beside: box.left >= subject.getBoundingClientRect().right - 1, sameRow: box.top < subject.getBoundingClientRect().bottom && box.bottom > going.getBoundingClientRect().top, lines: Math.round(box.height / parseFloat(style.lineHeight)) };
    });
    assert.equal(seen.beside, true, 'the hint is not beside Rooms of subject');
    assert.equal(seen.sameRow, true, 'the hint is on a row of its own');
    assert.ok(seen.lines <= 2, 'the hint is ' + seen.lines + ' lines');
  });

  test('the cell card gives the busiest count on each routes, and it falls', async () => {
    await loadModule(page, 'model', 'ui/movement/model.js');
    const target = await page.evaluate(() => {
      const movement = document.querySelector('.mov').movement;
      const { cellCard } = globalThis.sv2modules.model;
      const state = movement.state;
      for (const floor of state.project.building.floors) {
        for (let cell = 0; cell < floor.width * floor.height; cell += 1) {
          const card = cellCard(state.project, state.results, state.graph, state.picture, floor.id, cell);
          if (card && card.crowd && card.crowd.usualLoad > card.crowd.awareLoad && card.crowd.awareLoad > 0) return { floorId: floor.id, cell, crowd: card.crowd, load: card.load };
        }
      }
      return null;
    });
    assert.ok(target, 'a cell is less busy on the crowd-aware routes');
    assert.equal(target.crowd.awareLoad, target.load, 'the card’s headline is the crowd-aware figure');
    const { crowdWords } = await import('../../ui/movement/card.js');
    const words = crowdWords({ crowd: target.crowd, unit: 'students', measure: 'busiest' }, null, null);
    assert.match(words, /^Crowd-aware: \d+ → \d+ students? at its busiest/);
    assert.ok(!/here \d+, usual \d+/.test(words) && !/\d+ groups? here/.test(words));
  });
});

// ---- (11) Play that is off, the chip, the teacher picker

describe('a teacher at 1440', () => {
  let session;
  let page;
  before(async () => {
    session = await open(DESKTOP, late());
    page = session.page;
    await change(page, { who: 'teacher', teacherId: HALLORAN });
    await openControls(page);
  });
  after(async () => {
    if (session) await session.close();
  });

  test('Travel time fits its box: no column is cut off and nothing scrolls', async () => {
    await inspectorTab(page, 'tables');
    await page.waitForSelector('#inspector [data-travel="teacher-table"]');
    const fit = await page.evaluate(() => {
      const box = document.querySelector('#inspector [data-travel="day"]');
      const table = box.querySelector('table');
      const boxRect = box.getBoundingClientRect();
      const cut = Array.from(table.querySelectorAll('th, td')).filter((cell) => cell.getBoundingClientRect().right > boxRect.right + 1);
      return { scrolls: box.scrollWidth > box.clientWidth + 1, cut: cut.map((cell) => cell.textContent.trim()), heads: Array.from(table.querySelectorAll('thead th')).map((cell) => cell.textContent.trim()) };
    });
    assert.deepEqual(fit.heads, ['Period', 'From', 'To', 'Walking', 'Passing time', 'Fits']);
    assert.deepEqual(fit.cut, [], 'cells run out of the box');
    assert.equal(fit.scrolls, false, 'the table scrolls sideways');
  });

  test('Show me chooses the walk’s transition, moves the map to it and opens Travel time', async () => {
    await inspectorTab(page, 'hotspots');
    assert.equal(await page.$eval('[data-action="show-me"]', (el) => el.hidden), false, 'the late walk offers Show me');
    const before = await page.evaluate(() => {
      const view = document.querySelector('.mov').movement.view;
      return { x: view.x, y: view.y, zoom: view.zoom, transition: document.querySelector('.mov').movement.choice.transition };
    });
    assert.equal(before.transition, null);
    // the map is moved away first, zoomed in on a corner, so the walk is off the canvas until Show me brings it (SV2-157b: with the map
    // fitted the whole building is in view, and the case held with no move at all)
    const walkAt = (period) => page.evaluate((wantedPeriod) => {
      const movement = document.querySelector('.mov').movement;
      const walk = movement.picture.teacher ? movement.picture.teacher.walks.find((each) => each.period === wantedPeriod) : null;
      if (!walk || !walk.route || walk.route.ok !== true) return null;
      const first = walk.route.cells[0];
      const cells = walk.route.cells.filter((cell) => cell.floorId === first.floorId);
      const middle = cells[Math.floor(cells.length / 2)];
      const place = movement.cellAt(middle.floorId, middle.cell);
      const box = movement.canvas.getBoundingClientRect();
      return place ? { inside: place.x > 0 && place.x < box.width && place.y > 0 && place.y < box.height } : null;
    }, period);
    const late = await page.evaluate(() => document.querySelector('.mov').movement.picture.teacher.walks.find((each) => each.late === true && each.failed !== true).period);
    // the zoom button, as a reader does it (a map moved any other way is still "fitted" and is fitted again at the next layout)
    for (let i = 0; i < 4; i += 1) await page.click('.mov-zoom__btn[data-action="zoom-in"]');
    await page.evaluate(() => {
      const { view } = document.querySelector('.mov').movement;
      view.panBy(-view.width * 6, -view.height * 6);
    });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const away = await walkAt(late);
    assert.ok(away === null || away.inside === false, 'the case needs the walk off the canvas before Show me: ' + JSON.stringify(away));
    await page.click('[data-action="show-me"]');
    await settled(page);
    const after = await choice(page);
    assert.ok(Number.isInteger(after.transition), 'Show me chose no transition');
    assert.equal(await page.$eval('#inspector [role="tab"][aria-selected="true"]', (el) => el.dataset.tab), 'tables');
    const at = await page.evaluate(() => {
      const movement = document.querySelector('.mov').movement;
      const walk = movement.picture.teacher.walks.find((each) => each.period === movement.choice.transition);
      const cells = walk.route.cells.filter((cell) => cell.floorId === walk.route.cells[0].floorId);
      const middle = cells[Math.floor(cells.length / 2)];
      const place = movement.cellAt(middle.floorId, middle.cell);
      const box = movement.canvas.getBoundingClientRect();
      return { x: place.x, y: place.y, width: box.width, height: box.height, drawn: movement.picture.drawn };
    });
    assert.ok(at.x > 0 && at.x < at.width && at.y > 0 && at.y < at.height, 'the walk is not on the map: ' + JSON.stringify(at));
  });

  test('a Play that is off keeps 4.5:1 and the teacher chip has padding each side', async () => {
    const seen = await page.evaluate(() => {
      const parse = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number);
      const lum = ([r, g, b]) => {
        const channel = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const play = document.querySelector('[data-action="play"]');
      const style = getComputedStyle(play);
      const a = lum(parse(style.color));
      const b = lum(parse(style.backgroundColor));
      const chip = document.querySelector('[data-control="teacher-chip"] .chip');
      const chipStyle = getComputedStyle(chip);
      const name = chip.querySelector('bdi').getBoundingClientRect();
      const box = chip.getBoundingClientRect();
      return { disabled: play.getAttribute('aria-disabled'), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), right: box.right - name.right, left: name.left - box.left, padding: chipStyle.paddingRight };
    });
    assert.equal(seen.disabled, 'true');
    assert.ok(seen.ratio >= 4.5, 'Play is ' + seen.ratio.toFixed(2) + ':1');
    assert.ok(seen.right >= 6, 'the chip’s name is ' + seen.right + ' px from its right edge');
  });

  test('the teacher picker says "No teacher matches." when nothing does', async () => {
    await page.click('[data-control="teacher"]');
    await page.keyboard.type('zzzz');
    await page.waitForSelector('.picker__empty:not([hidden])');
    assert.equal(await text(page, '.picker__empty:not([hidden])'), 'No teacher matches.');
    // a paragraph beside the list, never an item in it; the list is shut and the field names the line (SV2-159)
    assert.deepEqual(await page.evaluate(() => {
      const input = document.querySelector('[data-control="teacher"]');
      const list = document.getElementById(input.getAttribute('aria-controls'));
      const note = document.getElementById(list.id + '-none');
      return { tag: note.tagName, inside: list.contains(note), items: list.children.length, listHidden: list.hidden, expanded: input.getAttribute('aria-expanded'), described: input.getAttribute('aria-describedby').split(' ').includes(note.id) };
    }), { tag: 'P', inside: false, items: 0, listHidden: true, expanded: 'false', described: true });
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.waitForSelector('.mov-ctl .picker__list:not([hidden]) li');
    assert.equal(await page.evaluate(() => {
      const input = document.querySelector('[data-control="teacher"]');
      return input.getAttribute('aria-expanded') + ':' + (input.getAttribute('aria-describedby') || '').includes('-none');
    }), 'true:false', 'the line is hidden and unnamed once teachers match again');
    await page.keyboard.press('Escape');
  });
});

// ---- (7) the focus after a link is used

describe('the focus after the absolute scale and the room card', () => {
  test('Use the absolute scale leaves the focus on a control of the legend, never on the page (1440)', async () => {
    const session = await open(DESKTOP);
    try {
      const { page } = session;
      await change(page, { toRoomId: 'rsample204' });
      // the link in the card, or the one on the docked line when the card is docked (whichever the map's room leaves)
      await page.waitForFunction(() => ['[data-action="use-absolute"]', '[data-action="use-absolute-docked"]'].some((selector) => {
        const el = document.querySelector(selector);
        return el && !el.hidden && !el.closest('[inert]') && el.getClientRects().length > 0;
      }), { timeout: 10000 });
      const link = await page.evaluate(() => ['[data-action="use-absolute"]', '[data-action="use-absolute-docked"]'].find((selector) => {
        const el = document.querySelector(selector);
        return el && !el.hidden && !el.closest('[inert]') && el.getClientRects().length > 0;
      }));
      await page.focus(link);
      assert.equal(await page.evaluate((selector) => document.activeElement === document.querySelector(selector), link), true, 'the link did not take the focus');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => globalThis.sv2.store.project.settings.colourScale.mode === 'absolute', { timeout: 10000 });
      await settled(page);
      const where = await page.evaluate(() => ({ body: document.activeElement === document.body, legend: Boolean(document.activeElement.closest('.mov-legend, .mov-legend-line')), name: document.activeElement.name || document.activeElement.dataset.action || document.activeElement.tagName }));
      assert.equal(where.body, false, 'the focus fell to the page');
      assert.equal(where.legend, true, 'the focus is on ' + where.name + ', outside the legend');
    } finally {
      await session.close();
    }
  });

  test('the phone card’s "Show walks into Room 204" leaves the focus on the map, never on the page (390)', async () => {
    const session = await open(PHONE);
    try {
      const { page } = session;
      const room = await page.evaluate(() => {
        const movement = document.querySelector('.mov').movement;
        const found = movement.state.project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room').map((space) => ({ floor, space }))).find((each) => each.space.number === '204');
        movement.fit();
        movement.env.show(found.floor.id, found.space.cells);
        return { floorId: found.floor.id, cell: found.space.cells[Math.floor(found.space.cells.length / 2)] };
      });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const where = await page.evaluate((target) => {
        const movement = document.querySelector('.mov').movement;
        const box = movement.canvas.getBoundingClientRect();
        const place = movement.cellAt(target.floorId, target.cell);
        return { x: box.left + place.x, y: box.top + place.y };
      }, room);
      await page.touchscreen.tap(where.x, where.y);
      await page.waitForSelector('.mov-card:not([hidden]) [data-action="show-into"]:not([hidden])');
      const button = await atRest(page, '.mov-card [data-action="show-into"]');
      await page.touchscreen.tap(button.left + button.width / 2, button.top + button.height / 2);
      await settled(page);
      assert.equal((await choice(page)).toRoomId !== null, true);
      const held = await page.evaluate(() => ({ body: document.activeElement === document.body, map: document.activeElement.id }));
      assert.equal(held.body, false, 'the focus fell to the page');
      assert.equal(held.map, 'movement-plan', 'the focus is not on the map: ' + held.map);
    } finally {
      await session.close();
    }
  });
});

// ---- (6) the phone's first line is three lines at most

describe('the first line on a phone, 390', () => {
  test('the crowd-aware line that moved groups is three lines at most', async () => {
    const session = await open(PHONE, 'halls');
    try {
      const { page } = session;
      await change(page, { routes: 'crowd' });
      await crowd(page, 'ready');
      assert.match(await line(page), /^Crowd-aware routes on A Day: \d+ groups take another way: .* A what-if: checks use the usual routes\.$/, 'the words stay whole for a reader who has the room');
      const lines = await linesOfFirst(page);
      assert.ok(lines <= 3, 'the first line is ' + lines + ' lines');
    } finally {
      await session.close();
    }
  });

  test('the crowd-aware line that moved nobody is three lines at most', async () => {
    const session = await open(PHONE);
    try {
      const { page } = session;
      await change(page, { routes: 'crowd' });
      await crowd(page, 'ready');
      const lines = await linesOfFirst(page);
      assert.ok(lines <= 3, 'the first line is ' + lines + ' lines');
    } finally {
      await session.close();
    }
  });

  test('a teacher in two rooms in several periods is one count sentence, three lines at most', async () => {
    const session = await open(PHONE, doubleBooked());
    try {
      const { page } = session;
      await change(page, { who: 'teacher', teacherId: HALLORAN });
      const notes = await page.evaluate(() => document.querySelector('.mov').movement.picture.teacher.notes.filter((note) => note.kind === 'two-rooms').length);
      assert.ok(notes >= 3, 'the case needs several periods in two rooms: ' + notes);
      const said = await line(page);
      assert.equal((said.match(/is in more than one room in \d+ periods/g) || []).length, 1, said);
      assert.ok(!/In Period \d Ms\./.test(said), 'a line for each period: ' + said);
      const lines = await linesOfFirst(page);
      assert.ok(lines <= 3, 'the first line is ' + lines + ' lines: ' + said);
      // the detail is in Travel time, every note in full
      await openControls(page).catch(() => {});
      await inspectorTab(page, 'tables');
      const detail = await text(page, '[data-travel="teacher-notes"]');
      assert.equal((detail.match(/In Period \d+ /g) || []).length, notes, detail);
    } finally {
      await session.close();
    }
  });
});

describe('the first line when the phone’s width changes within the phone range (SV2-157b)', () => {
  test('a turned or narrowed phone fits the line again at its new width', async () => {
    const session = await open(PHONE, 'halls');
    try {
      const { page } = session;
      await change(page, { routes: 'crowd' });
      await crowd(page, 'ready');
      const fittedAt = (width) => page.waitForFunction((wanted) => {
        const words = document.querySelector('#movement-line .mov-line__words');
        return Math.round(words.getBoundingClientRect().width) === wanted && words.dataset.fitted === String(wanted);
      }, { timeout: 8000 }, width);
      const width = await page.$eval('#movement-line .mov-line__words', (el) => Math.round(el.getBoundingClientRect().width));
      await fittedAt(width);
      // 390 to 340 crosses no breakpoint (640 and 900), so only the line's own width says it wrapped again
      await page.setViewport({ width: 340, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      const narrower = await page.$eval('#movement-line .mov-line__words', (el) => Math.round(el.getBoundingClientRect().width));
      assert.ok(narrower < width, 'the line did not narrow: ' + narrower + ' of ' + width);
      await fittedAt(narrower);
      const lines = await linesOfFirst(page);
      const level2 = await page.$$eval('#movement-line .mov-line__long[data-level="2"]', (all) => all.length);
      const fit = await page.$eval('#movement-line .mov-line__words', (el) => el.dataset.fit || '');
      assert.ok(lines <= 3 || level2 === 0, 'the line is ' + lines + ' lines at ' + narrower + ' px and its second-level clauses are still there (fit "' + fit + '")');
    } finally {
      await session.close();
    }
  });
});

describe('the Routes line in a wide window (1920)', () => {
  test('is one line there too', async () => {
    const session = await open({ name: '1920', width: 1920, height: 1080, phone: false }, 'halls');
    try {
      const { page } = session;
      await change(page, { routes: 'crowd' });
      await crowd(page, 'ready');
      await openControls(page);
      const seen = await page.evaluate(() => {
        const hint = document.querySelector('.mov-routes__hint');
        const choice = document.querySelector('[data-control="routes"] .seg');
        const style = getComputedStyle(hint);
        return { lines: Math.round(hint.getBoundingClientRect().height / parseFloat(style.lineHeight)), over: hint.getBoundingClientRect().bottom <= choice.getBoundingClientRect().top + 1 };
      });
      assert.equal(seen.lines, 1, 'the Routes line wraps in a window with the width for it');
      assert.equal(seen.over, true, 'the Routes line is not over its choice');
    } finally {
      await session.close();
    }
  });
});

// ---- (11) the Usual column, the dashed usual route

describe('the usual route beside a crowd-aware one (1440)', () => {
  test('a chosen group’s usual route is drawn with a casing, and Travel time’s Usual column does not wrap to many lines', async () => {
    const session = await open(DESKTOP, 'halls');
    try {
      const { page } = session;
      await change(page, { routes: 'crowd' });
      await crowd(page, 'ready');
      await inspectorTab(page, 'summary');
      await page.waitForSelector('#inspector [data-action="show-usual"]');
      await page.evaluate(() => {
        globalThis.__strokes = [];
        const original = CanvasRenderingContext2D.prototype.stroke;
        CanvasRenderingContext2D.prototype.stroke = function (...args) {
          globalThis.__strokes.push({ dash: this.getLineDash().join(','), width: this.lineWidth, style: this.strokeStyle, path: args.length > 0 });
          return original.apply(this, args);
        };
      });
      await page.click('#inspector [data-action="show-usual"]');
      await settled(page);
      await page.evaluate(() => { globalThis.__strokes = []; document.querySelector('.mov').movement.env.paint(); });
      await page.waitForFunction(() => globalThis.__strokes.some((stroke) => stroke.dash === '3,5'), { timeout: 10000 });
      const strokes = await page.evaluate(() => globalThis.__strokes.filter((stroke) => stroke.dash === '3,5'));
      assert.ok(strokes.length >= 2, 'the dashed line has no casing under it: ' + JSON.stringify(strokes));
      const [casing, colour] = [strokes[0], strokes[strokes.length - 1]];
      assert.ok(casing.width > colour.width, 'the casing is not wider than the line');
      assert.notEqual(casing.style, colour.style, 'the casing is the line’s own colour');
      await inspectorTab(page, 'tables');
      const usual = await page.evaluate(() => {
        const cells = Array.from(document.querySelectorAll('#inspector td[data-cell="usual"]'));
        return cells.map((cell) => Math.round(cell.getBoundingClientRect().height / 16));
      });
      assert.ok(usual.length > 0, 'the Usual column has cells');
      assert.ok(Math.max(...usual) <= 3, 'a Usual cell is ' + Math.max(...usual) + ' lines high');
    } finally {
      await session.close();
    }
  });
});

// ---- SV2-167: the sample as shipped (it has a Bells control), at the sizes people use
//
// The cases above run on the plain sample, which has no Bells control: they missed what the shipped one costs in height. These open
// the school the planner builds, and wait on the map's own state (the section settled, then the stage's box and the zoom the same
// frames running), never on a first paint.

async function openShipped(size, hash) {
  await forgetDevice();
  const session = await openPlanner({ hash: hash || '#movement', theme: 'light', width: size.width, height: size.height, mobile: size.phone === true, touch: size.touch, fullSample: true, browser, server });
  await settled(session.page);
  return session;
}

// the stage's box and Fit's zoom as read twice in a row after the map settled, and the playback bar's box; fails after 180 frames
async function mapAtRest(page) {
  await settled(page);
  const rest = await page.evaluate(() => new Promise((resolve) => {
    const read = () => {
      const stage = document.querySelector('.mov-map [data-fit]') || document.querySelector('[data-fit]');
      const box = stage.getBoundingClientRect();
      const zoom = document.querySelector('.mov-zoom__text');
      const bar = document.querySelector('.mov-bar');
      const foot = bar ? bar.getBoundingClientRect() : null;
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), zoom: zoom ? Number.parseInt(zoom.textContent, 10) : null, fit: stage.dataset.fit, bar: foot ? { top: Math.round(foot.top), bottom: Math.round(foot.bottom) } : null };
    };
    let last = JSON.stringify(read());
    let same = 0;
    let frames = 0;
    const next = () => requestAnimationFrame(() => {
      const now = JSON.stringify(read());
      frames += 1;
      same = now === last ? same + 1 : 0;
      last = now;
      if (same >= 4) resolve({ ok: true, ...JSON.parse(now) });
      else if (frames >= 180) resolve({ ok: false, at: now });
      else next();
    });
    next();
  }));
  assert.ok(rest.ok, 'the map came to rest within 180 frames: ' + rest.at);
  return rest;
}

const topOf = (page, selector) => page.$eval(selector, (el) => Math.round(el.getBoundingClientRect().top));

describe('the shipped sample at 1440 by 900 on a first visit (SV2-167 item 1)', () => {
  let session;
  let page;
  before(async () => {
    session = await openShipped(DESKTOP);
    page = session.page;
  });
  after(async () => {
    if (session) await session.close();
  });

  test('the stage starts at 330 px or less and Fit is 40 % or more', async () => {
    const control = await page.$eval('[data-control="bells"]', (el) => el.tagName);
    assert.equal(control, 'SELECT', 'the sample as shipped has its Bells control');
    const at = await mapAtRest(page);
    assert.ok(at.top <= 330, 'the stage starts at ' + at.top + ' px: ' + JSON.stringify(at));
    assert.ok(at.zoom >= 40, 'Fit is ' + at.zoom + ' %: ' + JSON.stringify(at));
  });

  test('Day type, Bells and Routes share a row, and a hint takes no row of its own', async () => {
    await openControls(page);
    const rows = await page.evaluate(() => {
      const top = (selector) => Math.round(document.querySelector(selector).getBoundingClientRect().top);
      const box = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      return {
        day: Math.round(document.querySelector('[data-control="day"]').closest('.mov-ctl').getBoundingClientRect().top),
        bells: top('[data-control="bells-box"]'),
        routes: top('[data-control="routes"]'),
        going: top('[data-control="going-to"]'),
        hint: box('.mov-ctl__hint--filters'),
        subject: box('[data-control="subject"]'),
        routesHint: box('.mov-routes__hint'),
        routesBox: box('[data-control="routes"]'),
      };
    });
    assert.ok(Math.abs(rows.day - rows.routes) <= 6 && Math.abs(rows.bells - rows.routes) <= 6, 'Day type, Bells and Routes are not on one row: ' + JSON.stringify(rows));
    // the hint of Rooms of subject stands beside its select, inside the row of the filters, not under it
    assert.ok(rows.hint.top < rows.subject.bottom, 'the Rooms of subject hint is on a row of its own: ' + JSON.stringify(rows));
    // the Routes line stands inside the block of Routes, which is no taller than a control and its label
    assert.ok(rows.routesHint.bottom <= rows.routesBox.bottom + 1, 'the Routes line hangs below its block: ' + JSON.stringify(rows));
    assert.ok(rows.routesBox.bottom - rows.routesBox.top <= 60, 'Routes is ' + (rows.routesBox.bottom - rows.routesBox.top) + ' px tall');
  });
});

// ---- (2) the docked legend is never under the playback bar

// Where the legend stands, as drawn: its docked line, else its card, against the bar's own box (never the window's: on a phone the
// shell's tab bar and the inspector's handle lie under the bar). The hit test is at the middle of what stands: the element there is
// the legend's own, not the bar's scrubber or a button of it.
async function legendClear(page) {
  await mapAtRest(page);
  const seen = await page.evaluate(() => {
    const dock = document.querySelector('.mov-legend-line');
    const card = document.querySelector('.mov-legend');
    const shown = dock && dock.getClientRects().length > 0 ? dock : card;
    const box = shown.getBoundingClientRect();
    const bar = document.querySelector('.mov-bar').getBoundingClientRect();
    const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
    return { what: shown === dock ? 'docked line' : 'card', top: Math.round(box.top), bottom: Math.round(box.bottom), barTop: Math.round(bar.top), hit: hit ? hit.className || hit.tagName : null, own: hit ? shown.contains(hit) : false, docked: card.dataset.docked };
  });
  return seen;
}

function assertClear(seen, what) {
  assert.equal(seen.own, true, what + ': the legend ' + seen.what + ' has the bar (' + seen.hit + ') at its middle: ' + JSON.stringify(seen));
  assert.ok(seen.bottom <= seen.barTop + 1, what + ': the legend ' + seen.what + ' runs ' + (seen.bottom - seen.barTop) + ' px under the bar: ' + JSON.stringify(seen));
}

describe('the docked legend is clear of the playback bar (SV2-167 item 2)', () => {
  test('1440 by 900, usual routes, the controls open', async () => {
    const session = await openShipped(DESKTOP);
    try {
      await openControls(session.page);
      assertClear(await legendClear(session.page), 'usual, controls open');
    } finally {
      await session.close();
    }
  });

  test('1440 by 900, crowd-aware routes, the controls open (the shipped sample, and the two halls)', async () => {
    for (const school of ['shipped', 'halls']) {
      const session = school === 'halls' ? await open(DESKTOP, 'halls') : await openShipped(DESKTOP);
      try {
        const { page } = session;
        await change(page, { routes: 'crowd' });
        await crowd(page, 'ready');
        await openControls(page);
        assertClear(await legendClear(page), 'crowd-aware on ' + school + ', controls open');
      } finally {
        await session.close();
      }
    }
  });

  for (const [name, patch, failing] of [
    ['Going to a room, crowd-aware (the lens names the room)', { routes: 'crowd', toRoomId: 'rplan1e000' }, false],
    ['the crowd-aware answer failed', { routes: 'crowd' }, true],
    ['crowd-aware on the two halls', { routes: 'crowd' }, false],
  ]) {
    test('the phone, 390 by 844: ' + name, async () => {
      const session = await open(PHONE, 'halls');
      try {
        const { page } = session;
        if (failing) await page.evaluate(() => { globalThis.sv2.store.derived.crowd = () => Promise.resolve({ failed: 'The crowd lane did not answer.' }); });
        await change(page, patch);
        await crowd(page, failing ? 'failed' : 'ready');
        assertClear(await legendClear(page), name);
      } finally {
        await session.close();
      }
    });
  }
});

// ---- (3) a short window opens with the first line and Change, and the map whole above the bar

describe('a short window opens with the controls folded (SV2-167 item 3)', () => {
  for (const size of [
    { name: '1600 by 460', width: 1600, height: 460, phone: false },
    { name: '1280 by 460', width: 1280, height: 460, phone: false },
    { name: '1366 by 460', width: 1366, height: 460, phone: false },
    // a finger's window has the stage at its least (120 px) and the bar may lie a few px over its foot; the floors are above it
    { name: '800 by 390 with touch', width: 800, height: 390, phone: true, over: 16 },
  ]) {
    test(size.name + ': the first line and Change are in view, the controls are folded, and every floor is whole on the stage above the bar', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        await mapAtRest(page);
        const seen = await page.evaluate(() => {
          const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
          const section = document.querySelector('.mov');
          const inside = rect(section);
          const bar = rect(document.querySelector('.mov-bar'));
          const stage = rect(document.querySelector('.mov-stage'));
          const plan = section.movement.plan;
          const unit = 24 * plan.view.zoom;
          const box = plan.stage.getBoundingClientRect();
          const floors = plan.world.slots.map((slot) => ({
            name: slot.floor.name,
            left: box.left + plan.view.x + slot.x * unit,
            right: box.left + plan.view.x + (slot.x + slot.w) * unit,
            top: box.top + plan.view.y + (slot.y - 2) * unit,
            bottom: box.top + plan.view.y + (slot.y + slot.h) * unit,
          }));
          const line = rect(document.querySelector('#movement-line'));
          const change = rect(document.querySelector('[data-action="change"]'));
          return {
            folded: document.querySelector('.mov-top').dataset.folded,
            expanded: document.querySelector('[data-action="change"]').getAttribute('aria-expanded'),
            line, change, bar, stage, inside,
            scrolls: section.scrollHeight - section.clientHeight,
            off: floors.filter((f) => f.left < box.left - 0.5 || f.right > box.right + 0.5 || f.top < box.top - 0.5 || f.bottom > bar.top + 0.5).map((f) => f.name),
          };
        });
        assert.equal(seen.folded, 'true', 'the controls are shown on a first visit: ' + JSON.stringify(seen));
        assert.equal(seen.expanded, 'false');
        assert.ok(seen.line.top >= seen.inside.top - 0.5 && seen.line.bottom <= seen.bar.top + 0.5, 'the first line is not in view above the bar: ' + JSON.stringify(seen));
        assert.ok(seen.change.top >= seen.inside.top - 0.5 && seen.change.bottom <= seen.bar.top + 0.5, 'Change is not in view above the bar: ' + JSON.stringify(seen));
        assert.ok(seen.stage.bottom <= seen.bar.top + 1 + (size.over || 0), 'the bar lies ' + Math.round(seen.stage.bottom - seen.bar.top) + ' px over the stage: ' + JSON.stringify(seen));
        assert.deepEqual(seen.off, [], 'a floor is off the stage or under the bar: ' + JSON.stringify(seen));
        // (a finger's window scrolls to the docked legend line, which its least stage leaves under the bar)
        assert.ok(size.over || seen.scrolls <= 1, 'the section scrolls by ' + seen.scrolls + ' px: ' + JSON.stringify(seen));
      } finally {
        await session.close();
      }
    });
  }
});

// ---- (4) the phone's first line is three lines at most, at 390, 360 and 320

// the shipped sample with every second teacher given a second room, no bell times and 30 s of passing time (a walk that does not fit),
// and, for `notes`, Ms. Halloran in two rooms in four periods
function shippedLate(project, notes) {
  const next = clone(project);
  const rooms = next.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room'));
  next.teachers.forEach((teacher, i) => {
    if (i % 2) return;
    const other = rooms[(i * 7 + 3) % rooms.length];
    if (!other || teacher.roomIds.includes(other.id)) return;
    teacher.roomIds.push(other.id);
    other.teacherIds = [...(other.teacherIds || []), teacher.id];
  });
  for (const dayType of next.dayTypes) if (dayType.own) dayType.bells = dayType.bells.map(() => ({ start: '', end: '' }));
  next.settings.defaultPassingSeconds = 30;
  if (notes) {
    const day = next.dayTypes[0].id;
    const [one, two] = next.groups;
    for (const period of [1, 2, 3, 4]) {
      for (const group of [one, two]) group.days[day][period] = { ...group.days[day][period], teacherIds: [HALLORAN] };
      one.days[day][period] = { ...one.days[day][period], room: next.groups[2].days[day][period].room };
      two.days[day][period] = { ...two.days[day][period], room: next.groups[3].days[day][period].room };
    }
  }
  return next;
}

// the line is fitted at its own width (the section's `fitted` mark), and the count of its lines
async function firstLineFitted(page) {
  await page.waitForFunction(() => {
    const words = document.querySelector('#movement-line .mov-line__words');
    return words.dataset.fitted === String(Math.round(words.getBoundingClientRect().width));
  }, { timeout: 10000 });
  return linesOfFirst(page);
}

async function putProject(page, project) {
  await page.evaluate(async (source) => {
    const { store } = globalThis.sv2;
    const next = JSON.parse(source);
    next.settings.theme = store.project.settings.theme;
    store.replace(next);
    await store.derived.results().catch(() => null);
  }, JSON.stringify(project));
  await settled(page);
}

describe('the phone’s first line is three lines at most, on the shipped sample (SV2-167 item 4)', () => {
  for (const width of [390, 360, 320]) {
    const size = { name: String(width), width, height: 844, phone: true };
    test(width + ': a teacher with a walk that does not fit, and the same with notes', async () => {
      for (const notes of [false, true]) {
        const session = await openShipped(size);
        try {
          const { page } = session;
          await putProject(page, shippedLate(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project))), notes));
          // Dr. Quillfeather has one walk that does not fit on A Day; Ms. Halloran has the notes
          await change(page, { who: 'teacher', teacherId: notes ? HALLORAN : 'tsample003' });
          const said = await line(page);
          if (!notes) assert.match(said, /1 does not fit/, 'the case needs one late walk: ' + said);
          else assert.match(said, /more than one room in \d+ periods/, 'the case needs notes: ' + said);
          const lines = await firstLineFitted(page);
          assert.ok(lines <= 3, 'the first line is ' + lines + ' lines at ' + width + ' px: ' + said);
        } finally {
          await session.close();
        }
      }
    });

    test(width + ': crowd-aware Going to a room where nobody shown moves', async () => {
      const session = await open(size, 'halls');
      try {
        const { page } = session;
        await change(page, { routes: 'crowd', toRoomId: 'rplan1e000' });
        await crowd(page, 'ready');
        const said = await line(page);
        assert.match(said, /^Crowd-aware routes for walks into Room 1E on A Day: none .*takes another way.* A what-if: checks use the usual routes\.$/, said);
        const lines = await firstLineFitted(page);
        assert.ok(lines <= 3, 'the first line is ' + lines + ' lines at ' + width + ' px: ' + said);
      } finally {
        await session.close();
      }
    });
  }
});

// ---- (5) Travel time breaks no word

// every word of every cell of the table is on one line of its own box: a word cut in two has two line boxes
const brokenWords = (page, selector) => page.evaluate((wanted) => {
  const broken = [];
  const walker = document.createTreeWalker(document.querySelector(wanted), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.getClientRects().length === 0) continue;
    const text = node.textContent;
    for (const match of text.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const lines = new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size;
      if (lines > 1) broken.push(match[0]);
    }
  }
  return broken;
}, selector);

describe('Travel time breaks no word at 1440 by 900 (SV2-167 item 5)', () => {
  test('a teacher’s walks, and the groups’ tables, on the shipped sample', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await putProject(page, shippedLate(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project))), false));
      await change(page, { who: 'teacher', teacherId: 'tsample003' });
      await inspectorTab(page, 'tables');
      await page.waitForSelector('#inspector [data-travel="teacher-table"] tbody tr');
      await mapAtRest(page);
      assert.deepEqual(await brokenWords(page, '#inspector [data-travel="day"]'), [], 'a teacher’s Travel time breaks a word');
      assert.equal(await page.$eval('#inspector [data-travel="day"]', (el) => el.scrollWidth > el.clientWidth + 1), false, 'the table scrolls sideways');
      await change(page, { who: 'all' });
      await page.waitForSelector('#inspector [data-travel="day"] table tbody tr');
      assert.deepEqual(await brokenWords(page, '#inspector [data-travel="day"]'), [], 'the groups’ Travel time breaks a word');
    } finally {
      await session.close();
    }
  });
});

// ---- (6) rings and the place outline go when the filter shows nothing

const EMPTY_ROOM = 'rsample303';
function shippedEmptied(project) {
  const next = clone(project);
  for (const group of next.groups) {
    for (const day of Object.keys(group.days)) group.days[day] = group.days[day].map((slot) => (slot.room === EMPTY_ROOM ? { ...slot, room: 'rsample302' } : slot));
  }
  return next;
}

// the marks' canvas drawn again for the picture now, and then its ink: the settled state, never a frame in between
async function inkNow(page, atLeast) {
  await page.waitForFunction((was) => Number(document.querySelector('.mov-marks').dataset.drawn) > was, { timeout: 10000 }, atLeast);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return marksInk(page);
}

describe('rings and the place outline are gone when the filter shows nothing, on the shipped sample at 1440 (SV2-167 item 6)', () => {
  for (const run of [1, 2, 3, 4, 5]) {
    test('run ' + run + ': first visit, Going to an empty room; and after a Hotspots place was chosen', async () => {
      const session = await openShipped(DESKTOP);
      try {
        const { page } = session;
        await putProject(page, shippedEmptied(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project)))));
        // first visit: the Hotspots tab's rings are on the map
        await inspectorTab(page, 'hotspots');
        await page.waitForSelector('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
        await page.waitForFunction(() => document.querySelector('.mov').movement.hotspotsPanel().hotspots.rings.length > 0, { timeout: 10000 });
        assert.ok(await marksInk(page) > 0, 'the case needs ink on the marks’ canvas before the filter');
        const drawn = () => page.$eval('.mov-marks', (el) => Number(el.dataset.drawn));
        let was = await drawn();
        await change(page, { toRoomId: EMPTY_ROOM });
        assert.equal(await line(page), 'Room 303 has no class on A Day.');
        assert.equal(await inkNow(page, was), 0, 'first visit: ink is left on the marks’ canvas when Going to an empty room shows nothing');
        // and once a place was chosen under no filter, then the filter comes: nothing of its outline stays
        await change(page, { toRoomId: null });
        await page.waitForFunction(() => document.querySelector('.mov').movement.hotspotsPanel().hotspots.rings.length > 0, { timeout: 10000 });
        await page.click('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
        await settled(page);
        assert.notEqual(await page.evaluate(() => document.querySelector('.mov').movement.hotspotsPanel().hotspots.selected), null, 'a place is chosen');
        was = await drawn();
        await change(page, { toRoomId: EMPTY_ROOM });
        assert.equal(await line(page), 'Room 303 has no class on A Day.');
        assert.equal(await inkNow(page, was), 0, 'after a place was chosen: ink is left on the marks’ canvas');
        assert.equal(await page.evaluate(() => document.querySelector('.mov').movement.hotspotsPanel().hotspots.selected), null, 'the place is still held');
      } finally {
        await session.close();
      }
    });
  }
});

// ---- (7) "Clear the filter" leaves the focus on a control

describe('Clear the filter leaves the focus on a control (SV2-167 item 7)', () => {
  for (const [size, expected] of [[DESKTOP, 'going-to'], [PHONE, 'change']]) {
    test(size.name + ': by the keyboard, the focus is on ' + (expected === 'change' ? 'Change (the controls are folded away)' : 'Going to'), async () => {
      const session = await open(size, emptied());
      try {
        const { page } = session;
        await change(page, { toRoomId: EMPTY_ROOM });
        assert.equal(await line(page), 'Room 303 has no class on A Day.');
        await page.focus('[data-action="clear-filter"]');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('.mov').movement.choice.toRoomId === null, { timeout: 10000 });
        await settled(page);
        const held = await page.evaluate(() => {
          const el = document.activeElement;
          return { tag: el.tagName, control: el.dataset.control || '', action: el.dataset.action || '', visible: el.getClientRects().length > 0 };
        });
        assert.equal(held.visible, true, 'the focus is on something that is not shown: ' + JSON.stringify(held));
        assert.notEqual(held.tag, 'BODY');
        assert.equal(expected === 'change' ? held.action : held.control, expected, JSON.stringify(held));
      } finally {
        await session.close();
      }
    });
  }
});

// ---- (8) the teacher's Movement button opens on the first day type and the regular bells (DESIGN 17.2)

describe('the Movement button of Teachers opens on the first day type and the regular bells (SV2-167 item 8)', () => {
  test('after the view was left on B Day with other bells', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      const days = await page.evaluate(() => globalThis.sv2.store.project.dayTypes.map((day) => day.id));
      const bells = await page.evaluate(() => globalThis.sv2.store.project.bellSchedules.map((each) => each.id));
      assert.ok(days.length >= 2 && bells.length >= 1, 'the shipped sample has day types and bells: ' + JSON.stringify({ days, bells }));
      await change(page, { dayTypeId: days[1], bellsId: bells[0] });
      assert.deepEqual(await page.evaluate(() => { const c = document.querySelector('.mov').movement.choice; return [c.dayTypeId, c.bellsId]; }), [days[1], bells[0]], 'the case leaves the view on other bells');
      await page.evaluate(() => { location.hash = '#schedule/teachers'; });
      await page.waitForSelector('.sch-teachers [data-action="movement"]');
      await page.waitForFunction(() => document.querySelector('.sch')?.dataset.pending !== 'true');
      await page.click('.sch-teachers tr[data-teacher="' + HALLORAN + '"] [data-action="movement"]');
      await page.waitForFunction(() => location.hash.startsWith('#movement/teacher/'));
      await settled(page);
      await page.waitForFunction((wanted) => document.querySelector('.mov').movement.choice.teacherId === wanted, { timeout: 10000 }, HALLORAN);
      const now = await choice(page);
      assert.equal(now.dayTypeId, days[0], 'the teacher opens on another day type: ' + JSON.stringify(now));
      assert.equal(now.bellsId, null, 'the teacher opens on other bells: ' + JSON.stringify(now));
    } finally {
      await session.close();
    }
  });
});

// ---- (9) a gap between a picker's name and its detail; no dangling dot on a phone

describe('the pickers and the offer on the first line (SV2-167 item 9)', () => {
  test('1440 by 900: Going to’s list has a gap between a room’s name and its floor', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await page.focus('[data-control="going-to"]');
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => document.querySelector('.mov-ctl__more--room .picker__option .picker__detail'), { timeout: 10000 });
      const gap = await page.evaluate(() => {
        const option = Array.from(document.querySelectorAll('.mov-ctl__more--room .picker__option')).find((each) => each.querySelector('.picker__detail'));
        const name = option.firstElementChild.getBoundingClientRect();
        const detail = option.querySelector('.picker__detail').getBoundingClientRect();
        return Math.round(detail.left - name.right);
      });
      assert.ok(gap >= 6, 'the detail is ' + gap + ' px from the name');
    } finally {
      await session.close();
    }
  });

  test('390 by 844: the first line ends in no dot', async () => {
    const session = await openShipped(PHONE);
    try {
      const { page } = session;
      await page.waitForSelector('[data-action="try-crowd"]', { timeout: 10000 });
      const seen = await page.evaluate(() => {
        const box = document.querySelector('.mov-line__try');
        const dot = box.querySelector('.mov-line__dot');
        const words = document.querySelector('#movement-line .mov-line__words');
        const link = box.querySelector('[data-action="try-crowd"]').getBoundingClientRect();
        const last = Array.from(words.childNodes).filter((node) => node !== box && node.nodeType === 3).pop();
        return { dotShown: dot.getClientRects().length > 0, display: getComputedStyle(box).display, leftEdge: Math.round(link.left - words.getBoundingClientRect().left), last: last ? last.textContent : '' };
      });
      assert.equal(seen.dotShown, false, 'a dot is left on the line: ' + JSON.stringify(seen));
    } finally {
      await session.close();
    }
  });
});

// ---- SV2-167b: the window's own fold waits for the focus to leave the controls, and the sizes it crosses are the same either way

const setSize = async (page, width, height) => {
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.waitForFunction((w, h) => window.innerWidth === w && window.innerHeight === h, { timeout: 10000 }, width, height);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
const foldedNow = (page) => page.$eval('.mov-top', (el) => el.dataset.folded);
const foldedIs = (page, wanted) => page.waitForFunction((value) => document.querySelector('.mov-top').dataset.folded === value, { timeout: 10000 }, wanted);

describe('the controls follow the window’s height and wait for the focus (SV2-167b)', () => {
  test('(a) height across 480 at 1280 wide folds and unfolds, and the reader’s Change wins after, and across a reload', async () => {
    const session = await openShipped({ width: 1280, height: 800, phone: false });
    try {
      const { page } = session;
      assert.equal(await foldedNow(page), 'false');
      await setSize(page, 1280, 460);
      await foldedIs(page, 'true');
      await setSize(page, 1280, 800);
      await foldedIs(page, 'false');
      await setSize(page, 1280, 460);
      await foldedIs(page, 'true');
      // the reader chooses: open, in a window that folds by itself
      await page.click('[data-action="change"]');
      await foldedIs(page, 'false');
      await setSize(page, 1280, 800);
      await setSize(page, 1280, 460);
      assert.equal(await foldedNow(page), 'false', 'the reader’s choice was left');
      await page.reload();
      await settled(page);
      assert.equal(await foldedNow(page), 'false', 'the reader’s choice did not outlast a reload');
    } finally {
      await session.close();
    }
  });

  test('(b) typing in Going to: the height crossing 480 folds nothing, text and list stay, and it folds once the focus leaves', async () => {
    const session = await openShipped({ width: 1280, height: 800, phone: false });
    try {
      const { page } = session;
      await page.focus('[data-control="going-to"]');
      await page.keyboard.type('1');
      await page.waitForFunction(() => document.querySelector('.mov-ctl__more--room [role="listbox"]:not([hidden])'), { timeout: 10000 });
      await setSize(page, 1280, 460);
      const seen = await page.evaluate(() => {
        const input = document.querySelector('[data-control="going-to"]');
        return { folded: document.querySelector('.mov-top').dataset.folded, hidden: document.querySelector('.mov-controls').hidden, focus: document.activeElement === input, value: input.value, list: document.querySelector('.mov-ctl__more--room [role="listbox"]:not([hidden])') !== null };
      });
      assert.deepEqual(seen, { folded: 'false', hidden: false, focus: true, value: '1', list: true });
      await page.evaluate(() => document.activeElement.blur());
      await foldedIs(page, 'true');
    } finally {
      await session.close();
    }
  });

  test('(c) the crowd-aware answer arriving late at 1280 by 460: the line and the legend settle with one turn at most, none under the bar', async () => {
    const session = await openShipped({ width: 1280, height: 460, phone: false });
    try {
      const { page } = session;
      assert.equal(await foldedNow(page), 'true');
      await page.evaluate(() => {
        // a turn is the mark changing its value (the attribute is written again with the same value by other redraws)
        globalThis.turns = 0;
        const card = document.querySelector('.mov-legend');
        let last = card.dataset.docked;
        new MutationObserver(() => { if (card.dataset.docked !== last) globalThis.turns += 1; last = card.dataset.docked; }).observe(card, { attributes: true, attributeFilter: ['data-docked'] });
      });
      await page.waitForSelector('[data-action="try-crowd"]', { visible: true, timeout: 10000 });
      await page.click('[data-action="try-crowd"]');
      await crowd(page, 'ready');
      await mapAtRest(page);
      const turns = await page.evaluate(() => globalThis.turns);
      assert.ok(turns <= 1, 'the legend docked or undocked ' + turns + ' times');
      assertClear(await legendClear(page), '1280 by 460 after the crowd-aware answer');
      const seen = await page.evaluate(() => {
        const line = document.querySelector('#movement-line').getBoundingClientRect();
        const bar = document.querySelector('.mov-bar').getBoundingClientRect();
        return { top: line.top, bottom: line.bottom, barTop: bar.top };
      });
      assert.ok(seen.top >= 0 && seen.bottom <= seen.barTop + 0.5, 'the first line is not above the bar: ' + JSON.stringify(seen));
    } finally {
      await session.close();
    }
  });
});

// ---- SV2-167c: what the second walk found

// (A) the first press of Change: a fresh visit, the section's scroll untouched, then the press by a mouse, a finger or Enter. The
// controls, Change and the first line are in view above the playback bar; where the controls are taller than the room above the bar
// they begin at the section's top, Who first (DESIGN 17.6), and the section is scrolled by 292 px at most (main's value).
const FIRST_PRESS = [
  { width: 1366, height: 460, phone: false, how: 'mouse' },
  { width: 1366, height: 460, phone: false, how: 'key' },
  { width: 1280, height: 460, phone: false, how: 'mouse' },
  { width: 1600, height: 460, phone: false, how: 'mouse' },
  { width: 880, height: 700, phone: false, how: 'mouse' },
  { width: 800, height: 390, phone: true, how: 'tap' },
  { width: 390, height: 844, phone: true, how: 'tap' },
  { width: 360, height: 640, phone: true, how: 'tap' },
  { width: 320, height: 568, phone: true, how: 'tap' },
  { width: 768, height: 1024, phone: true, how: 'tap' },
];

async function pressChange(page, how) {
  const at = await atRest(page, '[data-action="change"]');
  if (how === 'key') {
    await page.focus('[data-action="change"]');
    await page.keyboard.press('Enter');
  } else if (how === 'tap') await page.touchscreen.tap(at.left + at.width / 2, at.top + at.height / 2);
  else await page.mouse.click(at.left + at.width / 2, at.top + at.height / 2);
  await page.waitForSelector('.mov-top[data-folded="false"]');
  await mapAtRest(page);
}

const afterPress = (page) => page.evaluate(() => {
  const root = document.querySelector('.mov');
  const edge = root.getBoundingClientRect();
  const bar = document.querySelector('.mov-bar').getBoundingClientRect();
  const box = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top * 10) / 10, bottom: Math.round(r.bottom * 10) / 10 }; };
  const controls = document.querySelector('.mov-controls');
  const change = document.querySelector('[data-action="change"]');
  const at = change.getBoundingClientRect();
  const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
  return {
    scroll: Math.round(root.scrollTop),
    top: Math.round(edge.top),
    floor: Math.round(Math.min(edge.bottom, bar.top)),
    controls: box(controls),
    who: box(controls.firstElementChild),
    line: box(document.querySelector('#movement-line')),
    change: box(change),
    changeHit: hit !== null && (change.contains(hit) || hit.contains(change)),
  };
});

describe('the first press of Change brings the controls into view (SV2-167c item A)', () => {
  for (const size of FIRST_PRESS) {
    test(size.width + ' by ' + size.height + (size.phone ? ' touch' : '') + ', ' + size.how + ': the controls, Change and the first line are in view, the legend is not under the bar', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        await mapAtRest(page);
        assert.equal(await page.$eval('.mov-top', (el) => el.dataset.folded), 'true', 'the case starts folded: a window this size folds the controls by itself');
        await pressChange(page, size.how);
        // the docked legend line or card is wholly above the bar, or wholly below the window (to be reached by scrolling): never partly under the bar
        const legend = await legendClear(page);
        const below = legend.top >= (await page.evaluate(() => window.innerHeight)) - 1;
        assert.ok(below || (legend.own === true && legend.bottom <= legend.barTop + 1), size.width + 'x' + size.height + ' after the press: the legend ' + legend.what + ' is partly under the bar: ' + JSON.stringify(legend));
        const seen = await afterPress(page);
        const room = seen.floor - seen.top;
        const tall = seen.controls.bottom - seen.controls.top > room;
        const said = size.width + 'x' + size.height + ' ' + size.how + ': ' + JSON.stringify(seen);
        assert.ok(seen.scroll <= 292, 'the section was scrolled ' + seen.scroll + ' px, 292 at most: ' + said);
        if (tall) {
          assert.ok(Math.abs(seen.who.top - seen.top) <= 1, 'the controls are taller than the room above the bar and do not begin at their top, Who first: ' + said);
        } else {
          assert.ok(seen.line.top >= seen.top - 1, 'the first line is above the section’s top: ' + said);
          assert.ok(seen.change.top >= seen.top - 1 && seen.change.bottom <= seen.floor + 1, 'Change is out of view: ' + said);
          assert.equal(seen.changeHit, true, 'something covers Change: ' + said);
          assert.ok(seen.controls.bottom <= seen.floor + 1, 'the controls run ' + (seen.controls.bottom - seen.floor) + ' px under the bar: ' + said);
        }
      } finally {
        await session.close();
      }
    });
  }
});

// (B) crowd-aware with Going to a room, on the shipped sample and on the two halls, at 360 and 320
describe('the crowd-aware line that names a room is three lines at most at 360 and 320 (SV2-167c item B)', () => {
  for (const width of [360, 320]) {
    const size = { name: String(width), width, height: 844, phone: true };
    test(width + ': Going to Room 204 on the shipped sample', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        await change(page, { routes: 'crowd', toRoomId: 'rsample204' });
        await crowd(page, 'ready');
        const said = await line(page);
        assert.match(said, /Room 204/, said);
        const lines = await firstLineFitted(page);
        assert.ok(lines <= 3, 'the first line is ' + lines + ' lines at ' + width + ' px: ' + said);
      } finally {
        await session.close();
      }
    });

    test(width + ': the halls, every room, where groups take another way with a saved time', async () => {
      const session = await open(size, 'halls');
      try {
        const { page } = session;
        const rooms = await page.evaluate(() => globalThis.sv2.store.project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room').map((space) => space.id)));
        let saved = 0;
        for (const toRoomId of rooms) {
          await change(page, { routes: 'crowd', toRoomId });
          await crowd(page, 'ready');
          const said = await line(page);
          const lines = await firstLineFitted(page);
          if (/less waiting/.test(said)) saved += 1;
          assert.ok(lines <= 3, 'the first line is ' + lines + ' lines at ' + width + ' px: ' + said);
        }
        assert.ok(saved >= 2, 'the case needs rooms where groups save time: ' + saved);
      } finally {
        await session.close();
      }
    });
  }
});

// (C) a teacher with one period note that is too long, school edited as in the walk: Dr. Quillfeather in two rooms in Period 6
describe('one period note that is too long fits three lines on a phone, in full in Travel time (SV2-167c items C and D)', () => {
  for (const width of [390, 360, 320]) {
    const size = { name: String(width), width, height: 844, phone: true };
    test(width + ': Dr. Quillfeather, two walks that do not fit and a note', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        await putProject(page, shippedLate(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project))), true));
        await change(page, { who: 'teacher', teacherId: 'tsample003' });
        const lines = await firstLineFitted(page);
        const said = await page.$eval('#movement-line .mov-line__words', (el) => el.innerText.replace(/\s+/g, ' ').trim());
        assert.ok(lines <= 3, 'the first line is ' + lines + ' lines at ' + width + ' px: ' + said);
        assert.match(said, /Two rooms in Period 6\.$/, 'the note is a few words: ' + said);
        assert.ok(!/\(/.test(said), 'the rooms in brackets are in the line: ' + said);
        // the full words are in Travel time, under the table, with no "null" anywhere in the tab (item D)
        await inspectorTab(page, 'tables');
        await page.waitForSelector('#inspector [data-travel="teacher-notes"]:not([hidden])');
        const tab = await page.$eval('#inspector [data-panel="tables"]', (el) => el.textContent.replace(/\s+/g, ' ').trim());
        assert.match(tab, /In Period 6 Dr\. Quillfeather is in two rooms \(.+\), so no walk is drawn to or from it\./, tab);
        assert.ok(!/null|undefined|NaN/.test(tab), 'Travel time holds "null": ' + tab);
      } finally {
        await session.close();
      }
    });
  }
});

describe('Travel time of a teacher with notes holds no "null" (SV2-167c item D)', () => {
  test('Ms. Halloran in two rooms in three periods: the notes begin with the first note, and every note is there', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await putProject(page, shippedLate(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project))), true));
      await change(page, { who: 'teacher', teacherId: HALLORAN });
      await inspectorTab(page, 'tables');
      await page.waitForSelector('#inspector [data-travel="teacher-notes"]:not([hidden])');
      const notes = await text(page, '#inspector [data-travel="teacher-notes"]');
      assert.match(notes, /^In Period \d/, 'the notes begin with something else: ' + notes);
      assert.equal(notes.split('so no walk is drawn').length - 1, 3, 'three notes: ' + notes);
      const tab = await text(page, '#inspector [data-panel="tables"]');
      assert.ok(!/null|undefined|NaN/.test(tab), 'Travel time holds "null": ' + tab);
    } finally {
      await session.close();
    }
  });
});

// (G) the teacher's table: the rule runs under the whole row and each cell is one line
describe('a teacher’s table has its rule under the whole row and every cell on two lines at most (SV2-167c item G, SV2-167d)', () => {
  test('1440 by 900, Dr. Quillfeather with a walk that does not fit', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await putProject(page, shippedLate(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project))), false));
      await change(page, { who: 'teacher', teacherId: 'tsample003' });
      await inspectorTab(page, 'tables');
      await page.waitForSelector('#inspector [data-travel="teacher-table"] tbody tr');
      await mapAtRest(page);
      const seen = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('#inspector [data-travel="teacher-table"] tbody tr'));
        return rows.map((row) => Array.from(row.children).map((cell) => {
          const style = getComputedStyle(cell);
          const range = document.createRange();
          range.selectNodeContents(cell);
          const lines = new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size;
          return { text: cell.textContent.trim(), rule: style.borderTopStyle !== 'none' && Number.parseFloat(style.borderTopWidth) > 0, lines };
        }));
      });
      assert.ok(seen.length >= 1 && seen[0].length === 6, 'the case needs a walk with its six cells');
      for (const row of seen) {
        assert.deepEqual(row.filter((cell) => !cell.rule).map((cell) => cell.text), [], 'the rule stops short of these cells');
        assert.deepEqual(row.filter((cell) => cell.lines > 2).map((cell) => cell.text + ' (' + cell.lines + ' lines)'), [], 'these cells are on more than two lines (SV2-167d: a cell wraps between words, two lines at most)');
      }
    } finally {
      await session.close();
    }
  });
});

// (E) a room chosen under Going to is a chip beside the picker, which gives up the width: Day type stays on its row
describe('the Going to chip does not push Day type off its row at 1440 by 900 (SV2-167c item E)', () => {
  test('Day type stays level with Bells and Routes, the stage starts within 20 px of where it did, and the hint is two lines', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await openControls(page);
      const before = await mapAtRest(page);
      await change(page, { toRoomId: 'rsample204' });
      assert.equal(await page.$eval('[data-control="room-chip"]', (el) => el.hidden), false, 'the chip is there');
      const after = await mapAtRest(page);
      const rows = await page.evaluate(() => {
        const top = (el) => Math.round(el.getBoundingClientRect().top);
        const hint = document.querySelector('.mov-ctl__hint--filters');
        return {
          day: top(document.querySelector('[data-control="day"]').closest('.mov-ctl')),
          bells: top(document.querySelector('[data-control="bells-box"]')),
          routes: top(document.querySelector('[data-control="routes"]')),
          going: top(document.querySelector('[data-control="going-to"]')),
          hintLines: Math.round(hint.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(hint).lineHeight)),
        };
      });
      assert.ok(Math.abs(rows.day - rows.bells) <= 6 && Math.abs(rows.routes - rows.bells) <= 6, 'Day type is not on the row of Bells and Routes: ' + JSON.stringify(rows));
      assert.ok(rows.day > rows.going + 20, 'Day type is up beside Going to: ' + JSON.stringify(rows));
      assert.ok(Math.abs(after.top - 306) <= 20 && Math.abs(after.top - before.top) <= 20, 'the stage starts at ' + after.top + ' px with the chip, ' + before.top + ' without');
      assert.ok(rows.hintLines <= 2, 'the hint is ' + rows.hintLines + ' lines');
    } finally {
      await session.close();
    }
  });
});


// ---- SV2-167d

// (1) the teacher's Travel time at 1440 by 900 (region 295 px): all six columns in view with no sideways scroll, Fits whole, no word broken
describe('a teacher’s Travel time shows every column, Fits whole, with no sideways scroll at 1440 by 900 (SV2-167d item 1)', () => {
  test('Dr. Quillfeather with a walk that does not fit: "no, 36 s over" is in the box, words whole, cells on two lines at most', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await putProject(page, shippedLate(await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project))), false));
      await change(page, { who: 'teacher', teacherId: 'tsample003' });
      await inspectorTab(page, 'tables');
      await page.waitForSelector('#inspector [data-travel="teacher-table"] tbody tr');
      await mapAtRest(page);
      const seen = await page.evaluate(() => {
        const box = document.querySelector('#inspector [data-travel="day"]');
        const edge = box.getBoundingClientRect();
        const row = box.querySelector('tbody tr');
        const cells = Array.from(row.children);
        const fits = cells[5];
        const lines = (cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          return new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size;
        };
        return {
          region: Math.round(edge.width),
          scrolls: box.scrollWidth > box.clientWidth + 1,
          fits: fits.textContent.trim(),
          fitsRight: Math.round(fits.getBoundingClientRect().right - edge.right),
          fitsTextRight: Math.round(Math.max(...Array.from(fits.querySelectorAll('span')).map((el) => el.getBoundingClientRect().right)) - edge.right),
          cut: cells.filter((cell) => cell.getBoundingClientRect().right > edge.right + 1).map((cell) => cell.textContent.trim()),
          lines: cells.map(lines),
          ruleLeft: Math.round(cells[0].getBoundingClientRect().left),
          ruleRight: Math.round(cells[5].getBoundingClientRect().right),
        };
      });
      assert.equal(seen.fits, 'no, 36 s over');
      assert.equal(seen.scrolls, false, 'the table scrolls sideways: ' + JSON.stringify(seen));
      assert.deepEqual(seen.cut, [], 'cells run out of the box: ' + JSON.stringify(seen));
      assert.ok(seen.fitsTextRight <= 0, 'Fits is out of view: ' + JSON.stringify(seen));
      assert.ok(seen.lines.every((n) => n <= 2), 'a cell is on more than two lines: ' + JSON.stringify(seen));
      assert.deepEqual(await brokenWords(page, '#inspector [data-travel="day"]'), [], 'a word is broken');
    } finally {
      await session.close();
    }
  });
});

// (2) the Going to chip names the room in full for the sample's rooms and Cafeteria; a long name ends in an ellipsis, in full in the title
describe('the Going to chip at 1440 by 900 names the room in full (SV2-167d item 2)', () => {
  test('every room of the sample: the name is whole, Day type stays on its row, the stage starts within 20 px of 306', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      await openControls(page);
      const ids = await page.evaluate(() => globalThis.sv2.store.project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room').map((space) => space.id)));
      assert.ok(ids.includes('rsamplecaf') && ids.includes('rsample204'));
      for (const toRoomId of ids) {
        await change(page, { toRoomId });
        const after = await mapAtRest(page);
        const seen = await page.evaluate(() => {
          const top = (el) => Math.round(el.getBoundingClientRect().top);
          const bdi = document.querySelector('[data-control="room-chip"] .chip bdi');
          return {
            name: bdi.textContent,
            title: bdi.closest('.chip').title,
            cut: bdi.scrollWidth > bdi.clientWidth,
            day: top(document.querySelector('[data-control="day"]').closest('.mov-ctl')),
            bells: top(document.querySelector('[data-control="bells-box"]')),
            routes: top(document.querySelector('[data-control="routes"]')),
          };
        });
        const said = toRoomId + ': ' + JSON.stringify(seen);
        assert.equal(seen.cut, false, 'the name ends in an ellipsis: ' + said);
        assert.equal(seen.title, seen.name, 'the chip’s title is not the room’s name: ' + said);
        assert.ok(Math.abs(seen.day - seen.bells) <= 6 && Math.abs(seen.routes - seen.bells) <= 6, 'Day type is not on the row of Bells and Routes: ' + said);
        assert.ok(Math.abs(after.top - 306) <= 20, 'the stage starts at ' + after.top + ' px: ' + said);
      }
    } finally {
      await session.close();
    }
  });

  test('a long name of another school ends in an ellipsis and is whole in the chip’s title', async () => {
    const session = await openShipped(DESKTOP);
    try {
      const { page } = session;
      const project = await page.evaluate(() => JSON.parse(JSON.stringify(globalThis.sv2.store.project)));
      const room = project.building.floors.flatMap((floor) => floor.spaces).find((space) => space.id === 'rsample204');
      room.number = 'Auditorium of the Northern Wing';
      await putProject(page, project);
      await openControls(page);
      await change(page, { toRoomId: 'rsample204' });
      const seen = await page.evaluate(() => {
        const bdi = document.querySelector('[data-control="room-chip"] .chip bdi');
        return { cut: bdi.scrollWidth > bdi.clientWidth, ellipsis: getComputedStyle(bdi).textOverflow, title: bdi.closest('.chip').title };
      });
      assert.equal(seen.cut, true, 'a name this long is not cut');
      assert.equal(seen.ellipsis, 'ellipsis');
      assert.equal(seen.title, 'Auditorium of the Northern Wing');
    } finally {
      await session.close();
    }
  });
});

// (3) crowd-aware with Going to and one transition chosen, on the shipped sample, at 360 and 320
describe('the crowd-aware line with Going to a room and one transition is three lines at most at 360 and 320 (SV2-167d item 3)', () => {
  for (const width of [360, 320]) {
    test(width + ': Room 204, Room 102, Room 103 and the Cafeteria in every transition', async () => {
      const session = await openShipped({ name: String(width), width, height: 844, phone: true });
      try {
        const { page } = session;
        let seen = 0;
        for (const toRoomId of ['rsample204', 'rsample102', 'rsample103', 'rsamplecaf']) {
          for (const transition of [1, 2, 3, 4, 5, 6]) {
            await change(page, { routes: 'crowd', toRoomId, transition });
            await crowd(page, 'ready');
            const said = await line(page);
            if (!/^Crowd-aware routes/.test(said)) continue;
            seen += 1;
            const lines = await firstLineFitted(page);
            assert.ok(lines <= 3, 'the first line is ' + lines + ' lines at ' + width + ' px: ' + said);
          }
        }
        assert.ok(seen >= 8, 'the case needs lines that name a room and a transition: ' + seen);
      } finally {
        await session.close();
      }
    });
  }
});

// ---- SV2-173: what the last looks left (every case fails on 8fd81749)

// the first line and Change whole inside the window (on a phone the first line is in the head above the section's own box)
async function lineInView(page) {
  return page.evaluate(() => {
    const box = (selector) => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
    };
    const line = box('#movement-line');
    const change = box('[data-action="change"]');
    const edge = { top: 0, bottom: innerHeight };
    const inside = (rect) => rect.top >= edge.top - 1 && rect.bottom <= edge.bottom + 1;
    return { ok: inside(line) && inside(change), line, change, edge };
  });
}

// the window made another height, waited on the page's own record of the window it compared (rearm's data-window) and the map's rest
async function windowTo(page, size, height) {
  await page.setViewport({ width: size.width, height, deviceScaleFactor: 1, hasTouch: size.phone === true, isMobile: size.phone === true });
  await page.waitForFunction((wanted) => document.querySelector('.mov')?.dataset.window === wanted, { timeout: 15000 }, size.width + 'x' + height);
  await mapAtRest(page);
}

describe('the controls opened by Change keep the first line and Change in view (SV2-173 item 1)', () => {
  for (const size of [{ name: '1366 by 460', width: 1366, height: 460, phone: false }, { name: '390 by 844', width: 390, height: 844, phone: true }]) {
    test(size.name + ': Change, the window 140 px taller and back, Fit, and leaving and returning', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        const said = async (step) => {
          await mapAtRest(page);
          const seen = await lineInView(page);
          assert.ok(seen.ok, step + ': the first line and Change are in view: ' + JSON.stringify(seen));
        };
        await openControls(page);
        await said('after Change');
        await windowTo(page, size, size.height + 140);
        await said('the window 140 px taller');
        await windowTo(page, size, size.height);
        await said('the window back');
        // the click is made in the page: a pointer's own scroll to the button is the reader's, not the map's
        await page.evaluate(() => document.querySelector('[data-action="fit"]').click());
        await said('after Fit');
        await page.evaluate(() => {
          globalThis.__was = document.querySelector('.mov');
          location.hash = '#schedule';
        });
        await page.waitForFunction(() => !document.querySelector('.mov') || document.querySelector('.mov') !== globalThis.__was, { timeout: 15000 });
        await page.evaluate(() => {
          location.hash = '#movement';
        });
        await page.waitForFunction(() => document.querySelector('.mov') && document.querySelector('.mov') !== globalThis.__was, { timeout: 15000 });
        await settled(page);
        await said('back from another tab');
      } finally {
        await session.close();
      }
    });
  }
});

// the section's scroll, and how much of the stage is in view above the playback bar (SV2-173b)
async function scrollAndStage(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-fit]').getBoundingClientRect();
    const bar = document.querySelector('.mov-bar');
    const foot = bar && bar.getClientRects().length > 0 ? bar.getBoundingClientRect().top : innerHeight;
    const button = document.querySelector('[data-action="fit"]').getBoundingClientRect();
    const inView = Math.max(0, Math.min(stage.bottom, foot, innerHeight) - Math.max(stage.top, 0));
    return { scrollTop: Math.round(document.querySelector('.mov').scrollTop), stageInView: Math.round(inView), buttonInView: button.top >= 0 && button.bottom <= foot, foot: Math.round(foot) };
  });
}

describe('Fit with the controls open by Change changes the zoom and the centring only (SV2-173b)', () => {
  for (const size of [{ name: '1366 by 460', width: 1366, height: 460, phone: false }, { name: '390 by 844', width: 390, height: 844, phone: true }]) {
    test(size.name + ': the reader scrolled to the map by the wheel presses Fit and the section does not move', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        await openControls(page);
        await mapAtRest(page);
        await page.mouse.move(size.width / 2, Math.round(size.height / 2)); // over the section's own box
        let seen = await scrollAndStage(page);
        for (let step = 0; step < 30 && !(seen.buttonInView && seen.stageInView >= 60); step += 1) {
          await page.mouse.wheel({ deltaY: 60 });
          await page.waitForFunction((was) => Math.round(document.querySelector('.mov').scrollTop) !== was, { timeout: 5000 }, seen.scrollTop);
          await mapAtRest(page);
          seen = await scrollAndStage(page);
        }
        assert.ok(seen.buttonInView && seen.stageInView >= 60 && seen.scrollTop > 0, 'the reader scrolled to the map with Fit in reach: ' + JSON.stringify(seen));
        await page.click('[data-action="fit"]');
        await mapAtRest(page);
        const now = await scrollAndStage(page);
        assert.ok(Math.abs(now.scrollTop - seen.scrollTop) <= 1, 'the section stays where the reader had it: ' + JSON.stringify({ before: seen, after: now }));
        assert.ok(now.stageInView >= seen.stageInView - 1 && now.stageInView > 0, 'the map stays in view: ' + JSON.stringify({ before: seen, after: now }));
      } finally {
        await session.close();
      }
    });

    test(size.name + ': the reader not scrolled presses Fit and the first line and Change stay in view where they were', async () => {
      const session = await openShipped(size);
      try {
        const { page } = session;
        await openControls(page);
        await mapAtRest(page);
        const seen = await scrollAndStage(page);
        assert.ok((await lineInView(page)).ok, 'the first line and Change are in view before Fit');
        await page.evaluate(() => document.querySelector('[data-action="fit"]').click());
        await mapAtRest(page);
        const now = await scrollAndStage(page);
        assert.ok(Math.abs(now.scrollTop - seen.scrollTop) <= 1, 'the section did not move: ' + JSON.stringify({ before: seen, after: now }));
        const line = await lineInView(page);
        assert.ok(line.ok, 'the first line and Change are in view after Fit: ' + JSON.stringify(line));
      } finally {
        await session.close();
      }
    });
  }
});

describe('Going to: text typed and not chosen does not stay as if it were a filter (SV2-173 item 2)', () => {
  let session;
  let page;
  before(async () => {
    session = await open(DESKTOP);
    page = session.page;
    await openControls(page);
  });
  after(async () => {
    if (session) await session.close();
  });
  const typed = () => page.$eval('[data-control="going-to"]', (el) => el.value);

  test('Escape clears the text, and no room is set', async () => {
    await page.click('[data-control="going-to"]');
    await page.keyboard.type('20');
    assert.equal(await typed(), '20');
    await page.keyboard.press('Escape');
    assert.equal(await typed(), '');
    assert.equal((await choice(page)).toRoomId, null);
  });

  test('Tab clears the text too, and the focus goes on', async () => {
    await page.click('[data-control="going-to"]');
    await page.keyboard.type('20');
    await page.keyboard.press('Tab');
    assert.equal(await typed(), '');
    assert.equal((await choice(page)).toRoomId, null);
  });

  test('with a room chosen the chip stays and the typed text goes', async () => {
    await change(page, { toRoomId: 'rsample204' });
    await page.waitForSelector('[data-control="room-chip"] .chip');
    await page.click('[data-control="going-to"]');
    await page.keyboard.type('30');
    await page.keyboard.press('Escape');
    assert.equal(await typed(), '');
    assert.equal(await page.$$eval('[data-control="room-chip"] .chip', (chips) => chips.length), 1);
    await change(page, { toRoomId: null });
  });
});

describe('a room of the subject asked for reads as a plain sentence (SV2-173 item 3)', () => {
  test('Room 204 and World Languages: "Room 204 (a World Languages room)", not "if it is"', async () => {
    const session = await open(DESKTOP);
    try {
      const { page } = session;
      const found = await page.evaluate(() => {
        const project = document.querySelector('.mov').movement.state.project;
        const room = project.building.floors.flatMap((floor) => floor.spaces).find((space) => space.kind === 'room' && space.number === '204');
        const subject = project.subjects.find((each) => each.id === room.subjectId);
        return { roomId: room.id, subjectId: subject.id, name: subject.name };
      });
      assert.equal(found.name, 'World Languages');
      await change(page, { toRoomId: found.roomId, subjectId: found.subjectId });
      const said = await line(page);
      assert.match(said, /Room 204 \(a World Languages room\)/);
      assert.doesNotMatch(said, /if it is/);
    } finally {
      await session.close();
    }
  });
});

describe('the crowd-aware Summary draws a rule under every group, "another way" included (SV2-173 item 4)', () => {
  test('a group name cell has the rule its figures have, on every row', async () => {
    const session = await open(DESKTOP, 'halls');
    try {
      const { page } = session;
      await change(page, { routes: 'crowd' });
      await crowd(page, 'ready');
      await inspectorTab(page, 'summary');
      await page.waitForSelector('#inspector .mov-groups__table tr[data-another]');
      const rows = await page.$$eval('#inspector .mov-groups__table tbody tr', (list) => list.map((tr) => ({
        another: tr.dataset.another === 'true',
        rules: [...tr.children].map((cell) => getComputedStyle(cell).borderTopWidth),
      })));
      assert.ok(rows.some((row) => row.another), 'the case needs a group on another way');
      for (const row of rows) {
        assert.ok(row.rules.every((width) => width === row.rules[0] && width !== '0px'), 'every cell of the row has the same rule: ' + JSON.stringify(row));
      }
    } finally {
      await session.close();
    }
  });
});
