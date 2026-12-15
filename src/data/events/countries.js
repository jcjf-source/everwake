/**
 * The countries' own stories: travel events and site scenes that happen in
 * one country and nowhere else (`countries`, data/countries.js). Shape and
 * rules: data/events.js; what each effect does: systems/sites.js.
 *
 * Each country past the green one has four or more travel events and two
 * site scenes. Between them they hold:
 *  - a fight with the country's own beast, chosen, for something worth it;
 *  - someone met on the way, gone by Surging (`maxWake: 74`);
 *  - a sight of what its lord has done, and which way its lair lies. Two
 *    things said here are true of every world, so keep them true: a lair
 *    stands near the middle of its country (world/poiPlacement.js
 *    placeLairs), and how a lord fights is its pattern
 *    (data/enemies/countryTypes.js);
 *  - in four of them, a scene that waits for a later expedition
 *    (`minExpedition`) and goes on from an earlier one. Which travel events
 *    a world has met is not recorded, so each must also read well alone.
 *
 * A country's border wanders a few hexes over its tier's, so `tiers` names
 * the neighbour too. A scene in a cave or a ruin is `unique`: it is then
 * only ever a place's first scene, never one of its rooms, which each need a
 * picture of their own (ui/iconArt.js).
 */
const one = (text, ...effects) => [{ weight: 1, text, effects }];
const fight = (enemy, ...modifiers) => ({ battle: { enemies: [enemy], ...(modifiers.length ? { modifiers } : {}) } });
const walkOn = (text) => ({ label: 'Walk on', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });
const leave = (text) => ({ label: 'Leave it be', outcomes: [{ weight: 1, ...(text ? { text } : {}), effects: [] }] });

/** Where a story of `country` happens: `GREEN('travel')`. */
const within = (country, ...tiers) => (site) => ({ sites: [site], tiers, countries: [country] });
const GREEN = within('greenwood', 'inner', 'mid');
const EMBER = within('emberwood', 'mid', 'deep');
const MOOR = within('drownmoor', 'mid', 'deep');
const DOWNS = within('barrowdowns', 'mid', 'deep');
const ASH = within('ashlands', 'mid', 'deep');
const PALE = within('palereach', 'mid', 'deep');
const GLOAM = within('gloamwood', 'mid', 'deep');

