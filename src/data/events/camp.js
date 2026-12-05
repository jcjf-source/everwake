/**
 * Camp events (W08; design: docs/EXPLORATION_REWORK.md §6): abandoned camps
 * in every tier. Camps are about food, rest and other people's leftovers;
 * deeper in, about the expedition company that went before (§9.3).
 *
 * Shape and rules: data/events.js. What each effect does in the game:
 * systems/sites.js. Opening a camp raises the Wake by WAKE.site (W06);
 * resting and lingering add more.
 *
 * Writing them: the hint is true but incomplete; each scene asks the
 * player to choose between kinds of thing (a find, health, the map,
 * safety); a gamble says its risk in words; there is always a way to walk off.
 */

const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

export const CAMP_EVENTS = Object.freeze([
  {
    id: 'campColdHearth',
    title: 'The cold hearth',
    sites: ['camp'],
    tiers: ['inner', 'mid'],
    hint: 'A ring of stones and old ash.',
    text: 'A ring of blackened stones, two bedrolls and a woodpile under an oilcloth. Whoever slept here meant to come back.',
    options: [
      { label: 'Go through the bedrolls', outcomes: [{ weight: 1, text: 'Rolled inside one of them, a traveller’s kit.', effects: [{ reward: 'satchel' }] }] },
      { label: 'Light the fire and rest', outcomes: [{ weight: 1, text: 'You sit with the warmth on your face until your hands stop shaking. The land does not sleep while you do.', effects: [{ heal: 8 }, { wake: 6 }] }] },
      { label: 'Take the woodpile', outcomes: [{ weight: 1, text: 'Dry wood, split and stacked. You take as much as you can carry.', effects: [{ items: { wood: 4 } }] }] },
    ],
  },
  {
    id: 'campTrapLine',
    title: 'The trap line',
    sites: ['camp'],
    tiers: ['inner', 'mid'],
    hint: 'Snares strung between the trees.',
    text: 'A trapper’s lean-to, and a line of snares running off into the brush. Something at the far end of the line is thrashing.',
    options: [
      {
        label: 'Walk the line',
        risk: 'Whatever is caught at the end is big, and angry.',
        outcomes: [
          { weight: 2, text: 'Hares and a fox, long dead but still good.', effects: [{ items: { food: 3 } }] },
          { weight: 1, text: 'A boar, half out of the snare. The rest of it comes free as you get close.', effects: [{ battle: { enemies: ['boar'] , modifiers: ['readied'] } }, { items: { food: 4 } }] },
        ],
      },
      { label: 'Strip the lean-to', outcomes: [{ weight: 1, text: 'Cord, stakes and a tin of spare hooks.', effects: [{ reward: 'materials' }] }] },
      leave('You leave the line to whoever set it.'),
    ],
  },
  {
    id: 'campWarmPot',
    title: 'The warm pot',
    sites: ['camp'],
    tiers: ['inner'],
    hint: 'Smoke, and the smell of cooking.',
    text: 'A pot hangs over embers that are still red. Two bowls are set out. Nobody answers when you call.',
    options: [
      {
        label: 'Eat',
        risk: 'You don’t know what is in it.',
        outcomes: [
          { weight: 3, text: 'Rabbit and barley. You eat both bowls.', effects: [{ heal: 7 }] },
          { weight: 1, text: 'It tastes of rabbit, and then of something bitter. Your stomach knots.', effects: [{ heal: 2 }, { damage: 4 }] },
        ],
      },
      {
        label: 'Wait for them to come back',
        risk: 'They may not be glad to see you.',
        outcomes: [
          { weight: 2, text: 'An old man comes back with water. He shares the pot and tells you what he has seen of the land.', effects: [{ wake: 4 }, { heal: 5 }, { reveal: 6 }] },
          { weight: 1, text: 'Nobody comes. In the trees, something has been watching the pot as long as you have.', effects: [{ wake: 4 }, { spawn: 'wolf' }] },
        ],
      },
      { label: 'Take the pot and go', outcomes: [{ weight: 1, text: 'It will keep a day or two.', effects: [{ items: { food: 2 } }] }] },
    ],
  },
  {
    id: 'campTornTents',
    title: 'The torn tents',
    sites: ['camp'],
    tiers: ['mid', 'deep'],
    hint: 'Canvas flapping, and no one inside.',
    text: 'Three tents, slashed open. Packs dragged out and torn. The tracks in the mud are wolf, and they are a day old at most.',
    options: [
      { label: 'Search what was dropped', outcomes: [{ weight: 1, text: 'In the mud by the fire, a satchel the wolves didn’t want.', effects: [{ reward: 'satchel' }] }] },
      {
        label: 'Search every tent',
        risk: 'The wolves may come back while you are inside.',
        outcomes: [
          { weight: 2, text: 'Under a cot, a locked case they never got into.', effects: [{ wake: 2 }, { reward: 'cache' }] },
          { weight: 1, text: 'You are in the last tent when the growling starts.', effects: [{ wake: 2 }, { battle: { enemies: ['wolf', 'wolf'] , modifiers: ['cornered'] } }, { reward: 'cache' }] },
        ],
      },
      leave('You don’t want to meet whatever did this.'),
    ],
  },
  {
    id: 'campLookout',
    title: 'The lookout',
    sites: ['camp'],
    tiers: ['mid', 'deep'],
    hint: 'A camp up on the high ground.',
    text: 'Someone chose this rise for the view: a brass mount for a spyglass is bolted to a rock, and the stores are stacked under a tarpaulin.',
    options: [
      { label: 'Look out from the mount', outcomes: [{ weight: 1, text: 'The glass is gone, but the mount points you at every landmark worth seeing.', effects: [{ reveal: 7 }] }] },
      { label: 'Open the stores', outcomes: [{ weight: 1, text: 'Sealed tins and a well-oiled case.', effects: [{ reward: 'cache' }] }] },
      { label: 'Take your time over both', outcomes: [{ weight: 1, text: 'You map the land and empty the stores. It is a while before you move on.', effects: [{ wake: 5 }, { reveal: 7 }, { reward: 'cache' }] }] },
    ],
  },
  {
    id: 'campCompanyCrates',
    title: 'The company’s crates',
    sites: ['camp'],
    tiers: ['deep'],
    hint: 'Crates stencilled with a company mark.',
    text: 'A camp laid out the way a soldier would: tents in a row, latrine downwind, crates stacked by the fire, each stencilled with the same mark. A logbook lies open on the top crate. The last entry is three words: “Going in tomorrow.”',
    options: [
      { label: 'Open the crates', outcomes: [{ weight: 1, text: 'Field rations, medicine, and a case of tools for work you can’t guess at.', effects: [{ reward: 'cache' }] }] },
      { label: 'Read the logbook', outcomes: [{ weight: 1, text: 'Pages of bearings and sketches. Copied out, they map a good part of the land ahead.', effects: [{ reveal: 9 }] }] },
      {
        label: 'Take everything',
        risk: 'It will take time, and the land is awake here.',
        outcomes: [
          { weight: 2, text: 'You pack what you can and copy the bearings by the last of the light.', effects: [{ wake: 8 }, { reward: 'cache' }, { reveal: 9 }] },
          { weight: 1, text: 'You are still packing when something comes up out of the tents’ shadows.', effects: [{ wake: 8 }, { battle: { enemies: ['skeleton', 'skeleton'] , modifiers: ['ambush'] } }, { reward: 'cache' }, { reveal: 9 }] },
        ],
      },
    ],
  },
  {
    // The run deck: a camp is where you practise, or put a habit down.
    id: 'campPracticePost',
    title: 'The practice post',
    sites: ['camp'],
    tiers: ['inner', 'mid', 'deep'],
    hint: 'A camp with a post driven into the ground.',
    text: 'Someone drove a post into the ground here and hacked at it every morning: it is cut to ribbons at shoulder height. The camp around it is long cold.',
    options: [
      { label: 'Drill against the post', outcomes: [{ weight: 1, text: 'An hour of the same movement, until it stops being something you think about.', effects: [{ reward: 'hone' }] }] },
      { label: 'Sit, and go over how you fight', outcomes: [{ weight: 1, text: 'There are things you do in a fight only because you always have.', effects: [{ reward: 'cut' }] }] },
      { label: 'Search the camp instead', outcomes: [{ weight: 1, text: 'Whoever trained here left in a hurry.', effects: [{ reward: 'satchel' }] }] },
      leave(),
    ],
  },
  {
    id: 'campDrillBook',
    title: 'The company drill book',
    sites: ['camp'],
    tiers: ['mid', 'deep'],
    hint: 'A camp with a book left open on a crate.',
    text: 'On a crate, under a stone to keep the pages down, a book of drawings: the Corran Company’s drill, every guard and cut numbered and named.',
    options: [
      {
        label: 'Read it through by the fire',
        risk: 'A fire, and an hour of it.',
        outcomes: [{ weight: 1, text: 'By the time the fire is low you know one of them well enough to keep.', effects: [{ wake: 4 }, { teach: true }] }],
      },
      { label: 'Take one page to heart', outcomes: [{ weight: 1, text: 'One drawing, studied until you can see it with your eyes shut.', effects: [{ reward: 'technique' }] }] },
      leave(),
    ],
  },
]);
