/**
 * The lookouts (data/pois.js `lookout`): high places to see a country from.
 * Shape and rules: data/events.js.
 */
export const LOOKOUT_EVENTS = Object.freeze([
  {
    id: 'lookoutClimb',
    title: 'The watch-tower',
    sites: ['lookout'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A tower, still standing.',
    text: 'The stair goes most of the way up. From the top you could see the whole country, and the whole country could see you.',
    options: [
      { label: 'Climb to the top', outcomes: [{ weight: 1, text: 'You stay up there longer than you meant to.', effects: [{ reveal: 12 }, { wake: 3 }] }] },
      { label: 'Walk on', outcomes: [{ weight: 1, effects: [] }] },
    ],
  },
  {
    id: 'lookoutLastWatch',
    title: 'The last watch',
    sites: ['lookout'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A tower, still standing.',
    text: 'Someone kept watch here to the end. There are tally marks beside the window, and the last of them is not finished.',
    options: [
      { label: 'Look out of the window', outcomes: [{ weight: 1, text: 'You can see what they were counting.', effects: [{ reveal: 12 }, { wake: 3 }] }] },
      { label: 'Leave the watch to them', outcomes: [{ weight: 1, effects: [] }] },
    ],
  },
]);
