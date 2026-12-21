"""jig.py: the faire jig under Faire Weekend's management screens (AU13).

Written from scratch for this game. No melody, progression or rhythm here
quotes, paraphrases or imitates any named jig, reel, folk tune, film or game
theme (audio wishlist rule 6). `--notes` prints every bar's chord and tune so
a reader can check that.

32 bars at 120 bpm (the dotted quarter) in G Mixolydian, 12/8: each bar is
four dotted-quarter beats of three eighths, so the 32 bars are 64 s, the
same music as 64 bars of 6/8. Four 8-bar parts, AABB:
  A   1-8   fiddle alone over the lute: G F C/F-G G Dm C F-G
  A2  9-16  the recorder takes the tune, the fiddle holds chord tones under it;
            bars 15-16 are a second ending that climbs into B
  B   17-24 the fiddle up high: F C G G-F F C Dm-C G
  B2  25-32 the fiddle with the recorder a diatonic third above; bars 29-32
            are a new close that lands on G for the loop
The frame drum (a low tom with a light conga off-stroke, channel 10) keeps
the jig's long-short pulse from bar 1.

    python3 -I tools/music/jig.py            writes jig.mid here
    python3 -I tools/music/jig.py --notes    prints the note list

GM programs (0-based in the file): 40 Violin for the fiddle, 24 Acoustic
Guitar (nylon) as the lute, 74 Recorder, the standard kit on channel 10.
The spec names "GM 40 fiddle, 25 nylon guitar, 75 recorder": 25 and 75 are
the 1-based numbers of nylon guitar and recorder, and 1-based 40 is the
viola, so the instrument names win and the fiddle is the violin.
Rendering, levelling and the loop cut are tools/music/render.py. Two bars of
silence follow bar 32 so the render keeps the last bar's ring; render.py
folds it back onto bar 1.
"""
import os
import sys

import mido

TPB = 480                  # ticks per quarter note
E = TPB // 2               # an eighth
BAR = 12 * E               # 12/8
DOTTED_QPM = 120
BARS = 32
TAIL_BARS = 2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'jig.mid')

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
SCALE = ['G', 'A', 'B', 'C', 'D', 'E', 'F']   # G Mixolydian: no sharps


def n(name):
    """'F5' -> 77."""
    return 12 * (int(name[-1]) + 1) + PC[name[:-1]]


def third_above(name):
    """The diatonic third above in G Mixolydian: B4 -> D5, F5 -> A5."""
    letter, octave = name[:-1], int(name[-1])
    i = SCALE.index(letter) + 2
    up = SCALE[i % 7]
    # the octave number turns over at C
    names = 'CDEFGAB'
    if names.index(up) < names.index(letter):
        octave += 1
    return f'{up}{octave}'


# Each bar: (chords, tune). Chords: one per half bar ("F G") or one for the
# bar. Tune: space-separated notes, a bare name is an eighth, ":q" a quarter,
# ":dq" a dotted quarter. Every bar is 12 eighths (checked in build()).
A1 = [
    ('G',   'D5 D5 B4 G5:q F5 D5 C5 B4 C5:q A4'),
    ('F',   'F4 A4 C5 F5:q E5 D5 C5 A4 C5 D5 E5'),
    ('C',   'G5:q E5 C5 E5 G5 F5 E5 D5 E5:q C5'),
    ('F G', 'A4 C5 F5 E5 D5 C5 B4:q G4 D5:dq'),
    ('G',   'D5 D5 B4 G5:q F5 D5 C5 B4 A4:q G4'),
    ('Dm',  'F4 G4 A4 D5:q F5 E5 D5 C5 A4:q F4'),
    ('C',   'E4 G4 C5 E5:q G5 F5 D5 B4 C5:q E5'),
    ('F G', 'F5 E5 D5 C5 A4 F4 G4:q B4 G4:dq'),
]
# A2: the same tune, a second ending in bars 15-16
A2 = A1[:6] + [
    ('C',   'E4 G4 C5 E5:q G5 A5 G5 E5 D5:q C5'),
    ('F G', 'A4 C5 F5 E5 D5 C5 B4 A4 B4 G4:dq'),
]
B1 = [
    ('F',   'A5:q F5 C5 F5 A5 G5 F5 E5 F5:q C5'),
    ('C',   'E5 G5 E5 C5:q E5 G5:q A5 G5 E5 C5'),
    ('G',   'D5:q G5 B4:q D5 G5 A5 G5 F5 D5 B4'),
    ('G F', 'C5 B4 A4 G4:q B4 A4 C5 F5 D5:dq'),
    ('F',   'A5:q F5 C5 F5 A5 G5 F5 E5 D5:q C5'),
    ('C',   'E5 C5 G4 C5:q D5 E5 F5 G5 E5:q C5'),
    ('Dm C', 'D5 F5 A5 F5 D5 A4 C5 E5 G5 F5:q E5'),
    ('G',   'D5 B4 G4 F4:q A4 B4:q D5 G4:dq'),
]
# B2: bars 25-28 as 17-20, a new close in 29-32
B2 = B1[:4] + [
    ('F',   'A5:q G5 F5 E5 F5 C5:q A4 F4 A4 C5'),
    ('C',   'E5:q C5 G5:q E5 D5 E5 F5 E5 D5 C5'),
    ('Dm C', 'D5 E5 F5 A5:q F5 E5 D5 C5 G4:q C5'),
    ('G',   'B4 D5 G5 F5 D5 B4 A4 B4 A4 G4:dq'),
]
TUNE = A1 + A2 + B1 + B2
assert len(TUNE) == BARS

