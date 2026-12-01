// The screens the sweeps visit: no-offsite.mjs opens each and counts requests,
// a11y/axe.mjs runs axe-core on each in both themes. A unit that adds a screen
// (a section, a sub-tab, a dialog, a state worth checking) adds a line here
// and both sweeps cover it.
//
//   { id, hash, open }
//   hash   the address to load
//   open   optional: async (page) => {} to bring up what the address alone does
//          not show (a dialog, a menu, an emptied project)
//   viewport  optional: { width, height, mobile } the page is loaded at, with
//          touch when `mobile` (SV2-57); the next screen without one is at
//          the sweep's own size again (harness.mjs's visit)
//   close  optional: async (page) => {} that a sweep runs once it has checked
//          the screen, to put away what `open` started outside the page (the
//          second tab of the read-only screen, SV2-32g1)
//
// A screen with the print preview open is checked twice by axe.mjs: the
// planner's page, and the document inside the preview's frame (SV2-32g1).

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { go, loadModule, waitForSection, still } from './harness.mjs';

const TRACE_FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'images', 'floor-plan.png');

const press = (key) => async (page) => {
  await page.keyboard.press(key);
};

async function removeSample(page) {
  await page.click('#sample-school [data-action="sample"]');
  await page.waitForFunction(() => document.getElementById('sample-chip').hidden);
}

// SV2-24: the Staff browser section once its preview frame has been fed.
async function staffLive(page) {
  await page.waitForFunction(() => document.querySelector('.stf-preview')?.dataset.preview === 'live', { timeout: 30000 });
}

// SV2-11: the Schedule section draws again a moment after a change.
async function scheduleDrawn(page) {
  await page.waitForFunction(() => document.querySelector('.sch') && document.querySelector('.sch').dataset.pending !== 'true' && document.querySelector('link[data-sheet="schedule"]').sheet !== null);
}

// SV2-11: an empty project, then one of the schedule's tabs.
const scheduleEmpty = (tab) => async (page) => {
  await removeSample(page);
  await page.evaluate((hash) => {
    location.hash = hash;
  }, '#schedule/' + tab);
  await page.waitForSelector('.sch [data-tab="' + tab + '"] .sch-empty');
  await scheduleDrawn(page);
};

// SV2-12: the Grid tab once its own stylesheet has loaded.
async function gridDrawn(page) {
  await scheduleDrawn(page);
  await page.waitForFunction(() => document.querySelector('link[data-sheet="grid"]')?.sheet && document.querySelector('.grd'));
}

// SV2-12: stage a block in the grid as a spreadsheet's paste would. Staged
// edits make the browser ask before the page is left, so the question is
// answered here for the sweep's next page load: leave.
async function gridStaged(page) {
  if (!page.sv2LeavesStagedEdits) {
    page.sv2LeavesStagedEdits = true;
    page.on('dialog', (dialog) => {
      if (dialog.type() === 'beforeunload') dialog.accept();
    });
  }
  await gridDrawn(page);
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', '301\t302\tPortable 4\r\n101\t203\tGym\r\n');
    const cell = document.querySelector('.grd-cell--slot');
    cell.focus();
    cell.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.waitForSelector('.grd-bar');
  await scheduleDrawn(page);
}

// SV2-12: the grid read by teacher or by room.
const gridRows = (rows) => async (page) => {
  await gridDrawn(page);
  await page.evaluate((value) => document.querySelector('.grd-toolbar input[value="' + value + '"]').click(), rows);
  await page.waitForFunction((value) => document.querySelector('.grd').dataset.rows === value && document.querySelector('.grd-table--read'), {}, rows);
  await scheduleDrawn(page);
};

// SV2-40: the grid on a phone, where Group and the periods are what shows.
// The screen is loaded at a phone's size with touch (its `viewport`, SV2-72e;
// it used to be resized here, with no touch).
async function gridOnPhone(page) {
  await page.waitForFunction(() => window.innerWidth === 390);
  await gridDrawn(page);
  await page.waitForFunction(() => document.querySelector('.grd-cell--grade').getClientRects().length === 0);
}

// SV2-38: a screen of the schedule on a phone, loaded at a phone's size with
// touch (its `viewport`, SV2-72e).
async function scheduleOnPhone(page) {
  // the section says which width its last drawing was for
  await page.waitForFunction(() => window.innerWidth === 390 && document.querySelector('.sch')?.dataset.narrow === 'true');
  await scheduleDrawn(page);
}

// SV2-38: the Checks tab on a phone, a finding's buttons under its sentence.
async function checksOnPhone(page) {
  await scheduleOnPhone(page);
  await page.waitForSelector('.sch-checks .sch-finding__cell');
}

// SV2-70: the Fix dialog on the sample school's double-booked room, answered;
// `others` turns the switch on (the other teachers' rooms asked for too).
const fixOpen = (options) => async (page) => {
  const opts = options || {};
  await scheduleDrawn(page);
  await page.waitForSelector('.sch-findings tr[data-finding="room-double:dsample00a:1:rsample203"] [data-action="fix"]', { timeout: 30000 });
  await page.click('.sch-findings tr[data-finding="room-double:dsample00a:1:rsample203"] [data-action="fix"]');
  await page.waitForFunction(() => document.getElementById('fix-dialog')?.dataset.state === 'answered', { timeout: 30000 });
  if (opts.others) {
    await page.click('#fix-dialog [data-part="others"]');
    await page.waitForFunction(() => document.getElementById('fix-dialog').dataset.others === 'true' && document.getElementById('fix-dialog').dataset.state === 'answered', { timeout: 30000 });
  }
};

// SV2-38: the Groups tab on a phone after a group is chosen: its card, "All
// groups", and the editor.
async function groupEditorOnPhone(page) {
  await scheduleOnPhone(page);
  await page.evaluate(() => document.querySelectorAll('.sch-group')[1].click());
  await page.waitForFunction(() => document.querySelector('.sch').dataset.pending !== 'true' && document.querySelector('.sch-groups').dataset.folded === 'true' && document.querySelector('.sch-editor').getClientRects().length > 0);
}

// SV2-40: the Teachers table with the cell of the sample's double-booking in
// focus, its sentence drawn under it.
async function gridTeachersMarked(page) {
  await gridRows('teachers')(page);
  await page.focus('.grd-table--read .is-marked');
}

// SV2-06: the plan is drawn once its own stylesheet has loaded.
async function planReady(page) {
  await page.waitForFunction(() => {
    const section = document.querySelector('.bld');
    return Boolean(section) && section.dataset.styled === 'true' && section.editor.view.width > 0;
  });
}

// SV2-06: click the first room of the floor on screen, with the tool whose key is given.
async function clickRoom(page, key) {
  await planReady(page);
  await page.keyboard.press(key);
  const at = await page.evaluate(() => {
    const editor = document.querySelector('.bld').editor;
    const room = editor.floor.spaces.find((space) => space.kind === 'room');
    const box = editor.canvas.getBoundingClientRect();
    const place = editor.view.toScreen((room.cells[0] % editor.floor.width) + 0.5, Math.floor(room.cells[0] / editor.floor.width) + 0.5);
    return { x: box.left + place.x, y: box.top + place.y };
  });
  await page.mouse.click(at.x, at.y);
}

