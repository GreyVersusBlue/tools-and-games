// The accessibility sweep: node test/a11y/axe.mjs
//
// Opens every screen in test/browser/screens.mjs four times: with the device
// asking for light, with it asking for dark, with the device asking for
// light and dark chosen from the planner's theme menu (SV2-32g1), and with the
// device asking for dark and light chosen from the menu (SV2-32g1b). It runs
// axe-core (vendored, test/vendor/axe-core) on each and fails on any
// violation of WCAG 2.0 and 2.1 at A and AA and of axe's best practices.
// Where the screen has the print preview open, axe also runs inside the
// preview's frame, on the document that goes to paper (SV2-32g1). A rule that is knowingly not met goes in ALLOW with
// its reason; the list is meant to stay short, and an entry that no longer
// matches anything fails the run so it cannot outlive its reason.
//
// axe also returns "incomplete" results: things it could not decide (text
// over a gradient, for one). They are printed, not failed.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { openPlanner, visit, go, launch, startServer, TOOL_DIR, sameOrigin } from '../browser/harness.mjs';
import { SCREENS } from '../browser/screens.mjs';

const AXE = path.join(TOOL_DIR, 'test', 'vendor', 'axe-core', 'axe.min.js');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

// The four passes: what the device asks for, what the theme menu chooses
// (none: the project follows the device), and the theme the page must end up
// in. Each chosen pass is the mirror of the other: the device asks for one
// theme and the person chooses the other.
const PASSES = [
  { name: 'light theme', device: 'light', expect: 'light' },
  { name: 'dark theme', device: 'dark', expect: 'dark' },
  { name: 'dark theme chosen from the theme menu', device: 'light', choose: 'Dark', expect: 'dark' },
  { name: 'light theme chosen from the theme menu', device: 'dark', choose: 'Light', expect: 'light' },
];

// The light paper of the print preview's frame: tokens.css's light --paper,
// the desk the sheets lie on (print.css, @media screen).
const LIGHT_PAPER = 'rgb(246, 243, 236)';
const DEVICE_KEY = 'sv2:device';

// { rule, screen (optional, an id from screens.mjs), where (optional:
// 'print' for the document inside the print preview; the page otherwise), reason }
const ALLOW = [
  // SV2-156b: two defects of the Grid's field that the screens of SV2-155's states found. Each is in
  // ui/schedule/grid/sheet.js, which SV2-156b may change only for the teacher link; the fix is in its report.
  ...['w8b-grid-refusal-inline', 'w8b-grid-refusal-inline-phone'].map((screen) => ({
    rule: 'aria-required-children',
    screen,
    reason: 'a name no group has opens the picker\'s list with only "No group matches", a listbox with no option in it (sheet.js, the empty case of the list)',
  })),
  ...['w8b-grid-teacher-in-field', 'w8b-grid-teacher-in-field-phone'].map((screen) => ({
    rule: 'label-content-name-mismatch',
    screen,
    reason: 'a slot with its In field open keeps the aria-label it has when closed, which leaves out the field\'s text (sheet.js, fillAcross)',
  })),
];

const used = new Set();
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

// A screen's opening motion (a dialog rises over 200 ms with its opacity going
// from 0 to 1) is not the page a reader uses. CI's runner once caught a danger
// button at 80% opacity and read its red as 4.31 to 1 against the card; the
// page at rest is 4.5 or better. So axe runs after every animation on the
// page has finished.
async function atRest(page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
}

function describe(violation) {
  const where = violation.nodes.map((node) => '      ' + node.target.join(' ') + '\n        ' + String(node.failureSummary || '').replace(/\n\s*/g, ' ')).join('\n');
  return '  ' + violation.id + ' (' + violation.impact + '): ' + violation.help + '\n' + where;
}

