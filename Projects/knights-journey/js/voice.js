// voice.js — "Read to me": the browser's own speech (the Web Speech API), so
// there are no audio files. Some browsers use an online voice; the game sends
// nothing itself.
//
// A scene is read as a queue of short pieces. Chrome stops a long utterance
// after about fifteen seconds with some voices, so each paragraph is cut at
// sentence ends into pieces of at most MAX characters. The element a piece
// came from gets the class "reading" while it is spoken.

const MAX = 220;

// Split text into pieces of at most `max` characters, at sentence ends where
// possible, then at commas, then at spaces. Exported for test/smoke.mjs.
export function chunks(text, max = MAX) {
  const out = [];
  const sentences = String(text).match(/[^.!?]+(?:[.!?]+["”'’)]*|$)\s*/g) ?? [];
  let cur = "";
  const push = s => { s = s.trim(); if (s) out.push(s); };
  for (const s of sentences) {
    if ((cur + s).length <= max) { cur += s; continue; }
    push(cur);
    cur = "";
    if (s.length <= max) { cur = s; continue; }
    // one very long sentence: cut at commas or spaces
    let rest = s;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(", ", max);
      if (cut < max / 3) cut = rest.lastIndexOf(" ", max);
      if (cut < 1) { push(rest.slice(0, max)); rest = rest.slice(max); continue; }
      push(rest.slice(0, cut + 1));
      rest = rest.slice(cut + 1);
    }
    cur = rest;
  }
  push(cur);
  return out;
}

export function createReader(win = globalThis) {
  const synth = win.speechSynthesis;
  const Utterance = win.SpeechSynthesisUtterance;
  const supported = Boolean(synth && Utterance);
  let run = 0;          // bumped on every stop, so a late onend from an old run is ignored
  let active = false;
  let lit = null;

  const unlight = () => { lit?.classList.remove("reading"); lit = null; };

  function stop() {
    run++;
    active = false;
    unlight();
    if (supported) synth.cancel();
  }

  // parts: [{ text, el? }]. Calls onEnd(true) when everything was read,
  // onEnd(false) if it was stopped first.
  function read(parts, { rate = 1, onEnd = () => {} } = {}) {
    stop();
    if (!supported) return false;
    const mine = ++run;
    const queue = parts.flatMap(p => chunks(p.text).map(text => ({ text, el: p.el ?? null })));
    if (!queue.length) return false;
    active = true;
    const voice = pickVoice();
    const next = () => {
      if (mine !== run) return;
      const item = queue.shift();
      if (!item) { active = false; unlight(); return onEnd(true); }
      const u = new Utterance(item.text);
      u.rate = rate;
      u.lang = "en";
      if (voice) u.voice = voice;
      u.onstart = () => {
        if (mine !== run) return;
        if (lit !== item.el) { unlight(); lit = item.el; lit?.classList.add("reading"); }
      };
      u.onend = next;
      u.onerror = e => {
        if (mine !== run) return;
        // "interrupted"/"canceled" come from our own stop(); anything else ends the run
        active = false;
        unlight();
        onEnd(false, e?.error);
      };
      synth.speak(u);
    };
    next();
    return true;
  }

  // Prefer a local English voice (works offline, no network), then any English one.
  function pickVoice() {
    const voices = synth.getVoices?.() ?? [];
    const en = voices.filter(v => /^en(-|_|$)/i.test(v.lang));
    return en.find(v => v.localService && v.default) ?? en.find(v => v.localService) ?? en[0] ?? null;
  }

  return {
    supported,
    read,
    stop,
    get active() { return active; },
  };
}
