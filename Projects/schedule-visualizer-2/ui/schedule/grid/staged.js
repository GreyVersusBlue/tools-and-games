// What the grid has staged and not applied. Nothing here touches the page:
// a draft is a list of changes, the schedule as it would be after them is
// worked out by the one action that applies them (applyGridEdits), and the
// summary on the bar is counted from that.
//
// Drafts are kept per project for as long as the page is open, so leaving the
// Grid tab or the Schedule section loses nothing. They are not saved: a draft
// is not part of the project until it is applied.
//
//   draft.slots    Map of "group|dayType|period" to the slot's new fields
//   draft.groups   Map of group id to { name, grade, headCount, colour }, any of them
//   draft.added    [{ id, name, grade, headCount, colour }]
//   draft.removed  Set of group ids
//   draft.lost     [{ text, groupId, dayTypeId, period, from }], what the staged edits took away, a sentence each, and whether the room was the project's or one only the draft gave (from: 'project' | 'draft') (the bar says it; a step taken back or brought back takes it along)

import { applyGridEdits, countGroupChanges, groupChangesText } from '../../../engine/actions.js';
import { isOwnCopy } from '../../../engine/day-types.js';
import { emptySlot, findRoom } from '../../../engine/schema.js';

const drafts = new Map();
const watchers = new Set();

function newDraft() {
  return { slots: new Map(), groups: new Map(), added: [], removed: new Set(), lost: [], version: 0, seen: null };
}

export function isEmptyDraft(draft) {
  return draft.slots.size === 0 && draft.groups.size === 0 && draft.added.length === 0 && draft.removed.size === 0;
}

// The draft for a project, made when first asked for.
export function draftFor(projectId) {
  if (!drafts.has(projectId)) drafts.set(projectId, newDraft());
  return drafts.get(projectId);
}

// Does this project have grid edits that are not applied?
export function gridEditsPending(projectId) {
  const draft = drafts.get(projectId);
  return Boolean(draft) && !isEmptyDraft(draft);
}

// Does any project?
export function anyGridEditsPending() {
  for (const draft of drafts.values()) if (!isEmptyDraft(draft)) return true;
  return false;
}