// SV2-13: hand a file to one of the page's file inputs, as the picker would.
async function chooseFile(page, selector, name, body) {
  await page.evaluate((which, fileName, contents) => {
    const input = document.querySelector(which);
    const data = new DataTransfer();
    data.items.add(new File([contents], fileName));
    input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, selector, name, body);
}

// SV2-13: the Import tab once its own stylesheet has loaded.
async function importDrawn(page) {
  await scheduleDrawn(page);
  await page.waitForFunction(() => document.querySelector('link[data-sheet="import"]')?.sheet && document.querySelector('.imp'));
}

// SV2-13: one of the tool's own files for the project on screen, as text.
const fileText = (page, kind) => page.evaluate(async (which) => {
  const { buildExport } = await import(new URL('engine/exports.js', location.href).href);
  return buildExport(globalThis.sv2.store.project, which, {}).text;
}, kind);

// SV2-13: a groups CSV read, with a column to correct, a room that is not in
// the building, a group that is already here and a new name being asked for.
async function importGroupsRead(page) {
  await importDrawn(page);
  await chooseFile(page, '.imp input[data-file="groups"]', 'groups.csv', 'Group,Grade,Students,Third,Period 1\r\n6A,6,24,101,201\r\n9Z,9,twenty,999,Annex 4\r\n,,,,102\r\n');
  await page.waitForSelector('.imp-mapping');
  await scheduleDrawn(page);
  await page.click('[data-key="imp-groups:all:rename"]');
  await page.waitForSelector('[data-key="imp-groups:name:6a"]');
  await scheduleDrawn(page);
}

// SV2-13: a mapping that cannot be used, a teachers file with no Teacher
// column, a subjects preview, and a schedule file that is not one.
async function importRefused(page) {
  await importDrawn(page);
  await chooseFile(page, '.imp input[data-file="groups"]', 'no names.csv', 'Room,Period 1\r\n101,201\r\n');
  await page.waitForSelector('.imp [data-problems="mapping"]');
  await scheduleDrawn(page);
  await chooseFile(page, '.imp input[data-file="teachers"]', 'rooms.csv', 'Staff,Rooms\r\nMs. Halloran,101\r\n');
  await page.waitForSelector('.imp [data-problems="teachers"]');
  await scheduleDrawn(page);
  await chooseFile(page, '.imp input[data-file="subjects"]', 'subjects.csv', 'Code,Subject,Colour\r\nMATH,Maths,teal\r\nDRAMA,Drama,#26f\r\n,,\r\n');
  await page.waitForSelector('.imp [data-panel="subjects"] .imp-preview');
  await scheduleDrawn(page);
  await chooseFile(page, '.imp input[data-file="schedule"]', 'not a schedule.json', '{"format":"sv2-building","version":1}');
  await page.waitForSelector('.imp [data-refused="schedule"]');
  await scheduleDrawn(page);
}

// SV2-13: a schedule file read, with every group already here answered for one by one.
async function importScheduleRead(page) {
  await importDrawn(page);
  await chooseFile(page, '.imp input[data-file="schedule"]', 'schedule.json', await fileText(page, 'schedule'));
  await page.waitForSelector('.imp [data-clash="imp-schedule"] table');
  await scheduleDrawn(page);
}

// SV2-13: an import that has been done, with its line on the tab and its toast.
async function importDone(page) {
  await importDrawn(page);
  await chooseFile(page, '.imp input[data-file="teachers"]', 'staff.csv', 'Teacher,Notes\r\nMx. Oakhollow,Part time\r\n');
  await page.waitForSelector('.imp [data-action="import-teachers"]');
  await scheduleDrawn(page);
  await page.click('.imp [data-action="import-teachers"]');
  await page.waitForSelector('.imp [data-done="teachers"]');
  await scheduleDrawn(page);
}

// SV2-13: the Project file card asking before it replaces the project.
async function projectImportQuestion(page) {
  await chooseFile(page, '#project-file input[data-file="project"]', 'school.json', await fileText(page, 'project'));
  await page.waitForSelector('dialog.dialog[open]');
}

// SV2-13: the Project file card after a file it refused.
async function projectImportRefused(page) {
  await chooseFile(page, '#project-file input[data-file="project"]', 'cut short.json', (await fileText(page, 'project')).slice(0, 500));
  await page.waitForSelector('#project-file [data-result="refused"]');
}

// SV2-07: a tab of the building inspector.
const inspectorTab = (tab) => async (page) => {
  await planReady(page);
  await page.click('#inspector [data-tab="' + tab + '"]');
  await page.waitForSelector('#inspector-' + tab);
  await page.waitForFunction(() => document.querySelector('link[data-sheet="building-inspector"]').sheet !== null);
};

// SV2-17: the movement view once it has the routes and has drawn them.
async function movementDrawn(page) {
  await page.waitForFunction(() => {
    const section = document.querySelector('.mov');
    if (!section || section.dataset.styled !== 'true' || section.dataset.pending === 'true') return false;
    const movement = section.movement;
    return movement.state !== null && movement.state.results !== null && movement.state.project === globalThis.sv2.store.project && Number(movement.canvas.dataset.drawn || 0) > 0;
  });
}

// SV2-17: the movement view with something chosen on it.
const movementShowing = (patch) => async (page) => {
  await movementDrawn(page);
  await page.evaluate((next) => document.querySelector('.mov').movement.change(next), patch);
  await movementDrawn(page);
};

// SV2-80b (asked for when SV2-79 landed): Movement with a bell schedule named
// "Early Release", periods 5 to 8 not meeting, chosen in the Bells control.
async function movementEarlyRelease(page) {
  await movementDrawn(page);
  await loadModule(page, 'actions', 'engine/actions.js');
  await page.evaluate(() => {
    const { store } = globalThis.sv2;
    const { actions } = globalThis.sv2modules;
    store.apply(actions.addBellSchedule, { id: 'bsample0er', name: 'Early Release', short: '', fromDayTypeId: store.project.dayTypes[0].id });
    store.apply(actions.setBellSchedule, { bellScheduleId: 'bsample0er', off: [4, 5, 6, 7] });
  });
  await movementDrawn(page);
  await page.evaluate(() => document.querySelector('.mov').movement.change({ bellsId: 'bsample0er' }));
  await movementDrawn(page);
  await page.waitForFunction(() => /with Early Release bells/.test(document.querySelector('#movement-line .mov-line__words')?.textContent || ''));
}

// SV2-19: playback moved by its scrubber to a second of Period 6 to Period 7,
// the sample school's long walk, with the settings behind More open or not.
const playbackAt = (seconds, more) => async (page) => {
  await movementShowing({ transition: 5 })(page);
  if (more) await page.click('[data-bar="playback"] [data-action="more"]');
  await page.$eval('[data-bar="playback"] [data-control="scrubber"]', (el, value) => {
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, seconds);
  await page.waitForFunction(() => document.querySelector('[data-bar="playback"]').dataset.started === 'true');
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};

// SV2-68: the scenario lab with a scenario open on the sample school (a move
// that changes who teaches, a swap of periods, a swap of rooms), drawn and
// its comparison answered; `dropped` deletes the room the move goes to.
const scenarioOpen = (options) => async (page) => {
  const opts = options || {};
  await page.waitForFunction(() => document.querySelector('.scn') && document.querySelector('.scn').dataset.styled === 'true', { timeout: 20000 });
  await page.evaluate(async (drop) => {
    const { newScenario, addScenarioChange, deleteSpaces } = await import(new URL('engine/actions.js', location.href).href);
    const store = globalThis.sv2.store;
    store.apply(newScenario, { name: 'Library swap' });
    store.apply(addScenarioChange, { change: { kind: 'move', dayTypeId: 'dsample00a', groupId: 'gsample07a', period: 2, roomId: 'rsample101' } });
    store.apply(addScenarioChange, { change: { kind: 'swapPeriods', dayTypeId: 'dsample00b', groupId: 'gsample06a', periodA: 0, periodB: 3 } });
    store.apply(addScenarioChange, { change: { kind: 'swapRooms', dayTypeId: 'dsample00a', groupA: 'gsample08a', groupB: 'gsample08b', period: 1 } });
    if (drop) store.apply(deleteSpaces, { spaceIds: ['rsample101'] });
  }, opts.dropped === true);
  await page.waitForFunction(() => {
    const el = document.querySelector('.scn');
    return el.dataset.mode === 'open' && el.dataset.compare === 'ready' && !el.scenarios.pending && el.scenarios.plan.project === globalThis.sv2.store.project && Number(document.getElementById('scenarios-plan').dataset.drawn || 0) > 0;
  }, { timeout: 30000 });
  if (opts.apply) {
    await page.click('[data-action="apply"]');
    await page.waitForSelector('#scenario-apply[open]');
  }
};

// SV2-69: the scenario lab's difference map: 7A moved out of the Library
// for Period 3, the comparison narrowed to Period 3 to Period 4 (corridors
// busier and quieter at full strength), painted, with the card of the
// strongest busier cell up under the pointer.
const differenceShown = async (page) => {
  await page.waitForFunction(() => document.querySelector('.scn') && document.querySelector('.scn').dataset.styled === 'true', { timeout: 20000 });
  await page.evaluate(async () => {
    const { newScenario, addScenarioChange } = await import(new URL('engine/actions.js', location.href).href);
    const store = globalThis.sv2.store;
    document.querySelector('.scn').scenarios.memory.transition = 2;
    store.apply(newScenario, { name: 'Library move' });
    store.apply(addScenarioChange, { change: { kind: 'move', dayTypeId: 'dsample00a', groupId: 'gsample07a', period: 2, roomId: 'rsample101' } });
  });
  await page.waitForFunction(() => {
    const el = document.querySelector('.scn');
    return el.dataset.difference === 'shown' && !el.scenarios.pending && el.difference.answer === el.scenarios.answer && el.difference.painted.made === el.dataset.differenceMade;
  }, { timeout: 30000 });
  // the cell brought to the middle of the map, painted there, then pointed at
  const drawn = await page.evaluate(() => {
    const el = document.querySelector('.scn');
    const hot = el.difference.state().busier.sort((a, b) => b.delta - a.delta)[0];
    const was = Number(document.getElementById('scenarios-plan').dataset.drawn || 0);
    el.scenarios.plan.show(hot.floorId, [hot.cell]);
    el.scenarios.plan.paint();
    return was;
  });
  await page.waitForFunction((was) => Number(document.getElementById('scenarios-plan').dataset.drawn || 0) > was, {}, drawn);
  const at = await page.evaluate(() => {
    const el = document.querySelector('.scn');
    const hot = el.difference.state().busier.sort((a, b) => b.delta - a.delta)[0];
    const middle = el.scenarios.plan.cellAt(hot.floorId, hot.cell);
    const box = document.getElementById('scenarios-plan').getBoundingClientRect();
    return { x: box.left + middle.x, y: box.top + middle.y };
  });
  await page.mouse.move(at.x, at.y);
  await page.waitForFunction(() => !document.querySelector('[data-card="difference"]').hidden);
};

// SV2-67: the Safety section once its map is styled, measured and drawn for
// the project in the store.
async function safetyDrawn(page) {
  await page.waitForFunction(() => {
    const el = document.querySelector('.sfy');
    return el && el.dataset.styled === 'true' && el.safety && el.safety.picture && el.safety.plan.project === globalThis.sv2.store.project && Number(document.getElementById('safety-plan').dataset.drawn || 0) > 0;
  }, { timeout: 20000 });
}

// SV2-67: the Safety inspector on one of its tabs.
const safetyTab = (tab) => async (page) => {
  await page.click('.sfy-inspector .tabs__tab[data-tab="' + tab + '"]');
  await page.waitForFunction((which) => document.querySelector('.sfy-panel[data-panel="' + which + '"]')?.getClientRects().length > 0, {}, tab);
};

// SV2-67: the sample school with one room on Floor 1 that opens onto nothing.
async function safetyCutOff(page) {
  await safetyDrawn(page);
  await page.evaluate(async () => {
    const { sampleSchool } = await import(new URL('data/sample-school.js', location.href).href);
    const project = sampleSchool();
    const floor = project.building.floors[0];
    const owned = new Set(floor.spaces.flatMap((space) => space.cells));
    const empty = (x, y) => x >= 0 && y >= 0 && x < floor.width && y < floor.height && floor.cells[y * floor.width + x] === '.' && !owned.has(y * floor.width + x);
    let at = null;
    for (let y = 1; y < floor.height - 3 && !at; y += 1) {
      for (let x = 1; x < floor.width - 3 && !at; x += 1) {
        let ok = true;
        for (let dy = -1; dy <= 2 && ok; dy += 1) for (let dx = -1; dx <= 2 && ok; dx += 1) if (!empty(x + dx, y + dy)) ok = false;
        if (ok) at = [x, y];
      }
    }
    const [x, y] = at;
    floor.spaces.push({ id: 'rsafetycut', kind: 'room', cells: [y * floor.width + x, y * floor.width + x + 1, (y + 1) * floor.width + x, (y + 1) * floor.width + x + 1], number: 'Annex 9', teacherIds: [], subjectId: null, wing: '', capacity: 12, shared: false, doors: [] });
    // the theme stays the one the project has (a sweep may have chosen it)
    project.settings.theme = globalThis.sv2.store.project.settings.theme;
    globalThis.sv2.store.replace(project);
  });
  await page.waitForFunction(() => document.querySelector('.sfy').dataset.missing === '1');
  await safetyDrawn(page);
}

// SV2-32g1: the preview sheet opened by a screen's own button, its document
// laid out in the frame.
async function previewReady(page) {
  await page.waitForSelector('#print-preview[open][data-ready="true"]', { timeout: 30000 });
}
const printFrom = (button) => async (page) => {
  await page.waitForSelector(button);
  await page.click(button);
  await previewReady(page);
};

// SV2-32g1: the shell's question dialog, open, and the one asked for: its
// title (ui/components/dialog.js's .dialog__title) is `title`, a string to
// match whole or a RegExp, and it is the only dialog open. Most of the
// planner's questions are made by confirm(), which gives a dialog no id, so
// the title is what tells one from another (SV2-32g1b: any open dialog used
// to do). Throws with the titles that are open when the one wanted is not.
async function asked(page, title) {
  const wanted = title instanceof RegExp ? title : new RegExp('^' + String(title).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
  const open = () => page.evaluate(() => Array.from(document.querySelectorAll('dialog[open]')).map((dialog) => (dialog.querySelector('.dialog__title') || dialog).textContent.trim().slice(0, 120)));
  try {
    await page.waitForFunction((source, flags) => {
      const match = new RegExp(source, flags);
      return Array.from(document.querySelectorAll('dialog.dialog[open] .dialog__title')).some((heading) => match.test(heading.textContent.trim()));
    }, { timeout: 15000 }, wanted.source, wanted.flags);
  } catch (error) {
    throw new Error('asked: no open dialog is titled ' + wanted + '; open: ' + JSON.stringify(await open()) + ' (' + error.message + ')');
  }
  const seen = await open();
  if (seen.length !== 1) throw new Error('asked: ' + seen.length + ' dialogs are open, wanted only ' + wanted + ': ' + JSON.stringify(seen));
}

// SV2-32g1: a store action, applied as the page would: the module loaded by
// the harness's loadModule (an import() awaited inside page.evaluate is the
// flaky pattern its comment names), applied in the next turn.
async function act(page, name, payload) {
  await loadModule(page, 'actions', 'engine/actions.js');
  await page.evaluate((action, given) => globalThis.sv2.store.apply(globalThis.sv2modules.actions[action], given), name, payload);
}

// SV2-32g1b: an IndexedDB request on the page's own database, settled: the
// promise it returns rejects with the reason when the database cannot be
// opened, is blocked, or the transaction fails or is aborted.
const IDB_HELPER = `
  globalThis.sv2idb = (store, write) => new Promise((resolve, reject) => {
    const opened = indexedDB.open('sv2');
    opened.onerror = () => reject(new Error('indexedDB.open(sv2) failed: ' + (opened.error && opened.error.message)));
    opened.onblocked = () => reject(new Error('indexedDB.open(sv2) is blocked by another connection'));
    opened.onsuccess = () => {
      const db = opened.result;
      let tx;
      try {
        tx = db.transaction(store, 'readwrite');
        write(tx.objectStore(store));
      } catch (error) {
        db.close();
        reject(new Error('writing ' + store + ' failed: ' + error.message));
        return;
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(new Error('writing ' + store + ' failed: ' + (tx.error && tx.error.message)));
      };
      tx.onabort = () => {
        db.close();
        reject(new Error('writing ' + store + ' was aborted: ' + (tx.error ? tx.error.message : 'no reason given')));
      };
    };
  });
`;
async function idbReady(page) {
  await page.evaluate(IDB_HELPER);
}

// SV2-32g1: a field typed over and left, as a person commits it.
async function retype(page, selector, typed) {
  await page.click(selector, { clickCount: 3 });
  await page.keyboard.type(typed);
  await page.keyboard.press('Enter');
}

// SV2-32g1: the Floor tab of the Building inspector with the sample school's
// first floor traced over the fixture image, its controls drawn.
async function traced(page) {
  await inspectorTab('floor')(page);
  const input = await page.$('#trace-file');
  await input.uploadFile(TRACE_FIXTURE);
  await page.waitForFunction(() => globalThis.sv2.store.project.building.floors[0].image !== null);
  await page.waitForSelector('#trace-move');
}

// SV2-32g1: one of the trace modes started from its button on the Floor tab.
const traceMode = (button, shown) => async (page) => {
  await traced(page);
  await page.click(button);
  try {
    await page.waitForSelector(shown, { timeout: 15000 });
  } catch (error) {
    throw new Error('the trace mode of ' + button + ' did not start: ' + shown + ' never matched (' + error.message + ')');
  }
};

// SV2-32g1: a project file of the page's own, handed to a file input.
const fileOf = (selector, name, kind, title) => async (page) => {
  await chooseFile(page, selector, name, await fileText(page, kind));
  await asked(page, title);
};

// SV2-32g1: one of the three Clear buttons on Project with the device keeping
// as many snapshots as it keeps (30, storage/snapshots.js), which is when
// Clear asks before going on: there is no snapshot to take first.
const clearAsks = (which, title) => async (page) => {
  await page.waitForSelector('#clear [data-action="clear-' + which + '"]');
  await idbReady(page);
  await page.evaluate(() => globalThis.sv2idb('snapshots', (objects) => {
    for (let i = 0; i < 30; i += 1) objects.put({ id: 'nfill' + String(i).padStart(5, '0'), name: 'Kept ' + i, takenAt: '2026-01-01T00:00:00.000Z', bytes: 2, project: {} });
  }));
  await page.click('#clear [data-action="clear-' + which + '"]');
  await asked(page, title);
};

// SV2-32g1: the sample school changed, so it is someone's work, and a
// recovery point taken of it, listed on the card.
async function withRecoveryPoint(page) {
  await act(page, 'setSetting', { key: 'schoolName', value: 'Larkspur Middle School' });
  await page.evaluate(() => globalThis.sv2.storage.takeRecoveryPoint('timer'));
  await page.waitForFunction(() => Number(document.getElementById('recovery').dataset.points || 0) > 0);
}

// SV2-32g1: the saved project unreadable, and the page loaded again over it,
// with a recovery point to offer.
async function startUpRecovery(page) {
  await withRecoveryPoint(page);
  await page.waitForFunction(async () => {
    await globalThis.sv2.storage.flush();
    return globalThis.sv2.storage.pending === false;
  }, { polling: 50 });
  await idbReady(page);
  await page.evaluate(() => globalThis.sv2idb('project', (objects) => {
    objects.put({ savedAt: '2026-09-01T12:00:00.000Z', project: { format: 'sv2-project', version: 1, building: 'not a building' }, exportedAt: null }, 'current');
  }));
  // The page loaded again as visit() loads one, but for the section: the
  // shell draws its section and sets data-ready only once the start-up
  // question is answered (ui/app.js awaits ctx.storage.ready before route()),
  // so here the question is what is waited for, then the fonts.
  const url = page.url();
  await page.goto('about:blank');
  await page.goto(url, { waitUntil: 'load' });
  // the four start-up questions share #recovery-dialog: this is the one for
  // an unreadable project with a recovery point to offer (storage/session.js)
  await asked(page, 'The saved project could not be read.');
  await page.evaluate(() => document.fonts.ready);
  const restore = await page.evaluate(() => Array.from(document.querySelectorAll('#recovery-dialog[open] button')).map((button) => button.textContent.trim()));
  if (!restore.some((words) => words.startsWith('Restore the recovery point from '))) throw new Error('start-up-recovery: the dialog offers no "Restore the recovery point" button: ' + JSON.stringify(restore));
}


// SV2-32g1: this page the second tab on the project, read-only: the page
// leaves, a tab of its own opens the project and holds it, and this one comes
// back to find it held. `close` shuts that other tab.
async function secondTab(page) {
  const url = page.url();
  await page.goto('about:blank');
  // a tab of this page's own browser context, so the two share the lock:
  // Playwright's harness page has a context of its own (harness.mjs plainPage)
  const first = page.__engine === 'playwright' ? await page.context().newPage() : await page.browserContext().newPage();
  page.sv2FirstTab = first;
  await first.goto(url, { waitUntil: 'load' });
  await first.waitForFunction(() => globalThis.sv2 && globalThis.sv2.storage && globalThis.sv2.storage.state.readOnly === false && document.getElementById('banner-read-only') === null);
  await page.goto(url, { waitUntil: 'load' });
  await waitForSection(page, (new URL(url).hash.replace(/^#/, '').split('/')[0]) || 'building');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('#banner-read-only');
  await page.waitForFunction(() => globalThis.sv2.storage.state.readOnly === true);
}
async function closeSecondTab(page) {
  if (page.sv2FirstTab) await page.sv2FirstTab.close();
  page.sv2FirstTab = null;
}

// SV2-32g1: the Getting started card at a width that folds it, unfolded or not.
const gettingStarted = (unfold) => async (page) => {
  await page.waitForSelector('#getting-started:not([hidden])');
  if (unfold) {
    await page.click('#getting-started [data-action="steps"]');
    await page.waitForSelector('#getting-started.getting-started--open');
  }
};

// SV2-32g1b: the sample's left-out area on its first floor (a corridor
// cell), right-clicked, and the cell menu's item whose words match `item`
// used, to the question it asks (ui/building/menu.js).
const cellMenuItem = (item, title) => async (page) => {
  await planReady(page);
  const at = await page.evaluate(() => {
    const editor = document.querySelector('.bld').editor;
    const zone = globalThis.sv2.store.project.building.zones.find((each) => each.floorId === editor.floor.id);
    if (!zone) return null;
    const box = editor.canvas.getBoundingClientRect();
    const place = editor.view.toScreen(zone.x + 0.5, zone.y + 0.5);
    return { x: box.left + place.x, y: box.top + place.y };
  });
  if (!at) throw new Error('the floor on show has no left-out area to right-click');
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.waitForSelector('.menu[role="menu"]');
  const items = await page.evaluate((source, flags) => {
    const match = new RegExp(source, flags);
    const all = Array.from(document.querySelectorAll('.menu[role="menu"] [role^="menuitem"]'));
    const wanted = all.find((each) => match.test(each.textContent.trim()));
    if (wanted) wanted.click();
    return wanted ? null : all.map((each) => each.textContent.trim());
  }, item.source, item.flags);
  if (items) throw new Error('the cell menu has no item ' + item + ': ' + JSON.stringify(items));
  await asked(page, title);
};

// SV2-32g1: the planner's dialogs, previews and states the audit of
// 2026-10-22 found no sweep visiting.
const SV2_32G1 = [
  { // the size made smaller than what is drawn: the question before anything is cut off
    id: 'building-resize-dialog',
    hash: '#building',
    open: async (page) => {
      await inspectorTab('floor')(page);
      // Enter in the field resizes (ui/building/inspector/floor.js); a click
      // on Resize after it once landed under the dialog (SV2-32g1b)
      await retype(page, '#floor-width', '20');
      await page.waitForSelector('#resize-dialog[open]');
      await asked(page, /^Resize Floor 1 to 20 × \d+ and remove what is cut off\?$/);
    },
  },
  {
    id: 'building-delete-floor',
    hash: '#building/fsample002',
    open: async (page) => {
      await inspectorTab('floor')(page);
      await page.click('#floor-delete');
      await asked(page, 'Delete Floor 2?');
    },
  },
  { // connect mode's banner, and the question it asks of two stairs on one floor
    id: 'building-connect-same-floor',
    hash: '#building/fsample002',
    open: async (page) => {
      await planReady(page);
      await page.evaluate(() => document.querySelector('.bld').editor.connect.start({ floorId: 'fsample002', cell: 332 }));
      await page.waitForSelector('#connect-banner:not([hidden])');
      // the plan starts under the docked banner and is panned by its height
      // only when it is measured again (SV2-142b): a point read before then is
      // a banner's height below the stairs (SV2-144)
      await still(page);
      const at = await page.evaluate(() => {
        const editor = document.querySelector('.bld').editor;
        const box = editor.canvas.getBoundingClientRect();
        const place = editor.view.toScreen((353 % editor.floor.width) + 0.5, Math.floor(353 / editor.floor.width) + 0.5);
        return { x: box.left + place.x, y: box.top + place.y };
      });
      await page.mouse.click(at.x, at.y);
      await asked(page, 'Connect two stairs on Floor 2?');
    },
  },
  { // a project of someone's own, and the sample school asked for over it
    id: 'project-replace-with-sample',
    hash: '#project',
    open: async (page) => {
      await removeSample(page);
      const floorId = await page.evaluate(() => globalThis.sv2.store.project.building.floors[0].id);
      await act(page, 'paintCorridor', { floorId, cells: [0] });
      await page.click('#sample-school [data-action="sample"]');
      await asked(page, 'Replace this project with the sample school?');
    },
  },
  {
    id: 'scenarios-discard',
    hash: '#scenarios',
    open: async (page) => {
      await scenarioOpen()(page);
      await page.click('.scn [data-action="discard"]');
      await asked(page, /^Discard the scenario .+\?$/);
    },
  },
  { // a project file to compare with, over the open scenario
    id: 'scenarios-file-replace',
    hash: '#scenarios',
    open: async (page) => {
      await scenarioOpen()(page);
      await fileOf('.scn input[data-file="compare"]', 'Larkspur.json', 'project', /^Replace the scenario .+ with the comparison\?$/)(page);
    },
  },
  { // the Day tab asked for fewer periods than the schedule uses
    id: 'schedule-remove-periods',
    hash: '#schedule/day',
    open: async (page) => {
      await scheduleDrawn(page);
      await retype(page, '[data-key="day-periods"]', '6');
      await asked(page, /^Remove .+ from every day\?$/);
    },
  },
  { id: 'project-building-import', hash: '#project', open: fileOf('#project-file input[data-file="building"]', 'Larkspur building.json', 'building', /^Replace the building with the one in .Larkspur building\.json.\?$/) },
  {
    id: 'project-recovery-point-delete',
    hash: '#project',
    open: async (page) => {
      await withRecoveryPoint(page);
      await page.click('#recovery [data-action="delete"]');
      await asked(page, /^Delete the recovery point from .+\?$/);
    },
  },
  {
    id: 'project-snapshot-delete',
    hash: '#project',
    open: async (page) => {
      await page.click('[data-field="snapshot-name"]');
      await page.keyboard.type('Before moving 7th grade');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.snap__item [data-action="delete"]');
      await page.click('.snap__item [data-action="delete"]');
      await asked(page, /^Delete the snapshot .Before moving 7th grade.\?$/);
    },
  },
  { id: 'project-clear-building', hash: '#project', open: clearAsks('building', 'Clear the building?') },
  { id: 'project-clear-schedule', hash: '#project', open: clearAsks('schedule', 'Clear the schedule?') },
  { id: 'project-clear-new', hash: '#project', open: clearAsks('new', 'Replace this project with a new empty project?') },
  { id: 'start-up-recovery', hash: '#project', open: startUpRecovery },
  { id: 'read-only-tab', hash: '#project', open: secondTab, close: closeSecondTab },
  { id: 'read-only-tab-building', hash: '#building', open: secondTab, close: closeSecondTab },
  { id: 'building-trace-image', hash: '#building', open: traced },
  { id: 'building-trace-moving', hash: '#building', open: traceMode('#trace-move', '#trace-move[aria-pressed="true"]') },
  { id: 'building-trace-scaling', hash: '#building', open: traceMode('#trace-scale', '#scale-mode[data-kind="scale"]:not([hidden])') },
  { id: 'building-trace-placing', hash: '#building', open: traceMode('#trace-place', '#scale-mode[data-kind="place"]:not([hidden])') },
  { id: 'building-trace-fit-floor', hash: '#building', open: async (page) => { // SV2-32g1b: "Fit the floor to the image" asks first
    await traced(page);
    // the image comes in fitted to the floor's height and centred across
    // it (on the sample, 40 by 14 cells, it covers columns 10.7 to 29.3), so
    // fitting the floor to it would cut what is drawn and is refused without
    // asking. Placed at the floor's top left one cell wider than the floor,
    // the image covers all of it and the floor only grows (41 by 31)
    const placed = await page.evaluate(() => {
      const floor = globalThis.sv2.store.project.building.floors[0];
      return { floorId: floor.id, image: { scale: (floor.width + 1) / floor.image.width, x: 0, y: 0 }, how: 'keys' };
    });
    await act(page, 'placeTraceImage', placed);
    await page.click('#trace-floor-fit');
    await asked(page, 'Make Floor 1 41 × 31 cells, the size of its image?');
  } },
  { id: 'building-corridor-name', hash: '#building', open: cellMenuItem(/^(Name this corridor|Rename the corridor .+)…$/, 'What is this corridor called?') }, // SV2-32g1b
  { id: 'building-zone-label', hash: '#building', open: cellMenuItem(/^Label the left-out area .+…$/, 'What is this left-out area?') }, // SV2-32g1b
  { id: 'getting-started-folded', hash: '#building', viewport: { width: 820, height: 900 }, open: gettingStarted(false) },
  { id: 'getting-started-open', hash: '#building', viewport: { width: 820, height: 900 }, open: gettingStarted(true) },
  { id: 'getting-started-empty', hash: '#project', open: async (page) => {
    await removeSample(page);
    // the card is Building's: Building drawn first, so a card left on Project is not what is checked
    await go(page, '#building');
    await page.waitForSelector('#getting-started:not([hidden]) [data-action="load-sample"]');
  } },
  // every output in ui/prints/index.js's OUTPUTS that no screen above opens
  { id: 'print-floor-plan', hash: '#building', open: async (page) => {
    await inspectorTab('rooms')(page);
    await printFrom('#print-floor-plan')(page);
  } },
  { id: 'print-room-list', hash: '#building', open: async (page) => {
    await inspectorTab('rooms')(page);
    await printFrom('#print-room-list')(page);
  } },
  { id: 'print-teacher-schedules', hash: '#staff', open: async (page) => {
    await staffLive(page);
    await printFrom('.pub [data-print="teacher-schedules"]')(page);
  } },
  { id: 'print-door-signs', hash: '#staff', open: async (page) => {
    await staffLive(page);
    await printFrom('.pub [data-print="door-signs"]')(page);
  } },
  { id: 'print-room-schedules', hash: '#staff', open: async (page) => {
    await staffLive(page);
    await printFrom('.pub [data-print="room-schedules"]')(page);
  } },
  { id: 'print-whole-school', hash: '#staff', open: async (page) => {
    await staffLive(page);
    await printFrom('.pub [data-print="whole-school"]')(page);
  } },
  { id: 'print-groups', hash: '#schedule/grid', open: async (page) => {
    await gridDrawn(page);
    await printFrom('#print-grid-groups')(page);
  } },
  { id: 'print-teachers', hash: '#schedule/teachers', open: async (page) => {
    await scheduleDrawn(page);
    await printFrom('#print-teachers')(page);
  } },
  { id: 'print-teacher-grid', hash: '#schedule/grid', open: async (page) => {
    await gridRows('teachers')(page);
    await printFrom('#print-grid-teachers')(page);
  } },
  { id: 'print-room-grid', hash: '#schedule/grid', open: async (page) => {
    await gridRows('rooms')(page);
    await printFrom('#print-grid-rooms')(page);
  } },
  { id: 'print-travel-time', hash: '#movement', open: async (page) => {
    await movementDrawn(page);
    await page.click('#inspector [role="tab"][data-tab="tables"]');
    await page.waitForSelector('#inspector [data-travel="day"] tbody');
    await printFrom('#print-travel-time')(page);
  } },
  { id: 'print-congestion-scenario', hash: '#scenarios', open: async (page) => {
    await scenarioOpen()(page);
    await printFrom('.scn [data-action="congestion"]')(page);
  } },
];

// SV2-78: more day types. `manyDays` gives the sample a C Day and a D Day
// with their own classes, a Testing Day the same as B Day, and an Early
// Release bell schedule whose periods 5 to 8 do not meet; `twelveDays` fills
// the list to the most a project has.
async function manyDays(page) {
  await scheduleDrawn(page);
  await act(page, 'addDayType', { name: 'C Day', own: true });
  await act(page, 'addDayType', { name: 'D Day', own: true });
  await page.evaluate(() => globalThis.sv2.store.apply(globalThis.sv2modules.actions.addDayType, { name: 'Testing Day', own: false, sameAs: globalThis.sv2.store.project.dayTypes[1].id }));
  await act(page, 'addBellSchedule', { name: 'Early Release' });
  await page.evaluate(() => globalThis.sv2.store.apply(globalThis.sv2modules.actions.setBellSchedule, { bellScheduleId: globalThis.sv2.store.project.bellSchedules[0].id, off: [4, 5, 6, 7] }));
  await scheduleDrawn(page);
}

async function twelveDays(page) {
  await manyDays(page);
  for (const name of ['E Day', 'F Day', 'G Day', 'H Day', 'I Day', 'J Day', 'K Day']) await act(page, 'addDayType', { name, own: true });
  await scheduleDrawn(page);
}

// SV2-78: B Day made the same as A Day through its Change… dialog.
async function sameAsA(page) {
  await page.click('[data-key="daytype:dsample00b:change"]');
  await page.waitForSelector('#day-kind-dialog[open]');
  await page.click('#day-kind-dialog input[value="dsample00a"]');
  await page.click('#day-kind-dialog .btn--primary');
  await page.waitForSelector('.sch-dtrow--same');
}

const dayTypeId = (page, index) => page.evaluate((at) => globalThis.sv2.store.project.dayTypes[at].id, index);

const SV2_78 = [
  { id: 'schedule-day-types', hash: '#schedule/day', open: manyDays },
  {
    id: 'schedule-day-kind-dialog',
    hash: '#schedule/day',
    open: async (page) => {
      await manyDays(page);
      await page.click('[data-key="daytype:' + (await dayTypeId(page, 2)) + ':change"]');
      await page.waitForSelector('#day-kind-dialog[open]');
      await page.click('#day-kind-dialog input[value="' + (await dayTypeId(page, 0)) + '"]');
    },
  },
  {
    id: 'schedule-day-row-menu',
    hash: '#schedule/day',
    open: async (page) => {
      await manyDays(page);
      await page.click('[data-key="daytype:' + (await dayTypeId(page, 2)) + ':menu"]');
      await page.waitForSelector('.menu[role="menu"]');
    },
  },
  {
    id: 'schedule-day-copy-dialog',
    hash: '#schedule/day',
    open: async (page) => {
      await manyDays(page);
      await page.click('[data-key="daytype:' + (await dayTypeId(page, 2)) + ':menu"]');
      await page.waitForSelector('.menu[role="menu"]');
      await page.evaluate(() => Array.from(document.querySelectorAll('.menu__item')).find((item) => item.textContent === 'Copy classes from…').click());
      await page.waitForSelector('#day-copy-dialog[open]');
    },
  },
  { id: 'schedule-day-twelve', hash: '#schedule/day', open: twelveDays },
  { id: 'schedule-day-phone', hash: '#schedule/day', viewport: { width: 390, height: 844, mobile: true }, open: manyDays },
  { id: 'schedule-group-day-chips', hash: '#schedule/groups/gsample06a', open: manyDays },
  { id: 'schedule-group-day-chips-phone', hash: '#schedule/groups/gsample06a', viewport: { width: 390, height: 844, mobile: true }, open: manyDays },
  {
    id: 'schedule-group-copy-dialog',
    hash: '#schedule/groups/gsample06a',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-day[data-day="dsample00b"] [data-action="copy-day"]');
      await page.waitForSelector('#group-copy-dialog[open]');
    },
  },
  {
    id: 'schedule-grid-day-type',
    hash: '#schedule/grid',
    open: async (page) => {
      await manyDays(page);
      await gridDrawn(page);
      await page.waitForSelector('[data-key="grid-day"]');
    },
  },
  {
    id: 'schedule-grid-copy-dialog',
    hash: '#schedule/grid',
    open: async (page) => {
      await manyDays(page);
      await gridDrawn(page);
      await page.click('.grd-toolbar [data-action="bulk"]');
      await page.waitForSelector('.menu[role="menu"]');
      await page.evaluate(() => Array.from(document.querySelectorAll('.menu__item')).find((item) => item.textContent === 'Copy classes from…').click());
      await page.waitForSelector('#grid-copy-dialog[open]');
    },
  },
];

// SV2-80: the Calendar tab. A calendar from 31 August 2026 to 11 June 2027
// with Early Release Wednesdays, a winter break and a snow day, put in by the
// store; the sweeps do not pin the clock, so today may be outside it.
async function calendarMade(page) {
  await scheduleDrawn(page);
  await act(page, 'addBellSchedule', { name: 'Early Release' });
  await page.evaluate(() => {
    const { store } = globalThis.sv2;
    const { actions } = globalThis.sv2modules;
    const early = store.project.bellSchedules[0].id;
    const weekdays = [0, 1, 2, 3, 4, 5, 6].map((w) => ({ day: w < 5 ? 'rotation' : 'closed', bells: w === 2 ? early : null }));
    store.apply(actions.makeCalendar, { start: '2026-08-31', end: '2027-06-11', weekdays, breaks: [{ from: '2026-12-21', to: '2027-01-01', label: 'Winter break' }] });
    store.apply(actions.setCalendarDates, { dates: ['2026-10-14'], day: 'closed', label: 'Snow day' });
  });
  await page.waitForSelector('.cal-year .cal-day');
  await scheduleDrawn(page);
}

async function calendarDialog(page) {
  await calendarMade(page);
  await dateDialogOn(page);
}

// the date dialog on 15 October, once the calendar is on screen
async function dateDialogOn(page) {
  await page.$eval('.cal-day[data-date="2026-10-15"]', (el) => el.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => document.querySelector('.toast__close')?.click());
  await page.$eval('.cal-day[data-date="2026-10-15"]', (el) => el.click());
  await page.waitForFunction(() => document.getElementById('calendar-date-dialog')?.open === true && document.getElementById('calendar-date-dialog').getAnimations().every((each) => each.playState === 'finished'));
}


// SV2-85: marked periods and the Duties tab. `marksMade`: Lunch for grade 7
// in Period 5 on every day type (beaten for 7A, which has an Advisory of its
// own there), an Assembly on B Day for the whole school, and No class for
// 7A in Period 8. `dutiesMade`: bus duty after school with two teachers and
// times, the Wednesday science meeting by subject, hall duty in a period its
// teacher teaches (a clash), lunch duty with nobody on it, and arrival duty
// for all staff before school.
async function marksMade(page) {
  await scheduleDrawn(page);
  await act(page, 'addMark', { kind: 'lunch', period: 4, scope: 'grades', grades: ['7'] });
  await act(page, 'addMark', { kind: 'activity', label: 'Assembly', period: 2, scope: 'school', dayTypeIds: ['dsample00b'] });
  await act(page, 'addMark', { kind: 'advisory', period: 4, scope: 'groups', groupIds: ['gsample07a'] });
  await act(page, 'addMark', { kind: 'noclass', period: 7, scope: 'groups', groupIds: ['gsample07a'] });
  await scheduleDrawn(page);
}

async function marksEditor(page) {
  await marksMade(page);
  await page.click('.sch-marks__line');
  await page.waitForSelector('.sch-markedit');
  await scheduleDrawn(page);
}

async function newMarkEditor(page) {
  await scheduleDrawn(page);
  await page.click('[data-key="mark-new"]');
  await page.waitForSelector('.sch-markedit');
  await page.click('[data-key="mark:new:who:grades"]');
  await page.waitForSelector('.sch-markedit__chips button');
  await page.click('.sch-markedit__chips button');
  await scheduleDrawn(page);
}

async function dutiesMade(page) {
  await scheduleDrawn(page);
  await act(page, 'addDuty', { kind: 'duty', label: 'Bus duty', when: 'after', start: '15:05', end: '15:25', place: 'Bus loop', teacherIds: ['tsample004', 'tsample009'] });
  await act(page, 'addDuty', { kind: 'meeting', label: 'Science department', when: 'period', period: 7, weekdays: [2], roomId: 'rsample101', subjectIds: ['ssample003'] });
  await act(page, 'addDuty', { kind: 'duty', label: 'Hall duty', when: 'period', period: 0, teacherIds: ['tsample002'] });
  await act(page, 'addDuty', { kind: 'duty', label: 'Lunch duty', when: 'period', period: 4 });
  await act(page, 'addDuty', { kind: 'duty', label: 'Morning arrival', when: 'before', start: '07:15', end: '07:35', everyone: true });
  await scheduleDrawn(page);
}

// the same, on the Duties tab, once its table is drawn
async function dutiesListed(page) {
  await dutiesMade(page);
  await page.waitForSelector('.sch-duties__table');
}

async function dutyDays(page) {
  await dutiesListed(page);
  await page.click('[data-key$=":days"]');
  await page.waitForSelector('.sch-duties__days');
  await scheduleDrawn(page);
}

const PHONE = { width: 390, height: 844, mobile: true };

// SV2-78b owed this one: the bell tables folded at 390 px, one of them open
async function bellsFolded(page) {
  await manyDays(page);
  await page.click('.sch-fold[data-fold] .sch-fold__summary');
  await scheduleDrawn(page);
}

const SV2_85 = [
  { id: 'schedule-day-bells-folded-phone', hash: '#schedule/day', viewport: PHONE, open: bellsFolded },
  { id: 'schedule-marks', hash: '#schedule/day', open: marksMade },
  { id: 'schedule-marks-editor', hash: '#schedule/day', open: marksEditor },
  { id: 'schedule-marks-new', hash: '#schedule/day', open: newMarkEditor },
  { id: 'schedule-marks-phone', hash: '#schedule/day', viewport: PHONE, open: marksEditor },
  { id: 'schedule-marks-new-phone', hash: '#schedule/day', viewport: PHONE, open: newMarkEditor },
  { id: 'schedule-marks-group', hash: '#schedule/groups/gsample07a', open: marksMade },
  { id: 'schedule-marks-grid', hash: '#schedule/grid', open: async (page) => {
    await marksMade(page);
    await gridDrawn(page);
  } },
  { id: 'schedule-duties-empty', hash: '#project', open: scheduleEmpty('duties') },
  { id: 'schedule-duties', hash: '#schedule/duties', open: dutiesListed },
  { id: 'schedule-duties-days', hash: '#schedule/duties', open: dutyDays },
  { id: 'schedule-duties-phone', hash: '#schedule/duties', viewport: PHONE, open: dutiesListed },
  { id: 'schedule-duties-days-phone', hash: '#schedule/duties', viewport: PHONE, open: dutyDays },
  { id: 'schedule-teachers-duties', hash: '#schedule/teachers', open: dutiesMade },
  { id: 'schedule-grid-teachers-duties', hash: '#schedule/grid', open: async (page) => {
    await dutiesMade(page);
    await gridRows('teachers')(page);
  } },
];

const SV2_80 = [
  { id: 'schedule-calendar-empty', hash: '#schedule/calendar', open: scheduleDrawn },
  {
    id: 'schedule-calendar-setup',
    hash: '#schedule/calendar',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('[data-action="make-a-calendar"]');
      await page.waitForSelector('.cal-setup');
      await page.click('[data-key="cal-setup-add-break"]');
      await page.waitForSelector('[data-key="cal-setup-break:0:from"]');
    },
  },
  { id: 'schedule-calendar-year', hash: '#schedule/calendar', open: calendarMade },
  {
    id: 'schedule-calendar-run',
    hash: '#schedule/calendar',
    open: async (page) => {
      await calendarMade(page);
      await page.focus('.cal-day[data-date="2026-12-14"]');
      await page.keyboard.down('Shift');
      for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowRight');
      await page.keyboard.up('Shift');
      await page.waitForFunction(() => document.querySelector('.cal-status').textContent !== '');
    },
  },
  { id: 'schedule-calendar-dialog', hash: '#schedule/calendar', open: calendarDialog },
  {
    id: 'schedule-calendar-list',
    hash: '#schedule/calendar',
    open: async (page) => {
      await calendarMade(page);
      await page.click('.cal-list__summary');
      await page.waitForSelector('.cal-list__table');
    },
  },
  {
    id: 'schedule-calendar-import',
    hash: '#schedule/calendar',
    open: async (page) => {
      await calendarMade(page);
      await page.evaluate(() => document.querySelector('.toast__close')?.click());
      await page.click('[data-action="import-dates"]');
      await page.waitForSelector('#calendar-import[open]');
      await page.evaluate(() => document.getElementById('calendar-import').calendarRead('holidays.csv', 'Date,Day type,Note\r\n2026-11-26,No school,Thanksgiving\r\n2026-11-27,,Day after\r\n'));
      await page.waitForSelector('.cal-import__table');
    },
  },
  {
    id: 'schedule-calendar-print',
    hash: '#schedule/calendar',
    open: async (page) => {
      await calendarMade(page);
      await page.evaluate(() => document.querySelector('.toast__close')?.click());
      await page.click('#print-calendar');
      await page.waitForSelector('#print-preview[open][data-ready="true"]', { timeout: 30000 });
    },
  },
  { id: 'schedule-calendar-phone', hash: '#schedule/calendar', viewport: { width: 390, height: 844, mobile: true }, open: calendarMade },
  {
    id: 'schedule-calendar-dialog-phone',
    hash: '#schedule/calendar',
    viewport: { width: 390, height: 844, mobile: true },
    open: async (page) => {
      await calendarMade(page);
      await page.click('[data-key="cal-show-months"]');
      await page.waitForFunction(() => document.querySelector('.cal-year').hidden === false);
      await dateDialogOn(page);
    },
  },
  {
    id: 'staff-publish-calendar',
    hash: '#schedule/calendar',
    open: async (page) => {
      await calendarMade(page);
      await page.evaluate(() => globalThis.sv2.store.apply(globalThis.sv2modules.actions.setPublishSetting, { key: 'lastPublishedAt', value: '2026-08-31T12:00:00.000Z' }));
      await go(page, '#staff');
      await staffLive(page);
      await page.waitForFunction(() => document.querySelector('[data-says="calendar-changed"]')?.hidden === false);
    },
  },
];


// SV2-94: wish group 3 (the scenario lab's levers, staggered dismissal,
// one-way stairs). The sweeps load the plain sample; a screen that shows the
// sample's own rule or its up-only Stairs C asks for `fullSample`. Every wait is on a state the page sets: a section's
// `data-pending` gone, the lab's `data-compare` ready, its `data-picking`.

// The Day tab's Staggered dismissal card, with the sample school's own rule.
async function releaseCard(page) {
  await scheduleDrawn(page);
  await page.waitForSelector('[data-card="release"] .sch-marks__line');
}

// ... its editor open on that rule.
async function releaseEditor(page) {
  await releaseCard(page);
  await page.click('[data-card="release"] .sch-marks__line');
  await page.waitForSelector('.sch-releaseedit');
  await scheduleDrawn(page);
}

// ... a new rule's editor, a grade chosen.
async function releaseNew(page) {
  await releaseCard(page);
  await page.click('[data-key="release-new"]');
  await page.waitForSelector('.sch-releaseedit');
  await page.click('[data-key="release:new:who:grade"]');
  await page.waitForSelector('.sch-markedit__chips button');
  await page.click('.sch-markedit__chips button');
  await scheduleDrawn(page);
}

// ... and with no rule at all (the plain sample has none): what the card is
// for, and Add as the main button.
async function releaseEmpty(page) {
  await scheduleDrawn(page);
  await page.waitForSelector('[data-card="release"] .sch-marks__empty');
}

// The lab with a scenario started and one kind of change chosen: its form
// is the screen. `then` brings up a state of that form.
const labForm = (kind, then) => async (page) => {
  await page.waitForFunction(() => document.querySelector('.scn') && document.querySelector('.scn').dataset.styled === 'true', { timeout: 20000 });
  await page.evaluate(async () => {
    const { newScenario } = await import(new URL('engine/actions.js', location.href).href);
    globalThis.sv2.store.apply(newScenario, { name: 'Lab levers' });
  });
  await page.waitForFunction(() => {
    const el = document.querySelector('.scn');
    return el.dataset.mode === 'open' && el.dataset.compare === 'ready' && !el.scenarios.pending && el.scenarios.plan.project === globalThis.sv2.store.project;
  }, { timeout: 30000 });
  await page.$eval('.scn-add .seg input[value="' + kind + '"]', (input) => input.click());
  await page.waitForFunction((k) => document.querySelector('.scn-form') && document.querySelector('.scn-form').dataset.kind === k, {}, kind);
  if (then) await then(page);
};

const labChoice = (value) => async (page) => {
  await page.$eval('.scn-seats__what input[value="' + value + '"]', (input) => input.click());
  await page.waitForFunction((v) => document.querySelector('.scn-seats__what input[value="' + v + '"]').checked, {}, value);
};

// The corridor form in picking mode: the banner up, Cancel in it.
async function labPicking(page) {
  await labChoice('corridor')(page);
  await page.waitForSelector('[data-key="scenario-building-pick"]');
  await page.$eval('[data-key="scenario-building-pick"]', (button) => button.click());
  await page.waitForFunction(() => document.querySelector('.scn').dataset.picking === 'true' && !document.querySelector('.scn-pick').hidden);
}

// A lever of each kind in the lab's list, and Apply's summary with the
// closure left out (its band and the "n of m" button).
async function labLevers(page) {
  await page.waitForFunction(() => document.querySelector('.scn') && document.querySelector('.scn').dataset.styled === 'true', { timeout: 20000 });
  await page.evaluate(async () => {
    const { newScenario, addScenarioLever } = await import(new URL('engine/actions.js', location.href).href);
    const store = globalThis.sv2.store;
    store.apply(newScenario, { name: 'Every lever' });
    store.apply(addScenarioLever, { lever: { kind: 'release', who: { grade: '7' }, seconds: 120, after: [2], dayTypeIds: null } });
    store.apply(addScenarioLever, { lever: { kind: 'bell', dayTypeId: 'dsample00a', period: 2, start: '09:46', end: '10:32' } });
    store.apply(addScenarioLever, { lever: { kind: 'way', connectionId: 'csample00b', way: 'ab' } });
    store.apply(addScenarioLever, { lever: { kind: 'way', connectionId: 'csample00a', way: 'closed' } });
    store.apply(addScenarioLever, { lever: { kind: 'capacity', roomId: 'rsample204', capacity: 12 } });
    store.apply(addScenarioLever, { lever: { kind: 'headCount', groupId: 'gsample06a', headCount: 31 } });
  });
  await page.waitForFunction(() => {
    const el = document.querySelector('.scn');
    return el.dataset.mode === 'open' && el.dataset.compare === 'ready' && !el.scenarios.pending && el.scenarios.plan.project === globalThis.sv2.store.project;
  }, { timeout: 30000 });
}

async function labLeversApply(page) {
  await labLevers(page);
  await page.click('[data-action="apply"]');
  await page.waitForSelector('#scenario-apply[open]');
}

// The Floor tab of the inspector: each stairs connection with its Which way
// chips (the sample's Stairs C is up only), the plan beside it with the chevrons.
async function floorDirection(page) {
  await inspectorTab('floor')(page);
  await page.waitForSelector('#inspector-floor [data-connection] fieldset.bi-way');
}

const SV2_94 = [
  { id: 'schedule-day-release-empty', hash: '#schedule/day', open: releaseEmpty }, // the Day tab's card with no rule
  { id: 'schedule-day-release', fullSample: true, hash: '#schedule/day', open: releaseCard }, // the sample's Grade 6 rule as a sentence
  { id: 'schedule-day-release-editor', fullSample: true, hash: '#schedule/day', open: releaseEditor },
  { id: 'schedule-day-release-new', fullSample: true, hash: '#schedule/day', open: releaseNew },
  { id: 'schedule-day-release-editor-phone', fullSample: true, hash: '#schedule/day', viewport: PHONE, open: releaseEditor },
  { id: 'scenarios-lab-bells', hash: '#scenarios', open: labForm('bells') },
  { id: 'scenarios-lab-release', fullSample: true, hash: '#scenarios', open: labForm('release') },
  { id: 'scenarios-lab-stair', fullSample: true, hash: '#scenarios', open: labForm('building', labChoice('stair')) },
  { id: 'scenarios-lab-corridor', hash: '#scenarios', open: labForm('building', labChoice('corridor')) },
  { id: 'scenarios-lab-picking', hash: '#scenarios', open: labForm('building', labPicking) }, // the picking state: the banner and its Cancel
  { id: 'scenarios-lab-picking-phone', hash: '#scenarios', viewport: PHONE, open: labForm('building', labPicking) },
  { id: 'scenarios-lab-capacity', hash: '#scenarios', open: labForm('seats', labChoice('capacity')) },
  { id: 'scenarios-lab-head-count', hash: '#scenarios', open: labForm('seats', labChoice('headCount')) },
  { id: 'scenarios-lab-bells-phone', hash: '#scenarios', viewport: PHONE, open: labForm('bells') },
  { id: 'scenarios-lab-levers', hash: '#scenarios', open: labLevers }, // a chip for each kind, a closure tagged Trial only
  { id: 'scenarios-lab-apply-levers', hash: '#scenarios', open: labLeversApply }, // Apply's lines per kind, the closure's band, "Apply n of m changes"
  { id: 'building-floor-direction', fullSample: true, hash: '#building', open: floorDirection },
];

// W4 (SV2-106): the elevator, the steps and the area of refuge on the whole sample, and what each section
// makes of them. Every screen opens the whole sample (`fullSample`): the plain one the sweeps otherwise start
// from has no elevator. Every wait is on a state the page sets: the plan at rest, a section's `data-pending`
// gone with its results for the very project in the store, the preview's `data-ready`, the Properties panel's
// own title, the staff preview's `data-preview="live"` and the frame's own output marker.
const LIFT_STOP = 8 * 40 + 13; // Elevator D's stop on Floor 1, the cell east of Stairs A
const STEP_RUN = [27, 28, 29, 30, 31].map((x) => 7 * 40 + x); // five corridor cells of the Main Corridor, the one at x 29 with a step

// Building at rest on Floor 1: the stop, its letter, the step bars across the corridor, the Cafeteria's step door, Door A's step.
async function buildingElevator(page) {
  await planReady(page);
  // the Getting started card covers the plan: put it away, and wait for the plan to be the size it is left
  if (await page.$('#getting-started:not([hidden]) [data-action="dismiss"]')) {
    await page.$eval('#getting-started [data-action="dismiss"]', (button) => button.click());
    await page.waitForFunction(() => document.getElementById('getting-started').hidden);
  }
  await still(page);
}

// Cells put in Properties as the Select tool does (ui/building/inspector/cell-focus.js).
const cellsInProperties = (cells, title) => async (page) => {
  await buildingElevator(page);
  await page.evaluate(async (list) => {
    const { focusCells } = await import(new URL('ui/building/inspector/cell-focus.js', location.href).href);
    const editor = document.querySelector('.bld').editor;
    focusCells(editor, editor.floor.id, list);
  }, cells);
  await page.waitForFunction((wanted) => document.querySelector('#inspector-properties [data-key="panel-title"]')?.textContent === wanted, {}, title);
  await page.waitForFunction(() => document.querySelector('link[data-sheet="building-inspector"]').sheet !== null);
};

// The Floor tab: the elevators listed apart, the steps and refuges, and the legend.
async function buildingFloorTab(page) {
  await buildingElevator(page);
  await page.click('#inspector [data-tab="floor"]');
  await page.waitForSelector('#inspector-floor');
  await page.waitForFunction(() => document.querySelector('link[data-sheet="building-inspector"]').sheet !== null);
}

// Movement on a transition where 6A rides (Period 4 to Period 5 on A Day: the Cafeteria to Room 302, Floor 1 to Floor 3),
// and, with `seconds`, playback moved to that second, where the group holds the car.
const movementRide = (seconds) => async (page) => {
  await movementShowing({ transition: 3 })(page);
  if (seconds !== undefined) {
    await page.click('[data-bar="playback"] [data-action="more"]');
    await page.$eval('[data-bar="playback"] [data-control="scrubber"]', (el, value) => {
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, seconds);
  }
};

// Safety on the Step-free chip: every room's step-free way out, the Floor 3 rooms framed with no way.
async function safetyStepFree(page) {
  await safetyDrawn(page);
  const before = await page.$eval('#safety-plan', (el) => Number(el.dataset.drawn || 0));
  await page.evaluate(() => document.querySelector('.sfy').safety.setView('step-free'));
  await page.waitForFunction((was) => document.querySelector('.sfy').dataset.view === 'step-free' && Number(document.getElementById('safety-plan').dataset.drawn || 0) > was, { timeout: 20000 }, before);
}

// ... and the Step-free tab, the report: with the elevator, every room can be reached without stairs.
async function safetyStepFreeReport(page) {
  await safetyDrawn(page);
  await safetyTab('stepfree')(page);
  await page.waitForFunction(() => document.querySelector('.sfy-panel[data-panel="stepfree"]')?.getClientRects().length > 0 && document.querySelector('.sfy').safety.step);
}

// The route sheet of 6A's day, from the button in her editor on Schedule › Groups.
async function routeSheetOfSixA(page) {
  await page.evaluate(() => {
    location.hash = '#schedule/groups/gsample06a';
  });
  await page.waitForFunction(() => document.querySelector('.sch-editor')?.dataset.group === 'gsample06a');
  await scheduleDrawn(page);
  await page.click('[data-key="group-route-sheet"]');
  await previewReady(page);
}

// ... and from the button in her row of Movement's travel-time table (its scrolling box is a named region a keyboard reaches, SV2-106b).
async function routeSheetFromMovement(page) {
  await movementDrawn(page);
  await page.click('#inspector [role="tab"][data-tab="tables"]');
  await page.waitForSelector('#inspector [data-panel="tables"] button[data-group="gsample06a"]');
  await page.click('#inspector [data-panel="tables"] button[data-group="gsample06a"]');
  await previewReady(page);
}

// The staff browser inside the Staff section's preview, at an address of its own.
const staffInside = (hash, ready) => async (page) => {
  await staffLive(page);
  await page.evaluate((next) => {
    document.querySelector('.stf-frame').contentWindow.location.hash = next;
  }, hash);
  await page.waitForFunction(ready, { timeout: 30000 });
};
const staffMapDrawn = () => document.querySelector('.stf-frame').contentDocument.querySelector('[data-state="ready"], [data-view="map"]') !== null && document.querySelector('.stf-frame').contentDocument.querySelector('canvas') !== null;
const staffRideDrawn = () => {
  const out = document.querySelector('.stf-frame').contentDocument.querySelector('[data-out="directions"]');
  return out !== null && /Elevator/.test(out.textContent);
};

const SV2_106 = [
  { id: 'building-elevator', fullSample: true, hash: '#building', open: buildingElevator }, // Elevator D at 1280: the stop, a step, a step door, a step exit
  { id: 'building-elevator-phone', fullSample: true, hash: '#building', viewport: PHONE, open: buildingElevator }, // the same at 390 with touch
  { id: 'building-floor-elevator', fullSample: true, hash: '#building', open: buildingFloorTab }, // the Floor tab's Elevators list, steps, refuges and legend
  { id: 'building-stop-properties', fullSample: true, hash: '#building', open: cellsInProperties([LIFT_STOP], 'Elevator D') }, // the stop's Properties: staff only, its stops, the timings
  { id: 'building-stop-properties-phone', fullSample: true, hash: '#building', viewport: PHONE, open: cellsInProperties([LIFT_STOP], 'Elevator D') },
  { id: 'building-step-marks', fullSample: true, hash: '#building', open: cellsInProperties(STEP_RUN, '5 cells selected') }, // five corridor cells, one with a step: the mixed tick
  { id: 'movement-ride', fullSample: true, hash: '#movement', open: movementRide() }, // 6A's ride drawn, Riding in the tables
  { id: 'movement-ride-playback', fullSample: true, hash: '#movement', open: movementRide(80) }, // the dot on the stop while the group holds the car
  { id: 'safety-step-free', fullSample: true, hash: '#safety', open: safetyStepFree }, // each room's step-free way, a refuge in the accent, the framed rooms
  { id: 'safety-step-free-phone', fullSample: true, hash: '#safety', viewport: PHONE, open: safetyStepFree },
  { id: 'safety-step-free-report', fullSample: true, hash: '#safety', open: safetyStepFreeReport }, // the report tab: every room can be reached without stairs
  { id: 'print-route-sheet', fullSample: true, hash: '#schedule/groups', open: routeSheetOfSixA }, // 6A's route sheet in the preview
  { id: 'print-route-sheet-movement', fullSample: true, hash: '#movement', open: routeSheetFromMovement }, // the same sheet opened from Movement's travel-time table
  { id: 'staff-map-elevator', fullSample: true, hash: '#staff', open: staffInside('#/map/fsample001', staffMapDrawn) }, // the staff map: stop, step, refuge, in words too
  { id: 'staff-directions-ride', fullSample: true, hash: '#staff', open: staffInside('#/directions?from=rsample101&to=rsample303&stepfree=1', staffRideDrawn) }, // Directions: a ride is a step
];

// SV2-112: Safety's What if and Prints tabs. Both open the whole sample (`fullSample`: Stairs B,
// connection csample00b, is in it). Every wait is on a state the page sets: the section's picture
// for the project in the store (safetyDrawn), the blocked set the section holds, the prints' ticks
// drawn for the project's floors. The sweeps visit each in both themes (axe.mjs) at the sweep's
// own 1280 and, with PHONE, at 390 with touch.

// What if with Stairs B ticked: the trial band, the results, the cross on the map.
// At 390 the inspector is a sheet the top bar's toggle opens (as safety-what-if.mjs does).
async function inspectorOpen(page) {
  if (await page.$eval('#inspector', (el) => el.dataset.mode === 'sheet' && el.dataset.open !== 'true').catch(() => false)) {
    await page.tap('#inspector-toggle');
    await page.waitForFunction(() => document.getElementById('inspector').dataset.open === 'true');
  }
}

async function safetyTrial(page) {
  await safetyDrawn(page);
  await inspectorOpen(page);
  await safetyTab('whatif')(page);
  await page.click('.sfy-tick__box[data-kind="stairs"][data-id="csample00b"]');
  await page.waitForFunction(() => document.querySelector('.sfy').dataset.trial === '1' && document.querySelector('.sfy').safety.blocked.connections.includes('csample00b'), { timeout: 20000 });
  await page.waitForFunction(() => Number(document.querySelector('.sfy-whatif [data-list="lost"]')?.dataset.count) > 0, { timeout: 20000 });
}

// Prints: the three cards once their ticks are drawn for every floor.
async function safetyPrints(page) {
  await safetyDrawn(page);
  await inspectorOpen(page);
  await safetyTab('prints')(page);
  await page.waitForFunction(() => {
    const project = globalThis.sv2.store.project;
    return document.querySelectorAll('[data-card="lockdown"] .sfy-tick__box').length === project.building.floors.length && document.querySelector('.sfy-panel[data-panel="prints"] [data-card="pack"] .sfy-tick__box') !== null;
  }, { timeout: 20000 });
}

const SV2_112 = [
  { id: 'safety-what-if', fullSample: true, hash: '#safety', open: safetyTrial }, // Stairs B blocked: the band, the rooms with no way out, the exits before and after
  { id: 'safety-what-if-phone', fullSample: true, hash: '#safety', viewport: PHONE, open: safetyTrial }, // the same at 390 with touch: one column
  { id: 'safety-prints', fullSample: true, hash: '#safety', open: safetyPrints }, // the three cards: posters, lockdown maps, the map pack
  { id: 'safety-prints-phone', fullSample: true, hash: '#safety', viewport: PHONE, open: safetyPrints },
];

// ---- SV2-124: W6's screens (DESIGN 15): the Projects on this device card, the
// merge dialog's two steps, the lab with Other scenarios and Compare with, and
// the building comparison. Each is at 1280 and at 390 with touch; the sweeps
// run each in both themes. Every opener ends by asserting the page does not
// scroll sideways (DESIGN 15.8), so a screen that does fails in both sweeps.
// Every wait is on a state the page sets (a card's data-pending gone and its
// data-projects, a dialog's data-step, the lab's data-compare, the band's
// data-held), never a first paint or a fixed sleep.

async function noSideways(page, what) {
  const over = await page.evaluate(() => {
    const root = document.documentElement;
    // the parts that hold their own width: none may have to scroll inside itself either
    const inner = [];
    for (const selector of ['dialog#merge-import[open]', '.scn-others', '.scn-bld', '#projects .proj__list']) {
      for (const el of document.querySelectorAll(selector)) if (el.scrollWidth > el.clientWidth + 1) inner.push(selector + ' is ' + (el.scrollWidth - el.clientWidth) + ' px wider inside than its box');
    }
    return { page: root.scrollWidth - root.clientWidth, body: document.body.scrollWidth - root.clientWidth, inner };
  });
  if (over.page > 1 || over.body > 1) throw new Error(what + ' scrolls sideways: the page is ' + over.page + ' px and the body ' + over.body + ' px wider than the window');
  if (over.inner.length > 0) throw new Error(what + ' scrolls sideways inside: ' + over.inner.join('; '));
}

// kept projects put on the device beside the open one, as the Projects card lists them
async function shelve(page, labels) {
  await page.waitForFunction(() => document.getElementById('save-indicator').dataset.state === 'saved' && !globalThis.sv2.storage.pending, { timeout: 15000 });
  await page.evaluate((names) => new Promise((resolve, reject) => {
    const open = indexedDB.open('sv2');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const read = db.transaction('project', 'readonly').objectStore('project').get('current');
      read.onsuccess = () => {
        const base = read.result;
        const tx = db.transaction('project', 'readwrite');
        names.forEach((label, i) => {
          const id = 'pscreen00' + i;
          tx.objectStore('project').put({ ...base, project: { ...base.project, id, label }, shelvedAt: '2026-11-12T15:' + String(40 + i).padStart(2, '0') + ':00.000Z', bytes: 2400000 + i * 100000 }, 'shelf:' + id);
        });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    };
  }), labels);
}

const projectsCard = (labels, what) => async (page) => {
  if (labels.length > 0) await shelve(page, labels);
  // the card reads the device when it is drawn: leave the section and come back
  await go(page, '#scenarios');
  await go(page, '#project');
  await page.waitForFunction((wanted) => {
    const el = document.getElementById('projects');
    return el && !el.hasAttribute('data-pending') && el.dataset.projects === String(wanted) && el.dataset.state === 'ready';
  }, { timeout: 20000 }, labels.length + 1);
  await page.evaluate(() => document.getElementById('projects').scrollIntoView({ block: 'start' }));
  await noSideways(page, what);
};

// Import part of a project file: a file of another school (its name and default head count), read
const mergeDialog = (step, what) => async (page) => {
  const text = await page.evaluate(async () => {
    const { writeProjectFile } = await import(new URL('engine/project-file.js', location.href).href);
    const other = JSON.parse(JSON.stringify(globalThis.sv2.store.project));
    other.settings.schoolName = 'Larkspur Middle';
    other.settings.defaultHeadCount = 31;
    return writeProjectFile(other);
  });
  await chooseFile(page, '#project-file input[data-file="part"]', 'larkspur.json', text);
  await page.waitForSelector('dialog#merge-import[open][data-step="1"]', { timeout: 20000 });
  if (step === 2) {
    await page.click('dialog#merge-import[open] input[data-part="settings"]');
    await page.evaluate(() => Array.from(document.querySelectorAll('dialog#merge-import[open] .dialog__buttons button')).find((button) => button.textContent === 'Next').click());
    await page.waitForSelector('dialog#merge-import[open][data-step="2"]', { timeout: 20000 });
  }
  await noSideways(page, what);
};

// the lab with an open scenario and three kept ones (one whose changes no longer all apply), Compare with chosen
const labKept = (compareWith, what) => async (page) => {
  await page.waitForFunction(() => document.querySelector('.scn') && document.querySelector('.scn').dataset.styled === 'true', { timeout: 20000 });
  await page.evaluate(() => {
    const move = (groupId, period, roomId) => ({ kind: 'move', dayTypeId: 'dsample00a', groupId, period, roomId });
    const project = JSON.parse(JSON.stringify(globalThis.sv2.store.project));
    project.scenario = { id: 'eopen00001', name: 'Move 6A to 301', changes: [move('gsample06a', 1, 'rsample301')], compared: null };
    project.scenarios = [
      { id: 'ekeptlib00', name: 'Library lessons', changes: [move('gsample06b', 0, 'rsamplelib'), move('gsample06a', 0, 'rsample201'), move('gsample06c', 1, 'rnowhere00')], compared: null },
      { id: 'ekeptwest0', name: 'Stagger 8th grade', changes: [move('gsample06c', 0, 'rsample102')], compared: null },
      { id: 'ekeptlong0', name: 'A very long scenario name that goes on past forty characters', changes: [move('gsample06b', 1, 'rsample103')], compared: null },
    ];
    globalThis.sv2.store.replace(project);
  });
  const settled = () => page.waitForFunction(() => {
    const el = document.querySelector('.scn');
    if (!el || el.dataset.styled !== 'true' || !el.scenarios || el.scenarios.plan.project !== globalThis.sv2.store.project) return false;
    if (document.querySelector('.scn-compare')?.dataset.settling) return false;
    return el.dataset.compare === 'ready' && !el.scenarios.pending && el.dataset.difference === 'shown';
  }, { timeout: 30000 });
  await go(page, '#scenarios');
  await settled();
  if (compareWith) {
    await page.select('#scenario-compare-with', compareWith);
    await page.waitForFunction((wanted) => document.querySelector('.scn').dataset.compareWith === wanted, { timeout: 10000 }, compareWith);
    await settled();
  }
  await noSideways(page, what);
};

// the two buildings: a file describing the sample school with two more rooms, refused with its way on; then held
const buildingsHeld = (held, what) => async (page) => {
  await page.waitForFunction(() => document.querySelector('.scn') && document.querySelector('.scn').dataset.styled === 'true', { timeout: 20000 });
  const text = await page.evaluate(async () => {
    const { writeProjectFile } = await import(new URL('engine/project-file.js', location.href).href);
    // the school with a wing: a Floor 4 built from Floor 3's drawing, two rooms, stairs up to it
    const other = JSON.parse(JSON.stringify(globalThis.sv2.store.project));
    const three = other.building.floors.find((each) => each.id === 'fsample003');
    const four = JSON.parse(JSON.stringify(three));
    four.id = 'fscrnwing4';
    four.name = 'Floor 4';
    four.level = 4;
    four.image = null;
    const stairs = 5 + 8 * four.width;
    four.cells = four.cells.slice(0, stairs) + 'S' + four.cells.slice(stairs + 1);
    three.cells = three.cells.slice(0, stairs) + 'S' + three.cells.slice(stairs + 1);
    four.corridors = [{ id: 'kscrnwing1', name: 'Wing Corridor', cells: four.cells.split('').map((c, i) => (c === '#' ? i : -1)).filter((i) => i >= 0) }];
    four.spaces = four.spaces.slice(0, 2).map((space, index) => ({ ...space, id: 'rscrnwing' + (index + 1), number: '40' + (index + 1), wing: 'Wing', teacherIds: [], doors: space.doors.slice() }));
    four.exits = [];
    other.building.floors.push(four);
    other.building.connections.push({ id: 'cscrnwing1', label: 'E', a: { floorId: 'fsample003', cell: stairs }, b: { floorId: 'fscrnwing4', cell: stairs }, direction: 'both' });
    return writeProjectFile(other);
  });
  await chooseFile(page, 'input[data-file="compare"]', 'next-year.json', text);
  await page.waitForSelector('.scn-file__result[data-result="refused"]', { timeout: 30000 });
  if (held) {
    await page.click('[data-action="compare-buildings"]');
    await page.waitForSelector('.scn-bld[data-held="true"]:not([data-working="true"])', { timeout: 30000 });
    await page.waitForFunction(() => {
      const el = document.querySelector('.scn');
      if (!el || el.dataset.styled !== 'true' || !el.scenarios) return false;
      if (document.querySelector('.scn-compare')?.dataset.settling) return false;
      if (el.dataset.mode === 'none') return el.dataset.compare === 'none';
      return el.dataset.compare === 'ready' && !el.scenarios.pending;
    }, { timeout: 30000 });
  }
  await noSideways(page, what);
};

const SV2_124 = [
  { id: 'projects-one', hash: '#project', open: projectsCard([], 'Projects on this device with one project') },
  { id: 'projects-one-phone', hash: '#project', viewport: PHONE, open: projectsCard([], 'Projects on this device with one project, at 390') },
  { id: 'projects-three', hash: '#project', open: projectsCard(['Next year', 'Summer plan'], 'Projects on this device with three projects') },
  { id: 'projects-three-phone', hash: '#project', viewport: PHONE, open: projectsCard(['Next year', 'Summer plan'], 'Projects on this device with three projects, at 390') },
  { id: 'merge-step-1', hash: '#project', open: mergeDialog(1, 'the merge dialog, step 1') },
  { id: 'merge-step-1-phone', hash: '#project', viewport: PHONE, open: mergeDialog(1, 'the merge dialog, step 1, at 390') },
  { id: 'merge-step-2', hash: '#project', open: mergeDialog(2, 'the merge dialog, step 2') },
  { id: 'merge-step-2-phone', hash: '#project', viewport: PHONE, open: mergeDialog(2, 'the merge dialog, step 2, at 390') },
  { id: 'scenarios-other', hash: '#scenarios', open: labKept(null, 'the lab with Other scenarios') },
  { id: 'scenarios-other-phone', hash: '#scenarios', viewport: PHONE, open: labKept(null, 'the lab with Other scenarios, at 390') },
  { id: 'scenarios-compare-with', hash: '#scenarios', open: labKept('ekeptwest0', 'the lab compared with a kept scenario') },
  { id: 'scenarios-compare-with-phone', hash: '#scenarios', viewport: PHONE, open: labKept('ekeptwest0', 'the lab compared with a kept scenario, at 390') },
  { id: 'scenarios-buildings-refused', hash: '#scenarios', open: buildingsHeld(false, 'the different-building refusal') },
  { id: 'scenarios-buildings', hash: '#scenarios', open: buildingsHeld(true, 'the building comparison') },
  { id: 'scenarios-buildings-phone', hash: '#scenarios', viewport: PHONE, open: buildingsHeld(true, 'the building comparison, at 390') },
];

// ---- SV2-136: W7's screens (DESIGN 16) and Help's search: the floor menu, the
// Duplicate floor dialog, Auto-number on, a room's Features and the features
// list, a stairwell's Properties and its two dialogs, the building checks with
// a split stairwell, the Day tab's Other word and Name periods, Settings with
// Other word, the Teachers table's Part-time editor, and Help with results and
// with a result opened. Each is at 1280 and at 390 with touch; the sweeps run
// each in both themes, and every opener ends by asserting nothing scrolls
// sideways. Every wait is on a state the page sets (the plan at rest, a
// dialog's open, a control's value, Help's data-mode and data-pending), never
// a first paint or a fixed sleep.

async function fitsInWindow(page, what) {
  const over = await page.evaluate(() => {
    const root = document.documentElement;
    const inner = [];
    for (const selector of ['dialog[open]', '#inspector', '.sch-day', '.sch-teachers', '.help__scroll', '.help__search']) {
      for (const el of document.querySelectorAll(selector)) if (el.getClientRects().length > 0 && el.scrollWidth > el.clientWidth + 1) inner.push(selector + ' is ' + (el.scrollWidth - el.clientWidth) + ' px wider inside than its box');
    }
    return { page: root.scrollWidth - root.clientWidth, body: document.body.scrollWidth - root.clientWidth, inner };
  });
  if (over.page > 1 || over.body > 1) throw new Error(what + ' scrolls sideways: the page is ' + over.page + ' px and the body ' + over.body + ' px wider than the window');
  if (over.inner.length > 0) throw new Error(what + ' scrolls sideways inside: ' + over.inner.join('; '));
}

// the plan on the named floor, at rest
async function planOnFloor(page, name) {
  await planReady(page);
  await page.evaluate((wanted) => Array.from(document.querySelectorAll('.bld-floors__tab')).find((each) => each.textContent.includes(wanted)).click(), name);
  await page.waitForFunction((wanted) => document.querySelector('.bld').editor.floor.name === wanted, {}, name);
  await still(page);
}

// the screen point of a cell of the floor on show, to right-click it
async function pointOfCell(page, cell) {
  return page.evaluate((index) => {
    const editor = document.querySelector('.bld').editor;
    const box = editor.canvas.getBoundingClientRect();
    const place = editor.view.toScreen((index % editor.floor.width) + 0.5, Math.floor(index / editor.floor.width) + 0.5);
    return { x: box.left + place.x, y: box.top + place.y };
  }, cell);
}

async function menuItem(page, label) {
  await page.waitForSelector('.menu[role="menu"]');
  const done = await page.evaluate((wanted) => {
    const item = Array.from(document.querySelectorAll('.menu [role^="menuitem"]')).find((each) => each.textContent.replace('●', '').trim() === wanted);
    if (!item) return false;
    item.click();
    return true;
  }, label);
  if (!done) throw new Error('the menu has no "' + label + '"');
}

// the stairs cell's menu, by the right button, with `label` chosen
async function stairsMenu(page, cell, label) {
  const at = await pointOfCell(page, cell);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await menuItem(page, label);
}

const STAIRS_A = 332;

// a stairwell A through the sample school's three floors, at the cell Stairs A has
async function sampleWell(page) {
  await planReady(page);
  await page.evaluate(async (cell) => {
    const { stairwellThrough } = await import(new URL('engine/stairwells.js', location.href).href);
    globalThis.sv2.store.apply(stairwellThrough, { floorId: 'fsample001', cell, floorIds: ['fsample002', 'fsample003'] });
  }, STAIRS_A);
}

// the stairs' Properties, by the cell's menu (the Select tool does not open Properties for stairs)
async function stairsProperties(page, floor) {
  await planOnFloor(page, floor);
  await stairsMenu(page, STAIRS_A, 'Properties of this cell');
  await page.waitForFunction(() => { const t = document.querySelector('#inspector-properties #inspector-title'); return Boolean(t) && t.textContent !== ''; });
  await inspectorOpen(page);
}

const w7Duplicate = (what) => async (page) => {
  await planOnFloor(page, 'Floor 2');
  await page.click('#floor-actions');
  await page.waitForSelector('.menu[role="menu"]');
  await menuItem(page, 'Duplicate floor…');
  await page.waitForSelector('dialog#duplicate-floor-dialog[open]');
  await page.waitForFunction(() => document.getElementById('duplicate-sentence').textContent !== '' && document.getElementById('duplicate-copied').textContent !== '');
  await fitsInWindow(page, what);
};

const w7FloorMenu = (what) => async (page) => {
  await planOnFloor(page, 'Floor 2');
  await page.click('#floor-actions');
  await page.waitForSelector('.menu[role="menu"]');
  await fitsInWindow(page, what);
};

const w7AutoNumber = (what) => async (page) => {
  await planReady(page);
  await page.click('[data-tool="room"]');
  await page.waitForFunction(() => document.getElementById('auto-number').getClientRects().length > 0, { timeout: 8000 });
  // the device remembers the switch, so an earlier screen may have left it on
  if (!(await page.$eval('#auto-number', (el) => el.checked))) await page.click('#auto-number');
  await page.waitForFunction(() => document.getElementById('auto-number').checked, { timeout: 8000 });
  await page.waitForFunction(() => !document.getElementById('next-number-field').hidden, { timeout: 8000 });
  await page.waitForFunction(() => document.getElementById('next-number').value !== '', { timeout: 8000 });
  await fitsInWindow(page, what);
};

// a room with three features, selected, its Properties showing Features
async function roomWithFeatures(page) {
  await planReady(page);
  await page.evaluate(async () => {
    const { addCommonFeatures, setRoomFeatures } = await import(new URL('engine/w7-actions.js', location.href).href);
    const { store } = globalThis.sv2;
    store.apply(addCommonFeatures, {});
    const room = document.querySelector('.bld').editor.floor.spaces.find((space) => space.kind === 'room');
    const ids = store.project.building.features.slice(0, 3).map((feature) => feature.id);
    store.apply(setRoomFeatures, { roomId: room.id, featureIds: ids });
    document.querySelector('.bld').editor.select([room.id]);
  });
  await page.waitForSelector('#room-features-add');
  await inspectorOpen(page);
  await page.waitForFunction(() => document.querySelectorAll('#room-features-chips button').length === 3 && document.getElementById('room-features-add').getBoundingClientRect().height > 0);
}

const w7Features = (what) => async (page) => {
  await roomWithFeatures(page);
  await fitsInWindow(page, what);
};

const w7FeaturesList = (what) => async (page) => {
  await roomWithFeatures(page);
  await page.click('#inspector-properties [data-key="feature-edit"]');
  await page.waitForSelector('#features-dialog[open]');
  await page.waitForFunction(() => document.querySelectorAll('#features-rows li').length >= 8);
  await fitsInWindow(page, what);
};

const w7StairwellProperties = (what) => async (page) => {
  await sampleWell(page);
  await stairsProperties(page, 'Floor 2');
  await page.waitForSelector('#inspector-properties [data-key="well-split"]');
  await fitsInWindow(page, what);
};

const w7StairwellThrough = (what) => async (page) => {
  await planOnFloor(page, 'Floor 1');
  await stairsMenu(page, STAIRS_A, 'Stairwell through floors…');
  await page.waitForSelector('dialog#stairwell-through-dialog[open]');
  await page.waitForFunction(() => document.querySelectorAll('#stairwell-floors li').length === 3);
  await fitsInWindow(page, what);
};

// Stairs A (Floors 1 and 2) and a plain flight from Floor 2 to Floor 3 at the same cell
async function chainOfFlights(page) {
  await planReady(page);
  await page.evaluate(async (cell) => {
    const actions = await import(new URL('engine/actions.js', location.href).href);
    const { store } = globalThis.sv2;
    store.apply(actions.placeStairs, { floorId: 'fsample003', cells: [cell] });
    store.apply(actions.connectStairs, { a: { floorId: 'fsample002', cell }, b: { floorId: 'fsample003', cell } });
  }, STAIRS_A);
}

const w7MakeStairwell = (what) => async (page) => {
  await chainOfFlights(page);
  await stairsProperties(page, 'Floor 2');
  await page.click('#inspector-properties [data-key="well-make"]');
  await page.waitForSelector('dialog#stairwell-make-dialog[open]');
  await page.waitForFunction(() => document.getElementById('stairwell-sentence').textContent !== '');
  await fitsInWindow(page, what);
};

// Stairwell A in two parts, Floors 1 to 2 and Floors 3 to 4 (a Floor 4 added), as a file edited elsewhere could hold it
const w7SplitStairwell = (what) => async (page) => {
  await planReady(page);
  await page.evaluate(async (cell) => {
    const actions = await import(new URL('engine/actions.js', location.href).href);
    const { store } = globalThis.sv2;
    store.apply(actions.addFloor, {});
    const floors = store.project.building.floors;
    const [three, four] = [floors[2], floors[3]];
    store.apply(actions.paintCorridor, { floorId: four.id, from: 5 + 10 * 40, to: 12 + 10 * 40 });
    for (const floor of [three, four]) store.apply(actions.placeStairs, { floorId: floor.id, cells: [cell] });
    store.apply(actions.connectStairs, { a: { floorId: three.id, cell }, b: { floorId: four.id, cell } });
    const project = JSON.parse(JSON.stringify(store.project));
    const made = project.building.connections[project.building.connections.length - 1];
    for (const connection of project.building.connections) if (connection.id === 'csample00a' || connection.id === made.id) connection.well = 'A';
    store.replace(project);
  }, STAIRS_A);
  await inspectorOpen(page);
  await page.click('#inspector [data-tab="checks"]');
  await page.waitForSelector('#inspector-checks');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#inspector-checks button')).some((button) => button.textContent === 'Join the parts'));
  await fitsInWindow(page, what);
};

// SV2-136b: the building checks with the sample's dead ends (a warning, on
// Floor 2, and notes), the warning's Show me pressed, so its run is marked on the plan
const w7DeadEnd = (what) => async (page) => {
  await planReady(page);
  await inspectorOpen(page);
  await page.click('#inspector [data-tab="checks"]');
  await page.waitForSelector('#building-findings li[data-kind="dead-end"].bi-finding--warning [data-action="show"]');
  await page.waitForFunction(() => document.querySelectorAll('#building-findings li[data-kind="dead-end"].bi-finding--note').length > 0);
  await page.click('#building-findings li[data-kind="dead-end"].bi-finding--warning [data-action="show"]');
  await page.waitForFunction(() => { const marked = document.querySelector('.bld').editor.finder.marked; return Boolean(marked && marked.cells && marked.cells.length > 0); });
  await inspectorOpen(page);
  await page.waitForSelector('#building-findings li[data-kind="dead-end"]');
  await fitsInWindow(page, what);
};

const w7DayOtherWord = (what) => async (page) => {
  await scheduleDrawn(page);
  await page.evaluate(() => {
    const radio = document.querySelector('.sch input[type="radio"][value="other"]');
    radio.click();
  });
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.sch input[type="text"]')).some((input) => /^word$/i.test(input.labels?.[0]?.textContent.trim() || '')));
  await scheduleDrawn(page);
  await fitsInWindow(page, what);
};

const w7DayNames = (what) => async (page) => {
  await scheduleDrawn(page);
  await page.evaluate(async () => {
    const { setPeriodName } = await import(new URL('engine/w7-actions.js', location.href).href);
    globalThis.sv2.store.apply(setPeriodName, { period: 3, name: 'Lunch' });
    globalThis.sv2.store.apply(setPeriodName, { period: 6, name: 'Advisory' });
  });
  await scheduleDrawn(page);
  await page.click('[data-key="names:toggle"]');
  await page.waitForFunction(() => document.querySelector('[data-key="names:toggle"]').getAttribute('aria-expanded') === 'true');
  await scheduleDrawn(page);
  await fitsInWindow(page, what);
};

const w7SettingsOtherWord = (what) => async (page) => {
  await page.evaluate(() => {
    const radio = Array.from(document.querySelectorAll('#settings input[type="radio"]')).find((input) => input.value === 'other');
    radio.click();
  });
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#settings input[type="text"]')).some((input) => /word/i.test(input.labels?.[0]?.textContent || '')));
  await fitsInWindow(page, what);
};

const w7PartTime = (what) => async (page) => {
  await scheduleDrawn(page);
  await page.evaluate(async () => {
    const { setTeacherAway } = await import(new URL('engine/w7-actions.js', location.href).href);
    globalThis.sv2.store.apply(setTeacherAway, { teacherId: 'tsample001', away: [{ weekdays: [4] }, { dayTypeIds: ['dsample00b'], periods: [6, 7] }] });
  });
  await scheduleDrawn(page);
  await page.click('[data-key="teacher:tsample001:part:button"]');
  await page.waitForSelector('[data-part-editor="tsample001"]');
  await scheduleDrawn(page);
  await fitsInWindow(page, what);
};

// Help with the field typed in: the results, or the part a result opened
const w7Help = (query, opened, what) => async (page) => {
  await press('?')(page);
  await page.waitForSelector('#help-dialog[open][data-styled="true"]');
  await page.focus('#help-dialog .help__field');
  await page.keyboard.type(query);
  await page.waitForFunction(() => { const d = document.getElementById('help-dialog'); return d.dataset.mode === 'results' && !d.dataset.pending; });
  if (opened) {
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('help-dialog').dataset.mode === 'opened' && document.querySelector('#help-dialog [data-landed]') !== null);
  }
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  await fitsInWindow(page, what);
};

const SV2_136 = [
  { id: 'w7-floor-menu', hash: '#building', open: w7FloorMenu('the floor menu') },
  { id: 'w7-floor-menu-phone', hash: '#building', viewport: PHONE, open: w7FloorMenu('the floor menu, at 390') },
  { id: 'w7-duplicate-floor', hash: '#building', open: w7Duplicate('the Duplicate floor dialog') },
  { id: 'w7-duplicate-floor-phone', hash: '#building', viewport: PHONE, open: w7Duplicate('the Duplicate floor dialog, at 390') },
  { id: 'w7-auto-number', hash: '#building', open: w7AutoNumber('Auto-number on') },
  { id: 'w7-auto-number-phone', hash: '#building', viewport: PHONE, open: w7AutoNumber('Auto-number on, at 390') },
  { id: 'w7-room-features', hash: '#building', open: w7Features('a room\'s Features') },
  { id: 'w7-room-features-phone', hash: '#building', viewport: PHONE, open: w7Features('a room\'s Features, at 390') },
  { id: 'w7-features-list', hash: '#building', open: w7FeaturesList('the features list dialog') },
  { id: 'w7-features-list-phone', hash: '#building', viewport: PHONE, open: w7FeaturesList('the features list dialog, at 390') },
  { id: 'w7-stairwell-properties', hash: '#building', open: w7StairwellProperties('a stairwell\'s Properties') },
  { id: 'w7-stairwell-properties-phone', hash: '#building', viewport: PHONE, open: w7StairwellProperties('a stairwell\'s Properties, at 390') },
  { id: 'w7-stairwell-through', hash: '#building', open: w7StairwellThrough('the Stairwell through floors dialog') },
  { id: 'w7-stairwell-through-phone', hash: '#building', viewport: PHONE, open: w7StairwellThrough('the Stairwell through floors dialog, at 390') },
  { id: 'w7-make-stairwell', hash: '#building', open: w7MakeStairwell('the Make one stairwell dialog') },
  { id: 'w7-make-stairwell-phone', hash: '#building', viewport: PHONE, open: w7MakeStairwell('the Make one stairwell dialog, at 390') },
  { id: 'w7-split-stairwell', hash: '#building', open: w7SplitStairwell('the checks with a split stairwell') },
  { id: 'w7-split-stairwell-phone', hash: '#building', viewport: PHONE, open: w7SplitStairwell('the checks with a split stairwell, at 390') },
  { id: 'w7-dead-end', hash: '#building', open: w7DeadEnd('the checks with dead ends, one shown') }, // SV2-136b
  { id: 'w7-dead-end-phone', hash: '#building', viewport: PHONE, open: w7DeadEnd('the checks with dead ends, one shown, at 390') }, // SV2-136b
  { id: 'w7-day-other-word', hash: '#schedule/day', open: w7DayOtherWord('the Day tab with Other word') },
  { id: 'w7-day-other-word-phone', hash: '#schedule/day', viewport: PHONE, open: w7DayOtherWord('the Day tab with Other word, at 390') },
  { id: 'w7-day-names', hash: '#schedule/day', open: w7DayNames('the Day tab with Name periods open') },
  { id: 'w7-day-names-phone', hash: '#schedule/day', viewport: PHONE, open: w7DayNames('the Day tab with Name periods open, at 390') },
  { id: 'w7-settings-other-word', hash: '#project', open: w7SettingsOtherWord('Settings with Other word') },
  { id: 'w7-settings-other-word-phone', hash: '#project', viewport: PHONE, open: w7SettingsOtherWord('Settings with Other word, at 390') },
  { id: 'w7-part-time', hash: '#schedule/teachers', open: w7PartTime('the Part-time editor') },
  { id: 'w7-part-time-phone', hash: '#schedule/teachers', viewport: PHONE, open: w7PartTime('the Part-time editor, at 390') },
  { id: 'w7-help-results', hash: '#building', open: w7Help('stairs', false, 'Help with results') },
  { id: 'w7-help-results-phone', hash: '#building', viewport: PHONE, open: w7Help('stairs', false, 'Help with results, at 390') },
  { id: 'w7-help-opened', hash: '#building', open: w7Help('dead end', true, 'Help with a result opened') },
  { id: 'w7-help-opened-phone', hash: '#building', viewport: PHONE, open: w7Help('dead end', true, 'Help with a result opened, at 390') },
  { id: 'w7-help-none-sideways', hash: '#building', viewport: { width: 844, height: 390, mobile: true }, open: w7Help('qqqzz', false, 'Help with no results, on its side') },
];

// SV2-156: W8's states, each at 1280 and at 390 with touch: Movement's teacher
// mode, Going to and Rooms of subject, Routes (the answer, the wait, the
// failure, the usual route beside the other way, the phone's link), the grid's
// Teachers and Rooms rows with edits waiting, and Help's W8 words. Every wait
// is on a state the page sets: the view's own answer for the store's project,
// the section's data-crowd, the grid's data-staged; never a first paint.
const W8_DAY_A = 'dsample00a';

// The school the screen is about, put in the store: the sample with every
// second teacher given a second room (teachers who walk), the same with no bell
// times and 30 s of passing time (a walk that does not fit), the sample with
// Room 303 emptied, or the two-halls building (jams a crowd-aware route eases).
async function w8School(page, kind) {
  if (kind === 'halls') await loadModule(page, 'halls', 'test/fixtures/buildings/two-halls.mjs');
  await page.evaluate(async (which) => {
    const { store } = globalThis.sv2;
    const next = which === 'halls' ? globalThis.sv2modules.halls.twoHalls() : JSON.parse(JSON.stringify(store.project));
    if (which === 'walkers' || which === 'late') {
      const rooms = next.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room'));
      next.teachers.forEach((teacher, i) => {
        if (i % 2) return;
        const other = rooms[(i * 7 + 3) % rooms.length];
        if (!other || teacher.roomIds.includes(other.id)) return;
        teacher.roomIds.push(other.id);
        other.teacherIds = [...(other.teacherIds || []), teacher.id];
      });
    }
    if (which === 'late') {
      for (const dayType of next.dayTypes) if (dayType.own) dayType.bells = dayType.bells.map(() => ({ start: '', end: '' }));
      next.settings.defaultPassingSeconds = 30;
    }
    if (which === 'emptied') {
      for (const group of next.groups) {
        for (const day of Object.keys(group.days)) group.days[day] = group.days[day].map((slot) => (slot.room === 'rsample303' ? { ...slot, room: 'rsample302' } : slot));
      }
    }
    // the theme stays the one the project has (a sweep may have chosen it)
    next.settings.theme = store.project.settings.theme;
    store.replace(next);
    await store.derived.results().catch(() => null);
  }, kind);
  await movementDrawn(page);
}

const w8LineSays = (pattern) => (page) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#movement-line .mov-line__words')?.textContent || ''), { timeout: 30000 }, pattern.source);

// Movement, on a school, with a choice made and the first line saying what the choice draws.
const w8Movement = (kind, patch, says) => async (page) => {
  if (kind) await w8School(page, kind);
  else await movementDrawn(page);
  await page.evaluate((next) => document.querySelector('.mov').movement.change(next), patch);
  await movementDrawn(page);
  if (says) await w8LineSays(says)(page);
};

const w8Tab = (tab, wait) => async (page) => {
  await page.evaluate((id) => document.querySelector('#inspector [role="tab"][data-tab="' + id + '"]').click(), tab);
  await page.waitForSelector(wait, { timeout: 30000 });
};

const w8Crowd = (state) => async (page) => {
  await page.waitForFunction((wanted) => document.querySelector('.mov')?.dataset.crowd === wanted, { timeout: 30000 }, state);
  await movementDrawn(page);
};

// The lane held, so the working band is there to read and is never raced.
const w8Holding = (kind) => async (page) => {
  await w8School(page, kind);
  await page.evaluate(() => {
    const derived = globalThis.sv2.store.derived;
    const kept = { real: derived.crowd, release: null };
    globalThis.__crowd = kept;
    derived.crowd = (options) => new Promise((resolve) => {
      kept.release = () => kept.real.call(derived, options).then(resolve);
    });
    document.querySelector('.mov').movement.change({ routes: 'crowd' });
  });
  await w8Crowd('working')(page);
};

const w8Failing = (kind) => async (page) => {
  await w8School(page, kind);
  await page.evaluate(() => {
    const derived = globalThis.sv2.store.derived;
    derived.crowd = () => Promise.resolve({ failed: 'The crowd lane did not answer.' });
    document.querySelector('.mov').movement.change({ routes: 'crowd' });
  });
  await w8Crowd('failed')(page);
};

// A teacher's own walk: the first one the trail has, chosen as the one transition.
const w8OneWalk = async (page) => {
  await w8School(page, 'walkers');
  await page.evaluate(() => document.querySelector('.mov').movement.change({ who: 'teacher', teacherId: 'tsample001' }));
  await movementDrawn(page);
  await page.waitForFunction(() => document.querySelector('.mov').movement.picture?.trail?.walks?.length > 0, { timeout: 30000 });
  await page.evaluate(() => document.querySelector('.mov').movement.change({ transition: document.querySelector('.mov').movement.picture.trail.walks[0].period }));
  await movementDrawn(page);
  await w8LineSays(/walk/)(page);
};

// The other way drawn faint and dashed beside a group's new one: the first row of the legend that has the button.
const w8SeeUsual = async (page) => {
  await w8School(page, 'halls');
  await page.evaluate(() => document.querySelector('.mov').movement.change({ routes: 'crowd' }));
  await w8Crowd('ready')(page);
  await w8Tab('summary', '#inspector [data-action="show-usual"]')(page);
  await page.evaluate(() => document.querySelector('#inspector [data-action="show-usual"]').click());
  await page.waitForSelector('#inspector [data-action="show-usual"][aria-pressed="true"]', { timeout: 30000 });
};

// A paste where the focus is, as a spreadsheet's does; the beforeunload question is answered for the next page load.
async function w8Paste(page, key, text, refusal) {
  if (!page.sv2LeavesStagedEdits) {
    page.sv2LeavesStagedEdits = true;
    page.on('dialog', (dialog) => {
      if (dialog.type() === 'beforeunload') dialog.accept();
    });
  }
  await page.focus('[data-key="grid:' + key + '"]');
  await page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
  // what the paste came to: the bar of what waits, or (a paste refused whole) the line that says why
  await page.waitForFunction((refused) => (refused ? /in two rooms/.test(document.querySelector('.grd-status')?.textContent || '') : Boolean(document.querySelector('.grd-bar'))), { timeout: 30000 }, refusal === true);
  await scheduleDrawn(page);
}

const w8Grid = (rows, key, text, refusal) => async (page) => {
  await gridRows(rows)(page);
  await page.waitForFunction(() => Boolean(document.querySelector('.grd-sheet:not([hidden]) .grd-cell')), { timeout: 30000 });
  await w8Paste(page, key, text, refusal);
};

// Help on the Movement part, and its search for the W8 words.
const w8Help = (query) => async (page) => {
  await press('?')(page);
  await page.waitForSelector('#help-dialog[open][data-styled="true"]', { timeout: 30000 });
  if (!query) return;
  await page.focus('#help-dialog .help__field');
  await page.keyboard.type(query);
  await page.waitForFunction(() => document.getElementById('help-dialog').dataset.mode === 'results' && !document.getElementById('help-dialog').dataset.pending, { timeout: 30000 });
};

// the same screen at 390 by 844 with touch, beside the one at the sweep's size
const w8Both = (id, hash, open) => [{ id, hash, open }, { id: id + '-phone', hash, viewport: PHONE, open }];

const SV2_156 = [
  ...w8Both('w8-teacher-day', '#movement', w8Movement('walkers', { who: 'teacher', teacherId: 'tsample001' }, /day on/)),
  ...w8Both('w8-teacher-one-walk', '#movement', w8OneWalk),
  ...w8Both('w8-teacher-nothing-to-walk', '#movement', w8Movement(null, { who: 'teacher', teacherId: 'tsample001' }, /nothing to walk/)),
  ...w8Both('w8-teacher-travel-time', '#movement', async (page) => {
    await w8Movement('late', { who: 'teacher', teacherId: 'tsample001' }, /does not fit/)(page);
    await w8Tab('tables', '#inspector [role="tabpanel"]:not([hidden]) table tbody tr')(page);
  }),
  ...w8Both('w8-teacher-playback', '#movement', async (page) => {
    await w8Movement('walkers', { who: 'teacher', teacherId: 'tsample001' }, /day on/)(page);
    await page.waitForFunction(() => /Playback is for groups/.test(document.querySelector('[data-bar="playback"]')?.textContent || ''), { timeout: 30000 });
  }),
  ...w8Both('w8-going-to', '#movement', w8Movement(null, { toRoomId: 'rsample204' }, /Showing walks into/)),
  ...w8Both('w8-rooms-of-subject', '#movement', async (page) => {
    await movementDrawn(page);
    await page.evaluate(() => document.querySelector('.mov').movement.change({ subjectId: globalThis.sv2.store.project.subjects[0].id }));
    await movementDrawn(page);
    await w8LineSays(/Showing walks into/)(page);
  }),
  ...w8Both('w8-filter-empty', '#movement', w8Movement('emptied', { toRoomId: 'rsample303' }, /has no class|Nobody walks|No walk goes into/)),
  ...w8Both('w8-crowd-nothing-found', '#movement', w8Movement(null, { routes: 'crowd' }, /no group finds a quicker way round/)),
  ...w8Both('w8-crowd-another-way', '#movement', async (page) => {
    await w8Movement('halls', { routes: 'crowd' }, /take another way/)(page);
    await w8Crowd('ready')(page);
  }),
  ...w8Both('w8-crowd-usual-beside', '#movement', w8SeeUsual),
  ...w8Both('w8-crowd-working', '#movement', w8Holding('halls')),
  ...w8Both('w8-crowd-failed', '#movement', w8Failing('halls')),
  ...w8Both('w8-crowd-travel-time', '#movement', async (page) => {
    await w8Movement('halls', { routes: 'crowd' }, /take another way/)(page);
    await w8Tab('tables', '#inspector [role="tabpanel"]:not([hidden]) table tbody tr')(page);
  }),
  // where the controls fold, the first line ends with a link that chooses Crowd-aware
  { id: 'w8-crowd-try-link-phone', hash: '#movement', viewport: PHONE, open: async (page) => {
    await w8School(page, 'halls');
    await page.waitForFunction(() => {
      const link = document.querySelector('.mov [data-action="try-crowd"]');
      return Boolean(link) && link.getClientRects().length > 0;
    }, { timeout: 30000 });
  } },
  ...w8Both('w8-grid-teachers-edit', '#schedule/grid', w8Grid('teachers', 'tsample011:' + W8_DAY_A + ':0', '6A')),
  ...w8Both('w8-grid-rooms-edit', '#schedule/grid', w8Grid('rooms', 'rsample101:' + W8_DAY_A + ':3', '7A\t7B')),
  ...w8Both('w8-grid-rooms-refused', '#schedule/grid', w8Grid('rooms', 'rsample101:' + W8_DAY_A + ':0', '6A\n6A', true)),
  ...w8Both('w8-help-movement', '#movement', w8Help(null)),
  ...w8Both('w8-help-crowd-aware', '#movement', w8Help('crowd-aware')),
  ...w8Both('w8-help-going-to', '#movement', w8Help('going to')),
];

// SV2-156b: the states of W8 that SV2-156 left out (SV2-153, 154, 155 and their fixes), each at 1280 and
// at 390 with touch unless it is a phone's or a width's own. Every wait is on a state the page sets.
const w8bUnfold = async (page) => {
  if (await page.$('.mov-top[data-folded="true"]')) {
    await page.click('.mov-top [data-action="change"]');
    await page.waitForSelector('.mov-top[data-folded="false"]', { timeout: 30000 });
    // the choice is this screen's alone: the screens after it open as a new device does
    await page.evaluate(() => {
      const device = JSON.parse(localStorage.getItem('sv2:device') || '{}');
      delete device.movement;
      localStorage.setItem('sv2:device', JSON.stringify(device));
    });
  }
};

// a picker's list open: its field pressed, the list drawn
const w8bPicker = (control) => async (page) => {
  await w8bUnfold(page);
  await page.click('[data-control="' + control + '"]');
  await page.waitForSelector('[data-control="' + control + '"][aria-expanded="true"]', { timeout: 30000 });
  await page.waitForSelector('.mov-ctl .picker__list:not([hidden]) li', { timeout: 30000 });
};

// the sample, with one group in Room 301 all day and nobody else ever there: a room with a class that nobody walks into
async function w8bStays(page) {
  await page.evaluate(async () => {
    const { store } = globalThis.sv2;
    const next = JSON.parse(JSON.stringify(store.project));
    const room = 'rsample301';
    next.groups.forEach((group, index) => {
      for (const day of Object.keys(group.days)) {
        group.days[day] = group.days[day].map((slot) => (index === 0 ? { ...slot, room } : slot.room === room ? { ...slot, room: 'rsample302' } : slot));
      }
    });
    next.settings.theme = store.project.settings.theme;
    store.replace(next);
    await store.derived.results().catch(() => null);
  });
  await movementDrawn(page);
}

// a tap on a room of the map, as a finger does it, and the card it brings
async function w8bTapRoom(page, number) {
  await movementDrawn(page);
  const room = await page.evaluate((wanted) => {
    const movement = document.querySelector('.mov').movement;
    const found = movement.state.project.building.floors.flatMap((floor) => floor.spaces.filter((space) => space.kind === 'room').map((space) => ({ floor, space }))).find((each) => each.space.number === wanted);
    movement.canvas.scrollIntoView({ block: 'center' });
    movement.fit();
    movement.env.show(found.floor.id, found.space.cells);
    return { floorId: found.floor.id, cell: found.space.cells[Math.floor(found.space.cells.length / 2)] };
  }, number);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const at = await page.evaluate((where) => {
    const movement = document.querySelector('.mov').movement;
    const box = movement.canvas.getBoundingClientRect();
    const place = movement.cellAt(where.floorId, where.cell);
    return { x: box.left + place.x, y: box.top + place.y };
  }, room);
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForSelector('.mov-card:not([hidden]) [data-action="show-into"]:not([hidden])', { timeout: 30000 });
}

// the two-halls building with Crowd-aware chosen and answered (the lane's answer as it is)
async function w8bCrowd(page, patch) {
  await w8School(page, 'halls');
  await page.evaluate((next) => document.querySelector('.mov').movement.change({ routes: 'crowd', ...next }), patch || {});
  await w8Crowd('ready')(page);
}

// the same, with the lane's answer made to leave one more group late than the usual routes do, so the first line says "groups late 0 → 1"
// (it stubs derived.crowd, so the answer it shows is made up to leave one more group late: no other screen's)
async function w8bLateRising(page) {
  await w8School(page, 'halls');
  await page.evaluate(() => {
    const derived = globalThis.sv2.store.derived;
    const real = derived.crowd;
    derived.crowd = (options) => real.call(derived, options).then((answer) => {
      const run = answer && answer.run;
      if (!run || !run.walks || !Array.isArray(run.walks.groups) || !Array.isArray(run.changed) || run.changed.length === 0) return answer;
      const late = run.changed[0].groupId;
      return { ...answer, run: { ...run, walks: { ...run.walks, groups: run.walks.groups.map((walk) => (walk.groupId === late ? { ...walk, late: true } : walk)) } } };
    });
    document.querySelector('.mov').movement.change({ routes: 'crowd' });
  });
  await w8Crowd('ready')(page);
  await page.waitForFunction(() => {
    const found = /groups late (\d+) → (\d+)/.exec(document.querySelector('#movement-line .mov-line__words')?.textContent || '');
    return found !== null && Number(found[2]) > Number(found[1]);
  }, { timeout: 30000 });
}

// the busiest cell's card, brought up by the keyboard cursor as a person would
async function w8bCard(page) {
  await movementDrawn(page);
  const steps = await page.evaluate(() => {
    const movement = document.querySelector('.mov').movement;
    const busiest = movement.picture.busiest;
    const slot = movement.world.slots.find((each) => each.floor.id === busiest.floorId);
    return { right: slot.x + (busiest.cell % slot.floor.width) - slot.box.x, down: slot.y + Math.floor(busiest.cell / slot.floor.width) - slot.box.y };
  });
  await page.focus('#movement-plan');
  for (let i = 0; i < steps.down; i += 1) await page.keyboard.press('ArrowDown');
  for (let i = 0; i < steps.right; i += 1) await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.mov-card:not([hidden])', { timeout: 30000 });
}

// the Grid, on its rows, with a change made to the project the way a person's edit elsewhere would
async function w8bGridChange(page, name, payload) {
  await loadModule(page, 'actions', 'engine/actions.js');
  await page.evaluate((action, given) => globalThis.sv2.store.apply(globalThis.sv2modules.actions[action], given), name, payload);
  await scheduleDrawn(page);
}

// The Grid's rows chosen and a slot's field opened by typing: the focus on the slot, the words typed
const w8bGridType = (rows, key, words, wait) => async (page) => {
  await gridRows(rows)(page);
  await page.waitForFunction(() => Boolean(document.querySelector('.grd-sheet:not([hidden]) .grd-cell')), { timeout: 30000 });
  await page.focus('[data-key="grid:' + key + '"]');
  await page.keyboard.type(words);
  await page.waitForSelector('.grd-input', { timeout: 30000 });
  if (wait) await page.waitForFunction(wait, { timeout: 30000 });
};

// what the Grid's line under the table says, once it says it
const w8bStatus = (pattern) => (page) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector('.grd-status')?.textContent || ''), { timeout: 30000 }, pattern.source);

// the beforeunload question of a page holding staged edits is answered for the sweep's next load
function w8bLeaves(page) {
  if (page.sv2LeavesStagedEdits) return;
  page.sv2LeavesStagedEdits = true;
  page.on('dialog', (dialog) => {
    if (dialog.type() === 'beforeunload') dialog.accept();
  });
}

const SV2_156B = [
  ...w8Both('w8b-teacher-picker', '#movement', async (page) => {
    await movementDrawn(page);
    await page.evaluate(() => document.querySelector('.mov').movement.change({ who: 'teacher' }));
    await movementDrawn(page);
    await w8bPicker('teacher')(page);
  }),
  ...w8Both('w8b-going-to-picker', '#movement', async (page) => {
    await movementDrawn(page);
    await w8bPicker('going-to')(page);
  }),
  { id: 'w8b-room-card-phone', hash: '#movement', viewport: PHONE, open: (page) => w8bTapRoom(page, '204') },
  ...w8Both('w8b-hotspots-filtered', '#movement', async (page) => {
    await w8Movement(null, { toRoomId: 'rsample204' }, /Showing walks into/)(page);
    await w8Tab('hotspots', '#inspector [data-panel="hotspots"]')(page);
  }),
  ...w8Both('w8b-hotspots-teacher', '#movement', async (page) => {
    await w8Movement('walkers', { who: 'teacher', teacherId: 'tsample001' }, /day on/)(page);
    await w8Tab('hotspots', '#inspector [data-panel="hotspots"]')(page);
  }),
  ...w8Both('w8b-filter-nobody-walks', '#movement', async (page) => {
    await w8bStays(page);
    await page.evaluate(() => document.querySelector('.mov').movement.change({ toRoomId: 'rsample301' }));
    await movementDrawn(page);
    await w8LineSays(/Nobody walks into/)(page);
  }),
  ...w8Both('w8b-crowd-late-rising', '#movement', w8bLateRising),
  ...w8Both('w8b-crowd-hotspots', '#movement', async (page) => {
    await w8bCrowd(page);
    // the crowd marker: the what-if line the panel shows only with crowd-aware routes, over a table that has its rows
    await w8Tab('hotspots', '#inspector [data-panel="hotspots"] [data-hotspots="what-if"]:not([hidden])')(page);
    await page.waitForSelector('#inspector [data-panel="hotspots"] table tbody tr', { timeout: 30000 });
  }),
  ...w8Both('w8b-crowd-cell-card', '#movement', async (page) => {
    await w8bCrowd(page);
    await w8bCard(page);
  }),
  ...w8Both('w8b-crowd-playback', '#movement', async (page) => {
    await w8bCrowd(page, { transition: 0 });
    await page.$eval('[data-bar="playback"] [data-control="scrubber"]', (el) => {
      el.value = String(Math.min(60, Number(el.max)));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => document.querySelector('[data-bar="playback"]').dataset.started === 'true', { timeout: 30000 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }),
  ...w8Both('w8b-crowd-summary', '#movement', async (page) => {
    await w8bCrowd(page);
    await w8Tab('summary', '#inspector [data-panel="summary"]')(page);
    // the real crowd state: the "Cannot make…" figure drawn for the crowd-aware answer, saying it is a what-if
    await page.waitForFunction(() => {
      const figure = document.querySelector('#inspector [data-panel="summary"] [data-figure="late"]');
      return Boolean(figure) && /^Cannot make a transition in time/.test(figure.textContent) && /On crowd-aware routes \(a what-if\)/.test(figure.textContent);
    }, { timeout: 30000 });
  }),
  // the Routes control and its note, with Change open, at 390
  { id: 'w8b-routes-controls-phone', hash: '#movement', viewport: PHONE, open: async (page) => {
    await w8School(page, 'halls');
    await w8bUnfold(page);
    await page.$eval('.mov-ctl--routes', (el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForFunction(() => { const box = document.querySelector('.mov-ctl--routes'); return Boolean(box) && !box.hidden; }, { timeout: 30000 });
  } },
  // the Try link at 768: folded by itself under 900 px, so the first line ends with it
  { id: 'w8b-crowd-try-link-768', hash: '#movement', viewport: { width: 768, height: 1024, mobile: false }, open: async (page) => {
    await w8School(page, 'halls');
    await page.waitForFunction(() => {
      const link = document.querySelector('.mov [data-action="try-crowd"]');
      return Boolean(link) && link.getClientRects().length > 0;
    }, { timeout: 30000 });
  } },
  // SV2-155 and its fixes: the Grid's Teachers and Rooms rows
  ...w8Both('w8b-grid-refusal-inline', '#schedule/grid', async (page) => {
    await w8bGridType('rooms', 'rsample101:' + W8_DAY_A + ':1', '7-9')(page);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-sheet:not([hidden]) .grd-refusal:not([hidden])', { timeout: 30000 });
    await page.waitForSelector('.grd-input', { timeout: 30000 });
  }),
  ...w8Both('w8b-grid-picker-now-in', '#schedule/grid', async (page) => {
    await w8bGridType('rooms', 'rsample101:' + W8_DAY_A + ':1', '7')(page);
    await page.waitForFunction(() => /now in/.test(document.querySelector('.grd-list:not([hidden])')?.textContent || ''), { timeout: 30000 });
  }),
  ...w8Both('w8b-grid-teacher-in-field', '#schedule/grid', async (page) => {
    await gridRows('teachers')(page);
    await w8bGridChange(page, 'setRoomTeachers', { roomId: 'rsample201', teacherIds: ['tsample005', 'tsample008'] });
    await page.focus('[data-key="grid:tsample008:' + W8_DAY_A + ':1"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.grd-in', { timeout: 30000 });
  }),
  ...w8Both('w8b-grid-followers-greyed', '#schedule/grid', async (page) => {
    await gridRows('teachers')(page);
    await w8bGridChange(page, 'setDayTypeKind', { dayTypeId: 'dsample00b', own: false, sameAs: W8_DAY_A });
    await page.waitForSelector('.grd-sheet:not([hidden]) .grd-head--day.is-follower', { timeout: 30000 });
  }),
  ...w8Both('w8b-grid-draft-refused', '#schedule/grid', async (page) => {
    w8bLeaves(page);
    await gridDrawn(page);
    await page.waitForFunction(() => Boolean(document.querySelector('.grd-sheet:not([hidden]) .grd-cell')), { timeout: 30000 });
    // 6A is to be called Zed in the draft; then 6B is called Zed in the schedule, and the draft cannot be applied
    await page.focus('[data-key="grid:gsample06a:name"]');
    await page.keyboard.type('Zed');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.sch')?.dataset.pending !== 'true' && document.querySelector('.grd')?.dataset.staged === 'true', { timeout: 30000 });
    await w8bGridChange(page, 'editGroup', { id: 'gsample06b', name: 'Zed' });
    await gridRows('rooms')(page);
    await page.waitForFunction(() => /changes that cannot be applied as they stand/.test(document.querySelector('.grd-bar__text')?.textContent || ''), { timeout: 30000 });
  }),
  ...w8Both('w8b-grid-fill-down-line', '#schedule/grid', async (page) => {
    await gridRows('teachers')(page);
    await page.waitForFunction(() => Boolean(document.querySelector('.grd-sheet:not([hidden]) .grd-cell--slot, .grd-sheet:not([hidden]) .grd-cell--across')), { timeout: 30000 });
    await page.focus('[data-key="grid:tsample001:' + W8_DAY_A + ':1"]');
    await page.keyboard.down('Control');
    await page.keyboard.press('d');
    await page.keyboard.up('Control');
    await w8bStatus(/^Fill down is for Groups rows\./)(page);
  }),
  ...w8Both('w8b-grid-dropped-teacher', '#schedule/grid', async (page) => {
    w8bLeaves(page);
    await gridRows('rooms')(page);
    // 6A's first period names a teacher who is not based in Room 101, so moving 6A there takes that teacher off it
    await page.evaluate(() => {
      const { store } = globalThis.sv2;
      const next = JSON.parse(JSON.stringify(store.project));
      next.groups.find((group) => group.id === 'gsample06a').days.dsample00a[0].teacherIds = ['tsample005'];
      next.settings.theme = store.project.settings.theme;
      store.replace(next);
    });
    await scheduleDrawn(page);
    await w8bGridType('rooms', 'rsample101:' + W8_DAY_A + ':0', '6A')(page);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.grd')?.dataset.staged === 'true' && document.querySelector('.sch')?.dataset.pending !== 'true', { timeout: 30000 });
    await w8bStatus(/no longer named on/)(page);
  }),
  ...w8Both('w8b-grid-follower-left', '#schedule/grid', async (page) => {
    w8bLeaves(page);
    await gridRows('rooms')(page);
    await w8bGridChange(page, 'setDayTypeKind', { dayTypeId: 'dsample00b', own: false, sameAs: W8_DAY_A });
    await page.waitForSelector('.grd-sheet:not([hidden]) .grd-head--day.is-follower', { timeout: 30000 });
    await page.focus('[data-key="grid:rsample101:' + W8_DAY_A + ':7"]');
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '7A\t7B');
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await w8bStatus(/left as (it is|they are): B Day is the same as A Day\./)(page);
  }),
  ...w8Both('w8b-grid-discard-confirm', '#schedule/grid', async (page) => {
    await w8Grid('teachers', 'tsample011:' + W8_DAY_A + ':0', '6A')(page);
    await page.evaluate(() => {
      document.querySelector('.toast__close')?.click();
      document.querySelector('.grd-bar [data-action="discard"]').click();
    });
    await page.waitForSelector('dialog[open]', { timeout: 30000 });
  }),
  ...w8Both('w8b-absolute-scale', '#movement', async (page) => {
    await w8Movement(null, { toRoomId: 'rsample204' }, /Showing walks into/)(page);
    await page.evaluate(() => (document.querySelector('[data-action="use-absolute"]:not([hidden])') || document.querySelector('[data-action="use-absolute-docked"]:not([hidden])')).click());
    await page.waitForFunction(() => document.querySelector('.mov').movement.picture.load.mode === 'absolute', { timeout: 30000 });
    await movementDrawn(page);
  }),
];

// SV2-157: the Movement states the W8 walk-through changed. The two-halls school is where the lens moves groups; the sample moves none.
const W8_DESKTOP = { width: 1440, height: 900, mobile: false };
// the teacher in two rooms in four periods, so the first line has four notes to say as one
async function w8cDoubleBooked(page) {
  await w8School(page, 'late');
  await page.evaluate(async () => {
    const { store } = globalThis.sv2;
    const next = JSON.parse(JSON.stringify(store.project));
    const day = next.dayTypes[0].id;
    const [one, two] = next.groups;
    for (const period of [1, 2, 3, 4]) {
      for (const group of [one, two]) group.days[day][period] = { ...group.days[day][period], teacherIds: ['tsample001'] };
      one.days[day][period] = { ...one.days[day][period], room: next.groups[2].days[day][period].room };
      two.days[day][period] = { ...two.days[day][period], room: next.groups[3].days[day][period].room };
    }
    next.settings.theme = store.project.settings.theme;
    store.replace(next);
    await store.derived.results().catch(() => null);
  });
  await movementDrawn(page);
  await page.evaluate(() => document.querySelector('.mov').movement.change({ who: 'teacher', teacherId: 'tsample001' }));
  await movementDrawn(page);
  await w8LineSays(/more than one room in \d+ periods/)(page);
}

const SV2_157 = [
  // the crowd-aware first line names the room (DESIGN 17.3), at 1280 and on the phone, where it is three lines
  ...w8Both('w8c-crowd-going-to', '#movement', async (page) => {
    await w8School(page, 'halls');
    await page.evaluate(() => document.querySelector('.mov').movement.change({ routes: 'crowd', toRoomId: 'rplan1e000' }));
    await w8Crowd('ready')(page);
    await w8LineSays(/^Crowd-aware routes for walks into Room/)(page);
  }),
  // the teacher's Travel time at 1440: every column inside its box
  { id: 'w8c-teacher-travel-time-1440', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await w8Movement('late', { who: 'teacher', teacherId: 'tsample001' }, /does not fit/)(page);
    await w8Tab('tables', '#inspector [data-travel="teacher-table"] tbody tr')(page);
  } },
  // Show me: the walk's transition chosen, the map moved to it, Travel time open
  { id: 'w8c-teacher-show-me-1440', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await w8Movement('late', { who: 'teacher', teacherId: 'tsample001' }, /does not fit/)(page);
    await page.click('[data-action="show-me"]');
    await movementDrawn(page);
    await page.waitForFunction(() => Number.isInteger(document.querySelector('.mov').movement.choice.transition), { timeout: 30000 });
    await page.waitForSelector('#inspector [data-travel="teacher-table"] tbody tr', { timeout: 30000 });
  } },
  ...w8Both('w8c-teacher-two-rooms-count', '#movement', w8cDoubleBooked),
  // Room 204 asked for as a subject it is not
  ...w8Both('w8c-filter-not-that-subject', '#movement', async (page) => {
    await movementDrawn(page);
    await page.evaluate(() => {
      const movement = document.querySelector('.mov').movement;
      const english = movement.state.project.subjects.find((subject) => subject.name === 'English');
      movement.change({ toRoomId: 'rsample204', subjectId: english.id });
    });
    await movementDrawn(page);
    await w8LineSays(/is not an English room/)(page);
  }),
  // the controls open at 1440 by 900 with the lens on: the legend is on the first screen, the Routes line under its choice in one line
  { id: 'w8c-crowd-controls-open-1440', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await w8bCrowd(page);
    await w8bUnfold(page);
    await page.waitForFunction(() => !document.querySelector('.mov-controls').hidden && Boolean(document.querySelector('.mov-legend, .mov-legend-line')), { timeout: 30000 });
  } },
  // the Going-to hint under Rooms of subject
  { id: 'w8c-filters-hint-1440', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await movementDrawn(page);
    await w8bUnfold(page);
    await page.waitForSelector('.mov-ctl__hint--filters', { timeout: 30000 });
  } },
  // the usual route beside the crowd-aware one on the red band, with its casing; Travel time's Usual column beside it
  { id: 'w8c-crowd-usual-casing-1440', hash: '#movement', viewport: W8_DESKTOP, open: w8SeeUsual },
  ...w8Both('w8c-crowd-usual-column', '#movement', async (page) => {
    await w8bCrowd(page);
    await w8Tab('tables', '#inspector td[data-cell="usual"]')(page);
  }),
  // a Play that is off, and the teacher's chip
  { id: 'w8c-teacher-play-off-chip-1440', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await w8Movement('walkers', { who: 'teacher', teacherId: 'tsample001' }, /day on/)(page);
    await w8bUnfold(page);
    await page.waitForSelector('[data-control="teacher-chip"] .chip', { timeout: 30000 });
  } },
  // the teacher picker with nothing matching: the line beside the list, the list not drawn (SV2-159)
  { id: 'w8c-teacher-picker-no-match', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await movementDrawn(page);
    await page.evaluate(() => document.querySelector('.mov').movement.change({ who: 'teacher' }));
    await movementDrawn(page);
    await w8bPicker('teacher')(page);
    await page.keyboard.type('zzzz');
    await page.waitForSelector('.mov-ctl .picker__empty:not([hidden])', { timeout: 30000 });
  } },
  // the same for the Going-to picker (SV2-159)
  { id: 'w8c-going-to-picker-no-match', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await movementDrawn(page);
    await w8bPicker('going-to')(page);
    await page.keyboard.type('zzzz');
    await page.waitForSelector('.mov-ctl .picker__empty:not([hidden])', { timeout: 30000 });
  } },
  // the absolute scale chosen from its link: the focus on the legend's own choice
  { id: 'w8c-absolute-scale-focus-1440', hash: '#movement', viewport: W8_DESKTOP, open: async (page) => {
    await w8Movement(null, { toRoomId: 'rsample204' }, /Showing walks into/)(page);
    // the link is drawn and the focus holds on it before Enter: page.focus on a link not yet drawn does nothing, and Enter then goes to
    // the body (SV2-166). The wait takes the focus itself each time it looks, so a slow draw is waited out, not raced.
    await page.waitForFunction(() => {
      const link = document.querySelector('[data-action="use-absolute"]');
      if (!link || link.hidden || link.offsetParent === null || link.closest('[inert]')) return false;
      link.focus();
      return document.activeElement === link;
    }, { timeout: 30000 });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => globalThis.sv2.store.project.settings.colourScale.mode === 'absolute' && document.activeElement !== document.body, { timeout: 30000 });
  } },
];


