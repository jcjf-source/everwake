# The score

The game ships the MP3s in `src/audio/assets/`, the loop points in `src/audio/tracks.js` and
the playback catalogue in `src/audio/recordings.js`. These tools run offline. They render the
seven orchestral pieces and ten variations for the lands, the late Wake and the sanctuary.

| File | What it is |
| --- | --- |
| `pieces.py` | The music. Start here: the theme, the warden's motif, and the seven pieces |
| `lands.py` | Country, Wake and homecoming variations using the recorded title as a sound source |
| `score.py` | The orchestra, the ways to write for it, and how a piece is rendered and looped |
| `theory.py` | Note and chord text, and voice leading |
| `sampler.py` | Plays notes from the samples: loudness layers, round robins, sections, legato |
| `choir.py` | The choir, which is synthesised |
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

Python 3.12, in a virtual environment outside the repository. Samples and output also stay outside.

```
python -m venv <work>/venv
<work>/venv/Scripts/python -m pip install numpy scipy soundfile numba lameenc matplotlib pyloudnorm
<work>/venv/Scripts/python tools/music/fetch_samples.py <work>/samples
<work>/venv/Scripts/python tools/music/render.py <work>/samples <work>/out [setOut fight keeper boss1 boss2 boss3 wayDown] --publish
<work>/venv/Scripts/python tools/music/lands.py <work>/samples
<work>/venv/Scripts/python tools/music/check_levels.py
node tools/music/decoded.mjs
node tools/music/playback.mjs
```

The samples are about 1.7 GB. A piece takes one to three minutes. `render.py ... --check` reads only
the notes and takes a second. Rendering is repeatable: every accident of timing and tone comes from a
seed made of the piece, the instrument and the note.

## The lands and the Wake

Run the commands from the repository root. `lands.py` writes directly to `src/audio/assets/`
by default. Add `--out <work>/preview` to audition a rebuild without overwriting the shipped files.
To render just one piece, give its title after the sample directory, for example
`python tools/music/lands.py <work>/samples "Bells Below Water"`.

Each variation takes a sustained texture from the project's **Awakening of the Deep** recording
and repitches it with the bass. The new melodies, instrumental answers, bell partials and rhythms
change by country. The last eight bars release the tension before the stream repeats.

| Place or moment | Music |
| --- | --- |
| Greenwood | Under the Boughs |
| Emberwood | Cinders in the Crown |
| Drownmoor | Bells Below Water |
| Barrow Downs | The Unquiet Cairns |
| Ashen Waste | A Sky of Embers |
| Pale Reach | White Horizon |
| Gloamwood | Where Shadows Root |
| Surging | The Tide Ascends |
| Breaking | Riven Earth |
| Between expeditions | A Fire Kept |

The Hound's pursuit keeps **Deep Terror 1**, even during Breaking. **The Wrong Victory**
backs up either late Wake track if a file fails. The Menu can audition every recording.

## Levels

The target is −17 LUFS integrated. `lands.py` masters new pieces to that level before encoding.
`recordings.js` trims louder masters at playback and caps each recording's gain at unity.
The trims apply in the game and in the Menu, before the shared music bus and volume slider.
`check_levels.py` reads the actual gains via Node and checks each decoded recording within
0.3 LU of target with true peak below −1 dBTP. It also prints the loudest three seconds.
When replacing a master, measure it again and update its entry in `recordings.js`.

## Samples and licences

All samples are CC0 1.0 (public domain dedication): no credit is required, and this is given anyway.

- **VSCO 2 Community Edition**, Versilian Studios (Sam Gossner, Simon Dalzell; cut by Elan Hickler):
  https://github.com/sgossner/VSCO-2-CE at commit `440300901dfe9275fd84e0b7763af1f8443ae62e`.
  `LICENSE` there is the CC0 1.0 text. Strings, brass, woodwind, harp, organ, timpani, drums, cymbals, gong.
- **Versilian Community Sample Library**, Versilian Studios:
  https://github.com/sgossner/VCSL at commit `c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e`.
  `LICENSE` there is the CC0 1.0 text. Tubular bells, recorder, bowed vibraphone, frame drum, a deep bass drum.

The choir and low bass tone are synthesised here, and the hall is computed. The variations also
use the game's title recording as described above. LAME (through `lameenc`) runs during encoding.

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
