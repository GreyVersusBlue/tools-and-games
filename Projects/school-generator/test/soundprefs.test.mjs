// AU27: what the sound controls remember (soundprefs.js) and the editor's
// optional tick (editortick.js), in plain Node with no ffmpeg and no browser.
// Run `node --test 'test/*.test.mjs'` from Projects/school-generator.
//
// The pages are checked by test/tools/sound.mjs; this file holds the rules:
// storage that throws never throws out of here, a damaged record is repaired,
// the tick makes no AudioContext until it is turned on, and its cue is the
// level it says it is.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  WALK_SOUND_KEY, EDITOR_TICK_KEY, DEFAULT_VOLUME,
  storageOf, repairWalkSound, loadWalkSound, saveWalkSound, loadEditorTick, saveEditorTick,
} from '../js/soundprefs.js';
import { createEditorTick, tickSamples, TICK_PEAK_DB } from '../js/editortick.js';

const src = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

const memory = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
};
const refusing = () => ({
  getItem() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
  setItem() { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); },
  removeItem() { throw new Error('no'); },
});

// ---------------------------------------------------------------- storage

test('storageOf never throws, on a refused property read or on nothing', () => {
  assert.equal(storageOf(undefined), null);
  assert.equal(storageOf({}), null);
  assert.equal(storageOf({ get localStorage() { throw new DOMException('insecure', 'SecurityError'); } }), null);
  const s = memory();
  assert.equal(storageOf({ localStorage: s }), s);
});

test('the new keys are new: neither is a key the app already uses', () => {
  assert.equal(WALK_SOUND_KEY, 'sg-walk-sound');
  assert.equal(EDITOR_TICK_KEY, 'sg-editor-tick');
  for (const file of ['js/main.js', 'js/save-load.js', 'js/audio.js']) {
    assert.equal(src(file).includes("'sg-walk-sound'"), false, `${file} defines its own copy of the key`);
  }
});

// ---------------------------------------------------------------- the walk's volume

test('a first visit is the audio module\'s own 70%, not muted', () => {
  assert.deepEqual(loadWalkSound(memory()), { volume: DEFAULT_VOLUME, muted: false });
  assert.equal(DEFAULT_VOLUME, 0.7);
  assert.deepEqual(loadWalkSound(null), { volume: 0.7, muted: false });
});

test('the volume and the mute round-trip, and are separate values', () => {
  const s = memory();
  assert.equal(saveWalkSound(s, { volume: 0.3, muted: true }), true);
  assert.deepEqual(loadWalkSound(s), { volume: 0.3, muted: true });
  saveWalkSound(s, { volume: 0.3, muted: false });
  assert.deepEqual(loadWalkSound(s), { volume: 0.3, muted: false }, 'unmuting leaves the volume where it was');
  assert.deepEqual([...s.m.keys()], [WALK_SOUND_KEY]);
});

test('a damaged record is repaired on every load', () => {
  assert.deepEqual(repairWalkSound({ volume: 'loud', muted: 'yes' }), { volume: 0.7, muted: false });
  assert.deepEqual(repairWalkSound({ volume: 7, muted: true }), { volume: 1, muted: true });
  assert.deepEqual(repairWalkSound({ volume: -2 }), { volume: 0, muted: false });
  assert.deepEqual(repairWalkSound({ volume: NaN }), { volume: 0.7, muted: false });
  assert.deepEqual(repairWalkSound({ volume: Infinity }), { volume: 0.7, muted: false });
  assert.deepEqual(repairWalkSound([1, 2]), { volume: 0.7, muted: false });
  assert.deepEqual(repairWalkSound(null), { volume: 0.7, muted: false });
  const s = memory();
  s.setItem(WALK_SOUND_KEY, '{not json');
  assert.deepEqual(loadWalkSound(s), { volume: 0.7, muted: false });
  s.setItem(WALK_SOUND_KEY, '"a string"');
  assert.deepEqual(loadWalkSound(s), { volume: 0.7, muted: false });
});

test('storage that throws on read and on write loses nothing but the memory', () => {
  const s = refusing();
  assert.deepEqual(loadWalkSound(s), { volume: 0.7, muted: false });
  assert.equal(saveWalkSound(s, { volume: 0.2, muted: true }), false);
  assert.equal(saveWalkSound(null, { volume: 0.2, muted: true }), false);
  assert.equal(loadEditorTick(s), false);
  assert.equal(saveEditorTick(s, true), false);
  assert.equal(saveEditorTick(s, false), false);
});

