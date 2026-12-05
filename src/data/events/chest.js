/**
 * Chest events (W08; design: docs/EXPLORATION_REWORK.md §6): chests,
 * strongboxes and caches in every tier. Chests aren't sighted from afar
 * (§4), so their hints are only shown once they have been seen. A chest is
 * about getting it open: quickly, carefully, or not at all.
 *
 * Shape and rules: data/events.js. What each effect does in the game:
 * systems/sites.js. Opening a chest raises the Wake by WAKE.site (W06).
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const CHEST_EVENTS = Object.freeze([
  {
    id: 'chestRustedLock',
    title: 'The rusted lock',
    sites: ['chest'],
    tiers: ['inner', 'mid'],
    hint: 'A strongbox with a heavy lock.',
    text: 'A strongbox, its lock rusted solid. The hinges are rusted too, but less.',
    options: [
      {
        label: 'Smash the lock with a stone',
        requires: { items: { stone: 1 } },
        risk: 'It will be loud, and what’s inside may break.',
        outcomes: [
          { weight: 2, text: 'Three blows and the lock falls off.', effects: [{ items: { stone: -1 } }, { wake: 2 }, { reward: 'cache' }] },
          { weight: 1, text: 'The lock gives, and so does a flask inside. What’s left is still worth having.', effects: [{ items: { stone: -1 } }, { wake: 2 }, { reward: 'satchel' }] },
        ],
      },
      { label: 'Work the hinges loose', outcomes: [{ weight: 1, text: 'It takes a long time, scraping rust with a flint, but the lid comes away whole.', effects: [{ wake: 4 }, { reward: 'cache' }] }] },
      leave(),
    ],
  },
  {
    id: 'chestWiredLid',
    title: 'The wired lid',
    sites: ['chest'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Something metal catches the light.',
    text: 'A plain wooden chest. A thin wire runs from under its lid into the grass, and you only see it because the light catches it.',
    options: [
      {
        label: 'Lift the lid slowly',
        risk: 'You can’t see where the wire goes.',
        outcomes: [
          { weight: 2, text: 'The wire goes slack. Nothing happens.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'A snap, and a needle in your wrist. Your arm burns to the elbow.', effects: [{ damage: 4 }, { reward: 'satchel' }] },
        ],
      },
      {
        label: 'Follow the wire first',
        outcomes: [{ weight: 1, text: 'It ends at a buried jar of lamp oil and a flint striker. You cut it free, and the chest opens safely.', effects: [{ wake: 3 }, { card: 'fireFlask' }, { reward: 'satchel' }] }],
      },
      leave('Whoever set the wire can keep the chest.'),
    ],
  },
  {
    id: 'chestFalseBottom',
    title: 'The false bottom',
    sites: ['chest'],
    tiers: ['inner', 'mid'],
    hint: 'A traveller’s chest, left in a hurry.',
    text: 'A traveller’s chest, its lid already open: someone has been through it. But it is too shallow for its size.',
    options: [
      { label: 'Take what’s left on top', outcomes: [{ weight: 1, text: 'They left the herbs.', effects: [{ items: { herbs: 3 } }] }] },
      { label: 'Find the false bottom', outcomes: [{ weight: 1, text: 'It takes a while to find the catch. Underneath, the things worth hiding.', effects: [{ wake: 3 }, { reward: 'cache' }] }] },
    ],
  },
  {
    id: 'chestDeadHand',
    title: 'The dead hand',
    sites: ['chest'],
    tiers: ['mid', 'deep'],
    hint: 'A chest half in the ground.',
    text: 'A chest half buried in the earth, and beside it, a hand. The bones of the fingers are still curled around the handle.',
    options: [
      { label: 'Dig the chest out around it', outcomes: [{ weight: 1, text: 'You dig until the chest comes up on its own. The hand stays where it is.', effects: [{ wake: 3 }, { reward: 'cache' }] }] },
      {
        label: 'Pull the hand away',
        risk: 'The rest of him is still down there.',
        outcomes: [
          { weight: 1, text: 'The fingers come apart like twigs.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'The fingers close. The ground heaves, and he climbs out after his hand.', effects: [{ battle: { enemies: ['skeleton'] , modifiers: ['ambush'] } }, { reward: 'reliquary' }] },
        ],
      },
      leave('Let him keep it.'),
    ],
  },
  {
    id: 'chestSealedReliquary',
    title: 'The sealed chest',
    sites: ['chest'],
    tiers: ['deep'],
    hint: 'Iron bands and a wax seal.',
    text: 'An iron-bound chest, its seams sealed with wax. Pressed into the wax is a sign you have seen carved on the shrines: a closed eye.',
    options: [
      { label: 'Break the seal', outcomes: [{ weight: 1, text: 'The wax cracks. The air around you seems to sharpen, as if the land had turned to look.', effects: [{ wake: 8 }, { reward: 'reliquary' }] }] },
      { label: 'Prise off the iron bands', outcomes: [{ weight: 1, text: 'Good iron, and you leave the seal alone.', effects: [{ reward: 'materials' }] }] },
      leave('Some things were sealed for a reason.'),
    ],
  },
]);
