// The ways into a teacher's movement, in a real browser: node test/browser/w8-ways-in.mjs
//
// SV2-156 (DESIGN 17.2 and 17.7 item 10). Each row of Schedule › Teachers has a
// Movement button, named for the teacher (Movement for Ms. Halloran), and the
// Checks finding about a teacher's walk has a Show: both open Movement at
// `#movement/teacher/<id>`, the finding's on its own day type and the period
// the walk leaves, and Back goes to the tab they were pressed on. Pointer and
// keyboard at 1280, touch at 390 (the phone's Teachers table is the same
// table). The school is the plain sample with every second teacher given a
// second room, which gives teachers walks; for the finding it has no bell
// times and 30 seconds of passing time, so Ms. Halloran's walk does not fit.
//
// Every wait is on a state the page sets: the schedule section's `data-pending`
// gone, the movement view holding the answer for the store's project and the
// choice the address names; never a first paint and never a sleep.

import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { openPlanner, atRest, launch, startServer, loadModule } from './harness.mjs';
import { plainSchool } from '../engine/helpers.mjs';

const HALLORAN = 'tsample001';
const DAY_A = 'dsample00a';
const clone = (value) => JSON.parse(JSON.stringify(value));

let server;
let browser;

before(async () => {
  server = await startServer();
  browser = await launch();
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
});

// the plain sample, with every second teacher given a second room
function walkers() {
  const project = clone(plainSchool());
  const rooms = project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room'));
  project.teachers.forEach((teacher, i) => {
    if (i % 2) return;
    const other = rooms[(i * 7 + 3) % rooms.length];
    if (!other || teacher.roomIds.includes(other.id)) return;
    teacher.roomIds.push(other.id);
    other.teacherIds = [...(other.teacherIds || []), teacher.id];
  });
  return project;
}

// the same school with a bell schedule that has no times, so it too has 30 s of passing time, and the periods it
// leaves off (none, or periods 2 and 3, which makes some walks run across them)
const TESTING = 'bsample0ts';
function lateWithBells(off) {
  const project = late();
  project.bellSchedules = [{ id: TESTING, name: 'Testing', short: '', bells: Array.from({ length: project.settings.periods }, () => null), off }];
  return project;
}

// no bell times and 30 s of passing time: Ms. Halloran's 57 s walk does not fit
function late() {
  const project = walkers();
  for (const dayType of project.dayTypes) if (dayType.own) dayType.bells = dayType.bells.map(() => ({ start: '', end: '' }));
  project.settings.defaultPassingSeconds = 30;
  return project;
}

async function open(hash, size, project) {
  const session = await openPlanner({ hash, theme: 'light', width: size.width, height: size.height, mobile: size.phone, browser, server });
  const { page } = session;
  await page.evaluate(async (next) => {
    const { store } = globalThis.sv2;
    next.settings.theme = store.project.settings.theme;
    store.replace(next);
    // the answer the checks on walks are made from
    await store.derived.results().catch(() => null);
  }, project);
  return session;
}

const scheduleSettled = (page) => page.waitForFunction(() => {
  const section = document.querySelector('.sch');
  return Boolean(section) && section.dataset.pending !== 'true' && document.querySelector('link[data-sheet="schedule"]')?.sheet !== null;
}, { timeout: 30000 });

// the movement view holds the answer for the store's project, and the choice it was given is the one wanted
function movementShows(page, wanted) {
  return page.waitForFunction((expected) => {
    const section = document.querySelector('.mov');
    if (!section || section.dataset.styled !== 'true' || section.dataset.pending === 'true' || !section.movement) return false;
    const { movement } = section;
    if (movement.state === null || movement.state.results === null || movement.state.project !== globalThis.sv2.store.project) return false;
    const choice = movement.choice;
    return Object.keys(expected).every((key) => choice[key] === expected[key]);
  }, { timeout: 30000 }, wanted);
}

const choiceOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(document.querySelector('.mov').movement.choice)));
const hashOf = (page) => page.evaluate(() => location.hash);

