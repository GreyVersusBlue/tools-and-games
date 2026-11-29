// The planner's shell: the rail, the top bar, routing by hash, the theme,
// shortcuts, undo and redo, toasts, and the Getting started card. Each section
// is a module under ui/<name>/index.js exporting
//
//   section = { id, label, name, key, icon, page, start(ctx), mount(ctx, rest) }
//
// where mount returns { element, update(project), route(rest), unmount(), focus() }.
// `update` runs after every change to the project; `route` (optional) is asked
// when the address changes inside the same section, and returns true when it
// has shown it; `unmount` (optional) is called when the view leaves the page,
// for another section or for a fresh mount of the same one, so a view can
// take its listeners off the document; `focus` (optional) puts the keyboard
// on the section's own surface (the plan, for Building), and is where F6, the
// skip link and a closing dialog send the focus. A section without one gets
// the focus on the surface region itself. `start` (optional) runs once, before
// anything is mounted: a section lists its own keys for Help there, through
// ctx.shortcuts. `ctx` is what a section may use of the shell; it is built in
// boot().

import { h, focusables } from './components/dom.js';
import { icon } from './components/icons.js';
import { createShortcuts } from './components/shortcuts.js';
import { openDialog, confirm, dialogIsOpen } from './components/dialog.js';
import { openMenu, closeMenu } from './components/menu.js';
import { createToasts } from './components/toast.js';
import { field } from './components/field.js';
import { openHelp as showHelp } from './help/index.js';
import { keepNeverShow } from './help/progress.js';
import { gettingStarted } from './components/getting-started.js';
import { paperForRegion } from './project/settings.js';

import { section as building } from './building/index.js';
import { section as schedule, openAddress } from './schedule/index.js';
import { section as movement } from './movement/index.js';
import { section as scenarios } from './scenarios/index.js';
import { section as safety } from './safety/index.js';
import { section as staff } from './staff/index.js';
import { section as project } from './project/index.js';

import { createStore } from '../engine/store.js';
import { createIds } from '../engine/ids.js';
import { newProject, THEMES } from '../engine/schema.js';
import { DEFAULT_PASSCODE } from '../engine/publish-defaults.js';
import { gridEditsPending, watchGridEdits } from './schedule/grid/index.js';
import { focusHash, groupOf } from './schedule/address.js';
import { setSetting, setOnboarding, replaceProject } from '../engine/actions.js';
import { sampleSchool, SAMPLE_PROJECT_ID } from '../data/sample-school.js';
import { startStorage } from '../storage/session.js';
import { openedSentences, keptDialog, rememberOpening, forgetOpening, entryName } from './project/projects.js';
import { readDevice, writeDevice as storeDevice, DEVICE_KEY as STORED_DEVICE_KEY } from '../storage/device.js';
import { engineFor } from './engine-client.js';

export const TOOL_NAME = 'Schedule Visualizer 2';
export const SECTIONS = [building, schedule, movement, scenarios, safety, staff, project];

// Small device preferences: { theme, lastSection, playback, paper }. The name
// never changes, and storage/device.js is the one place that reads and writes
// it; this is that module's name for it, kept here for whoever imported it.
export const DEVICE_KEY = STORED_DEVICE_KEY;

const THEME_NAMES = { auto: 'Follow the device', light: 'Light', dark: 'Dark' };

// Does the project hold anything a person entered?
export function hasContent(target) {
  if (target.teachers.length > 0 || target.groups.length > 0) return true;
  return target.building.floors.some((floor) => floor.spaces.length > 0 || /[^.]/.test(floor.cells));
}

