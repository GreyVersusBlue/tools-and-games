"""journey.py: the music under Knight's Journey (AU09 of the audio wishlist).

Written from scratch for this game. The spec asks for "a soft medieval tune";
that names a mood (a plucked lute, a recorder, a drone, a frame drum), not a
model: no melody, progression or rhythm here quotes, paraphrases or imitates
any named song, carol, dance, traditional tune, film or game theme (audio
wishlist rule 6). `--notes` prints every bar's chord and tune so a reader can
check that.

One tune, two arrangements, each 48 bars of 3/4 in D Dorian:

  journey.mid         72 bpm. Recorder (GM 75) and nylon guitar as a lute
                      (GM 25, a melody voice and a plucked accompaniment),
                      a drone on D and A (cello, GM 43, held), a frame drum
                      (low conga and muted high conga, from bar 9).
  journey-danger.mid  the same tune at 60 bpm, the lute alone carrying it an
                      octave down, the drone a half-step down (C# and G#,
                      grinding against the D tune) and the frame drum as the
                      only accompaniment: no recorder, no plucked chords.

Six 8-bar sections:
  A   1-8    the tune on recorder        Dm C G Am | Dm F Em Dm
  A'  9-16   the tune on the lute        Dm C G Am | F G Em Am
  B   17-24  up a register, recorder     F C Dm G  | F Em Am Am
  B'  25-32  recorder and lute together  C G F C   | Dm G Am Dm
  C   33-40  the lute alone, low, no drum Dm Dm C C | F G Am Am
  A'' 41-48  the tune again, home        Dm C G Am | F G C Dm
Bar 48 ends on E4, a step below bar 1's F4, so the loop runs straight round.
Bars 1, 9 and 41 open F4 A4 C5 D5 (b3 5 b7 1), a leap up the Dm7 chord: the
first version stepped F G A (b3 4 5) in 3/4, which is the opening gesture of
Greensleeves, and the verifier asked for it gone (TG-114 fix pass).

    python3 -I tools/music/journey.py            writes both .mid files here
    python3 -I tools/music/journey.py --notes    prints the note list

Two bars of silence follow bar 48 so the render keeps the last bar's ring;
tools/music/render.py folds that ring back onto bar 1.
"""
import os
import sys

import mido

TPB = 480
BEATS = 3          # 3/4
BARS = 48
TAIL_BARS = 2

HERE = os.path.dirname(os.path.abspath(__file__))

PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def n(name):
    """'C#4' -> 61."""
    pitch, octave = name[:-1], int(name[-1])
    return 12 * (octave + 1) + PC[pitch]


SECTIONS = [
    ('A', 'recorder'), ('A\'', 'lute'), ('B', 'recorder'),
    ('B\'', 'both'), ('C', 'lute-low'), ('A\'\'', 'both'),
]

CHORDS = (
    ['Dm', 'C', 'G', 'Am', 'Dm', 'F', 'Em', 'Dm'] +     # A
    ['Dm', 'C', 'G', 'Am', 'F', 'G', 'Em', 'Am'] +      # A'
    ['F', 'C', 'Dm', 'G', 'F', 'Em', 'Am', 'Am'] +      # B
    ['C', 'G', 'F', 'C', 'Dm', 'G', 'Am', 'Dm'] +       # B'
    ['Dm', 'Dm', 'C', 'C', 'F', 'G', 'Am', 'Am'] +      # C
    ['Dm', 'C', 'G', 'Am', 'F', 'G', 'C', 'Dm']         # A''
)
assert len(CHORDS) == BARS

