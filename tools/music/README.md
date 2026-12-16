# The score

The game ships the MP3s in `src/audio/assets/`, the loop points in `src/audio/tracks.js` and
the playback catalogue in `src/audio/recordings.js`. These tools run offline. They render the
seven pieces with timing metadata and fifteen streams. The two original recordings,
*Awakening of the Deep* and *Deep Terror 1*, are outside both render lists.

| File | What it is |
| --- | --- |
| `pieces.py` | Set Out, five battle loops and The Way Down |
| `lands.py` | Catalogue and renderer for the fifteen streams |
| `woodlands.py`, `highlands.py`, `wetlands.py` | The seven country scores |
| `wake.py`, `quiet.py` | The Wake, the quiet roads and the sanctuary |
| `score.py` | The orchestra, the ways to write for it, and how a piece is rendered and looped |
| `theory.py` | Note and chord text, and voice leading |
| `sampler.py` | Plays notes from the samples: loudness layers, round robins, sections, legato |
| `choir.py` | The choir, which is synthesised |
| `resonance.py` | The low drone and layered drum strokes |
| `mix.py` | Seats, hall, compressor, limiter, loudness |
| `encode.py` | MP3, with the header that makes loops exact |
| `check.py` | Ranges, harmony and clashes, from the notes alone |
| `render.py` | Renders pieces, prints levels, publishes them to the game |
| `measure.py` | Measures finished files and draws their spectrograms |
| `check_levels.py` | Checks the decoded MP3s with their in-game trims applied |
| `decoded.mjs` | Decodes the game's files in Chrome and checks the loop points |
| `playback.mjs` | Measures real-time stereo output through changes of land, Wake, hunt, battle and menu |
| `fetch_samples.py` | Downloads the samples |

## Rendering

Run from the repository root with Python 3.12, Node 22+ and a recent libsndfile with MP3
support. Keep the environment, samples and working files outside the repository.
On Windows activate the environment with `..\score\venv\Scripts\Activate.ps1` in PowerShell.

```
python -m venv ../score/venv
source ../score/venv/bin/activate
python -m pip install numpy scipy soundfile numba lameenc matplotlib
python tools/music/fetch_samples.py ../score/samples
python tools/music/render.py ../score/samples ../score/out --publish
python tools/music/lands.py ../score/samples
python tools/music/check_levels.py
node tools/music/decoded.mjs
node tools/music/playback.mjs
```

The samples are about 1.7 GB. A piece takes one to three minutes. Add `--check` to either
render command to check notes without samples or writes. Omit `--publish` on `render.py`
to audition WAV and MP3 files in the output directory. Publication requires all seven
entries in its `tracks.json`. Each instrument and note has its own repeatable random seed.

## The lands and the Wake

`lands.py` writes MP3s directly to `src/audio/assets/`
by default. Add `--out ../score/preview` to audition a rebuild without overwriting the shipped files.
To render just one piece, give its title after the sample directory, for example
`python tools/music/lands.py ../score/samples "Bells Below Water" --out ../score/preview`.

The solo cello carries the main line. A nylon or steel string rings until the next pluck
on that string. The French horns answer across the hall, with a wordless choir beyond.
The countries each have their own pulse and melody. The five Wake pieces share a falling
phrase that comes apart as the danger rises. The bass drone keeps its lowest partial
in the centre and spreads the upper harmonics so it carries on small speakers.

| Place or moment | Music |
| --- | --- |
| Greenwood | Under the Boughs |
| Emberwood | Cinders in the Crown |
| Drownmoor | Bells Below Water |
| Barrow Downs | The Unquiet Cairns |
| Ashen Waste | A Sky of Embers |
| Pale Reach | White Horizon |
| Gloamwood | Where Shadows Root |
| Quiet | Abandoned Camps, The Unresolved Fifth |
| Stirring | The World Stirs |
| Restless | The World Stirs More |
| Surging | The Tide Ascends |
| Breaking | Riven Earth |
| Reserve for either late Wake band | The Wrong Victory |
| Between expeditions | A Fire Kept |

The Hound's pursuit keeps **Deep Terror 1**, even during Breaking. Menu → Music
can audition all 24 recordings.

## Levels

The target is −17 LUFS integrated. Both renderers master to that level before encoding.
`recordings.js` trims the title and pursuit at playback. All other recordings play at unity.
The trims apply in the game and in the Menu, before the shared music bus and volume slider.
`check_levels.py` reads the actual gains via Node and checks each decoded recording within
0.3 LU of target with true peak below −1 dBTP. It also prints the loudest three seconds.
When replacing a master, measure it again and update its entry in `recordings.js`.

## Samples and licences

- **tonejs-instruments**, Nicholaus P. Brosowsky, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
  https://github.com/nbrosowsky/tonejs-instruments at commit `622c2f1c32c8cfce4158ddc3eb26e518ddef37e5`.
  Cello, acoustic guitar and nylon guitar samples were retuned, edited, layered and mixed.
  `encode.py` includes the attribution, source, licence and changes in each MP3's ID3 comment.

- **VSCO 2 Community Edition**, Versilian Studios (Sam Gossner, Simon Dalzell; cut by Elan Hickler):
  https://github.com/sgossner/VSCO-2-CE at commit `440300901dfe9275fd84e0b7763af1f8443ae62e`.
  `LICENSE` there is the CC0 1.0 text. Strings, brass, woodwind, harp, organ, timpani, drums, cymbals, gong.
- **Versilian Community Sample Library**, Versilian Studios:
  https://github.com/sgossner/VCSL at commit `c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e`.
  `LICENSE` there is the CC0 1.0 text. Tubular bells, recorder, bowed vibraphone, frame drum, a deep bass drum.

The choir and low bass tone are synthesised here, and the hall is computed. The taiko sound
layers sampled drums, a tuned low resonance and brief unpitched stick attacks isolated
from the game's *Awakening of the Deep*. The renderer only reads that file.
LAME (through `lameenc`) runs during encoding.

## Loops

A loop's file is the whole piece, then its first bars again. `loopStart` is the end of those first bars
and `loopEnd` the end of the second hearing of them. The file opens clean, the ring of the
piece's end is brought in over the first bars, and the second hearing carries it in full: so the sound
at `loopStart` and at `loopEnd` is the same, tails and all. Play from 0, and at `loopEnd` go on from
`loopStart`. Looping the whole file instead would repeat those bars and break the tail.

The five loops are kept under 100 seconds, as the game holds them decoded in memory (about 23 MB a
minute). Some are written longer than they are played: `keep` at the end of each says which bars are used.

The MP3s carry an `Info` frame that states the encoder's delay and padding, so browsers give back
exactly the samples rendered and no offset has to be added to the loop points.

## Listening checks

`decoded.mjs` verifies browser decoding and the five battle loops. `playback.mjs` runs for
about a minute in muted Chrome at full music volume. It checks the selected tracks, rejects
silent or unusually loud passages, and measures both channels for peaks above −1 dBFS.
Listen in the game as well to judge the balance with the weather and sound effects.