export function parseHash(hash) {
  const parts = String(hash).replace(/^#\/?/, '').split('/');
  return { id: parts[0], rest: parts.slice(1).join('/') };
}

// Where an undo entry's `focus` is, as an address. A change to a group's
// slot is the slot's own address, and one to the group alone the group's
// (ui/schedule/address.js): `#schedule/groups` alone is the list, and on a
// phone the list is not where the change was.
// The rule is focusHash's, in ui/schedule/address.js, where a Node test
// reads it with no page (test/ui/schedule-address.test.mjs).
export function hashForFocus(focus) {
  return focusHash(focus, SECTIONS.map((each) => each.id));
}

async function boot() {
  const root = document.getElementById('app');
  const device = readDevice();
  let deviceWarned = false;

  const clock = () => new Date();
  const ids = createIds(Math.random);
  const devicePaper = () => paperForRegion(navigator.language || 'en-US');

  // The sample school stands in until storage has looked for a saved project
  // (below, before anything is drawn), and stays on a device that has none.
  const first = sampleSchool();
  if (THEMES.includes(device.theme)) first.settings.theme = device.theme;
  const store = createStore({ project: first, clock, ids });
  // Routes, crowd results, loads and findings for whatever the store holds,
  // worked out in a worker: every screen reads store.derived.results().
  engineFor(store);

  // ------------------------------------------------------------ the frame

  const rail = h('nav', { class: 'rail', id: 'rail', 'aria-label': 'Sections', tabindex: '-1' },
    h('ul', { class: 'rail__list' }, SECTIONS.map((each) => h('li', null,
      h('a', {
        class: 'rail__item',
        href: '#' + each.id,
        title: each.name + ' (' + each.key + ')',
        'aria-keyshortcuts': each.key,
        data: { section: each.id },
      },
      icon(each.icon),
      // the rail shows one word; the rest of a longer name is there for a screen reader
      h('span', { class: 'rail__label' }, each.label, each.name.startsWith(each.label + ' ') ? h('span', { class: 'vh' }, each.name.slice(each.label.length)) : null),
      h('span', { class: 'rail__key', 'aria-hidden': 'true' }, each.key),
      // Schedule carries a dot while the grid holds edits that are not applied
      each.id === 'schedule' ? h('span', { class: 'rail__dot', hidden: true }, h('span', { class: 'vh' }, ', grid edits not applied')) : null)))));

  const schoolText = h('span', { class: 'school__text' });
  const schoolMore = h('span', { class: 'vh' });
  const schoolButton = h('button', { type: 'button', class: 'school__name', id: 'school-name', title: 'Change the school name' }, schoolText, schoolMore);
  const schoolSlot = h('div', { class: 'school' }, schoolButton);
  const sampleChip = h('a', { class: 'sample-chip', id: 'sample-chip', href: '#project', title: 'This is the sample school. Remove it in the Project section.' }, 'Sample');
  const saveIndicator = h('span', { class: 'save', id: 'save-indicator', data: { state: 'off' } }, 'Opening…');
  const undoButton = h('button', { type: 'button', class: 'icon-btn', id: 'undo', on: { click: () => undo() } }, icon('undo'));
  const redoButton = h('button', { type: 'button', class: 'icon-btn', id: 'redo', on: { click: () => redo() } }, icon('redo'));
  const searchInput = h('input', { type: 'search', class: 'search__input', id: 'search', placeholder: 'Search', 'aria-label': 'Search rooms, teachers and groups', autocomplete: 'off', spellcheck: 'false' });
  const search = h('form', { class: 'search', role: 'search', on: { submit: (event) => event.preventDefault() } }, icon('search', 16), searchInput);
  const helpButton = h('button', { type: 'button', class: 'icon-btn icon-btn--glyph', id: 'help', title: 'Help and shortcuts (?)', 'aria-label': 'Help and shortcuts', 'aria-keyshortcuts': '?', on: { click: () => openHelp(helpButton) } }, '?');
  const themeButton = h('button', { type: 'button', class: 'icon-btn', id: 'theme', 'aria-haspopup': 'menu', 'aria-expanded': 'false', on: { click: () => openThemeMenu() } }, icon('theme'));
  const secondRow = h('div', { class: 'topbar__row2', id: 'topbar-row2', hidden: true });

  const topbar = h('header', { class: 'topbar', id: 'topbar', tabindex: '-1' },
    h('div', { class: 'topbar__row' },
      schoolSlot, sampleChip, saveIndicator,
      h('div', { class: 'topbar__tools' }, undoButton, redoButton, search, helpButton, themeButton)),
    secondRow,
  );

  const sectionHost = h('div', { class: 'surface__section', id: 'section' });
  const toastHost = h('div', { class: 'toasts', id: 'toasts', role: 'status' });
  const announcer = h('div', { class: 'vh', id: 'announcer', 'aria-live': 'polite' });
  // A page opened by a switch of projects says so here (DESIGN 15.9 item 9). The
  // region is in the page from the first paint, so the words put into it after
  // start are heard.
  const shellStatus = h('div', { class: 'vh', id: 'shell-status', role: 'status' });
  const layout = h('div', { class: 'surface__layout' }, sectionHost);
  const main = h('main', { class: 'surface', id: 'surface', tabindex: '-1' }, layout, toastHost, announcer, shellStatus);
  // The inspector: a 320 px panel on the right that folds to a 32 px strip
  // of its tabs' icons, and under 900 px a sheet along the bottom that opens
  // from its handle (DESIGN 4). The section's panel goes in the body.
  const inspectorTitle = h('span', { class: 'inspector__title' }, 'Inspector');
  const inspectorToggle = h('button', { type: 'button', class: 'inspector__toggle', id: 'inspector-toggle', 'aria-expanded': 'true', 'aria-controls': 'inspector-body', on: { click: () => setInspectorOpen(!inspectorIsOpen(), true) } }, inspectorTitle, icon('right', 16));
  const inspectorIcons = h('div', { class: 'inspector__icons', role: 'group', 'aria-label': 'Open the inspector at' });
  const inspectorBody = h('div', { class: 'inspector__body', id: 'inspector-body' });
  const inspector = h('aside', { class: 'inspector', id: 'inspector', 'aria-label': 'Inspector', tabindex: '-1', hidden: true, data: { open: 'true' } },
    h('div', { class: 'inspector__bar' }, inspectorToggle, inspectorIcons), inspectorBody);

  // The skip link moves focus itself: the address belongs to the sections.
  const skip = h('a', {
    class: 'skip',
    href: '#surface',
    on: {
      click: (event) => {
        event.preventDefault();
        focusSurface();
      },
    },
  }, 'Skip to the section');
  root.replaceChildren(skip, rail, topbar, main, inspector);

  // The keyboard goes to the section's own surface: the plan on Building,
  // where the arrows and the tool letters are answered. A section that names
  // no surface of its own gets the focus on the region.
  function focusSurface() {
    if (current && current.view.focus && current.view.focus() !== false) return;
    main.focus();
  }

  // How the person got here: the last pointer the page saw, or a key. A
  // focus the shell places on its own (a section drawn again under a tapped
  // button, the start-up question answered, a dialog whose opener has gone)
  // goes to the surface only for a keyboard, mouse or pen. After a tap the
  // region takes it instead, with no cursor and no scroll: DESIGN 4, no
  // auto-focus on touch (SV2-32r). A key typed into a field is the on-screen
  // keyboard's as often as not, and does not count.
  let lastInput = '';
  window.addEventListener('pointerdown', (event) => {
    lastInput = event.pointerType || 'mouse';
  }, true);
  window.addEventListener('keydown', (event) => {
    if (event.isComposing || event.key === 'Unidentified' || event.key === 'Process') return;
    const at = event.target;
    if (at && at.closest && at.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    lastInput = 'key';
  }, true);
  function placeFocus() {
    if (lastInput === 'touch') main.focus({ preventScroll: true });
    else focusSurface();
  }

  const toasts = createToasts(toastHost, { back: focusSurface });
  const toast = (options) => toasts.show(options);

  // ------------------------------------------------------------ the inspector

  // Wide, the panel starts open; as a sheet it starts shut, so the section
  // has the height. Each keeps its own answer while the window changes shape.
  const sheetQuery = window.matchMedia('(max-width: 900px)');
  const inspectorOpen = { wide: true, sheet: false };
  let inspectorTabs = null;
  const inspectorMode = () => (sheetQuery.matches ? 'sheet' : 'wide');
  const inspectorIsOpen = () => inspectorOpen[inspectorMode()];

  function drawInspector() {
    const open = inspectorIsOpen();
    const mode = inspectorMode();
    inspector.dataset.open = String(open);
    inspector.dataset.mode = mode;
    inspectorBody.hidden = !open;
    inspectorToggle.setAttribute('aria-expanded', String(open));
    inspectorToggle.title = open ? 'Fold the inspector away' : 'Open the inspector';
    // folded to the strip, each tab is a button that opens the panel at it
    inspectorIcons.hidden = open || mode === 'sheet' || !inspectorTabs;
  }

  function setInspectorOpen(open, byHand) {
    if (inspectorIsOpen() === open) return;
    inspectorOpen[inspectorMode()] = open;
    const hadFocus = inspectorBody.contains(document.activeElement);
    drawInspector();
    if (hadFocus && !open) inspectorToggle.focus();
    if (byHand) announcer.textContent = open ? 'The inspector is open.' : 'The inspector is folded away.';
  }

  sheetQuery.addEventListener('change', drawInspector);

  // ------------------------------------------------------------ the device

  // `device` is what this page last knew; what is stored is read again on
  // every write (storage/device.js), so a choice another part of the page
  // remembered since then is kept.
  function writeDevice(patch) {
    Object.assign(device, patch);
    try {
      Object.assign(device, storeDevice(patch));
    } catch (error) {
      if (deviceWarned) return;
      deviceWarned = true;
      toast({ kind: 'problem', text: 'This browser is not keeping your theme and other device choices: ' + error.message + '. They last until this tab closes.' });
    }
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeButton.title = 'Theme: ' + THEME_NAMES[theme];
    themeButton.setAttribute('aria-label', 'Theme: ' + THEME_NAMES[theme]);
    if (device.theme !== theme) writeDevice({ theme });
  }

  function openThemeMenu() {
    const now = store.project.settings.theme;
    openMenu({
      label: 'Theme',
      anchor: themeButton,
      items: THEMES.map((theme) => ({ label: THEME_NAMES[theme], checked: theme === now, run: () => store.apply(setSetting, { key: 'theme', value: theme }) })),
    });
  }

  // ------------------------------------------------------------ undo, redo

  function showAction(focus) {
    const hash = hashForFocus(focus);
    // a group's or a slot's address is opened by the schedule's rule, marked when the list is under it (SV2-72e)
    return hash ? { label: 'Show', run: () => (groupOf(store.project, hash) ? openAddress(ctx, hash) : navigate(hash)) } : undefined;
  }

  function undo() {
    const step = store.undo();
    if (!step) toast({ text: 'There is nothing to undo.' });
    else toast({ text: 'Undid: ' + step.label, action: showAction(step.focus) });
  }

  function redo() {
    const step = store.redo();
    if (!step) toast({ text: 'There is nothing to redo.' });
    else toast({ text: 'Redid: ' + step.label, action: showAction(step.focus) });
  }

  function drawHistory() {
    const pairs = [[undoButton, store.undoLabel, 'Undo', 'Nothing to undo'], [redoButton, store.redoLabel, 'Redo', 'Nothing to redo']];
    for (const [button, label, verb, nothing] of pairs) {
      const text = label ? verb + ': ' + label : nothing;
      button.title = text;
      button.setAttribute('aria-label', text);
      // aria-disabled, not disabled: the button keeps focus when its last step is used
      button.setAttribute('aria-disabled', String(!label));
    }
  }

  // ------------------------------------------------------------ the school name

  // How many projects this device keeps; the chip and the tab title carry the label only above one.
  let projectsKept = 1;

  function drawSchool() {
    const name = store.project.settings.schoolName;
    // with more than one project kept, the label tells two windows apart (DESIGN 15.2)
    const label = projectsKept > 1 && typeof store.project.label === 'string' ? store.project.label.trim() : '';
    schoolText.textContent = (name === '' ? TOOL_NAME : name) + (label === '' ? '' : ' \u00B7 ' + label);
    schoolMore.textContent = name === '' ? ' (no school name yet). Set the school name' : '. Change the school name';
    schoolButton.classList.toggle('school__name--unset', name === '');
    sampleChip.hidden = store.project.id !== SAMPLE_PROJECT_ID;
  }

  function editSchool() {
    const edit = field({
      id: 'school-name-field',
      value: store.project.settings.schoolName,
      name: 'schoolName',
      placeholder: 'School name',
      commit: (value) => {
        store.apply(setSetting, { key: 'schoolName', value });
      },
    });
    edit.input.setAttribute('aria-label', 'School name');
    edit.input.classList.add('school__input');
    let done = false;
    function end(refocus) {
      if (done) return;
      done = true;
      schoolSlot.replaceChildren(schoolButton);
      if (refocus) schoolButton.focus();
    }
    edit.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') end(true);
      else if (event.key === 'Escape') {
        edit.input.value = store.project.settings.schoolName;
        end(true);
      }
    });
    edit.input.addEventListener('blur', () => end(false));
    schoolSlot.replaceChildren(edit.element);
    edit.input.focus();
    edit.input.select();
  }
  schoolButton.addEventListener('click', editSchool);

  // ------------------------------------------------------------ the sample school

  let loadingSample = false;

  async function loadSample(opener) {
    const now = store.project;
    if (now.id === SAMPLE_PROJECT_ID) return;
    // one project, one place: a sample school already kept on this device is not made a second time (ARCHITECTURE 21.10)
    const keptAs = ctx.storage ? await ctx.storage.projects.holds(SAMPLE_PROJECT_ID) : null;
    if (keptAs !== null) {
      const way = await keptDialog(ctx, {
        title: 'The sample school is already kept on this device',
        sentence: 'The sample school is already kept on this device as ' + keptAs + '. You can open that one, or make another copy of the sample school and open the copy.',
        label: keptAs,
        heldBy: 'shelf',
        opener,
      });
      if (way !== 'open' && way !== 'keep') return;
      if (loadingSample) return;
      // the page reloads on success; the sentence it says is written first, and the button says it is working
      loadingSample = true;
      if (opener && opener.isConnected) {
        opener.setAttribute('aria-disabled', 'true');
        opener.setAttribute('aria-busy', 'true');
      }
      rememberOpening({ kind: way === 'open' ? 'open' : 'start', from: entryName({ label: store.project.label || '', schoolName: store.project.settings.schoolName }) });
      let answer;
      try {
        answer = way === 'open'
          ? await ctx.storage.projects.open(SAMPLE_PROJECT_ID)
          : await ctx.storage.projects.startAnother('sample', undefined, { copy: true });
      } catch (error) {
        answer = { ok: false, text: 'The sample school was not opened. ' + (error && error.message ? error.message : 'Try again.') };
      }
      if (answer.ok && !answer.reloadFailed) return; // the page reloads a moment from now
      loadingSample = false;
      if (opener && opener.isConnected) {
        opener.removeAttribute('aria-disabled');
        opener.removeAttribute('aria-busy');
      }
      if (!answer.ok) {
        forgetOpening();
        toast({ kind: 'problem', text: answer.text });
      }
      return;
    }
    if (hasContent(now)) {
      const ok = await confirm({
        title: 'Replace this project with the sample school?',
        body: 'Your building and your schedule are replaced by an invented school. Undo brings them back, for as long as this tab stays open.',
        action: 'Replace my project with the sample school',
        keep: 'Keep my project',
        danger: true,
        opener,
        fallbackFocus: placeFocus,
      });
      if (!ok) return;
    }
    const sample = keepNeverShow(now, sampleSchool());
    sample.settings.theme = now.settings.theme;
    store.apply(replaceProject, { project: sample, label: 'Load the sample school' });
    toast({ text: 'Loaded the sample school.', action: { label: 'Undo', run: undo } });
  }

  function removeSample() {
    const now = store.project;
    if (now.id !== SAMPLE_PROJECT_ID) return;
    const empty = keepNeverShow(now, newProject(ids, clock, { paperSize: devicePaper(), passcode: DEFAULT_PASSCODE }));
    empty.settings.theme = now.settings.theme;
    store.apply(replaceProject, { project: empty, label: 'Remove the sample school' });
    toast({ text: 'Removed the sample school. This is an empty project.', action: { label: 'Undo', run: undo } });
  }

  // ------------------------------------------------------------ help

  function openHelp(opener) {
    return showHelp(ctx, { sections: SECTIONS, current: current && current.section.id, opener });
  }

  function showStarted() {
    // never show is the person's, so taking it back crosses a load as saying
    // it does; dismissed stays with this project (SV2-30b, SV2-30c)
    store.apply(setOnboarding, { dismissed: false, neverShow: false, acrossProjects: { neverShow: false } });
    started.unfold(true);
    started.element.scrollIntoView({ block: 'nearest' });
    const link = started.element.querySelector('.steps a') || focusables(started.element)[0];
    if (link) link.focus();
  }

  // ------------------------------------------------------------ sections and routing

  let current = null;

  const ctx = {
    store,
    clock,
    ids,
    toast,
    undo,
    redo,
    navigate,
    focusSurface,
    devicePaper,
    loadSample,
    removeSample,
    openHelp,
    showGettingStarted: showStarted,
    confirm: (options) => confirm({ fallbackFocus: placeFocus, ...options }),
    openDialog: (options) => openDialog({ fallbackFocus: placeFocus, ...options }),
    announce(text) {
      announcer.textContent = text;
    },
    // The page's polite status region (a page opened by a switch of projects uses it).
    say(text) {
      shellStatus.textContent = text;
    },
    // The top bar's second row (the floor tabs). Pass null to take it away.
    setSecondRow(element) {
      secondRow.replaceChildren(...(element ? [element] : []));
      secondRow.hidden = !element;
    },
    // The panel on the right of the surface. Pass null for none.
    //   options.title            what the handle says ('Inspector' when none)
    //   options.tabs             [{ id, label, icon }]: the strip's buttons
    //   options.openTab(id)      show that tab (the strip opens the panel first)
    setInspector(element, options) {
      const opts = options || {};
      inspectorBody.replaceChildren(...(element ? [element] : []));
      inspector.hidden = !element;
      inspectorTitle.textContent = opts.title || 'Inspector';
      inspectorTabs = element && opts.tabs && opts.openTab ? opts.tabs : null;
      inspectorIcons.replaceChildren(...(inspectorTabs || []).map((tab) => h('button', {
        type: 'button',
        class: 'inspector__icon',
        title: tab.label,
        'aria-label': tab.label,
        // not data-tab: that is the panel's own tabs
        data: { openTab: tab.id },
        on: {
          click: () => {
            setInspectorOpen(true);
            opts.openTab(tab.id);
          },
        },
      }, icon(tab.icon, 18))));
      drawInspector();
    },
    // What the handle says: the inspector's name, then what it is about.
    setInspectorTitle(text) {
      inspectorTitle.textContent = text || 'Inspector';
    },
    // Open the panel (a field in it is about to take the focus), or fold it.
    openInspector() {
      setInspectorOpen(true);
    },
    closeInspector() {
      setInspectorOpen(false);
    },
    get inspectorOpen() {
      return inspectorIsOpen();
    },
    // 'off', 'saving', 'saved' or 'failed', and the words to show.
    setSaveState(state, text, title) {
      saveIndicator.dataset.state = state;
      saveIndicator.textContent = text;
      saveIndicator.title = title || '';
    },
  };

  const started = gettingStarted(ctx);
  layout.append(started.element);

  function navigate(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  }

  function drawTitle() {
    if (!current) return;
    const name = store.project.settings.schoolName;
    const label = projectsKept > 1 && typeof store.project.label === 'string' ? store.project.label.trim() : '';
    document.title = (label === '' ? '' : label + ' · ') + current.section.name + ' · ' + (name === '' ? TOOL_NAME : name + ' · ' + TOOL_NAME);
  }

  // ---- Back puts the page as it was left (SV2-157, DESIGN 17.7 item 10): the scroll of the section and the control that held the focus,
  // kept by history entry when the entry is left, and put back when the browser's Back or Forward returns to that entry. A link
  // followed from another section (Schedule's Movement button, a finding's Show, a rail link, a section's key) opens a new entry,
  // and leaves the Teachers tab, or Checks, where it was. SV2-157b: popstate also fires for `location.hash = ...` (shown on this
  // Chromium by w8-ways-in's probe), so it says nothing of a Back; the Navigation API's `traverse` does, and its entry key names
  // the entry. History.state is left alone (the group editor's marks live in it). Without the Navigation API nothing is put back.
  const nav = typeof navigation === 'object' && navigation !== null && typeof navigation.addEventListener === 'function' ? navigation : null;
  const left = new Map();
  const LEFT_KEPT = 24;
  const entryKey = () => (nav && nav.currentEntry ? nav.currentEntry.key : null);
  let shownKey = null;
  let traverseTo = null; // the key of the entry a Back or Forward is going to, until route() has been told
  let restoring = null; // the restore running: { cancel }
  const restoreState = { runs: 0, ended: 0, describe: null, find: null }; // for the tests: how many restores began and ended (running when they differ), and the control finder
  if (nav) {
    nav.addEventListener('navigate', (event) => {
      traverseTo = event.navigationType === 'traverse' && event.destination ? event.destination.key : null;
    });
  }
  const IDENTITY = ['key', 'teacher', 'finding', 'group', 'room', 'day', 'row', 'id'];
  // an id or a name made by uid() counts up with every draw, so after a re-mount it is another control's, or nobody's
  const lasting = (value) => (value && !value.startsWith('sv2-') ? value : '');
  const nameOf = (el) => lasting(el.getAttribute('name'));
  function describeControl(el) {
    if (!el || el === document.body || !(el instanceof Element) || !(main.contains(el) || inspector.contains(el))) return null;
    const label = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 120);
    // the row or item it is in, as that says which of many like it (every finding has a Show): its data attributes
    const holder = el.closest('tr, li');
    const data = {};
    for (const name of IDENTITY) if (el.dataset && el.dataset[name] !== undefined) data[name] = el.dataset[name];
    return { tag: el.tagName, id: lasting(el.id), name: nameOf(el), data, label, action: el.dataset ? el.dataset.action || '' : '', holder: holder ? JSON.stringify(holder.dataset) : '', inInspector: inspector.contains(el) };
  }
  const usable = (el) => !el.hidden && !el.closest('[hidden]') && !el.closest('[inert]');
  // the control, only when exactly one on the page is it: an id that lasts, else its name, its own data keys and its action in its row
  function findControl(found) {
    const scope = found.inInspector ? inspector : main;
    if (found.id) {
      const byId = Array.from(scope.querySelectorAll('[id]')).filter((el) => el.id === found.id && usable(el));
      return byId.length === 1 ? byId[0] : null;
    }
    const same = Array.from(scope.querySelectorAll(found.tag.toLowerCase())).filter((el) => {
      if (!usable(el)) return false;
      if (nameOf(el) !== found.name) return false;
      if ((el.dataset ? el.dataset.action || '' : '') !== found.action) return false;
      for (const name of IDENTITY) if ((el.dataset ? el.dataset[name] : undefined) !== found.data[name]) return false;
      const holder = el.closest('tr, li');
      if ((holder ? JSON.stringify(holder.dataset) : '') !== found.holder) return false;
      return (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 120) === found.label;
    });
    return same.length === 1 ? same[0] : null;
  }
  restoreState.describe = describeControl;
  restoreState.find = findControl;
  function leave(toKey) {
    if (shownKey === null || shownKey === toKey || current === null) return;
    left.delete(shownKey);
    left.set(shownKey, { scrollTop: main.scrollTop, focus: describeControl(document.activeElement) });
    if (left.size > LEFT_KEPT) left.delete(left.keys().next().value);
  }
  // A restore in progress is ended by the next route, by the reader's own wheel, key, pointer or touch, and by a focus that
  // moves to a control the restore did not move it to.
  function cancelRestore() {
    if (restoring) restoring.cancel();
  }
  // put back, after the section is drawn: the scroll at once and again once the page has laid out, the focus on the control
  // (a touch keeps the rule of no auto-focus, so only the scroll is put back there). It ends at a deadline of 1.5 s, or as soon as
  // the scroll and the focus have been where they should be for RESTORE_STEADY frames running.
  const RESTORE_MS = 1500;
  const RESTORE_STEADY = 8;
  function putBack(found) {
    cancelRestore();
    restoreState.runs += 1;
    let ended = false;
    let ours = false; // a focus the restore itself is making
    const events = ['wheel', 'keydown', 'pointerdown', 'touchstart'];
    const wantsFocus = Boolean(found.focus) && lastInput !== 'touch';
    const end = () => {
      if (ended) return;
      ended = true;
      restoreState.ended += 1;
      for (const name of events) window.removeEventListener(name, end, true);
      document.removeEventListener('focusin', moved, true);
      if (restoring === me) restoring = null;
    };
    const moved = () => {
      if (!ours) end();
    };
    const me = { cancel: end };
    restoring = me;
    for (const name of events) window.addEventListener(name, end, true);
    document.addEventListener('focusin', moved, true);
    const inPlace = () => Math.abs(main.scrollTop - found.scrollTop) <= 1 && (!wantsFocus || focusHeld);
    let focusHeld = false;
    const apply = () => {
      main.scrollTop = found.scrollTop;
      if (!wantsFocus || focusHeld) return;
      const control = findControl(found.focus);
      if (control) {
        ours = true;
        try {
          control.focus({ preventScroll: true });
        } finally {
          ours = false;
        }
        focusHeld = document.activeElement === control;
      }
    };
    // the section may lay out after it is drawn (a table of rows, a panel that comes after its data) and may move the scroll itself
    // (a phone brings a tab's own place into view): put back at once and again each frame, never against the reader's own scroll,
    // key or touch, and an interrupted frame stops before it applies anything
    const deadline = performance.now() + RESTORE_MS;
    let steady = 0;
    const restoreTick = () => {
      if (ended) return;
      apply();
      steady = inPlace() ? steady + 1 : 0;
      if (steady >= RESTORE_STEADY || performance.now() >= deadline) end();
      else requestAnimationFrame(restoreTick);
    };
    restoreTick();
  }

  function route() {
    const { id, rest } = parseHash(location.hash);
    const key = entryKey();
    const comingBack = key !== null && traverseTo === key;
    traverseTo = null;
    cancelRestore();
    if (SECTIONS.some((each) => each.id === id)) leave(key);
    const wanted = SECTIONS.find((each) => each.id === id);
    if (!wanted) {
      const last = SECTIONS.some((each) => each.id === device.lastSection) ? device.lastSection : 'building';
      history.replaceState(null, '', '#' + (id === '' ? last : 'building'));
      route();
      return;
    }
    closeMenu();
    const same = current && current.section === wanted;
    // A focus in the section or its inspector goes with them when they are
    // drawn again (a section's key, Back, a link inside the section), and the
    // keyboard would be left on the page's body, a Tab from the top. It goes
    // to the new section's surface instead (SV2-32h1).
    const held = current !== null && (main.contains(document.activeElement) || inspector.contains(document.activeElement));
    if (!same || !(current.view.route && current.view.route(rest))) {
      if (!same) {
        ctx.setSecondRow(null);
        ctx.setInspector(null);
      }
      // the view on screen leaves the page: it is told, so it can let go
      if (current && current.view.unmount) current.view.unmount();
      const view = wanted.mount(ctx, rest);
      current = { section: wanted, view };
      sectionHost.replaceChildren(view.element);
      if (!same) main.scrollTop = 0;
    }
    layout.dataset.section = wanted.id;
    layout.classList.toggle('surface__layout--page', wanted.page === true);
    main.setAttribute('aria-label', wanted.name);
    for (const link of rail.querySelectorAll('.rail__item')) {
      if (link.dataset.section === wanted.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    drawTitle();
    if (!same) {
      announcer.textContent = wanted.name;
      if (device.lastSection !== wanted.id) writeDevice({ lastSection: wanted.id });
    }
    shownKey = key;
    // the surface first: its focus is the restore's to move, not a focus that ends it
    if (held && (document.activeElement === null || document.activeElement === document.body)) placeFocus();
    const back = comingBack && !same ? left.get(key) : null;
    if (back) {
      left.delete(key);
      putBack(back);
    }
  }

  // ------------------------------------------------------------ shortcuts

  const shortcuts = createShortcuts({ blocked: dialogIsOpen });
  for (const each of SECTIONS) {
    shortcuts.add({ id: 'section-' + each.id, group: 'Sections', does: 'Open ' + each.name, key: each.key, run: () => navigate('#' + each.id) });
  }
  shortcuts.add({ id: 'undo', group: 'Anywhere', does: 'Undo the last change', chord: { key: 'z', mod: true }, textFields: false, run: undo });
  shortcuts.add({ id: 'redo', group: 'Anywhere', does: 'Redo what was undone', chord: { key: 'z', mod: true, shift: true }, textFields: false, run: redo });
  shortcuts.add({ id: 'redo-y', group: 'Anywhere', does: 'Redo what was undone', chord: { key: 'y', mod: true }, textFields: false, only: 'other', run: redo });
  shortcuts.add({ id: 'search', group: 'Anywhere', does: 'Go to the search box', chord: { key: 'f', mod: true }, run: () => searchInput.focus() });
  shortcuts.add({ id: 'search-slash', group: 'Anywhere', does: 'Go to the search box', key: '/', run: () => searchInput.focus() });
  import('./building/search.js').then((found) => found.attachSearch(searchInput, ctx)); // SV2-07: the results under the box
  shortcuts.add({ id: 'help', group: 'Anywhere', does: 'Open Help', key: '?', run: () => openHelp(document.activeElement === document.body ? helpButton : document.activeElement) });
  shortcuts.add({
    id: 'regions',
    group: 'Anywhere',
    does: 'Move between the rail, the top bar, the section and a message. Shift+F6 goes back',
    chord: { key: 'F6', shift: 'any' },
    run: (event) => cycleRegions(event.shiftKey),
  });
  shortcuts.add({ id: 'escape', group: 'Dialogs and menus', does: 'Close it, and go back to where you were', shown: 'Esc' });
  shortcuts.add({ id: 'field-enter', group: 'Fields', does: 'Keep what you typed. Leaving the field does the same', shown: 'Enter' });
  shortcuts.add({ id: 'field-escape', group: 'Fields', does: 'Put back what was there', shown: 'Esc' });
  // The dot on Schedule: the grid's staged edits belong to a project, so it
  // is drawn again when they change and when another project is opened.
  const railDot = rail.querySelector('.rail__dot');
  const drawRailDot = () => {
    railDot.hidden = !gridEditsPending(store.project.id);
  };
  watchGridEdits(drawRailDot);
  store.subscribe(drawRailDot);
  drawRailDot();

  // A section's own keys, so that Help lists them whichever section is open.
  ctx.shortcuts = shortcuts;
  for (const each of SECTIONS) if (each.start) each.start(ctx);

  // F6: the page's regions in order. The toast counts when one is showing.
  function cycleRegions(back) {
    const stops = [
      { has: (el) => rail.contains(el), go: () => rail.focus() },
      { has: (el) => topbar.contains(el), go: () => topbar.focus() },
      { has: (el) => main.contains(el) && !toastHost.contains(el), go: () => focusSurface() },
    ];
    if (!inspector.hidden) stops.push({ has: (el) => inspector.contains(el), go: () => inspector.focus() });
    if (toasts.showing) stops.push({ has: (el) => toastHost.contains(el), go: () => toasts.focus() });
    const at = stops.findIndex((stop) => stop.has(document.activeElement));
    const next = at === -1 ? (back ? stops.length - 1 : 0) : (at + (back ? -1 : 1) + stops.length) % stops.length;
    stops[next].go();
  }

  document.addEventListener('keydown', (event) => shortcuts.handle(event));

  // ------------------------------------------------------------ go

  function draw() {
    const now = store.project;
    applyTheme(now.settings.theme);
    drawSchool();
    drawHistory();
    drawTitle();
    started.update(now);
    if (current && current.view.update) current.view.update(now);
  }

  // Storage: the saved project goes into the store before the first draw,
  // and from here every change is saved (storage/session.js).
  ctx.storage = startStorage(ctx);
  await ctx.storage.ready;

  store.subscribe(draw);
  // The projects this device keeps: the chip and the title carry the label only above one.
  async function countProjects() {
    try {
      const kept = (await ctx.storage.projects.list()).length;
      if (kept === projectsKept) return;
      projectsKept = kept;
      drawSchool();
      drawTitle();
    } catch (error) { /* the chip stays as it is */ }
  }
  ctx.storage.subscribe((state, what) => {
    if (what === 'projects' || what === 'switched') countProjects();
  });
  await countProjects();
  window.addEventListener('hashchange', route);
  route();
  draw();
  // A question storage asked before anything was drawn (the start-up
  // recovery dialog) gave the focus back to the region, there being no
  // section yet: it goes on to the section's surface now (SV2-32h1), unless
  // the question was answered by a tap (SV2-32r).
  if (document.activeElement === main && lastInput !== 'touch') focusSurface();
  // A page opened by a switch of projects says so, in the status region, in a toast and (on the Project section) in the card.
  const arrived = openedSentences(ctx);
  if (arrived) {
    ctx.say(arrived.line);
    toast({ text: arrived.toast });
  }
  document.documentElement.dataset.ready = 'true';

  // For the tests and for the console.
  globalThis.sv2 = { store, navigate, shortcuts, ctx, storage: ctx.storage, restore: restoreState };
}

boot();
