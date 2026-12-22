// The remembered mute (AU16). One key, one boolean, nothing else.
//
// Before this the mute button reset on every load: a visitor who silenced the
// beach had to do it again on each reload. Now the choice is read before the
// start button wires audio and written on every change.
//
// The key is new and project-local; no existing key is touched (#36). Every
// storage call is guarded: private modes and blocked site data make
// `window.localStorage` itself throw, or getItem/setItem throw, and none of
// that may stop the walk. A storage that fails is a walk that forgets, which
// is exactly what this piece did before.
//
// No imports on purpose, so test/smoke.mjs can load it under bare Node.

export const MUTE_KEY = 'golden-hour.muted';

/** localStorage, or null when even reaching for it throws. */
export function browserStorage() {
  try { return window.localStorage; } catch { return null; }
}

/** The saved mute. No value, unreadable storage or any other text is "not muted" (the old first-visit default). */
export function loadMuted(storage) {
  try { return !!storage && storage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

/** Remember the mute. Returns whether the write took, which nothing needs to act on. */
export function saveMuted(storage, muted) {
  try {
    if (!storage) return false;
    storage.setItem(MUTE_KEY, muted ? '1' : '0');
    return true;
  } catch { return false; }
}