// Dark chosen by pointer, as a person would: from the theme menu that the top
// bar's theme switch opens, or, on a phone, where the top bar has no theme
// switch (DESIGN 4), from Theme in Project › Settings, and then back to the
// screen's own address. The project keeps the choice, so it is made on each
// screen's fresh project before the screen opens. The theme the device
// remembers (sv2:device's `theme`, which the planner writes whenever the
// theme changes and reads before the project on load, ui/app.js) is cleared
// before each screen loads (forget), so each screen starts following the
// device and the menu's choice is really made, not found made already.
async function forget(session) {
  const { page } = session;
  if (!sameOrigin(page.url(), session.base) || page.url().startsWith('about:')) await page.goto(session.url('#project'), { waitUntil: 'load' });
  await page.evaluate((key) => {
    const held = JSON.parse(localStorage.getItem(key) || '{}');
    if (held && typeof held === 'object' && 'theme' in held) {
      delete held.theme;
      localStorage.setItem(key, JSON.stringify(held));
    }
  }, DEVICE_KEY);
}

async function choose(page, pass, hash) {
  const value = pass.expect;
  // Auto, and so the device's scheme: a theme already chosen (one the
  // device remembered from the screen before) has the device's scheme too
  // when it is the device's, so the scheme alone could not tell
  const before = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, scheme: getComputedStyle(document.documentElement).colorScheme }));
  assert.deepEqual(before, { theme: 'auto', scheme: pass.device }, 'before the theme menu is used the screen should follow the device (Auto, ' + pass.device + '), so the choice is really made');
  if (await page.$eval('#theme', (el) => el.getClientRects().length > 0)) {
    await page.click('#theme');
    await page.waitForSelector('.menu[role="menu"]');
    const pressed = await page.evaluate((words) => {
      const item = Array.from(document.querySelectorAll('.menu[role="menu"] [role^="menuitem"]')).find((each) => each.textContent.trim().endsWith(words));
      if (!item) return false;
      item.click();
      return true;
    }, pass.choose);
    assert.ok(pressed, 'the theme menu has no item "' + pass.choose + '"');
    await page.waitForFunction(() => document.querySelector('.menu[role="menu"]') === null);
  } else {
    await go(page, '#project');
    await page.click('#settings input[name="theme"][value="' + value + '"]');
    await go(page, hash);
  }
  await page.waitForFunction((wanted) => document.documentElement.dataset.theme === wanted, {}, value);
}

// axe inside the print preview's frame. The frame is sandboxed without
// scripts, so a script tag put there never runs and the frame's own timers
// never fire; what does run is code evaluated into it from outside, and its
// promises. So axe's source is evaluated into the frame, its timers are lent
// as promise callbacks (axe waits on them with no delay that matters here),
// and its answer is left on the planner's page, which can wait for it. Null
// when no preview is open.
const AXE_SOURCE = fs.readFileSync(AXE, 'utf8');
// A screen whose id starts print- is one of the previews, and has to have
// one open: without it, nothing on paper would be checked.
async function inFrame(page, screen) {
  const handle = await page.$('#print-preview[open] iframe');
  if (!handle) {
    if (screen.id.startsWith('print-')) throw new Error(screen.id + ' is a print preview screen and no preview frame is open, so the document on paper was not checked');
    return null;
  }
  const frame = await handle.contentFrame();
  await frame.evaluate(AXE_SOURCE + '\n;void 0');
  await frame.evaluate((tags) => {
    const up = window.parent;
    const stopped = new Set();
    let last = 0;
    window.setTimeout = (run, ms, ...args) => {
      last += 1;
      const id = last;
      Promise.resolve().then(() => {
        if (!stopped.has(id)) run(...args);
      });
      return id;
    };
    window.clearTimeout = (id) => stopped.add(id);
    up.sv2FrameAxe = null;
    globalThis.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] }).then(
      (result) => {
        const look = (el) => getComputedStyle(el);
        const transparent = (colour) => colour === 'rgba(0, 0, 0, 0)' || colour === 'transparent';
        const ground = transparent(look(document.body).backgroundColor) ? look(document.documentElement).backgroundColor : look(document.body).backgroundColor;
        up.sv2FrameAxe = JSON.stringify({ scheme: look(document.documentElement).colorScheme, ground, passes: result.passes.length, violations: result.violations, incomplete: result.incomplete.map((item) => ({ id: item.id, nodes: item.nodes.length })) });
      },
      (error) => {
        up.sv2FrameAxe = JSON.stringify({ error: String(error && error.message) });
      });
  }, TAGS);
  await page.waitForFunction(() => globalThis.sv2FrameAxe !== null, { timeout: 30000 });
  const answer = JSON.parse(await page.evaluate(() => globalThis.sv2FrameAxe));
  if (answer.error) throw new Error('axe failed inside the print preview: ' + answer.error);
  return answer;
}

