// The Grid tab: every group at once, like a spreadsheet. Rows are groups,
// under a heading for each grade; columns are the periods of each day type.
// What a tab of the schedule is, is said at the top of ui/schedule/index.js.
//
// The rows are the groups, the teachers or the rooms (SV2-155). All three are
// edited: a slot of the Teachers or Rooms rows is turned into the groups' own
// slots by engine/grid-across.js, so one bar, one Apply and one undo step
// cover the three together.
//
// Edits here are staged: nothing reaches the schedule until Apply, which is
// one step for undo (engine/actions.js applyGridEdits). The bar across the
// top says what is waiting. Staged edits are kept while the page is open
// (staged.js), so leaving the tab or the section loses nothing, and closing
// the page with edits waiting asks first.
//
// For the shell, which does not use them yet:
//   gridEditsPending(projectId)   are there edits waiting, for the dot on the
//                                 Schedule item of the rail
//   watchGridEdits(fn)            fn(projectId, pending) when that changes
//   GRID_KEYS                     the grid's keys, for Help

import { h, uid } from '../../components/dom.js';
import { choice } from '../../components/choice.js';
import { openMenu } from '../../components/menu.js';
import { isEditing, IS_MAC } from '../../components/shortcuts.js';
import { periodWords, list } from '../../components/words.js';
import { applyGridEdits, makeOwnCopy } from '../../../engine/actions.js';
import { ownDayTypes, isOwnCopy, effectiveDayType } from '../../../engine/day-types.js';
import { allRooms } from '../../../engine/schema.js';
import { fill, apply, button, keyed, emptyState, roomLabel } from '../common.js';
import { draftFor, gridEditsPending, anyGridEditsPending, preview, payloadOf, touch, discard, remember, saying, lastSaid, stageLost, lostOf, takeBack, putBack, forgetSteps, stageSlot, stageField, stageAdd, stageRemove, stageKeep } from './staged.js';
import { sheetModel, namesOf, newGroup } from './model.js';
import { sheet as makeSheet, cellKey } from './sheet.js';
import { acrossModel, runAcross, wordsFor, lossList, stillLost, capText, plain, followersLeft } from './across.js';
import { printButtons, buttonLabel } from '../../prints/index.js';
import { readGridDay, writeGridDay } from '../../../storage/device.js';
import { printButton } from '../../components/print-preview.js';

export { gridEditsPending, watchGridEdits } from './staged.js';

const MOD = IS_MAC ? '⌘' : 'Ctrl+';

// A box of the grid is a slot, never a cell: spec 2's cell is a floor's.
export const GRID_KEYS = [
  { id: 'grid-arrows', does: 'Move from slot to slot in the grid', shown: 'Arrows' },
  { id: 'grid-select', does: 'Select a block of slots', shown: 'Shift+Arrows' },
  { id: 'grid-edit', does: 'Edit the slot, keeping what it holds', shown: 'Enter, F2' },
  { id: 'grid-escape', does: 'Leave the slot as it was', shown: 'Esc' },
  { id: 'grid-copy', does: 'Copy the selected slots, for the grid or a spreadsheet', shown: MOD + 'C' },
  { id: 'grid-paste', does: 'Paste slots from the grid or a spreadsheet', shown: MOD + 'V' },
  { id: 'grid-fill', does: 'Fill down from the top row of the selection, in the Groups rows (the Teachers and Rooms rows say it is not for them)', shown: MOD + 'D' },
  { id: 'grid-clear', does: 'Empty the selected slots', shown: 'Delete' },
];

// The grid's Day type choice (DESIGN 11.6): 'all', or one day type with its
// own classes. This device's choice when it is still one; otherwise "All"
// with two day types of their own or fewer, the first one with more.
export function gridDayOf(project, kept) {
  const own = ownDayTypes(project);
  if (kept === 'all' || own.some((dayType) => dayType.id === kept)) return kept;
  return own.length <= 2 ? 'all' : own[0].id;
}

const ROWS = [
  { value: 'groups', label: 'Groups' },
  { value: 'teachers', label: 'Teachers' },
  { value: 'rooms', label: 'Rooms' },
];

const SHEET = new URL('./grid.css', import.meta.url).href;
function loadSheet() {
  if (document.querySelector('link[data-sheet="grid"]')) return;
  document.head.append(h('link', { rel: 'stylesheet', href: SHEET, data: { sheet: 'grid' } }));
}

