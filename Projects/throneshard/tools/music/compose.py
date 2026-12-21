# compose.py: python3 -I tools/music/compose.py [--list] [--render-dir DIR]
#
# AU06 (TG-112): Throneshard's own score, written note by note here and saved
# as MIDI beside this file:
#   laning.mid     the laning theme, 64 bars at 92 bpm in D minor, 4/4:
#                  strings (GM 49), horn (GM 61), a low choir pad (GM 53) and a
#                  frame drum (hand drums on channel 10)
#   teamfight.mid  the teamfight stem, 32 bars at 138 bpm in D minor, 6/4:
#                  taiko (GM 117), timpani (GM 48) and staccato strings (GM 49,
#                  with a cello line, GM 43). It is a layer, not a piece: the
#                  game plays it under the laning theme, gain 0 until a fight.
#   victory.mid    the victory sting, 5 s, D major
#   defeat.mid     the defeat sting, 5 s, D minor
# GM numbers above are the 1-based ones the spec uses; a MIDI program change
# carries the number minus one.
#
# The bar grid: a 92 bpm bar of four beats lasts 4 * 60 / 92 = 2.6087 s, and a
# 138 bpm bar of six beats lasts 6 * 60 / 138 = 2.6087 s, because 138 = 1.5 x 92.
# So the stem is written in 6/4 at 138 and every one of its bar lines falls on
# a bar line of the theme. Its 32 bars are half the theme's 64 and carry the
# same chords as theme bars 1-32 (and so 33-64, which repeat that harmony):
# looped twice it sits under one pass of the theme, chord for chord.
#
# Every melody, progression and rhythm below was written for this file. None
# quotes, paraphrases or imitates a song, a game, a film, or any MOBA or
# fantasy game's theme. --list prints each piece bar by bar (chord, then the
# melody's pitches and lengths) so a reader can check that without a
# synthesizer.
#
# --render-dir also writes laning-x2.mid and teamfight-x2.mid there: the piece
# played twice through. tools/music/make-music.mjs renders those and cuts one
# loop out of the second pass, so the loop's start carries the first pass's
# tail and joins its own end. Those and every WAV stay out of the repo.
#
# Needs mido. Not a runtime dependency: the game plays the rendered MP3 (OGG
# beside it) under assets/audio/music/.

import os
import sys

import mido

HERE = os.path.dirname(os.path.abspath(__file__))
TPB = 480  # ticks per beat

DUR = {"s": 0.25, "e": 0.5, "e.": 0.75, "q": 1.0, "q.": 1.5, "h": 2.0, "h.": 3.0, "w": 4.0, "w.": 6.0}
PC = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6,
      "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}
FLAT_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"]


def pitch(name):
    """'C#4' -> 61 (C4 = 60)."""
    i = 2 if len(name) > 2 and name[1] in "#b" else 1
    return PC[name[:i]] + 12 * (int(name[i:]) + 1)


def name_of(m):
    return "r" if m is None else f"{FLAT_NAMES[m % 12]}{m // 12 - 1}"


def bar(text, beats=4):
    """'A3:q D4:q r:h' -> [(midi or None, beats)], checked to fill the bar."""
    out = []
    for tok in text.split():
        n, d = tok.split(":")
        out.append((None if n == "r" else pitch(n), DUR[d]))
    total = sum(d for _, d in out)
    assert abs(total - beats) < 1e-9, f"bar '{text}' is {total} beats, not {beats}"
    return out


def chord(name):
    """'Dm' -> (root pc, intervals); 'A' major, 'A7' dominant seventh."""
    if name.endswith("7"):
        return PC[name[:-1]], (0, 4, 7, 10)
    if name.endswith("m"):
        return PC[name[:-1]], (0, 3, 7)
    return PC[name], (0, 4, 7)


def near(pc, low):
    """The pitch of class pc at or above midi note low."""
    return low + ((pc - low) % 12)