function unallowed(violations, screen, where) {
  return violations.filter((violation) => {
    const entry = ALLOW.find((allowed) => allowed.rule === violation.id && (!allowed.screen || allowed.screen === screen.id) && (allowed.where || 'page') === where);
    if (entry) used.add(entry);
    return !entry;
  });
}

for (const pass of PASSES) {
  test(pass.name, async (t) => {
    const session = await openPlanner({ browser, server, theme: pass.device });
    try {
      for (const screen of SCREENS) {
        await t.test(screen.id, async () => {
          const chosen = pass.choose ? {
            ...screen,
            open: async (page) => {
              await choose(page, pass, screen.hash);
              if (screen.open) await screen.open(page);
            },
          } : screen;
          try {
            if (pass.choose) await forget(session);
            // inside the try, so a screen whose open() throws still has its
            // close() run: a second tab left holding the project would make
            // every later screen read-only (no-offsite.mjs does the same)
            await visit(session, chosen);
            await atRest(session.page);
            const scheme = await session.page.evaluate(() => ({ scheme: getComputedStyle(document.documentElement).colorScheme, theme: document.documentElement.dataset.theme }));
            assert.equal(scheme.scheme, pass.expect, 'the page should be in the ' + pass.expect + ' theme, ' + (pass.choose ? 'chosen by the person' : 'following the device'));
            if (pass.choose) assert.equal(scheme.theme, pass.expect, 'the theme should be the one chosen, not the device\'s');
            await session.page.addScriptTag({ path: AXE });
            const result = await session.page.evaluate((tags) => globalThis.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] }), TAGS);
            assert.ok(result.passes.length > 10, 'axe ran very few rules (' + result.passes.length + '), so it did not check the page');
            const violations = unallowed(result.violations, screen, 'page');
            if (result.incomplete.length > 0) t.diagnostic(screen.id + ' (' + pass.name + '): axe could not decide ' + result.incomplete.map((item) => item.id + ' ×' + item.nodes.length).join(', '));
            const paper = await inFrame(session.page, screen);
            let printed = [];
            if (paper) {
              // what the frame draws, not what the markup says (data-theme is written there and could not fail)
              assert.equal(paper.scheme, 'light', 'the print preview\'s document should be in the light colour scheme, whatever the screen');
              assert.equal(paper.ground, LIGHT_PAPER, 'the print preview\'s sheets should lie on the light paper (' + LIGHT_PAPER + '), whatever the screen');
              assert.ok(paper.passes > 5, 'axe ran very few rules inside the print preview (' + paper.passes + '), so it did not check the document');
              printed = unallowed(paper.violations, screen, 'print');
              if (paper.incomplete.length > 0) t.diagnostic(screen.id + ' (' + pass.name + ', print preview): axe could not decide ' + paper.incomplete.map((item) => item.id + ' ×' + item.nodes).join(', '));
            }
            assert.equal(violations.length, 0, 'axe found ' + violations.length + ' violation' + (violations.length === 1 ? '' : 's') + ' on ' + screen.id + ' in the ' + pass.name + ':\n' + violations.map(describe).join('\n'));
            assert.equal(printed.length, 0, 'axe found ' + printed.length + ' violation' + (printed.length === 1 ? '' : 's') + ' inside the print preview of ' + screen.id + ' in the ' + pass.name + ':\n' + printed.map(describe).join('\n'));
          } finally {
            if (screen.close) await screen.close(session.page);
          }
        });
      }
    } finally {
      await session.close();
    }
  });
}

