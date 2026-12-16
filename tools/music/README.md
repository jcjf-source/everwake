# The score

Seven pieces written for the game, as code, and the sampler that plays them. Everything here runs
offline at build time: the game only gets the MP3s (`src/audio/assets/`) and their loop points
(`src/audio/tracks.js`). Nothing here is loaded by the game or is a dependency of it.

| File | What it is |
| --- | --- |
| `pieces.py` | The music. Start here: the theme, the warden's motif, and the seven pieces |
| `score.py` | The orchestra, the ways to write for it, and how a piece is rendered and looped |
| `theory.py` | Note and chord text, and voice leading |
| `sampler.py` | Plays notes from the samples: loudness layers, round robins, sections, legato |
| `choir.py` | The choir, which is synthesised |
| `mix.py` | Seats, hall, compressor, limiter, loudness |
| `encode.py` | MP3, with the header that makes loops exact |
| `check.py` | Ranges, harmony and clashes, from the notes alone |
| `render.py` | Renders pieces, prints levels, publishes them to the game |
| `measure.py` | Measures finished files and draws their spectrograms |
| `decoded.mjs` | Decodes the game's files in Chrome and checks the loop points |
| `fetch_samples.py` | Downloads the samples |

## Rendering

Python 3.12, in a virtual environment outside the repository. Samples and output also stay outside.

```
python -m venv <work>/venv
<work>/venv/Scripts/python -m pip install numpy scipy soundfile numba lameenc matplotlib
<work>/venv/Scripts/python tools/music/fetch_samples.py <work>/samples
<work>/venv/Scripts/python tools/music/render.py <work>/samples <work>/out [setOut fight keeper boss1 boss2 boss3 wayDown] --publish
node tools/music/decoded.mjs
```

The samples are about 1.7 GB. A piece takes one to three minutes. `render.py ... --check` reads only
the notes and takes a second. Rendering is repeatable: every accident of timing and tone comes from a
seed made of the piece, the instrument and the note.

## Samples and licences

All samples are CC0 1.0 (public domain dedication): no credit is required, and this is given anyway.

- **VSCO 2 Community Edition**, Versilian Studios (Sam Gossner, Simon Dalzell; cut by Elan Hickler):
  https://github.com/sgossner/VSCO-2-CE at commit `440300901dfe9275fd84e0b7763af1f8443ae62e`.
  `LICENSE` there is the CC0 1.0 text. Strings, brass, woodwind, harp, organ, timpani, drums, cymbals, gong.
- **Versilian Community Sample Library**, Versilian Studios:
  https://github.com/sgossner/VCSL at commit `c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e`.
  `LICENSE` there is the CC0 1.0 text. Tubular bells, recorder, bowed vibraphone, frame drum, a deep bass drum.

The choir and the low tone under the basses are synthesised here, and the hall is computed. The music
itself is original. The encoder is LAME (through `lameenc`), used as a tool and not shipped.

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

## What has and has not been checked

The pieces were written and balanced by measurement (loudness, peaks, spectrum, levels by instrument,
ranges, clashes, loop seams), not by ear. Listen before changing anything because of a number.
