# compose.py: python3 -I tools/music/compose.py [--list] [--render-dir DIR]
#
# AU03 (TG-111): the Fourth Quarter's three pieces of music, written note by
# note here and saved as MIDI beside this file:
#   day.mid    the day phase's bar band, 64 bars at 118 bpm in E major:
#              overdriven guitar (GM 30) lead and rhythm, finger bass (GM 34),
#              drawbar organ (GM 17) and a kit on channel 10
#   night.mid  the night's TV bed, 32 bars at 100 bpm in B-flat major: brass
#              section (GM 62) and a snare cadence
#   swell.mid  the fourth quarter's swell, 6 s: a timpani roll (GM 48) into a
#              brass chord
# GM numbers above are the 1-based ones the spec uses; a MIDI program change
# carries the number minus one.
#
# Every melody, progression and rhythm below was written for this file. None
# quotes, paraphrases or imitates a song, a game, a film or a broadcast theme.
# --list prints each piece bar by bar (chord, melody pitches) so a reader can
# check that without a synthesizer.
#
# --render-dir also writes day-x2.mid and night-x2.mid there: the piece played
# twice through, which tools/music/make-music.mjs renders and cuts one loop out
# of (the second pass, so the loop's start carries the first pass's tail and
# joins its own end). Those and every WAV stay out of the repo.
#
# Needs mido (apt python3-mido). Not a runtime dependency: the game plays the
# rendered MP3 and OGG files under audio/music/.

import os
import sys

import mido

HERE = os.path.dirname(os.path.abspath(__file__))
TPB = 480  # ticks per beat

DUR = {"s": 0.25, "e": 0.5, "e.": 0.75, "q": 1.0, "q.": 1.5, "h": 2.0, "h.": 3.0, "w": 4.0}
PC = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6,
      "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def pitch(name):
    """'G#4' -> 68 (C4 = 60)."""
    i = 2 if len(name) > 2 and name[1] in "#b" else 1
    return PC[name[:i]] + 12 * (int(name[i:]) + 1)


def bar(text):
    """'B4:e G#4:q r:q ...' -> [(midi or None, beats)], checked to fill 4/4."""
    out = []
    for tok in text.split():
        n, d = tok.split(":")
        out.append((None if n == "r" else pitch(n), DUR[d]))
    total = sum(d for _, d in out)
    assert abs(total - 4) < 1e-9, f"bar '{text}' is {total} beats"
    return out


# chord name -> (root pitch class, triad intervals)
def chord(name):
    minor = name.endswith("m")
    root = name[:-1] if minor else name
    return PC[root], (0, 3, 7) if minor else (0, 4, 7)


class Song:
    def __init__(self, bpm, name):
        self.bpm, self.name = bpm, name
        self.ev = {}       # channel -> [(tick, kind, a, b)]
        self.programs = {}
        self.setup = {}    # channel -> [(cc, value)]

    def program(self, ch, gm1, vol=100, pan=64, reverb=40):
        self.programs[ch] = gm1 - 1
        self.setup[ch] = [(7, vol), (10, pan), (91, reverb)]

    def note(self, ch, beat, midi, beats, vel):
        if midi is None:
            return
        t0 = round(beat * TPB)
        t1 = round((beat + beats) * TPB) - 6  # a hair of air between repeats
        self.ev.setdefault(ch, []).append((t0, 1, midi, max(1, min(127, int(vel)))))
        self.ev.setdefault(ch, []).append((max(t0 + 1, t1), 0, midi, 0))

    def line(self, ch, start_beat, bar_list, vel):
        b = start_beat
        for midi, d in bar_list:
            self.note(ch, b, midi, d, vel)
            b += d
        return b

    def midi(self, passes=1, length_beats=None):
        mf = mido.MidiFile(ticks_per_beat=TPB)
        meta = mido.MidiTrack()
        meta.append(mido.MetaMessage("track_name", name=self.name, time=0))
        meta.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(self.bpm), time=0))
        meta.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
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
            tr.append(mido.Message("program_change", channel=ch, program=self.programs.get(ch, 0), time=0))
            for cc, v in self.setup.get(ch, []):
                tr.append(mido.Message("control_change", channel=ch, control=cc, value=v, time=0))
            for t, k, a, b in ev:
                msg = "note_on" if k else "note_off"
                tr.append(mido.Message(msg, channel=ch, note=a, velocity=b if k else 0, time=t - now))
                now = t
            tr.append(mido.MetaMessage("end_of_track", time=max(0, end - now)))
            mf.tracks.append(tr)
        return mf


