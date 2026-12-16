/**
 * The recorded tracks written for the game (src/audio/assets/): what the engine (audio/music.js) must know
 * to loop them without a seam and to change between them on a bar line. Data only.
 *
 * - `file`: the file's name in src/audio/assets/.
 * - `bpm`, `beatsPerBar`: a bar is 60 / bpm * beatsPerBar seconds, counted from `loopStart`.
 * - `loopStart`, `loopEnd`: seconds. From `loopEnd` it goes back to `loopStart`, a whole number of bars before;
 *   what comes before `loopStart` is heard once, as it begins. (`wayDown` and `setOut` don't loop: theirs are the
 *   file's start and end.)
 * - `gain`: its level beside the other tracks (1: as recorded).
 *
 * Written by `tools/music/render.py --publish`, which makes the recordings too: change them there.
 */
export const TRACKS = Object.freeze({
  /** An ordinary fight. */
  fight: Object.freeze({ file: 'Steel on the Hill.mp3', bpm: 140, beatsPerBar: 4, loopStart: 3.4285714, loopEnd: 99.4285714, gain: 1 }),
  /** A keeper, a country's lord, an elite or a champion, and the Hound. */
  keeper: Object.freeze({ file: 'Keepers of the Seals.mp3', bpm: 76, beatsPerBar: 4, loopStart: 6.3157823, loopEnd: 94.7368254, gain: 1 }),
  /** The Stair-warden's three phases: one bar's length, one key. */
  boss1: Object.freeze({ file: 'The Stair-warden I.mp3', bpm: 72, beatsPerBar: 4, loopStart: 3.3333333, loopEnd: 96.6666667, gain: 1 }),
  /** The three seals. */
  boss2: Object.freeze({ file: 'The Stair-warden II.mp3', bpm: 72, beatsPerBar: 4, loopStart: 3.3333333, loopEnd: 96.6666667, gain: 1 }),
  /** The last watch. */
  boss3: Object.freeze({ file: 'The Stair-warden III.mp3', bpm: 144, beatsPerBar: 8, loopStart: 3.3333333, loopEnd: 96.6666667, gain: 1 }),
  /** After the warden falls: once through. */
  wayDown: Object.freeze({ file: 'The Way Down.mp3', bpm: 60, beatsPerBar: 4, loopStart: 0, loopEnd: 65.7985261, gain: 1 }),
  /** Out on the map: one of the calm tracks, and the first a new world hears. */
  setOut: Object.freeze({ file: 'Set Out.mp3', bpm: 92, beatsPerBar: 4, loopStart: 0, loopEnd: 179.974989, gain: 1 }),
});
