/**
 * Ruins events (W03; design: docs/EXPLORATION_REWORK.md §6): the first
 * site events. Eight scenes for ruins in the Inner and Mid Wilds, and one
 * follow-up (W03); four for the Deep Frontier (W08), which until then kept
 * their find tables.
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
    text: 'A skeleton in rusted mail stands under the far arch, spear grounded, as if it were still on watch. Behind it, on a sill, sits an iron box.',
    options: [
      {
        label: 'Fight your way past',
        outcomes: [{ weight: 1, text: 'Its skull turns to you with a dry click.', effects: [{ battle: { enemies: ['skeleton'], modifiers: ['readied'] } }, { reward: 'reliquary' }] }],
      },
      {
        label: 'Creep round behind it',
        risk: 'If it hears you, you’ll have to fight it anyway.',
        outcomes: [
          { weight: 2, text: 'You lift the box from the sill and are gone before it stirs.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'A loose stone clatters under your boot. It turns.', effects: [{ wake: 3 }, { battle: { enemies: ['skeleton'], modifiers: ['ambush'] } }, { reward: 'reliquary' }] },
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
    title: 'The patrol map',
    tell: 'patrolMap',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A fallen beam pins a map to the guardroom table.',
    text: 'A fallen beam pins a map to the table. Dots of ochre trace the old patrol roads. A soldier’s satchel hangs within reach.',
    options: [
      {
        label: 'Lift the beam by hand',
        risk: 'If it slips, it’ll catch your fingers.',
        outcomes: [
          { weight: 3, text: 'You lift it a hand’s breadth. Enough. The map slides free.', effects: [{ reveal: 6 }] },
          { weight: 1, text: 'The beam rolls back onto your knuckles. You get the map out all the same.', effects: [{ damage: 4 }, { reveal: 6 }] },
        ],
      },
      {
        label: 'Prop it up with timber',
        requires: { items: { wood: 2 } },
        outcomes: [{ weight: 1, text: 'Each blow echoes down the passage. The props hold while you ease the map out.', effects: [{ items: { wood: -2 } }, { wake: 3 }, { reveal: 6 }] }],
      },
      { label: 'Take the satchel instead', outcomes: [{ weight: 1, text: 'You lift the strap off the peg. The leather has kept the damp out.', effects: [{ reward: 'satchel' }] }] },
      {
        label: 'Sling the beam with your rope',
        requires: { tool: 'rope' },
        outcomes: [{ weight: 1, text: 'You pass the rope through a ring in the wall and haul the beam clear. Under the map you find a loose board and the captain’s private store.', effects: [{ reveal: 6 }, { reward: 'cache' }] }],
      },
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
    text: 'A heavy door is set into the wall here, its seams sealed with lead. Someone has been at the seal with a blade, and the scratches are new. Their tracks lead away north.',
    options: [
      {
        label: 'Break the seal',
        risk: 'Whatever was sealed in may still be in there.',
        outcomes: [
          { weight: 2, text: 'The lead tears. Inside, dust and silence.', effects: [{ chain: 'ruinsSealedVault' }] },
          { weight: 1, text: 'The lead tears. In the dark, something gets up.', effects: [{ battle: { enemies: ['skeleton'], modifiers: ['dark'] } }, { chain: 'ruinsSealedVault' }] },
        ],
      },
      {
        label: 'Follow the tracks',
        outcomes: [{ weight: 1, text: 'They lead out by a gap in the wall, to a cold camp on a rise. Whoever made it left in a hurry. You can see a long way from there, before you go back.', effects: [{ reveal: 4 }, { reward: 'satchel' }] }],
      },
      {
        label: 'Slip the catch the ledger described',
        requires: { knowledge: 'companyLedger' },
        outcomes: [{ weight: 1, text: 'A thin slot under the lintel, just as the company noted. The door swings in without a sound.', effects: [{ chain: 'ruinsSealedVault' }] }],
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
  {
    id: 'ruinsDrownedChapel',
    title: 'The drowned chapel',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'A roof showing above black water.',
    text: 'This was a chapel. Now it stands waist-deep in a black pool that wasn’t here when it was built. You can see the altar under the water, and something on it that shines.',
    options: [
      {
        label: 'Dive for the altar',
        risk: 'The water is very cold, and very dark.',
        outcomes: [
          { weight: 2, text: 'Your hands find it on the second dive.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'You come up gasping, cut on something under the water. But you came up with it.', effects: [{ damage: 6 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Climb the bell tower', outcomes: [{ weight: 1, text: 'The bell is long gone, but the view isn’t.', effects: [{ reveal: 8 }] }] },
      {
        label: 'Pole the raft out over it',
        requires: { tool: 'raft' },
        outcomes: [{ weight: 1, text: 'You float out over the altar and reach down for it, dry, and take the offerings round it too.', effects: [{ reward: 'reliquary' }, { reward: 'satchel' }] }],
      },
      leave('You leave the chapel to the water.'),
    ],
  },
  {
    id: 'ruinsOssuary',
    title: 'The ossuary',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'Skulls set into the walls.',
    text: 'A vaulted room, its walls built from skulls set in rows. Each one has a closed eye scratched into its brow. In the niches between them, the dead were left their things.',
    options: [
      {
        label: 'Search the niches',
        risk: 'The dead here were left to keep watch.',
        outcomes: [
          { weight: 1, text: 'The skulls watch you work, and that is all they do.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'Two of them come loose from the wall, and the rest of them follows.', effects: [{ battle: { enemies: ['skeleton', 'skeleton'] } }, { reward: 'cache' }] },
        ],
      },
      {
        label: 'Read the inscriptions over the door',
        outcomes: [{ weight: 1, text: 'Instructions for the dead, and for the living who tend them. Some of it you can use.', effects: [{ wake: 4 }, { blueprint: true }] }],
      },
      {
        label: 'Let the Glass Moth drift along the niches',
        requires: { relic: 'glassMoth' },
        outcomes: [{ weight: 1, text: 'It settles on a single cold niche untouched by the watch, and the walls stay quiet as you reach in.', effects: [{ reward: 'cache' }, { reveal: 6 }] }],
      },
      leave('You back out the way you came, quietly.'),
    ],
  },
  {
    id: 'ruinsCollapsedHall',
    title: 'The collapsed hall',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'A great hall, fallen in on itself.',
    text: 'This was a great hall. Its roof has come down, but not all of it. Through a gap in the rubble you can see a room still standing, and shelves still full.',
    options: [
      { label: 'Dig a way through', outcomes: [{ weight: 1, text: 'Hours of hauling stone. The noise carries, but the room is yours.', effects: [{ wake: 6 }, { reward: 'cache' }, { reward: 'materials' }] }] },
      {
        label: 'Squeeze through the gap',
        requires: { minHealth: 15 },
        outcomes: [{ weight: 1, text: 'It takes skin off you, but you get through.', effects: [{ damage: 3 }, { reward: 'cache' }] }],
      },
      { label: 'Pick over the rubble', outcomes: [{ weight: 1, text: 'Dressed stone and old timber.', effects: [{ reward: 'materials' }] }] },
      {
        label: 'Climb in over the roof',
        requires: { tool: 'picks' },
        outcomes: [{ weight: 1, text: 'The picks bite into the fallen stone, and you go in from above without a sound.', effects: [{ reward: 'cache' }] }],
      },
    ],
  },
  {
    id: 'ruinsBeacon',
    title: 'The beacon',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'A watchtower with a fire-basket on top.',
    text: 'A squat watchtower goes up from this room, and its ladder holds. At the top, an iron fire-basket still has dry wood in it, and beside it, jars of lamp oil sealed with wax.',
    options: [
      { label: 'Light the beacon', outcomes: [{ weight: 1, text: 'The fire roars up and lights the land for miles. Everything for miles sees it too.', effects: [{ wake: 12 }, { reveal: 10 }] }] },
      { label: 'Take the oil', outcomes: [{ weight: 1, text: 'Good oil, and it will burn hot.', effects: [{ card: 'fireFlask' }] }] },
      { label: 'Search the guardroom', outcomes: [{ weight: 1, text: 'The last watch left their kit behind.', effects: [{ reward: 'satchel' }] }] },
    ],
  },
  // ------------------------------------------------------------ hearts
  // The heart of a ruin (data/events.js `heart`): never its first scene, only its last room, so going all
  // the way in leads somewhere. Each pays better than a room on the way, and asks something for it.
  {
    id: 'ruinsHeartStrongroom',
    title: 'The strongroom',
    heart: true,
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'The last door: iron, and still shut.',
    text: 'The innermost room was built to be the last one standing, and it is. An iron door hangs a hand’s width open on a room of shelves. Something in mail sits against the far wall with its head down, and has not moved yet.',
    options: [
      {
        label: 'Go in and take what you came for',
        outcomes: [{ weight: 1, text: 'The door grinds. The head comes up. There is one way out of this room and you are standing in it.', effects: [{ battle: { enemies: ['skeleton'], modifiers: ['cornered'] } }, { reward: 'reliquary' }] }],
      },
      {
        label: 'Reach in for the nearest shelf',
        risk: 'It may hear the door.',
        outcomes: [
          { weight: 2, text: 'Your fingers close on a wrapped bundle. The thing by the wall does not stir.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'The hinge shrieks. It is on its feet before you have your arm back.', effects: [{ wake: 3 }, { battle: { enemies: ['skeleton'], modifiers: ['ambush'] } }, { reward: 'cache' }] },
        ],
      },
      leave('You let the door be. Some things were locked in for a reason.'),
    ],
  },
  {
    id: 'ruinsHeartDrillYard',
    title: 'The drill yard',
    heart: true,
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'An inner court, open to the sky.',
    text: 'At the centre of the place is a yard the walls kept the wind out of. Wooden posts stand in a row, hacked to the grain by people who trained here every morning. A rack by the wall still holds their practice blades.',
    options: [
      { label: 'Work the posts as they did', risk: 'It is not quiet work.', outcomes: [{ weight: 1, text: 'The marks on the posts show you where they struck, and after an hour, why.', effects: [{ wake: 4 }, { reward: 'technique' }] }] },
      { label: 'Go through what you already know, slowly', outcomes: [{ weight: 1, text: 'Out of the wind, with nothing watching, you find the fault you have been carrying.', effects: [{ reward: 'hone' }] }] },
      { label: 'Search the rack and the benches', outcomes: [{ weight: 1, text: 'Most of it is rot. Not all.', effects: [{ reward: 'cache' }] }] },
    ],
  },
  {
    id: 'ruinsHeartCistern',
    title: 'The cistern',
    heart: true,
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Steps going down to still water.',
    text: 'Under the last room a stair goes down to a cistern, roofed in stone and still full. The water is black and clear. Things were lowered into it on chains, long ago, to keep them from whoever came next.',
    options: [
      {
        label: 'Haul up a chain',
        risk: 'The chains are old, and the water is cold.',
        outcomes: [
          { weight: 2, text: 'It comes up hand over hand, streaming, with a sealed box on the end of it.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'The chain parts and takes you in after it. You come out with the box and without your breath.', effects: [{ damage: 5 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Drink, wash, and sit a while', outcomes: [{ weight: 1, text: 'It is the cleanest water you have had since the sanctuary. Nothing down here has been disturbed in a long time, and for an hour neither are you.', effects: [{ heal: 8 }, { wake: -3 }] }] },
      leave('You leave the water as still as you found it.'),
    ],
  },
]);
