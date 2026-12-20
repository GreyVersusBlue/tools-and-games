// sound.js — every sound the shop makes. The cues are synthesized with
// WebAudio (D6, #1100); the one file is the café loop under the shop,
// composed and rendered offline (tools/music/, AU04, #1104).
//
// A leaf: it imports nothing. `isMuted` is asked on every cue rather than
// passed once, so the mute button takes effect mid-shift; `refresh()` asks it
// again for the music, which is a long sound already playing.
//
// Nothing makes a sound before the first tap or key (`unlock()`): a context
// made before a gesture starts suspended, its clock stands still, and every
// cue scheduled on it would play at once when it woke.
//
// Routing: each cue -> its own envelope gain -> `sfx` gain -> destination;
// the loop -> `music` gain -> destination. A square or sawtooth oscillator
// always goes through a low-pass filter first (smoke-sound.mjs walks the
// graph to hold that).
//
// `opts` is for the tests and the offline renders: `makeContext()` returns
// the context to use (a fake one in Node, an OfflineAudioContext in
// tools/render-cues.mjs), `loadMusic(ctx)` resolves to an AudioBuffer or null.

// Seconds in the loop: 32 bars of 4 beats at 76 bpm. The file may decode a
// few ms longer (MP3 padding); the loop point is this, not the file's end.
export const MUSIC_LOOP_SECONDS = 32 * 4 * 60 / 76;
export const MUSIC_URL = new URL('../audio/music/cafe-loop.mp3', import.meta.url).href;
// The file is mastered to -22 LUFS (rule 2) and plays at 0.4, about
// -30 LUFS: at full gain it sat about 8 LU over the serve tones, with the
// piano tune in the same register as the serve and the shot (verifier, #1104).
export const MUSIC_GAIN = 0.4;
// The door bell rings at most once in this many seconds. A tab coming back
// from the background lets the sim catch up in one frame, and four or five
// customers arriving at once were four or five bells on top of each other.
export const BELL_GAP_SECONDS = 0.5;
// Every cue the page calls. smoke-sound.mjs renders each one on a fake
// context and walks what it built.
export const CUES = ['shot', 'steam', 'blend', 'serve', 'doorBell', 'coin', 'dayEnd'];

