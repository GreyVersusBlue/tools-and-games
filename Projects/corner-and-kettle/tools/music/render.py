"""render.py: cafe-loop.mid -> audio/music/cafe-loop.mp3 (AU04, #1104).

    python3 -I tools/music/render.py [workdir]

Not a build step: the MP3 is committed and the game plays that. This is how
it was made, so it can be made again. Needs fluidsynth, the FluidR3_GM
soundfont, sox and ffmpeg (all on Huginn since 2026-12-19). Every .wav goes in
`workdir` (default ~/.cache/corner-and-kettle-music), never in the repo.

1. FluidSynth renders the MIDI (32 bars and two bars of tail) at 44.1 kHz.
   Run one render at a time on the machine: the soundfont is 148 MB in RAM.
2. The loop is exactly 32 bars long, rounded to the sample. What rings past
   bar 32 is added back onto the start, so the end runs into bar 1 the way it
   would if the band kept playing.
3. sox makes a light vinyl bed of the same length (hiss and sparse crackle)
   and mixes it under.
4. ffmpeg's ebur128 measures it; one gain brings it to -22 LUFS integrated.
   The true peak must stay at or below -1 dBTP.
5. The loop is turned to start on a zero crossing of both channels near its
   start, so the join from the last sample to the first is a step no bigger
   than the music's own steps.
6. libmp3lame, 128 kbps stereo, measured again and trimmed once if the
   encoder moved the level by more than 0.2 dB.

Writes the measured levels and the MP3's hash to audio/music/levels.json
(smoke-sound.mjs holds the file to them) and prints them.
"""
import array
import hashlib
import json
import os
import re
import subprocess
import sys
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(os.path.dirname(HERE))
MID = os.path.join(HERE, 'cafe-loop.mid')
MP3 = os.path.join(PROJECT, 'audio', 'music', 'cafe-loop.mp3')
SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
RATE = 44100
BPM = 76
BARS = 32
LOOP = round(BARS * 4 * 60 / BPM * RATE)
TARGET_LUFS = -22.0
MAX_TP = -1.0

work = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.cache/corner-and-kettle-music')
os.makedirs(work, exist_ok=True)
W = lambda name: os.path.join(work, name)


def run(*cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f'failed: {" ".join(cmd)}\n{r.stderr}')
    return r


def read(path):
    with wave.open(path, 'rb') as w:
        assert w.getsampwidth() == 2 and w.getframerate() == RATE, path
        ch = w.getnchannels()
        data = array.array('h', w.readframes(w.getnframes()))
    if ch == 1:
        st = array.array('h', [0]) * (len(data) * 2)
        st[0::2] = data
        st[1::2] = data
        data = st
    return data


def write(path, data):
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(data.tobytes())


def loudness(path):
    r = run('ffmpeg', '-nostats', '-hide_banner', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-')
    tail = r.stderr[r.stderr.rfind('Summary:'):]
    i = float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail).group(1))
    tp = float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail).group(1))
    return i, tp


