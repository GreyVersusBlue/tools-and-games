"""cafe-loop.py: the café loop under Corner & Kettle's shop (AU04, #1104).

Written from scratch for this game: the melody, the voicings and the rhythms
are original and quote no song, game or film theme (audio wishlist rule 6).
32 bars at 76 bpm in 4/4, the four chords Fmaj7 Em7 Dm7 Cmaj7 one to a bar,
eight times round. Bars 1-16 are variation A (bars 1-4 an intro with no
tune), bars 17-32 are variation B (a different comping rhythm, the upper
voicings, a walking bass and the ride), so the loop does not announce itself
every four bars.

    python3 -I tools/music/cafe-loop.py            writes cafe-loop.mid here
    python3 -I tools/music/cafe-loop.py --notes    prints the note list

GM programs: 5 Electric Piano 1 (comping and tune, two channels), 33 Acoustic
Bass, and the drum channel on the Brush kit (program 41, bank 128 in
FluidR3_GM). Rendering, mixing and the loop cut are tools/music/render.sh.
Two bars of silence follow bar 32 so the render keeps the last bar's tail;
render.sh folds that tail back onto bar 1.
"""
import os
import random
import sys

import mido

TPB = 480                 # ticks per beat
BPM = 76
BARS = 32
TAIL_BARS = 2
SWING = 0.58              # an off-beat eighth lands here, not at .5

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'cafe-loop.mid')

# MIDI note numbers
N = {}
for octave in range(1, 7):
    for name, pc in (('C', 0), ('D', 2), ('E', 4), ('F', 5), ('G', 7), ('A', 9), ('B', 11)):
        N[f'{name}{octave}'] = 12 * (octave + 1) + pc
N['Eb2'] = 39
N['C#2'] = 37

CHORDS = ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7']

# Comping voicings. A: four-note rootless shapes falling a step a bar.
# B: three-note upper structures, a little higher and thinner.
VOICE_A = {
    'Fmaj7': ['A3', 'C4', 'E4', 'G4'],
    'Em7':   ['G3', 'B3', 'D4', 'E4'],
    'Dm7':   ['F3', 'A3', 'C4', 'E4'],
    'Cmaj7': ['E3', 'G3', 'B3', 'D4'],
}
VOICE_B = {
    'Fmaj7': ['C4', 'E4', 'A4'],
    'Em7':   ['B3', 'D4', 'G4'],
    'Dm7':   ['A3', 'C4', 'F4'],
    'Cmaj7': ['G3', 'B3', 'E4'],
}

