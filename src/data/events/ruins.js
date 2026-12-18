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
    tell: 'cellar',
    title: 'The cellar stair',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'Steps vanish through a break in the floor.',
    text: 'A line of broken jars leads to a stair in the floor. Cold air comes up between the steps, carrying the smell of old smoke.',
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
    tell: 'sentry',
    title: 'The sentry',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A spear stands upright under the arch.',
    text: 'A skeleton in rusted mail stands under the arch. Its spear is planted between two flagstones. On the sill behind it sits an iron box.',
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
    tell: 'garden',
    title: 'The walled garden',
    sites: ['ruins'],
    tiers: ['inner'],
    hint: 'Sunlight falls on a bed of herbs.',
    text: 'A hole in the roof lets the sun in. Under it a stone bed spills over with herbs. Some you know by their smell. Others glisten as if wet.',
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
    tell: 'well',
    title: 'The dry well',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A glint deep in a dry well.',
    text: 'The stones round the lip of the well are worn smooth. Those below jut out far enough for a boot. A long way down, coins and trinkets catch the light.',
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
    tell: 'offering',
    title: 'The cold altar',
    sites: ['ruins'],
    tiers: ['mid'],
    hint: 'Fresh wax runs down three candles.',
    text: 'Three candles burn on a cold slab. A brass offering bowl stands empty between them. Someone has laid coins and a pendant beside it.',
    options: [
      {
        label: 'Leave a potion in the bowl',
        requires: { items: { healingPotion: 1 } },
        outcomes: [{ weight: 1, text: 'The flames bow towards you, and something you never knew is suddenly plain.', effects: [{ items: { healingPotion: -1 } }, { blueprint: true }] }],
      },
      {
        label: 'Take the offerings beside the bowl',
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
    tell: 'wolf',
    title: 'The trapped wolf',
    sites: ['ruins'],
    tiers: ['inner', 'mid'],
    hint: 'A low growl from under a beam.',
    text: 'A fallen beam pins a grey wolf by one paw. Her eyes follow you. Just past her teeth lies a traveller’s pack, torn open.',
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
    tell: 'seal',
    title: 'The sealed door',
    sites: ['ruins'],
    tiers: ['mid'],
    hint: 'Fresh scratches in a lead seal.',
    text: 'A door without a handle, its seams stopped with lead. Someone has been at the lead with a knife. Muddy prints cross the floor to a loose stone.',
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
        outcomes: [{ weight: 1, text: 'Behind the stone you find a surveyor’s pack. A sketch sewn into the lining shows the hills around this place.', effects: [{ reveal: 4 }, { reward: 'satchel' }] }],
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
    tell: 'vault',
    followUp: true,
    title: 'The vault',
    sites: ['ruins'],
    tiers: ['mid'],
    hint: 'A rusted box beneath a map.',
    text: 'A map of the valley is scratched deep into the plaster. Below it, among the rotten ledgers, sits a strongbox rusted shut.',
    options: [
      { label: 'Prise open the strongbox', outcomes: [{ weight: 1, text: 'The lid gives with a shriek of rust.', effects: [{ reward: 'cache' }] }] },
      { label: 'Copy the map', outcomes: [{ weight: 1, text: 'You copy it line by line. Half the valley is on it.', effects: [{ reveal: 8 }] }] },
      {
        label: 'Take your time over both',
        risk: 'The noise of the box will carry.',
        outcomes: [{ weight: 1, text: 'You finish the copy and wrench the lid free. The shriek of iron carries out through the passage.', effects: [{ reward: 'cache' }, { reveal: 8 }, { wake: 5 }, { spawn: 'skeleton' }] }],
      },
    ],
  },
  {
    id: 'ruinsDrownedChapel',
    tell: 'flood',
    title: 'The drowned chapel',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'Gold shines under the water between the pews.',
    text: 'Black water laps at the pews. A glint of gold marks the sunken altar. High above it, a thread of yellow glass winds through blue hills.',
    options: [
      {
        label: 'Dive for the altar',
        risk: 'The water is very cold, and very dark.',
        outcomes: [
          { weight: 2, text: 'Your hands find it on the second dive.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'You come up gasping, cut on something under the water. But you came up with it.', effects: [{ damage: 6 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Trace the path in the glass', outcomes: [{ weight: 1, text: 'The yellow line is a pilgrims’ way. Each little round of glass marks a place they stopped.', effects: [{ reveal: 8 }] }] },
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
    tell: 'ossuary',
    title: 'The ossuary',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'Skulls in rows, each marked with a closed eye.',
    text: 'A closed eye is cut into the brow of every skull. Between the rows, in little niches, the dead were left their things. An inscription runs over the door.',
    options: [
      {
        label: 'Search the niches',
        risk: 'The dead here were left to keep watch.',
        outcomes: [
          { weight: 1, text: 'The skulls watch you work, and that is all they do.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'Two skulls come loose. The bones in the wall knit themselves together beneath them.', effects: [{ battle: { enemies: ['skeleton', 'skeleton'] } }, { reward: 'cache' }] },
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
    tell: 'rubble',
    title: 'The collapsed hall',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'Through a gap in the rubble, shelves still full.',
    text: 'A fallen column rests across a pile of broken stone. Through a gap beneath it you can see shelves stacked with jars and bundles.',
    options: [
      { label: 'Dig a way through', outcomes: [{ weight: 1, text: 'Hours of hauling stone. The noise carries, but the room is yours.', effects: [{ wake: 6 }, { reward: 'cache' }, { reward: 'materials' }] }] },
      {
        label: 'Squeeze through the gap',
        requires: { minHealth: 15 },
        outcomes: [{ weight: 1, text: 'It takes skin off you, but you get through.', effects: [{ damage: 3 }, { reward: 'cache' }] }],
      },
      { label: 'Pick over the rubble', outcomes: [{ weight: 1, text: 'Dressed stone and old timber.', effects: [{ reward: 'materials' }] }] },
      {
        label: 'Cut handholds in the rubble',
        requires: { tool: 'picks' },
        outcomes: [{ weight: 1, text: 'The picks bite cleanly. A few steps up the broken column bring the top shelf within reach.', effects: [{ reward: 'cache' }] }],
      },
    ],
  },
  {
    id: 'ruinsBeacon',
    tell: 'signal',
    title: 'The signal brazier',
    sites: ['ruins'],
    tiers: ['deep'],
    hint: 'A brazier beneath a valley cast in bronze.',
    text: 'Coals glow beneath a bronze relief of the valley. Fine channels run from the fire into the hills. Sealed jars of oil stand beside the watchmen’s kit.',
    options: [
      { label: 'Stir the coals', outcomes: [{ weight: 1, text: 'One by one the old roads glow red in the bronze. A bell rings in the wall. Far away, another answers.', effects: [{ wake: 12 }, { reveal: 10 }] }] },
      { label: 'Take the oil', outcomes: [{ weight: 1, text: 'Good oil, and it will burn hot.', effects: [{ card: 'fireFlask' }] }] },
      { label: 'Search the watchmen’s kit', outcomes: [{ weight: 1, text: 'The last watch left their kit behind.', effects: [{ reward: 'satchel' }] }] },
    ],
  },
  // ------------------------------------------------------------ hearts
  // The heart occupies the far hall, even when the player walks straight to it.
  // Each pays better than a room on the way, and asks something for it.
  {
    id: 'ruinsHeartStrongroom',
    tell: 'strongroom',
    title: 'The strongroom',
    heart: true,
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'An iron door stands a hand’s width open.',
    text: 'Through the gap in the iron door you can see shelves of wrapped bundles. Something in mail sits against the far wall, head bowed over a sword.',
    options: [
      {
        label: 'Go in and take what you came for',
        outcomes: [{ weight: 1, text: 'The door grinds. The head comes up. A gauntlet closes on the hilt.', effects: [{ battle: { enemies: ['skeleton'], modifiers: ['cornered'] } }, { reward: 'reliquary' }] }],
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
    tell: 'practice',
    title: 'The practice hall',
    heart: true,
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'Three practice posts, hacked to the grain.',
    text: 'The same cut has been struck a thousand times on each of the three oak posts. A rack by the benches still holds the practice blades.',
    options: [
      { label: 'Work the posts as they did', risk: 'It is not quiet work.', outcomes: [{ weight: 1, text: 'The marks on the posts show you where they struck, and after an hour, why.', effects: [{ wake: 4 }, { reward: 'technique' }] }] },
      { label: 'Practise a familiar stroke slowly', outcomes: [{ weight: 1, text: 'Halfway through the stroke you catch your back foot slipping. The next time, you plant it firmly.', effects: [{ reward: 'hone' }] }] },
      { label: 'Search the rack and the benches', outcomes: [{ weight: 1, text: 'Most of it is rot. Not all.', effects: [{ reward: 'cache' }] }] },
    ],
  },
  {
    id: 'ruinsHeartCistern',
    tell: 'cistern',
    title: 'The cistern',
    heart: true,
    sites: ['ruins'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'An iron chain dips into a pool of still water.',
    text: 'A stone cistern fills the middle of the room. The water is clear and very deep. An iron chain runs over the wet rim. It draws tight when you pull.',
    options: [
      {
        label: 'Haul up the chain',
        risk: 'The links are rusted through in places.',
        outcomes: [
          { weight: 2, text: 'It comes up hand over hand, streaming, with a sealed box on the end of it.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'A link parts as the box breaks the surface. You go in after it and come out gasping.', effects: [{ damage: 5 }, { reward: 'reliquary' }] },
        ],
      },
      { label: 'Drink, wash, and sit a while', outcomes: [{ weight: 1, text: 'It is the cleanest water you have had since the sanctuary. Nothing down here has been disturbed in a long time, and for an hour neither are you.', effects: [{ heal: 8 }, { wake: -3 }] }] },
      leave('You leave the water as still as you found it.'),
    ],
  },
]);
