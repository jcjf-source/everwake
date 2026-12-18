# The score

The game streams eleven full-length MP3s from `src/audio/assets/`. The measured
source loudness is in `src/audio/tracks.js`. Map assignments and combat entry
points are in `src/audio/recordings.js`. The [woodland recordings](../../src/audio/field/README.md)
are separate from the music catalogue.

## Checking the current collection

Run these commands from the repository root with Node 22+, Chrome, Python
and FFmpeg available. Set `FFMPEG` to an executable path if needed.

```
node --test tests/music.test.js tests/ambience.test.js
python tools/music/check_levels.py
node tools/music/decoded.mjs
node tools/music/playback.mjs
```

When replacing a song, measure its integrated loudness with FFmpeg's
`ebur128` filter and update `tracks.js`. The check applies the actual gain
and full music bus level, aiming for −23 LUFS with headroom for effects.
The title screen raises its theme by 4 dB and enters on the first swell.
The Chrome check measures its first second separately, then checks music
transitions, the forest on its own and thunder coinciding with combat hits.

## Earlier orchestral score

The renderers below describe the previous score. Use a separate output
directory to audition it. The legacy publish command overwrites the current
catalogue and the land renderer defaults to the game's music folder.

| File | What it is |
| --- | --- |
| `pieces.py` | Set Out, five battle loops and The Way Down |
| `lands.py` | Catalogue and renderer for the fifteen streams |
| `woodlands.py`, `highlands.py`, `wetlands.py` | The seven country scores |
| `wake.py`, `quiet.py` | The Wake, the quiet roads and the sanctuary |
| `score.py` | The orchestra, the ways to write for it, and how a piece is rendered and looped |
| `theory.py` | Note and chord text, and voice leading |
| `sampler.py` | Selects samples and loudness layers, retunes them and sustains long notes |
| `bow.py` | Solo cello, violin and string sections with slurs, bow changes and vibrato |
| `choir.py` | Synthesised singers with individual breaths, vowels and intonation |
| `horns.py` | Solo horn, horn quartet, lip slurs and reflections from behind the player |
| `lute.py` | Double courses of nylon and steel, the pick and the damping hand |
| `strike.py`, `resonance.py` | Low drone, tuned drums, grace strokes, wood and rattles |
| `mix.py` | Seats, hall, compressor, limiter, loudness |
| `encode.py` | MP3, with the header that makes loops exact |
| `check.py` | Ranges, harmony and clashes, from the notes alone |
| `test_score.py` | Offline tests of all 22 scores, phrasing, attacks and loop tails |
| `render.py` | Renders pieces, prints levels, publishes them to the game |
| `measure.py` | Measures finished files and draws their spectrograms |
| `check_levels.py` | Checks the current recordings with their in-game trims |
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
python -m unittest discover -s tools/music -p test_score.py -v
python tools/music/fetch_samples.py ../score/samples
python tools/music/render.py ../score/samples ../score/out
python tools/music/lands.py ../score/samples --out ../score/preview
```

The samples are about 1.7 GB. A piece takes one to three minutes. Add `--check` to either
render command to check notes without samples or writes. Omit `--publish` on `render.py`
to audition WAV and MP3 files in the output directory. Publication requires all seven
entries in its `tracks.json`. Each instrument and note has its own repeatable random seed.
The unit tests use the original title MP3 in the checkout and need no sample download.

## Following a line

The opening D–E–A of *Set Out* passes from one singer to the solo cello. The full choir
takes it up a tone higher near 1:56. The Warden has a narrower version, D–E♭–A♭.
In *The Stair-warden III*, listen from 0:40 as the A♭ rises to A and the E♭ to E.
*The Way Down* brings back the song of the road.

In `Piece.line`, consecutive single notes in a slur give the player both the incoming and
outgoing intervals. A rest, repeated note or detached stroke breaks the slur. Write a
separate line for a second voice. On `choir`, use `art='solo'` for one prominent singer,
`'hum'` for a closed vowel or the default `'sus'` for an open section. For a drum pattern
use `war` for a single stroke, `flam` for a group of sticks leading into the beat, and
`wood` or `rattle` for lighter strokes. Leave space before a flam for its pickups.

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

## Samples and licences for the earlier orchestral score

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
layers sampled drums, a tuned low resonance and brief unpitched stick attacks. The lute
combines the guitar recordings with the bright attack of a pick. The renderer isolates
individual pick and stick sounds from the game's *Awakening of the Deep* and leaves
that file untouched.
LAME (through `lameenc`) runs during encoding.

## Loops

A loop's file is the whole piece, then its first bars again. `loopStart` is the end of those first bars
and `loopEnd` the end of the second hearing of them. The file opens clean, the ring of the
piece's end is brought in over the first bars, and the second hearing carries it in full: so the sound
at `loopStart` and at `loopEnd` is the same, tails and all. Play from 0, and at `loopEnd` go on from
`loopStart`. Looping the whole file instead would repeat those bars and break the tail.

The five loops are kept under 100 seconds, as the game holds them decoded in memory (about 21 MB a
minute at 44.1 kHz stereo). The three Warden loops have 28 bars of equal duration even
when the beat doubles. The loop points are rounded to 44.1 kHz samples. When counting
back to bar zero, `music.js` allows one sample for this rounding.

The MP3s carry an `Info` frame that states the encoder's delay and padding, so browsers give back
exactly the samples rendered and no offset has to be added to the loop points.

## Listening checks

`decoded.mjs` verifies browser decoding and the five battle loops. `playback.mjs` runs for
about two minutes in muted Chrome at full music volume. It checks the selected tracks, rejects
silent or unusually loud passages, and measures both channels for peaks above −1 dBFS.
The checks cover a fresh fight, a resumed fight, both Warden changes and the fall.
Listen in the game as well to judge the balance with the weather and sound effects.