class Song:
    def __init__(self, bpm, name, beats_per_bar=4):
        self.bpm, self.name, self.bpb = bpm, name, beats_per_bar
        self.ev = {}       # channel -> [(tick, on, note, velocity)]
        self.programs = {}
        self.setup = {}    # channel -> [(cc, value)]

    def program(self, ch, gm1, vol=100, pan=64, reverb=40):
        self.programs[ch] = gm1 - 1
        self.setup[ch] = [(7, vol), (10, pan), (91, reverb)]

    def note(self, ch, beat, midi, beats, vel):
        if midi is None:
            return
        t0 = round(beat * TPB)
        t1 = round((beat + beats) * TPB) - 8  # a hair of air between repeated notes
        self.ev.setdefault(ch, []).append((t0, 1, midi, max(1, min(127, int(vel)))))
        self.ev.setdefault(ch, []).append((max(t0 + 1, t1), 0, midi, 0))

    def line(self, ch, start_beat, notes, vel, length=1.0):
        """notes from bar(); length < 1 plays each note for that share of its value (staccato)."""
        b = start_beat
        for midi, d in notes:
            self.note(ch, b, midi, d * length, vel)
            b += d
        return b

    def midi(self, passes, length_beats):
        mf = mido.MidiFile(ticks_per_beat=TPB)
        meta = mido.MidiTrack()
        meta.append(mido.MetaMessage("track_name", name=self.name, time=0))
        meta.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(self.bpm), time=0))
        meta.append(mido.MetaMessage("time_signature", numerator=self.bpb, denominator=4, time=0))
        span = round(length_beats * TPB)
        end = span * passes + TPB * 8  # room for the last tail to ring out
        meta.append(mido.MetaMessage("end_of_track", time=end))
        mf.tracks.append(meta)
        for ch in sorted(self.ev):
            tr = mido.MidiTrack()
            ev = []
            for p in range(passes):
                ev += [(t + p * span, k, a, b) for (t, k, a, b) in self.ev[ch]]
            ev.sort(key=lambda e: (e[0], e[1]))  # note-offs before note-ons on a tick
            now = 0
            if ch != 9:
                tr.append(mido.Message("program_change", channel=ch, program=self.programs.get(ch, 0), time=0))
            for cc, v in self.setup.get(ch, []):
                tr.append(mido.Message("control_change", channel=ch, control=cc, value=v, time=0))
            for t, k, a, b in ev:
                tr.append(mido.Message("note_on" if k else "note_off", channel=ch, note=a, velocity=b if k else 0, time=t - now))
                now = t
            tr.append(mido.MetaMessage("end_of_track", time=max(0, end - now)))
            mf.tracks.append(tr)
        return mf


# ------------------------------------------------------------ the harmony ----
# 32 bars, one chord a bar, used by theme bars 1-32, theme bars 33-64 and the
# stem. Four eight-bar phrases: A, A', B, A''. The E-flat in bar 29 is the
# flattened second of D minor, the one colour outside the key.
CHORDS = [
    "Dm", "Dm", "Bb", "Bb", "Gm", "Gm", "A", "A",       # A    1-8
    "Dm", "Dm", "Bb", "C", "F", "Gm", "A", "Dm",        # A'   9-16
    "Gm", "Gm", "Dm", "Dm", "Bb", "C", "Dm", "A",       # B   17-24
    "Dm", "F", "Bb", "Gm", "Eb", "C", "A", "A",         # A'' 25-32
]

# ------------------------------------------------------------ laning -------
# The tune, 32 bars, horn in the first pass (bars 1-32).
TUNE = [
    "r:h D4:e E4:e F4:q",       # 1  Dm  (rewritten in the TG-112 fix pass: the first version opened 5-1-b3-2-1)
    "A4:h G4:q E4:q",           # 2  Dm
    "F4:h D4:q Bb3:q",          # 3  Bb
    "C4:h. D4:q",               # 4  Bb
    "G4:h A4:q Bb4:q",          # 5  Gm
    "A4:q. G4:e F4:q D4:q",     # 6  Gm
    "E4:h C#4:q E4:q",          # 7  A
    "A4:w",                     # 8  A
    "r:q A4:q D5:q C5:q",       # 9  Dm
    "A4:h. F4:q",               # 10 Dm
    "G4:q F4:q D4:h",           # 11 Bb
    "E4:q G4:q C5:h",           # 12 C
    "A4:h C5:q A4:q",           # 13 F
    "Bb4:h A4:q G4:q",          # 14 Gm
    "A4:q G4:q E4:q C#4:q",     # 15 A
    "D4:w",                     # 16 Dm
    "D5:h Bb4:h",               # 17 Gm
    "G4:h. A4:q",               # 18 Gm
    "A4:q D5:h E5:q",           # 19 Dm
    "F5:h. E5:q",               # 20 Dm
    "D5:h F5:q D5:q",           # 21 Bb
    "E5:h C5:q G4:q",           # 22 C
    "A4:q. F4:e D4:q E4:q",     # 23 Dm
    "E4:q A4:q C#5:h",          # 24 A
    "D5:h. A4:q",               # 25 Dm
    "C5:h A4:q F4:q",           # 26 F
    "D5:h Bb4:h",               # 27 Bb
    "G4:h Bb4:q D5:q",          # 28 Gm
    "Eb5:h. D5:e C5:e",         # 29 Eb
    "C5:h G4:q E4:q",           # 30 C
    "A4:h C#5:q E5:q",          # 31 A
    "A4:w",                     # 32 A
]
# The second pass (bars 33-64): the horn plays this long-note counter-line
# under the strings for 16 bars, then rests; the strings carry the tune an
# octave up in 33-48, the B phrase at pitch in 49-56, and 57-64 thin out to
# the choir and these horn notes so the loop falls back to bar 1 quietly.
COUNTER = [
    "D4:w", "C4:h A3:h", "Bb3:w", "D4:h C4:h", "Bb3:w", "D4:w", "C#4:w", "E4:w",      # 33-40
    "F4:w", "E4:h D4:h", "D4:w", "E4:w", "F4:h A4:h", "G4:w", "E4:h C#4:h", "D4:w",  # 41-48
]
COUNTER_END = ["D4:w", "C4:w", "D4:w", "D4:h Bb3:h", "Eb4:w", "E4:w", "E4:h C#4:h", "A3:w"]  # 57-64


