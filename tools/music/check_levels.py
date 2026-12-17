"""Check the actual post-trim music levels. Run from the root with node on PATH."""
import json
import subprocess
from itertools import combinations
from pathlib import Path

import numpy as np

from measure import load, short_term
from mix import integrated, true_peak
from sampler import SR

# Use the playback gains, bar lengths and crossfades from the running game.
script = """
import { recordings, FIGHT, PHASES, TRACK_LEVEL } from './src/audio/music.js';
const r = recordings(name => name);
const tracks = [...r.calm, ...r.high, ...Object.values(r.lands), r.fallback,
                r.title, r.home, r.hound, ...Object.values(r.battle), r.wayDown];
const phases = PHASES.map(name => r.battle[name]);
console.log(JSON.stringify({ tracks, phases, fades: FIGHT, bus: TRACK_LEVEL }));
"""


def phase_peaks(phases, audio, fades, bus):
    """Audition all downbeats, including a direct I to III when the second file is missing."""
    rise, fall = fades['phaseIn'], fades['phaseOut']
    time = np.arange(round(max(rise, fall) * SR)) / SR
    attack = np.minimum(1, time / rise)
    release = np.maximum(0, 1 - time / fall)
    for old, new in combinations(phases, 2):
        left, right = old['url'], new['url']
        bar = 60 * old['beatsPerBar'] / old['bpm']
        start = old['loopStart']
        bars = round((old['loopEnd'] - start) / bar)
        opening = audio[right][:, :time.size] * attack
        peaks = []
        for i in range(bars):
            at = round((start + i * bar) * SR)
            leaving = audio[left][:, at:at + time.size] * release
            peaks.append(true_peak(bus * (leaving + opening)))
        yield f'{left} → {right}', peaks


def main():
    config = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script]))
    phases = config['phases']
    audio = {}
    failed = []
    for track in config['tracks']:
        name = track['url']
        x = load(Path('src/audio/assets') / (name + '.mp3')) * track['gain']
        if track in phases:
            audio[name] = x
        level = integrated(x)
        peak = true_peak(x)
        loudest = short_term(x)[1].max()
        print(f'{name:27} {level:6.2f} LUFS   {peak:6.2f} dBTP   loudest 3 s {loudest:6.2f} LUFS', flush=True)
        if not (-17.3 <= level <= -16.7 and peak < -1.0):
            failed.append(name)
    for name, peaks in phase_peaks(phases, audio, config['fades'], config['bus']):
        print(f'{name}   {len(peaks)} joins   highest {max(peaks):.2f} dBTP at bar {np.argmax(peaks) + 1}')
        if not all(peak < -1.0 for peak in peaks):
            failed.append(name)
    if failed:
        raise SystemExit('Check mix and playback gains for ' + ', '.join(failed))


if __name__ == '__main__':
    main()