export const COUNTRY_EVENTS = Object.freeze([
  // ================================================================ the Greenwood (wolves; Greymane)
  {
    id: 'greenBirdsStop',
    title: 'The birds stop',
    ...GREEN('travel'),
    hint: 'The birdsong stops.',
    text: 'The birdsong stops one tree at a time, coming towards you. A wolf crosses the path ahead, grey to the shoulder and in no hurry. She looks at you the way you would look at the weather.',
    options: [
      {
        label: 'Stand still and watch her',
        outcomes: one('She howls, and seems bigger when she has finished. Then she clears a fallen oak in one jump. Guard after the howl, you think.', { wake: 2 }, { reward: 'hone' }),
      },
      {
        label: 'Go after her',
        risk: 'She does not travel alone.',
        outcomes: [
          { weight: 2, text: 'You lose her at the top of a rise. From there you can see where a wolf might go to be left alone.', effects: [{ reveal: 8 }] },
          { weight: 1, text: 'She has left one of hers behind to see who was following.', effects: [fight('wolf', 'ambush'), { reveal: 8 }] },
        ],
      },
      walkOn('It is a good while before anything sings.'),
    ],
  },
  {
    id: 'greenRent',
    title: 'The rent',
    ...GREEN('travel'),
    maxWake: 74,
    hint: 'A sheep tied to a post.',
    text: 'A woman is tying a sheep to a post at the edge of the trees. “Rent,” she says. One a month, and the wolves leave her the rest. She doesn’t look at the sheep while she says it.',
    options: [
      {
        label: 'Wait by the post with a blade',
        outcomes: one('One comes at dusk to collect. The sheep watches the whole thing.', fight('wolf', 'readied'), { reward: 'satchel' }),
      },
      {
        label: 'Leave your own meat instead',
        requires: { items: { food: 2 } },
        outcomes: one('She unties the sheep before you can change your mind. “It goes to the stones,” she says, and shows you the way the rent is dragged.', { items: { food: -2 } }, { reveal: 8 }, { items: { rations: 1 } }),
      },
      walkOn('Behind you, the sheep starts to call.'),
    ],
  },
  {
    id: 'greenDogGraves',
    title: 'The wardens’ dogs',
    unique: true,
    ...GREEN('shrine'),
    hint: 'Small stones in a row, by a larger one.',
    text: 'Behind the shrine is a row of small stones, each with a name. Bramble. Tansy. Old Tom. The wardens buried their dogs here. The last stone says Greymane, and the ground in front of it has never been dug.',
    options: [
      { label: 'Read the big stone', outcomes: one('It marks the round the dogs were walked: hill, stream, stones, home.', { reveal: 7 }) },
      {
        label: 'Lay herbs on the graves',
        requires: { items: { herbs: 1 } },
        outcomes: one('A sprig on each, and one on the empty place. The wood goes quiet, in a good way.', { items: { herbs: -1 } }, { heal: 6 }, { wake: -5 }),
      },
      {
        label: 'Look under the last stone',
        risk: 'Something may be using the space.',
        outcomes: [
          { weight: 2, text: 'A keeper’s bag, put by for a dog that never came back.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'An adder is using the space.', effects: [fight('adder', 'ambush'), { reward: 'satchel' }] },
        ],
      },
    ],
  },

  // ================================================================ the Emberwood (rustantlers; the Red Hart)
  {
    id: 'emberRust',
    title: 'The scraped bark',
    ...EMBER('travel'),
    hint: 'Trees scraped bare.',
    text: 'The trunks are scraped bare to the height of your chest, and stained orange, like iron left out in the rain. You touch one. The stain is still wet.',
    options: [
      { label: 'Wait for what did it', outcomes: one('It comes back to finish the next tree, and finds you there.', fight('rustantler', 'readied'), { reward: 'cache' }) },
      { label: 'Strip the loose bark for salve', outcomes: one('It comes away in long curls. It tastes of nails.', { items: { herbs: 3 } }, { wake: 2 }) },
      walkOn(),
    ],
  },
  {
    id: 'emberDeepLeaves',
    title: 'The deep leaves',
    ...EMBER('travel'),
    hint: 'The path goes under the leaves.',
    text: 'The path goes down into a hollow full of leaves and does not come up again. They are waist deep. Somebody’s hat is lying on top, the right way up.',
    options: [
      {
        label: 'Wade in and feel about',
        risk: 'You won’t see what you are treading on.',
        outcomes: [
          { weight: 2, text: 'No head under the hat. Further down, a pack, dry as the day it was dropped.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'What you took for a branch is an antler, and it stands up.', effects: [fight('rustantler', 'ambush'), { reward: 'cache' }] },
        ],
      },
      { label: 'Go round the hollow', outcomes: one('It takes most of an hour. When you look back, the hat has moved.', { wake: 3 }) },
    ],
  },
  {
    id: 'emberRedStag',
    title: 'The red stag',
    ...EMBER('travel'),
    hint: 'A red shape between the trees.',
    text: 'A long way off between the trunks stands a stag the colour of a live coal. Every tree near it is bare. It moves on a few steps, and the leaves come down there too.',
    options: [
      {
        label: 'Watch it fight a rival',
        outcomes: one('It lowers its head and stands there wide open before it runs. The rival waits too long, strikes as the head comes up, and is thrown over a wall.', { wake: 2 }, { reward: 'hone' }),
      },
      {
        label: 'Follow the bare trees',
        risk: 'It may look round.',
        outcomes: [
          { weight: 2, text: 'They run inward, to the middle of the wood. There is a glow there that is not the sunset.', effects: [{ reveal: 10 }, { wake: 3 }] },
          { weight: 1, text: 'It looks round. Just that. You find you have walked a long way back.', effects: [{ reveal: 5 }, { wake: 6 }] },
        ],
      },
      walkOn('You keep to the trees that still have leaves.'),
    ],
  },
  {
    id: 'emberCharcoal',
    title: 'The charcoal burner',
    ...EMBER('travel'),
    maxWake: 74,
    hint: 'Smoke from a turf mound.',
    text: 'A man sits by a smoking mound of turf with a rake across his knees. He has not lit a fire in this wood for ten years, he says. He just covers them up when he finds them.',
    options: [
      { label: 'Help him rake the mound', outcomes: one('He pays you out of the last one.', { wake: 3 }, { reward: 'materials' }) },
      {
        label: 'Swap herbs for a flask of pitch',
        requires: { items: { herbs: 2 } },
        outcomes: one('He corks it twice and tells you not to run with it.', { items: { herbs: -2 } }, { card: 'fireFlask' }),
      },
      { label: 'Ask about the red stag', outcomes: one('“It beds under a burning oak, right in the middle,” he says, as you might talk of a bad neighbour. He draws you the way in ash.', { reveal: 9 }) },
      walkOn('He lifts the rake an inch. It may be a wave.'),
    ],
  },
  {
    id: 'emberHide',
    title: 'The hunter’s hide',
    unique: true,
    ...EMBER('camp'),
    hint: 'A platform of branches, up in a beech.',
    text: 'A hide of woven branches, high in a beech. Nine notches are cut in the rail, one to an autumn, and beside each a small drawing of a stag. In every drawing it is a little closer.',
    options: [
      {
        label: 'Sit up in it and wait',
        risk: 'Something will come, and it may not be small.',
        outcomes: [
          { weight: 2, text: 'A rustantler, half asleep on its feet, right underneath. You drop.', effects: [fight('rustantler', 'asleep'), { reward: 'cache' }] },
          { weight: 1, text: 'Nothing comes but leaves. By morning you know every path to the middle of the wood.', effects: [{ wake: 4 }, { reveal: 10 }] },
        ],
      },
      { label: 'Go through her stores', outcomes: one('Wax, cord, dried meat. You leave her enough for a tenth autumn.', { reward: 'satchel' }) },
      { label: 'Study the nine drawings', outcomes: one('She had worked out where to stand. It took her until the seventh.', { reward: 'technique' }) },
    ],
  },
  {
    id: 'emberSweptStone',
    title: 'The swept stone',
    ...EMBER('shrine'),
    hint: 'A shrine with a broom against it.',
    text: 'Someone has been sweeping the leaves off this stone, and has gone, and left the broom. While you stand there three more come down. They land face up.',
    options: [
      { label: 'Sweep it and read it', outcomes: one('Under the leaves, the wood as it was when it was green.', { reveal: 8 }) },
      { label: 'Keep sweeping until dark', outcomes: one('For a little while, near the end, nothing falls.', { heal: 4 }, { wake: -6 }) },
      {
        label: 'Dig down to its foot',
        risk: 'You will have your back to the wood.',
        outcomes: [
          { weight: 1, text: 'Seven feet of leaves, then a step, then a box on the step.', effects: [{ wake: 4 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'You are in to the shoulders when you hear hooves.', effects: [{ wake: 4 }, fight('rustantler', 'cornered'), { reward: 'reliquary' }] },
        ],
      },
    ],
  },
  {
    // Goes on from the hide (emberHide): the hunter herself, some autumns on.
    id: 'emberEleventhAutumn',
    title: 'The eleventh autumn',
    minExpedition: 3,
    ...EMBER('travel'),
    maxWake: 74,
    hint: 'Someone sitting very still under a beech.',
    text: 'A woman sits against a beech with a broken spear across her knees. There are eleven notches in the shaft, one for each autumn she has hunted the red stag. “Nearly,” she says. Her arm is broken too.',
    options: [
      {
        label: 'Set her arm',
        requires: { items: { herbs: 2 } },
        outcomes: one('She talks all the way through it: how to stand, when to strike. She has had eleven years to get it right.', { items: { herbs: -2 } }, { teach: true }),
      },
      { label: 'Finish what she was trailing', outcomes: one('Not the red one. One of his. It is hurt, and in a very bad mood.', fight('rustantler', 'readied'), { reward: 'cache' }) },
      { label: 'Ask where she found him', outcomes: one('She points with the good arm. “Same place, in the middle. He’s always home. It’s me that has to walk.”', { reveal: 10 }) },
      walkOn('She is cutting a twelfth notch when you look back.'),
    ],
  },

  // ================================================================ the Drownmoor (mirelurks; Old Sallow)
  {
    id: 'moorHummocks',
    title: 'One too many',
    ...MOOR('travel'),
    hint: 'Hummocks across black water.',
    text: 'There are eight mossy hummocks between you and dry ground. You look down to tighten a strap. There are nine.',
    options: [
      { label: 'Strike the new one first', outcomes: one('It opens its eyes. It had thought it was doing rather well.', fight('mirelurk', 'readied'), { reward: 'cache' }) },
      {
        label: 'Cross by the eight you know',
        risk: 'If you counted right.',
        outcomes: [
          { weight: 2, text: 'You counted right. The ninth watches you go by.', effects: [] },
          { weight: 1, text: 'You did not.', effects: [{ damage: 3 }, fight('mirelurk', 'ambush'), { reward: 'satchel' }] },
        ],
      },
      { label: 'Wade round them all', outcomes: one('Cold to the chest, and slow. Nothing follows that you can see.', { wake: 4 }) },
    ],
  },
  {
    id: 'moorPlankRoad',
    title: 'The plank road',
    ...MOOR('travel'),
    hint: 'Planks laid over the water.',
    text: 'A road of planks runs out over the black water, with a name cut in each one. Further out, the names get newer.',
    options: [
      { label: 'Walk it to the end', outcomes: one('It ends at a blank plank, and a view over the middle of the moor. One willow stands there by itself. There is no wind, and it is moving.', { reveal: 10 }, { wake: 4 }) },
      { label: 'Lift a few for timber', outcomes: one('Good oak, hardly rotten. You pick names you can’t read.', { items: { wood: 5 } }, { wake: 2 }) },
      walkOn('You go round by the reeds.'),
    ],
  },
  {
    id: 'moorEelWoman',
    title: 'The eel-woman',
    ...MOOR('travel'),
    maxWake: 74,
    hint: 'A flat boat, and someone poling it.',
    text: 'A flat boat slides out of the reeds. The woman poling it looks you over. “I’m not stopping,” she says, not stopping. “Get in or don’t.”',
    options: [
      { label: 'Get in', outcomes: one('She keeps well wide of the middle. “A tree went down in there,” she says. “It got up again. That’s Old Sallow. We don’t say it twice.” She lets you off where you got on.', { reveal: 10 }) },
      {
        label: 'Swap herbs for eels',
        requires: { items: { herbs: 1 } },
        outcomes: one('They are still moving. “That’s how you know,” she says.', { items: { herbs: -1 } }, { items: { food: 4 } }),
      },
      { label: 'Ask how you would kill Old Sallow', outcomes: one('“It goes under before it grabs. Don’t waste your arm on it then. Put something between you and it.” She throws you a stone with a hole in it.', { card: 'wardStone' }) },
      walkOn('The reeds close up behind her.'),
    ],
  },
  {
    id: 'moorThornScrap',
    title: 'The boot in the moss',
    ...MOOR('travel'),
    hint: 'A boot, and a scrap of paper.',
    text: 'A boot stands upright in the moss. On a thorn beside it hangs a scrap of paper in a cramped hand: half a bearing, half a word. The boot is laced.',
    options: [
      { label: 'Read the scrap', outcomes: one('It was torn from something longer. The rest was carried on, and you can see which way.', { lead: 'tornPage' }, { reveal: 4 }) },
      {
        label: 'Pull up the boot',
        risk: 'It is heavier than a boot.',
        outcomes: [
          { weight: 2, text: 'He comes up as far as the belt. The purse on it is still shut.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'Something has hold of the other end.', effects: [fight('mirelurk', 'ambush'), { reward: 'cache' }] },
        ],
      },
      walkOn(),
    ],
  },
  {
    id: 'moorBreath',
    title: 'The moor breathes out',
    ...MOOR('travel'),
    minWake: 25,
    hint: 'The moss lifts.',
    text: 'The moss lifts under your feet, a hand’s breadth, for as far as you can see. Then it sinks, and the air fills with a smell like the bottom of a vase.',
    options: [
      { label: 'Run for clean air', outcomes: one('You run until you can see straight. For some of it you were running in a circle.', { damage: 4 }) },
      { label: 'Lie flat until it breathes in', outcomes: one('It takes a long time. Whatever is down there has big lungs, and now it has smelled you.', { wake: 6 }) },
      {
        label: 'Put on the mask and gather',
        requires: { tool: 'mask' },
        outcomes: one('Things open in that air that stay shut in any other. You fill a bag.', { items: { herbs: 4, mirefogSample: 1 } }),
      },
    ],
  },
  {
    id: 'moorStiltCamp',
    title: 'The camp on stilts',
    ...MOOR('camp'),
    hint: 'A hut on legs, with its ladder up.',
    text: 'A hut on four long legs, the ladder drawn up after it. You hook it down with a branch. The rungs are wet. The floor inside is wet too, as far as the bed.',
    options: [
      {
        label: 'Search it, bed and all',
        risk: 'The wet stops at the bed.',
        outcomes: [
          { weight: 2, text: 'Nothing under it but a case, pushed as far back as it would go.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'It is under the bed. It has been there since it ate the last one.', effects: [fight('mirelurk', 'cornered'), { reward: 'reliquary' }] },
        ],
      },
      { label: 'Draw up the ladder and sleep', outcomes: one('All night something walks round the legs of the hut and tries each one. They hold.', { heal: 10 }, { wake: 6 }) },
      { label: 'Read the marks on the wall', outcomes: one('He kept a chart of where not to go. It is a good chart.', { reveal: 9 }) },
      leave('You hang the ladder back where it was.'),
    ],
  },
  {
    id: 'moorChain',
    title: 'The chain',
    ...MOOR('chest'),
    hint: 'A chain, going down into the water.',
    text: 'A chain runs from a post down into the black water. You give it a pull. There is a chest on the end, by the weight. After a moment, something gives it a pull back.',
    options: [
      {
        label: 'Haul it in',
        risk: 'You may land both.',
        outcomes: [
          { weight: 1, text: 'It lets go all at once. You sit down hard with a chest in your lap.', effects: [{ damage: 2 }, { reward: 'cache' }] },
          { weight: 1, text: 'It does not let go. It climbs.', effects: [fight('mirelurk'), { reward: 'reliquary' }] },
        ],
      },
      {
        label: 'Throw some food in first',
        requires: { items: { food: 2 } },
        outcomes: one('The chain goes slack. You have the chest up and open while the water is still busy.', { items: { food: -2 } }, { reward: 'cache' }),
      },
      leave('You let it have the last pull.'),
    ],
  },

  // ================================================================ the Barrow Downs (wights; the Barrow King)
  {
    id: 'downsOpenMound',
    title: 'The open mound',
    ...DOWNS('travel'),
    hint: 'A mound with its door open.',
    text: 'The turf on this mound has been pushed outward. Inside, a few steps go down to a stone bed, made up, with the blanket turned back.',
    options: [
      {
        label: 'Go down and look',
        risk: 'Whoever sleeps here is up, not gone.',
        outcomes: [
          { weight: 1, text: 'Nobody home. He was buried with more than he needed.', effects: [{ reward: 'cache' }] },
          { weight: 1, text: 'The light goes from the door. He has come back, and he is standing in it.', effects: [fight('wight', 'cornered', 'dark'), { reward: 'reliquary' }] },
        ],
      },
      {
        label: 'Wall up the door',
        requires: { items: { stone: 2 } },
        outcomes: one('You are packing up when somebody knocks on it, twice, from the outside, and then goes away.', { items: { stone: -2 } }, { wake: -6 }),
      },
      walkOn(),
    ],
  },
  {
    id: 'downsKneeling',
    title: 'The kneeling stones',
    ...DOWNS('travel'),
    hint: 'Two lines of low stones.',
    text: 'Two lines of stones run off across the heather, each about as tall as someone kneeling. Close to, each of them is someone kneeling.',
    options: [
      { label: 'Walk between them', outcomes: one('They all face the middle of the Downs, where one mound stands higher than the rest. Near the end there is a gap in the line, about your width.', { reveal: 10 }, { wake: 4 }) },
      { label: 'Stand on one and shout', outcomes: one('Something comes out of the heather and tells you to kneel. You don’t.', fight('wight', 'readied'), { reward: 'cache' }) },
      walkOn('You go by, standing as straight as you can.'),
    ],
  },
  {
    id: 'downsShepherd',
    title: 'The shepherd',
    ...DOWNS('travel'),
    maxWake: 74,
    hint: 'A woman with a crook, and no sheep.',
    text: 'A woman with a crook asks if you can see her sheep. You can’t. “Good,” she says. “Forty of them, and you only see the ones that are his.” She has not eaten today.',
    options: [
      {
        label: 'Share your food, and ask who he is',
        requires: { items: { food: 1 } },
        outcomes: one('“First king there was. He holds his sword up and waits for you to hit him. Don’t. Wait until he swings.” She shows you which hill is his, and gives you half a cheese.', { items: { food: -1 } }, { reveal: 8 }, { items: { rations: 2 } }),
      },
      {
        label: 'Mind the flock for an hour',
        risk: 'You won’t know if one goes missing.',
        outcomes: [
          { weight: 2, text: 'You count nothing, carefully, until she comes back. She counts it too, and pays you.', effects: [{ wake: 2 }, { reward: 'satchel' }] },
          { weight: 1, text: 'After half an hour you can see one. Then you can see what is leading it.', effects: [fight('wight'), { reward: 'cache' }] },
        ],
      },
      walkOn('She thanks you for not seeing anything.'),
    ],
  },
  {
    id: 'downsHorn',
    title: 'The horn under the hill',
    ...DOWNS('travel'),
    minWake: 25,
    hint: 'A horn, a long way down.',
    text: 'A horn sounds, not far off and a long way down. One after another, from every mound in sight, something answers it.',
    options: [
      { label: 'Stand still and bow your head', outcomes: one('You feel them go by on both sides. One stops, and straightens your collar.', { wake: 6 }) },
      { label: 'Run for the high ground', outcomes: one('You fall twice on the way up. From the top you can see where they were going.', { damage: 4 }, { reveal: 7 }) },
      { label: 'Shout back', outcomes: one('There is a silence. Then one of them is sent to see who said that.', fight('wight', 'readied'), { reward: 'cache' }) },
    ],
  },
  {
    id: 'downsDiggers',
    title: 'The diggers’ camp',
    unique: true,
    ...DOWNS('camp'),
    hint: 'Spades, and a lot of turned earth.',
    text: 'Five bedrolls, five spades, and a list of mounds with a line through each. The last on the list is only HIS, with no line through it. Nobody has slept here for some nights.',
    options: [
      {
        label: 'Take what they dug up',
        risk: 'The owners may want it too.',
        outcomes: [
          { weight: 1, text: 'Five sacks, tied and labelled for sale. You take the best of one.', effects: [{ reward: 'reliquary' }] },
          { weight: 1, text: 'One of the bedrolls has somebody in it after all. He would like his things back.', effects: [fight('wight', 'ambush'), { reward: 'reliquary' }] },
        ],
      },
      { label: 'Copy their list', outcomes: one('Every mound round here, what was in it, and an arrow to the one they were saving for last.', { reveal: 10 }) },
      { label: 'Bury the sacks again', outcomes: one('It takes you half the day. When you put the spade down, so does the wind.', { damage: 2 }, { wake: -10 }) },
    ],
  },
  {
    id: 'downsStruckNames',
    title: 'The struck names',
    ...DOWNS('shrine'),
    hint: 'A stone, with every line but one crossed out.',
    text: 'The wardens cut a name here for each mound they closed. All but one have been crossed out since, each in a different hand. They seem to have come and done it themselves.',
    options: [
      { label: 'Read what is under the scratches', outcomes: one('A list of the dead, with directions.', { reveal: 8 }) },
      { label: 'Cut the first name in again', outcomes: one('It takes an hour and ruins the point of your knife. Somewhere a door shuts.', { wake: -6 }) },
      {
        label: 'Cross out the last one',
        outcomes: one('You have hardly finished when he comes to see about it. He has brought his things.', { wake: 4 }, fight('wight', 'hallowed'), { reward: 'reliquary' }),
      },
    ],
  },
  {
    // Goes on from the diggers' camp (downsDiggers): the last of the five.
    id: 'downsFifthDigger',
    title: 'The fifth digger',
    minExpedition: 3,
    ...DOWNS('travel'),
    maxWake: 74,
    hint: 'Earth flying out of a hole.',
    text: 'A man is filling in a barrow from the inside. There were five of them, he says, and they took a cup. “It has to be put back by whoever took it.” He has put it back. He goes on shovelling.',
    options: [
      { label: 'Help him fill it in', outcomes: one('You work until only his hand is showing. It waves, or it lets go of the shovel. The Downs are quieter for it.', { damage: 2 }, { wake: -10 }) },
      { label: 'Pull him out', outcomes: one('Something has him by the ankles, and it comes out too.', fight('wight', 'readied'), { reward: 'reliquary' }) },
      { label: 'Ask what the King did', outcomes: one('“He let me hit first,” the man says. “All that way down, and I hit first.” He shows you what came back.', { reward: 'technique' }) },
      walkOn('The earth keeps flying out, a little slower.'),
    ],
  },

  // ================================================================ the Ashen Waste (cinderlings; the Kilnheart)
  {
    id: 'ashWarmGround',
    title: 'Warm ground',
    ...ASH('travel'),
    hint: 'The ground is warm.',
    text: 'The ground here is soft and grey, and as warm as a loaf. Your bootprints glow a little, then go out.',
    options: [
      {
        label: 'Bake something in it',
        requires: { items: { food: 1 } },
        outcomes: one('The first hot meal in days. It tastes faintly of somebody’s house.', { items: { food: -1 } }, { heal: 10 }),
      },
      {
        label: 'Dig down to the heat',
        risk: 'Something may be keeping it warm.',
        outcomes: [
          { weight: 1, text: 'A seam of coal, still burning, and things worth having baked into the side of it.', effects: [{ damage: 2 }, { card: 'fireFlask' }, { reward: 'materials' }] },
          { weight: 1, text: 'You have dug up its back.', effects: [fight('cinderling', 'ambush'), { reward: 'cache' }] },
        ],
      },
      walkOn('You keep moving, for the sake of your soles.'),
    ],
  },
  {
    id: 'ashWalkers',
    title: 'The people of ash',
    ...ASH('travel'),
    hint: 'Figures on the road, not moving.',
    text: 'People are standing all along the way: a family, a handcart, a dog. They are ash, right through. Any wind would have had them by now. There has been no wind here since.',
    options: [
      { label: 'Look where they are looking', outcomes: one('Towards the middle of the waste. Something tall stands there against its own glow. It bends, picks something up, and puts it in its chest.', { reveal: 10 }, { wake: 4 }) },
      {
        label: 'Search the handcart',
        risk: 'They will not stand a knock.',
        outcomes: [
          { weight: 2, text: 'They had packed for a long trip, and packed well.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'You brush against the dog. When the ash settles, something else is sitting where it was.', effects: [fight('cinderling', 'ambush'), { reward: 'cache' }] },
        ],
      },
      walkOn('You go round them with your breath held.'),
    ],
  },
  {
    id: 'ashStoker',
    title: 'The stoker',
    ...ASH('travel'),
    maxWake: 74,
    hint: 'A man with a shovel, walking.',
    text: 'A man black from head to foot comes along the way with a shovel on his shoulder. He is off shift, he says. He asks you what year it is, and then says not to tell him.',
    options: [
      {
        label: 'Give him a ration',
        requires: { items: { rations: 1 } },
        outcomes: one('He eats it, tin and all. “When it draws breath the door’s open,” he says. “Hit it then. After that, be somewhere else.” He gives you what was in his pocket.', { items: { rations: -1 } }, { card: 'thunderstone' }),
      },
      { label: 'Ask where he works', outcomes: one('He draws it for you with the shovel: one door, in the middle, and everything else leading there.', { reveal: 10 }) },
      walkOn('“Mind the step,” he says. There isn’t one.'),
    ],
  },
  {
    id: 'ashCompanyStake',
    title: 'A stake in the ash',
    ...ASH('travel'),
    hint: 'A stake, charred down one side.',
    text: 'A surveyor’s stake, charred down one side, with the Corran Company’s mark burned into the other. Below it, someone has scratched DON’T STOP HERE.',
    options: [
      { label: 'Take its bearing', outcomes: one('It points at something they hid: the second cairn, past the dead water. They were still planning to come back.', { lead: 'companyCache' }, { reveal: 4 }) },
      {
        label: 'Stop here, and dig',
        risk: 'It does say not to.',
        outcomes: [
          { weight: 1, text: 'A case, too hot to carry when they left it. It has cooled since.', effects: [{ wake: 3 }, { reward: 'cache' }] },
          { weight: 1, text: 'You find the reason first.', effects: [{ wake: 3 }, fight('cinderling', 'ambush'), { reward: 'cache' }] },
        ],
      },
      walkOn('You do as it says.'),
    ],
  },
  {
    id: 'ashRisingFall',
    title: 'The ash goes up',
    ...ASH('travel'),
    minWake: 25,
    hint: 'Ash, falling the wrong way.',
    text: 'The ash begins to lift off the ground, slowly, all of it, as if somewhere a very large flue had been opened. It is getting hard to see, and harder to breathe.',
    options: [
      { label: 'Cover your face and push on', outcomes: one('You come out of it coughing grey. Some of the burns have the shape of fingers.', { damage: 5 }) },
      { label: 'Dig in until it stops', outcomes: one('It takes hours. Then the flue shuts and it all comes down again, everywhere but on you. You show up very well.', { wake: 7 }) },
      {
        label: 'Put on the mask and look',
        requires: { tool: 'mask' },
        outcomes: one('With the ash off it, the ground shows everything it was covering.', { reveal: 8 }, { reward: 'materials' }),
      },
    ],
  },
  {
    id: 'ashGlassCave',
    title: 'The glass cave',
    unique: true,
    ...ASH('cave'),
    hint: 'A cave that shines a little, inside.',
    text: 'The sand ran in here when it was hot, and set. The floor is black glass, thick and clear. A yard down, a man is lying on his back with a box in his arms, looking up at you.',
    options: [
      {
        label: 'Break through to the box',
        risk: 'Glass cuts, and it rings.',
        outcomes: [
          { weight: 2, text: 'He keeps his eyes on you all the way down. The box is whole.', effects: [{ damage: 4 }, { wake: 5 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'It rings like a bell. At the back of the cave, something warm comes out of the wall to look.', effects: [{ damage: 3 }, { wake: 5 }, fight('cinderling', 'dark'), { reward: 'reliquary' }] },
        ],
      },
      { label: 'Gather the loose glass', outcomes: one('It breaks clean. Ground up in oil, it would put an edge on anything.', { items: { stone: 3 } }, { card: 'keenOil' }) },
      { label: 'Lie down above him a while', outcomes: one('The floor is warm. You sleep better than you expected to, face to face.', { heal: 10 }, { wake: 3 }) },
      leave('You walk out round the edge of him.'),
    ],
  },
  {
    id: 'ashHotChest',
    title: 'The chest that did not burn',
    ...ASH('chest'),
    hint: 'One whole thing, where all else is ash.',
    text: 'Everything round it burned. The chest did not. A closed eye is stamped on its lid, and the iron is still a dull red, as it must have been for years.',
    options: [
      { label: 'Lift the lid with your hands', outcomes: one('You get it open. It takes both hands, and some of both hands.', { damage: 6 }, { reward: 'reliquary' }) },
      {
        label: 'Pour still water on it',
        requires: { items: { stillwaterSample: 1 } },
        outcomes: one('No steam, no hiss. It just stops being hot, as if it had been told.', { items: { stillwaterSample: -1 } }, { wake: -4 }, { reward: 'reliquary' }),
      },
      { label: 'Sit and wait for it to cool', outcomes: one('It is dark before you can touch it. The best of what was inside has cooked.', { wake: 8 }, { reward: 'cache' }) },
      leave('You warm your hands at it, and go.'),
    ],
  },

  // ================================================================ the Pale Reach (rime-wolves; Old Winter)
  {
    id: 'paleOneSet',
    title: 'The one set of tracks',
    ...PALE('travel'),
    hint: 'Tracks, each as wide as a hearth.',
    text: 'A bear’s tracks cross your way, each as wide as a hearthstone. It has snowed since they were made, and not in them.',
    options: [
      { label: 'Follow them a while', outcomes: one('They go inward, and they never hurry. From a rise you see where they are going: a white hill in the middle of the Reach, with a hole in it, breathing.', { reveal: 10 }, { wake: 4 }) },
      { label: 'Stand in one', outcomes: one('It is warm. You stay until you can feel your feet, and a little after.', { heal: 8 }, { wake: 3 }) },
      walkOn('You step over them, not in them.'),
    ],
  },
  {
    id: 'paleFrozenFire',
    title: 'The frozen fire',
    ...PALE('travel'),
    hint: 'A fire that does not flicker.',
    text: 'A man sits holding his hands out to a fire. The flames are ice, every one of them, with the light still in. So is he.',
    options: [
      { label: 'Snap off a flame and cork it', outcomes: one('It is cold in the bottle. You think it will remember, if you throw it hard enough.', { wake: 3 }, { card: 'fireFlask' }) },
      {
        label: 'Ease the pack off his back',
        risk: 'Sound carries out here.',
        outcomes: [
          { weight: 2, text: 'It comes away with a crack. He does not seem to mind.', effects: [{ reward: 'satchel' }] },
          { weight: 1, text: 'It comes away with a crack. Not far off, something sits up.', effects: [{ spawn: 'rimewolf' }, { reward: 'satchel' }] },
        ],
      },
      { label: 'Sit down across from him', outcomes: one('It makes no sense, but you get up warmer.', { heal: 5 }, { wake: -2 }) },
      walkOn(),
    ],
  },
  {
    id: 'paleSledge',
    title: 'The sledge',
    ...PALE('travel'),
    maxWake: 74,
    hint: 'A loaded sledge, and one person with it.',
    text: 'A woman is walking beside a loaded sledge. Ahead of it, six harnesses are stretched out tight over the snow with nothing in them. “The dogs are tired,” she says.',
    options: [
      { label: 'Help them pull', outcomes: one('She pays in stores. One of the harnesses leans against your leg the whole way.', { wake: 4 }, { damage: 2 }, { reward: 'cache' }) },
      { label: 'Ask about the tracks', outcomes: one('“Old Winter’s. He puts his ice on before he puts his claws out. Let him. Save yourself for the claws.” She shows you the ways that go round him.', { reveal: 9 }) },
      walkOn('She clicks her tongue, and the harnesses pull.'),
    ],
  },
  {
    id: 'paleWaiting',
    title: 'Sitting in the snow',
    ...PALE('travel'),
    minWake: 25,
    hint: 'Pale shapes, sitting down.',
    text: 'There have been wolves round you since noon, white on white, sitting down. When you walk they get up and walk. They aren’t hunting. They are waiting for you to lie down.',
    options: [
      { label: 'Walk at the biggest one', outcomes: one('This has not happened to it before. The others stay sitting, to see.', fight('rimewolf', 'readied'), { reward: 'cache' }) },
      {
        label: 'Feed them',
        requires: { items: { food: 2 } },
        outcomes: one('They share it out very fairly. Then there are only their prints.', { items: { food: -2 } }, { wake: -3 }),
      },
      {
        label: 'Keep walking, all night',
        risk: 'You must not sit down.',
        outcomes: [
          { weight: 2, text: 'In the morning there is one left. It looks at you, and goes home.', effects: [{ wake: 5 }] },
          { weight: 1, text: 'You only stopped to fix a boot.', effects: [{ damage: 4 }, fight('rimewolf', 'ambush')] },
        ],
      },
    ],
  },
  {
    id: 'paleIceCamp',
    title: 'The camp under the ice',
    unique: true,
    ...PALE('camp'),
    hint: 'Tents, but lower than they should be.',
    text: 'You are standing on it before you see it: three tents, a kettle, a row of boots, a yard down, as clear as through a window. The crates have the Corran Company’s mark. The steam from the kettle has frozen too.',
    options: [
      {
        label: 'Light a fire on top',
        requires: { items: { wood: 3 } },
        outcomes: one('It goes down slowly, and you go down with it. You take what you came for before it shuts.', { items: { wood: -3 } }, { wake: 5 }, { reward: 'reliquary' }, { reward: 'satchel' }),
      },
      {
        label: 'Hack down to the crates',
        risk: 'It is loud, and it is thin in places.',
        outcomes: [
          { weight: 2, text: 'Your hands are raw, but you get an arm in.', effects: [{ damage: 3 }, { wake: 5 }, { reward: 'cache' }] },
          { weight: 1, text: 'You get an arm in. Then the rest of you.', effects: [{ damage: 7 }, { wake: 5 }, { reward: 'cache' }] },
        ],
      },
      { label: 'Copy the map on the crate', outcomes: one('You lie on the ice and copy it through. They had drawn a ring round the middle of the Reach, and written NO.', { reveal: 10 }) },
      leave('You walk off the edge of it, softly.'),
    ],
  },
  {
    id: 'paleBreathingCave',
    title: 'The breathing cave',
    unique: true,
    ...PALE('cave'),
    hint: 'Steam from a hole in the snow.',
    text: 'Warm air comes out of the cave, and then, after a while, goes in again. The snow has melted in a half circle round the mouth, and grass is growing there.',
    options: [
      { label: 'Sleep in the half circle', outcomes: one('You sleep in time with it. It is the best night you have had since you set out.', { heal: 12 }, { wake: 4 }) },
      {
        label: 'Go in between two breaths',
        risk: 'Something in there is asleep. Something may not be.',
        outcomes: [
          { weight: 2, text: 'You put your hand on a box, and on a wall, and the wall moves. You leave with the box.', effects: [{ wake: 3 }, { reward: 'reliquary' }] },
          { weight: 1, text: 'A wolf has had the same idea about the warm, and was here first.', effects: [fight('rimewolf', 'dark'), { reward: 'reliquary' }] },
        ],
      },
      {
        label: 'Shine the lantern in',
        requires: { tool: 'lantern' },
        outcomes: one('A hot spring, with a traveller’s stores beside it. The breath isn’t the spring’s. It comes up through the floor, from under the whole Reach.', { items: { herbs: 3 } }, { reward: 'reliquary' }),
      },
    ],
  },
  {
    // Goes on from the one set of tracks (paleOneSet).
    id: 'paleSecondSet',
    title: 'The second set',
    minExpedition: 4,
    ...PALE('travel'),
    hint: 'Two sets of tracks.',
    text: 'Two sets of tracks cross the snow. One is the great bear’s. The other walks beside it, close, like a friend: boots, about your size. You have not been this way.',
    options: [
      { label: 'Put your foot in the print', outcomes: one('It fits. For a moment you know exactly how the bear moves, and that you were not afraid of it.', { wake: 4 }, { reward: 'technique' }) },
      { label: 'Follow the boots', outcomes: one('They stop dead at a pack in the snow, strapped the way you strap yours. A wolf is sitting by it like a dog.', fight('rimewolf', 'readied'), { reward: 'reliquary' }) },
      { label: 'Brush them out', outcomes: one('You work backwards for half a mile. It feels like good manners.', { damage: 2 }, { wake: -8 }) },
      walkOn('You try to walk with a different step.'),
    ],
  },

  // ================================================================ the Gloamwood (gloamcaps; the Pale Moth)
  {
    id: 'gloamRing',
    title: 'The ring with a gap',
    ...GLOAM('travel'),
    hint: 'Pale caps, in a ring.',
    text: 'Glowing caps grow in a ring across the path, knee high, with one gap in it. Then the gap closes. One of them is not rooted.',
    options: [
      { label: 'Hit the one that moved', outcomes: one('It stands up out of the ground, with most of the ground.', fight('gloamcap', 'readied'), { reward: 'cache' }) },
      {
        label: 'Step inside the ring',
        risk: 'You have heard about rings.',
        outcomes: [
          { weight: 2, text: 'You sit down for a minute. When you get up you feel very well, and there is moss on your boots.', effects: [{ heal: 10 }, { wake: 6 }] },
          { weight: 1, text: 'You sit down for a minute. You are woken by something leaning over you to see if you are done.', effects: [{ heal: 4 }, fight('gloamcap', 'ambush'), { reward: 'satchel' }] },
        ],
      },
      { label: 'Pick the small ones', outcomes: one('They go on glowing in the bag. They go on growing, too.', { items: { herbs: 4 } }, { wake: 2 }) },
      walkOn('You go round. It turns to watch you.'),
    ],
  },
  {
    id: 'gloamLean',
    title: 'Every light leans',
    ...GLOAM('travel'),
    hint: 'Lights, all leaning one way.',
    text: 'Every light in the wood is leaning the same way, like grass in wind. You hold up your own, and the flame leans too.',
    options: [
      { label: 'Go a little way with the lean', outcomes: one('It leads to the middle of the wood. Far off between the stalks, something as wide as a barn door opens, and closes, and opens.', { reveal: 10 }, { wake: 4 }) },
      { label: 'Swing your light in a circle', outcomes: one('One of the others comes to see who is calling.', fight('wisp', 'readied'), { reward: 'cache' }) },
      { label: 'Cover it and go by feel', outcomes: one('You walk into a good many things. Nothing walks into you.', { damage: 2 }, { wake: -5 }) },
    ],
  },
  {
    id: 'gloamLampSeller',
    title: 'The lamp-seller',
    ...GLOAM('travel'),
    maxWake: 74,
    hint: 'A tray of lamps, none of them lit.',
    text: 'A girl with a tray of little lamps round her neck asks if you would like to buy one. None of them are lit. “Oh, you don’t light them,” she says. “It comes to them.”',
    options: [
      {
        label: 'Buy one for some herbs',
        requires: { items: { herbs: 2 } },
        outcomes: one('She wipes it on her sleeve first. It is full to the brim, and it would throw well.', { items: { herbs: -2 } }, { card: 'lampOil' }, { items: { rations: 1 } }),
      },
      { label: 'Ask what comes to them', outcomes: one('“The Moth. It wraps up tight and drinks the light, and then it burns you.” She says it like a skipping rhyme. Then she shows you where not to go, which is the middle.', { reveal: 9 }) },
      walkOn('When you look back there is the tray, and the dark under it.'),
    ],
  },
  {
    id: 'gloamDust',
    title: 'Dust',
    ...GLOAM('travel'),
    minWake: 25,
    hint: 'Pale dust, coming down.',
    text: 'Pale dust starts to come down, though nothing is moving above you. Where it lands your sleeve begins to glow. You can be seen from a long way off now, and something is looking.',
    options: [
      { label: 'Scrub it off with wet leaves', outcomes: one('It comes off, and so does some of you.', { damage: 5 }) },
      { label: 'Run, shining', outcomes: one('Every light in the wood turns to watch you pass.', { wake: 7 }) },
      {
        label: 'Put on the mask and collect it',
        requires: { tool: 'mask' },
        outcomes: one('You hold out a cloth until it is full. You try a pinch on your tongue, and can’t feel your tongue.', { wake: 3 }, { card: 'sleepDust' }, { items: { hollowLightSample: 1 } }),
      },
    ],
  },
  {
    id: 'gloamCapHouse',
    title: 'The house in the cap',
    ...GLOAM('camp'),
    hint: 'A door, in something that is not a tree.',
    text: 'Someone cut a door in a cap as big as a chapel, and lived in it: bed, shelf, chimney. Since they left it has been healing. The door is half as wide as it was.',
    options: [
      {
        label: 'Squeeze in and clear the shelf',
        risk: 'The door is still closing.',
        outcomes: [
          { weight: 2, text: 'You come out sideways, with your arms full.', effects: [{ items: { herbs: 2 } }, { reward: 'cache' }] },
          { weight: 1, text: 'The chimney turns round. It was never a chimney.', effects: [fight('gloamcap', 'cornered'), { reward: 'reliquary' }] },
        ],
      },
      { label: 'Cut the door wide and sleep', outcomes: one('The bed is soft, and so are the walls. You dream of rain, from underneath.', { heal: 12 }, { wake: 6 }) },
      { label: 'Burn it for the light', outcomes: one('It goes up without a sound. For an hour you can see the whole wood, and the whole wood looks back.', { reveal: 12 }, { wake: 10 }) },
      leave('You pull the door to. It finishes closing by itself.'),
    ],
  },
  {
    id: 'gloamOpenEye',
    title: 'The painted eye',
    ...GLOAM('shrine'),
    hint: 'A shrine with its eye open.',
    text: 'The eye on this stone is open. It has been painted that way, thickly, in something that glows. Under the paint the carved one is still shut.',
    options: [
      { label: 'Look where it is looking', outcomes: one('Between the stalks, to the middle of the wood. Somebody wanted the stone to keep an eye on it.', { reveal: 10 }, { wake: 3 }) },
      { label: 'Scrub it shut', outcomes: one('It takes all your water. The lights nearby go down, one at a time, like a street at bedtime.', { wake: -7 }) },
      {
        label: 'Scrape the paint into a jar',
        risk: 'Whoever painted it may not have gone far.',
        outcomes: [
          { weight: 2, text: 'It stays bright in the jar. Behind it is a hollow, and what the wardens kept there.', effects: [{ items: { hollowLightSample: 1 } }, { reward: 'cache' }] },
          { weight: 1, text: 'The painter is standing beside you. It has been there since you came, holding still.', effects: [fight('gloamcap', 'ambush', 'hallowed'), { items: { hollowLightSample: 1 } }, { reward: 'reliquary' }] },
        ],
      },
    ],
  },
  {
    // Goes on from the lamp-seller (gloamLampSeller).
    id: 'gloamHerTray',
    title: 'The tray in the road',
    minExpedition: 3,
    ...GLOAM('travel'),
    hint: 'Little lamps, all of them lit.',
    text: 'A pedlar’s tray of little lamps is standing on the path, with the neck strap folded beside it. All of them are lit. There is nobody about. There is a good deal of pale dust.',
    options: [
      { label: 'Put them out, one by one', outcomes: one('The last one takes three breaths. When it goes, you hear something large change its mind.', { wake: -8 }) },
      {
        label: 'Pick up the tray',
        risk: 'They were lit for something.',
        outcomes: [
          { weight: 1, text: 'You carry it off at arm’s length. Under the lamps is a drawer, and her savings.', effects: [{ card: 'lampOil' }, { reward: 'cache' }] },
          { weight: 1, text: 'One of the bigger caps by the path had been waiting to see who would.', effects: [fight('gloamcap', 'ambush'), { card: 'lampOil' }, { reward: 'cache' }] },
        ],
      },
      { label: 'Follow the dust', outcomes: one('It lies thicker and thicker, towards the middle of the wood. Small footprints go along with it, skipping.', { reveal: 11 }, { wake: 4 }) },
      walkOn('You leave them burning. It seems rude to do anything else.'),
    ],
  },
]);