def build_laning():
    s = Song(92, "Throneshard: laning theme", 4)
    HORN, STR, CHOIR, BASS, MEL2, DR = 0, 1, 2, 3, 4, 9
    s.program(HORN, 61, vol=104, pan=58, reverb=70)
    s.program(STR, 49, vol=88, pan=72, reverb=70)
    s.program(CHOIR, 53, vol=82, pan=64, reverb=80)
    s.program(BASS, 49, vol=92, pan=60, reverb=60)
    s.program(MEL2, 49, vol=96, pan=66, reverb=70)
    s.setup[DR] = [(7, 92), (10, 64), (91, 50)]
    plan = []
    for i in range(64):
        b0 = i * 4
        ch = CHORDS[i % 32]
        root, ivs = chord(ch)
        # strings: the chord, G3 and up, two half notes (the second softer) so it breathes
        voic = [near((root + iv) % 12, 55) for iv in ivs]
        for m in voic:
            s.note(STR, b0, m, 2, 54 if i < 32 else 60)
            s.note(STR, b0 + 2, m, 2, 46 if i < 32 else 52)
        # low choir: root and fifth, D2 to C#3 and its fifth, held the whole bar
        r = near(root, 38)
        s.note(CHOIR, b0, r, 4, 58)
        s.note(CHOIR, b0, r + 7, 4, 50)
        # bass strings: root on 1, fifth on 3 (an octave below the choir's root)
        s.note(BASS, b0, r - 12 if r - 12 >= 28 else r, 2, 64)
        s.note(BASS, b0 + 2, r - 5 if r - 5 >= 28 else r + 7, 2, 54)
        # frame drum (low conga 64, open high conga 63, low tom 45), from bar 5; a lighter bar in 57-64
        if i >= 4:
            soft = 57 <= i + 1 <= 64
            s.note(DR, b0, 64, 0.5, 62 if not soft else 46)
            s.note(DR, b0 + 1.5, 63, 0.25, 34)
            s.note(DR, b0 + 2, 64, 0.5, 52 if not soft else 40)
            s.note(DR, b0 + 3.5, 63, 0.25, 30)
            if (i + 1) % 8 == 0 and not soft:
                s.note(DR, b0 + 3, 45, 0.5, 48)
                s.note(DR, b0 + 3.5, 45, 0.5, 40)
        n = i + 1
        if n <= 32:
            notes, who = bar(TUNE[i]), "horn"
            s.line(HORN, b0, notes, 78)
        elif n <= 48:
            notes = [(None if m is None else m + 12, d) for m, d in bar(TUNE[i - 32])]
            s.line(MEL2, b0, notes, 70)
            s.line(HORN, b0, bar(COUNTER[i - 32]), 62)
            who = "strings 8va; horn counter " + names_line(bar(COUNTER[i - 32]))
        elif n <= 56:
            notes, who = bar(TUNE[i - 32]), "strings"
            s.line(MEL2, b0, notes, 64)
        else:
            notes, who = bar(COUNTER_END[i - 56]), "horn, choir"
            s.line(HORN, b0, notes, 56)
        plan.append((n, ch, names_line(notes), who))
    return s, plan, 64 * 4


