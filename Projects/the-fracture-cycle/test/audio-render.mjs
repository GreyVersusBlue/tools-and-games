// test/audio-render.mjs — renders The Fracture Cycle's sound offline.
//
// The graph in audio.js takes any BaseAudioContext, so Chromium's
// OfflineAudioContext runs the very code the page runs live. This helper is
// handed a page that is on the game's origin, imports audio.js there, renders a
// named scenario and brings the samples back as a Float32Array. It is shared by
// test/audio-browser.mjs (measures them) and tools/render-review.mjs (writes
// them out as MP3 for the outbox).

export const RATE = 48000;

/** Every scenario: what is applied when, how long, and what plays. */
export const SCENARIOS = {
  // the bed alone, settled
  "drone-calm":      { seconds: 14, steps: [{ at: 0, hold: [], dire: false }] },
  "drone-fragments": { seconds: 14, steps: [{ at: 0, hold: ["radiant", "dire", "invoker"], dire: false }] },
  "drone-dire":      { seconds: 14, steps: [{ at: 0, hold: ["radiant"], dire: true }] },
  // calm, then dire at 6 s, then recovered at 14 s: the filter closes, then eases back
  "drone-turns":     { seconds: 24, steps: [{ at: 0, hold: ["radiant"], dire: false }, { at: 6, hold: ["radiant"], dire: true }, { at: 14, hold: ["radiant"], dire: false }] },
  // a fragment picked up at 6 s
  "drone-gains":     { seconds: 14, steps: [{ at: 0, hold: [], dire: false }, { at: 6, hold: ["invoker"], dire: false }] },
  // starts, then stops at 8 s
  "drone-stops":     { seconds: 12, steps: [{ at: 0, hold: [], dire: false }], stopAt: 8 },
  // one-shots over silence (the bed is built but never applied)
  "click":           { seconds: 1, shots: [{ at: 0.1, cue: "click" }] },
  "shimmer":         { seconds: 4, shots: [{ at: 0.1, cue: "shimmer", fragment: "radiant" }] },
  "bell":            { seconds: 7, shots: [{ at: 0.1, cue: "bell" }] },
  // the one-shots over a settled drone, as played
  "mix":             { seconds: 14, steps: [{ at: 0, hold: ["radiant"], dire: false }], shots: [{ at: 5, cue: "click" }, { at: 7, cue: "shimmer", fragment: "radiant" }, { at: 10, cue: "bell" }] },
};

/** The page-side renderer, as source text so both engines accept it. */
const PAGE_SIDE = `async (url, name, scenario, rate) => {
  const audio = await import(url);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(1, Math.round(scenario.seconds * rate), rate);
  const g = audio.buildGraph(ctx);
  const state = hold => ({ align: 0, fragments: hold });
  let prev = null;
  for (const s of scenario.steps || []) {
    const target = audio.droneTarget({ align: s.dire ? -3 : 0, fragments: s.hold });
    g.apply(target, s.at, audio.easeSeconds(prev, target));
    prev = target;
  }
  for (const s of scenario.shots || []) {
    if (s.cue === "click") g.click(s.at);
    else if (s.cue === "shimmer") g.shimmer(s.at, audio.GLASS[s.fragment]);
    else if (s.cue === "bell") g.bell(s.at);
  }
  if (scenario.stopAt != null) g.stop(scenario.stopAt);
  const buf = await ctx.startRendering();
  const f = buf.getChannelData(0);
  const bytes = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}`;

/** Render one scenario on `page`; `base` is the server's origin. */
export async function render(page, base, name, scenario = SCENARIOS[name]) {
  const url = `${base}/Projects/the-fracture-cycle/audio.js`;
  const b64 = await page.evaluate(`(${PAGE_SIDE})(${JSON.stringify(url)}, ${JSON.stringify(name)}, ${JSON.stringify(scenario)}, ${RATE})`);
  const buf = Buffer.from(b64, "base64");
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}