// SV2-112: Safety's What if tab (a trial on) and Prints tab, at 1280 and at 390 with touch, are
// screens the four passes above visit: light, dark, and each chosen from the theme menu.
test('the sweep visits Safety\'s What if (a trial on) and Prints tabs, at 1280 and 390', () => {
  const ids = SCREENS.map((screen) => screen.id);
  for (const id of ['safety-what-if', 'safety-what-if-phone', 'safety-prints', 'safety-prints-phone']) assert.ok(ids.includes(id), 'screens.mjs has no ' + id + ', so axe does not check it');
  assert.equal(SCREENS.find((screen) => screen.id === 'safety-what-if-phone').viewport.width, 390);
  assert.equal(SCREENS.find((screen) => screen.id === 'safety-prints-phone').viewport.width, 390);
});

// SV2-124: W6's screens, at 1280 and at 390 with touch, are visited by the four passes above
// (each opener also fails when the page scrolls sideways).
test('the sweep visits W6\'s screens: the Projects card (one and three projects), the merge dialog\'s two steps, the lab with Other scenarios and Compare with, and the building comparison, at 1280 and 390', () => {
  const ids = SCREENS.map((screen) => screen.id);
  for (const id of ['projects-one', 'projects-three', 'merge-step-1', 'merge-step-2', 'scenarios-other', 'scenarios-compare-with', 'scenarios-buildings']) {
    assert.ok(ids.includes(id), 'screens.mjs has no ' + id + ', so axe does not check it');
    const phone = SCREENS.find((screen) => screen.id === id + '-phone');
    assert.ok(phone && phone.viewport.width === 390 && phone.viewport.mobile === true, id + ' has no screen at 390 with touch');
  }
});

// SV2-136: W7's screens and Help's search, at 1280 and at 390 with touch, are visited by the
// four passes above (each opener also fails when the page scrolls sideways).
test('the sweep visits W7\'s screens: the floor menu, Duplicate floor, Auto-number, a room\'s Features and the features list, a stairwell\'s Properties and its two dialogs, the checks with a split stairwell and with dead ends, the Day tab\'s Other word and Name periods, Settings with Other word, the Part-time editor, and Help with results and a result opened', () => {
  const ids = SCREENS.map((screen) => screen.id);
  for (const id of ['w7-floor-menu', 'w7-duplicate-floor', 'w7-auto-number', 'w7-room-features', 'w7-features-list', 'w7-stairwell-properties', 'w7-stairwell-through', 'w7-make-stairwell', 'w7-split-stairwell', 'w7-dead-end', 'w7-day-other-word', 'w7-day-names', 'w7-settings-other-word', 'w7-part-time', 'w7-help-results', 'w7-help-opened']) {
    assert.ok(ids.includes(id), 'screens.mjs has no ' + id + ', so axe does not check it');
    const phone = SCREENS.find((screen) => screen.id === id + '-phone');
    assert.ok(phone && phone.viewport.width === 390 && phone.viewport.mobile === true, id + ' has no screen at 390 with touch');
  }
  const side = SCREENS.find((screen) => screen.id === 'w7-help-none-sideways');
  assert.ok(side && side.viewport.width === 844 && side.viewport.height === 390, 'Help with no results on a phone on its side is not visited');
});

