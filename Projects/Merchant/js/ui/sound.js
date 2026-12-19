// Sound (DESIGN 3.6, ARCHITECTURE 10). Quiet desk sounds from assets/sound/, played through
// Web Audio with one master gain. Nothing is fetched, decoded or played until two things are
// true: the player has pressed something (the browser's rule and ours), and Sound is on.
// A missing file, a refused decode or a browser with no Web Audio is silence, never an error.
//
// The page calls `sound.cue(id, { delay })` where a moment happens (it reaches `play` only when sound is allowed); the ids are the manifest's.
// The test replaces `sound.play` with a spy, so everything goes through the object.

/** The one gain every sound passes through. The files all peak near -3.5 dBFS; at 0.6 they reach the speaker about 8 dB down. */
const MASTER = 0.6;

/** `audio` is the AudioContext class, `getJson` and `getBytes` fetch from `base`; the test hands in fakes,
    the page takes the defaults. `enabled()` says whether settings.sound is on right now. */
export function createSound({
  audio = globalThis.AudioContext ?? globalThis.webkitAudioContext,
  base = new URL('../../assets/sound/', import.meta.url),
  getJson = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}`); return r.json(); },
  getBytes = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); },
} = {}) {
  let enabled = () => false;
  let heard = false;            // the player has pressed something
  let ctx = null, master = null;
  let loading = null;           // the one load, started once
  const buffers = new Map();    // id -> AudioBuffer
  const live = new Set();       // sources that are playing now

  function stopAll() {
    for (const s of live) { try { s.stop(); } catch { /* already over */ } }
    live.clear();
  }

  async function load() {
    const list = await getJson(new URL('manifest.json', base));
    await Promise.all((Array.isArray(list) ? list : []).map(async entry => {
      try {
        const bytes = await getBytes(new URL(entry.file, base));
        const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(bytes, ok, no); p?.then?.(ok, no); });
        buffers.set(entry.id, buf);
      } catch { /* this one stays silent */ }
    }));
  }

  /** Call when the setting or the first press may have changed what is allowed. The load starts here and
      only here, so while Sound is off nothing is fetched, and the context is made inside the press. */
  function refresh() {
    if (!enabled()) { stopAll(); return; }
    if (!heard || !audio) return;
    if (!ctx) {
      try {
        ctx = new audio();
        master = ctx.createGain();
        master.gain.value = MASTER;
        master.connect(ctx.destination);
      } catch { ctx = null; return; }
    }
    if (ctx.state !== 'running') ctx.resume?.()?.catch?.(() => {});
    if (!loading) loading = load().catch(() => {});
  }

  /** Wire the setting and the first press. `listen` is the page (or a stand-in in a test). */
  function attach(isOn, listen) {
    enabled = isOn;
    // only a press the person made counts: a script's click is not a gesture, and the browser would refuse the sound anyway
    const press = e => { if (e?.isTrusted === false) return; heard = true; refresh(); };
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'click', 'touchend']) listen?.addEventListener(type, press, { capture: true, passive: true });
  }

  /** Play one sound. Returns true if it started. */
  function play(id, { delay = 0 } = {}) {
    if (!heard || !enabled() || !ctx || !buffers.has(id)) return false;
    if (ctx.state !== 'running') ctx.resume?.()?.catch?.(() => {});
    const src = ctx.createBufferSource();
    src.buffer = buffers.get(id);
    src.connect(master);
    src.onended = () => live.delete(src);
    live.add(src);
    try { src.start(ctx.currentTime + Math.max(0, delay)); } catch { live.delete(src); return false; }
    return true;
  }

  const api = {
    attach, refresh, play, stopAll,
    /** What the page calls where a moment happens. It asks `play` only when the player has pressed something
        and Sound is on, so a spy on `play` sees nothing otherwise. It goes through `api.play` so a spy is seen. */
    cue(id, opts) { return heard && enabled() ? api.play(id, opts) : false; },
    /** For tests: whether the first press has come, whether the files are loaded. */
    get heard() { return heard; },
    get ready() { return loading ?? Promise.resolve(); },
    get loaded() { return [...buffers.keys()]; },
  };
  return api;
}

export const sound = createSound();
