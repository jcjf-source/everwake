/**
 * The light of the day, by the world clock's turn (core/clock.js): a look only, nothing in play
 * reads it. A day of light is DAY_TURNS turns: twice the clock's own day (its day parts are
 * shown nowhere), so the light changes slowly enough to walk through. Turn 0 is the start of the
 * first morning, taken as six o'clock, so a turn is a quarter of an hour.
 *
 * The day is a ring of looks (KEYS), each at an hour, blended one into the next:
 *  - `sun`, `sky`: the colours of the sun (the moon, by night) and of the sky's light (0…255);
 *  - `power`, `hemi`, `fill`: how strong the sun, the sky's light and the fill light are;
 *  - `from`: where the sun stands, as a direction towards it (x east, y up, z towards the near edge);
 *  - `night`: how far into night it is (0 day … 1 night), and `glow`: the warmth of dawn and dusk (0…1);
 *  - `day`: how much of the sun's own sparkle is on the water (1 by day, little by moonlight).
 *
 * The afternoon look is the one the map always had (glTerrain.js CALM, and its low western sun):
 * DEFAULT_TURN falls on it, for a frame that gives no turn.
 *
 * No DOM, no three.js: glTerrain.js turns this into its lights, tiltRenderer.js into its vignette.
 */
/** How many turns the light takes to come round. */
export const DAY_TURNS = 96;

const HOURS_PER_TURN = 24 / DAY_TURNS;
/** The hour at turn 0. */
const FIRST_HOUR = 6;

const hex = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** The looks of the day, in the order of their hours (the last blends on into the first). */
const KEYS = Object.freeze([
  { hour: 4.5, sun: hex(0x8ea6d6), sky: hex(0x56688e), power: 0.55, hemi: 0.4, fill: 0.18, from: [0, 15, 10], night: 1, glow: 0, day: 0.2 },
  { hour: 6, sun: hex(0xffb088), sky: hex(0xa79cae), power: 1.05, hemi: 0.58, fill: 0.26, from: [17, 6, 7], night: 0.25, glow: 1, day: 0.7 },
  { hour: 8.5, sun: hex(0xffdcae), sky: hex(0x9fb4c4), power: 1.6, hemi: 0.6, fill: 0.32, from: [15, 14, 8], night: 0, glow: 0.15, day: 1 },
  { hour: 12.5, sun: hex(0xfff0d0), sky: hex(0xa4bccb), power: 1.85, hemi: 0.62, fill: 0.32, from: [-3, 22, 9], night: 0, glow: 0, day: 1 },
  { hour: 15.5, sun: hex(0xffdfb0), sky: hex(0x9fb4c4), power: 1.75, hemi: 0.6, fill: 0.32, from: [-17, 15, 7], night: 0, glow: 0, day: 1 },
  { hour: 18.5, sun: hex(0xff9a5e), sky: hex(0xa08a9c), power: 1.1, hemi: 0.6, fill: 0.26, from: [-19, 6, 6], night: 0.2, glow: 1, day: 0.7 },
  { hour: 20.5, sun: hex(0x8ea6d6), sky: hex(0x56688e), power: 0.55, hemi: 0.4, fill: 0.18, from: [10, 16, 9], night: 1, glow: 0, day: 0.2 },
]);

/** The turn of the look the map had before there was a day: mid-afternoon. */
export const DEFAULT_TURN = (15.5 - FIRST_HOUR) / HOURS_PER_TURN;

/** The hour of the day (0 … 24) at `turn`, which may be a fraction (the light eases between turns). */
export function hourOf(turn) {
  const h = (FIRST_HOUR + turn * HOURS_PER_TURN) % 24;
  return h < 0 ? h + 24 : h;
}

const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const smooth = (k) => k * k * (3 - 2 * k);

/**
 * The light at `turn` (a fraction eases between two turns).
 * @returns {{ hour: number, sun: number[], sky: number[], power: number, hemi: number, fill: number,
 *   from: number[], night: number, glow: number, day: number }} `from` is a unit vector
 */
export function dayLightAt(turn) {
  const hour = hourOf(turn);
  // The look before this hour and the one after, round the ring.
  let i = KEYS.length - 1;
  for (let n = 0; n < KEYS.length; n++) if (KEYS[n].hour <= hour) i = n;
  const a = KEYS[i];
  const b = KEYS[(i + 1) % KEYS.length];
  const span = (b.hour - a.hour + 24) % 24;
  const k = smooth(((hour - a.hour + 24) % 24) / span);
  const from = mix3(a.from, b.from, k);
  const len = Math.hypot(from[0], from[1], from[2]);
  return {
    hour,
    sun: mix3(a.sun, b.sun, k),
    sky: mix3(a.sky, b.sky, k),
    power: mix(a.power, b.power, k),
    hemi: mix(a.hemi, b.hemi, k),
    fill: mix(a.fill, b.fill, k),
    from: [from[0] / len, from[1] / len, from[2] / len],
    night: mix(a.night, b.night, k),
    glow: mix(a.glow, b.glow, k),
    day: mix(a.day, b.day, k),
  };
}
