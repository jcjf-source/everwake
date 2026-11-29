/**
 * Anomalies (W11; design: docs/EXPLORATION_REWORK.md §9.2): fields of a few
 * hexes where the land has rules of its own. Gameplay data only; what each
 * rule does is in systems/anomalies.js, where the fields are is in
 * world/anomalyPlacement.js, and the words on screen are in
 * ui/anomalyText.js.
 *
 * Each kind has a `name`, a `rule` (one line, as the journal shows it once
 * studied), `about` (the shimmer, before), a `tint` for the map, and
 * `weights` by distance tier (how often it is chosen there).
 *
 *  - drift: stepping in pushes you 1–2 hexes along its current.
 *  - stillwater: no enemy enters; each step inside adds ANOMALY.stillwaterWake.
 *  - hollowLight: standing in it maps the land within ANOMALY.hollowReveal,
 *    and every enemy within ANOMALY.hollowDraw comes for you.
 *  - mirefog: enemies can't see you inside; every ANOMALY.mireSteps steps
 *    inside cost 1 health (the Filter Mask, W13, will make it safe).
 */

const defs = [
  {
    id: 'drift',
    name: 'Drift',
    about: 'The air over the ground runs like a river.',
    rule: 'Stepping in pushes you one or two hexes along its current.',
    tint: 'rgb(132,170,214)',
    weights: { inner: 3, mid: 2, deep: 2 },
  },
  {
    id: 'stillwater',
    name: 'Stillwater',
    about: 'A patch of ground where nothing moves, not even the grass.',
    rule: 'No enemy will enter it, but every step inside wakes the land (+3 Wake).',
    tint: 'rgb(120,196,186)',
    weights: { inner: 3, mid: 2, deep: 1 },
  },
  {
    id: 'hollowLight',
    name: 'Hollow Light',
    about: 'Light that comes from nowhere, pooled on the ground.',
    rule: 'Standing in it shows the land for 6 hexes around, and draws every enemy within 8.',
    tint: 'rgb(226,206,132)',
    weights: { inner: 1, mid: 2, deep: 2 },
  },
  {
    id: 'mirefog',
    name: 'Mirefog',
    about: 'A low fog that clings to the ground and doesn’t drift.',
    rule: 'Enemies can’t see you inside, but every 2 steps in it cost 1 health.',
    tint: 'rgb(150,164,128)',
    weights: { inner: 0, mid: 1, deep: 3 },
  },
];

for (const d of defs) {
  Object.freeze(d.weights);
  Object.freeze(d);
}

/** Anomaly kinds keyed by id. */
export const ANOMALIES = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Kind ids in a stable order. */
export const ANOMALY_IDS = Object.freeze(defs.map((d) => d.id));

/**
 * Draft tuning (W14 tunes it):
 *  - `perTier`: fields per distance tier; `size`: [min, max] hexes by tier
 *    (3–7, more deeper in); `spacing`: least distance from a field's heart
 *    to another field's heart, and `clear`: to any other place;
 *  - `pushes`: [min, max] hexes a Drift pushes;
 *  - `stillwaterWake`, `hollowReveal`, `hollowDraw`, `mireSteps`: the rules;
 *  - `probeRange`: how far a stone can be thrown (§9.2: 3), costing 1 stone
 *    and no Wake;
 *  - `avoidCost`: what a known anomaly hex adds to route planning, so
 *    routes go round it when there is a way;
 *  - `growBand`: from this Wake band index (3, Surging) every field reaches
 *    one ring further (§5.2).
 */
export const ANOMALY = Object.freeze({
  perTier: Object.freeze({ inner: 2, mid: 5, deep: 8 }),
  size: Object.freeze({ inner: Object.freeze([3, 4]), mid: Object.freeze([4, 5]), deep: Object.freeze([5, 7]) }),
  spacing: 9,
  clear: 4,
  pushes: Object.freeze([1, 2]),
  stillwaterWake: 3,
  hollowReveal: 6,
  hollowDraw: 8,
  mireSteps: 2,
  probeRange: 3,
  avoidCost: 64,
  growBand: 3,
});

/** The kind `id`, or null. */
export const anomalyDef = (id) => (typeof id === 'string' && Object.hasOwn(ANOMALIES, id) ? ANOMALIES[id] : null);