// Back: the page goes to the address before, and the section it names has drawn
async function back(page, hash) {
  await page.goBack();
  await page.waitForFunction((wanted) => location.hash === wanted, { timeout: 30000 }, hash);
}

// A control pressed the way a person reaches it: a mouse, a finger, or the keyboard.
async function press(page, mode, selector) {
  await page.evaluate((wanted) => document.querySelector(wanted).scrollIntoView({ block: 'center', inline: 'center' }), selector);
  if (mode === 'keyboard') {
    await page.focus(selector);
    await page.keyboard.press('Enter');
    return;
  }
  const box = await atRest(page, selector);
  if (mode === 'touch') await page.touchscreen.tap(box.left + box.width / 2, box.top + box.height / 2);
  else await page.mouse.click(box.left + box.width / 2, box.top + box.height / 2);
}

const CASES = [
  { size: { name: '1280', width: 1280, height: 900, phone: false }, mode: 'pointer' },
  { size: { name: '1280', width: 1280, height: 900, phone: false }, mode: 'keyboard' },
  { size: { name: '390', width: 390, height: 844, phone: true }, mode: 'touch' },
];

describe('what the browser tells the page of a Back (SV2-157b)', () => {
  test('popstate fires for a hash set as well as for a Back, so only the Navigation API’s traverse says Back', async () => {
    const session = await open('#schedule/teachers', { width: 1280, height: 900, phone: false }, walkers());
    try {
      const { page } = session;
      await scheduleSettled(page);
      const log = await page.evaluate(() => new Promise((resolve) => {
        const seen = [];
        window.addEventListener('popstate', () => seen.push('popstate'));
        navigation.addEventListener('navigate', (event) => seen.push('navigate:' + event.navigationType));
        location.hash = '#schedule/checks';
        const wait = () => (location.hash === '#schedule/checks' ? history.back() : requestAnimationFrame(wait));
        wait();
        const done = () => (location.hash === '#schedule/teachers' && seen.length >= 4 ? resolve(seen) : requestAnimationFrame(done));
        setTimeout(done, 0);
      }));
      assert.deepEqual(log, ['navigate:push', 'popstate', 'navigate:traverse', 'popstate'], 'popstate: ' + JSON.stringify(log));
    } finally {
      await session.close();
    }
  });
});