# The tune, bar by bar: (beat, length in beats, note). Bars 1-4 and the
# rests are left to the band.
TUNE = {
    5:  [(0.5, 0.5, 'E5'), (1, 1, 'C5'), (2, 0.5, 'A4'), (2.5, 1.5, 'G4')],
    6:  [(0.5, 0.5, 'B4'), (1, 0.5, 'D5'), (1.5, 0.5, 'B4'), (2, 1, 'G4'), (3, 1, 'E4')],
    7:  [(0, 1.5, 'F4'), (1.5, 0.5, 'A4'), (2, 0.5, 'C5'), (2.5, 0.5, 'E5'), (3, 1, 'D5')],
    8:  [(0, 2.5, 'B4'), (3, 0.5, 'G4'), (3.5, 0.5, 'A4')],
    9:  [(0, 1, 'C5'), (1, 0.5, 'A4'), (1.5, 0.5, 'C5'), (2, 1.5, 'F5'), (3.5, 0.5, 'E5')],
    10: [(0, 1, 'D5'), (1, 0.5, 'B4'), (1.5, 1.5, 'G4'), (3.5, 0.5, 'B4')],
    11: [(0, 0.5, 'C5'), (0.5, 0.5, 'A4'), (1, 1, 'F4'), (2, 0.5, 'E4'), (2.5, 0.5, 'F4'), (3, 1, 'A4')],
    12: [(0, 3, 'G4')],
    13: [(0.5, 0.5, 'A4'), (1, 0.5, 'C5'), (1.5, 0.5, 'E5'), (2, 2, 'G5')],
    14: [(0, 0.5, 'E5'), (0.5, 0.5, 'D5'), (1, 1, 'B4'), (2, 1.5, 'D5')],
    15: [(0, 0.5, 'C5'), (0.5, 1, 'A4'), (1.5, 0.5, 'F4'), (2, 1, 'G4'), (3, 1, 'A4')],
    16: [(0, 2, 'E4')],
    17: [(2.5, 0.5, 'A5'), (3, 1, 'G5')],
    18: [(0, 1, 'E5'), (1, 0.5, 'D5'), (1.5, 0.5, 'B4'), (2, 2, 'D5')],
    19: [(0.5, 0.5, 'F5'), (1, 0.5, 'E5'), (1.5, 0.5, 'D5'), (2, 0.5, 'C5'), (2.5, 1.5, 'A4')],
    20: [(0, 1, 'B4'), (1, 1, 'C5'), (2, 2, 'G4')],
    21: [(0, 0.5, 'A4'), (0.5, 0.5, 'G4'), (1, 0.5, 'A4'), (1.5, 0.5, 'C5'), (2, 1, 'E5'), (3, 0.5, 'F5'), (3.5, 0.5, 'E5')],
    22: [(0, 2, 'D5'), (2.5, 0.5, 'B4'), (3, 1, 'G4')],
    23: [(0, 1, 'A4'), (1, 0.5, 'C5'), (1.5, 0.5, 'D5'), (2, 1, 'C5'), (3, 0.5, 'A4'), (3.5, 0.5, 'F4')],
    24: [(0, 3, 'E4')],
    25: [(1, 0.5, 'C5'), (1.5, 0.5, 'A4'), (2, 2, 'E5')],
    26: [(1, 0.5, 'B4'), (1.5, 0.5, 'G4'), (2, 2, 'D5')],
    27: [(1, 0.5, 'A4'), (1.5, 0.5, 'F4'), (2, 2, 'C5')],
    28: [(1, 0.5, 'G4'), (1.5, 0.5, 'E4'), (2, 2, 'B4')],
    29: [(0, 1.5, 'A4'), (2, 0.5, 'G4'), (2.5, 1.5, 'E4')],
    30: [(0.5, 0.5, 'G4'), (1, 1, 'B4'), (2, 2, 'D5')],
    31: [(0, 2, 'C5'), (2, 2, 'A4')],
    32: [(0, 2, 'G4')],
}

# Bass lines per chord. A: root and fifth, with a leading note into F at the
# end of each Cmaj7 bar. B: walking quarters with chromatic approaches.
BASS_A = {
    'Fmaj7': [(0, 2, 'F2'), (2, 2, 'C3')],
    'Em7':   [(0, 2, 'E2'), (2, 2, 'B2')],
    'Dm7':   [(0, 2, 'D2'), (2, 2, 'A2')],
    'Cmaj7': [(0, 2, 'C2'), (2, 1, 'G2'), (3, 1, 'E2')],
}
BASS_B = {
    'Fmaj7': [(0, 1, 'F2'), (1, 1, 'A2'), (2, 1, 'C3'), (3, 1, 'F2')],
    'Em7':   [(0, 1, 'E2'), (1, 1, 'G2'), (2, 1, 'B2'), (3, 1, 'Eb2')],
    'Dm7':   [(0, 1, 'D2'), (1, 1, 'F2'), (2, 1, 'A2'), (3, 1, 'C#2')],
    'Cmaj7': [(0, 1, 'C2'), (1, 1, 'E2'), (2, 1, 'G2'), (3, 1, 'E2')],
}

# Comping rhythms: (beat, length). A alternates two bars; B is its own.
COMP_A = [[(0, 1.5), (2.5, 1.5)], [(0, 3.5)]]
COMP_B = [[(0, 0.75), (1.5, 0.5), (3, 1)], [(0.5, 1.5), (2.5, 1)]]

# Brush kit notes (GM drum map).
KICK, BRUSH, PEDAL_HAT, RIDE = 36, 38, 44, 51


def chord_of(bar):
    return CHORDS[(bar - 1) % 4]


def swung(beat):
    whole = int(beat)
    frac = beat - whole
    if abs(frac - 0.5) < 1e-9:
        frac = SWING
    return whole + frac


def tick(bar, beat):
    return int(round(((bar - 1) * 4 + swung(beat)) * TPB))