// Be told when a project starts or stops having unapplied grid edits:
// fn(projectId, pending). Returns the function that stops the telling.
export function watchGridEdits(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

function tell(projectId, draft) {
  const pending = !isEmptyDraft(draft);
  if (draft.seen === pending) return;
  draft.seen = pending;
  for (const fn of watchers) fn(projectId, pending);
}

// Say a draft was changed: what was worked out from it is stale.
export function touch(projectId) {
  const draft = draftFor(projectId);
  draft.version += 1;
  tell(projectId, draft);
}

export function discard(projectId) {
  const draft = draftFor(projectId);
  draft.slots.clear();
  draft.groups.clear();
  draft.added = [];
  draft.removed.clear();
  draft.lost = [];
  touch(projectId);
}

export function slotKeyOf(groupId, dayTypeId, period) {
  return groupId + '|' + dayTypeId + '|' + period;
}

function sameIds(a, b) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

// The part of a staged slot that differs from the slot as it stands, or null.
function slotDifference(current, staged) {
  const out = {};
  if (staged.room !== undefined || staged.roomText !== undefined) {
    const room = staged.room === undefined ? current.room : staged.room;
    const roomText = room !== null ? '' : staged.roomText === undefined ? '' : staged.roomText;
    if (room !== current.room || roomText !== current.roomText) {
      out.room = room;
      out.roomText = roomText;
    }
  }
  if (staged.label !== undefined && staged.label !== current.label) out.label = staged.label;
  if (staged.teacherIds !== undefined && !sameIds(staged.teacherIds, current.teacherIds)) out.teacherIds = staged.teacherIds;
  return Object.keys(out).length > 0 ? out : null;
}

// Drop from a draft whatever the project has made pointless since it was
// staged: a change to a group that is gone, to a day type that is no longer
// its own copy, to a period past the end of the day, to a room that has left
// the building; and a change that leaves the thing as it already is.
export function reconcile(project, draft) {
  const groups = new Map(project.groups.map((group) => [group.id, group]));
  for (const id of Array.from(draft.removed)) if (!groups.has(id)) draft.removed.delete(id);
  draft.added = draft.added.filter((group) => !groups.has(group.id));
  const added = new Set(draft.added.map((group) => group.id));
  for (const [id, fields] of Array.from(draft.groups)) {
    const group = groups.get(id);
    if (!group || draft.removed.has(id)) {
      draft.groups.delete(id);
      continue;
    }
    for (const key of Object.keys(fields)) if (fields[key] === group[key]) delete fields[key];
    if (Object.keys(fields).length === 0) draft.groups.delete(id);
  }
  for (const [key, staged] of Array.from(draft.slots)) {
    const [groupId, dayTypeId, periodText] = key.split('|');
    const period = Number(periodText);
    const group = groups.get(groupId);
    const known = (group && !draft.removed.has(groupId)) || added.has(groupId);
    const roomGone = typeof staged.room === 'string' && !findRoom(project, staged.room);
    if (!known || !isOwnCopy(project, dayTypeId) || period >= project.settings.periods || roomGone) {
      draft.slots.delete(key);
      continue;
    }
    const current = group && group.days[dayTypeId] ? group.days[dayTypeId][period] : emptySlot();
    const difference = slotDifference(current, staged);
    if (difference) draft.slots.set(key, difference);
    else draft.slots.delete(key);
  }
  // What the edits lost is said while a staged edit still takes the room away,
  // and not after: the slot's staged edit is gone (the schedule was changed to
  // the same, the group or day type left, a later edit gave the room back), or
  // the schedule itself has no room there now, or has another (a loss that
  // went away must not come back when a slot is emptied again later).
  // A room only the draft had given leaves no staged edit when it is taken
  // away again (the slot is as the schedule has it), so that loss is said until
  // the group has a room there, or the slot or the draft is gone (SV2-158d).
  if (draft.lost && draft.lost.length > 0) {
    const empty = isEmptyDraft(draft);
    draft.lost = draft.lost.filter((each) => {
      const staged = draft.slots.get(slotKeyOf(each.groupId, each.dayTypeId, each.period));
      const group = groups.get(each.groupId);
      const current = group && group.days[each.dayTypeId] ? group.days[each.dayTypeId][each.period] : null;
      if (each.from === 'draft') {
        const known = (group && !draft.removed.has(each.groupId)) || added.has(each.groupId);
        if (empty || !known || !isOwnCopy(project, each.dayTypeId) || each.period >= project.settings.periods) return false;
        const slot = { ...(current || emptySlot()), ...(staged || {}) };
        return !hasRoom(slot);
      }
      if (!staged || staged.room !== null || (staged.roomText !== undefined && staged.roomText !== '')) return false;
      return hasRoom(current);
    });
  }
}

const hasRoom = (slot) => Boolean(slot) && (slot.room !== null || slot.roomText !== '');

// How many staged slot changes a project has waiting on one day type. The
// Day tab says so before a delete or a change of kind takes the day type's
// own classes away, since the staged layer is outside the undo history
// (SV2-78b): Undo brings the day type back and not these.
export function unappliedOn(project, dayTypeId) {
  const draft = drafts.get(project.id);
  if (!draft) return 0;
  reconcile(project, draft);
  let n = 0;
  for (const key of draft.slots.keys()) if (key.split('|')[1] === dayTypeId) n += 1;
  return n;
}

// Drop now what the project just made pointless, rather than when the grid
// is next drawn, so that "they do not come back" is true at once.
export function dropPointless(project) {
  const draft = drafts.get(project.id);
  if (!draft) return;
  reconcile(project, draft);
  touch(project.id);
}

// A draft as the payload applyGridEdits takes.
export function payloadOf(draft) {
  return {
    removed: Array.from(draft.removed),
    groups: Array.from(draft.groups, ([id, fields]) => ({ id, ...fields })),
    added: draft.added.map((group) => ({ ...group })),
    slots: Array.from(draft.slots, ([key, slot]) => {
      const [groupId, dayTypeId, period] = key.split('|');
      return { groupId, dayTypeId, period: Number(period), slot };
    }),
  };
}

// The schedule as it would be once the draft is applied:
// { project, counts, text, refusal }. `text` is the summary for the bar
// ("3 groups changed, 1 added"). When the draft cannot be applied as it
// stands, `project` is the schedule as it is and `refusal` says why.
export function preview(project, projectId, ctx) {
  const draft = draftFor(projectId);
  if (draft.cache && draft.cache.project === project && draft.cache.version === draft.version) return draft.cache.result;
  reconcile(project, draft);
  tell(projectId, draft);
  let result;
  try {
    const after = applyGridEdits(project, payloadOf(draft), ctx);
    const counts = countGroupChanges(project, after);
    result = { project: after, counts, text: groupChangesText(counts), refusal: null };
  } catch (error) {
    result = { project, counts: { changed: 0, added: 0, removed: 0 }, text: 'changes that cannot be applied as they stand', refusal: error && error.message ? error.message : 'They cannot be applied.' };
  }
  draft.cache = { project, version: draft.version, result };
  return result;
}

// ---------------------------------------------------------------- staging

// One slot. `fields` has any of { room, roomText, label, teacherIds }; a
// room and its text go together.
export function stageSlot(projectId, groupId, dayTypeId, period, fields) {
  const draft = draftFor(projectId);
  const key = slotKeyOf(groupId, dayTypeId, period);
  draft.slots.set(key, { ...(draft.slots.get(key) || {}), ...fields });
}

// One of a group's own fields: name, grade, headCount or colour.
export function stageField(projectId, groupId, field, value) {
  const draft = draftFor(projectId);
  const added = draft.added.find((group) => group.id === groupId);
  if (added) added[field] = value;
  else draft.groups.set(groupId, { ...(draft.groups.get(groupId) || {}), [field]: value });
}

export function stageAdd(projectId, group) {
  draftFor(projectId).added.push(group);
}

// Remove a group. One that was only ever staged goes, with its slots.
export function stageRemove(projectId, groupId) {
  const draft = draftFor(projectId);
  if (draft.added.some((group) => group.id === groupId)) {
    draft.added = draft.added.filter((group) => group.id !== groupId);
    for (const key of Array.from(draft.slots.keys())) if (key.startsWith(groupId + '|')) draft.slots.delete(key);
  } else {
    draft.removed.add(groupId);
  }
}

// What an edit lost, said once, stays with the draft while the loss does:
// a second edit, an Undo of a later one or a Redo of this one leaves it on
// the bar (it travels in each step's snapshot, below). `project`, the schedule
// as it is applied, says whose room it was: its own, or one only the draft gave
// (reconcile drops the two differently).
export function stageLost(projectId, entries, project) {
  const draft = draftFor(projectId);
  const kept = (draft.lost || []).filter((had) => !entries.some((each) => each.groupId === had.groupId && each.dayTypeId === had.dayTypeId && each.period === had.period));
  draft.lost = kept.concat(entries.map((each) => {
    const group = project.groups.find((other) => other.id === each.groupId);
    const slot = group && group.days[each.dayTypeId] ? group.days[each.dayTypeId][each.period] : null;
    return { ...each, from: hasRoom(slot) ? 'project' : 'draft' };
  }));
}

export function lostOf(projectId) {
  const draft = drafts.get(projectId);
  return draft && draft.lost ? draft.lost.map((each) => ({ ...each })) : [];
}

export function stageKeep(projectId, groupId) {
  draftFor(projectId).removed.delete(groupId);
}

// ---------------------------------------------------------------- taking a step back

const STEPS = 100;

// The draft as it is now, to be put back to.
function snapshot(draft) {
  return {
    slots: new Map(Array.from(draft.slots, ([key, slot]) => [key, { ...slot }])),
    groups: new Map(Array.from(draft.groups, ([id, fields]) => [id, { ...fields }])),
    added: draft.added.map((group) => ({ ...group })),
    removed: new Set(draft.removed),
    lost: (draft.lost || []).map((each) => ({ ...each })),
  };
}

// Keep the draft as it is now, so the next change to it can be taken back. A
// new change ends what was taken back: there is nothing to bring back after it.
export function remember(projectId) {
  const draft = draftFor(projectId);
  if (!draft.steps) draft.steps = [];
  draft.steps.push(snapshot(draft));
  draft.undone = [];
  if (draft.steps.length > STEPS) draft.steps.shift();
}

// What the step just remembered did, in words, so Ctrl+Z and Ctrl+Shift+Z can
// say what came back or was put back (DESIGN 17.7 item 1: say a loss first,
// and the same sentence is what an undo names). Text only.
export function saying(projectId, text) {
  const draft = draftFor(projectId);
  if (draft.steps && draft.steps.length > 0) draft.steps[draft.steps.length - 1].said = text;
}

// The words of the step the last takeBack or putBack moved ('' when it had none).
export function lastSaid(projectId) {
  return draftFor(projectId).lastSaid || '';
}

// What was taken back belongs to the project as it stood then. The store
// hands out a new project object for every change it makes (an edit on
// another tab, the shell's Undo or Redo), so a different object here means
// the project changed outside the grid's staged steps since: bringing a
// staged step back then would put it out of order with the shell's history,
// so what was taken back is forgotten instead. `project` is optional only
// for callers that never put back (the plain-Node tests).
function undoneStillHolds(draft, project) {
  if (draft.undoneOn !== project) {
    draft.undone = [];
    draft.undoneOn = project;
  }
}

// Put the draft back as it was before the last change. False when there is
// nothing to take back. What was taken back can be brought back (putBack)
// while the project stays as it is.
export function takeBack(projectId, project) {
  const draft = draftFor(projectId);
  const step = draft.steps && draft.steps.pop();
  if (!step) return false;
  undoneStillHolds(draft, project);
  const { said, ...rest } = step;
  draft.undone.push({ ...snapshot(draft), said });
  Object.assign(draft, rest);
  draft.lastSaid = said || '';
  touch(projectId);
  return true;
}

// Bring back the change that was last taken back. False when nothing was
// taken back since the draft last changed, or when the project has changed
// since by anything outside the grid's staged steps (then nothing ever
// comes back: the next Redo is the shell's).
export function putBack(projectId, project) {
  const draft = draftFor(projectId);
  undoneStillHolds(draft, project);
  const step = draft.undone.pop();
  if (!step) return false;
  if (!draft.steps) draft.steps = [];
  const { said, ...rest } = step;
  draft.steps.push({ ...snapshot(draft), said });
  Object.assign(draft, rest);
  draft.lastSaid = said || '';
  touch(projectId);
  return true;
}

export function forgetSteps(projectId) {
  const draft = draftFor(projectId);
  draft.steps = [];
  draft.undone = [];
}
