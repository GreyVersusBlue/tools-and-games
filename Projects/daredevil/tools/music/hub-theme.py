"""hub-theme.py: the theme under Daredevil's hubs (AU08 of the audio wishlist).

Written from scratch for this game. The spec asks for a "1970s stunt-show
theme"; that names a mood (a clean reverb guitar, a driving kit, brass stabs),
not a model: no melody, progression or rhythm here quotes, paraphrases or
imitates any named song, surf-rock standard, film, TV or game theme (audio
wishlist rule 6). `--notes` prints every bar's chord and tune so a reader can
check that.

32 bars at 132 bpm in A minor, 4/4, four 8-bar sections:
  A  1-8   the riff: a low guitar figure answering itself, Am Am F E / Am Am Dm E
  B  9-16  the tune an octave up, tremolo on the long notes: Am C Dm E / Am C F E
  C  17-24 call and response, guitar then two brass stabs: F G C Am / Dm Em F E
  D  25-32 the riff again with the brass on every downbeat: Am F Dm E / Am F E E
Bar 32 ends on a pickup into bar 1, so the loop runs straight round.

    python3 -I tools/music/hub-theme.py            writes hub-theme.mid here
    python3 -I tools/music/hub-theme.py --notes    prints the note list

GM programs (1-based, as the spec names them): 28 Electric Guitar (clean),
lead and a quiet comping part on two channels, both sent to the reverb
(CC 91); 34 Electric Bass (finger); 62 Brass Section; the standard kit on
channel 10. Rendering, levelling and the loop cut are tools/music/render.py.
Two bars of silence follow bar 32 so the render keeps the last bar's ring;
render.py folds that ring back onto bar 1.
"""
import os
import sys

import mido

TPB = 480
BPM = 132
BARS = 32
TAIL_BARS = 2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'hub-theme.mid')

PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def n(name):
    """'G#4' -> 68."""
    pitch, octave = name[:-1], int(name[-1])
    return 12 * (octave + 1) + PC[pitch]


CHORDS = (
    ['Am', 'Am', 'F', 'E', 'Am', 'Am', 'Dm', 'E'] +      # A
    ['Am', 'C', 'Dm', 'E', 'Am', 'C', 'F', 'E'] +        # B
    ['F', 'G', 'C', 'Am', 'Dm', 'Em', 'F', 'E'] +        # C
    ['Am', 'F', 'Dm', 'E', 'Am', 'F', 'E', 'E']          # D
)
assert len(CHORDS) == BARS

# chord -> (bass root, comping voicing, brass voicing)
SHAPES = {
    'Am': ('A1', ['A3', 'C4', 'E4'], ['E4', 'A4', 'C5']),
    'C':  ('C2', ['G3', 'C4', 'E4'], ['E4', 'G4', 'C5']),
    'Dm': ('D2', ['A3', 'D4', 'F4'], ['F4', 'A4', 'D5']),
    'E':  ('E2', ['G#3', 'B3', 'E4'], ['E4', 'G#4', 'B4']),
    'Em': ('E2', ['G3', 'B3', 'E4'], ['E4', 'G4', 'B4']),
    'F':  ('F2', ['A3', 'C4', 'F4'], ['F4', 'A4', 'C5']),
    'G':  ('G2', ['G3', 'B3', 'D4'], ['D4', 'G4', 'B4']),
}
FIFTH = {'Am': 'E2', 'C': 'G2', 'Dm': 'A2', 'E': 'B2', 'Em': 'B2', 'F': 'C3', 'G': 'D3'}

# The tune, bar by bar: (beat, length in beats, note, tremolo?). A tremolo
# note is played as sixteenths for its length, the clean-guitar way of
# holding a note.
T = True
RIFF_AM1 = [(0, .75, 'A3', 0), (1.5, .5, 'C4', 0), (2, .5, 'E4', 0), (2.5, .5, 'D4', 0), (3, .5, 'C4', 0), (3.5, .5, 'A3', 0)]
RIFF_AM2 = [(0, 2, 'E4', T), (2, 1, 'G4', 0), (3, 1, 'E4', 0)]
RIFF_F = [(0, .75, 'C5', 0), (1.5, .5, 'A4', 0), (2, .5, 'F4', 0), (2.5, .5, 'G4', 0), (3, 1, 'A4', 0)]
RIFF_E = [(0, 2, 'G#4', T), (2, 1, 'B4', 0), (3, .5, 'G#4', 0), (3.5, .5, 'E4', 0)]
RIFF_AM6 = [(0, 2, 'E4', T), (2, 1, 'A4', 0), (3, 1, 'G4', 0)]
RIFF_DM = [(0, .75, 'F4', 0), (1.5, .5, 'A4', 0), (2, 1, 'D5', 0), (3, .5, 'C5', 0), (3.5, .5, 'A4', 0)]
RIFF_E8 = [(0, 3, 'B4', T), (3, 1, 'G#4', 0)]