describe('how a restore after Back ends (SV2-157b)', () => {
  const SHORT = { width: 1280, height: 480, phone: false };

  // Teachers scrolled to its last row, the Movement button there pressed, and Back; resolves with the page in a restore that is running
  async function backIntoRestore() {
    const session = await open('#schedule/teachers', SHORT, walkers());
    const { page } = session;
    await scheduleSettled(page);
    const last = await page.$$eval('.sch-teachers tr[data-teacher]', (rows) => rows[rows.length - 1].dataset.teacher);
    const button = '.sch-teachers tr[data-teacher="' + last + '"] [data-action="movement"]';
    await page.evaluate((wanted) => document.querySelector(wanted).scrollIntoView({ block: 'end' }), button);
    const top = await page.evaluate(() => document.querySelector('main').scrollTop);
    assert.ok(top > 0, 'the Teachers tab does not scroll in this window');
    await page.$eval(button, (el) => el.focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await movementShows(page, { who: 'teacher', teacherId: last });
    // the restore is held at its first frame by the page: frames do not run while this promise is not resolved
    await page.evaluate(() => {
      // only the restore's own frame is held (its function is named restoreTick); the page's other frames run
      const real = window.requestAnimationFrame.bind(window);
      // the clock stands still while the restore is held, so its deadline does not run out meanwhile
      const realNow = performance.now.bind(performance);
      let lost = 0;
      globalThis.__heldAt = null;
      performance.now = () => (globalThis.__heldAt === null ? realNow() : globalThis.__heldAt) - lost;
      globalThis.__release = () => {
        globalThis.__hold = false;
        if (globalThis.__heldAt !== null) lost += realNow() - globalThis.__heldAt;
        globalThis.__heldAt = null;
        const next = globalThis.__held;
        globalThis.__held = null;
        if (next) real(next);
      };
      window.requestAnimationFrame = (fn) => (globalThis.__hold && fn.name === 'restoreTick' ? (globalThis.__held = fn, globalThis.__heldAt = realNow(), 0) : real(fn));
      globalThis.__hold = true;
    });
    await page.goBack();
    await page.waitForFunction(() => globalThis.sv2.restore.runs > globalThis.sv2.restore.ended && globalThis.__held, { timeout: 15000 });
    return { session, page, top, last };
  }
  const letRun = (page) => page.evaluate(() => globalThis.__release());
  const ended = (page) => page.waitForFunction(() => globalThis.sv2.restore.runs === globalThis.sv2.restore.ended, { timeout: 8000 });

  test('a wheel, a key or a touch between two frames ends it before it applies (M1)', async () => {
    const { session, page, top } = await backIntoRestore();
    try {
      await page.evaluate(() => {
        document.querySelector('main').scrollTop = 3;
        window.dispatchEvent(new WheelEvent('wheel', { deltaY: 5, bubbles: true }));
      });
      await letRun(page);
      await ended(page);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const now = await page.evaluate(() => document.querySelector('main').scrollTop);
      assert.ok(Math.abs(now - 3) <= 1 && Math.abs(now - top) > 5, 'the restore applied after the reader’s own scroll: ' + now + ' (it was at ' + top + ')');
    } finally {
      await session.close();
    }
  });

  test('a new route ends it (M2)', async () => {
    const { session, page } = await backIntoRestore();
    try {
      await page.evaluate(() => {
        location.hash = '#schedule/checks';
      });
      await ended(page);
      await page.waitForFunction(() => document.querySelector('.sch') && location.hash === '#schedule/checks', { timeout: 8000 });
      await letRun(page);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => globalThis.sv2.restore.runs), await page.evaluate(() => globalThis.sv2.restore.ended));
    } finally {
      await session.close();
    }
  });

  test('a focus that moves elsewhere ends it, and the restore’s own focus does not (M2)', async () => {
    const { session, page, top } = await backIntoRestore();
    try {
      // the scroll is moved with the focus, so a restore that went on would be seen to put it back
      await page.evaluate(() => {
        document.querySelector('main').scrollTop = 3;
        const other = document.querySelector('.rail__item[data-section="building"]');
        other.focus();
      });
      await ended(page);
      await letRun(page);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const now = await page.evaluate(() => ({ held: document.activeElement.dataset.section || '', top: document.querySelector('main').scrollTop }));
      assert.equal(now.held, 'building', 'the restore took the focus back from where the reader put it');
      assert.ok(Math.abs(now.top - 3) <= 1 && Math.abs(now.top - top) > 5, 'the restore applied after the focus moved: the scroll is ' + now.top + ' (it was at ' + top + ')');
    } finally {
      await session.close();
    }
  });

  test('it ends by itself, once the scroll and the focus are in place and steady, within 1.5 s (M3)', async () => {
    const { session, page, last } = await backIntoRestore();
    try {
      await scheduleSettled(page);
      // timed from the frame it is let run, with its whole deadline still before it: an end at the deadline is not under a second
      const took = await page.evaluate(() => new Promise((resolve) => {
        globalThis.__release();
        const began = performance.now();
        const watch = () => (globalThis.sv2.restore.runs === globalThis.sv2.restore.ended ? resolve(performance.now() - began) : requestAnimationFrame(watch));
        watch();
      }));
      assert.ok(took < 1000, 'the restore ran for ' + Math.round(took) + ' ms: it did not end early');
      assert.equal(await page.evaluate(() => document.activeElement.closest('tr') && document.activeElement.closest('tr').dataset.teacher), last, 'the focus is not on the button that was pressed');
    } finally {
      await session.close();
    }
  });

  test('a control is found only when exactly one on the page is it (M4)', async () => {
    const session = await open('#schedule/teachers', SHORT, walkers());
    try {
      const { page } = session;
      await scheduleSettled(page);
      const result = await page.evaluate(() => {
        const { describe, find } = globalThis.sv2.restore;
        const button = document.querySelector('.sch-teachers [data-action="movement"]');
        const found = describe(button);
        const once = find(found) === button;
        // the same control twice, in a row of the same kind: not found
        const twin = button.cloneNode(true);
        button.after(twin);
        const twice = find(found);
        twin.remove();
        // an id says which: found though a twin has the same words
        button.id = 'only-me';
        const withId = describe(button);
        const twin2 = button.cloneNode(true);
        twin2.id = 'not-me';
        button.after(twin2);
        const byId = find(withId) === button;
        twin2.remove();
        button.removeAttribute('id');
        return { once, twice, byId, fields: Object.keys(found) };
      });
      assert.equal(result.once, true, 'a control that is the only one is not found');
      assert.equal(result.twice, null, 'a control with a twin is found: the focus would go to the wrong one');
      assert.equal(result.byId, true, 'an id does not say which');
      assert.ok(result.fields.includes('id') && result.fields.includes('data'));
    } finally {
      await session.close();
    }
  });

  test('a field whose id is made anew at each draw is found again by its name (SV2-157c)', async () => {
    const session = await open('#project', SHORT, walkers());
    try {
      const { page } = session;
      const field = 'main input[name="schoolName"]';
      await page.waitForSelector(field, { timeout: 30000 });
      const before = await page.$eval(field, (el) => {
        el.focus();
        return { id: el.id, described: globalThis.sv2.restore.describe(el).id };
      });
      assert.match(before.id, /^sv2-/, 'the field has an id of its own, so the case proves nothing');
      assert.equal(before.described, '', 'an id made by uid() is taken for identity');
      await page.evaluate(() => {
        location.hash = '#schedule/teachers';
      });
      await scheduleSettled(page);
      await page.goBack();
      await page.waitForSelector(field, { timeout: 30000 });
      await page.waitForFunction((wanted) => document.activeElement === document.querySelector(wanted), { timeout: 8000 }, field);
      assert.notEqual(await page.$eval(field, (el) => el.id), before.id, 'the field was not drawn again, so the case proves nothing');
    } finally {
      await session.close();
    }
  });

});

