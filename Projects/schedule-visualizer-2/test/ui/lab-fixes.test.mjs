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

// SV2-160: a tab that is read-only has its store hand the project back
// untouched; the schedule tabs' apply must say "no change" then, or a caller
// that clears a draft (the Grid's Apply) throws the work away.
test('apply answers false when the store hands back the project untouched, and when the tab is read-only', () => {
  const project = { id: 'p' };
  const toasts = [];
  const make = (state, run) => ({ ctx: { storage: { state }, store: { project, apply: run }, toast: (t) => toasts.push(t) } });
  const env = make({ readOnly: false }, () => {});
  env.ctx.store.apply = () => { env.ctx.store.project = { id: 'p', changed: true }; };
  assert.equal(common.apply(env, () => {}, {}), true, 'a change is a success');
  const same = make({ readOnly: false }, () => {});
  assert.equal(common.apply(same, () => {}, {}), false, 'the project handed back is no change');
  const locked = make({ readOnly: true }, () => {});
  locked.ctx.store.apply = () => { locked.ctx.store.project = { id: 'p', changed: true }; };
  assert.equal(common.apply(locked, () => {}, {}), false, 'read-only is no change whatever the store did');
  const refusing = make({ readOnly: false }, () => { throw new Error('No.'); });
  assert.equal(common.apply(refusing, () => {}, {}), false);
  assert.equal(toasts.at(-1).text, 'No.', 'a refusal is still said');
});
