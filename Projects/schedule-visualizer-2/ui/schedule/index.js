// The Schedule section: who is where, period by period. Sub-tabs across the
// top (Groups, Grid, Teachers, Subjects, Day, Duties, Calendar, Checks, Import), each with its
// own address (#schedule/groups and the rest), and the findings panel in the
// inspector beside all of them.
//
// A group has an address too, and so has a slot of it (address.js):
//
//   #schedule/groups/<groupId>
//   #schedule/groups/<groupId>/<dayTypeId>/<period>
//
// with the period counted from 0, as the model counts it. The slot's opens
// the Groups tab on that group (taking the filter off when the filter hides
// it), scrolls the period's row into view and puts the focus in its room
// field. A day type that is the same as another opens the row of the day it
// copies. With the group alone, the group is chosen. `#schedule/groups` with
// no group, or with one that is not in the project, is the list: on a phone,
// where the list and the editor take turns, the cards are shown, and the
// group that was chosen stays chosen. `slotHash` and `groupHash` write them.
//
// A tab is a module exporting
//
//   mount(env) -> { element, update(project) }
//
// `update` runs after every change to the project, and whenever something the
// tab shows is chosen (env.render). `env` is what a tab may use:
//
//   ctx            the shell's (store, toast, confirm, openDialog, navigate, announce, undo…)
//   view           what is chosen in this section, kept while the page is open:
//                  { groupId, filter, shown } and anything a tab adds
//   model()        the findings, arranged (model.js)
//   tab()          the id of the tab on screen
//   render(key)    draw again; `key` names the control to put focus on after
//   focusAfter(key) the same, for the drawing a change to the project brings
//   inspect()      draw the inspector's panel again, and nothing else (what is
//                  selected in a tab changed, and the tab has shown it itself)
//   side(node)     a part of the tab's own at the top of the inspector, above
//                  the findings (the calendar's panel); null takes it away
//
// A tab whose mount returns `unmount()` has it called when another tab, or
// another section, takes its place.
//
// Drawing again replaces the tab's elements, so every control that can hold
// focus carries a `data-key`, and focus goes back to the control with the same
// key. Drawing waits for a pointer that is down to come up, so the button
// under it is still there for its click.

import { h } from '../components/dom.js';
import { intro } from '../components/card.js';
import { tabs } from '../components/tabs.js';
import { periodWords } from '../components/words.js';
import { scheduleModel } from './model.js';
import { findingsPanel, SHEET as INSPECTOR_SHEET } from './checks.js';
import { mount as groups, matches as groupMatches, NARROW as GROUPS_NARROW, stepOffSpent, placeInHistory, openAddress } from './groups.js';
import { readAddress, slotHash } from './address.js';

// for a link into the section from another (Movement's "Fix it in the
// schedule"): the address, and the way to open it (groups.js)
export { slotHash, openAddress };
import { mount as grid, GRID_KEYS } from './grid/index.js';
import { mount as teachers } from './teachers.js';
import { mount as subjects } from './subjects.js';
import { mount as day } from './day.js';
import { mount as duties } from './duties.js';
import { mount as calendar, CALENDAR_KEYS } from './calendar.js';
import { mount as checks } from './checks.js';
import { mount as importTab } from './import/index.js';

export const SCHEDULE_TABS = [
  { id: 'groups', label: 'Groups', mount: groups },
  { id: 'grid', label: 'Grid', mount: grid },
  { id: 'teachers', label: 'Teachers', mount: teachers },
  { id: 'subjects', label: 'Subjects', mount: subjects },
  { id: 'day', label: 'Day', mount: day },
  { id: 'duties', label: 'Duties', mount: duties },
  { id: 'calendar', label: 'Calendar', mount: calendar },
  { id: 'checks', label: 'Checks', mount: checks },
  { id: 'import', label: 'Import', mount: importTab },
];

// The section's own stylesheet. index.html links it (with data-sheet, which
// is how it is found here), so this adds it only on a page that does not.
const SHEET = new URL('./schedule.css', import.meta.url).href;
function loadSheet() {
  if (document.querySelector('link[data-sheet="schedule"]')) return;
  document.head.append(h('link', { rel: 'stylesheet', href: SHEET, data: { sheet: 'schedule' } }));
}