def names(bl, flats=False):
    n = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] if flats else \
        ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    return " ".join("r" if m is None else f"{n[m % 12]}{m // 12 - 1}" for m, _ in bl)


# ---------------------------------------------------------------- day ----
# E major, 118 bpm, 64 bars: A (16) B (16) C (16) A' (16). Each 16 is an
# 8-bar phrase played twice with its own ending.

DAY_A_CHORDS = ["E", "E", "C#m", "A", "E", "B", "A", "B"]
DAY_A = [
    "B4:e B4:e G#4:q E4:e F#4:e G#4:q",
    "B4:q C#5:e B4:e G#4:h",
    "E5:q. C#5:e B4:q G#4:q",
    "A4:h C#5:e B4:e A4:q",
    "G#4:e B4:e E5:q D#5:e E5:e F#5:q",
    "F#5:q. D#5:e B4:h",
    "C#5:e C#5:e B4:e A4:e B4:q C#5:q",
    "D#5:h r:q B4:q",
]
DAY_A_END = [  # bars 15-16 the second time: down to the root, then up to the chorus
    "C#5:e B4:e A4:e F#4:e G#4:q A4:q",
    "F#4:q G#4:q B4:h",
]
DAY_B_CHORDS = ["A", "B", "G#m", "C#m", "A", "B", "E", "E"]
DAY_B = [
    "C#5:q E5:q E5:q. C#5:e",
    "D#5:q F#5:q D#5:h",
    "B4:e D#5:e G#5:q F#5:e D#5:e B4:q",
    "C#5:h. r:q",
    "A4:e C#5:e E5:e A5:e G#5:q E5:q",
    "F#5:q. E5:e D#5:q B4:q",
    "E5:q B4:e G#4:e B4:q E5:q",
    "E5:w",
]
DAY_B_END = ["E5:q D#5:q C#5:q B4:q"]  # bar 32: a walk down into the bridge
DAY_C_CHORDS = ["F#m", "A", "E", "B", "F#m", "A", "B", "B"]
DAY_C = [  # the organ has the tune here; the lead guitar rests
    "F#4:q A4:q C#5:q A4:q",
    "E5:q. C#5:e A4:h",
    "G#4:q B4:q E5:q B4:q",
    "D#5:h F#5:h",
    "C#5:e A4:e F#4:q A4:e C#5:e F#5:q",
    "E5:h C#5:h",
    "B4:q C#5:q D#5:q E5:q",
    "F#5:w",
]
DAY_C_END = ["F#5:h D#5:q B4:q"]  # bar 48
# A' is A an octave up in its second half, and its last bar climbs the B
# chord back to the loop's first bar.
DAY_A2_SECOND = [
    "G#5:e B5:e E6:q D#6:e E6:e F#6:q",
    "F#6:q. D#6:e B5:h",
    "C#6:e C#6:e B5:e A5:e B5:q C#6:q",
    "D#6:h r:q B5:q",
    "G#4:e B4:e E5:q D#5:e E5:e F#5:q",
    "F#5:q. D#5:e B4:h",
    "C#5:e B4:e A4:e F#4:e G#4:q A4:q",
    "B4:q D#5:q F#5:h",
]


