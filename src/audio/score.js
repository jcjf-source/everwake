/**
 * The music's score (pure, no audio): which mood the game is in, and what
 * each bar of music plays in that mood. Everwake's music is its own,
 * composed here by rule and seed rather than shipped as files; the engine
 * that plays it is src/audio/music.js.
 *
 * **Moods** (`moodOf`): `sanctuary` between expeditions and on the ward's
 * ground (warm, slow, major); `wild` on an expedition, its `intensity`
 * rising with the Wake's band (Quiet 0 to Breaking 1: the key darkens from
 * Dorian to Aeolian to Phrygian, the tempo and density rise, a low pulse
 * comes in from Surging); `battle` while a battle is under way (faster,
 * harmonic minor, a steady pulse).
 *
 * **A bar** (`barPlan`): 4 beats at the mood's tempo, a chord from the
 * mood's progression (one chord per bar, 8 bars round), its bass, a melody
 * and the pulse. Melodies come in 4-bar phrases: the first two bars state
 * a motif drawn by seed, the third varies it, the fourth answers and
 * resolves to the chord, so the line sounds composed rather than random.
 * Everything is seeded (core/rng.js), so the same seed, mood and bar
 * always play the same notes.
 */
import { hashInts, toUnit } from '../core/rng.js';

/** Root of the key: D3 (MIDI 50). */
export const ROOT = 50;
export const BEATS = 4;

/** Scales as semitone steps from the root. */
export const SCALES = Object.freeze({
  major: Object.freeze([0, 2, 4, 7, 9]), // pentatonic: no clashes in the sanctuary
  dorian: Object.freeze([0, 2, 3, 5, 7, 9, 10]),
  aeolian: Object.freeze([0, 2, 3, 5, 7, 8, 10]),
  phrygian: Object.freeze([0, 1, 3, 5, 7, 8, 10]),
  harmonic: Object.freeze([0, 2, 3, 5, 7, 8, 11]),
});

/** Chord roots, as semitones from the key's root, one per bar, and each chord's shape. */
const PROGRESSIONS = Object.freeze({
  sanctuary: [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'sus'], [0, 'maj'], [4, 'min'], [5, 'maj'], [7, 'sus']],
  wild: [[0, 'min'], [0, 'min'], [10, 'maj'], [5, 'min'], [3, 'maj'], [10, 'maj'], [7, 'min'], [7, 'sus']],
  dark: [[0, 'min'], [1, 'maj'], [0, 'min'], [8, 'maj'], [5, 'min'], [1, 'maj'], [7, 'sus'], [0, 'min']],
  battle: [[0, 'min'], [8, 'maj'], [5, 'min'], [7, 'maj'], [0, 'min'], [3, 'maj'], [8, 'maj'], [7, 'maj']],
});
const SHAPES = Object.freeze({ maj: [0, 4, 7], min: [0, 3, 7], sus: [0, 5, 7] });

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * The mood for the game's state: `{ id, intensity }`.
 * @param {{ status: string, band: number, battle: boolean, ward: boolean }} s
 *   `band` the Wake's band index (0 Quiet … 4 Breaking), `ward` standing on sanctuary ground.
 */
export function moodOf({ status, band = 0, battle = false, ward = false }) {
  if (battle) return { id: 'battle', intensity: clamp01(0.5 + band / 8) };
  if (status !== 'active' || (ward && band === 0)) return { id: 'sanctuary', intensity: 0 };
  return { id: 'wild', intensity: clamp01(band / 4) };
}

/** The scale for a mood. */
export function scaleOf(mood) {
  if (mood.id === 'sanctuary') return SCALES.major;
  if (mood.id === 'battle') return SCALES.harmonic;
  if (mood.intensity >= 1) return SCALES.phrygian;
  return mood.intensity >= 0.5 ? SCALES.aeolian : SCALES.dorian;
}

/** Beats per minute for a mood. */
export function tempoOf(mood) {
  if (mood.id === 'sanctuary') return 58;
  if (mood.id === 'battle') return 92 + Math.round(mood.intensity * 12);
  return 64 + Math.round(mood.intensity * 16);
}

/** Seconds in one bar. */
export const barSeconds = (mood) => (BEATS * 60) / tempoOf(mood);

const progressionOf = (mood) => (mood.id === 'wild' && mood.intensity >= 0.75 ? PROGRESSIONS.dark : PROGRESSIONS[mood.id]);

/** The melody's highest note: A5 (MIDI 81). Above it the bells turn shrill. */
export const MELODY_TOP = ROOT + 31;

/** Melody notes available: the scale from the key's root an octave up, as far as MELODY_TOP. */
function melodyPitches(scale) {
  const out = [];
  for (const o of [12, 24]) for (const s of scale) if (ROOT + o + s <= MELODY_TOP) out.push(ROOT + o + s);
  return out;
}

