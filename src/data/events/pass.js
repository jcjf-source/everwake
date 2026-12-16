/**
 * The pass (docs/THE_CENTRE.md §4): the cliff stair down out of the first land
 * (to what lies under it, not yet made),
 * and the Stair-warden that holds it (data/enemies.js `stairWarden`).
 *
 * Shape and rules: data/events.js. What each effect does: systems/sites.js.
 *
 * The pass is not spent by looking at it: its scene can be opened as often
 * as the player likes (systems/pois.js), and only the `pass` effect, after
 * the fight is won, opens it for good. `stairWarden` is the scene of a
 * pass that is held (data/pois.js names it), so it is `manual`: never
 * drawn for a site.
 *
 * The stair is sealed: going down it asks for KEEPERS.needed of the stair's
 * seals broken, each by beating the keeper of a fallen keep
 * (systems/keepers.js). Looking at the warden asks for nothing.
 */
import { KEEPERS } from '../expeditionTuning.js';

export const PASS_EVENTS = Object.freeze([
  {
    id: 'stairWarden',
    title: 'The cliff stair',
    sites: ['pass'],
    tiers: ['inner', 'mid', 'deep'],
    manual: true,
    hint: 'A stair cut down into the cliff, and something standing on it.',
    text: 'The road ends at the lip of a cliff, where a stair is cut down into the rock, each step worn hollow in the middle. A few steps down stands a warden: twice your height, in mail gone green, a hammer resting head-down on the step. It does not look at you. The air in front of it has an edge to it, like heat over stone. Three seals are cut into the post at the head of the stair, each the mark of a keep, and while they hold, the first step will not take your weight.',
    options: [
      {
        label: 'Go down the stair',
        // Two of the three keepers of the seals must have fallen (systems/keepers.js); the third makes the fight easier.
        requires: { seals: KEEPERS.needed },
        risk: 'It will not stand aside, and it has held this stair a long time.',
        outcomes: [{
          weight: 1,
          text: 'You set your foot on the first step. The warden lifts its hammer.',
          effects: [{ battle: { enemies: ['stairWarden'] } }, { pass: true }, { relic: 'wardensSeal' }, { teach: true }, { chain: 'stairOpen' }],
        }],
      },
      {
        label: 'Watch it from the head of the stair',
        outcomes: [{
          weight: 1,
          // (Each of its three phases is hinted at, in order: the ward, the seals' marks, and the watch that answers you.)
          text: 'You wait, and it goes through its watch as if you were not there. The air in front of it thickens into a ward, and then the hammer comes down behind it, hard enough to shake dust from the cliff. You throw a stone: the ward shivers where it hits, and for as long as it shivers the hammer stays where it is.\n\nUnder the ward three marks show on its mail, stone, thorn and iron, each the mark of a keep. They light one after another. A mark whose seal you have broken is cracked across, and its light is thin; one still whole burns first, and brightest.\n\nOnce the ward goes out and it only looks at you. You lift your arm as if to strike, and the hammer lifts. You raise your guard, and its free hand comes up to take hold of it. You stand still, and it draws a long breath, and you step back before it lets it go. Whatever you did last, it was that it answered.',
          effects: [],
        }],
      },
      { label: 'Turn back', outcomes: [{ weight: 1, effects: [] }] },
    ],
  },
  {
    id: 'stairOpen',
    title: 'The stair is open',
    sites: ['pass'],
    tiers: ['inner', 'mid', 'deep'],
    followUp: true,
    hint: 'An empty stair, going down.',
    text: 'The warden watches you a moment longer. Then it sets its hammer down on the step, goes down on one knee, and is only mail and stone. Its watch is over. The edge goes out of the air. Below you the stair goes on down into the dark, and for the first time in a very long while there is nothing standing on it. Cold air comes up it, and a smell of deep stone. The way down is open, and will stay open.\n\nThis is as far as Everwake goes for now: what lies under the land is not yet made.',
    options: [
      { label: 'Turn back', outcomes: [{ weight: 1, text: 'You stand a while at the head of the stair, looking down into the dark, and then turn back. The land behind you looks smaller than it did.', effects: [] }] },
    ],
  },
]);