// SV2-156: W8's states, at 1280 and at 390 with touch, are visited by the four passes above:
// a teacher's day, Going to, Rooms of subject, Routes in each of its states, the grid's Teachers
// and Rooms rows with edits waiting, and Help's W8 words.
test('the sweep visits W8\'s screens: a teacher\'s day, Going to, Rooms of subject, Routes (the answer, the wait, the failure, the usual route beside it), the grid\'s Teachers and Rooms rows with edits waiting, and Help\'s W8 words, at 1280 and 390', () => {
  const ids = SCREENS.map((screen) => screen.id);
  for (const id of ['w8-teacher-day', 'w8-teacher-one-walk', 'w8-teacher-nothing-to-walk', 'w8-teacher-travel-time', 'w8-teacher-playback', 'w8-going-to', 'w8-rooms-of-subject', 'w8-filter-empty', 'w8-crowd-nothing-found', 'w8-crowd-another-way', 'w8-crowd-usual-beside', 'w8-crowd-working', 'w8-crowd-failed', 'w8-crowd-travel-time', 'w8-grid-teachers-edit', 'w8-grid-rooms-edit', 'w8-grid-rooms-refused', 'w8-help-movement', 'w8-help-crowd-aware', 'w8-help-going-to']) {
    assert.ok(ids.includes(id), 'screens.mjs has no ' + id + ', so axe does not check it');
    const phone = SCREENS.find((screen) => screen.id === id + '-phone');
    assert.ok(phone && phone.viewport.width === 390 && phone.viewport.mobile === true, id + ' has no screen at 390 with touch');
  }
  assert.ok(ids.includes('w8-crowd-try-link-phone'), 'the phone\'s Try crowd-aware routes link is not visited');
});

// SV2-156b: the states of W8 that SV2-156 left out, at 1280 and at 390 with touch, are visited by the
// four passes above: Movement's pickers, the phone's room card, Hotspots with a filter and in teacher
// mode, the second empty state, the absolute scale, Crowd-aware's sentence with late rising, Hotspots,
// card, Playback and Summary, Routes at 390, the Try link at 768, and the Grid's refusals, pickers, In
// field, greyed followers, refused bar, Ctrl+D line, result sentences and Discard confirmation.
test('the sweep visits the W8 states of SV2-153, 154 and 155 that SV2-156 left out, at 1280 and 390', () => {
  const ids = SCREENS.map((screen) => screen.id);
  for (const id of ['w8b-teacher-picker', 'w8b-going-to-picker', 'w8b-hotspots-filtered', 'w8b-hotspots-teacher', 'w8b-filter-nobody-walks', 'w8b-absolute-scale',
    'w8b-crowd-late-rising', 'w8b-crowd-hotspots', 'w8b-crowd-cell-card', 'w8b-crowd-playback', 'w8b-crowd-summary',
    'w8b-grid-refusal-inline', 'w8b-grid-picker-now-in', 'w8b-grid-teacher-in-field', 'w8b-grid-followers-greyed', 'w8b-grid-draft-refused', 'w8b-grid-fill-down-line',
    'w8b-grid-dropped-teacher', 'w8b-grid-follower-left', 'w8b-grid-discard-confirm']) {
    assert.ok(ids.includes(id), 'screens.mjs has no ' + id + ', so axe does not check it');
    const phone = SCREENS.find((screen) => screen.id === id + '-phone');
    assert.ok(phone && phone.viewport.width === 390 && phone.viewport.mobile === true, id + ' has no screen at 390 with touch');
  }
  for (const id of ['w8b-room-card-phone', 'w8b-routes-controls-phone']) assert.equal(SCREENS.find((screen) => screen.id === id)?.viewport.width, 390, id + ' is not visited at 390');
  assert.equal(SCREENS.find((screen) => screen.id === 'w8b-crowd-try-link-768')?.viewport.width, 768, 'the Try link is not visited at 768');
});

test('every entry in the allow-list still matches something', () => {
  assert.deepEqual(ALLOW.filter((entry) => !used.has(entry)).map((entry) => entry.rule + (entry.screen ? ' on ' + entry.screen : '') + (entry.where ? ' (' + entry.where + ')' : '')), []);
});
