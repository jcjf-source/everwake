/**
 * Sample events for previewing the event panel (W02) with `?debug=event`,
 * before the game has events of its own (W03). Not drawn in play. They
 * cover what the panel must show: an option needing a tool the player
 * can't have yet, one needing an item, a gamble with risk text, a chain to
 * a follow-up, one needing health, and a way to leave.
 */
import { createEventSet } from './events.js';

export const DEBUG_EVENTS = createEventSet([
  {
    id: 'debugWiredCorpse',
    title: 'A wired corpse',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'Something metal catches the light.',
    text: 'A man sits against the wall, long dead, a satchel in his lap. A thin wire runs from its strap into the rubble.',
    options: [
      {
        label: 'Cut the wire',
        requires: { items: { huntingKnife: 1 } },
        outcomes: [{ weight: 1, text: 'The wire parts cleanly. The satchel is yours.', effects: [{ items: { rations: 2 } }] }],
      },
      {
        label: 'Pull the satchel free',
        risk: 'Something may be waiting for that.',
        outcomes: [
          { weight: 2, text: 'It comes loose.', effects: [{ items: { rations: 2 } }] },
          { weight: 1, text: 'A hiss, then fire.', effects: [{ damage: 5 }, { items: { rations: 1 } }] },
        ],
      },
      {
        label: 'Read the note pinned to his coat',
        outcomes: [{ weight: 1, text: '"Ashford cache. Split oak, east of the drowned chapel." There is more on the back.', effects: [{ chain: 'debugWiredCorpseNote' }] }],
      },
      { label: 'Leave him be', outcomes: [{ weight: 1, effects: [] }] },
    ],
  },
  {
    id: 'debugWiredCorpseNote',
    followUp: true,
    title: 'The back of the note',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A note.',
    text: 'A rough map: a ledge below the ruins, and a mark beside it.',
    options: [
      { label: 'Climb down to the ledge', requires: { tool: 'rope' }, outcomes: [{ weight: 1, text: 'You find the mark.', effects: [{ reveal: 4 }] }] },
      {
        label: 'Jump for it',
        requires: { minHealth: 12 },
        risk: 'It is a long way down.',
        outcomes: [
          { weight: 1, text: 'You land hard, but whole.', effects: [{ damage: 3 }, { reveal: 4 }] },
          { weight: 1, text: 'The ledge crumbles under you.', effects: [{ damage: 8 }] },
        ],
      },
      { label: 'Pocket the note and go', outcomes: [{ weight: 1, effects: [{ lead: 'companyCache' }] }] },
    ],
  },
]);