# The tune, bar by bar: (beat, length in beats, note). Three beats a bar.
TUNE = [
    # A 1-8
    [(0, 1, 'F4'), (1, .5, 'A4'), (1.5, .5, 'C5'), (2, 1, 'D5')],
    [(0, 1.5, 'C5'), (1.5, .5, 'B4'), (2, 1, 'A4')],
    [(0, 1, 'B4'), (1, .5, 'A4'), (1.5, .5, 'G4'), (2, 1, 'D5')],
    [(0, 2, 'C5'), (2, 1, 'A4')],
    [(0, 1, 'F4'), (1, .5, 'E4'), (1.5, .5, 'D4'), (2, 1, 'A4')],
    [(0, 1, 'C5'), (1, .5, 'D5'), (1.5, .5, 'C5'), (2, 1, 'A4')],
    [(0, .5, 'G4'), (.5, .5, 'F4'), (1, 1, 'E4'), (2, 1, 'G4')],
    [(0, 3, 'D4')],
    # A' 9-16
    [(0, 1, 'F4'), (1, .5, 'A4'), (1.5, .5, 'C5'), (2, 1, 'D5')],
    [(0, 1.5, 'E5'), (1.5, .5, 'D5'), (2, 1, 'C5')],
    [(0, 1, 'B4'), (1, .5, 'D5'), (1.5, .5, 'C5'), (2, 1, 'B4')],
    [(0, 3, 'A4')],
    [(0, 1, 'A4'), (1, .5, 'C5'), (1.5, .5, 'A4'), (2, 1, 'F4')],
    [(0, 1, 'G4'), (1, .5, 'B4'), (1.5, .5, 'A4'), (2, 1, 'G4')],
    [(0, 1, 'E4'), (1, 1, 'G4'), (2, 1, 'B4')],
    [(0, 2, 'A4'), (2, 1, 'E4')],
    # B 17-24
    [(0, .5, 'C5'), (.5, .5, 'D5'), (1, 1, 'E5'), (2, 1, 'F5')],
    [(0, 1, 'E5'), (1, 1, 'C5'), (2, 1, 'G4')],
    [(0, .5, 'A4'), (.5, .5, 'B4'), (1, 1, 'C5'), (2, 1, 'D5')],
    [(0, 2, 'B4'), (2, 1, 'G4')],
    [(0, 1, 'A4'), (1, .5, 'C5'), (1.5, .5, 'F5'), (2, 1, 'E5')],
    [(0, .5, 'D5'), (.5, .5, 'E5'), (1, 1, 'B4'), (2, 1, 'G4')],
    [(0, 1, 'A4'), (1, 1, 'C5'), (2, 1, 'E5')],
    [(0, 1.5, 'D5'), (1.5, .5, 'C5'), (2, 1, 'B4')],
    # B' 25-32
    [(0, 1, 'C5'), (1, .5, 'E5'), (1.5, .5, 'G5'), (2, 1, 'E5')],
    [(0, 1, 'D5'), (1, 1, 'B4'), (2, 1, 'G4')],
    [(0, .5, 'A4'), (.5, .5, 'G4'), (1, 1, 'F4'), (2, 1, 'A4')],
    [(0, 2, 'G4'), (2, 1, 'E4')],
    [(0, 1, 'F4'), (1, 1, 'A4'), (2, 1, 'D5')],
    [(0, .5, 'D5'), (.5, .5, 'C5'), (1, 1, 'B4'), (2, 1, 'D5')],
    [(0, 1, 'C5'), (1, .5, 'B4'), (1.5, .5, 'A4'), (2, 1, 'E4')],
    [(0, 3, 'D4')],
    # C 33-40
    [(0, 1, 'D4'), (1, 1, 'F4'), (2, 1, 'A4')],
    [(0, 1.5, 'G4'), (1.5, .5, 'F4'), (2, 1, 'E4')],
    [(0, 1, 'E4'), (1, 1, 'G4'), (2, 1, 'C5')],
    [(0, 1.5, 'B4'), (1.5, .5, 'A4'), (2, 1, 'G4')],
    [(0, 1, 'A4'), (1, .5, 'F4'), (1.5, .5, 'G4'), (2, 1, 'A4')],
    [(0, 1, 'B4'), (1, 1, 'G4'), (2, 1, 'D4')],
    [(0, 1, 'E4'), (1, 1, 'A4'), (2, 1, 'C5')],
    [(0, 1, 'A4'), (1, 1, 'G4'), (2, 1, 'E4')],
    # A'' 41-48
    [(0, 1, 'F4'), (1, .5, 'A4'), (1.5, .5, 'C5'), (2, 1, 'D5')],
    [(0, 1.5, 'C5'), (1.5, .5, 'B4'), (2, 1, 'A4')],
    [(0, 1, 'B4'), (1, .5, 'A4'), (1.5, .5, 'G4'), (2, 1, 'D5')],
    [(0, 2, 'C5'), (2, 1, 'E5')],
    [(0, 1, 'D5'), (1, .5, 'C5'), (1.5, .5, 'A4'), (2, 1, 'F4')],
    [(0, .5, 'G4'), (.5, .5, 'A4'), (1, 1, 'B4'), (2, 1, 'G4')],
    [(0, 1, 'E4'), (1, 1, 'G4'), (2, 1, 'E4')],
    [(0, 2, 'D4'), (2, 1, 'E4')],
]
assert len(TUNE) == BARS
for i, bar in enumerate(TUNE):
    assert abs(sum(length for _, length, _ in bar) - BEATS) < 1e-9, f'bar {i + 1} does not fill 3 beats'