export function createSound(isMuted, opts = {}){
  const makeContext = opts.makeContext || (() => {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    return AC ? new AC() : null;
  });
  const loadMusic = opts.loadMusic || (async ctx => {
    const res = await fetch(MUSIC_URL);
    if(!res.ok) throw new Error(`music ${res.status}`);
    const bytes = await res.arrayBuffer();
    return await new Promise((ok, no) => {
      const p = ctx.decodeAudioData(bytes, ok, no);
      if(p && p.then) p.then(ok, no);
    });
  });

  let ctx = null;
  let sfxBus = null;
  let musicBus = null;
  let noiseBuf = null;
  let unlocked = !!opts.unlocked;
  let music = null;          // the playing AudioBufferSourceNode
  let musicLoading = null;   // the decode in flight
  let musicFailed = false;
  let lastBell = -Infinity;  // context time of the last door bell
  let resuming = null;       // the resume() promise of the latest gesture

  function getCtx(){
    if(ctx) return ctx;
    try{ ctx = makeContext(); }catch(e){ ctx = null; }
    if(!ctx) return null;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = isMuted() ? 0 : MUSIC_GAIN;
    musicBus.connect(ctx.destination);
    return ctx;
  }

  // Two seconds of white noise, made once, from a fixed seed so an offline
  // render is the same twice.
  function noise(c){
    if(noiseBuf) return noiseBuf;
    const len = Math.floor(c.sampleRate * 2);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let s = 0x2545F491;
    for(let i=0;i<len;i++){
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
    }
    return noiseBuf;
  }

  // The context and its start time, or null when a cue must stay silent.
  function ready(){
    if(!unlocked || isMuted()) return null;
    const c = getCtx();
    if(!c) return null;
    return c;
  }

  // An envelope gain into the sfx bus: up to `peak` in `attack` seconds,
  // then an exponential fall to silence at `end`.
  function env(c, t0, peak, attack, end){
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
    g.connect(sfxBus);
    return g;
  }

  // One tone. Square and sawtooth go through a low-pass first, so nothing
  // harsh reaches the speaker raw.
  function tone(freq, duration, type, vol, delay){
    const c = ready();
    if(!c) return;
    try{
      const t0 = c.currentTime + (delay||0);
      const osc = c.createOscillator();
      osc.type = type||'sine';
      osc.frequency.setValueAtTime(freq, t0);
      const g = env(c, t0, vol||0.15, 0.005, duration);
      if(osc.type === 'square' || osc.type === 'sawtooth'){
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(Math.min(freq * 3, 4000), t0);
        lp.Q.setValueAtTime(0.7, t0);
        osc.connect(lp); lp.connect(g);
      } else {
        osc.connect(g);
      }
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }catch(e){}
  }

  // A noise source starting at t0 and stopping at t0+dur.
  function noiseSource(c, t0, dur){
    const src = c.createBufferSource();
    src.buffer = noise(c);
    src.loop = true;
    src.start(t0);
    src.stop(t0 + dur + 0.02);
    return src;
  }

  function steam(){
    const c = ready();
    if(!c) return;
    try{
      const t0 = c.currentTime, dur = 1.2;
      const src = noiseSource(c, t0, dur);
      // A hiss that climbs as the wand goes in: band-pass 2 kHz up to 6 kHz.
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.4, t0);
      bp.frequency.setValueAtTime(2000, t0);
      bp.frequency.exponentialRampToValueAtTime(6000, t0 + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.135, t0 + 0.08);
      g.gain.setValueAtTime(0.135, t0 + dur - 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      g.connect(sfxBus);
      src.connect(bp); bp.connect(g);
    }catch(e){}
  }

  function blend(){
    const c = ready();
    if(!c) return;
    try{
      const t0 = c.currentTime, dur = 1.5;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.12);
      g.gain.setValueAtTime(0.2, t0 + dur - 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      g.connect(sfxBus);
      // The jar: low-passed noise.
      const src = noiseSource(c, t0, dur);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(700, t0);
      lp.Q.setValueAtTime(0.9, t0);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.35, t0);
      src.connect(lp); lp.connect(ng); ng.connect(g);
      // The motor: a sine spinning up from 90 to 120 Hz, with a 7 Hz wobble.
      const motor = c.createOscillator();
      motor.type = 'sine';
      motor.frequency.setValueAtTime(90, t0);
      motor.frequency.linearRampToValueAtTime(120, t0 + 0.4);
      const wob = c.createOscillator();
      wob.type = 'sine';
      wob.frequency.setValueAtTime(7, t0);
      const wobDepth = c.createGain();
      wobDepth.gain.setValueAtTime(5, t0);
      wob.connect(wobDepth); wobDepth.connect(motor.frequency);
      const mg = c.createGain();
      mg.gain.setValueAtTime(0.4, t0);
      motor.connect(mg); mg.connect(g);
      motor.start(t0); wob.start(t0);
      motor.stop(t0 + dur + 0.02); wob.stop(t0 + dur + 0.02);
    }catch(e){}
  }

  // The bell over the door: two sine partials, the upper one fading first.
  function doorBell(){
    const c = ready();
    if(!c) return;
    if(c.currentTime - lastBell < BELL_GAP_SECONDS) return;
    lastBell = c.currentTime;
    try{
      const t0 = c.currentTime;
      for(const [f, v, d] of [[1300, 0.12, 0.8], [2600, 0.06, 0.5]]){
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t0);
        o.connect(env(c, t0, v, 0.004, d));
        o.start(t0); o.stop(t0 + d + 0.02);
      }
    }catch(e){}
  }

  // A coin on the counter: two short bright strikes and a tick of noise.
  function coin(){
    const c = ready();
    if(!c) return;
    try{
      const t0 = c.currentTime + 0.05;
      for(const [dt, f, v] of [[0, 2350, 0.09], [0, 3520, 0.05], [0.075, 2790, 0.08], [0.075, 4180, 0.04]]){
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t0 + dt);
        o.connect(env(c, t0 + dt, v, 0.002, 0.28));
        o.start(t0 + dt); o.stop(t0 + dt + 0.3);
      }
      const src = noiseSource(c, t0, 0.03);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5000, t0);
      src.connect(hp); hp.connect(env(c, t0, 0.08, 0.001, 0.03));
    }catch(e){}
  }

  // The day is over: three soft falling notes, G, E, C.
  function dayEnd(){
    for(const [i, f] of [[0, 784], [1, 659], [2, 523]]){
      tone(f, i === 2 ? 1.1 : 0.55, 'triangle', 0.12, i * 0.32);
    }
  }

  /* ---------- the café loop ---------- */

  function startMusic(){
    if(music || musicLoading || musicFailed || !unlocked || isMuted()) return musicLoading;
    const c = getCtx();
    if(!c) return null;
    musicLoading = Promise.resolve().then(() => loadMusic(c)).then(buf => {
      musicLoading = null;
      if(!buf || music) return;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = Math.min(buf.duration, MUSIC_LOOP_SECONDS);
      src.connect(musicBus);
      src.start();
      music = src;
    }, () => { musicLoading = null; musicFailed = true; });
    return musicLoading;
  }

  // Mute or unmute the loop to match isMuted(). Cheap: renderAll calls it.
  function refresh(){
    if(!ctx) return;
    const want = isMuted() ? 0 : MUSIC_GAIN;
    // AudioParam values are float32: 0.4 reads back as 0.4000000059604645.
    if(Math.abs(musicBus.gain.value - want) > 1e-6){
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(want, ctx.currentTime);
      musicBus.gain.value = want;
    }
    return isMuted() ? null : startMusic();
  }

  // The first tap or key: wake the context and start the loop. Any state
  // but 'running' is asked to resume (iOS also has 'interrupted').
  function unlock(){
    unlocked = true;
    const c = getCtx();
    if(!c) return null;
    if(c.state !== 'running' && c.resume) { try{ resuming = c.resume(); }catch(e){} }
    return refresh();
  }

  // Listen on `target` (the page's document) for a tap, click or key, and
  // unlock on each one until the context is actually running; only then stop
  // listening. iOS Safari can refuse a resume() that was not made inside a
  // gesture it accepts, and a listener dropped after the first tap left the
  // shop silent for good.
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  function attachUnlock(target){
    const drop = () => { for(const ev of GESTURES) target.removeEventListener(ev, on, true); };
    const check = () => { if(!ctx || ctx.state === 'running') drop(); };
    function on(){
      unlock();
      check();
      Promise.resolve(resuming).then(check, () => {});
    }
    for(const ev of GESTURES) target.addEventListener(ev, on, true);
    return on;
  }

  return {
    shot(){ tone(880,0.1,'square',0.12); tone(700,0.1,'square',0.08,0.07); },
    steam,
    blend,
    serve(happy){
      if(happy){ tone(660,0.12,'sine',0.16); tone(990,0.16,'sine',0.14,0.09); }
      else { tone(320,0.2,'sine',0.12); tone(260,0.22,'sine',0.1,0.08); }
    },
    doorBell,
    coin,
    dayEnd,
    unlock,
    attachUnlock,
    refresh,
    startMusic,
    get context(){ return ctx; },
    get unlocked(){ return unlocked; },
    get musicPlaying(){ return !!music; },
    get musicGain(){ return musicBus ? musicBus.gain.value : null; },
  };
}