test('the walk reads and writes only through soundprefs, and the exported template carries it', () => {
  const walk = src('js/walk-main.js');
  assert.ok(walk.includes("from './soundprefs.js'"));
  assert.ok(walk.includes('loadWalkSound(soundStore)') && walk.includes('saveWalkSound(soundStore'));
  assert.equal(/\blocalStorage\b/.test(walk.replace(/\/\/.*$/gm, '')), false, 'walk-main touches no global storage directly');
  const tpl = src('walk-template.html');
  assert.ok(tpl.includes("'sg-walk-sound'"), 'walk-template.html is stale: rebuild it with node tools/export-walk.mjs');
  assert.ok(tpl.includes('id="walk-volume"') && tpl.includes('id="walk-mute"'));
});

// ---------------------------------------------------------------- the editor tick

const fakeContext = () => {
  const log = { made: 0, started: 0, resumed: 0 };
  const makeContext = () => {
    log.made++;
    return {
      state: 'suspended', sampleRate: 44100, destination: {},
      resume() { log.resumed++; return Promise.resolve(); },
      createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; },
      createBufferSource: () => ({ connect() {}, start() { log.started++; } }),
    };
  };
  return { log, makeContext };
};

test('off by default: no AudioContext is made by boot, a placement, or a tick call', () => {
  const { log, makeContext } = fakeContext();
  const t = createEditorTick({ storage: memory(), makeContext });
  assert.equal(t.enabled, false);
  assert.equal(t.contextMade, false);
  assert.equal(t.tick('wall'), false);
  assert.equal(t.tick('door'), false);
  assert.equal(log.made, 0);
  assert.equal(log.started, 0);
});

test('turning it on makes the context and stores the choice; ticks then sound', () => {
  const { log, makeContext } = fakeContext();
  const s = memory();
  const t = createEditorTick({ storage: s, makeContext });
  t.setEnabled(true);
  assert.equal(log.made, 1);
  assert.equal(log.resumed >= 1, true, 'the toggle press resumes the context');
  assert.equal(s.getItem(EDITOR_TICK_KEY), '1');
  assert.equal(t.tick('wall'), true);
  assert.equal(t.tick('door'), true);
  assert.equal(log.started, 2);
  assert.equal(log.made, 1, 'one context for every tick');
  t.setEnabled(false);
  assert.equal(s.getItem(EDITOR_TICK_KEY), null);
  assert.equal(t.tick('wall'), false);
  assert.equal(log.started, 2);
});

test('remembered as on: the context waits for the first tick', () => {
  const { log, makeContext } = fakeContext();
  const s = memory();
  s.setItem(EDITOR_TICK_KEY, '1');
  const t = createEditorTick({ storage: s, makeContext });
  assert.equal(t.enabled, true);
  assert.equal(log.made, 0, 'nothing is made at boot even when remembered on');
  assert.equal(t.tick('wall'), true);
  assert.equal(log.made, 1);
});

test('a refusing storage or a failing context never throws out of the tick', () => {
  const t = createEditorTick({ storage: refusing(), makeContext: () => { throw new Error('no audio here'); } });
  assert.equal(t.enabled, false);
  assert.doesNotThrow(() => t.setEnabled(true));
  assert.equal(t.enabled, true);
  assert.equal(t.tick('wall'), false);
  assert.equal(t.contextMade, false);
});

test('the cue is quiet, finite, and ends at zero', () => {
  for (const kind of ['wall', 'door']) {
    for (const rate of [44100, 48000]) {
      const x = tickSamples(kind, rate);
      let peak = 0;
      for (const v of x) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); }
      const db = 20 * Math.log10(peak);
      assert.ok(Math.abs(db - TICK_PEAK_DB) < 0.05, `${kind} at ${rate}: peak ${db.toFixed(2)} dBFS`);
      assert.ok(db <= -3, 'under the -3 dBFS ceiling for effects');
      assert.equal(Math.abs(x[0]), 0, 'starts at zero');
      assert.equal(Math.abs(x[x.length - 1]), 0, 'ends at zero');
      assert.ok(x.length / rate < 0.06, 'under 60 ms');
    }
  }
  const w = tickSamples('wall'), d = tickSamples('door');
  assert.ok(w.length !== d.length || w.some((v, i) => v !== d[i]), 'a wall and a door sound different');
});

test('the editor wires the tick through onPlace at the wall run and both door cuts', () => {
  const editor = src('js/editor.js');
  assert.equal((editor.match(/placed\('wall'\)/g) || []).length, 1);
  assert.equal((editor.match(/placed\('door'\)/g) || []).length, 2);
  assert.ok(src('js/main.js').includes('onPlace: (kind) => editorTick.tick(kind)'));
  assert.ok(src('js/main.js').includes('createEditorTick({ storage: storageOf(window) })'));
  // the editor itself gained no audio of its own
  assert.equal(/AudioContext/.test(editor), false);
});
