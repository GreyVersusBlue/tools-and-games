// All-procedural Web Audio soundscape — no external files, loops forever.
//   • Ocean: two filtered-noise layers; the "wash" layer swells in sync
//     with the visual swash cycle passed in from the ocean sim.
//   • Wind: faint band-passed noise with slow wander.
//   • Gulls: synthesized descending cries at random intervals.
//   • Footsteps: soft sand scuffs while walking.
//   • Plane: low rumble that pans and swells across the flyover.
//   • Splash: short noise burst for dolphin entries.
//
// To swap in a real recording later: replace startOcean() with an
// <audio loop> element or fetch+decodeAudioData of your file, and keep
// the rest as-is.

//   • Small finds (AU23): a shell's tink, the journal's page turn, the lighthouse's
//     distant horn, and after dark a very sparse plucked line. None of these
//     draws Math.random (the game's own cues do; these are deterministic or run
//     from their own seeded generator), and none is scheduled while the sound is
//     muted or the context is not running, so nothing queues up behind a hidden
//     tab or a mute.

// The night line. A pluck every 20 to 40 s, and only once nightT has passed its
// threshold: the gulls are gone and the crickets are in by then (their own
// thresholds are 0.5 and 0.4 below). Written from scratch, no tune: the notes
// walk a D-major pentatonic scale by a seeded random step, so the line has no
// melody to quote, and the same night always plays the same notes.
export const NIGHT_PLUCK_AT = 0.6;
export const NIGHT_PLUCK_MIN = 20, NIGHT_PLUCK_MAX = 40;
export const NIGHT_PLUCK_SEED = 0x6f1d3a;
// D4 E4 F#4 A4 B4 D5 E5 F#5 A5, in Hz (equal temperament, A4 = 440).
export const NIGHT_SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
// The lighthouse horn sounds only once night is this far down (its lamp is full on by 0.56).
export const HORN_AT = 0.6;
// The lamp's turns between two horns: 4 to 7, drawn from the module's own generator so the
// pattern is the same every night and no game random number is spent.
export const HORN_TURNS_MIN = 4, HORN_TURNS_MAX = 7;
export const HORN_SEED = 0x1f9c47;
// A frame's dt is capped at this inside the night line, so a stalled frame can neither skip a
// timer nor bunch notes, and the gap it draws leaves room for the overshoot (see _pluckGap).
const DT_CAP = 0.25;
export const HORN_MIN_GAP = 30;   // seconds of audio-clock between two horns, whatever calls
// Per shell kind: the pitch of its tink (a stone is not a glass).
export const TINK_PITCH = { cockle: 1, whelk: 0.84, sanddollar: 1.19, seaglass: 1.5 };