// One watch on the clipboard and on the page closing, for whichever grid is
// on screen.
let live = null;
function current() {
  return live && live.element.isConnected ? live : null;
}
function watchPage() {
  if (watchPage.done) return;
  watchPage.done = true;
  document.addEventListener('copy', (event) => {
    const grid = current();
    if (!grid || !grid.sheet().has(document.activeElement)) return;
    const text = grid.sheet().copy();
    if (text === null) return;
    event.preventDefault();
    // false: nothing to copy, said so; the clipboard keeps what it held
    if (text === false) return;
    event.clipboardData.setData('text/plain', text);
  });
  document.addEventListener('cut', (event) => {
    const grid = current();
    if (!grid || !grid.sheet().has(document.activeElement)) return;
    const text = grid.sheet().copy();
    if (text === null) return;
    event.preventDefault();
    if (text === false) return;
    event.clipboardData.setData('text/plain', text);
    grid.sheet().clear();
  });
  document.addEventListener('paste', (event) => {
    const grid = current();
    if (!grid || !event.clipboardData) return;
    const active = document.activeElement;
    // on a cell; or anywhere in an empty grid that is not a field, since
    // there is no cell there yet to be on
    if (!grid.sheet().has(active) && !(grid.empty() && !isEditing(active) && !document.querySelector('dialog[open]'))) return;
    event.preventDefault();
    grid.sheet().paste(event.clipboardData.getData('text/plain'));
  });
  // (A phone turned on its side crosses the width at which columns hide. The
  // section draws its tab again then, ../index.js, and the sheet puts the
  // cursor in a column that is still in sight.)
  window.addEventListener('beforeunload', (event) => {
    if (!anyGridEditsPending()) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

export function mount(env) {
  const { ctx, view } = env;
  loadSheet();
  watchPage();
  // `fields`: are Grade, Head count and Colour shown on a narrow screen. Kept
  // while the page is open, like the cursor.
  if (!view.grid) view.grid = { rows: 'groups', at: null, anchor: null, fields: false, day: null, dayName: null, gone: null };
  const state = view.grid;
  // words about an Apply belong to the visit that said them
  state.applied = null;
  state.undoneApply = null;
  // the cursor of each of the other two sets of rows, kept like the Groups one
  if (!state.across) state.across = { teachers: { at: null, anchor: null, fields: false }, rooms: { at: null, anchor: null, fields: false } };
  // this device's Day type, read once a visit; the page's when it keeps none
  try {
    const kept = readGridDay();
    if (kept !== null) state.day = kept;
  } catch (error) {
    // nothing kept on this device: the page's choice stands
  }
  // The day types whose periods are columns now.
  const shownIds = (project) => {
    const day = gridDayOf(project, state.day);
    return day === 'all' ? ownDayTypes(project).map((dayType) => dayType.id) : [day];
  };
  // The day types the Teachers and Rooms rows show: every one under All, a
  // day type that follows another greyed, since its slots are the other's.
  const shownAcross = (project) => {
    const day = gridDayOf(project, state.day);
    return day === 'all' ? project.dayTypes.map((dayType) => dayType.id) : [day];
  };
  // The Day type this device chose can stop being one: deleted, or made the
  // same as another day type. The choice is then cleared (here and on the
  // device) and the hint line says what the grid shows instead, until a Day
  // type is chosen again.
  const settleDay = (project) => {
    // The hint is about a day type (`goneId`): when it is its own again (Undo
    // brought it back) there is nothing left to say. The device's choice stays
    // cleared, so the grid does not jump back to it.
    if (state.gone && state.goneId && ownDayTypes(project).some((dayType) => dayType.id === state.goneId)) {
      state.gone = null;
      state.goneId = null;
    }
    const kept = state.day;
    if (kept === null || kept === 'all') return;
    const own = ownDayTypes(project).find((dayType) => dayType.id === kept);
    if (own) {
      state.dayName = own.name;
      return;
    }
    const was = project.dayTypes.find((dayType) => dayType.id === kept);
    const shown = gridDayOf(project, null);
    const instead = shown === 'all' ? 'every day type' : ownDayTypes(project).find((dayType) => dayType.id === shown).name;
    const name = was ? was.name : state.dayName;
    const sentence = was ? name + ' is now the same as ' + effectiveDayType(project, was.id).name : (name ? name + ' was deleted' : 'The day type chosen here was deleted');
    state.gone = sentence + ', so the grid shows ' + instead + '.';
    state.goneId = kept;
    state.day = null;
    state.dayName = null;
    try {
      writeGridDay('');
    } catch (error) {
      // the page has already let go of it
    }
    ctx.announce(state.gone);
  };

  const element = h('div', { class: 'grd' });
  const status = h('p', { class: 'grd-status' });
  let model = null;
  let editNext = null;

  const projectId = () => ctx.store.project.id;
  let drawn = null;

  // A sentence is text, or a list of text and { name } (across.js): what a
  // user typed is drawn as it was typed, never as markup.
  function say(text) {
    if (Array.isArray(text)) {
      status.replaceChildren(...text.map((part) => (typeof part === 'string' ? part : h('bdi', null, part.name))));
      ctx.announce(plain(text));
      return;
    }
    status.textContent = text;
    ctx.announce(text);
  }

  // The bar's note. Two persistent nodes, drawn into each bar and changed in
  // place: a refusal comes during a blur or a pointerdown (typing a bad group
  // and pressing Apply), and a bar drawn again then would take the button
  // from under the press. What the edits lost is the draft's (staged.js:
  // lost), so it stays while the draft does; a refusal is said of one edit and
  // goes with it.
  let refusal = null;
  // the schedule as the staged edits leave it, as last drawn: what the bar's loss is checked against
  const shown = { project: ctx.store.project, refused: false };
  const dotEl = document.createTextNode('');
  const lostEl = h('span', { class: 'grd-bar__note', data: { kind: 'lost' }, hidden: true });
  const gapEl = document.createTextNode('');
  const refusedEl = h('span', { class: 'grd-bar__note', data: { kind: 'refused' }, hidden: true });

  // A pointer that is down holds the bar's note still: a refusal comes during
  // the blur of the field the press leaves, and a note that grows (a long
  // sentence on a phone is several lines) would carry Apply and Discard down
  // from under the finger. The note is painted when the press is over, a
  // moment after its click (SV2-158c). A tap of a finger lets go before its
  // mousedown (the blur) and its click come, so it holds on through them, and
  // a tap that makes no click is let go of after TAP_CLICK (SV2-158d). A press
  // that never says it is over (a release outside the window, a menu) is let
  // go of after PRESS_LONGEST.
  const TAP_CLICK = 400;
  const PRESS_LONGEST = 3000;
  let pressed = false;
  let pressOnLink = false;
  let owed = false;
  let clearOwed = false;
  // (and whether what is owed is to bring an edit that was just opened into sight)
  let bringOwed = false;
  const downs = new Set();
  let letGoTimer = 0;
  let longestTimer = 0;
  const pressing = () => pressed;
  const hold = (event) => {
    pressed = true;
    pressOnLink = Boolean(event.target && event.target.closest && event.target.closest('a'));
    // (a release timed by an earlier press does not end this one)
    clearTimeout(letGoTimer);
    clearTimeout(longestTimer);
    longestTimer = setTimeout(letGo, PRESS_LONGEST);
  };
  function letGo() {
    clearTimeout(letGoTimer);
    clearTimeout(longestTimer);
    pressed = false;
    downs.clear();
    const clearing = clearOwed && !pressOnLink;
    clearOwed = false;
    const bring = bringOwed;
    bringOwed = false;
    for (const each of Object.values(sheets)) each.giveBack();
    if (!element.isConnected) return;
    if (owed) paintNote();
    // (a press on a name does not scroll: sheet.js goTo)
    if (clearing) activeSheet().clearLater(bring);
  }
  const letGoIn = (ms) => {
    clearTimeout(letGoTimer);
    letGoTimer = setTimeout(letGo, ms);
  };
  const onDown = (event) => {
    downs.add(event.pointerId);
    hold(event);
  };
  const onMouseDown = (event) => {
    hold(event);
    // a tap's: the finger is up already
    if (downs.size === 0) letGoIn(TAP_CLICK);
  };
  const onUp = (event) => {
    downs.delete(event.pointerId);
    // (a cancel is a swipe the page has taken over: the finger is still down and scrolling)
    if (event.type === 'pointercancel') clearOwed = false;
    if (!pressed || downs.size > 0) return;
    // (a mouse's click comes in the task of the release: a timer of 0 is after it)
    letGoIn(event.type === 'pointerup' && event.pointerType !== 'mouse' ? TAP_CLICK : 0);
  };
  const onClick = () => {
    if (pressed && downs.size === 0) letGoIn(0);
  };
  const PRESS_EVENTS = [['pointerdown', onDown], ['mousedown', onMouseDown], ['pointerup', onUp], ['pointercancel', onUp], ['click', onClick]];
  for (const [type, fn] of PRESS_EVENTS) document.addEventListener(type, fn, true);

  // `force`: the bar is being drawn, and what it shows is what is true now.
  function paintNote(force) {
    if (pressing() && !force) {
      owed = true;
      return;
    }
    owed = false;
    // A refused draft leaves the schedule as it is, so what its edits lost
    // cannot be read off it: the loss is said as it is staged (reconcile in
    // staged.js has dropped the ones no staged edit holds any more).
    const lost = capText((shown.refused ? lostOf(projectId()) : stillLost(shown.project, lostOf(projectId()))).map((each) => each.text));
    lostEl.hidden = lost === '';
    lostEl.replaceChildren(...(lost === '' ? [] : [h('strong', null, 'Lost: '), lost]));
    refusedEl.hidden = !refusal;
    refusedEl.replaceChildren(...(refusal ? [h('strong', null, 'Not taken: '), refusal.text] : []));
    gapEl.data = lost !== '' && refusal ? ' ' : '';
    // the count's sentence ends where the note begins
    const before = dotEl.previousSibling ? dotEl.previousSibling.data : '';
    dotEl.data = lost === '' && !refusal ? '' : /[.!?]$/.test(before) ? ' ' : '. ';
  }

  // A refusal's words, on the bar beside the count and (where the sheet or
  // across() said them) on the line.
  function refuse(text) {
    refusal = { text };
    paintNote();
  }

  // Take a refusal off the line and the bar: its edit is over. A line that is
  // another sentence by now stays.
  function relent() {
    // what a field said of itself (no group matches, a Groups cell refused) goes with the edit
    if (editorSaid !== null) {
      if (status.textContent === editorSaid) status.textContent = '';
      editorSaid = null;
    }
    if (!refusal) return;
    if (status.textContent === refusal.text) status.textContent = '';
    refusal = null;
    paintNote();
  }

  // A sentence the open field said of itself, on the line: no group matches
  // what is typed, or a cell of the Groups rows refused its text. It is the
  // field's, so it goes when the edit ends (relent) or the project changes.
  let editorSaid = null;
  function sayEditor(text) {
    say(text);
    editorSaid = text;
  }

  // Escape takes the words off the line and a refusal off the bar (nothing is
  // announced: it is taking away, not saying). What the edits lost stays: it
  // is still staged.
  function hush() {
    status.textContent = '';
    editorSaid = null;
    refusal = null;
    paintNote();
  }

  // What a step of the Groups rows did, for an Undo or Redo to name when the
  // edit was staged without a sentence of its own: "6B’s colour is now #0a0b0c".
  function stepWords(ops) {
    if (ops.length !== 1 || !model) return ops.length + ' changes in the grid';
    const [op] = ops;
    const row = model.rows.find((each) => each.id === op.groupId);
    const who = row ? row.group.name : op.op === 'add' ? op.group.name : 'A group';
    if (op.op === 'add') return 'Added ' + who;
    if (op.op === 'field') return who + '’s ' + (FIELD_WORDS[op.field] || op.field) + ' is now ' + (op.value === '' ? 'empty' : op.value);
    const column = model.columns.find((each) => each.kind === 'slot' && each.dayTypeId === op.dayTypeId && each.period === op.period);
    const room = op.fields && (op.fields.roomText || (op.fields.room ? roomOf(op.fields.room) : ''));
    return who + '’s room' + (column ? ' in ' + column.label : '') + (room === undefined ? ' changed' : room === '' ? ' is now empty' : ' is now ' + room);
  }
  const FIELD_WORDS = { name: 'name', grade: 'grade', headCount: 'head count', colour: 'colour' };
  const roomOf = (id) => {
    const found = model.after ? allRooms(model.after).find((each) => each.id === id) : null;
    return found ? found.number : '';
  };

  const textOf = (said) => (Array.isArray(said) ? plain(said) : said);
  const withoutTail = (text) => text.replace(/ It is not applied yet\.$/, '');

  // `lost`: what the edit took away, a sentence each, for the draft to keep
  // (the bar says it). `undone`: what an Undo of this step names, when that is
  // not the sentence said (a hint that follows it, "Type its name.", is not
  // part of what was done).
  function stage(ops, said, lost, undone) {
    const id = projectId();
    relent();
    if (ops.length > 0) {
      remember(id);
      saying(id, undone || (said ? withoutTail(textOf(said)) : stepWords(ops)));
      if (lost && lost.length > 0) stageLost(id, lost, ctx.store.project);
      for (const op of ops) {
        if (op.op === 'add') stageAdd(id, { ...op.group });
        else if (op.op === 'field') stageField(id, op.groupId, op.field, op.value);
        else stageSlot(id, op.groupId, op.dayTypeId, op.period, op.fields);
      }
      touch(id);
    }
    // an edit with no sentence of its own leaves no old one on the line
    if (said) say(said);
    else status.textContent = '';
    env.render();
  }

  // The sentence for an edit the schedule would not take while the draft
  // stands refused: the bar's own (an edit is worked out against what the
  // draft leaves, which a refused draft leaves unknown).
  function whileRefused(staged) {
    return 'Not applied yet: ' + staged.text + '. ' + staged.refusal + ' Fix that, or Discard, before changing the schedule here.';
  }

  // One edit of the Teachers or Rooms rows: `cells` (across.js) worked out by
  // engine/grid-across.js against the schedule as the staged edits leave it,
  // each after the ones before it, and staged as ONE step (`stage` remembers
  // once), so one Ctrl+Z takes back all of it and one Apply is one undo step
  // with the Groups rows' edits. `how`: 'edit' (typed, the field is still
  // open to be fixed when it is refused), 'paste' or 'delete'. Returns
  // { ok, why }.
  function across(cells, how, extra) {
    const project = ctx.store.project;
    const staged = preview(project, project.id, ctx);
    const refused = (why) => {
      // a field open under the slot says it there (and the line says it too);
      // the rest say it on the line. The bar keeps it beside its count, so a
      // refusal is never only "2 groups changed" (DESIGN 17.7 item 1). The bar
      // is changed in place: this runs during a blur, and the press that
      // caused it must still find its button.
      if (how !== 'edit') say(why);
      refuse(why);
      return { ok: false, why };
    };
    if (staged.refusal) return refused(whileRefused(staged));
    const block = runAcross(staged.project, cells);
    if (block.refused) return refused(block.refused);
    const n = block.slots.length;
    const count = (k) => k + (k === 1 ? ' slot' : ' slots');
    const lead = how === 'paste' ? 'Pasted ' + count(cells.length) + '. ' : how === 'delete' ? 'Emptied ' + count(cells.length) + '. ' : '';
    const notes = extra && extra.skipped > 0 ? ' ' + count(extra.skipped) + ' of the block fell on the name or the duties and ' + (extra.skipped === 1 ? 'was' : 'were') + ' left out.' : '';
    const left = extra && extra.followers && extra.followers.length > 0 ? ' ' + followersLeft(staged.project, extra.followers) + '.' : '';
    const run = extra && extra.runOff > 0 ? ' ' + count(extra.runOff) + ' ran past the table’s end and ' + (extra.runOff === 1 ? 'was' : 'were') + ' left out.' : '';
    if (n === 0) {
      relent();
      say(lead + 'Nothing changed: it is already so.' + notes + run + left);
      return { ok: true, why: null, staged: false };
    }
    const lost = lossList(staged.project, block, cells);
    const words = wordsFor(staged.project, block, cells, how === 'edit' ? 3 : 4);
    const said = [lead].concat(words || ['Changed ' + count(n) + '.'], [notes + run + left, ' It is not applied yet.']);
    stage(block.slots.map(({ groupId, dayTypeId, period, fields }) => ({ op: 'slot', groupId, dayTypeId, period, fields })), said, lost);
    return { ok: true, why: null, staged: true };
  }

  const shared = {
    ids: ctx.ids,
    stage,
    say,
    sayEditor,
    refuse,
    pressing,
    roomLabel,
    focusCursor: (key) => env.focusAfter(key),
    hush,
    relent,
    clear: clearOfLine,
    undo() {
      if (!takeBack(projectId(), ctx.store.project)) return false;
      relent();
      const said = lastSaid(projectId());
      say(said === '' ? 'Took back the last change in the grid.' : 'Took back: ' + said);
      env.render();
      return true;
    },
    redo() {
      if (!putBack(projectId(), ctx.store.project)) return false;
      relent();
      const said = lastSaid(projectId());
      say(said === '' ? 'Brought back the last change taken back in the grid.' : 'Brought back: ' + said);
      env.render();
      return true;
    },
    makeOwn(dayType) {
      if (apply(env, makeOwnCopy, { dayTypeId: dayType.id })) say(dayType.name + ' now has classes of its own.');
    },
  };
  const sheets = {
    teachers: makeSheet({ ...shared, role: 'teachers', view: state.across.teachers, edit: across }),
    rooms: makeSheet({ ...shared, role: 'rooms', view: state.across.rooms, edit: across }),
  };
  const sheet = makeSheet({
    ...shared,
    view: state,
    remove(row) {
      const id = projectId();
      remember(id);
      stageRemove(id, row.id);
      touch(id);
      const said = row.added ? 'Took out ' + row.group.name + ', which was not in the schedule yet.' : row.group.name + ' will be removed when the changes are applied.';
      saying(id, said);
      relent();
      say(said);
      env.render();
    },
    keep(row) {
      const id = projectId();
      remember(id);
      stageKeep(id, row.id);
      touch(id);
      const said = 'Put ' + row.group.name + ' back.';
      saying(id, said);
      relent();
      say(said);
      env.render();
    },
  });
  sheets.groups = sheet;
  const activeSheet = () => sheets[state.rows];

  function add() {
    const colours = model.rows.filter((row) => !row.removed).map((row) => row.group);
    const cursor = state.at ? model.rows.find((row) => row.id === state.at.row) : null;
    const group = newGroup(model, ctx.ids, namesOf(model), colours, cursor ? cursor.group.grade : '');
    state.at = state.anchor = { row: group.id, col: 'name' };
    editNext = group.id;
    stage([{ op: 'add', group }], 'Added ' + group.name + '. Type its name.', null, 'Added ' + group.name);
    env.focusAfter(cellKey(group.id, 'name') + ':edit');
  }

  function applyAll() {
    // A field still open is read first, as a blur would have read it: its words are staged, or refused and said below
    activeSheet().flushEditor();
    // What a field held that was refused is said with what was applied: the Apply is
    // pressed with it open, the field is left, and the refusal is gone once the
    // draft is (SV2-168)
    const refused = refusal ? refusal.text : '';
    const project = ctx.store.project;
    const staged = preview(project, project.id, ctx);
    if (!apply(env, applyGridEdits, payloadOf(draftFor(project.id)))) {
      // (the store's own message is said once in a while, so a second Apply would say nothing)
      if (ctx.storage && ctx.storage.state && ctx.storage.state.readOnly) say('Not applied: this tab is read-only.');
      return;
    }
    discard(project.id);
    forgetSteps(project.id);
    relent();
    const words = 'Applied to the schedule: ' + staged.text + '.' + (refused ? ' Not taken: ' + refused : '');
    say(words);
    // these words are true until the schedule changes again, by an Undo or anything else
    state.applied = { project: ctx.store.project, text: staged.text, words };
    ctx.toast({ text: words, action: { label: 'Undo', run: ctx.undo } });
    env.render(activeSheet().keyOfCursor());
  }

  async function discardAll(opener) {
    const project = ctx.store.project;
    const staged = preview(project, project.id, ctx);
    const ok = await ctx.confirm({
      title: 'Discard the changes in the grid?',
      body: 'Not applied yet: ' + staged.text + '. Discarding them leaves the schedule as it is, and they cannot be brought back.',
      action: 'Discard the changes',
      keep: 'Keep them',
      danger: true,
      opener,
    });
    if (!ok) return;
    discard(project.id);
    forgetSteps(project.id);
    relent();
    say('Discarded the changes in the grid.');
    env.render(activeSheet().keyOfCursor());
  }

  // ---------------------------------------------------------------- bulk actions

  function everySlot(dayTypeIds, fieldsFor) {
    const ops = [];
    for (const row of model.rows) {
      if (row.removed) continue;
      for (const dayTypeId of dayTypeIds) {
        for (let period = 0; period < model.after.settings.periods; period += 1) {
          ops.push({ op: 'slot', groupId: row.id, dayTypeId, period, fields: fieldsFor(row, period) });
        }
      }
    }
    return ops;
  }

  const emptied = () => ({ room: null, roomText: '', label: '', teacherIds: [] });

  // Copy classes from…, for every group: one day type's slots staged onto
  // another's, the spec's "copy A to B for all". Two sets of radios, From
  // and To, commit nothing; the one button names the copy and stages it.
  async function copyForAll(opener) {
    const own = ownDayTypes(model.after);
    if (own.length < 2) return;
    const pick = { from: own[0], to: own[1] };
    const same = () => pick.from === pick.to;
    const words = () => (same() ? 'Copy classes for every group' : 'Copy ' + pick.from.name + ' to ' + pick.to.name + ' for every group');
    const reasonId = uid('grid-copy-reason');
    const reason = h('p', { class: 'sch-hint grd-copy__reason', id: reasonId, hidden: true }, 'From and To are the same day type. Choose two different ones.');
    const set = (which, legend) => {
      const name = uid('grid-copy-' + which);
      return h('fieldset', { class: 'sch-fieldset', data: { which } }, h('legend', null, legend), own.map((dayType) => {
        const radio = h('input', { type: 'radio', name, value: dayType.id });
        radio.checked = pick[which] === dayType;
        return h('label', { class: 'sch-radio' }, radio, h('span', null, dayType.name));
      }));
    };
    const from = set('from', 'From');
    const to = set('to', 'To');
    const dialog = ctx.openDialog({
      title: 'Copy classes for every group',
      body: [h('div', { class: 'grd-copy' }, from, to), reason, h('p', { class: 'sch-hint' }, 'It waits in the grid with your other changes until Apply.')],
      opener,
      id: 'grid-copy-dialog',
      buttons: [{ label: words(), value: 'go', kind: 'primary' }, { label: 'Cancel', value: null }],
    });
    const go = dialog.element.querySelector('.dialog__buttons .btn--primary');
    go.dataset.action = 'copy-classes';
    // With From equal to To the button is off and the reason is under the
    // sets (it stays in the tab order, as a button that is off does).
    const settle = () => {
      go.textContent = words();
      reason.hidden = !same();
      if (same()) {
        go.setAttribute('aria-disabled', 'true');
        go.setAttribute('aria-describedby', reasonId);
      } else {
        go.removeAttribute('aria-disabled');
        go.removeAttribute('aria-describedby');
      }
    };
    dialog.element.querySelector('.dialog__buttons').addEventListener('click', (event) => {
      if (go.getAttribute('aria-disabled') === 'true' && go.contains(event.target)) {
        event.stopPropagation();
        event.preventDefault();
      }
    }, true);
    dialog.element.addEventListener('change', (event) => {
      const which = event.target.closest('fieldset').dataset.which;
      pick[which] = own.find((dayType) => dayType.id === event.target.value) || pick[which];
      settle();
    });
    from.querySelector('input:checked').focus();
    if ((await dialog.closed) !== 'go' || pick.from === pick.to) return;
    stage(everySlot([pick.to.id], (row, period) => {
      const source = (row.group.days[pick.from.id] || [])[period] || { room: null, roomText: '', label: '', teacherIds: [] };
      return { room: source.room, roomText: source.roomText, label: source.label, teacherIds: source.teacherIds.slice() };
    }), 'Copied ' + pick.from.name + ' to ' + pick.to.name + ' for every group. It is not applied yet.');
  }

  function bulkItems(opener) {
    const own = ownDayTypes(model.after);
    const items = [];
    if (own.length > 1) items.push({ label: 'Copy classes from…', run: () => copyForAll(opener) }, 'separator');
    for (const dayType of own) {
      items.push({ label: 'Clear ' + dayType.name, run: () => stage(everySlot([dayType.id], emptied), 'Cleared ' + dayType.name + ' for every group. It is not applied yet.') });
    }
    items.push({ label: 'Clear all', danger: true, run: () => stage(everySlot(own.map((dayType) => dayType.id), emptied), 'Cleared every group’s rooms. It is not applied yet.') });
    return items;
  }

  // ---------------------------------------------------------------- drawing

  function toolbar() {
    const labelId = uid('grid-rows');
    const rows = choice({
      name: uid('grid-rows'),
      labelledBy: labelId,
      options: ROWS,
      value: state.rows,
      onChange: (value) => {
        state.rows = value;
        // the line and the bar's refusal were said of the rows just left
        relent();
        status.textContent = '';
        env.render('grid-rows:' + value);
      },
    });
    for (const input of rows.element.querySelectorAll('input')) keyed(input, 'grid-rows:' + input.value);
    const tools = [daySelect(), h('span', { class: 'grd-toolbar__label', id: labelId }, 'Rows:'), rows.element];
    if (state.rows === 'groups' && model.rows.length > 0) {
      const bulk = button('Bulk actions', (opener) => openMenu({ items: bulkItems(opener), anchor: opener, label: 'Bulk actions' }), { key: 'grid-bulk', action: 'bulk' });
      bulk.setAttribute('aria-haspopup', 'menu');
      // only on a narrow screen (grid.css): there the periods come first
      const shown = state.fields === true;
      const fields = button('Fields', () => {
        state.fields = !shown;
        say(shown ? 'Grade, Head count and Colour are hidden. Fields shows them again.' : 'Showing Grade, Head count and Colour.');
        env.render('grid-fields');
      }, { key: 'grid-fields', action: 'fields', title: (shown ? 'Hide' : 'Show') + ' the Grade, Head count and Colour columns' });
      fields.classList.add('grd-fields');
      fields.setAttribute('aria-pressed', String(shown));
      tools.push(
        button('Add a group', add, { key: 'grid-add', action: 'add-group' }),
        button('Fill down', () => sheet.fillDown(), { key: 'grid-fill', action: 'fill-down', title: 'Copy the top row of the selection into the rows under it (' + MOD + 'D)' }),
        bulk,
        fields);
    }
    const print = printFor(state.rows);
    if (print) tools.push(print);
    return h('div', { class: 'sch-toolbar grd-toolbar' }, tools);
  }

  // "Day type": All, or one day type with its own classes. Kept on this
  // device (storage/device.js), and on this page when the device keeps nothing.
  function daySelect() {
    const project = ctx.store.project;
    const id = uid('grid-day');
    const day = gridDayOf(project, state.day);
    const select = keyed(h('select', { class: 'field__input grd-day', id }), 'grid-day');
    select.append(h('option', { value: 'all' }, 'All'));
    for (const dayType of ownDayTypes(project)) select.append(h('option', { value: dayType.id }, dayType.name));
    select.value = day;
    select.addEventListener('change', () => {
      state.day = select.value;
      state.gone = null;
      state.goneId = null;
      relent();
      try {
        writeGridDay(select.value);
      } catch (error) {
        // the page keeps it (view.grid.day) until it is closed
      }
      const name = select.value === 'all' ? 'every day type' : select.options[select.selectedIndex].textContent;
      say('Showing ' + name + '.');
      env.render('grid-day');
    });
    return h('span', { class: 'grd-toolbar__day' }, h('label', { class: 'grd-toolbar__label', for: id }, 'Day type'), select);
  }

  // The print of what the rows show (SV2-32d): the groups, or the teachers or
  // rooms by period. It prints the schedule as applied, so with changes not
  // applied yet its title says they are not on it. Nothing to print, no button.
  function printFor(rows) {
    const project = ctx.store.project;
    const has = rows === 'teachers' ? project.teachers.length > 0 : rows === 'rooms' ? allRooms(project).length > 0 || project.groups.length > 0 : project.groups.length > 0;
    if (!has) return null;
    const entry = printButtons.find((each) => each.id === 'print-grid-' + rows);
    // (the Day type the select shows is the one printed, DESIGN 11.9)
    const element = keyed(printButton(ctx, { ...entry, label: buttonLabel(entry, project.settings) }, () => ({ dayTypeId: gridDayOf(ctx.store.project, state.day) })), 'grid-print');
    if (gridEditsPending(project.id)) element.title = 'Prints the schedule as it is applied. The changes not applied yet are not on it.';
    return element;
  }

  function bar(staged) {
    const count = document.createTextNode(staged.text + (staged.refusal ? '. ' + staged.refusal : ''));
    // the count's sentence comes first in the line, then the note's two nodes
    // (kept by paintNote, which sets the stop between them)
    const text = h('p', { class: 'grd-bar__text' }, h('strong', null, 'Not applied yet: '), count, dotEl, lostEl, gapEl, refusedEl);
    paintNote(true);
    return h('div', { class: 'grd-bar', role: 'group', 'aria-label': 'Changes not applied' }, text,
      button('Apply', applyAll, { primary: true, key: 'grid-apply', action: 'apply' }),
      button('Discard', discardAll, { key: 'grid-discard', action: 'discard' }));
  }

  function body(project, staged) {
    const words = periodWords(project.settings);
    if (state.rows === 'teachers') {
      if (staged.project.teachers.length === 0) {
        return emptyState('No teachers yet. With the rows set to Teachers, the grid shows each teacher’s day. Add teachers in the Teachers tab first.', button('Go to Teachers', () => ctx.navigate('#schedule/teachers'), { primary: true, key: 'grid-go' }), 'grid-teachers');
      }
      return null;
    }
    if (state.rows === 'rooms') {
      if (allRooms(staged.project).length === 0) {
        return emptyState('No rooms yet. With the rows set to Rooms, the grid shows who is in each room every ' + words.one + '. Draw rooms in the building first.', button('Go to the building', () => ctx.navigate('#building'), { primary: true, key: 'grid-go' }), 'grid-rooms');
      }
      return null;
    }
    if (model.rows.length === 0) {
      return [
        emptyState('No groups yet. The grid is the whole schedule in one table, a row for each group and a column for each ' + words.one + '. Add the first group here, or paste a block from a spreadsheet.', button('Add a group', add, { primary: true, key: 'grid-add', action: 'add-group' }), 'grid-groups'),
        h('p', { class: 'sch-hint' }, 'A group is a set of students who travel together all day. To paste, copy rows whose columns are a name, a grade, a head count, a colour, then a room number for each ' + words.one + ', and press ' + MOD + 'V here. Columns you leave out at the end stay empty.'),
      ];
    }
    return null;
  }

  // Above the table: under it is where every toast lands.
  function keyHint() {
    // the keys are left out on a narrow screen (grid.css); Help has them
    if (state.rows !== 'groups') {
      const room = state.rows === 'rooms';
      return h('p', { class: 'sch-hint grd-hint' },
        h('span', { class: 'grd-hint__keys' }, 'Arrow keys move. Type to replace who is ' + (room ? 'in the room' : 'with the teacher') + '; Enter or F2 edits the slot; ' + (room ? '' : 'on a teacher’s name Enter opens Movement; ') + 'Escape leaves it as it was. Shift with the arrows selects a block. '
          + MOD + 'C and ' + MOD + 'V copy and paste, to and from a spreadsheet; Delete takes ' + (room ? 'the class out of the room' : 'the class away from the teacher') + '; ' + MOD + 'Z takes back the last change here. '
          + 'Typing replaces who is ' + (room ? 'in the room' : 'there') + '; to add a class, type both: 7-3, 7-1. Fill down is for Groups rows. '),
        'Group names are typed as they are in the Groups rows. A dotted line under a name is a group the schedule does not have.');
    }
    return h('p', { class: 'sch-hint grd-hint' },
      h('span', { class: 'grd-hint__keys' }, 'Arrow keys move. Type to replace a slot; Enter or F2 edits it; Escape leaves it as it was. Shift with the arrows selects a block. '
        + MOD + 'C and ' + MOD + 'V copy and paste, to and from a spreadsheet; ' + MOD + 'D fills down; Delete empties. '),
      'A room number with a dotted line under it is not in the building.');
  }

  // The sheet stays where it is from one drawing to the next (taking it out
  // of the page would lose where it is scrolled to); what is above and below
  // it is drawn again.
  const above = h('div', { class: 'grd-above' });
  const below = h('div', { class: 'grd-below' });
  element.append(above, sheet.element, sheets.teachers.element, sheets.rooms.element, below, status);

  // What the keys or an edit have brought into sight (the cursor's slot, a
  // field opened in one, the In field, the picker or the refusal box under it)
  // is not left under the line at the window's foot or under a message, and
  // not under the column header over the table: the scrolling boxes round it
  // are moved, the nearest first, by as much as each can give. The field comes
  // first: a box is never scrolled so far that the field goes under the
  // header or out of the top, so where everything cannot fit it is the far end
  // of the picker that is cut, never the field (SV2-168b). There is no
  // scroll-margin on the cells (it moved the focus scroll of a table with no
  // line to clear), and a table's own scroll box that is at its end cannot
  // give the room, so the page's box gives the rest. Everything is read first
  // and then written, so it is one layout whatever is asked of it.
  // `grow`: { el, px, was, bring }, a margin under the sheet for the room the
  // refusal, the In field and the picker take, written with the scrolling (a
  // box that holds the sheet has that much more to give); `bring`: the edit
  // was just opened, typed in or refused, so it is brought into sight even
  // from under the line (a field that a person has scrolled past is left
  // where it is when the page only draws again).
  function clearOfLine(els, grow) {
    const write = () => {
      if (grow) grow.el.style.marginBottom = grow.px === 0 ? '' : grow.px + 'px';
    };
    // (an empty line takes no room; and no box is asked for before it is known there is a line: an arrow key asks the page for none, grid-pass)
    // (an edit that is open is the exception: its fields and picker must not
    // hang below the window whether or not a line is up, SV2-168)
    const open = Boolean(grow);
    if ((status.textContent === '' && !open) || !element.isConnected) {
      write();
      return;
    }
    // a pointer that is down is never scrolled from under (SV2-158b M6): the
    // margin is given and the scrolling waits for the release
    const bring = Boolean(grow && grow.bring);
    if (pressing()) {
      write();
      clearOwed = true;
      bringOwed = bringOwed || bring;
      return;
    }
    // The foot of what can be seen: where the lowest scrolling box round the
    // grid ends (a phone's page ends above the bar under it, and a slot there
    // is under that bar, not in sight).
    let foot = window.innerHeight;
    for (let up = element.parentElement; up; up = up.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(up).overflowY)) foot = Math.min(foot, up.getBoundingClientRect().bottom);
    }
    let lineBox = status.textContent === '' ? null : status.getBoundingClientRect();
    if (lineBox && lineBox.height === 0) lineBox = null;
    // What stands over the foot: the line stuck to it (lifted above a message by --grd-lift; where the page is short the
    // line is in the flow, under the room given below, and covers nothing) and a message with no line over it.
    let limit = foot;
    if (lineBox) limit = Math.min(limit, foot - (parseFloat(getComputedStyle(status).bottom) || 0) - lineBox.height);
    const message = document.querySelector('.toasts .toast:not(.toast--over)');
    const messageBox = message ? message.getBoundingClientRect() : null;
    if (messageBox && messageBox.height > 0) limit = Math.min(limit, messageBox.top);
    const anchorEl = els.find((el) => el && el.isConnected);
    if (!anchorEl) {
      write();
      return;
    }
    const anchor = anchorEl.getBoundingClientRect();
    // The scrolling boxes the field is in, the nearest first, each with the edge its contents cannot be moved up past: the
    // column header that is stuck to the top of a table's own box, else the box's own top.
    const chain = [];
    for (let parent = anchorEl.parentElement; parent; parent = parent.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) continue;
      const edge = parent.getBoundingClientRect().top;
      let ceiling = edge;
      if (parent.classList.contains('grd-scroll')) {
        // (the head's own cells are stuck: the head itself goes up with the rows)
        for (const head of parent.querySelectorAll('thead .grd-head')) ceiling = Math.max(ceiling, head.getBoundingClientRect().bottom);
      }
      chain.push({ parent, edge, ceiling });
    }
    // An edit is brought into the window only while its field is in sight, whether the edit was just asked for or the page
    // only drew again: a person who has scrolled away from it has the page where they put it (a press on the bar's buttons
    // must find them where they are). The slot the keys are on is brought in wherever it is (a paste can leave it under
    // the bar below the page).
    if (grow && (anchor.bottom <= Math.max(0, ...chain.map(({ edge }) => edge)) || anchor.top >= foot)) {
      write();
      return;
    }
    const extra = grow ? grow.px - grow.was : 0;
    const moved = new Map();
    const shift = (el) => chain.reduce((sum, { parent }) => sum + (parent.contains(el) ? moved.get(parent) || 0 : 0), 0);
    // A slot that is partly or wholly under the column header (the browser's own scrolling to a slot does not count the
    // header) is brought down from under it, as far as the box has been scrolled.
    for (const { parent, edge, ceiling } of chain) {
      const top = anchor.top - shift(anchorEl);
      if (top < ceiling - 1 && (bring || anchor.bottom - shift(anchorEl) > edge) && parent.scrollTop > 0) {
        moved.set(parent, -Math.min(ceiling - top, parent.scrollTop));
      }
    }
    // Then what hangs under the field is brought up over the line, the field first.
    for (const { parent, ceiling } of chain) {
      let over = 0;
      for (const el of els) {
        if (!el || !el.isConnected || !parent.contains(el)) continue;
        const box = el.getBoundingClientRect();
        // The slot the keys are on is brought in wherever it is (a paste can leave it under the bar below the page); an
        // edit's boxes that a person has scrolled past, below the line, are left where they are when the page only draws
        // again (a press on the bar must find its button).
        if (grow && !bring && lineBox && box.top >= lineBox.bottom) continue;
        over = Math.max(over, box.bottom - shift(el) - limit + 4);
      }
      if (over <= 4) continue;
      const room = Math.max(0, parent.scrollHeight - parent.clientHeight - parent.scrollTop) + (grow && parent.contains(grow.el) ? extra : 0);
      const up = Math.max(0, anchor.top - shift(anchorEl) - ceiling);
      const take = Math.max(0, Math.min(over, room, up));
      if (take > 0) moved.set(parent, (moved.get(parent) || 0) + take);
    }
    write();
    for (const [parent, take] of moved) if (take !== 0) parent.scrollTop += take;
  }

  // The line stays at the foot of the window (grid.css). A message (the
  // toast) is bottom left of the surface while it is up: --grd-lift, on the
  // line alone (a variable on the table would be worked out again for each of
  // its cells), is how far the message reaches up from the foot, so the line
  // sits above it and neither covers the other. It is worked out when the grid
  // is put on the page (a message already up covers nothing then) and again
  // whenever a message comes or goes.
  const toasts = document.querySelector('.toasts');
  let stopWatching = () => {};
  if (toasts && typeof MutationObserver === 'function') {
    let attached = false;
    const lift = () => {
      if (!element.isConnected) {
        // not on the page yet: the first call waits for it; one that was and is not has been left
        if (attached) stopWatching();
        return;
      }
      attached = true;
      const toast = toasts.querySelector('.toast:not(.toast--over)');
      const reach = toast ? toast.offsetHeight + (parseFloat(getComputedStyle(toasts).bottom) || 0) + 8 : 0;
      status.style.setProperty('--grd-lift', reach + 'px');
    };
    const watching = new MutationObserver(lift);
    watching.observe(toasts, { childList: true, subtree: true, characterData: true });
    window.addEventListener('resize', lift);
    // attach: the tab's element is put on the page just after this returns
    let waiting = 0;
    const onAttach = () => {
      if (element.isConnected) lift();
      else if ((waiting += 1) < 30) requestAnimationFrame(onAttach);
    };
    requestAnimationFrame(onAttach);
    stopWatching = () => {
      watching.disconnect();
      window.removeEventListener('resize', lift);
      waiting = 30;
    };
  }
  // The tab leaves the page (ui/schedule/index.js calls this): nothing of the
  // grid's is left listening.
  function unmount() {
    stopWatching();
    for (const [type, fn] of PRESS_EVENTS) document.removeEventListener(type, fn, true);
    clearTimeout(letGoTimer);
    clearTimeout(longestTimer);
  }

  function draw(project) {
    settleDay(project);
    // A refusal is said of an edit made to the schedule as it stood: a change
    // made outside the grid (an Undo, another tab) ends it
    if (drawn && project !== drawn) relent();
    drawn = project;
    // "Applied to the schedule" stops being said once the schedule is changed
    // again (an Undo, or an edit elsewhere): said of a schedule no longer
    // there. A line that is another sentence by now is left as it is.
    if (state.undoneApply && project !== state.undoneApply.project) {
      if (status.textContent === state.undoneApply.words) status.textContent = '';
      state.undoneApply = null;
    }
    if (state.applied && project !== state.applied.project) {
      const { text, words: applied } = state.applied;
      state.applied = null;
      if (status.textContent === applied) {
        if (ctx.store.canRedo) {
          const words = 'Took back the Apply (' + text + '): the schedule is as it was before. Redo brings it back.';
          status.textContent = words;
          state.undoneApply = { project, words };
        } else {
          status.textContent = '';
        }
      }
    }
    const staged = preview(project, project.id, ctx);
    shown.project = staged.project;
    shown.refused = Boolean(staged.refusal);
    const pending = gridEditsPending(project.id);
    model = sheetModel(project, staged.project, draftFor(project.id), shownIds(staged.project));
    const rows = state.rows;
    const hasAcross = rows === 'teachers' ? staged.project.teachers.length > 0 : rows === 'rooms' ? allRooms(staged.project).length > 0 : false;
    const sheetShown = rows === 'groups' ? model.rows.length > 0 : hasAcross;
    for (const [name, each] of Object.entries(sheets)) {
      each.element.hidden = !(sheetShown && name === rows);
      // (the Groups sheet is drawn even with no group in it: a block pasted
      // there is what makes the first ones)
      if (name !== rows) each.release();
    }
    element.dataset.rows = rows;
    element.dataset.staged = String(pending);
    element.dataset.fields = state.fields === true ? 'shown' : 'hidden';
    if (sheetShown || rows === 'groups') {
      sheets[rows].draw(rows === 'groups' ? model : acrossModel(rows, project, staged.project, model.findings, shownAcross(staged.project), pending));
    }
    const same = rows === 'groups' && sheetShown && gridDayOf(project, state.day) === 'all' ? project.dayTypes.filter((dayType) => !isOwnCopy(project, dayType.id)) : [];
    fill(above,
      toolbar(),
      state.gone ? h('p', { class: 'sch-hint grd-gone' }, state.gone) : null,
      sheetShown ? keyHint() : null,
      pending ? bar(staged) : null,
      same.length === 0 ? null : h('p', { class: 'sch-hint grd-same' }, list(same.map((dayType) => dayType.name + ' is the same as ' + effectiveDayType(project, dayType.id).name)) + ', so ' + (same.length === 1 ? 'it has' : 'they have') + ' no columns of ' + (same.length === 1 ? 'its' : 'their') + ' own here. Change that on the Day tab.'));
    fill(below, body(project, staged));
    if (editNext && sheetShown && rows === 'groups') sheet.startEditing(editNext, 'name');
    editNext = null;
  }

  live = { element, sheet: activeSheet, rows: () => state.rows, empty: () => state.rows === 'groups' && Boolean(model) && model.rows.length === 0 };
  draw(ctx.store.project);

  // Edits staged before the tab was left are still here: say so. (After the
  // shell has said which section this is.)
  if (gridEditsPending(projectId())) {
    setTimeout(() => {
      const project = ctx.store.project;
      if (element.isConnected && gridEditsPending(project.id)) ctx.announce('Not applied yet: ' + preview(project, project.id, ctx).text + '. Apply and Discard are above the grid.');
    }, 400);
  }

  return { element, update: draw, unmount };
}