def main():
    if subprocess.run(['pgrep', '-x', 'fluidsynth'], capture_output=True).returncode == 0:
        sys.exit('another fluidsynth is running; one render at a time on the machine')
    run('fluidsynth', '-ni', '-q', '-g', '1.0', '-F', W('render.wav'), '-r', str(RATE), SF2, MID)

    # 2. fold the tail back onto the start (stereo, interleaved)
    raw = read(W('render.wav'))
    total = len(raw) // 2
    assert total > LOOP, f'render is {total} frames, the loop needs {LOOP}'
    acc = array.array('i', raw[:LOOP * 2])
    tail = raw[LOOP * 2:]
    for k in range(min(len(tail), LOOP * 2)):
        acc[k] += tail[k]

    # 3. the vinyl bed: pink hiss, and crackle made by gating white noise so
    # only its rare peaks pass, band-limited so each one is a tick, not a pop.
    secs = f'{LOOP}s'
    run('sox', '-R', '-r', str(RATE), '-n', '-r', str(RATE), '-c', '1', '-b', '16', W('hiss.wav'),
        'synth', secs, 'pinknoise', 'highpass', '300', 'lowpass', '7000', 'gain', '-58')
    run('sox', '-R', '-r', str(RATE), '-n', '-r', str(RATE), '-c', '1', '-b', '16', W('crackle.wav'),
        'synth', secs, 'whitenoise',
        'compand', '0,0', '-90,-90,-0.01,-90,-0.002,-20,0,-10', '0', '-90', '0',
        'highpass', '1200', 'lowpass', '6000', 'gain', '-28')
    hiss = read(W('hiss.wav'))
    crackle = read(W('crackle.wav'))
    for k in range(LOOP * 2):
        acc[k] += hiss[k] + crackle[k]

    clip = lambda v: max(-32768, min(32767, v))
    mixed = array.array('h', (clip(v) for v in acc))
    write(W('mixed.wav'), mixed)

    # 4. loudness: measure, one gain, measure again
    i0, _ = loudness(W('mixed.wav'))
    gain_db = TARGET_LUFS - i0
    run('sox', W('mixed.wav'), W('level.wav'), 'gain', f'{gain_db:.3f}')
    level = read(W('level.wav'))

    # 5. start on a zero crossing of the left channel where the right is near
    # zero too, inside the first 50 ms
    best, best_cost = 0, None
    for f in range(1, int(RATE * 0.05)):
        l0, l1 = level[(f - 1) * 2], level[f * 2]
        if (l0 < 0) != (l1 < 0) or l1 == 0:
            cost = abs(l1) + abs(level[f * 2 + 1])
            if best_cost is None or cost < best_cost:
                best, best_cost = f, cost
    loop = level[best * 2:] + level[:best * 2]
    write(W('loop.wav'), loop)

    lufs, tp = loudness(W('loop.wav'))
    # the join, against the music's own sample-to-sample steps
    jump = max(abs(loop[0] - loop[-2]), abs(loop[1] - loop[-1]))
    steps = sorted(abs(loop[k + 2] - loop[k]) for k in range(0, len(loop) - 2, 2))
    p99 = steps[int(len(steps) * 0.99)]

    os.makedirs(os.path.dirname(MP3), exist_ok=True)
    # The encoder takes about half a dB off (its 16 kHz low-pass eats some of
    # the hiss), so the MP3 is measured and, if it moved, encoded once more
    # with the difference put back.
    trim = 0.0
    for _ in range(2):
        run('ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', W('loop.wav'),
            '-af', f'volume={trim:.2f}dB', '-c:a', 'libmp3lame', '-b:a', '128k', '-ac', '2', MP3)
        mp3_lufs, mp3_tp = loudness(MP3)
        if abs(mp3_lufs - TARGET_LUFS) <= 0.2:
            break
        trim += TARGET_LUFS - mp3_lufs

    out = {
        'frames': LOOP, 'seconds': LOOP / RATE, 'rotated_frames': best,
        'gain_db': round(gain_db, 2), 'mp3_trim_db': round(trim, 2),
        'wav_lufs': lufs, 'wav_true_peak_dbtp': tp,
        'mp3_lufs': mp3_lufs, 'mp3_true_peak_dbtp': mp3_tp,
        'join_step': jump, 'step_p99': p99,
    }
    if not (TARGET_LUFS - 1 <= mp3_lufs <= TARGET_LUFS + 1) or mp3_tp > MAX_TP:
        print(json.dumps(out))
        sys.exit('out of band')
    out['mp3_bytes'] = os.path.getsize(MP3)
    with open(MP3, 'rb') as f:
        out['mp3_sha256'] = hashlib.sha256(f.read()).hexdigest()
    with open(os.path.join(os.path.dirname(MP3), 'levels.json'), 'w') as f:
        json.dump({'cafe-loop.mp3': out}, f, indent=2)
        f.write('\n')
    print(json.dumps(out))


main()