# chord -> (bass root, the two notes plucked above it)
SHAPES = {
    'Dm': ('D3', ['A3', 'F4']),
    'C':  ('C3', ['G3', 'E4']),
    'G':  ('G2', ['D3', 'B3']),
    'Am': ('A2', ['E3', 'C4']),
    'F':  ('F2', ['C3', 'A3']),
    'Em': ('E3', ['B3', 'G4']),
}

# GM programs, 0-based in MIDI (the spec's numbers are 1-based)
RECORDER, NYLON, CELLO = 74, 24, 42
DUM, TEK = 64, 62  # low conga, muted high conga: a frame drum's centre and rim

# channels
CH_REC, CH_LUTE, CH_PLUCK, CH_DRONE, CH_DRUM = 0, 1, 2, 3, 9


class Track:
    def __init__(self, bpm):
        self.events = []  # (tick, order, message)
        self.bpm = bpm

    def note(self, ch, beat, length, pitch, vel):
        on = round(beat * TPB)
        off = round((beat + length) * TPB) - 4
        self.events.append((on, 1, mido.Message('note_on', channel=ch, note=pitch, velocity=vel)))
        self.events.append((off, 0, mido.Message('note_off', channel=ch, note=pitch, velocity=0)))

    def control(self, ch, beat, ctl, value):
        self.events.append((round(beat * TPB), -1, mido.Message('control_change', channel=ch, control=ctl, value=value)))

    def save(self, path, programs):
        mid = mido.MidiFile(ticks_per_beat=TPB)
        tr = mido.MidiTrack()
        mid.tracks.append(tr)
        tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(self.bpm), time=0))
        tr.append(mido.MetaMessage('time_signature', numerator=3, denominator=4, time=0))
        for ch, prog in programs.items():
            tr.append(mido.Message('program_change', channel=ch, program=prog, time=0))
            tr.append(mido.Message('control_change', channel=ch, control=91, value=40, time=0))  # reverb
        ev = sorted(self.events, key=lambda e: (e[0], e[1]))
        last = 0
        for tick, _, msg in ev:
            tr.append(msg.copy(time=tick - last))
            last = tick
        end = (BARS + TAIL_BARS) * BEATS * TPB
        tr.append(mido.MetaMessage('end_of_track', time=end - last))
        mid.save(path)