def day_plan():
    """[(bar index from 0, section, chord, lead text or None, organ-lead text or None)]"""
    plan = []
    for i in range(16):
        k = i % 8
        txt = DAY_A[k] if i < 14 else DAY_A_END[i - 14]
        plan.append(("A", DAY_A_CHORDS[k], txt, None))
    for i in range(16):
        k = i % 8
        txt = DAY_B[k] if i < 15 else DAY_B_END[0]
        plan.append(("B", DAY_B_CHORDS[k], txt, None))
    for i in range(16):
        k = i % 8
        txt = DAY_C[k] if i < 15 else DAY_C_END[0]
        plan.append(("C", DAY_C_CHORDS[k], None, txt))
    for i in range(16):
        k = i % 8
        txt = DAY_A2_SECOND[i - 4] if 4 <= i < 8 else DAY_A2_SECOND[i - 8] if i >= 12 else DAY_A[k]
        plan.append(("A'", DAY_A_CHORDS[k], txt, None))
    return plan


def build_day():
    s = Song(118, "Fourth Quarter: day, bar band")
    LEAD, RHY, BASS, ORG, DR = 0, 1, 2, 3, 9
    s.program(LEAD, 30, vol=100, pan=50, reverb=50)
    s.program(RHY, 30, vol=70, pan=82, reverb=30)
    s.program(BASS, 34, vol=105, pan=64, reverb=10)
    s.program(ORG, 17, vol=72, pan=40, reverb=50)
    s.setup[DR] = [(7, 100), (10, 64), (91, 30)]
    plan = day_plan()
    for i, (sec, ch, lead, org_lead) in enumerate(plan):
        b0 = i * 4
        root, tri = chord(ch)
        # lead guitar: the tune, a little louder on the downbeat
        if lead:
            bl = bar(lead)
            beat = b0
            for j, (m, d) in enumerate(bl):
                s.note(LEAD, beat, m, d, 96 if j == 0 else 86)
                beat += d
        # organ: held chords, or the tune over a held chord in the bridge
        voic = sorted(60 + ((root + iv - 0) % 12) - (12 if (root + iv) % 12 > 7 else 0) for iv in tri)
        if org_lead:
            for m in voic:
                s.note(ORG, b0, m - 12, 4, 58)
            s.line(ORG, b0, bar(org_lead), 84)
        elif sec == "B":
            for q in range(4):
                for m in voic:
                    s.note(ORG, b0 + q, m, 0.9, 62 if q % 2 == 0 else 52)
        else:
            for m in voic:
                s.note(ORG, b0, m, 4, 56)
        # rhythm guitar: root, fifth and octave from E3 up; eighths, held in the bridge
        r3 = 52 + ((root - 4) % 12)
        pc = [r3, r3 + 7, r3 + 12]
        if sec == "C":
            for m in pc:
                s.note(RHY, b0, m, 2, 62)
                s.note(RHY, b0 + 2, m, 2, 54)
        else:
            for e in range(8):
                for m in pc:
                    s.note(RHY, b0 + e * 0.5, m, 0.45, 66 if e % 2 == 0 else 50)
        # bass from E1
        r1 = 28 + ((root - 4) % 12)
        if i == 63:  # the climb back to the top: B, C#, D#, then the loop's E
            for q, m in enumerate([35, 37, 39, 39]):
                s.note(BASS, b0 + q, m, 1, 100)
        elif sec == "B":
            for e in range(8):
                s.note(BASS, b0 + e * 0.5, r1, 0.5, 100 if e % 2 == 0 else 84)
        elif sec == "C":
            s.note(BASS, b0, r1, 2, 96)
            s.note(BASS, b0 + 2, r1 + 7, 2, 88)
        else:
            for off, iv, d in [(0, 0, 1), (1, 0, .5), (1.5, 0, .5), (2, 7, .5), (2.5, 0, .5), (3, 12, .5), (3.5, 7, .5)]:
                s.note(BASS, b0 + off, r1 + iv, d, 98 if off in (0, 2) else 82)
        # drums: kick 36, snare 38, closed hat 42, ride 51, crash 49, toms 50/47/45
        fill = i % 16 == 15
        if i % 8 == 0:
            s.note(DR, b0, 49, 1, 100)
        for e in range(8):
            t = b0 + e * 0.5
            if fill and e >= 4:
                continue
            if not (i % 8 == 0 and e == 0):
                s.note(DR, t, 51 if sec == "C" else 42, 0.25, 70 if e % 2 == 0 else 48)
        for t, n, v in [(0, 36, 104), (1, 38, 96), (2, 36, 98), (2.5, 36, 80), (3, 38, 98)]:
            if fill and t >= 2:
                continue
            s.note(DR, b0 + t, n, 0.25, v)
        if fill:
            for k, n in enumerate([38, 38, 38, 38, 50, 50, 47, 45]):
                s.note(DR, b0 + 2 + k * 0.25, n, 0.25, 70 + k * 6)
    return s, plan


