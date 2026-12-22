"""render.py: jig.mid -> assets/audio/jig.mp3 (AU13).

    python3 -I tools/music/render.py [workdir]

Not a build step: the MP3s are committed and the game plays those. This is
how they were made, so they can be made again. Needs fluidsynth, the
FluidR3_GM soundfont, sox and ffmpeg (all on Huginn since 2026-12-19). Every
.wav goes in `workdir` (default ~/.cache/faire-weekend-music), never in the
repo. Copied from Knight's Journey's tools/music/render.py (not imported:
#17), for one piece in 12/8: 32 bars of four dotted-quarter beats at 120.

For each piece:
1. FluidSynth renders the MIDI (32 bars and two bars of tail) at 44.1 kHz.
   One render at a time on the machine: the soundfont is 148 MB in RAM.
2. The loop is exactly 32 bars (64 s) long, rounded to the sample. What rings
   past bar 32 is added back onto the start, so the end runs into bar 1 the way it
   would if the players kept going.
3. ffmpeg's ebur128 measures it; one gain brings it to -22 LUFS integrated.
   The true peak must stay at or below -1 dBTP.
4. The loop is turned to start on a zero crossing of the left channel where
   the right is nearest zero too, inside the first 50 ms. `sox stat` reads the
   first and last 10 ms.
5. libmp3lame, 128 kbps stereo, measured again and re-encoded once with the
   difference put back if the encoder moved the level by more than 0.2 dB.
   No OGG: the game ships none (audio wishlist rule 4).

Writes assets/audio/levels.json (tests/audio.mjs holds the file to it).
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
OUT = os.path.join(PROJECT, 'assets', 'audio')
SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
RATE = 44100
BARS = 32
BEATS = 4          # dotted-quarter beats in a 12/8 bar
PIECES = {'jig': 120}
TARGET_LUFS = -22.0
MAX_TP = -1.0

work = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.cache/faire-weekend-music')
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


def piece(name, bpm):
    loop_frames = round(BARS * BEATS * 60 / bpm * RATE)
    mid = os.path.join(HERE, f'{name}.mid')
    mp3 = os.path.join(OUT, f'{name}.mp3')
    if subprocess.run(['pgrep', '-x', 'fluidsynth'], capture_output=True).returncode == 0:
        sys.exit('another fluidsynth is running; one render at a time on the machine')
    run('fluidsynth', '-ni', '-q', '-g', '1.0', '-F', W(f'{name}-render.wav'), '-r', str(RATE), SF2, mid)

    raw = read(W(f'{name}-render.wav'))
    total = len(raw) // 2
    assert total > loop_frames, f'render is {total} frames, the loop needs {loop_frames}'
    acc = array.array('i', raw[:loop_frames * 2])
    tail = raw[loop_frames * 2:]
    for k in range(min(len(tail), loop_frames * 2)):
        acc[k] += tail[k]
    clip = lambda v: max(-32768, min(32767, v))
    write(W(f'{name}-mixed.wav'), array.array('h', (clip(v) for v in acc)))

    i0, _ = loudness(W(f'{name}-mixed.wav'))
    gain_db = TARGET_LUFS - i0
    run('sox', W(f'{name}-mixed.wav'), W(f'{name}-level.wav'), 'gain', f'{gain_db:.3f}')
    level = read(W(f'{name}-level.wav'))

    # the start: a zero crossing of the left channel in the first 50 ms where
    # both channels move least from sample to sample (a gentle slope), and
    # the right channel is near zero too
    best, best_cost = 0, None
    for f in range(1, int(RATE * 0.05)):
        l0, l1 = level[(f - 1) * 2], level[f * 2]
        if (l0 < 0) != (l1 < 0) or l1 == 0:
            slope = max(abs(l1 - l0), abs(level[f * 2 + 1] - level[(f - 1) * 2 + 1]))
            cost = slope + abs(l1) + abs(level[f * 2 + 1])
            if best_cost is None or cost < best_cost:
                best, best_cost = f, cost
    loop = level[best * 2:] + level[:best * 2]
    write(W(f'{name}-loop.wav'), loop)

    lufs, tp = loudness(W(f'{name}-loop.wav'))

    ends = {}
    for tag, trim in (('first10ms', ['trim', '0', '0.01']), ('last10ms', ['trim', f'{(loop_frames - 441) / RATE:.6f}'])):
        r = run('sox', W(f'{name}-loop.wav'), '-n', *trim, 'stat')
        ends[tag] = float(re.search(r'RMS\s+amplitude:\s+([\d.]+)', r.stderr).group(1))

    os.makedirs(OUT, exist_ok=True)
    trim = 0.0
    for _ in range(2):
        run('ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', W(f'{name}-loop.wav'),
            '-af', f'volume={trim:.2f}dB', '-c:a', 'libmp3lame', '-b:a', '128k', '-ac', '2', mp3)
        mp3_lufs, mp3_tp = loudness(mp3)
        if abs(mp3_lufs - TARGET_LUFS) <= 0.2:
            break
        trim += TARGET_LUFS - mp3_lufs

    # the join, measured on the MP3 as a player decodes it (ffmpeg honours
    # the encoder's gapless header, as Chromium does): the step from the last
    # sample to the first, against the music's own 99th-percentile step,
    # each the larger of the two channels
    run('ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', mp3, '-c:a', 'pcm_s16le', W(f'{name}-decoded.wav'))
    dec = read(W(f'{name}-decoded.wav'))
    jump = max(abs(dec[0] - dec[-2]), abs(dec[1] - dec[-1]))
    steps = sorted(max(abs(dec[k + 2] - dec[k]), abs(dec[k + 3] - dec[k + 1])) for k in range(0, len(dec) - 3, 2))
    p99 = steps[int(len(steps) * 0.99)]
    decoded_frames = len(dec) // 2

    out = {
        'bpm': bpm, 'bars': BARS, 'frames': loop_frames, 'seconds': loop_frames / RATE,
        'rotated_frames': best, 'gain_db': round(gain_db, 2), 'mp3_trim_db': round(trim, 2),
        'wav_lufs': lufs, 'wav_true_peak_dbtp': tp,
        'mp3_lufs': mp3_lufs, 'mp3_true_peak_dbtp': mp3_tp,
        'join_measured_on': 'decoded mp3, max of both channels',
        'decoded_frames': decoded_frames, 'join_step': jump, 'step_p99': p99, 'sox_rms_ends': ends,
    }
    if not (TARGET_LUFS - 1 <= mp3_lufs <= TARGET_LUFS + 1) or mp3_tp > MAX_TP:
        print(json.dumps(out))
        sys.exit(f'{name}: out of band')
    out['mp3_bytes'] = os.path.getsize(mp3)
    with open(mp3, 'rb') as f:
        out['mp3_sha256'] = hashlib.sha256(f.read()).hexdigest()
    print(name, json.dumps(out))
    return out


def main():
    levels = {f'{name}.mp3': piece(name, bpm) for name, bpm in PIECES.items()}
    with open(os.path.join(OUT, 'levels.json'), 'w') as f:
        json.dump(levels, f, indent=2)
        f.write('\n')


main()
