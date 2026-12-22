// The remembered mute (AU16). One key, one boolean, nothing else.
//
// Before this the mute button reset on every load: a visitor who silenced the
// walk had to do it again on each reload. Now the choice is read before the
// start button wires audio and written on every change.
//
// The key is new and project-local; no existing key is touched (#36). Every
// storage call is guarded: private modes and blocked site data make
// `window.localStorage` itself throw, or getItem/setItem throw, and none of
// that may stop the walk. A storage that fails is a walk that forgets, which
// is exactly what this piece did before.
//
// No imports on purpose, so test/smoke.mjs can load it under bare Node.

export const MUTE_KEY = 'blue-hour.muted';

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

// The music level (AU24): a second key, so nobody's mute or mix is touched. One
// whole number, 0 to 100, as the slider shows it. Anything unreadable, missing
// or out of range is full (100), which is the level the music always had.
export const MUSIC_KEY = 'blue-hour.music';
// The slider's step. A stored value is rounded to a multiple of it, so what the slider shows and what the gain does agree.
export const MUSIC_STEP = 5;

export function loadMusic(storage) {
  try {
    if (!storage) return 100;
    const raw = storage.getItem(MUSIC_KEY);
    if (raw === null || !/^\d{1,3}$/.test(raw)) return 100;
    const n = +raw;
    return n >= 0 && n <= 100 ? Math.min(100, Math.round(n / MUSIC_STEP) * MUSIC_STEP) : 100;
  } catch { return 100; }
}

/** Remember the music level (0-100). Returns whether the write took. */
export function saveMusic(storage, level) {
  try {
    if (!storage) return false;
    storage.setItem(MUSIC_KEY, String(Math.max(0, Math.min(100, Math.round(level / MUSIC_STEP) * MUSIC_STEP))));
    return true;
  } catch { return false; }
}