# -------------------------------------------------------------- night ----
# B-flat major, 100 bpm, 32 bars: P Q P' Q', 8 each. Brass only, with a snare
# cadence. make-music.mjs puts it behind a low-pass and an echo so it reads
# as the screens over the bar, not a band in the room.

NIGHT_P_CHORDS = ["Bb", "Eb", "F", "Bb", "Gm", "Eb", "Cm", "F"]
NIGHT_P = [
    "F4:e F4:e Bb4:q D5:q. C5:e",
    "Bb4:q G4:q Eb5:h",
    "C5:e D5:e Eb5:q D5:q C5:q",
    "D5:h. r:q",
    "D5:q Bb4:e G4:e D5:q G5:q",
    "G5:q. F5:e Eb5:h",
    "C5:q Eb5:q G5:q Eb5:q",
    "F5:h C5:q A4:q",
]
NIGHT_P2 = {3: "D5:q F5:q Bb5:h", 7: "F5:w"}  # P' differs in its 4th and 8th bars
NIGHT_Q_CHORDS = ["Eb", "F", "Dm", "Gm", "Eb", "Bb", "Cm F", "Bb"]
NIGHT_Q = [
    "G4:q Bb4:q Eb5:q. Bb4:e",
    "A4:q C5:q F5:h",
    "F5:e D5:e A4:q D5:q F5:q",
    "G5:h. r:q",
    "Eb5:q D5:q C5:q Bb4:q",
    "D5:q. F5:e Bb5:h",
    "C5:q Eb5:q F5:q A4:q",
    "Bb4:w",
]
NIGHT_Q2 = {7: "Bb4:h. A4:q"}  # the last bar leans on the leading note back to bar 1


def night_plan():
    plan = []
    for sec, chords, mel, var in [("P", NIGHT_P_CHORDS, NIGHT_P, {}), ("Q", NIGHT_Q_CHORDS, NIGHT_Q, {}),
                                  ("P'", NIGHT_P_CHORDS, NIGHT_P, NIGHT_P2), ("Q'", NIGHT_Q_CHORDS, NIGHT_Q, NIGHT_Q2)]:
        for k in range(8):
            plan.append((sec, chords[k], var.get(k, mel[k]), None))
    return plan


