/**
 * What the lords kept (data/countries.js `lair`): the scene of a lair once
 * its lord has fallen. Shape and rules: data/events.js.
 */
export const LAIR_EVENTS = Object.freeze([
  {
    id: 'lairHoard',
    title: 'What it kept',
    sites: ['lair'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Something rules here.',
    text: 'The lair is quiet. Whatever came here before you and did not leave has left its things.',
    options: [
      { label: 'Take what is worth carrying', outcomes: [{ weight: 1, effects: [{ reward: 'reliquary' }] }] },
      { label: 'Leave it as it lies', outcomes: [{ weight: 1, effects: [{ wake: -6 }] }] },
    ],
  },
  {
    id: 'lairBones',
    title: 'The ones before you',
    sites: ['lair'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Something rules here.',
    text: 'Bones, and not all of one kind. Between them there are buckles, a blade or two, and a company’s strongbox with the lid still shut.',
    options: [
      { label: 'Break the box open', outcomes: [{ weight: 1, effects: [{ reward: 'reliquary' }] }] },
      { label: 'Cover them over', outcomes: [{ weight: 1, effects: [{ wake: -8 }] }] },
    ],
  },
]);