/** The nearest index in `pitches` to `midi`. */
const nearest = (pitches, midi) => pitches.reduce((best, p, i) => (Math.abs(p - midi) < Math.abs(pitches[best] - midi) ? i : best), 0);

/**
 * A 2-bar motif for phrase `phrase` of a mood: `[{ beat, step, dur }]`,
 * beats 0–7, `step` a move along the scale from the phrase's start.
 */
function motif(seed, mood, phrase) {
  const u = (n) => toUnit(hashInts(seed, phrase, n, mood.id.length));
  const density = mood.id === 'sanctuary' ? 0.35 : mood.id === 'battle' ? 0.75 : 0.3 + mood.intensity * 0.35;
  const notes = [];
  let step = 0;
  for (let beat = 0; beat < 8; beat += 0.5) {
    const strong = beat % 2 === 0;
    const chance = strong ? density + 0.25 : density * (beat % 1 === 0 ? 0.6 : 0.3);
    if (u(beat * 4) >= chance) continue;
    // Mostly steps, now and then a leap; leaps fall back by step.
    const r = u(beat * 4 + 1);
    const move = r < 0.42 ? 1 : r < 0.84 ? -1 : r < 0.92 ? 3 : -2;
    step = Math.max(-4, Math.min(6, step + move));
    notes.push({ beat, step, dur: 0.5 });
  }
  // Each note lasts until the next (at most 2 beats): a held, singing line.
  for (let i = 0; i < notes.length; i++) {
    const next = notes[i + 1]?.beat ?? 8;
    notes[i].dur = Math.min(2, next - notes[i].beat);
  }
  return notes;
}

/**
 * What bar `bar` plays in `mood`, by `seed`:
 * `{ seconds, chord: [midi], bass: midi, melody: [{ beat, midi, dur, vel }], pulse: [{ beat, vel }], hats: [beat] }`.
 */
export function barPlan(mood, bar, seed = 0) {
  const scale = scaleOf(mood);
  const prog = progressionOf(mood);
  const [rootStep, shape] = prog[((bar % prog.length) + prog.length) % prog.length];
  const chordRoot = ROOT + rootStep;
  const chord = SHAPES[shape].map((s) => chordRoot + 12 + s);
  const bass = chordRoot - 12;

  // Melody: 4-bar phrases (motif, motif again, varied, answer).
  const pitches = melodyPitches(scale);
  const phrase = Math.floor(bar / 4);
  const inPhrase = ((bar % 4) + 4) % 4;
  const m = motif(seed >>> 0, mood, phrase);
  const start = nearest(pitches, chord[mood.id === 'sanctuary' ? 2 : 0] + 12);
  const melody = [];
  for (const n of m) {
    const half = inPhrase % 2 === 0 ? n.beat < 4 : n.beat >= 4;
    if (!half) continue;
    let step = n.step;
    if (inPhrase === 2) step += 2; // the variation: the same shape, higher
    let i = Math.max(0, Math.min(pitches.length - 1, start + step));
    const beat = n.beat % 4;
    const vel = (beat % 1 === 0 ? 0.8 : 0.6) * (mood.id === 'battle' ? 0.9 : 1);
    melody.push({ beat, midi: pitches[i], dur: Math.min(n.dur, 4 - beat), vel });
  }
  // The answer always lands on a chord tone, held to the end of the bar (or, if it fell silent, on the chord's root).
  if (inPhrase === 3) {
    const last = melody.at(-1);
    if (!last) melody.push({ beat: 0, midi: chord[0] + 12, dur: 3, vel: 0.7 });
    else {
      const tones = chord.flatMap((c) => [c, c + 12, c + 24]).filter((c) => c <= MELODY_TOP);
      last.midi = tones.reduce((a, b) => (Math.abs(b - last.midi) < Math.abs(a - last.midi) ? b : a));
      last.dur = Math.max(last.dur, Math.min(2, BEATS - last.beat));
    }
  }

  // The pulse: a heartbeat from Surging, steady drums in a battle.
  const pulse = [];
  const hats = [];
  if (mood.id === 'battle') {
    for (const beat of [0, 1.5, 2, 3.5]) pulse.push({ beat, vel: beat % 2 === 0 ? 1 : 0.6 });
    for (let beat = 0.5; beat < 4; beat += 1) hats.push(beat);
  } else if (mood.id === 'wild' && mood.intensity >= 0.75) {
    pulse.push({ beat: 0, vel: 0.8 }, { beat: 0.4, vel: 0.5 });
    if (mood.intensity >= 1) pulse.push({ beat: 2, vel: 0.8 }, { beat: 2.4, vel: 0.5 });
  }
  return { seconds: barSeconds(mood), chord, bass, melody, pulse, hats };
}

/** MIDI note to frequency (A4 = 440 Hz). */
export const frequencyOf = (midi) => 440 * 2 ** ((midi - 69) / 12);