def build_night():
    s = Song(100, "Fourth Quarter: night, TV bed")
    MEL, PAD, LOW, DR = 0, 1, 2, 9
    s.program(MEL, 62, vol=104, pan=64, reverb=45)
    s.program(PAD, 62, vol=70, pan=64, reverb=45)
    s.program(LOW, 62, vol=84, pan=64, reverb=30)
    s.setup[DR] = [(7, 92), (10, 64), (91, 35)]
    plan = night_plan()
    # the cadence, in sixteenths: 0 = rest
    CAD = [96, 0, 0, 46, 74, 0, 50, 0, 64, 0, 52, 52, 84, 0, 0, 0]
    ROLL = [96, 0, 0, 46, 74, 0, 50, 0, 50, 56, 62, 68, 74, 80, 86, 92]
    for i, (sec, chs, mel, _) in enumerate(plan):
        b0 = i * 4
        s.line(MEL, b0, bar(mel), 90)
        parts = chs.split()
        span = 4 / len(parts)
        for j, ch in enumerate(parts):
            root, tri = chord(ch)
            voic = [55 + ((root + iv - 7) % 12) for iv in tri]  # G3 to F#4
            for m in voic:
                s.note(PAD, b0 + j * span, m, span, 62)
            r2 = 34 + ((root - 10) % 12)  # Bb1 up
            s.note(LOW, b0 + j * span, r2, span / 2, 80)
            s.note(LOW, b0 + j * span + span / 2, r2 + 7 if span == 4 else r2, span / 2, 70)
        pat = ROLL if i % 4 == 3 else CAD
        for k, v in enumerate(pat):
            if v:
                s.note(DR, b0 + k * 0.25, 38, 0.2, v)
        s.note(DR, b0, 36, 0.5, 58)
        s.note(DR, b0 + 2, 36, 0.5, 50)
    return s, plan


# -------------------------------------------------------------- swell ----
# 120 bpm, 12 beats = 6 s: a roll on the B-flat timpani from soft to loud for
# eight beats, a pickup in the brass, then one B-flat major chord, held and let go.

def build_swell():
    s = Song(120, "Fourth Quarter: Q4 swell")
    TIMP, BR, BRLOW = 0, 1, 2
    s.program(TIMP, 48, vol=110, pan=64, reverb=50)
    s.program(BR, 62, vol=104, pan=64, reverb=55)
    s.program(BRLOW, 62, vol=96, pan=64, reverb=55)
    n = 64  # thirty-seconds over eight beats
    for k in range(n):
        s.note(TIMP, k * 0.125, 46, 0.125, 24 + (112 - 24) * k / (n - 1))
    s.note(TIMP, 8, 41, 1, 118)
    s.note(TIMP, 8, 46, 2, 124)
    s.note(BR, 7, pitch("F4"), 0.5, 92)
    s.note(BR, 7.5, pitch("A4"), 0.5, 100)
    for m in ["Bb3", "D4", "F4", "Bb4", "D5", "F5"]:
        s.note(BR, 8, pitch(m), 2.5, 112)
    for m in ["Bb1", "Bb2"]:
        s.note(BRLOW, 8, pitch(m), 2.5, 108)
    plan = [("roll", "Bb (timpani roll, pp to ff)", "Bb2 x32 32nds", None),
            ("roll", "Bb (timpani roll)", "Bb2 x32 32nds", None),
            ("hit", "Bb", "F4 A4 (pickup, beat 4 of bar 2) | Bb3 D4 F4 Bb4 D5 F5 over Bb1 Bb2, held 2.5 beats; timpani F2 + Bb2", None)]
    return s, plan


def main(argv):
    pieces = {"day": build_day, "night": build_night, "swell": build_swell}
    beats = {"day": 64 * 4, "night": 32 * 4, "swell": 12}
    render = argv[argv.index("--render-dir") + 1] if "--render-dir" in argv else None
    for name, fn in pieces.items():
        song, plan = fn()
        song.midi(1, beats[name]).save(os.path.join(HERE, f"{name}.mid"))
        if render and name != "swell":
            song.midi(2, beats[name]).save(os.path.join(render, f"{name}-x2.mid"))
        if "--list" in argv:
            print(f"\n## {name}: {song.name}, {song.bpm} bpm")
            for i, (sec, ch, lead, org) in enumerate(plan):
                tune = lead or org
                who = "" if name != "day" else (" (organ)" if org else " (guitar)")
                print(f"bar {i + 1:2d} [{sec}] {ch:6s} | {names(bar(tune), name == 'night') if name != 'swell' else tune}{who}")
    print("wrote day.mid, night.mid, swell.mid" + (f" and the x2 renders' MIDI in {render}" if render else ""), file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1:])
