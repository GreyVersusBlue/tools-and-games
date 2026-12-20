// The score's state machine (AU06), kept apart from AudioSystem.js so a Node test can drive the same code the game
// runs. No Web Audio here: MusicDirector.update(t, fight) returns what to do and when, and AudioSystem turns that
// into buffer sources and gain ramps.
//
// The music: a 64-bar laning theme (92 bpm, 4/4) and a 32-bar teamfight stem (138 bpm, 6/4: the same 2.6087 s bar,
// because 138 = 1.5 x 92). Both loop from one start time, so the stem's bar lines are the theme's. The stem plays
// under the theme at gain 0 until a fight; then, on the next bar line, it fades up over one beat while the theme
// drops a little. A state lasts at least MIN_STATE_SECONDS.
//
// Segments, so that no piece plays twice in a row:
//   theme      one 64-bar pass of the laning theme (the stem layered on in a fight)
//   bridge     the stem alone for 32 bars: what a fight still running at the end of a theme pass gets
//   interlude  the procedural pad from AudioSystem._pad(), 40-70 s, only ever after a calm theme pass
// theme -> interlude (calm at the pass end) or bridge (fighting); bridge -> theme (on the bar the fight ends, or
// at its end); interlude -> theme (when it runs out, or as soon as a fight starts).

export const BPM = 92;
export const BAR_SECONDS = (4 * 60) / BPM; // 2.6087 s; 6 * 60 / 138 is the same
export const BEAT_SECONDS = 60 / BPM;
export const THEME_BARS = 64;
export const STEM_BARS = 32;
export const MIN_STATE_SECONDS = 8;
export const XFADE_SECONDS = BEAT_SECONDS; // the crossfade starts on the bar line and lasts one beat
export const LOOKAHEAD_SECONDS = 0.5; // a segment change is decided this far ahead of its bar line
export const INTERLUDE_SECONDS = [40, 70];
export const THEME_FADE_SECONDS = 2.5; // the theme fading under the pad
// A theme pass that starts mid-loop (back from the bridge) runs to a loop point of the theme's buffer, so the fade into
// the pad lands at bar 64, the end of a phrase; if that is under this many bars away, it runs to the one after.
export const MIN_RETURN_BARS = 16;

// The fight flag: two or more enemy heroes within FIGHT_RADIUS world units of the player's hero (16 units is 640
// game units, a ranged hero's attack range plus a step), or the player's hero damaged by an enemy hero (or an
// illusion or summon of one) in the last HIT_WINDOW_SECONDS, or the player's hero (or its illusion or summon)
// damaging an enemy hero in that window. A single enemy laner across the lane is not a fight.
export const FIGHT_RADIUS = 16;
export const FIGHT_ENEMIES = 2;
export const HIT_WINDOW_SECONDS = 3;

// Gains on the music bus. Every file is -20 LUFS, so these alone set the balance.
export const GAIN = { theme: 0.8, themeInFight: 0.6, stem: 0.75 };
// The music dips under an announcer line so the voice is at least 6 dB over it (test/audio.mjs mixes it offline).
export const VOICE_DUCK = 0.4;
export const VOICE_DUCK_ATTACK = 0.06;
export const VOICE_DUCK_RELEASE = 0.5;

export const SCORE_FILES = { theme: 'music/laning_theme', stem: 'music/teamfight_stem' };
export const STING_FILES = { victory: 'music/victory_sting', defeat: 'music/defeat_sting' };

export function fightFlag({ hero, heroes = [], gameTime = 0, lastHitAt = -Infinity, lastDealtAt = -Infinity }) {
  if (!hero || !hero.alive) return false;
  if (gameTime - lastHitAt <= HIT_WINDOW_SECONDS) return true;
  if (gameTime - lastDealtAt <= HIT_WINDOW_SECONDS) return true;
  const p = hero.position;
  let n = 0;
  for (const h of heroes) {
    if (!h || h === hero || !h.alive || h.team === hero.team || h.isIllusion || h.data?.isIllusion) continue;
    if (Math.hypot(h.position.x - p.x, h.position.z - p.z) <= FIGHT_RADIUS) n++;
  }
  return n >= FIGHT_ENEMIES;
}

// The enemy hero behind a damage source (the hero, its illusion, or its summon), or null.
export function heroBehind(source) {
  if (!source) return null;
  if (source.kind === 'hero') return source.data?.illusionOf ?? source;
  if (source.data?.illusionOf) return source.data.illusionOf;
  if (source.owner?.kind === 'hero') return source.owner;
  return null;
}

// The first bar line at or after t, on the grid that starts at `start`.
export function nextBarLine(start, t, bar = BAR_SECONDS) {
  return start + Math.max(0, Math.ceil((t - start) / bar - 1e-9)) * bar;
}

