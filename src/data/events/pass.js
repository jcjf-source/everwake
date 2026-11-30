/**
 * The pass (docs/THE_CENTRE.md §4): the cliff stair out of the first land,
 * and the Stair-warden that holds it (data/enemies.js `stairWarden`).
 *
 * Shape and rules: data/events.js. What each effect does: systems/sites.js.
 *
 * The pass is not spent by looking at it: its scene can be opened as often
 * as the player likes (systems/pois.js), and only the `pass` effect, after
 * the fight is won, opens it for good. `stairWarden` is the scene of a
 * pass that is held (data/pois.js names it), so it is `manual`: never
 * drawn for a site.
 */
export const PASS_EVENTS = Object.freeze([
  {
    id: 'stairWarden',
    title: 'The cliff stair',
    sites: ['pass'],
    tiers: ['inner', 'mid', 'deep'],
    manual: true,
    hint: 'A stair cut into the cliff, and something standing on it.',
    text: 'The road ends at a stair cut into the cliff, each step worn hollow in the middle. Halfway up stands a warden: twice your height, in mail gone green, a hammer resting head-down on the step. It does not look at you. The air in front of it has an edge to it, like heat over stone.',
    options: [
      {
        label: 'Climb the stair',
        risk: 'It will not stand aside, and it has held this stair a long time.',
        outcomes: [{
          weight: 1,
          text: 'You set your foot on the first step. The warden lifts its hammer.',
          effects: [{ battle: { enemies: ['stairWarden'] } }, { pass: true }, { relic: 'wardensSeal' }, { teach: true }, { chain: 'stairOpen' }],
        }],
      },
      {
        label: 'Watch it from the foot of the stair',
        outcomes: [{
          weight: 1,
          text: 'You wait, and it goes through its watch as if you were not there. The air in front of it thickens into a ward, and then the hammer comes down behind it, hard enough to shake dust from the cliff. After that, one plain swing. Then the ward again. You throw a stone: the ward shivers where it hits, and for as long as it shivers the hammer stays where it is.',
          effects: [],
        }],
      },
      { label: 'Go back down', outcomes: [{ weight: 1, effects: [] }] },
    ],
  },
  {
    id: 'stairOpen',
    title: 'The stair is open',
    sites: ['pass'],
    tiers: ['inner', 'mid', 'deep'],
    followUp: true,
    hint: 'An empty stair.',
    text: 'The warden goes down on one knee, and then it is only mail and stone on a step. The edge goes out of the air. Above you the stair climbs on into cloud, and for the first time in a very long while there is nothing standing on it. The way out of this land is open, and will stay open.\n\nThis is as far as Everwake goes for now: the land beyond the stair is not yet made.',
    options: [
      { label: 'Go back down', outcomes: [{ weight: 1, text: 'You stand a while at the top of what you have climbed, and then go back down. The land below looks smaller than it did.', effects: [] }] },
    ],
  },
]);
