/**
 * Ruins events (W03; design: docs/EXPLORATION_REWORK.md §6): the first
 * site events. Eight scenes for ruins in the Inner and Mid Wilds, and one
 * follow-up. Deep Frontier ruins keep their find tables until W08 writes
 * events for them.
 *
 * Shape and rules: data/events.js. What each effect does in the game:
 * systems/sites.js. A `reward` is a pick of 1 of 3 from its pool for the
 * site's tier (W04, data/rewards.js); the sentry's iron box and the cold
 * altar's offerings are reliquaries, where relics are found. Opening a
 * site raises the Wake by WAKE.site (W06); options that take time or make
 * noise add more (`wake`), and kneeling at the cold altar settles it a
 * little.
 *
 * Writing them: the hint is true but incomplete; each scene asks the
 * player to choose between kinds of thing (a find, the map, health, safety);
 * a gamble says its risk in words; there is always a way to walk off.
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const RUINS_EVENTS = Object.freeze([
  {
    id: 'ruinsCellarStair',
    title: 'The cellar stair',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A stair goes down into the dark.',
    text: 'Under a fallen floor, a stair runs down into the cellars. The air that comes up is cold and smells of old smoke.',
    options: [
      {
        label: 'Feel your way down',
        risk: 'The steps are loose, and you can’t see them.',
        outcomes: [
          { weight: 3, text: 'At the bottom, a store room nobody emptied.', effects: [{ reward: 'materials' }] },
          { weight: 1, text: 'A step gives way and you land hard among broken jars. Some of them are still full.', effects: [{ damage: 4 }, { reward: 'materials' }] },
        ],
      },
      {
        label: 'Light the way down',
        requires: { tool: 'lantern' },
        outcomes: [{ weight: 1, text: 'By lamplight the cellars give up everything they hold.', effects: [{ reward: 'materials' }, { reward: 'cache' }] }],
      },
      leave('You leave the dark to itself.'),
    ],
  },
  {
    id: 'ruinsSentry',
    title: 'The sentry',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'Something stands very still in the gateway.',
    text: 'A skeleton in rusted mail stands in the gate arch, spear grounded, as if it were still on watch. Behind it, on a sill, sits an iron box.',
    options: [
      {
        label: 'Fight your way past',
        outcomes: [{ weight: 1, text: 'Its skull turns to you with a dry click.', effects: [{ battle: { enemies: ['skeleton'] } }, { reward: 'reliquary' }] }],
      },
      {
        label: 'Creep round behind it',
        risk: 'If it hears you, you’ll have to fight it anyway.',
        outcomes: [
          { weight: 2, text: 'You lift the box from the sill and are gone before it stirs.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'A loose stone clatters under your boot. It turns.', effects: [{ wake: 3 }, { battle: { enemies: ['skeleton'] } }, { reward: 'reliquary' }] },
        ],
      },
      leave('You leave it to its watch.'),
    ],
  },
  {
    id: 'ruinsWalledGarden',
    title: 'The walled garden',
    sites: ['ruins'],
    tiers: ['inner'],
    hint: 'Green growing behind broken walls.',
    text: 'Inside the walls, an old physic garden has run wild. Some of the plants you know. Others have leaves that glisten as if wet.',
    options: [
      { label: 'Pick what you know', outcomes: [{ weight: 1, text: 'You fill a pouch with leaves you trust.', effects: [{ items: { herbs: 2 } }] }] },
      {
        label: 'Pick everything',
        risk: 'Not every leaf here is kind.',
        outcomes: [
          { weight: 2, text: 'You strip the beds and nothing bites back.', effects: [{ items: { herbs: 5 } }] },
          { weight: 1, text: 'Your hands go numb, then burn.', effects: [{ damage: 3 }, { items: { herbs: 4 } }] },
        ],
      },
      { label: 'Sit a while in the sun', outcomes: [{ weight: 1, text: 'Warm stone at your back, bees in the beds. Some of the ache goes out of you, but the land does not sleep while you sit.', effects: [{ heal: 6 }, { wake: 4 }] }] },
    ],
  },
  {
    id: 'ruinsDryWell',
    title: 'The dry well',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A well, and something glinting at the bottom.',
    text: 'Coins and trinkets glint at the bottom of a dry well, thrown in for luck by people long gone. It is deep, but the stones of its shaft are rough.',
    options: [
      {
        label: 'Climb down on a rope',
        requires: { tool: 'rope' },
        outcomes: [{ weight: 1, text: 'Hand over hand to the bottom, and back up with full pockets.', effects: [{ reward: 'cache' }, { card: 'herbalSurge' }] }],
      },
      {
        label: 'Climb down the stones',
        requires: { minHealth: 10 },
        risk: 'It is a long way down.',
        outcomes: [
          { weight: 2, text: 'Slow and scraped, but you make it down and back.', effects: [{ damage: 2 }, { reward: 'cache' }] },
          { weight: 1, text: 'A stone pulls loose halfway down.', effects: [{ damage: 7 }] },
        ],
      },
      {
        label: 'Fish with a hooked stick',
        requires: { items: { wood: 1 } },
        outcomes: [{ weight: 1, text: 'On the third try you snag a pouch. The stick snaps on the fourth.', effects: [{ items: { wood: -1 } }, { reward: 'satchel' }] }],
      },
      leave(),
    ],
  },
  {
    id: 'ruinsColdAltar',
    title: 'The cold altar',
    sites: ['ruins'],
    tiers: ['mid'],
    hint: 'Candles burn where nobody lives.',
    text: 'Candles burn on the altar of a roofless chapel. No one has lived here in years, but the wax is fresh. Beside them sits an empty offering bowl.',
    options: [
      {
        label: 'Leave a potion in the bowl',
        requires: { items: { healingPotion: 1 } },
        outcomes: [{ weight: 1, text: 'The flames bow towards you, and something you never knew is suddenly plain.', effects: [{ items: { healingPotion: -1 } }, { blueprint: true }] }],
      },
      {
        label: 'Take the offerings left before',
        risk: 'It feels like stealing.',
        outcomes: [
          { weight: 2, text: 'Nothing happens. You feel watched all the way out.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'The flames gutter. Behind you, bone scrapes on stone.', effects: [{ reward: 'reliquary' }, { spawn: 'skeleton' }] },
        ],
      },
      { label: 'Kneel for a moment', outcomes: [{ weight: 1, text: 'You find yourself breathing slower. When you stand, you feel steadier, and the land around you seems to settle a little.', effects: [{ heal: 4 }, { wake: -3 }] }] },
      leave(),
    ],
  },
  {
    id: 'ruinsTowerStair',
    title: 'The tower stair',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A tower still stands, mostly.',
    text: 'The tower’s outer stair still clings to the wall, with gaps where steps have fallen. From the top you would see for miles. At its foot, a guardroom door hangs open.',
    options: [
      {
        label: 'Climb to the top',
        risk: 'Some of the steps won’t hold.',
        outcomes: [
          { weight: 3, text: 'From the top the land lies open below you.', effects: [{ reveal: 6 }] },
          { weight: 1, text: 'A step gives. You catch the wall and haul yourself up, bleeding.', effects: [{ damage: 4 }, { reveal: 6 }] },
        ],
      },
      {
        label: 'Shore up the gaps, then climb',
        requires: { items: { wood: 2 } },
        outcomes: [{ weight: 1, text: 'It takes a while, but every step holds. The land lies open below you.', effects: [{ items: { wood: -2 } }, { wake: 3 }, { reveal: 6 }] }],
      },
      { label: 'Search the guardroom', outcomes: [{ weight: 1, text: 'Under a collapsed bunk, a soldier’s kit.', effects: [{ reward: 'satchel' }] }] },
    ],
  },
  {
    id: 'ruinsTrappedWolf',
    title: 'The trapped wolf',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'Low growling under a fallen roof.',
    text: 'Under a fallen roof a wolf lies panting, one leg pinned by a beam. Past her, a traveller’s pack lies torn open on the floor.',
    options: [
      {
        label: 'Kill her and take the pack',
        outcomes: [{ weight: 1, text: 'She tears free as you come at her.', effects: [{ battle: { enemies: ['wolf'] } }, { reward: 'satchel' }] }],
      },
      {
        label: 'Throw her some food',
        requires: { items: { food: 1 } },
        outcomes: [{ weight: 1, text: 'She eats, and watches you take the pack. She doesn’t move.', effects: [{ items: { food: -1 } }, { reward: 'satchel' }] }],
      },
      {
        label: 'Lift the beam',
        risk: 'She may not know you mean well.',
        outcomes: [
          { weight: 2, text: 'She limps off into the dark. The pack is yours.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'She bites, hard, on her way out. The pack is yours.', effects: [{ damage: 5 }, { reward: 'satchel' }] },
        ],
      },
      leave('You back away and leave her.'),
    ],
  },
  {
    id: 'ruinsSealedDoor',
    title: 'The sealed door',
    sites: ['ruins'],
    tiers: ['mid'],
    hint: 'A door with no handle, and fresh scratches.',
    text: 'A heavy door is set into the hill below the ruins, its seams sealed with lead. Someone has been at the seal with a blade, and the scratches are new. Their tracks lead away north.',
    options: [
      {
        label: 'Break the seal',
        risk: 'Whatever was sealed in may still be in there.',
        outcomes: [
          { weight: 2, text: 'The lead tears. Inside, dust and silence.', effects: [{ chain: 'ruinsSealedVault' }] },
          { weight: 1, text: 'The lead tears. In the dark, something gets up.', effects: [{ battle: { enemies: ['skeleton'] } }, { chain: 'ruinsSealedVault' }] },
        ],
      },
      {
        label: 'Follow the tracks',
        outcomes: [{ weight: 1, text: 'They lead to a cold camp on a rise. Whoever made it left in a hurry, and you can see a long way from here.', effects: [{ reveal: 4 }, { reward: 'satchel' }] }],
      },
      leave('Whatever is in there can stay there.'),
    ],
  },
  {
    id: 'ruinsSealedVault',
    followUp: true,
    title: 'The vault',
    sites: ['ruins'],
    tiers: ['mid'],
    hint: 'A sealed vault.',
    text: 'Shelves of rotten ledgers, a strongbox rusted shut, and on the far wall a map of the valley scratched deep into the plaster.',
    options: [
      { label: 'Prise open the strongbox', outcomes: [{ weight: 1, text: 'The lid gives with a shriek of rust.', effects: [{ reward: 'cache' }] }] },
      { label: 'Copy the map', outcomes: [{ weight: 1, text: 'You copy it line by line. Half the valley is on it.', effects: [{ reveal: 8 }] }] },
      {
        label: 'Take your time over both',
        risk: 'The noise of the box will carry.',
        outcomes: [{ weight: 1, text: 'You take the box and the map. As you leave, something outside is coming to see.', effects: [{ reward: 'cache' }, { reveal: 8 }, { wake: 5 }, { spawn: 'skeleton' }] }],
      },
    ],
  },
]);