TUNE = [
    # A
    RIFF_AM1, RIFF_AM2, RIFF_F, RIFF_E, RIFF_AM1, RIFF_AM6, RIFF_DM, RIFF_E8,
    # B
    [(0, 1.5, 'A4', 0), (1.5, .5, 'C5', 0), (2, 2, 'E5', T)],
    [(0, .5, 'D5', 0), (.5, .5, 'E5', 0), (1, 1.5, 'G5', 0), (2.5, .5, 'E5', 0), (3, 1, 'C5', 0)],
    [(0, 2, 'D5', T), (2, 1, 'F5', 0), (3, .5, 'E5', 0), (3.5, .5, 'D5', 0)],
    [(0, 1, 'B4', 0), (1, 1, 'G#4', 0), (2, 2, 'B4', T)],
    [(0, 1.5, 'C5', 0), (1.5, .5, 'B4', 0), (2, 1, 'A4', 0), (3, 1, 'E5', 0)],
    [(0, 2, 'G5', T), (2, 1, 'E5', 0), (3, 1, 'G5', 0)],
    [(0, 1.5, 'A5', 0), (1.5, .5, 'G5', 0), (2, .5, 'F5', 0), (2.5, .5, 'E5', 0), (3, 1, 'C5', 0)],
    [(0, 1.5, 'B4', 0), (1.5, .5, 'D5', 0), (2, 2, 'E5', 0)],
    # C: the guitar calls in the first half of the bar, the brass answers
    [(0, .5, 'A4', 0), (.5, .5, 'C5', 0), (1, 1, 'F5', 0)],
    [(0, .5, 'B4', 0), (.5, .5, 'D5', 0), (1, 1, 'G5', 0)],
    [(0, .5, 'G5', 0), (.5, .5, 'E5', 0), (1, 1, 'C5', 0)],
    [(0, 1, 'E5', 0), (1, .5, 'D5', 0), (1.5, .5, 'C5', 0), (2, 2, 'A4', 0)],
    [(0, .5, 'F4', 0), (.5, .5, 'A4', 0), (1, 1, 'D5', 0)],
    [(0, .5, 'G4', 0), (.5, .5, 'B4', 0), (1, 1, 'E5', 0)],
    [(0, 1, 'F5', 0), (1, 1, 'E5', 0), (2, 1, 'D5', 0), (3, 1, 'C5', 0)],
    [(0, 4, 'B4', T)],
    # D
    RIFF_AM1, RIFF_F, RIFF_DM, RIFF_E,
    RIFF_AM1, RIFF_F,
    [(0, .5, 'G#4', 0), (.5, .5, 'B4', 0), (1, 2, 'E5', T), (3, .5, 'D5', 0), (3.5, .5, 'B4', 0)],
    [(0, 1, 'G#4', 0), (2, .5, 'B3', 0), (2.5, .5, 'D4', 0), (3, 1, 'E4', 0)],
]
assert len(TUNE) == BARS

# Brass stabs: bar (1-based) -> [(beat, length)]. Section C answers the
# guitar on the "and" of 3 and of 4; section D hits every downbeat and the
# "and" of 3; A and B only mark their last bar.
BRASS = {8: [(3, .5)], 16: [(2, 1.5)], 32: [(0, .5), (1, .5)]}
for b in range(17, 24):
    BRASS[b] = [(2.5, .25), (3.5, .5)]
BRASS[24] = [(0, .5), (2, .5)]
for b in range(25, 32):
    BRASS[b] = [(0, .5), (2.5, .25)]

# Drum notes (GM)
KICK, SNARE, HAT, OHAT, CRASH, RIDE = 36, 38, 42, 46, 49, 51
TOM_HI, TOM_MID, TOM_LO, FLOOR = 50, 47, 45, 41