for (const { size, mode } of CASES) {
  describe('the ways into a teacher’s movement, ' + mode + ' at ' + size.name, () => {
    test('the Teachers tab’s Movement button is named for the teacher, opens that teacher in Movement, and Back returns', async () => {
      const session = await open('#schedule/teachers', size, walkers());
      try {
        const { page } = session;
        await scheduleSettled(page);
        const row = '.sch-teachers tr[data-teacher="' + HALLORAN + '"]';
        const button = row + ' [data-action="movement"]';
        assert.equal(await page.$eval(button, (el) => el.textContent.replace(/\s+/g, ' ').trim()), 'Movement for Ms. Halloran', 'the button’s name does not say whose movement it opens');
        // its own line under the name, with room above it, and a target of at least 24 px each way, 44 px for a finger (DESIGN 17.7 item 10)
        const target = await page.$eval(button, (el) => {
          const box = el.getBoundingClientRect();
          return { width: box.width, height: box.height, above: parseFloat(getComputedStyle(el.closest('.sch-teachers__movement')).marginTop) };
        });
        const least = mode === 'touch' ? 44 : 24;
        assert.ok(target.width >= least && target.height >= least, 'the Movement button is ' + Math.round(target.width) + ' by ' + Math.round(target.height) + ' px, under ' + least);
        assert.ok(target.above > 0, 'the Movement button has no room above it');
        assert.equal(await page.$$eval('.sch-teachers [data-action="movement"]', (all) => all.length), await page.$$eval('.sch-teachers tr[data-teacher]', (all) => all.length), 'a row has no Movement button');
        await press(page, mode, button);
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN });
        assert.equal(await hashOf(page), '#movement/teacher/' + HALLORAN);
        const picture = await page.evaluate(() => document.querySelector('.mov').movement.picture.mode);
        assert.equal(picture, 'teacher', 'Movement does not draw the teacher’s day');
        assert.match(await page.$eval('#movement-line .mov-line__words', (el) => el.textContent.replace(/\s+/g, ' ').trim()), /^Ms\. Halloran’s day on A Day: /);
        await back(page, '#schedule/teachers');
        await scheduleSettled(page);
        await page.waitForSelector(row);
      } finally {
        await session.close();
      }
    });

    test('the Show of a teacher’s walk that does not fit opens that teacher on its day type and transition, and Back returns to Checks', async () => {
      const session = await open('#schedule/checks', size, late());
      try {
        const { page } = session;
        await scheduleSettled(page);
        const finding = '.sch-findings tr[data-finding^="teacher-walk:' + DAY_A + ':"][data-finding$=":' + HALLORAN + '"]';
        await page.waitForSelector(finding, { timeout: 30000 });
        const id = await page.$eval(finding, (el) => el.dataset.finding);
        const period = Number(id.split(':')[2]);
        assert.ok(Number.isInteger(period), 'the finding’s id has no period: ' + id);
        await press(page, mode, finding + ' [data-action="show"]');
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN, dayTypeId: DAY_A, transition: period });
        // the regular bells said outright (SV2-157): other bells the view remembers must not carry over
        assert.equal(await hashOf(page), '#movement/teacher/' + HALLORAN + '/' + DAY_A + '/' + period + '/regular');
        const choice = await choiceOf(page);
        assert.equal(choice.who, 'teacher');
        // one transition: the walk out of that period, or the sentence that the teacher stays put
        const said = await page.$eval('#movement-line .mov-line__words', (el) => el.textContent.replace(/\s+/g, ' ').trim());
        assert.match(said, /Ms\. Halloran/);
        await back(page, '#schedule/checks');
        await scheduleSettled(page);
        await page.waitForSelector(finding);
      } finally {
        await session.close();
      }
    });

    test('the Show of a walk late on a bell schedule opens Movement on those bells, and Back returns to Checks', async () => {
      const session = await open('#schedule/checks', size, lateWithBells([]));
      try {
        const { page } = session;
        await scheduleSettled(page);
        // late under the regular bells and Testing alike: the finding has the regular id and names both runs
        const finding = '.sch-findings tr[data-finding="teacher-walk:' + DAY_A + ':2:' + HALLORAN + '"]';
        await page.waitForSelector(finding, { timeout: 30000 });
        await press(page, mode, finding + ' [data-action="show"]');
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN, dayTypeId: DAY_A, transition: 2, bellsId: TESTING });
        assert.equal(await hashOf(page), '#movement/teacher/' + HALLORAN + '/' + DAY_A + '/2/' + TESTING);
        await back(page, '#schedule/checks');
        await scheduleSettled(page);
        await page.waitForSelector(finding);
      } finally {
        await session.close();
      }
    });

    test('the Show of a walk across periods that do not meet (a `to<n>` id) opens Movement on that bell schedule', async () => {
      const session = await open('#schedule/checks', size, lateWithBells([1, 2]));
      try {
        const { page } = session;
        await scheduleSettled(page);
        const id = 'teacher-walk:' + DAY_A + ':0:tsample003:' + TESTING + ':to3';
        const finding = '.sch-findings tr[data-finding="' + id + '"]';
        await page.waitForSelector(finding, { timeout: 30000 });
        await press(page, mode, finding + ' [data-action="show"]');
        await movementShows(page, { who: 'teacher', teacherId: 'tsample003', dayTypeId: DAY_A, transition: 0, bellsId: TESTING });
        assert.equal(await hashOf(page), '#movement/teacher/tsample003/' + DAY_A + '/0/' + TESTING);
        await back(page, '#schedule/checks');
        await scheduleSettled(page);
        await page.waitForSelector(finding);
      } finally {
        await session.close();
      }
    });

    test('Show of a walk on the regular bells opens the regular bells after another finding’s Show left Testing remembered (SV2-157)', async () => {
      const session = await open('#schedule/checks', size, lateWithBells([]));
      try {
        const { page } = session;
        await scheduleSettled(page);
        const finding = '.sch-findings tr[data-finding="teacher-walk:' + DAY_A + ':2:' + HALLORAN + '"]';
        await page.waitForSelector(finding, { timeout: 30000 });
        // 1. the Show of a finding on the Testing bells: Movement is on them, and remembers them
        await press(page, mode, finding + ' [data-action="show"]');
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN, dayTypeId: DAY_A, transition: 2, bellsId: TESTING });
        // 2. Back to Checks
        await back(page, '#schedule/checks');
        await scheduleSettled(page);
        await page.waitForSelector(finding);
        // 3. the Show of a finding that is on the regular bells only (the check's own `bellsIds`: the regular run is null)
        await loadModule(page, 'checks', 'ui/schedule/checks.js');
        await page.evaluate((day, teacher) => {
          const { ctx } = globalThis.sv2;
          globalThis.sv2modules.checks.showFinding({ ctx, view: {} }, { id: 'teacher-walk:' + day + ':2:' + teacher, text: 'x', where: { groupIds: [], teacherId: teacher, roomId: null, dayTypeId: day, period: 2, bellsIds: [null] } });
        }, DAY_A, HALLORAN);
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN, dayTypeId: DAY_A, transition: 2, bellsId: null });
        assert.equal(await hashOf(page), '#movement/teacher/' + HALLORAN + '/' + DAY_A + '/2/regular');
        assert.equal(await page.$eval('[data-control="bells-box"] select', (el) => el.value), '', 'the Bells select is on Regular');
      } finally {
        await session.close();
      }
    });

    test('Back from Movement returns the Teachers tab to its scroll and the focus to the Movement button that was pressed (SV2-157)', async () => {
      // a window short enough that the Teachers table scrolls
      const short = { ...size, height: size.phone ? size.height : 480 };
      const session = await open('#schedule/teachers', short, walkers());
      try {
        const { page } = session;
        await scheduleSettled(page);
        const last = await page.$$eval('.sch-teachers tr[data-teacher]', (rows) => rows[rows.length - 1].dataset.teacher);
        const button = '.sch-teachers tr[data-teacher="' + last + '"] [data-action="movement"]';
        await page.evaluate((wanted) => {
          document.querySelector(wanted).scrollIntoView({ block: 'end' });
        }, button);
        const before = await page.evaluate(() => document.querySelector('main').scrollTop);
        assert.ok(before > 0, 'the Teachers tab does not scroll in this window, so the case proves nothing');
        // pressed where it stands: press() would scroll it to the middle first, and the scroll to come back to is the one at the press
        if (mode === 'pointer') {
          const box = await atRest(page, button);
          await page.mouse.click(box.left + box.width / 2, box.top + box.height / 2);
        } else {
          await page.$eval(button, (el) => el.focus({ preventScroll: true }));
          await page.keyboard.press('Enter');
        }
        await movementShows(page, { who: 'teacher', teacherId: last });
        await back(page, '#schedule/teachers');
        await scheduleSettled(page);
        await page.waitForSelector(button);
        // the scroll is put back as the section is drawn, then once more after the next frame
        await page.waitForFunction((expected) => Math.abs(document.querySelector('main').scrollTop - expected) <= 2, { timeout: 5000 }, before).catch(async (error) => {
          const now = await page.evaluate(() => ({ top: document.querySelector('main').scrollTop, height: document.querySelector('main').scrollHeight, client: document.querySelector('main').clientHeight }));
          throw new Error('the scroll was ' + before + ' and is ' + JSON.stringify(now) + ': ' + error.message);
        });
        const focused = await page.evaluate(() => ({ label: (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent).replace(/\s+/g, ' ').trim(), action: document.activeElement.dataset.action || '', row: document.activeElement.closest('tr') ? document.activeElement.closest('tr').dataset.teacher : null }));
        assert.equal(focused.action, 'movement', 'the focus is not on the Movement button: ' + JSON.stringify(focused));
        assert.equal(focused.row, last, 'the focus is on another teacher’s button');
      } finally {
        await session.close();
      }
    });

    test('Back puts the Teachers tab back, and a rail link or a section key to it does not (SV2-157b)', async () => {
      const short = { ...size, height: size.phone ? size.height : 480 };
      const session = await open('#schedule/teachers', short, walkers());
      try {
        const { page } = session;
        await scheduleSettled(page);
        const last = await page.$$eval('.sch-teachers tr[data-teacher]', (rows) => rows[rows.length - 1].dataset.teacher);
        const button = '.sch-teachers tr[data-teacher="' + last + '"] [data-action="movement"]';
        const runs = () => page.evaluate(() => globalThis.sv2.restore.runs);
        const restSettled = () => page.waitForFunction(() => globalThis.sv2.restore.runs === globalThis.sv2.restore.ended, { timeout: 8000 });
        const leaveByMovement = async () => {
          await scheduleSettled(page);
          await page.waitForSelector(button);
          // The Schedule section brings its chosen tab into view in the first frame after it is drawn (a phone's tab row; it
          // runs `scrollIntoView({ block: 'nearest' })`). On a slow core that frame can come after the scroll below and pull
          // the page back up to the tab strip, so the place Back is then asked to restore is the strip's (219), not the last
          // row's. A frame asked for now runs after the one asked for at the draw: wait for it, then scroll.
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
          await page.evaluate((wanted) => document.querySelector(wanted).scrollIntoView({ block: 'end' }), button);
          const top = await page.evaluate(() => document.querySelector('main').scrollTop);
          assert.ok(top > 0, 'the Teachers tab does not scroll in this window, so the case proves nothing');
          await page.$eval(button, (el) => el.focus({ preventScroll: true }));
          await page.keyboard.press('Enter');
          await movementShows(page, { who: 'teacher', teacherId: last });
          return top;
        };
        const nothingPutBack = async (how, onTeachers) => {
          await scheduleSettled(page);
          if (onTeachers) await page.waitForSelector(button);
          await restSettled();
          const now = await page.evaluate(() => ({ top: document.querySelector('main').scrollTop, held: document.activeElement.dataset.action || '' }));
          assert.equal(now.top, 0, how + ' put the Teachers tab back to where it was left: it is at ' + now.top);
          assert.notEqual(now.held, 'movement', how + ' put the focus back on the Movement button');
        };
        const before = await runs();
        // a rail link (to Schedule's own first tab), a section's key, and a link to the Teachers tab itself
        await leaveByMovement();
        await page.evaluate(() => document.querySelector('.rail__item[data-section="schedule"]').click());
        await nothingPutBack('a rail link', false);
        await page.evaluate(() => {
          location.hash = '#schedule/teachers';
        });
        await leaveByMovement();
        await page.evaluate(() => document.body.focus());
        await page.keyboard.press('2');
        await nothingPutBack('a section key', false);
        await page.evaluate(() => {
          location.hash = '#schedule/teachers';
        });
        await leaveByMovement();
        await page.evaluate(() => {
          const link = document.createElement('a');
          link.href = '#schedule/teachers';
          document.body.append(link);
          link.click();
          link.remove();
        });
        await nothingPutBack('a link to the tab', true);
        assert.equal(await runs(), before, 'a restore began for a link that is not a Back');
        // Back does
        const top = await leaveByMovement();
        await back(page, '#schedule/teachers');
        await scheduleSettled(page);
        await page.waitForFunction(() => globalThis.sv2.restore.runs > 0, { timeout: 8000 });
        await restSettled();
        const now = await page.evaluate(() => document.querySelector('main').scrollTop);
        assert.ok(Math.abs(now - top) <= 2, 'Back left the scroll at ' + now + ', not ' + top);
        assert.equal(await page.evaluate(() => (document.activeElement.dataset.action || '') + ':' + (document.activeElement.closest('tr') || { dataset: {} }).dataset.teacher), mode === 'touch' ? 'movement:' + last : 'movement:' + last, 'Back did not return the focus to the Movement button');
      } finally {
        await session.close();
      }
    });

    test('Back from the Show of a finding returns the focus to that finding’s Show (SV2-157)', async () => {
      const session = await open('#schedule/checks', size, late());
      try {
        const { page } = session;
        await scheduleSettled(page);
        const finding = '.sch-findings tr[data-finding^="teacher-walk:' + DAY_A + ':"][data-finding$=":' + HALLORAN + '"]';
        await page.waitForSelector(finding, { timeout: 30000 });
        const id = await page.$eval(finding, (el) => el.dataset.finding);
        await press(page, mode === 'touch' ? 'keyboard' : mode, finding + ' [data-action="show"]');
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN });
        await back(page, '#schedule/checks');
        await scheduleSettled(page);
        await page.waitForSelector(finding);
        await page.waitForFunction((wanted) => document.activeElement && document.activeElement.dataset.action === 'show' && document.activeElement.closest('tr') && document.activeElement.closest('tr').dataset.finding === wanted, { timeout: 5000 }, id);
      } finally {
        await session.close();
      }
    });

    test('Back from the Grid’s name link returns the focus to that teacher’s name cell (SV2-157)', async () => {
      if (mode === 'touch') return;
      const session = await open('#schedule/grid', size, walkers());
      try {
        const { page } = session;
        await scheduleSettled(page);
        await page.waitForFunction(() => Boolean(document.querySelector('.grd-toolbar input[value="teachers"]')), { timeout: 30000 });
        await page.evaluate(() => document.querySelector('.grd-toolbar input[value="teachers"]').click());
        await page.waitForFunction(() => document.querySelector('.grd')?.dataset.rows === 'teachers' && Boolean(document.querySelector('.grd-table--read')), { timeout: 30000 });
        const name = 'th[data-key="grid:' + HALLORAN + ':name"]';
        await page.waitForSelector(name, { timeout: 30000 });
        await page.focus(name);
        await page.keyboard.press('Enter');
        await movementShows(page, { who: 'teacher', teacherId: HALLORAN });
        await back(page, '#schedule/grid');
        await scheduleSettled(page);
        await page.waitForFunction((wanted) => document.activeElement && document.activeElement.dataset.key === wanted, { timeout: 8000 }, 'grid:' + HALLORAN + ':name');
      } finally {
        await session.close();
      }
    });
  });
}