LEN = {'': 1, 'q': 2, 'dq': 3}

# Lute voicings: (bass root, bass fifth, the three upper notes)
VOICE = {
    'G':  ('G2', 'D3', ['G3', 'B3', 'D4']),
    'F':  ('F2', 'C3', ['F3', 'A3', 'C4']),
    'C':  ('C3', 'G2', ['G3', 'C4', 'E4']),
    'Dm': ('D3', 'A2', ['F3', 'A3', 'D4']),
}


def parse(tune):
    out = []
    for tok in tune.split():
        name, _, kind = tok.partition(':')
        out.append((name, LEN[kind]))
    return out


def build():
    parts = {'fiddle': [], 'recorder': [], 'lute': [], 'drum': []}

    def note(part, start, length, pitch, vel):
        parts[part].append((start, length, pitch, vel))

    for b, (chords, tune) in enumerate(TUNE):
        bar0 = b * BAR
        notes = parse(tune)
        total = sum(l for _, l in notes)
        assert total == 12, f'bar {b + 1} is {total} eighths, not 12'

        # the melody: who plays it depends on the part of the tune
        lead = 'recorder' if 8 <= b < 16 else 'fiddle'
        t = bar0
        for i, (name, l) in enumerate(notes):
            # a jig's lilt: the first eighth of each beat leans in
            on_beat = (t - bar0) % (3 * E) == 0
            vel = 92 if on_beat else 76
            if lead == 'recorder':
                vel -= 6
            note(lead, t, l * E * 0.92, n(name), vel)
            if b >= 24:
                note('recorder', t, l * E * 0.92, n(third_above(name)), vel - 20)
            t += l * E

        halves = chords.split()
        chord_at = lambda beat: halves[0] if len(halves) == 1 else halves[beat // 2]

        # the fiddle under the recorder in A2: a chord tone held two beats
        if 8 <= b < 16:
            for half in range(2):
                ch = chord_at(half * 2)
                note('fiddle', bar0 + half * 6 * E, 6 * E * 0.95, n(VOICE[ch][2][1]) + 12, 58)

        # the lute: bass on the beat (a quarter), the upper notes on the
        # third eighth; root on beats 1 and 3, the fifth on 2 and 4
        for beat in range(4):
            ch = chord_at(beat)
            root, fifth, upper = VOICE[ch]
            bt = bar0 + beat * 3 * E
            note('lute', bt, 2 * E * 0.9, n(root if beat % 2 == 0 else fifth), 78 if beat == 0 else 70)
            for k, u in enumerate(upper):
                note('lute', bt + 2 * E + k * 8, E * 0.85, n(u), 56)

        # the frame drum: a low stroke on each beat, a light off-stroke on
        # the third eighth, the bar's first beat leaning hardest
        for beat in range(4):
            bt = bar0 + beat * 3 * E
            note('drum', bt, E, 45, 84 if beat == 0 else (72 if beat == 2 else 62))
            note('drum', bt + 2 * E, E, 64, 40)
        if b % 8 == 7:  # a roll into the next part
            for k in range(3):
                note('drum', bar0 + 9 * E + k * E, E // 2, 64, 46 + 8 * k)

    return parts


def write(parts):
    mid = mido.MidiFile(type=1, ticks_per_beat=TPB)
    meta = mido.MidiTrack()
    meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(DOTTED_QPM * 1.5), time=0))
    meta.append(mido.MetaMessage('time_signature', numerator=12, denominator=8, time=0))
    meta.append(mido.MetaMessage('end_of_track', time=(BARS + TAIL_BARS) * BAR))
    mid.tracks.append(meta)
    # part: (channel, program, volume, reverb, pan)
    setup = {
        'fiddle':   (0, 40, 100, 40, 54),
        'recorder': (1, 74, 96, 46, 78),
        'lute':     (2, 24, 104, 36, 44),
        'drum':     (9, None, 88, 24, 64),
    }
    for part, events in parts.items():
        c, prog, vol, rev, pan = setup[part]
        tr = mido.MidiTrack()
        if prog is not None:
            tr.append(mido.Message('program_change', channel=c, program=prog, time=0))
        tr.append(mido.Message('control_change', channel=c, control=7, value=vol, time=0))
        tr.append(mido.Message('control_change', channel=c, control=91, value=rev, time=0))
        tr.append(mido.Message('control_change', channel=c, control=10, value=pan, time=0))
        msgs = []
        for start, length, pitch, vel in events:
            msgs.append((int(start), 1, mido.Message('note_on', channel=c, note=pitch, velocity=vel)))
            msgs.append((int(start + length), 0, mido.Message('note_off', channel=c, note=pitch, velocity=0)))
        msgs.sort(key=lambda m: (m[0], m[1]))
        now = 0
        for at, _, m in msgs:
            tr.append(m.copy(time=at - now))
            now = at
        tr.append(mido.MetaMessage('end_of_track', time=max(0, (BARS + TAIL_BARS) * BAR - now)))
        mid.tracks.append(tr)
    mid.save(OUT)


def print_notes():
    for b, (chords, tune) in enumerate(TUNE):
        part = 'A' if b < 8 else 'A2' if b < 16 else 'B' if b < 24 else 'B2'
        print(f'bar {b + 1:2d} ({part:2s}) {chords:5s} | {tune}')


if __name__ == '__main__':
    if '--notes' in sys.argv:
        print_notes()
    else:
        write(build())
        print('wrote', OUT)