// A small seeded generator (mulberry32). The audio module keeps its own so the
// night line never draws from the game's random stream.
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this._gullTimer = 4;
    this._stepPhase = 0;
    // Night layers (set every frame by main.js from the palette's nightT).
    this._nightT = 0;
    this._cricketTimer = 2;
    this._owlTimer = 70;
    // Campfire (proximity 0..1, set every frame by main.js).
    this._fireProx = 0;
    this._crackleTimer = 0;
    // Set by main.js. Fired on the same phase counter that triggers the
    // footstep sound, so footprints land in step with the sound that already
    // exists rather than carrying a second counter of their own.
    this.onFootstep = null;
    // The night line's own generator and clock (AU23).
    this._nightRng = seededRng(NIGHT_PLUCK_SEED);
    this._pluckTimer = null;      // null = not armed: night has not passed its threshold, or we were muted / hidden
    this._pluckNote = 3;          // index into NIGHT_SCALE
    this._lastHornAt = -1e9;
    this._hornRng = seededRng(HORN_SEED);
  }

  // `ctx` is for the offline level tool (tools/audio-levels.mjs) and the tests;
  // the page never passes one.
  init(ctx = null) {
    if (this.ctx) return;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;   // a remembered mute starts silent (AU16)
    // master → muffle → destination. The muffle is wide open on land and
    // closes down as a wader gets toward knee depth — the world going soft
    // around your legs.
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 20000;
    this.master.connect(this.muffle).connect(ctx.destination);
    this._noiseBuf = this._makeNoise(4);
    this._startOcean();
    this._startWind();
    this._startCaveReverb();
  }

  // The cave's acoustics: a ConvolverNode fed a SYNTHESIZED impulse response
  // (1.4 s of exponentially decaying noise — still zero files). The wash layer
  // taps into it through a send gain that opens as the walker steps inside,
  // so the surf you were hearing becomes a boom you are standing in.
  _startCaveReverb() {
    const ctx = this.ctx;
    const seconds = 1.4;
    const ir = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    this.caveSend = ctx.createGain();
    this.caveSend.gain.value = 0;
    this.caveSend.connect(conv).connect(this.master);
    if (this._pendingCaveTap) { this._pendingCaveTap.connect(this.caveSend); this._pendingCaveTap = null; }
    this._caveT = 0;
    this._dripTimer = 2;
  }

  // 0..1: how far inside the cave the walker is. main.js writes it per frame.
  setCave(t) { this._caveT = t; }

  // 'sand' | 'wood' — what the next footstep lands on.
  setSurface(s) { this._surface = s; }

  // The curlew: a long liquid two-part whistle, rising then bubbling down.
  // The estuary's voice. Deliberately not in the journal — not everything
  // should be collectable, and a cry with no bird attached is the point.
  curlew(pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner).connect(this.master); }
    else out.connect(this.master);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1250, t0);
    osc.frequency.linearRampToValueAtTime(1950, t0 + 0.55);
    // the bubbling descent
    for (let i = 0; i < 7; i++) {
      const s = t0 + 0.62 + i * 0.11;
      osc.frequency.setValueAtTime(1750 - i * 110, s);
      osc.frequency.linearRampToValueAtTime(1500 - i * 110, s + 0.07);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.022, t0 + 0.2);
    g.gain.setValueAtTime(0.022, t0 + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0004, t0 + 1.6);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 1600; filt.Q.value = 1.1;
    osc.connect(filt).connect(g).connect(out);
    osc.start(t0); osc.stop(t0 + 1.7);
  }

  // One drip, into the reverb, for the cave.
  _drip() {
    const ctx = this.ctx, t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f = 900 + Math.random() * 900;
    osc.frequency.setValueAtTime(f, t0);
    osc.frequency.exponentialRampToValueAtTime(f * 0.6, t0 + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.03 * this._caveT, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0003, t0 + 0.09);
    osc.connect(g).connect(this.caveSend);
    osc.start(t0); osc.stop(t0 + 0.1);
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.1);
  }

  _makeNoise(seconds) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      lp = lp * 0.86 + w * 0.14;      // pre-soften: pinkish
      d[i] = lp * 2.4;
    }
    return buf;
  }

  _noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    src.start();
    return src;
  }

  _startOcean() {
    const ctx = this.ctx;
    // Bed: constant deep surf
    const bed = this._noiseSource();
    const bedFilt = ctx.createBiquadFilter();
    bedFilt.type = 'lowpass'; bedFilt.frequency.value = 420; bedFilt.Q.value = 0.4;
    const bedGain = ctx.createGain(); bedGain.gain.value = 0.16;
    bed.connect(bedFilt).connect(bedGain).connect(this.master);
    this.bedFilt = bedFilt;
    this.bedGain = bedGain;

    // Wash: brighter layer that swells with each slap
    const wash = this._noiseSource();
    const washFilt = ctx.createBiquadFilter();
    washFilt.type = 'bandpass'; washFilt.frequency.value = 1400; washFilt.Q.value = 0.5;
    this.washGain = ctx.createGain(); this.washGain.gain.value = 0.0;
    wash.connect(washFilt).connect(this.washGain).connect(this.master);
    this.washFilt = washFilt;
    // The wash also feeds the cave reverb send (built in init just after).
    if (this.caveSend) this.washGain.connect(this.caveSend);
    else this._pendingCaveTap = this.washGain;
  }

  _startWind() {
    const ctx = this.ctx;
    const wind = this._noiseSource();
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 300; filt.Q.value = 1.2;
    const gain = ctx.createGain(); gain.gain.value = 0.05;
    this.windGain = gain;
    wind.connect(filt).connect(gain).connect(this.master);
    // slow wander
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(filt.frequency);
    lfo.start();
  }

  // called every frame; swash 0..1 from the ocean sim, moving = walking,
  // wadeT 0..1 = how close to the knee-depth wading limit controls.js has let
  // the walker go (0 on dry sand)
  update(dt, swash, moving, wadeT = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._wadeT = wadeT;

    // Ocean wash follows the visual wave (louder + brighter at run-up) and now
    // also the walker wading in — standing in the water should sound different
    // from standing on the sand watching it, not just look different.
    const target = 0.03 + Math.pow(swash, 1.6) * 0.22 + wadeT * 0.18;
    this.washGain.gain.setTargetAtTime(target, t, 0.25);
    this.washFilt.frequency.setTargetAtTime(900 + swash * 1300 + wadeT * 500, t, 0.3);

    // Gull cries — gulls roost as real dusk sets in, so the cries thin out and
    // stop rather than carrying on over a starfield.
    if (this._nightT < 0.5) {
      this._gullTimer -= dt;
      if (this._gullTimer <= 0) {
        this._gullTimer = (5 + Math.random() * 14) * (1 + this._nightT * 3);
        this._gullCry();
      }
    }

    // Crickets take over from the gulls. Chirp trains from random stereo spots,
    // starting sparse at dusk and settling into the steady night bed.
    if (this._nightT > 0.4) {
      this._cricketTimer -= dt;
      if (this._cricketTimer <= 0) {
        this._cricketTimer = 0.9 + Math.random() * (3.5 - this._nightT * 2);
        this._cricketChirp();
      }
    }

    // One owl, far off, rarely. The night's landmark sound.
    if (this._nightT > 0.85) {
      this._owlTimer -= dt;
      if (this._owlTimer <= 0) {
        this._owlTimer = 60 + Math.random() * 80;
        this._owlHoot();
      }
    }

    // The night's plucked line (AU23): its own clock, its own seeded generator.
    this._tickNightLayer(dt);

    // Wind eases off after dark — the day's onshore breeze lying down.
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.05 * (1 - this._nightT * 0.55), t, 0.5);
    }

    // Surf on rocks (the headland) is deeper and heavier than surf on sand,
    // and the cave squeezes everything down further while the reverb opens.
    if (this.bedFilt) {
      const mix = this._headlandMix || 0;
      const cave = this._caveT || 0;
      this.bedFilt.frequency.setTargetAtTime((420 - mix * 150) * (1 - cave * 0.55), t, 0.8);
      this.bedGain.gain.setTargetAtTime(0.16 + mix * 0.06, t, 0.8);
    }
    if (this.caveSend) {
      this.caveSend.gain.setTargetAtTime((this._caveT || 0) * 0.85, t, 0.5);
      if (this._caveT > 0.25) {
        this._dripTimer -= dt;
        if (this._dripTimer <= 0) {
          this._dripTimer = 1.5 + Math.random() * 4;
          this._drip();
        }
      }
    }

    // The curlew calls across the estuary, daylight and dusk.
    if ((this._estuaryMix || 0) > 0.35 && this._nightT < 0.8) {
      this._curlewTimer = (this._curlewTimer ?? 20) - dt;
      if (this._curlewTimer <= 0) {
        this._curlewTimer = 35 + Math.random() * 50;
        this.curlew(Math.random() * 1.4 - 0.7);
      }
    }

    // Underwater-adjacent: the world softens as the wade deepens.
    if (this.muffle) {
      const deep = Math.max(0, (this._wadeT || 0) - 0.55) / 0.45;
      this.muffle.frequency.setTargetAtTime(20000 - deep * 14500, t, 0.3);
    }

    // Campfire crackle: sparse filtered pops, rate and level scaled by how close
    // the walker is standing. The low fire rumble is a lazy-built bed.
    if (this._fireProx > 0.02) {
      if (!this._fireBed) this._startFireBed();
      this._crackleTimer -= dt;
      if (this._crackleTimer <= 0) {
        this._crackleTimer = 0.05 + Math.random() * 0.3;
        this._cracklePop();
      }
    }
    if (this._fireBed) {
      this._fireBed.gain.setTargetAtTime(this._fireProx * 0.05, t, 0.3);
    }

    // Footsteps
    if (moving) {
      this._stepPhase += dt * 2.1;
      if (this._stepPhase >= 1) {
        this._stepPhase = 0;
        this._footstep();
        this.onFootstep?.();
      }
    } else {
      this._stepPhase = 0.7;
    }
  }

  // vol: per-cry peak. panSpread: how far off-centre the cry may sit — the
  // squabble on the sand in front of you is loud and centred, the wheeling
  // cries overhead are quiet and anywhere.
  _gullCry(vol = 0.035, panSpread = 0.8) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const out = ctx.createGain();
    out.gain.value = 0;
    if (pan) { pan.pan.value = (Math.random() * 2 - 1) * panSpread; out.connect(pan).connect(this.master); }
    else out.connect(this.master);

    const cries = 1 + (Math.random() * 3 | 0);
    for (let i = 0; i < cries; i++) {
      const start = t0 + i * (0.32 + Math.random() * 0.1);
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const f0 = 950 + Math.random() * 350;
      osc.frequency.setValueAtTime(f0, start);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.55, start + 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(vol + Math.random() * vol * 0.6, start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass'; filt.frequency.value = f0; filt.Q.value = 2.5;
      osc.connect(filt).connect(g).connect(out);
      osc.start(start); osc.stop(start + 0.35);
    }
    out.gain.setValueAtTime(1, t0);
  }

  // main.js writes these once per frame from the single palette writer, so the
  // soundscape can never disagree with the sky about what time it is.
  setNight(nightT) { this._nightT = nightT; }
  setFire(proximity) { this._fireProx = proximity; }

  _cricketChirp() {
    const ctx = this.ctx, t0 = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const out = ctx.createGain(); out.gain.value = 1;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; out.connect(pan).connect(this.master); }
    else out.connect(this.master);
    const f = 4100 + Math.random() * 500;
    const pulses = 4 + (Math.random() * 4 | 0);
    const vol = (0.006 + Math.random() * 0.006) * this._nightT;
    for (let i = 0; i < pulses; i++) {
      const start = t0 + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(vol, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
      osc.connect(g).connect(out);
      osc.start(start); osc.stop(start + 0.05);
    }
  }

  _owlHoot() {
    const ctx = this.ctx, t0 = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const out = ctx.createGain(); out.gain.value = 1;
    if (pan) { pan.pan.value = Math.random() < 0.5 ? -0.6 : 0.6; out.connect(pan).connect(this.master); }
    else out.connect(this.master);
    // Two notes, hoo-HOOO, each a soft sine pair with a breathy attack.
    const notes = [[370, 0, 0.28], [330, 0.42, 0.55]];
    for (const [f, off, dur] of notes) {
      const start = t0 + off;
      for (const mult of [1, 0.5]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * mult, start);
        osc.frequency.linearRampToValueAtTime(f * mult * 0.93, start + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, start);
        g.gain.linearRampToValueAtTime(mult === 1 ? 0.028 : 0.012, start + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0005, start + dur);
        osc.connect(g).connect(out);
        osc.start(start); osc.stop(start + dur + 0.05);
      }
    }
  }

  // Squabbling gulls on the sand right in front of you: louder, centred.
  squabble() {
    if (!this.ctx) return;
    this._gullCry(0.05, 0.3);
  }

  // Sanderling contact peeps: a quick run of very high, very short chirps.
  peep(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner).connect(this.master); }
    else out.connect(this.master);
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const start = t0 + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = 3400 + Math.random() * 600;
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, start + 0.03);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.014 * vol, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0003, start + 0.06);
      osc.connect(g).connect(out);
      osc.start(start); osc.stop(start + 0.08);
    }
  }

  // One low pelican croak — half frog, half door.
  croak(pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner).connect(this.master); }
    else out.connect(this.master);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t0);
    osc.frequency.linearRampToValueAtTime(88, t0 + 0.3);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 500; filt.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.03, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.35);
    osc.connect(filt).connect(g).connect(out);
    osc.start(t0); osc.stop(t0 + 0.4);
  }

  // A seal's bark: two rough pulses through a vowel-ish bandpass.
  bark(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner).connect(this.master); }
    else out.connect(this.master);
    for (let i = 0; i < 2; i++) {
      const start = t0 + i * 0.28;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150 + Math.random() * 30, start);
      osc.frequency.exponentialRampToValueAtTime(95, start + 0.18);
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass'; filt.frequency.value = 620; filt.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.045 * vol, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.22);
      osc.connect(filt).connect(g).connect(out);
      osc.start(start); osc.stop(start + 0.26);
    }
  }

  // The soundscape's sense of place: how "headland" and how "estuary" it is
  // here (0..1 each). Rocks deepen the surf; the estuary brings the curlew.
  // One writer per frame, from main.js, off field.js's regionWeights.
  setRegionMix(headland, estuary = 0) {
    this._headlandMix = headland;
    this._estuaryMix = estuary;
  }

  // A stone touching water on its way past — a bright little tap, panned to
  // where it happened. Higher and quieter as the skips die off (the caller
  // passes vol down each skip).
  plink(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner).connect(this.master); }
    else out.connect(this.master);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f = 900 + Math.random() * 300 + (1 - vol) * 500;
    osc.frequency.setValueAtTime(f, t0);
    osc.frequency.exponentialRampToValueAtTime(f * 0.7, t0 + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.05 * vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.12);
    osc.connect(g).connect(out);
    osc.start(t0); osc.stop(t0 + 0.15);
    // and the smallest splash under it
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 2400; filt.Q.value = 1;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0, t0);
    g2.gain.linearRampToValueAtTime(0.02 * vol, t0 + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.09);
    src.connect(filt).connect(g2).connect(out);
    src.start(t0, Math.random() * 2); src.stop(t0 + 0.1);
  }

  // A stone coming down on sand instead: dull, low, done.
  thud() {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf; src.loop = true;
    src.playbackRate.value = 0.5;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.14);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0, Math.random() * 2); src.stop(t0 + 0.16);
  }

  _startFireBed() {
    const ctx = this.ctx;
    const src = this._noiseSource();
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 180; filt.Q.value = 0.5;
    const gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(filt).connect(gain).connect(this.master);
    this._fireBed = gain;
  }

  _cracklePop() {
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf; src.loop = true;
    src.playbackRate.value = 1.5 + Math.random() * 1.5;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1400 + Math.random() * 2600;
    filt.Q.value = 1.5;
    const g = ctx.createGain();
    const vol = (0.015 + Math.random() * 0.035) * this._fireProx;
    const dur = 0.02 + Math.random() * 0.05;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0, Math.random() * 2); src.stop(t0 + dur + 0.02);
  }

  _footstep() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const wood = this._surface === 'wood';
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.2;
    const filt = ctx.createBiquadFilter();
    // Sand scuffs; planking knocks. Same noise, different body.
    filt.type = wood ? 'bandpass' : 'lowpass';
    filt.frequency.value = wood ? 1100 + Math.random() * 300 : 700 + Math.random() * 300;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(wood ? 0.04 : 0.05, t0 + (wood ? 0.012 : 0.03));
    g.gain.exponentialRampToValueAtTime(0.001, t0 + (wood ? 0.09 : 0.16));
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0, Math.random() * 2); src.stop(t0 + 0.2);
    if (wood) {
      // The hollow under the boards.
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150 + Math.random() * 40, t0);
      osc.frequency.exponentialRampToValueAtTime(95, t0 + 0.08);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0, t0);
      g2.gain.linearRampToValueAtTime(0.035, t0 + 0.008);
      g2.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.12);
      osc.connect(g2).connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.14);
    }
  }

  splash(vol = 0.15) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 1800; filt.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol * 0.25, t0 + 0.05);  // distant → quiet
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.6);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0, Math.random() * 2); src.stop(t0 + 0.7);
  }

  // ---------- Small finds and the night line (AU23) ----------

  // Whether a cue may be scheduled right now: a context that is running (not
  // suspended behind a hidden tab or a missing gesture) and not muted. A cue
  // refused here is dropped, never queued, so nothing sounds late in a burst.
  _live() { return !!this.ctx && this.ctx.state === 'running' && !this.muted; }

  // A shell examined: one small hard tink, two inharmonic partials, the upper one
  // dying first. Pitch follows the kind (stone, sea glass), so no random draw.
  shellTink(kind = 'cockle') {
    if (!this._live()) return false;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const k = TINK_PITCH[kind] ?? 1;
    const out = ctx.createGain(); out.gain.value = 1;
    out.connect(this.master);
    for (const [f, peak, dur] of [[2350 * k, 0.05, 0.3], [5870 * k, 0.02, 0.1]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0003, t0 + dur);
      osc.connect(g).connect(out);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    return true;
  }

  // The journal opening or closing: a paper rustle (band-passed noise sweeping
  // up) and the soft flap of the leaf settling. A fixed noise offset, no draw.
  pageTurn() {
    if (!this._live()) return false;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const rustle = ctx.createBufferSource();
    rustle.buffer = this._noiseBuf; rustle.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(1500, t0);
    bp.frequency.exponentialRampToValueAtTime(4200, t0 + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.045, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.22);
    rustle.connect(bp).connect(g).connect(this.master);
    rustle.start(t0, 0.5); rustle.stop(t0 + 0.25);
    const flap = ctx.createBufferSource();
    flap.buffer = this._noiseBuf; flap.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0, t0 + 0.15);
    g2.gain.linearRampToValueAtTime(0.03, t0 + 0.165);
    g2.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.26);
    flap.connect(lp).connect(g2).connect(this.master);
    flap.start(t0 + 0.15, 1.1); flap.stop(t0 + 0.28);
    return true;
  }

  /** How many turns of the lamp until the next horn: 4 to 7, from the module's own generator. */
  nextHornTurns() { return HORN_TURNS_MIN + this._hornRng() * (HORN_TURNS_MAX - HORN_TURNS_MIN); }

  // The lighthouse horn, far off: two tones a major third apart (G3 and B3: low, but high enough for a small speaker to play) through a lowpass,
  // a slow swell and a longer fall. `near` 0..1 is how close the walker is (the
  // lamp is 600 m west of the home beach, so mostly it is far). Only at night,
  // and never twice inside HORN_MIN_GAP seconds of the audio clock.
  lighthouseHorn(near = 0.3) {
    if (!this._live() || this._nightT < HORN_AT) return false;
    const ctx = this.ctx, t0 = ctx.currentTime;
    if (t0 - this._lastHornAt < HORN_MIN_GAP) return false;
    this._lastHornAt = t0;
    const level = 0.8 + 0.2 * Math.max(0, Math.min(1, near));
    const peak = 0.0162 * level;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.value = 700 + 100 * level;   // open enough that the harmonics (300-700 Hz) get past the night beds and a small speaker
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.4);
    g.gain.setValueAtTime(peak, t0 + 1.3);
    g.gain.exponentialRampToValueAtTime(0.0004, t0 + 2.6);
    lp.connect(g).connect(this.master);
    for (const f of [196, 197.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.linearRampToValueAtTime(f * 0.96, t0 + 2.6);
      osc.connect(lp);
      osc.start(t0); osc.stop(t0 + 2.7);
    }
    return true;
  }

  // A hidden tab or a lost gesture: forget the night line's countdown, so the
  // next note is a fresh 20 to 40 s away and not owed.
  pauseNight() { this._pluckTimer = null; }

  // How long until the next pluck: 20 to 40 s, drawn from the module's own
  // generator. The top is trimmed by one frame's cap, because the timer is only
  // checked once a frame and can overshoot by up to that much.
  _pluckGap() {
    return NIGHT_PLUCK_MIN + this._nightRng() * (NIGHT_PLUCK_MAX - NIGHT_PLUCK_MIN - DT_CAP);
  }

  _tickNightLayer(dt) {
    if (this._nightT <= NIGHT_PLUCK_AT || !this._live()) { this._pluckTimer = null; return; }
    if (this._pluckTimer === null) { this._pluckTimer = this._pluckGap(); return; }
    this._pluckTimer -= Math.min(dt, DT_CAP);
    if (this._pluckTimer <= 0) {
      this._pluck();
      this._pluckTimer = this._pluckGap();
    }
  }

  // One kalimba-like note: a sine with a short bright tine partial on top. The
  // pitch takes a seeded step of one or two places along the pentatonic scale
  // from the last one, never repeating it.
  _pluck() {
    const rng = this._nightRng;
    let step = ((rng() * 4) | 0) - 2;           // -2 -1 0 1
    if (step >= 0) step++;                       // -2 -1 1 2
    let n = this._pluckNote + step;
    if (n < 0) n = -n;                           // bounce off the bottom...
    if (n > NIGHT_SCALE.length - 1) n = 2 * (NIGHT_SCALE.length - 1) - n;   // ...and the top
    if (n === this._pluckNote) n += n < NIGHT_SCALE.length - 1 ? 1 : -1;
    this._pluckNote = n;
    const f = NIGHT_SCALE[n];
    const pan = (rng() * 2 - 1) * 0.5;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 1;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner).connect(this.master); }
    else out.connect(this.master);
    for (const [mult, peak, dur] of [[1, 0.014, 2.2], [5.4, 0.004, 0.16]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * mult, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0003, t0 + dur);
      osc.connect(g).connect(out);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    this.lastPluck = { index: n, hz: f };
    return this.lastPluck;
  }

  startPlane() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    this._planeSrc = ctx.createBufferSource();
    this._planeSrc.buffer = this._noiseBuf; this._planeSrc.loop = true;
    this._planeFilt = ctx.createBiquadFilter();
    this._planeFilt.type = 'lowpass'; this._planeFilt.frequency.value = 160; this._planeFilt.Q.value = 0.6;
    this._planeGain = ctx.createGain(); this._planeGain.gain.value = 0;
    this._planePan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (this._planePan) this._planeSrc.connect(this._planeFilt).connect(this._planeGain).connect(this._planePan).connect(this.master);
    else this._planeSrc.connect(this._planeFilt).connect(this._planeGain).connect(this.master);
    this._planeSrc.start();
  }

  updatePlane(p, planePos, camPos) {
    if (!this.ctx || !this._planeGain) return;
    const t = this.ctx.currentTime;
    // loudness peaks mid-flight (closest approach), gentle attack/decay
    const env = Math.pow(Math.sin(Math.PI * p), 2.2);
    this._planeGain.gain.setTargetAtTime(env * 0.12, t, 0.4);
    // brighter when overhead, duller at horizon
    this._planeFilt.frequency.setTargetAtTime(90 + env * 220, t, 0.5);
    if (this._planePan) {
      const rel = Math.max(-1, Math.min(1, (planePos.x - camPos.x) / 300));
      this._planePan.pan.setTargetAtTime(rel, t, 0.3);
    }
  }

  stopPlane() {
    if (!this._planeSrc) return;
    const t = this.ctx.currentTime;
    this._planeGain.gain.setTargetAtTime(0, t, 0.5);
    const src = this._planeSrc;
    setTimeout(() => { try { src.stop(); } catch (e) {} }, 2500);
    this._planeSrc = null;
  }
}