export function gainsFor(segment, state) {
  if (segment === 'bridge') return { theme: 0, stem: GAIN.stem };
  return state === 'fight' ? { theme: GAIN.themeInFight, stem: GAIN.stem } : { theme: GAIN.theme, stem: 0 };
}

export class MusicDirector {
  constructor({ bar = BAR_SECONDS, rand = Math.random } = {}) {
    this.bar = bar;
    this.rand = rand;
    this.segment = 'idle'; // idle | theme | bridge | interlude | stopped
    this.state = 'laning';
    this.stateSince = -Infinity;
    this.gridStart = 0; // where bar 1 of the running sources started
    this.segmentEnd = Infinity; // when the current theme pass, bridge or interlude ends
    this.pending = null; // { at, state } a state change on its way to a bar line
    this.pieces = []; // [{ piece, at }]: every segment, in order
  }

  setBar(bar) { this.bar = bar; }

  _log(piece, at) { this.pieces.push({ piece, at }); }

  // The first loop point of the theme's buffer (gridStart + k x 64 bars) at least MIN_RETURN_BARS after `at`.
  _loopPointAfter(at) {
    const T = THEME_BARS * this.bar;
    const k = Math.ceil((at - this.gridStart) / T - 1e-9);
    let end = this.gridStart + k * T;
    if (end - at < MIN_RETURN_BARS * this.bar - 1e-6) end += T;
    return end;
  }

  _startTheme(at, state) {
    this.segment = 'theme';
    if (state !== this.state || this.stateSince === -Infinity) { this.state = state; this.stateSince = at; }
    this.gridStart = at;
    this.segmentEnd = at + THEME_BARS * this.bar;
    this.pending = null;
    this._log('theme', at);
    return { type: 'start', at, gains: gainsFor('theme', state) };
  }

  start(t, fight = false) {
    if (this.segment !== 'idle') return [];
    return [this._startTheme(t, fight ? 'fight' : 'laning')];
  }

  stop(t) {
    if (this.segment === 'stopped') return [];
    this.segment = 'stopped';
    this.pending = null;
    this._log('stopped', t);
    return [{ type: 'stop', at: t }];
  }

  update(t, fight) {
    const out = [];
    const want = fight ? 'fight' : 'laning';
    if (this.segment === 'idle' || this.segment === 'stopped') return out;

    if (this.pending && t >= this.pending.at) {
      this.state = this.pending.state;
      this.stateSince = this.pending.at;
      this.pending = null;
    }
    const settled = !this.pending && t - this.stateSince >= MIN_STATE_SECONDS;

    if (this.segment === 'interlude') {
      // a fight starts the theme at once, once 8 s in the calm have passed; at the interlude's end the theme takes
      // the flag only if the 8 s are up too, else it starts in the state it has
      if (want === 'fight' && settled) out.push(this._startTheme(t, want));
      else if (t >= this.segmentEnd) out.push(this._startTheme(t, settled ? want : this.state));
      return out;
    }

    // a theme pass or a bridge is about to end on its last bar line
    if (!this.pending && t >= this.segmentEnd - LOOKAHEAD_SECONDS) {
      const at = this.segmentEnd;
      const state = settled ? want : this.state;
      if (this.segment === 'theme' && state === 'laning') {
        const len = INTERLUDE_SECONDS[0] + this.rand() * (INTERLUDE_SECONDS[1] - INTERLUDE_SECONDS[0]);
        this.segment = 'interlude';
        this.segmentEnd = at + len;
        this._log('interlude', at);
        out.push({ type: 'interlude', at, until: at + len });
      } else if (this.segment === 'theme') {
        this.segment = 'bridge';
        this.segmentEnd = at + STEM_BARS * this.bar;
        this._log('bridge', at);
        out.push({ type: 'gains', at, gains: gainsFor('bridge', 'fight') });
      } else {
        this.segment = 'theme';
        this.segmentEnd = this._loopPointAfter(at);
        this._log('theme', at);
        out.push({ type: 'gains', at, gains: gainsFor('theme', state) });
      }
      if (state !== this.state) { this.state = state; this.stateSince = at; }
      return out;
    }

    // the fight flag changed: move on the next bar line
    if (settled && want !== this.state) {
      const at = nextBarLine(this.gridStart, t, this.bar);
      this.pending = { at, state: want };
      if (this.segment === 'bridge') {
        // the fight is over: the theme comes back on the bar, a new pass that ends at the buffer's loop point
        this.segment = 'theme';
        this.segmentEnd = this._loopPointAfter(at);
        this._log('theme', at);
      }
      out.push({ type: 'gains', at, gains: gainsFor(this.segment, want) });
    }
    return out;
  }
}
