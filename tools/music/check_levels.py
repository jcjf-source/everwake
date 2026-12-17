"""Measure the delivered collection at full music volume with Node and FFmpeg."""
import json
import os
import re
import subprocess
from pathlib import Path


def catalogue():
    script = """
    import { TRACKS, TRACK_LEVEL } from './src/audio/music.js';
    console.log(JSON.stringify(Object.values(TRACKS).map(({file, gain}) =>
      [file, gain * TRACK_LEVEL])));
    """
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script]))


def measure(path, gain):
    command = [
        os.environ.get('FFMPEG', 'ffmpeg'), '-hide_banner', '-nostats', '-i', str(path),
        '-af', f'volume={gain},ebur128=peak=true', '-f', 'null', '-',
    ]
    log = subprocess.run(command, check=True, capture_output=True).stderr.decode(errors='replace')
    integrated = float(re.findall(r'I:\s+([-\d.]+) LUFS', log)[-1])
    peak = float(re.findall(r'Peak:\s+([-\d.]+) dBFS', log)[-1])
    loudest = max(map(float, re.findall(r'\bS:\s*([-\d.]+)', log)))
    return integrated, peak, loudest


def main():
    failed = []
    for file, gain in catalogue():
        level, peak, loudest = measure(Path('src/audio/assets') / file, gain)
        print(f'{file:33} {level:6.1f} LUFS   {peak:6.1f} dBTP   loudest 3 s {loudest:6.1f} LUFS', flush=True)
        if not (-23.3 <= level <= -22.6 and peak < -6 and loudest < -18):
            failed.append(file)
    if failed:
        raise SystemExit('Check mix and playback gains for ' + ', '.join(failed))


if __name__ == '__main__':
    main()