def build():
    rng = random.Random(1104)
    events = {ch: [] for ch in (0, 1, 2, 9)}

    def note(ch, bar, beat, length, pitch, vel):
        start = tick(bar, beat)
        end = tick(bar, beat + length) - 12
        vel = max(1, min(127, vel + rng.randint(-4, 4)))
        events[ch].append((start, 1, pitch, vel))
        events[ch].append((end, 0, pitch, 0))

    for bar in range(1, BARS + 1):
        b = 'A' if bar <= 16 else 'B'
        ch = chord_of(bar)
        # comping, channel 0
        voicing = VOICE_A[ch] if b == 'A' else VOICE_B[ch]
        rhythm = (COMP_A if b == 'A' else COMP_B)[(bar - 1) % 2]
        for beat, length in rhythm:
            for i, p in enumerate(voicing):
                note(0, bar, beat + i * 0.02, length, N[p], 52 if b == 'A' else 48)
        # the tune, channel 1
        for beat, length, p in TUNE.get(bar, []):
            note(1, bar, beat, length, N[p], 74)
        # bass, channel 2
        line = BASS_A[ch] if b == 'A' else BASS_B[ch]
        for beat, length, p in line:
            note(2, bar, beat, length, N[p], 82)
        # brushes, channel 9
        note(9, bar, 1, 0.5, PEDAL_HAT, 34)
        note(9, bar, 3, 0.5, PEDAL_HAT, 34)
        if bar > 4:
            note(9, bar, 0, 0.5, KICK, 40)
            note(9, bar, 1, 0.5, BRUSH, 38)
            note(9, bar, 3, 0.5, BRUSH, 42)
        if b == 'B':
            for beat in (0, 1, 1.5, 2, 3, 3.5):
                note(9, bar, beat, 0.4, RIDE, 36 if beat % 1 else 44)

    mid = mido.MidiFile(type=1, ticks_per_beat=TPB)
    meta = mido.MidiTrack()
    meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM), time=0))
    meta.append(mido.MetaMessage('time_signature', numerator=4, denominator=4, time=0))
    meta.append(mido.MetaMessage('end_of_track', time=(BARS + TAIL_BARS) * 4 * TPB))
    mid.tracks.append(meta)

    setup = {
        0: [('program', 4), (7, 92), (10, 50), (91, 46)],    # EP comping, left of centre
        1: [('program', 4), (7, 108), (10, 78), (91, 52)],   # EP tune, right of centre
        2: [('program', 32), (7, 112), (10, 64), (91, 24)],  # acoustic bass
        9: [('program', 40), (7, 84), (10, 64), (91, 36)],   # brush kit
    }
    for ch in (0, 1, 2, 9):
        tr = mido.MidiTrack()
        for kind, val in setup[ch]:
            if kind == 'program':
                tr.append(mido.Message('program_change', channel=ch, program=val, time=0))
            else:
                tr.append(mido.Message('control_change', channel=ch, control=kind, value=val, time=0))
        now = 0
        # note-offs before note-ons at the same tick
        for t, on, p, v in sorted(events[ch], key=lambda e: (e[0], e[1])):
            kind = 'note_on' if on else 'note_off'
            tr.append(mido.Message(kind, channel=ch, note=p, velocity=v, time=t - now))
            now = t
        tr.append(mido.MetaMessage('end_of_track', time=max(0, (BARS + TAIL_BARS) * 4 * TPB - now)))
        mid.tracks.append(tr)
    return mid


def note_list():
    names = {v: k for k, v in N.items()}
    lines = []
    for bar in range(1, BARS + 1):
        b = 'A' if bar <= 16 else 'B'
        ch = chord_of(bar)
        tune = ' '.join(p for _, _, p in TUNE.get(bar, [])) or '(rest)'
        voicing = ' '.join(VOICE_A[ch] if b == 'A' else VOICE_B[ch])
        bass = ' '.join(p for _, _, p in (BASS_A if b == 'A' else BASS_B)[ch])
        lines.append(f'bar {bar:2d} [{b}] {ch:6s} tune: {tune:32s} comp: {voicing:14s} bass: {bass}')
    return '\n'.join(lines)


if __name__ == '__main__':
    if '--notes' in sys.argv:
        print(note_list())
    else:
        build().save(OUT)
        print(f'wrote {OUT}')