// What is chosen here. It outlives a visit to another section.
const view = { groupId: null, filter: '', shown: null, folded: false, findingId: null };

// The walk results of the crowd model for the store's project: the engine
// client's (ui/engine-client.js, attached at boot), asked for once per state
// of the project. Until the answer for a change comes, the last answer stands,
// so the two walk checks do not blink off at every keystroke; the section is
// drawn again when the new answer differs, and reads as pending
// (`data-pending`) until then. Null where nothing is attached to work them
// out, or it failed: the walk checks then find nothing, and the Checks tab
// says so.
const walked = { project: null, walks: null, text: '', waiting: false };
function markWaiting() {
  const section = document.querySelector('.sch');
  if (section && walked.waiting) section.dataset.pending = 'true';
}
function walkResults(store) {
  if (!store.derived || !store.derived.engine) return null;
  const project = store.project;
  if (walked.project !== project) {
    walked.project = project;
    walked.waiting = true;
    const answer = (walks) => {
      // an answer for a state the project has left is not for the screen
      if (walked.project !== project || store.project !== project) return;
      walked.waiting = false;
      const text = walks ? JSON.stringify(walks) : '';
      const changed = text !== walked.text;
      if (changed) Object.assign(walked, { walks, text });
      const section = document.querySelector('.sch');
      if (live && changed) live.run();
      else if (section && !(live && live.waiting)) delete section.dataset.pending;
    };
    store.derived.results().then((result) => answer(result && result.walks ? result.walks : null), () => answer(null));
  }
  // the section may not be on the page yet when it first asks
  if (walked.waiting) Promise.resolve().then(markWaiting);
  return walked.walks;
}

// One watch on the pointer for the whole page: `live` is the section on screen.
let live = null;
let pointerDown = false;
function settle() {
  pointerDown = false;
  if (live && live.waiting) setTimeout(() => live && live.run(), 0);
}
function watchPointer() {
  if (watchPointer.done) return;
  watchPointer.done = true;
  // The Groups tab's list and editor take turns on a phone, the inspector
  // says which, and the grid hides its field columns there: all are drawn
  // again when that width is crossed. Each drawing leaves the width it was
  // made for on the section (`data-narrow`), so a drawing that came between
  // the window changing and the browser saying so is not made twice, and a
  // test can wait for the one that counts.
  //
  // Crossing to narrow, the address becomes what the view is: a group chosen
  // on a wide screen (a phone on its side) has written no address, and
  // turned upright its editor is a place above the list, so Back is the list
  // and not the way out of the section (DECISIONS 2026-10-12 14:47).
  window.matchMedia(GROUPS_NARROW).addEventListener('change', (event) => {
    if (live && event.matches) live.placeInHistory();
    if (live && live.narrow() !== event.matches) live.redraw();
  });
  // beside the Checks tab the inspector says where the list is, which is
  // another place once the inspector is a sheet
  window.matchMedia(INSPECTOR_SHEET).addEventListener('change', () => {
    if (live) live.inspect();
  });
  // Forward onto the entry a gone group left (groups.js, `toList`) is a step
  // to the list's address from the list's address, which no `hashchange`
  // reports: the step back to the list is taken here.
  window.addEventListener('popstate', () => {
    if (live) stepOffSpent();
  });
  document.addEventListener('pointerdown', () => {
    pointerDown = true;
  }, true);
  document.addEventListener('pointerup', settle, true);
  document.addEventListener('pointercancel', settle, true);
}

function tabId(rest) {
  const first = String(rest || '').split('/')[0];
  return SCHEDULE_TABS.some((tab) => tab.id === first) ? first : 'groups';
}

// Take what an address of the Groups tab says into `view`: the group, and
// the slot to show when it names one; or, with no group in it that the
// project has, the list. Another tab's address changes nothing here. True
// when it named a group.
function takeAddress(project, rest) {
  if (tabId(rest) !== 'groups') return false;
  const { group, slot } = readAddress(project, rest);
  if (!group) {
    view.folded = false;
    return false;
  }
  view.groupId = group.id;
  view.folded = true;
  if (!groupMatches(group, view.filter)) view.filter = '';
  view.shown = slot ? { groupId: group.id, dayTypeId: slot.dayTypeId, period: slot.period, fresh: true } : null;
  return true;
}