def names_line(notes):
    inv = {v: k for k, v in DUR.items()}
    return " ".join(f"{name_of(m)}:{inv[d]}" for m, d in notes)


# ------------------------------------------------------------ teamfight ----
# 6/4 at 138, twelve eighth-note slots a bar, grouped 3+3+2+2+2. The rows below
# are velocities by slot (0 = rest).
TAIKO = {
    "drive": [110, 0, 0, 84, 0, 0, 100, 0, 70, 0, 80, 0],
    "push":  [110, 0, 60, 84, 0, 60, 100, 0, 76, 0, 86, 70],
    "fill":  [112, 0, 0, 90, 0, 0, 96, 80, 88, 96, 104, 116],
}
TAIKO_HIGH = [0, 0, 52, 0, 0, 52, 0, 0, 0, 46, 0, 0]
# string ostinato: which chord tone each slot plays (0 root, 1 third, 2 fifth, 3 root an octave up)
OSTINATO = [0, 0, 2, 0, 1, 0, 3, 0, 2, 1, 2, 1]
OSTINATO_B = [0, 2, 3, 0, 2, 3, 1, 0, 1, 2, 1, 0]


def build_teamfight():
    s = Song(138, "Throneshard: teamfight stem", 6)
    TAIKO_CH, TIMP, STR, CELLO, DR = 0, 1, 2, 3, 9
    s.program(TAIKO_CH, 117, vol=120, pan=64, reverb=55)
    s.program(TIMP, 48, vol=110, pan=60, reverb=60)
    s.program(STR, 49, vol=100, pan=70, reverb=45)
    s.program(CELLO, 43, vol=100, pan=56, reverb=45)
    s.setup[DR] = [(7, 90), (10, 64), (91, 40)]
    plan = []
    for i in range(32):
        b0 = i * 6
        ch = CHORDS[i]
        root, ivs = chord(ch)
        # the root between A3 and G#4, then its third, fifth and octave
        r4 = near(root, 57)
        third = r4 + ivs[1]
        fifth = r4 + 7
        pick = [r4, third, fifth, r4 + 12]
        phrase_end = (i + 1) % 8 == 0
        kind = "fill" if phrase_end else ("push" if (i // 4) % 2 else "drive")
        taiko_notes = []
        for k, v in enumerate(TAIKO[kind]):
            if v:
                s.note(TAIKO_CH, b0 + k * 0.5, near(root, 36) if k in (0, 6) else near(root, 36) + 7 if kind == "fill" and k >= 7 else near(root, 36), 0.5, v)
                taiko_notes.append(k)
        for k, v in enumerate(TAIKO_HIGH):
            if v:
                s.note(DR, b0 + k * 0.5, 50, 0.25, v)  # high tom, the rim of the pattern
        # timpani: root on 1, fifth on 4 (the bar's second half); a roll into each phrase end
        tr = near(root, 38)
        s.note(TIMP, b0, tr, 1.5, 100)
        s.note(TIMP, b0 + 3, tr + 7 if tr + 7 <= 53 else tr - 5, 1.5, 88)
        if phrase_end:
            for k in range(8):
                s.note(TIMP, b0 + 4 + k * 0.25, tr, 0.25, 70 + k * 6)
        # staccato strings, eighths at a third of their length
        pat = OSTINATO_B if 16 <= i < 24 else OSTINATO
        notes = [(pick[j], 0.5) for j in pat]
        s.line(STR, b0, notes, 86, length=0.34)
        # cello: root in eighths on the 3+3 groups, then the fifth
        cr = near(root, 38)
        cello = [(cr, 0.5), (cr, 0.5), (cr, 0.5), (cr, 0.5), (cr, 0.5), (cr + 7, 0.5),
                 (cr, 0.5), (None, 0.5), (cr + 7, 0.5), (None, 0.5), (cr + 12, 0.5), (cr + 7, 0.5)]
        s.line(CELLO, b0, cello, 92, length=0.4)
        plan.append((i + 1, ch, f"strings {' '.join(name_of(m) for m, _ in notes)} (eighths, staccato)",
                     f"taiko {kind} slots {taiko_notes}; timpani {name_of(tr)} + 5th" + (" + roll" if phrase_end else "")))
    return s, plan, 32 * 6


# ------------------------------------------------------------ stings -------
def build_victory():
    """92 bpm, 8 beats = 5.2 s, cut to 5 s. B-flat, C, then D major held: the
    first major D chord in the score."""
    s = Song(92, "Throneshard: victory sting", 4)
    HORN, STR, TIMP, CHOIR = 0, 1, 2, 3
    s.program(HORN, 61, vol=110, pan=60, reverb=70)
    s.program(STR, 49, vol=100, pan=70, reverb=70)
    s.program(TIMP, 48, vol=112, pan=64, reverb=60)
    s.program(CHOIR, 53, vol=90, pan=64, reverb=80)
    mel = bar("F4:e Bb4:e D5:q E5:e G5:e A5:q", 4) + bar("F#5:w", 4)
    s.line(HORN, 0, mel, 100)
    for b, ch, d in [(0, "Bb", 1), (1, "Bb", 1), (2, "C", 2), (4, "D", 4)]:
        root, ivs = chord(ch)
        for iv in ivs:
            s.note(STR, b, near((root + iv) % 12, 57), d, 88 if b < 4 else 96)
        s.note(STR, b, near(root, 38), d, 84)
    for m in ["D3", "A3", "D4"]:
        s.note(CHOIR, 4, pitch(m), 4, 80)
    s.note(TIMP, 0, pitch("Bb2"), 1, 96)
    s.note(TIMP, 2, pitch("C3"), 1, 100)
    for k in range(8):
        s.note(TIMP, 3 + k * 0.125, pitch("A2"), 0.125, 64 + k * 6)
    s.note(TIMP, 4, pitch("D3"), 2, 120)
    plan = [(1, "Bb Bb C C", names_line(bar("F4:e Bb4:e D5:q E5:e G5:e A5:q")), "horn; timpani Bb2, C3, roll on A2"),
            (2, "D", names_line(bar("F#5:w")), "horn over strings D major and choir D3 A3 D4; timpani D3")]
    return s, plan, 8


def build_defeat():
    """92 bpm, 8 beats, cut to 5 s. G minor over B-flat, A7, then D minor with
    the horn falling to the low D."""
    s = Song(92, "Throneshard: defeat sting", 4)
    HORN, STR, TIMP, CHOIR = 0, 1, 2, 3
    s.program(HORN, 61, vol=104, pan=60, reverb=80)
    s.program(STR, 49, vol=96, pan=70, reverb=80)
    s.program(TIMP, 48, vol=104, pan=64, reverb=70)
    s.program(CHOIR, 53, vol=92, pan=64, reverb=85)
    mel = bar("D5:q. C5:e Bb4:q A4:q", 4) + bar("F4:h D4:h", 4)
    s.line(HORN, 0, mel, 86)
    for b, ch, d in [(0, "Gm", 2), (2, "A7", 2), (4, "Dm", 4)]:
        root, ivs = chord(ch)
        for iv in ivs:
            s.note(STR, b, near((root + iv) % 12, 55), d, 72)
        s.note(STR, b, near(root, 34) if ch == "Gm" else near(root, 38), d, 70)
    for m in ["D2", "A2", "D3"]:
        s.note(CHOIR, 4, pitch(m), 4, 82)
    s.note(TIMP, 0, pitch("G2"), 2, 84)
    s.note(TIMP, 2, pitch("A2"), 2, 80)
    s.note(TIMP, 4, pitch("D2") if pitch("D2") >= 38 else pitch("D3"), 3, 92)
    plan = [(1, "Gm Gm A7 A7", names_line(bar("D5:q. C5:e Bb4:q A4:q")), "horn; timpani G2, A2"),
            (2, "Dm", names_line(bar("F4:h D4:h")), "horn over strings D minor and choir D2 A2 D3; timpani D3")]
    return s, plan, 8


def main(argv):
    pieces = {"laning": build_laning, "teamfight": build_teamfight, "victory": build_victory, "defeat": build_defeat}
    render = argv[argv.index("--render-dir") + 1] if "--render-dir" in argv else None
    for name, fn in pieces.items():
        song, plan, beats = fn()
        song.midi(1, beats).save(os.path.join(HERE, f"{name}.mid"))
        if render and name in ("laning", "teamfight"):
            song.midi(2, beats).save(os.path.join(render, f"{name}-x2.mid"))
        if "--list" in argv:
            print(f"\n## {name}: {song.name}, {song.bpm} bpm, {song.bpb}/4")
            for n, ch, mel, who in plan:
                print(f"bar {n:2d} {ch:12s} | {mel}  [{who}]")
    print("wrote laning.mid, teamfight.mid, victory.mid, defeat.mid" + (f" and the x2 MIDI in {render}" if render else ""), file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1:])
