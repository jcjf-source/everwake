/**
 * Lead sites (W12; design: docs/EXPLORATION_REWORK.md §9.1): the scenes at
 * the hidden sites leads point to (data/leads.js). Never drawn for a site
 * (no place on the map is of kind `lead`); a lead's site opens its own
 * event when it is searched (systems/leads.js). Each holds more than its
 * tier usually gives: a lore fragment, and a blueprint, a relic pick or the
 * next lead.
 *
 * Shape and rules: data/events.js. What each effect does: systems/sites.js.
 */

const leave = (text) => ({ label: 'Leave it', outcomes: [{ weight: 1, text, effects: [] }] });

export const LEAD_EVENTS = Object.freeze([
  {
    id: 'leadTornPage',
    title: 'The torn page',
    sites: ['lead'],
    tiers: ['mid'],
    hint: 'A scrap of paper on a thorn.',
    text: 'Pinned under a stone at the foot of a split oak, folded small, a page in Wren Hale’s cramped hand. On the back he has drawn something he wanted to remember how to make.',
    options: [
      { label: 'Read it, and keep the drawing', outcomes: [{ weight: 1, text: 'You read it twice. Then you fold the drawing into your pack.', effects: [{ lore: 'tornPage' }, { blueprint: true }] }] },
      leave('You leave it under its stone, unread.'),
    ],
  },
  {
    id: 'leadCompanyCache',
    title: 'The company cache',
    sites: ['lead'],
    tiers: ['deep'],
    hint: 'A cairn, and under it a hatch.',
    text: 'The second cairn past the dead water has a hatch under it, oiled and shut tight. Inside: crates stencilled with the Corran mark, a manifest in a tin, and a strongbox someone meant to come back for.',
    options: [
      {
        label: 'Open everything',
        outcomes: [{ weight: 1, text: 'The manifest names what was left and why. The strongbox holds the company’s one real treasure. At the bottom of the tin, a note about the barges.', effects: [{ lore: 'cacheManifest' }, { reward: 'reliquary' }, { lead: 'captainsWreck' }] }],
      },
      { label: 'Take the supplies only', outcomes: [{ weight: 1, text: 'Salt, oil and rope. Enough for a long way.', effects: [{ reward: 'cache' }] }] },
      leave('You close the hatch on whatever the company left.'),
    ],
  },
  {
    id: 'leadCaptainsWreck',
    title: 'The captain’s wreck',
    sites: ['lead'],
    tiers: ['deep'],
    hint: 'A barge, on its side in the reeds.',
    text: 'A flat-bottomed barge lies on its side, far from any water deep enough to float it. The cabin door hangs open. On the chart table, a log book, swollen and dried again.',
    options: [
      {
        label: 'Read the log',
        outcomes: [{ weight: 1, text: 'The last pages are the captain’s, and the very last is about Hale, and where he went.', effects: [{ lore: 'captainsLog' }, { lead: 'wrensLastCamp' }] }],
      },
      {
        label: 'Search the hold',
        risk: 'Something has made the hold its den.',
        outcomes: [
          { weight: 1, text: 'Stores, spoiled, and under them a sealed box.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'It comes up out of the dark at you. Under where it lay, a sealed box.', effects: [{ battle: { enemies: ['skeleton', 'skeleton'] , modifiers: ['dark'] } }, { reward: 'reliquary' }] },
        ],
      },
      leave('You leave the barge to the reeds.'),
    ],
  },
  {
    id: 'leadWrensLastCamp',
    title: 'Wren Hale’s last camp',
    sites: ['lead'],
    tiers: ['deep'],
    hint: 'A lean-to, and a cold fire.',
    text: 'One man’s camp, neatly kept: a lean-to, a fire ring, his boots set side by side. His journal lies open on a flat stone, held down with a pebble, as if he wanted it found.',
    options: [
      { label: 'Read the last entry', outcomes: [{ weight: 1, text: 'You read it, and you look towards the centre for a long time.', effects: [{ lore: 'wrensLastCamp' }, { blueprint: true }] }] },
      { label: 'Rest at his fire', outcomes: [{ weight: 1, text: 'You light it again and rest. It feels like keeping watch for him.', effects: [{ heal: 12 }, { wake: 6 }] }] },
      leave('You leave his camp as he left it.'),
    ],
  },
]);
