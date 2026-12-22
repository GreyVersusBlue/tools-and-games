// editortick.js — an optional tick for placing a wall or a door in the
// editor (AU27). The editor is silent by design, and stays so: this is off
// until somebody turns it on, and until then no AudioContext exists at all —
// not made at boot, not made by a placement, not made by a tick() call.
//
// Turning it on is the gesture that makes the context. A reload that finds it
// remembered as on makes the context at the first tick instead, which is
// itself a click on the plan, so the browser allows it.
//
// The sample is plain arithmetic (`tickSamples`), so a Node test measures the
// level without a browser, and the page plays exactly those numbers.

import { loadEditorTick, saveEditorTick } from './soundprefs.js';

export const TICK_RATE = 44100;
export const TICK_PEAK_DB = -12;     // dBFS: a quiet cue, well under the walk's own

// A wall is a short low click, a door a slightly higher, brighter one with a
// second partial, so a person can tell them apart without looking.
const KINDS = {
  wall: { hz: 520, hz2: 0, ms: 38 },
  door: { hz: 840, hz2: 1260, ms: 46 },
};

export function tickSamples(kind, rate = TICK_RATE) {
  const k = KINDS[kind] || KINDS.wall;
  const n = Math.max(8, Math.round((rate * k.ms) / 1000));
  const out = new Float32Array(n);
  const attack = Math.max(2, Math.round(rate * 0.0015));
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const decay = Math.exp((-6 * i) / n);
    const rise = i < attack ? i / attack : 1;
    let v = Math.sin(2 * Math.PI * k.hz * t);
    if (k.hz2) v += 0.5 * Math.sin(2 * Math.PI * k.hz2 * t);
    out[i] = v * decay * rise;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  // The last few samples fade to exactly zero, so the cue never clicks at its end.
  const tail = Math.min(n, Math.round(rate * 0.004));
  for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
  const g = Math.pow(10, TICK_PEAK_DB / 20) / (peak || 1);
  for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}

// `makeContext` is how a context gets made (a test counts the calls);
// `storage` may be null.
export function createEditorTick({ storage = null, makeContext = defaultContext } = {}) {
  let on = loadEditorTick(storage);
  let ctx = null;
  const buffers = new Map();

  function ensure() {
    if (!ctx) {
      try { ctx = makeContext(); } catch { ctx = null; }
    }
    if (ctx && ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* fine */ }
    }
    return ctx;
  }

  function bufferFor(kind) {
    let b = buffers.get(kind);
    if (!b) {
      const s = tickSamples(kind, ctx.sampleRate || TICK_RATE);
      b = ctx.createBuffer(1, s.length, ctx.sampleRate || TICK_RATE);
      b.getChannelData(0).set(s);
      buffers.set(kind, b);
    }
    return b;
  }

  return {
    get enabled() { return on; },
    get contextMade() { return ctx !== null; },
    setEnabled(v) {
      on = !!v;
      saveEditorTick(storage, on);
      if (on) ensure();                // the toggle press is the gesture
    },
    // Returns true when a tick was started.
    tick(kind) {
      if (!on) return false;
      if (!ensure()) return false;
      try {
        const src = ctx.createBufferSource();
        src.buffer = bufferFor(kind);
        src.connect(ctx.destination);
        src.start();
        return true;
      } catch { return false; }
    },
  };
}

function defaultContext() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) throw new Error('no AudioContext');
  return new AC();
}