export const section = {
  id: 'schedule',
  label: 'Schedule',
  name: 'Schedule',
  key: '2',
  icon: 'schedule',
  // Once, before anything is mounted: the grid's keys go on the shell's list,
  // so Help has them whichever section is open.
  start(ctx) {
    for (const key of GRID_KEYS) ctx.shortcuts.add({ id: key.id, group: 'Schedule grid', does: key.does, shown: key.shown });
    for (const key of CALENDAR_KEYS) ctx.shortcuts.add({ id: key.id, group: 'Schedule calendar', does: key.does, shown: key.shown });
  },
  mount(ctx, rest) {
    loadSheet();
    watchPointer();
    // a page loaded onto the entry a gone group left: to the list under it
    stepOffSpent();
    takeAddress(ctx.store.project, rest);
    let panel = null;
    let timer = null;
    let wantFocus = null;

    const env = {
      ctx,
      view,
      model: () => scheduleModel(ctx.store.project, walkResults(ctx.store)),
      tab: () => strip.selected,
      render(key) {
        if (key) wantFocus = key;
        schedule();
      },
      focusAfter(key) {
        wantFocus = key;
      },
      inspect: () => inspect(),
      side(node) {
        if (node) sideSlot.replaceChildren(node);
        else sideSlot.replaceChildren();
        sideSlot.hidden = !node;
      },
    };
    // the inspector: a tab's own part (env.side), then the findings
    const sideSlot = h('div', { class: 'sch-side', hidden: true });

    const strip = tabs({
      label: 'Parts of the schedule',
      selected: tabId(rest),
      onSelect: (id) => ctx.navigate('#schedule/' + id),
      items: SCHEDULE_TABS.map((tab) => ({
        id: tab.id,
        label: tab.label,
        panel: () => {
          // the tab that was on screen leaves the page
          if (panel && typeof panel.unmount === 'function') panel.unmount();
          panel = tab.mount(env);
          panel.element.dataset.tab = tab.id;
          return panel.element;
        },
      })),
    });
    const findings = findingsPanel(env);
    // the inspector's element holds the tab's part and the findings; its
    // update draws the findings again
    const inspector = { element: h('div', { class: 'sch-inspector' }, sideSlot, findings.element), update: (project) => findings.update(project) };
    const words = periodWords(ctx.store.project.settings);
    const element = h('div', { class: 'sch' },
      intro({
        headline: 'This is the schedule.',
        first: 'It says which room each group is in, ' + words.one + ' by ' + words.one + '. Add teachers, then groups.',
      }),
      strip.element);
    ctx.setInspector(inspector.element);
    // Under 900 px the tabs are a row that scrolls sideways (schedule.css):
    // the tab chosen is brought into view, and so is each one the arrow keys
    // move to (they focus it, which scrolls it in). Only the row is moved,
    // sideways: this runs a frame after the draw, and a reader who has scrolled
    // the page in that frame is not taken back up to the tabs (SV2-172).
    const showTab = () => {
      const chosen = strip.element.querySelector('.tabs__tab[aria-selected="true"]');
      const row = chosen && chosen.closest('.tabs__list');
      if (!row || !window.matchMedia(INSPECTOR_SHEET).matches) return;
      const tab = chosen.getBoundingClientRect();
      const frame = row.getBoundingClientRect();
      if (tab.left < frame.left) row.scrollLeft += tab.left - frame.left;
      else if (tab.right > frame.right) row.scrollLeft += tab.right - frame.right;
    };
    requestAnimationFrame(showTab);
    // the tab and the inspector have just been drawn, for this width
    element.dataset.narrow = String(window.matchMedia(GROUPS_NARROW).matches);

    function keyOf(node) {
      const holder = node && node.closest ? node.closest('[data-key]') : null;
      return holder && (element.contains(holder) || inspector.element.contains(holder)) ? holder.dataset.key : null;
    }

    // What each text field held when the focus came to it. A redraw carries
    // text over to the new field only when it differs from this: when it was
    // typed. Text that is there because the project changed under the field
    // (an undo, a change made elsewhere) is the old drawing, not typing, and
    // carrying it would have the field commit it over the change when left.
    const drawn = new WeakMap();
    const noteDrawn = (event) => {
      const target = event.target;
      if (target && target.tagName === 'INPUT' && ['text', 'search'].includes(target.type)) drawn.set(target, target.value);
    };
    element.addEventListener('focusin', noteDrawn);
    inspector.element.addEventListener('focusin', noteDrawn);

    function find(key) {
      const escaped = CSS.escape(key);
      return element.querySelector('[data-key="' + escaped + '"]') || inspector.element.querySelector('[data-key="' + escaped + '"]');
    }

    function run() {
      timer = null;
      handle.waiting = false;
      if (!element.isConnected) return;
      if (pointerDown) {
        handle.waiting = true;
        return;
      }
      delete element.dataset.pending;
      const active = document.activeElement;
      const inSection = element.contains(active);
      const inInspector = inspector.element.contains(active);
      const had = keyOf(active);
      // Text being typed goes with the focus. (Taking the old field away
      // makes it commit, as leaving it does; text it could not keep, a taken
      // name or half a room number, is put in the new field to be fixed.)
      const field = had && active.tagName === 'INPUT' && ['text', 'search'].includes(active.type);
      const typing = field && (!drawn.has(active) || drawn.get(active) !== active.value);
      const typed = typing ? active.value : null;
      const held = field ? active.value : null;
      const caret = field ? [active.selectionStart, active.selectionEnd] : null;
      // A picker with its list open hands over the option the arrow keys
      // highlighted, or that none was (`picker:resume`): a room picker's by
      // its room (room-picker.js), any other picker's by its option's id
      // (components/picker.js, a slot's Teacher, a teacher's Add a room). One
      // with nothing to pick has no list open: the line beside it that says so
      // (emptyNote) stands for it, and is handed over the same way.
      const line = field && active.getAttribute('aria-controls') ? document.getElementById(active.getAttribute('aria-controls') + '-none') : null;
      const listed = field && active.getAttribute('role') === 'combobox' && (active.getAttribute('aria-expanded') === 'true' || Boolean(line && !line.hidden));
      const lit = listed && active.getAttribute('aria-activedescendant') ? document.getElementById(active.getAttribute('aria-activedescendant')) : null;
      const resume = listed ? { room: lit ? lit.dataset.room : null, id: lit && lit.dataset.id !== undefined ? lit.dataset.id : null } : null;
      // the focus on a room picker's link to the building, which is in the
      // line under the field while its list is open: the new field's list is
      // opened for it, so the link is there to take the focus back
      const linkOf = had && active.tagName === 'A' && /:building$/.test(had) ? had.replace(/:building$/, '') : null;
      // A room picker being typed in is handed over, not left: taking it
      // away must not commit half a number ("10" kept as typed, then Room
      // 101 picked in the new field, two changes for one). If the drawing
      // has no field for it, it is left after all (below), as a field is.
      const handed = field && active.getAttribute('role') === 'combobox' ? active : null;
      if (handed) handed.dispatchEvent(new CustomEvent('picker:handover'));
      const leaveHanded = () => {
        if (handed) handed.dispatchEvent(new CustomEvent('picker:leave'));
      };
      // The focus put on `target`, the control the drawing has in its place
      // or the one asked for. Typed text, its caret and an open list's
      // highlight go over to the field drawn in place of the one they were
      // in; a control that was asked for has its text selected, ready to be
      // typed over.
      const takeOver = (target, asked, how) => {
        if (document.activeElement !== target) target.focus(how);
        const text = target.tagName === 'INPUT' && ['text', 'search'].includes(target.type);
        if (text && asked) {
          target.select();
        } else if (text && typing) {
          if (target.value !== typed) {
            target.value = typed;
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
          target.setSelectionRange(caret[0], caret[1]);
        } else if (text && caret && target.value === held) {
          // nothing was typed and nothing changed under it: the caret stays
          target.setSelectionRange(caret[0], caret[1]);
        }
        // the list goes on only in the field drawn in place of the one whose
        // list was open, never in a field that was asked for instead
        if (resume && target === find(had) && target === document.activeElement && target.getAttribute('role') === 'combobox') {
          target.dispatchEvent(new CustomEvent('picker:resume', { detail: resume }));
        }
      };
      const project = ctx.store.project;
      element.dataset.narrow = String(window.matchMedia(GROUPS_NARROW).matches);
      panel.update(project);
      inspector.update(project);

      const fresh = view.shown && view.shown.fresh;
      const marked = fresh ? element.querySelector('[data-shown="true"]') : null;
      if (fresh) view.shown.fresh = false;
      if (marked) {
        marked.scrollIntoView({ block: 'center' });
        const first = marked.querySelector('input, select, button');
        wantFocus = null;
        // the slot's first control is the field the focus was in, drawn
        // again: it is handed over as below, text, caret and highlight
        if (first && first === find(had)) {
          takeOver(first, false, { preventScroll: true });
          return;
        }
        leaveHanded();
        if (first) first.focus({ preventScroll: true });
        return;
      }
      const owner = linkOf ? find(linkOf) : null;
      if (owner) owner.dispatchEvent(new CustomEvent('picker:resume', { detail: { room: null } }));
      const asked = wantFocus && wantFocus !== had ? find(wantFocus) : null;
      const target = asked || (had && find(had));
      wantFocus = null;
      if (!target || target !== find(had)) leaveHanded();
      if (target) {
        takeOver(target, Boolean(asked));
      } else if (had && inSection) {
        element.querySelector('[role="tabpanel"]').focus();
      } else if (had && inInspector) {
        document.getElementById('inspector').focus();
      }
    }

    // `data-pending` is on the section from a change until it is drawn.
    function schedule() {
      element.dataset.pending = 'true';
      if (timer === null) timer = setTimeout(run, 0);
    }

    // The inspector's panel drawn again, and nothing else. Its controls are
    // new ones, so the focus that was on one goes to the control with the
    // same key, as run() does for a whole drawing, and never to the page.
    // Crossing 900 px the inspector becomes a sheet that starts shut: then
    // the focus goes to the button that opens it, as when the sheet is shut
    // by hand with the focus inside (ui/app.js), or to the inspector.
    function inspect() {
      const active = document.activeElement;
      const inside = inspector.element.contains(active);
      const had = inside ? keyOf(active) : null;
      inspector.update(ctx.store.project);
      if (!inside || inspector.element.contains(document.activeElement)) return;
      const seen = (el) => Boolean(el) && el.getClientRects().length > 0;
      const target = had ? inspector.element.querySelector('[data-key="' + CSS.escape(had) + '"]') : null;
      const toggle = document.getElementById('inspector-toggle');
      if (seen(target)) target.focus();
      else if (seen(toggle)) toggle.focus();
      else document.getElementById('inspector').focus();
    }

    // The Groups tab's address made what the view is, on a phone: a chosen
    // group's editor above the list, or the list (groups.js, `placeInHistory`).
    const handle = { run, waiting: false, redraw: schedule, narrow: () => element.dataset.narrow === 'true', inspect, placeInHistory: () => placeInHistory(ctx, view, strip.selected) };
    live = handle;
    // an address that named a slot: its row is scrolled to once this is on the page
    if (view.shown && view.shown.fresh) schedule();

    return {
      element,
      update() {
        schedule();
      },
      // the section leaves the page: nothing outside it (a window crossing
      // 640 or 900 px, a walk answer) reaches this drawing again
      unmount() {
        if (panel && typeof panel.unmount === 'function') panel.unmount();
        if (live === handle) live = null;
        if (timer !== null) clearTimeout(timer);
        timer = null;
      },
      // the same section, another tab
      route(next) {
        const chosen = () => JSON.stringify([view.groupId, view.folded, view.filter, view.shown]);
        const was = chosen();
        takeAddress(ctx.store.project, next);
        const same = strip.selected === tabId(next);
        strip.select(tabId(next));
        if (!same) requestAnimationFrame(showTab);
        // A tab that was just put up has drawn itself. The same tab is drawn
        // when the address chose something else in it, and any tab when
        // there is a slot to show (and scroll to). An address that says what
        // is already chosen draws nothing: on a phone the Groups tab writes
        // its address after it has drawn (groups.js), and a second drawing
        // would take the page from under a finger that has just tapped.
        if ((same && chosen() !== was) || (view.shown && view.shown.fresh)) schedule();
        else inspect();
        return true;
      },
    };
  },
};
