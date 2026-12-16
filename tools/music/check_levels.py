"""Check the actual post-trim music levels. Run from the root with node on PATH."""
import json
import subprocess
from pathlib import Path

from measure import load, short_term
from mix import integrated, true_peak

# Read exactly the playback gains the engine uses (including battle loop metadata).
script = """
import { recordings } from './src/audio/recordings.js';
const r = recordings(name => name);
console.log(JSON.stringify([...r.calm, ...r.high, ...Object.values(r.lands), r.fallback,
                            r.title, r.home, r.hound, ...Object.values(r.battle), r.wayDown]));
"""


def main():
    tracks = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script]))
    failed = []
    for track in tracks:
        name = track['url']
        x = load(Path('src/audio/assets') / (name + '.mp3')) * track['gain']
        level = integrated(x)
        peak = true_peak(x)
        loudest = short_term(x)[1].max()
        print(f'{name:27} {level:6.2f} LUFS   {peak:6.2f} dBTP   loudest 3 s {loudest:6.2f} LUFS', flush=True)
        if not (-17.3 <= level <= -16.7 and peak < -1.0):
            failed.append(name)
    if failed:
        raise SystemExit('Check mix and playback gains for ' + ', '.join(failed))


if __name__ == '__main__':
    main()
