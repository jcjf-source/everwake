"""Render the map and sanctuary streams. Use --out for an audition outside the game."""
import argparse
from pathlib import Path

import highlands
import quiet
import render
import wake
import wetlands
import woodlands

# The title and the pursuit are original recordings. Neither is a render target.
STREAMS = {
    'Under the Boughs': woodlands.greenwood,
    'Cinders in the Crown': woodlands.emberwood,
    'Bells Below Water': wetlands.drownmoor,
    'The Unquiet Cairns': highlands.barrowdowns,
    'A Sky of Embers': highlands.ashlands,
    'White Horizon': highlands.palereach,
    'Where Shadows Root': wetlands.gloamwood,
    'A Fire Kept': quiet.sanctuary,
    'Abandoned Camps': quiet.camps,
    'The Unresolved Fifth': quiet.fifth,
    'The World Stirs': wake.stirring,
    'The World Stirs More': wake.restless,
    'The Tide Ascends': wake.surging,
    'Riven Earth': wake.breaking,
    'The Wrong Victory': wake.victory,
}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('samples', help='Directory from fetch_samples.py')
    parser.add_argument('names', nargs='*', help='Titles to render (default all)')
    parser.add_argument('--out', default=str(Path(__file__).resolve().parents[2] / 'src/audio/assets'))
    parser.add_argument('--check', action='store_true', help='Check the score without writing any audio')
    args = parser.parse_args()
    unknown = set(args.names).difference(STREAMS)
    if unknown:
        parser.error('Unknown titles: ' + ', '.join(sorted(unknown)))
    flags = ['--check'] if args.check else []
    render.main([args.samples, args.out, *args.names, *flags], streams=STREAMS)