def build():
    mid = mido.MidiFile(ticks_per_beat=TPB)
    events = {k: [] for k in ('lead', 'comp', 'bass', 'brass', 'drums')}
    chan = {'lead': 0, 'comp': 1, 'bass': 2, 'brass': 3, 'drums': 9}
    prog = {'lead': 27, 'comp': 27, 'bass': 33, 'brass': 61}   # 0-based

    def note(part, beat, length, pitch, vel):
        t0 = round(beat * TPB)
        t1 = round((beat + length) * TPB) - 8
        events[part].append((t0, 1, pitch, vel))
        events[part].append((max(t1, t0 + 10), 0, pitch, 0))

    for b in range(BARS):
        bar0 = b * 4
        chord = CHORDS[b]
        root, comp, brass = SHAPES[chord]

        # lead
        for beat, length, name, trem in TUNE[b]:
            p = n(name)
            if trem:
                k = 0
                while k * .25 < length - 1e-9:
                    note('lead', bar0 + beat + k * .25, .25, p, 92 if k % 4 == 0 else 74)
                    k += 1
            else:
                note('lead', bar0 + beat, length, p, 96)

        # comping: a short chord on 2 and 4 (the backbeat), quiet
        for beat in (1, 3):
            for name in comp:
                note('comp', bar0 + beat, .3, n(name), 52)

        # bass: root and fifth in eighths, the octave on 3; section C plays
        # plain roots, the last bar of each section walks
        r, f = n(root), n(FIFTH[chord])
        if 16 <= b < 24:
            line = [r] * 8
        else:
            line = [r, r, f, r, r + 12, f, r, f]
        if b in (7, 15, 23, 31):
            # every section ends on E: walk E E B E, then D C B G# down into A
            assert chord == 'E'
            line = [r, r, f, r, n('D2'), n('C2'), n('B1'), n('G#1')]
        for k, p in enumerate(line):
            note('bass', bar0 + k * .5, .45, p, 100 if k % 2 == 0 else 84)

        # brass
        for beat, length in BRASS.get(b + 1, []):
            for name in brass:
                note('brass', bar0 + beat, length, n(name), 100)

        # drums
        fill = b in (7, 15, 23, 31)
        for k in range(8):
            beat = bar0 + k * .5
            if fill and k >= 4:
                continue
            if 16 <= b < 24:
                note('drums', beat, .25, RIDE, 70 if k % 2 == 0 else 58)
            else:
                note('drums', beat, .25, HAT, 76 if k % 2 == 0 else 56)
        note('drums', bar0, .25, KICK, 110)
        note('drums', bar0 + 2, .25, KICK, 104)
        note('drums', bar0 + 2.5, .25, KICK, 84)
        note('drums', bar0 + 1, .25, SNARE, 104)
        if not fill:
            note('drums', bar0 + 3, .25, SNARE, 106)
        if b % 8 == 0:
            note('drums', bar0, 1, CRASH, 100)
        if fill:
            toms = [SNARE, SNARE, TOM_HI, TOM_HI, TOM_MID, TOM_MID, TOM_LO, FLOOR]
            for k, d in enumerate(toms):
                note('drums', bar0 + 2 + k * .25, .25, d, 88 + k * 3)

    # tempo / meta track
    meta = mido.MidiTrack()
    meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM), time=0))
    meta.append(mido.MetaMessage('time_signature', numerator=4, denominator=4, time=0))
    meta.append(mido.MetaMessage('end_of_track', time=(BARS + TAIL_BARS) * 4 * TPB))
    mid.tracks.append(meta)

    for part, evs in events.items():
        tr = mido.MidiTrack()
        c = chan[part]
        if part in prog:
            tr.append(mido.Message('program_change', channel=c, program=prog[part], time=0))
        vol = {'lead': 100, 'comp': 64, 'bass': 104, 'brass': 84, 'drums': 96}[part]
        tr.append(mido.Message('control_change', channel=c, control=7, value=vol, time=0))
        rev = {'lead': 92, 'comp': 80, 'bass': 10, 'brass': 50, 'drums': 30}[part]
        tr.append(mido.Message('control_change', channel=c, control=91, value=rev, time=0))
        pan = {'lead': 54, 'comp': 84, 'bass': 64, 'brass': 44, 'drums': 64}[part]
        tr.append(mido.Message('control_change', channel=c, control=10, value=pan, time=0))
        evs.sort(key=lambda e: (e[0], e[1]))
        now = 0
        for t, on, p, v in evs:
            tr.append(mido.Message('note_on' if on else 'note_off', channel=c, note=p, velocity=v, time=t - now))
            now = t
        end = (BARS + TAIL_BARS) * 4 * TPB
        tr.append(mido.MetaMessage('end_of_track', time=max(0, end - now)))
        mid.tracks.append(tr)
    return mid


NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def notes():
    for b in range(BARS):
        tune = ' '.join(
            f"{name}{'~' if trem else ''}" for _, _, name, trem in TUNE[b])
        brass = ' brass' if (b + 1) in BRASS else ''
        print(f'bar {b + 1:2d}  {CHORDS[b]:3s}  {tune}{brass}')


if __name__ == '__main__':
    if '--notes' in sys.argv:
        notes()
    else:
        build().save(OUT)
        print('wrote', OUT)