export const SCREENS = [
  { id: 'building', hash: '#building' },
  { id: 'schedule-groups', hash: '#schedule/groups' },
  { id: 'schedule-grid', hash: '#schedule/grid' },
  { id: 'schedule-teachers', hash: '#schedule/teachers' },
  { id: 'schedule-subjects', hash: '#schedule/subjects' },
  { id: 'schedule-day', hash: '#schedule/day' },
  { id: 'schedule-checks', hash: '#schedule/checks' },
  { id: 'movement', hash: '#movement' },
  { id: 'scenarios', hash: '#scenarios' },
  { id: 'safety', hash: '#safety' },
  { id: 'staff', hash: '#staff' },
  { id: 'project', hash: '#project' },
  {
    id: 'help',
    hash: '#building',
    open: async (page) => {
      await press('?')(page);
      await page.waitForSelector('#help-dialog[open]');
    },
  },
  {
    id: 'theme-menu',
    hash: '#building',
    open: async (page) => {
      await page.click('#theme');
      await page.waitForSelector('.menu[role="menu"]');
    },
  },
  {
    id: 'school-name-being-edited',
    hash: '#building',
    open: async (page) => {
      await page.click('#school-name');
      await page.waitForSelector('#school-name-field');
    },
  },
  {
    id: 'undo-toast',
    hash: '#project',
    open: async (page) => {
      await page.click('#settings input[name="timeFormat"][value="24h"]');
      await page.click('#undo');
      await page.waitForSelector('.toast');
    },
  },
  {
    id: 'settings-refusal-and-picker',
    hash: '#project',
    open: async (page) => {
      await page.click('#settings input[name="periods"]', { clickCount: 3 });
      await page.keyboard.type('99');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#settings .field__refusal:not([hidden])');
      await page.click('#settings .picker__input');
      await page.keyboard.type('walk');
      await page.waitForSelector('#settings .picker__option');
    },
  },
  {
    id: 'confirm-dialog',
    hash: '#project',
    open: async (page) => {
      await page.click('#settings input[name="periods"]', { clickCount: 3 });
      await page.keyboard.type('6');
      await page.keyboard.press('Enter');
      await page.waitForSelector('dialog.dialog[open]');
    },
  },
  // SV2-11: the Schedule section's states
  { id: 'schedule-import', hash: '#schedule/import', open: scheduleDrawn }, // SV2-11
  { id: 'schedule-groups-empty', hash: '#project', open: scheduleEmpty('groups') }, // SV2-11
  { id: 'schedule-teachers-empty', hash: '#project', open: scheduleEmpty('teachers') }, // SV2-11
  { id: 'schedule-checks-empty', hash: '#project', open: scheduleEmpty('checks') }, // SV2-11
  {
    id: 'schedule-room-picker-open', // SV2-11
    hash: '#schedule/groups',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-slot .picker__input');
      await page.waitForSelector('.sch-slot .picker__option');
    },
  },
  { // SV2-38: a room number the building does not have is kept as typed (it
    // was refused when SV2-11 wrote this screen), with its line under the
    // field, and the next field's own line saying nothing matches
    id: 'schedule-room-not-in-building',
    hash: '#schedule/groups',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-slot .picker__input');
      await page.keyboard.type('B12');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.sch-slot .sch-room__missing:not([hidden])');
      await scheduleDrawn(page);
      await page.click('.sch-slot[data-period="1"] .picker__input');
      await page.keyboard.type('zzz');
      await page.waitForFunction(() => document.querySelector('.sch-slot[data-period="1"] .sch-room__line').textContent !== '');
    },
  },
  { id: 'schedule-checks-phone', hash: '#schedule/checks', viewport: { width: 390, height: 844, mobile: true }, open: checksOnPhone }, // SV2-38; with touch since SV2-72e
  { id: 'schedule-group-editor-phone', hash: '#schedule/groups', viewport: { width: 390, height: 844, mobile: true }, open: groupEditorOnPhone }, // SV2-38; with touch since SV2-72e
  {
    id: 'schedule-slot-menu', // SV2-11
    hash: '#schedule/groups',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-slot__menu');
      await page.waitForSelector('.menu[role="menu"]');
    },
  },
  {
    id: 'schedule-day-same-as-a-day', // SV2-11
    hash: '#schedule/day',
    open: async (page) => {
      await scheduleDrawn(page);
      await sameAsA(page);
      await scheduleDrawn(page);
    },
  },
  {
    id: 'schedule-groups-same-as-a-day', // SV2-11
    hash: '#schedule/day',
    open: async (page) => {
      await scheduleDrawn(page);
      await sameAsA(page);
      await page.evaluate(() => {
        location.hash = '#schedule/groups';
      });
      await page.waitForSelector('.sch-day--same');
      await scheduleDrawn(page);
    },
  },
  {
    id: 'schedule-bell-refused-and-warned', // SV2-11
    hash: '#schedule/day',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-bells input[name="bell-end"]', { clickCount: 3 });
      await page.keyboard.type('7:00');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.sch-bells [data-bell="end-before-start"]');
      await scheduleDrawn(page);
      await page.click('.sch-bells input[name="bell-start"]', { clickCount: 3 });
      await page.keyboard.type('noon');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.sch-bells .field__refusal:not([hidden])');
    },
  },
  {
    id: 'schedule-teachers-look-alike', // SV2-11
    hash: '#schedule/teachers',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-teachers [data-action="add-teacher"]');
      await page.waitForFunction(() => document.activeElement && document.activeElement.value === 'New teacher');
      await scheduleDrawn(page);
      await page.keyboard.type('Ms Halloran');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.sch-flag');
      await scheduleDrawn(page);
    },
  },
  {
    id: 'schedule-accept-dialog', // SV2-11
    hash: '#schedule/checks',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-findings [data-action="accept"]');
      await page.waitForSelector('#accept-dialog[open]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#accept-dialog .field__refusal:not([hidden])');
    },
  },
  { id: 'schedule-fix', hash: '#schedule/checks', open: fixOpen() }, // SV2-70: the Fix dialog, its sentences and Try it
  { id: 'schedule-fix-others', hash: '#schedule/checks', open: fixOpen({ others: true }) }, // SV2-70: the switch on
  { id: 'schedule-fix-phone', hash: '#schedule/checks', viewport: { width: 390, height: 844, mobile: true }, open: fixOpen() }, // SV2-70: a phone, with touch
  { id: 'schedule-fix-phone-side', hash: '#schedule/checks', viewport: { width: 844, height: 390, mobile: true }, open: fixOpen() }, // SV2-70b: a phone on its side, with touch
  {
    id: 'schedule-accepted-list', // SV2-11
    hash: '#schedule/checks',
    open: async (page) => {
      await scheduleDrawn(page);
      await page.click('.sch-findings [data-action="accept"]');
      await page.waitForSelector('#accept-dialog[open]');
      await page.keyboard.type('Both coaches are there');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.sch-findings--accepted');
      await scheduleDrawn(page);
    },
  },
  { id: 'project-empty', hash: '#project', open: removeSample },
  {
    id: 'building-empty',
    hash: '#project',
    open: async (page) => {
      await removeSample(page);
      await page.evaluate(() => {
        location.hash = '#building';
      });
      await page.waitForFunction(() => document.querySelector('.surface__layout').dataset.section === 'building');
    },
  },
  { id: 'building-second-floor', hash: '#building/fsample002', open: planReady }, // SV2-06
  { // SV2-06
    id: 'building-room-selected',
    hash: '#building',
    open: async (page) => {
      await clickRoom(page, 'v');
      await page.waitForSelector('#room-number');
    },
  },
  { // SV2-06
    id: 'building-eraser-question',
    hash: '#building',
    open: async (page) => {
      await clickRoom(page, 'e');
      await page.waitForSelector('#erase-dialog[open]');
    },
  },
  { id: 'schedule-grid-staged', hash: '#schedule/grid', open: gridStaged }, // SV2-12
  { id: 'schedule-grid-empty', hash: '#project', open: scheduleEmpty('grid') }, // SV2-12
  { id: 'schedule-grid-teachers', hash: '#schedule/grid', open: gridRows('teachers') }, // SV2-12
  { id: 'schedule-grid-rooms', hash: '#schedule/grid', open: gridRows('rooms') }, // SV2-12
  { id: 'schedule-grid-phone', hash: '#schedule/grid', viewport: { width: 390, height: 844, mobile: true }, open: gridOnPhone }, // SV2-40; with touch since SV2-72e
  { id: 'schedule-grid-teachers-marked', hash: '#schedule/grid', open: gridTeachersMarked }, // SV2-40
  { // SV2-12: a cell being edited, with the rooms listed under it
    id: 'schedule-grid-editing',
    hash: '#schedule/grid',
    open: async (page) => {
      await gridDrawn(page);
      await page.focus('.grd-cell--slot');
      await page.keyboard.type('20');
      await page.waitForSelector('.grd-list:not([hidden]) .picker__option');
    },
  },
  { // SV2-12: Discard asks first
    id: 'schedule-grid-discard-dialog',
    hash: '#schedule/grid',
    open: async (page) => {
      await gridStaged(page);
      await page.evaluate(() => document.querySelector('.grd-bar [data-action="discard"]').click());
      await page.waitForSelector('dialog[open]');
    },
  },
  { id: 'schedule-import-groups-read', hash: '#schedule/import', open: importGroupsRead }, // SV2-13
  { id: 'schedule-import-refused', hash: '#schedule/import', open: importRefused }, // SV2-13
  { id: 'schedule-import-schedule-read', hash: '#schedule/import', open: importScheduleRead }, // SV2-13
  { id: 'schedule-import-done', hash: '#schedule/import', open: importDone }, // SV2-13
  { id: 'project-import-question', hash: '#project', open: projectImportQuestion }, // SV2-13
  { id: 'project-import-refused', hash: '#project', open: projectImportRefused }, // SV2-13
  { // SV2-14: the print preview sheet, on the checks report
    id: 'print-preview',
    hash: '#building',
    open: async (page) => {
      await page.evaluate(async () => {
        const { openPrintPreview } = await import(new URL('ui/components/print-preview.js', location.href).href);
        await openPrintPreview(globalThis.sv2.ctx, 'checks').ready();
      });
      await page.waitForSelector('#print-preview[open][data-ready="true"]');
    },
  },
  { id: 'movement-map', hash: '#movement', open: movementDrawn }, // SV2-17: every group, the legend, the summary
  { id: 'movement-phone-sideways', hash: '#movement', viewport: { width: 844, height: 390, mobile: true }, open: movementDrawn }, // SV2-57: a phone on its side, with touch
  { // SV2-17: four chosen groups, with the reason there can be no fifth
    id: 'movement-four-groups',
    hash: '#movement',
    open: movementShowing({ who: 'groups', groupIds: ['gsample06a', 'gsample06b', 'gsample07a', 'gsample08a'], transition: 3 }),
  },
  { id: 'movement-one-group', hash: '#movement', open: movementShowing({ who: 'groups', groupIds: ['gsample08a'], floors: 'fsample001' }) }, // SV2-17
  { id: 'movement-cleared', hash: '#movement', open: movementShowing({ who: 'groups', groupIds: [] }) }, // SV2-17
  { id: 'movement-early-release', hash: '#movement', open: movementEarlyRelease }, // SV2-80b: the Bells control with Early Release chosen, periods 5 to 8 off
  { id: 'movement-playback', hash: '#movement', open: playbackAt(120, false) }, // SV2-19: half way through a transition, every group a marker
  { id: 'movement-playback-late', hash: '#movement', open: playbackAt(250, true) }, // SV2-19: after the bell, one group late, the settings behind More
  { // SV2-17: the card of the corridor cell the keyboard cursor rests on
    id: 'movement-cell-card',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      const steps = await page.evaluate(() => {
        const movement = document.querySelector('.mov').movement;
        const busiest = movement.picture.busiest;
        const slot = movement.world.slots.find((each) => each.floor.id === busiest.floorId);
        return { right: slot.x + (busiest.cell % slot.floor.width) - slot.box.x, down: slot.y + Math.floor(busiest.cell / slot.floor.width) - slot.box.y };
      });
      await page.focus('#movement-plan');
      for (let i = 0; i < steps.down; i += 1) await page.keyboard.press('ArrowDown');
      for (let i = 0; i < steps.right; i += 1) await page.keyboard.press('ArrowRight');
      await page.waitForSelector('.mov-card:not([hidden])');
    },
  },
  { // SV2-17: route health with routes that failed, and "Show me" on the first line
    id: 'movement-route-failed',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      // the import in one turn and the change in the next: one evaluate that
      // awaited the import and then changed the store had its promise
      // collected under it now and then ("Promise was collected")
      await page.evaluate(async () => {
        globalThis.sv2actions = await import(new URL('engine/actions.js', location.href).href);
      });
      await page.evaluate(() => {
        globalThis.sv2.store.apply(globalThis.sv2actions.setSlot, { groupId: 'gsample07a', dayTypeId: 'dsample00a', period: 2, slot: { room: null } });
      });
      await page.click('#inspector [role="tab"][data-tab="summary"]');
      await page.waitForSelector('#inspector [data-summary="health"] li');
      await movementDrawn(page);
    },
  },
  { // SV2-43: the controls folded away behind Change, and the playback bar's More open
    id: 'movement-controls-folded',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.evaluate(() => {
        if (document.querySelector('.mov-top').dataset.folded !== 'true') document.querySelector('[data-action="change"]').click();
        document.querySelector('[data-action="more"]').click();
        // the choice is this screen's alone: the screens after it open as a new device does
        const device = JSON.parse(localStorage.getItem('sv2:device') || '{}');
        delete device.movement;
        localStorage.setItem('sv2:device', JSON.stringify(device));
      });
      await page.waitForFunction(() => document.querySelector('.mov-top').dataset.folded === 'true' && !document.querySelector('[data-part="more"]').hidden);
      await movementDrawn(page);
    },
  },
  { // SV2-43: the floors stacked; where the legend's card would cover a floor it is one line, and Scale brings the card out
    id: 'movement-legend-docked',
    hash: '#movement',
    open: async (page) => {
      await movementShowing({ floors: 'stacked' })(page);
      await page.evaluate(() => {
        if (document.querySelector('.mov-legend').dataset.docked === 'true') document.querySelector('[data-action="scale"]').click();
      });
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.mov-legend')).visibility === 'visible');
    },
  },
  { // SV2-43: the last answer after a derive that failed: the muted map, its band, and the Summary's line
    id: 'movement-stale',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.evaluate(async () => {
        globalThis.sv2actions = await import(new URL('engine/actions.js', location.href).href);
        globalThis.sv2.store.derived.use({ results: () => new Promise((resolve, reject) => { setTimeout(() => reject(new Error('The engine stopped')), 0); }) });
      });
      await page.evaluate(() => {
        globalThis.sv2.store.apply(globalThis.sv2actions.editGroup, { id: 'gsample07a', name: '7A West' });
      });
      await page.waitForFunction(() => document.querySelector('.mov').dataset.stale === 'true');
      await page.click('#inspector [role="tab"][data-tab="summary"]');
      await page.waitForFunction(() => {
        const note = document.querySelector('#inspector [data-summary="stale"]');
        return note !== null && !note.hidden;
      });
    },
  },
  { // SV2-17: a tab of the inspector that another unit fills
    id: 'movement-inspector-hotspots',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.click('#inspector [role="tab"][data-tab="hotspots"]');
      await page.waitForSelector('#inspector [data-panel="hotspots"]');
    },
  },
  { // SV2-18: the hotspot table with a row opened to its cells and a place chosen on the map
    id: 'movement-hotspots-open',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.click('#inspector [role="tab"][data-tab="hotspots"]');
      await page.click('#inspector .mov-hot__row[data-rank="2"] [data-action="cells"]');
      await page.click('#inspector .mov-hot__row[data-rank="1"] [data-action="show"]');
      await page.waitForSelector('#inspector .mov-hot__row[data-rank="1"][aria-current="true"]');
    },
  },
  { // SV2-18: the travel-time tables
    id: 'movement-travel-time',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.click('#inspector [role="tab"][data-tab="tables"]');
      await page.waitForSelector('#inspector [data-travel="day"] tbody');
    },
  },
  { // SV2-18: the Export tab
    id: 'movement-export',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.click('#inspector [role="tab"][data-tab="export"]');
      await page.waitForSelector('#inspector [data-panel="export"] [data-action="png"]:not([aria-disabled])');
    },
  },
  { // SV2-18: the movement picture in the preview sheet
    id: 'movement-print-picture',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.click('#inspector [role="tab"][data-tab="export"]');
      await page.click('#inspector [data-action="print-picture"]');
      await page.waitForSelector('#print-preview[open][data-ready="true"]');
    },
  },
  { // SV2-18: the congestion report in the preview sheet
    id: 'movement-congestion-report',
    hash: '#movement',
    open: async (page) => {
      await movementDrawn(page);
      await page.click('#inspector [role="tab"][data-tab="export"]');
      await page.click('#inspector [data-action="print-congestion"]');
      await page.waitForSelector('#print-preview[open][data-ready="true"]');
    },
  },
  { id: 'movement-empty', hash: '#project', open: async (page) => { // SV2-17: no groups, so no map
    await removeSample(page);
    await page.evaluate(() => {
      location.hash = '#movement';
    });
    await page.waitForFunction(() => document.querySelector('.mov-empty') && !document.querySelector('.mov-empty').hidden);
  } },
  { id: 'building-inspector-rooms', hash: '#building', open: inspectorTab('rooms') }, // SV2-07
  { id: 'building-inspector-floor', hash: '#building', open: inspectorTab('floor') }, // SV2-07
  { id: 'building-inspector-checks', hash: '#building', open: inspectorTab('checks') }, // SV2-07
  { id: 'building-inspector-exits', hash: '#building', open: inspectorTab('exits') }, // SV2-07
  { // SV2-07: an image traced over that this device does not hold
    id: 'building-trace-image-missing',
    hash: '#building',
    open: async (page) => {
      await inspectorTab('floor')(page);
      await page.evaluate(async () => {
        const { setTraceImage } = await import(new URL('ui/building/trace.js', location.href).href);
        const { store } = globalThis.sv2;
        store.apply(setTraceImage, { floorId: store.project.building.floors[0].id, image: { imageId: 'iscreen0001', width: 800, height: 600, scale: 0.02, missing: true } });
      });
      await page.waitForSelector('#trace-missing:not([hidden])');
    },
  },
  { // SV2-07: the menu of a room cell
    id: 'building-cell-menu',
    hash: '#building',
    open: async (page) => {
      await clickRoom(page, 'v');
      await page.focus('#plan');
      await page.keyboard.down('Shift');
      await page.keyboard.press('F10');
      await page.keyboard.up('Shift');
      await page.waitForSelector('.menu[role="menu"]');
    },
  },
  { // SV2-07: connect mode's banner
    id: 'building-connect-mode',
    hash: '#building',
    open: async (page) => {
      await planReady(page);
      await page.evaluate(() => {
        const editor = document.querySelector('.bld').editor;
        editor.connect.start({ floorId: editor.floor.id, cell: editor.floor.cells.indexOf('S') });
      });
      await page.waitForSelector('#connect-banner:not([hidden])');
    },
  },
  { // SV2-07: what the search box found
    id: 'search-results',
    hash: '#building',
    open: async (page) => {
      await page.waitForSelector('#search[data-search="ready"]');
      await page.click('#search');
      await page.keyboard.type('10');
      await page.waitForSelector('#search-results [role="option"]');
    },
  },
  { // SV2-159: the search box with nothing found: the line beside the list, no list
    id: 'search-no-match',
    hash: '#building',
    open: async (page) => {
      await page.waitForSelector('#search[data-search="ready"]');
      await page.click('#search');
      await page.keyboard.type('zzqq');
      await page.waitForSelector('#search ~ .picker__empty:not([hidden])');
    },
  },
  { // SV2-159b: the search box with more found than the list shows: the "And n more" row under the results
    id: 'search-more',
    hash: '#building',
    open: async (page) => {
      await page.waitForSelector('#search[data-search="ready"]');
      await page.click('#search');
      await page.keyboard.type('m');
      await page.waitForSelector('#search-results:not([hidden]) #search-results-more');
      await page.$eval('#search-results-more', (el) => el.scrollIntoView({ block: 'nearest' }));
    },
  },
  { // SV2-159b: a room's Features with nothing to add: the line beside the list, no list
    id: 'features-no-match',
    hash: '#building',
    open: async (page) => {
      await roomWithFeatures(page);
      const held = await page.$eval('#room-features-chips .bi-chip__name', (el) => el.textContent);
      await page.focus('#room-features-add');
      await page.keyboard.type(held);
      await page.waitForSelector('#room-features-list-none:not([hidden])');
    },
  },
  { id: 'staff-preview', hash: '#staff', open: staffLive }, // SV2-24: the preview frame fed, the publish form beside it
  { // SV2-24: batch printing, in the preview sheet (SV2-45: with the sentence where a door sign's orientation would be)
    id: 'staff-batch-print',
    hash: '#staff',
    open: async (page) => {
      await staffLive(page);
      await page.click('.pub [data-print="door-signs-day"]');
      await page.waitForSelector('#print-preview[open][data-ready="true"]');
    },
  },
  {
    // SV2-45: the publish form with "What is in it" open, its mark turned
    id: 'staff-contents-open',
    hash: '#staff',
    open: async (page) => {
      await staffLive(page);
      await page.click('#publish-contents > summary');
      await page.waitForFunction(() => document.querySelector('.pub input[data-view="teacher"]').getClientRects().length > 0);
    },
  },
  { id: 'scenarios-open', hash: '#scenarios', open: scenarioOpen() }, // SV2-68: a scenario's chips, the forms, the comparison, the bar
  { id: 'scenarios-phone', hash: '#scenarios', viewport: { width: 390, height: 844, mobile: true }, open: scenarioOpen() }, // SV2-68: a phone, with touch
  { id: 'scenarios-phone-sideways', hash: '#scenarios', viewport: { width: 844, height: 390, mobile: true }, open: scenarioOpen() }, // SV2-68: a phone on its side, with touch
  { id: 'scenarios-dropped', hash: '#scenarios', open: scenarioOpen({ dropped: true }) }, // SV2-68: a change that no longer applies, with Remove them
  { id: 'scenarios-apply', hash: '#scenarios', open: scenarioOpen({ apply: true }) }, // SV2-68: Apply's summary
  { id: 'scenarios-difference', hash: '#scenarios', open: differenceShown }, // SV2-69: the difference map painted, its card up, the table of the ten largest changes
  { id: 'safety-map', hash: '#safety', open: safetyDrawn }, // SV2-67: every room's way out by exit, the key, the Exits tab
  { id: 'safety-phone', hash: '#safety', viewport: { width: 390, height: 844, mobile: true }, open: safetyDrawn }, // SV2-67: a phone, with touch
  { id: 'safety-phone-sideways', hash: '#safety', viewport: { width: 844, height: 390, mobile: true }, open: safetyDrawn }, // SV2-67: a phone on its side, with touch
  { // SV2-67: one room's way out across two floors, with the marks' line, on the Door cards tab with rooms ticked
    id: 'safety-one-room',
    hash: '#safety',
    open: async (page) => {
      await safetyDrawn(page);
      await page.evaluate(() => document.querySelector('.sfy').safety.pick('rsample303'));
      await safetyTab('cards')(page);
      for (const id of ['rsample101', 'rsample204']) await page.click('.sfy-row[data-room="' + id + '"] .sfy-row__box');
      await page.waitForFunction(() => document.querySelector('.sfy-panel [data-print="chosen"]').dataset.count === '2');
    },
  },
  { id: 'safety-no-route', hash: '#safety', open: safetyCutOff }, // SV2-67: a room with no way out, listed with its sentence
  { // SV2-67: door cards for every room in the preview sheet
    id: 'safety-print',
    hash: '#safety',
    open: async (page) => {
      await safetyDrawn(page);
      await safetyTab('cards')(page);
      await page.click('.sfy-panel [data-print="all"]');
      await page.waitForSelector('#print-preview[open][data-ready="true"]', { timeout: 30000 });
    },
  },
  { // SV2-67: no exits marked: the sentence and the way to the building
    id: 'safety-no-exits',
    hash: '#safety',
    open: async (page) => {
      await safetyDrawn(page);
      await page.evaluate(async () => {
        const { sampleSchool } = await import(new URL('data/sample-school.js', location.href).href);
        const project = sampleSchool();
        for (const floor of project.building.floors) floor.exits = [];
        // the theme stays the one the project has (a sweep may have chosen it)
        project.settings.theme = globalThis.sv2.store.project.settings.theme;
        globalThis.sv2.store.replace(project);
      });
      await page.waitForFunction(() => document.querySelector('.sfy').dataset.mode === 'empty');
    },
  },
  ...SV2_78,
  ...SV2_80,
  ...SV2_85,
  ...SV2_32G1,
  ...SV2_94,
  ...SV2_106,
  ...SV2_112,
  ...SV2_124,
  ...SV2_136,
  ...SV2_156,
  ...SV2_156B,
  ...SV2_157,
];