describe('the schedule’s row of tabs', () => {
  test('a tab chosen from outside is shown in its row on the next frame without taking back a page the reader scrolled in between (SV2-172 3)', async () => {
    const session = await open('#schedule/teachers', { width: 390, height: 844, phone: true }, walkers());
    try {
      const { page } = session;
      await scheduleSettled(page);
      // the frame that shows the tab is held, so the reader can scroll before it comes
      await page.evaluate(() => {
        const frames = requestAnimationFrame.bind(window);
        globalThis.heldTab = [];
        window.requestAnimationFrame = (run) => (run.name === 'showTab' ? globalThis.heldTab.push(run) : frames(run));
        location.hash = '#schedule/import';
      });
      await page.waitForFunction(() => globalThis.heldTab.length > 0 && document.querySelector('.sch .tabs__tab[aria-selected="true"]')?.textContent.includes('Import'), { timeout: 30000 });
      await scheduleSettled(page);
      const was = await page.evaluate(() => {
        const surface = document.querySelector('.surface');
        surface.scrollTop = Math.min(600, surface.scrollHeight - surface.clientHeight);
        return surface.scrollTop;
      });
      assert.ok(was > 100, 'the page scrolls, so the case can tell (' + was + ')');
      const gap = await page.evaluate(() => document.querySelector('.surface').getBoundingClientRect().top - document.querySelector('.sch > .tabs > .tabs__list').getBoundingClientRect().bottom);
      assert.ok(gap > 0, 'the tabs are scrolled out of the page’s window, so the case can tell (' + gap + ')');
      await page.evaluate(() => { for (const run of globalThis.heldTab.splice(0)) run(); });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.$eval('.surface', (el) => el.scrollTop), was, 'the page is where the reader left it');
      const shown = await page.evaluate(() => {
        const row = document.querySelector('.sch > .tabs > .tabs__list').getBoundingClientRect();
        const tab = document.querySelector('.sch .tabs__tab[aria-selected="true"]').getBoundingClientRect();
        return tab.left >= row.left - 1 && tab.right <= row.right + 1;
      });
      assert.equal(shown, true, 'the tab is still brought into its row');
    } finally {
      await session.close();
    }
  });
});
