/**
 * The recorded tracks written for the game (src/audio/assets/): what the engine (audio/music.js) must know
 * to loop them without a seam and to change between them on a bar line. Data only.
 *
 * - `file`: the file's name in src/audio/assets/.
 * - `bpm`, `beatsPerBar`: a bar is 60 / bpm * beatsPerBar seconds, counted from `loopStart`.
 * - `loopStart`, `loopEnd`: seconds. From `loopEnd` it goes back to `loopStart`, a whole number of bars before;
 *   what comes before `loopStart` is heard once, as it begins. (`wayDown` and `setOut` don't loop: theirs are not used.)
 * - `gain`: its level beside the other tracks (1: as recorded).
 *
 * The numbers are placeholders until the recordings are in.
 */
export const TRACKS = Object.freeze({
  /** An ordinary fight. */
  fight: Object.freeze({ file: 'Steel on the Hill.mp3', bpm: 120, beatsPerBar: 4, loopStart: 0, loopEnd: 64, gain: 1 }),
  /** A keeper, a country's lord, an elite or a champion, and the Hound. */
  keeper: Object.freeze({ file: 'Keepers of the Seals.mp3', bpm: 120, beatsPerBar: 4, loopStart: 0, loopEnd: 64, gain: 1 }),
  /** The Stair-warden's three phases. */
  boss1: Object.freeze({ file: 'The Stair-warden I.mp3', bpm: 120, beatsPerBar: 4, loopStart: 0, loopEnd: 64, gain: 1 }),
  boss2: Object.freeze({ file: 'The Stair-warden II.mp3', bpm: 120, beatsPerBar: 4, loopStart: 0, loopEnd: 64, gain: 1 }),
  boss3: Object.freeze({ file: 'The Stair-warden III.mp3', bpm: 120, beatsPerBar: 4, loopStart: 0, loopEnd: 64, gain: 1 }),
  /** After the warden falls: once through. */
  wayDown: Object.freeze({ file: 'The Way Down.mp3', bpm: 80, beatsPerBar: 4, loopStart: 0, loopEnd: 60, gain: 1 }),
  /** Out on the map: one of the calm tracks, and the first a new world hears. */
  setOut: Object.freeze({ file: 'Set Out.mp3', bpm: 90, beatsPerBar: 4, loopStart: 0, loopEnd: 120, gain: 1 }),
});
