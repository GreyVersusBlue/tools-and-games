// soundprefs.js — what a person set on the sound controls, kept across a
// reload (AU27). Two small records, each under a key of its own, so no
// existing key moves (locked decision #36):
//
//   sg-walk-sound    { volume: 0..1, muted: bool }   the saved standalone walk
//   sg-editor-tick   "1" or absent                   the editor's placing tick
//
// Everything here takes the storage as an argument and never reaches for a
// global, so a Node test can hand it a Map, a store that throws, or nothing.
// A saved walk is usually opened from file://, where some browsers refuse
// even the *property read* `window.localStorage` with a SecurityError, so
// `storageOf` is the one place that touches it and it never throws.
//
// No import: the walk export bundles walk-main.js's import graph, and a
// leaf module with no imports is the easiest thing for it to carry.

export const WALK_SOUND_KEY = 'sg-walk-sound';
export const EDITOR_TICK_KEY = 'sg-editor-tick';
export const DEFAULT_VOLUME = 0.7;   // audio.js's own starting volume

// The storage a page is allowed to use, or null. Never throws.
export function storageOf(win) {
  try {
    const s = win && win.localStorage;
    return s && typeof s.getItem === 'function' && typeof s.setItem === 'function' ? s : null;
  } catch { return null; }
}

// Whatever was stored, as the record it must be. This is the repair path:
// a volume that is not a finite number is the default, one out of range is
// clamped, and only the boolean `true` means muted.
export function repairWalkSound(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const v = typeof r.volume === 'number' && Number.isFinite(r.volume) ? r.volume : DEFAULT_VOLUME;
  return { volume: Math.min(1, Math.max(0, v)), muted: r.muted === true };
}

export function loadWalkSound(storage) {
  try {
    const text = storage ? storage.getItem(WALK_SOUND_KEY) : null;
    return repairWalkSound(text ? JSON.parse(text) : null);
  } catch { return repairWalkSound(null); }
}

// True when the write took.
export function saveWalkSound(storage, rec) {
  try {
    if (!storage) return false;
    storage.setItem(WALK_SOUND_KEY, JSON.stringify(repairWalkSound(rec)));
    return true;
  } catch { return false; }
}

export function loadEditorTick(storage) {
  try { return !!storage && storage.getItem(EDITOR_TICK_KEY) === '1'; } catch { return false; }
}

export function saveEditorTick(storage, on) {
  try {
    if (!storage) return false;
    if (on) storage.setItem(EDITOR_TICK_KEY, '1'); else storage.removeItem(EDITOR_TICK_KEY);
    return true;
  } catch { return false; }
}
