/**
 * Anomalies (W11; design: docs/EXPLORATION_REWORK.md §9.2): fields of a few
 * hexes where the land has rules of its own. Gameplay data only; what each
 * rule does is in systems/anomalies.js, where the fields are is in
 * world/anomalyPlacement.js, and the words on screen are in
 * ui/anomalyText.js.
 *
 * Each kind has a `name`, a `rule` (one line, as the journal shows it once
 * studied), `about` (the shimmer, before), `where` (where its sample is
 * found, for the Workbench: "Found …"), a `tint` for the map, and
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
    where: 'where the air runs like a river',
    rule: 'Stepping in pushes you one or two hexes along its current.',
    tint: 'rgb(132,170,214)',
    weights: { inner: 3, mid: 2, deep: 2 },
  },
  {
    id: 'stillwater',
    name: 'Stillwater',
    about: 'A patch of ground where nothing moves, not even the grass.',
    where: 'where nothing moves, not even the grass',
    rule: 'No enemy will enter it, but every step inside wakes the land (+3 Wake).',
    tint: 'rgb(120,196,186)',
    weights: { inner: 3, mid: 2, deep: 1 },
  },
  {
    id: 'hollowLight',
    name: 'Hollow Light',
    about: 'Light that comes from nowhere, pooled on the ground.',
    where: 'where light from nowhere pools on the ground',
    rule: 'Standing in it shows the land for 6 hexes around, and draws every enemy within 8.',
    tint: 'rgb(226,206,132)',
    weights: { inner: 1, mid: 2, deep: 2 },
  },
  {
    id: 'mirefog',
    name: 'Mirefog',
    about: 'A low fog that clings to the ground and doesn’t drift.',
    where: 'where a low fog clings to the ground, far from home',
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

// ---------------------------------------------------------------- Heartfall

/**
 * Heartfall: every field's heart holds a **Heart**, one kind of Heart for
 * each kind of field. Lifting it wakes the field (systems/heartfall.js); a
 * Heart carried home is kept for good and one of them can be set in the
 * sanctuary's socket, where its `power` holds on every expedition (`power2`
 * once a blazing Heart of that kind has been brought home: rank II).
 * `caught`: what the waking ground of that kind does to you, in words.
 */
const heartDefs = {
  drift: {
    name: 'Wind-knot',
    look: 'A knot of air, turning in on itself.',
    power: 'Ground you have walked before wakes the land 40% less.',
    power2: 'Ground you have walked before wakes the land 75% less.',
    caught: 'The waking ground hurls you back towards its heart.',
  },
  stillwater: {
    name: 'Unrippled',
    look: 'A bead of water that nothing can stir.',
    power: 'Opening a site wakes the land 1 less, and the Wakestorm does you half its harm in the open.',
    power2: 'Opening a site wakes the land 1 less, and the Wakestorm passes over you wherever you stand.',
    caught: 'The waking ground rings like a struck bell, and the whole land hears it.',
  },
  hollowLight: {
    name: 'Noon-seed',
    look: 'A seed of light that casts no shadow.',
    power: 'Setting out, you sight every site within 10 hexes.',
    power2: 'Setting out, you sight every site within 16 hexes.',
    caught: 'The waking ground lights you up for every beast for miles.',
  },
  mirefog: {
    name: 'Mire-breath',
    look: 'A breath of fog, held in a rib of bone.',
    power: 'Beasts notice you from 1 hex less.',
    power2: 'Beasts notice you from 2 hexes less.',
    caught: 'The waking ground fills your lungs with fog.',
  },
};
for (const d of Object.values(heartDefs)) Object.freeze(d);

/** The Hearts, by the kind of field that holds them. */
export const HEARTS = Object.freeze(heartDefs);

/** The Heart of field kind `kind`, or null. */
export const heartDef = (kind) => (typeof kind === 'string' && Object.hasOwn(HEARTS, kind) ? HEARTS[kind] : null);

/** The highest rank a Heart can have (II: lifted while it blazed). */
export const HEART_MAX_RANK = 2;

/**
 * What the Heart in the socket does, by rank (index 0: not set):
 *  - drift: percent off what other discounts leave of the Wake of a step onto walked ground;
 *  - stillwater: percent off the Wakestorm's harm in the open (and HEART_SITE_HUSH);
 *  - hollowLight: hexes within which every site is sighted at setting out;
 *  - mirefog: hexes off the range beasts notice you from.
 */
export const HEART_POWER = Object.freeze({
  drift: Object.freeze([0, 40, 75]),
  stillwater: Object.freeze([0, 50, 100]),
  hollowLight: Object.freeze([0, 10, 16]),
  mirefog: Object.freeze([0, 1, 2]),
});

/** The Unrippled in the socket, at either rank: opening a site adds this much less Wake (systems/wake.js siteWakeOf). */
export const HEART_SITE_HUSH = 1;

/**
 * Heartfall's tuning:
 *  - `openWake`: the Wake from which Hearts can be lifted (Restless); below
 *    it they sleep. `blazeWake`: from here (Breaking), or while a Wakestorm
 *    is coming, they blaze: a Heart lifted then is rank II;
 *  - `lead`: the turns you have before the heart's own hex wakes (the rings
 *    start at −lead and grow by one each world turn, so walking straight
 *    out keeps you `lead` hexes ahead); `maxRings`: how far the field wakes;
 *    `battleRings`: rings a fight costs you, won or fled (the land does
 *    not wait for it);
 *  - `liftWake`: the Wake a lift adds; `huntRange`: every beast within it
 *    comes for you; `wakePerLeg`: Wake per leg of travel while you carry;
 *  - `harm`: the share of your maximum health a turn in waking ground
 *    costs, by kind (rounded up); `throwHexes` (Drift), `stillWake`
 *    (Stillwater), `lightDraw` (Hollow Light): what else it does;
 *    `maskedHarm`: Mirefog's share behind a Filter Mask;
 *  - `insightAgain`: insight for bringing home a Heart no better than the
 *    one you own;
 *  - `avoidCost`: what waking ground (and the ring it takes next) adds to
 *    route planning.
 */
export const HEARTFALL = Object.freeze({
  openWake: 50,
  blazeWake: 100,
  lead: 2,
  maxRings: 6,
  battleRings: 1,
  liftWake: 15,
  huntRange: 8,
  wakePerLeg: 2,
  harm: Object.freeze({ drift: 0.2, stillwater: 0.15, hollowLight: 0.15, mirefog: 0.25 }),
  maskedHarm: 0.1,
  throwHexes: 2,
  stillWake: 6,
  lightDraw: 14,
  insightAgain: 12,
  avoidCost: 400,
});
