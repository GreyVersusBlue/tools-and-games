// The M5 pass's lab and Fix dialog follow-ups that need no browser (SV2-72d):
// what is gone stays gone, and what the README says of Try it is what it does.
// The rest of SV2-72d's cases are in the files of what they check
// (scenario-actions, prints-congestion-scenario, difference, and the browser
// files scenario.mjs, difference.mjs, fix.mjs, congestion-scenario.mjs).
//
//   node test/ui/lab-fixes.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as common from '../../ui/schedule/common.js';

const TOOL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('notYet is gone from ui/schedule/common.js: Fix… is built, and nothing else used it', () => {
  assert.equal('notYet' in common, false);
});

test('README\'s fix.mjs row says Try it lands on the scenario\'s name field, as it does, not on the new chip', () => {
  const readme = fs.readFileSync(path.join(TOOL, 'README.md'), 'utf8');
  const row = readme.split('\n').find((line) => line.startsWith('| `test/browser/fix.mjs` |'));
  assert.ok(row, 'the row is there');
  assert.ok(row.includes('#scenario-name'), 'it names the field the focus goes to');
  assert.ok(!/new chip/.test(row), 'and no longer says the new chip');
});

// SV2-160, SV2-160b: the schedule tabs' apply is false when the action was
// refused or the tab cannot edit (a caller that clears a draft on success, as
// the Grid's Apply does, keeps it), and true when there was nothing to change
// (an editor put back to what is saved settles). applyOutcome says which.
const applying = (state, run) => {
  const toasts = [];
  const store = { project: { id: 'p' } };
  store.apply = () => run(store);
  return { env: { ctx: { storage: state === null ? null : { state }, store, toast: (toast) => toasts.push(toast) } }, store, toasts };
};

test('apply is true for a change and for an edit that changes nothing; applyOutcome tells them apart', () => {
  for (const state of [{ readOnly: false, switching: false }, null]) {
    const edit = () => applying(state, (store) => { store.project = { id: 'p', changed: true }; });
    const changing = edit();
    assert.equal(common.apply(changing.env, () => {}, {}), true, 'a change is a success');
    assert.deepEqual(common.applyOutcome(edit().env, () => {}, {}), { ok: true, changed: true, why: null });
    const same = applying(state, (store) => store.project);
    const before = same.store.project;
    assert.equal(common.apply(same.env, () => {}, {}), true, 'nothing to change is no failure');
    assert.deepEqual(common.applyOutcome(same.env, () => {}, {}), { ok: true, changed: false, why: null });
    assert.equal(same.store.project, before);
    assert.deepEqual([...changing.toasts, ...same.toasts], []);
  }
});

test('apply is false in a tab that cannot edit, read-only or opening another project, and the project is untouched', () => {
  for (const [state, why] of [[{ readOnly: true, switching: false }, 'read-only'], [{ readOnly: false, switching: true }, 'switching'], [{ readOnly: true, switching: true }, 'switching']]) {
    const locked = applying(state, (store) => store.project);
    const before = locked.store.project;
    assert.equal(common.apply(locked.env, () => {}, {}), false, why);
    assert.deepEqual(common.applyOutcome(locked.env, () => {}, {}), { ok: false, changed: false, why });
    assert.equal(locked.store.project, before);
    assert.deepEqual(locked.toasts, [], 'the store says it itself');
  }
});

test('apply is false when the action is refused, and its sentence is shown', () => {
  const refusing = applying({ readOnly: false, switching: false }, () => { throw new Error('No.'); });
  assert.equal(common.apply(refusing.env, () => {}, {}), false);
  assert.deepEqual(common.applyOutcome(refusing.env, () => {}, {}), { ok: false, changed: false, why: 'refused' });
  assert.deepEqual(refusing.toasts.map((toast) => toast.text), ['No.', 'No.']);
});