def section_of(bar):
    return SECTIONS[bar // 8][1]


def calm():
    t = Track(72)
    for ch, pan in ((CH_REC, 74), (CH_LUTE, 54), (CH_PLUCK, 44), (CH_DRONE, 64)):
        t.control(ch, 0, 10, pan)
    t.control(CH_REC, 0, 7, 96)
    t.control(CH_LUTE, 0, 7, 110)
    t.control(CH_PLUCK, 0, 7, 92)
    t.control(CH_DRONE, 0, 7, 70)
    for bar in range(BARS):
        b0 = bar * BEATS
        where = section_of(bar)
        # the tune
        for beat, length, name in TUNE[bar]:
            p = n(name)
            if where in ('recorder', 'both'):
                t.note(CH_REC, b0 + beat, length, p + 12 if where == 'recorder' and bar >= 16 and bar < 24 else p, 70)
            if where == 'lute':
                t.note(CH_LUTE, b0 + beat, length, p, 84)
            if where == 'both':
                t.note(CH_LUTE, b0 + beat, length, p - 12, 64)
            if where == 'lute-low':
                t.note(CH_LUTE, b0 + beat, length, p - 12 if p >= n('C5') else p, 80)
        # plucked accompaniment: root on 1, the two upper notes on 2 and 3
        # (just the root and a single pluck under the lute's own melody)
        root, upper = SHAPES[CHORDS[bar]]
        soft = where in ('lute', 'lute-low')
        t.note(CH_PLUCK, b0, 1, n(root), 58 if soft else 66)
        t.note(CH_PLUCK, b0 + 1, 1, n(upper[0]), 44 if soft else 52)
        if not soft:
            t.note(CH_PLUCK, b0 + 2, 1, n(upper[1]), 48)
        # the drone, renewed every four bars
        if bar % 4 == 0:
            t.note(CH_DRONE, b0, 4 * BEATS, n('D2'), 52)
            t.note(CH_DRONE, b0, 4 * BEATS, n('A2'), 44)
        # the frame drum from bar 9, resting through C (33-40)
        if bar >= 8 and where != 'lute-low':
            t.note(CH_DRUM, b0, .5, DUM, 70)
            t.note(CH_DRUM, b0 + 1.5, .5, TEK, 38)
            t.note(CH_DRUM, b0 + 2, .5, TEK, 46)
    t.save(os.path.join(HERE, 'journey.mid'), {CH_REC: RECORDER, CH_LUTE: NYLON, CH_PLUCK: NYLON, CH_DRONE: CELLO})


def danger():
    t = Track(60)
    t.control(CH_LUTE, 0, 10, 58)
    t.control(CH_DRONE, 0, 10, 64)
    t.control(CH_LUTE, 0, 7, 112)
    t.control(CH_DRONE, 0, 7, 80)
    for bar in range(BARS):
        b0 = bar * BEATS
        for beat, length, name in TUNE[bar]:
            t.note(CH_LUTE, b0 + beat, length, n(name) - 12, 78)
        if bar % 4 == 0:
            t.note(CH_DRONE, b0, 4 * BEATS, n('C#2'), 58)
            t.note(CH_DRONE, b0, 4 * BEATS, n('G#2'), 48)
        # the drum alone: a low beat on 1, a rim on 3, a double on every 4th bar
        t.note(CH_DRUM, b0, .5, DUM, 76)
        t.note(CH_DRUM, b0 + 2, .5, TEK, 40)
        if bar % 4 == 3:
            t.note(CH_DRUM, b0 + 2.5, .5, DUM, 56)
    t.save(os.path.join(HERE, 'journey-danger.mid'), {CH_LUTE: NYLON, CH_DRONE: CELLO})


def notes():
    deg = {'D': '1', 'E': '2', 'F': 'b3', 'G': '4', 'A': '5', 'B': '6', 'C': 'b7'}
    roman = {'Dm': 'i', 'Em': 'ii', 'F': 'III', 'G': 'IV', 'Am': 'v', 'C': 'VII'}
    for bar in range(BARS):
        if bar % 8 == 0:
            name, voice = SECTIONS[bar // 8]
            print(f'-- {name} (bars {bar + 1}-{bar + 8}, {voice})')
        tune = ' '.join(f'{nm}' + ('' if ln == 1 else f'({ln:g})') for _, ln, nm in TUNE[bar])
        degs = ' '.join(deg[nm[:-1]] for _, _, nm in TUNE[bar])
        print(f'{bar + 1:2d}  {CHORDS[bar]:<3} {roman[CHORDS[bar]]:<4} {tune:<38} [{degs}]')


if __name__ == '__main__':
    if '--notes' in sys.argv:
        notes()
    else:
        calm()
        danger()
        print('wrote journey.mid and journey-danger.mid')
