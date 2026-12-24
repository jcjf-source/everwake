/** One thing to do on each island that has no ruin, dungeon or officer. It stands where the first sentry is and does
 * instead of beating the beast there: the way is open and the deed pays, but the captain gives something up for it.
 * The title is the island's own, from islandStories.js.
 *
 * `cost` is health now, or a rule for the last guard's fight. `gift` is silver or pearls, or a rule for that same
 * fight. Kits and Wake are no price here: a dock won gives both back. `ask` is read before, `line` after, and neither
 * may give away how the island closes (islandClosings.js). */
export const DEEDS={
  gulls:{ask:'The girl’s rowboat has drifted in under the chapel. Someone on the roof is throwing stones at it.',
    line:'Stones fall round you all the way in. Every shell is still in the net, and two of them have pearls.',
    cost:{health:6},gift:{pearls:2}},
  steps:{ask:'The tracks lead up through the middle of the salt procession. The pilgrims went barefoot.',
    line:'The salt takes the skin off your heels. By the top step it has set hard over the cuts.',
    cost:{health:6},gift:{blockPlus:2}},
  bell:{ask:'The clapper is still swinging. You could climb in under it and hold it until it stops.',
    line:'It catches you twice in the ribs and hangs still. Inside the bell, someone has hidden a purse.',
    cost:{health:6},gift:{silver:10}},

  oar:{ask:'The empty ferry waits at the shrine with a dish on the bow for the fare. It is not dry inside.',
    line:'You sit with your boots in cold water while the reflection does the work. The dish is full when you land.',
    cost:{drawLess:1},gift:{silver:14}},
  spar:{ask:'The master’s saw hangs in the vice. It has a silver handle and nobody has got it loose without a cut.',
    line:'The blade snaps and opens your palm. You pocket the handle and leave the teeth on the bench.',
    cost:{startBleed:3},gift:{silver:14}},
  knot:{ask:'A lantern has been left by the lime pit with a purse beside it, and a note. “Put it out. Stay till morning.”',
    line:'All night the ladder creaks, one rung at a time. At first light the purse is yours and your legs are stiff.',
    cost:{slowStart:1},gift:{silver:16}},

  white:{ask:'The hourglass is a few feet down. The storm fills the hole nearly as fast as you can dig.',
    line:'You dig until your hands stop hurting. For a while afterwards everything around you seems slow.',
    cost:{health:8},gift:{startFocus:3}},
  gale:{ask:'The rods on the brass roof are still live. The metal is worth carrying down.',
    line:'The first one throws you flat on your back. You take the rest down with a rope and a long stick.',
    cost:{health:8},gift:{silver:16}},
  spire:{ask:'The lift won’t move, but the cables will take your weight. There is a tray tied on halfway up.',
    line:'The wire goes through your gloves. On the tray are a cup of hot tea and somebody’s tip.',
    cost:{startBleed:3},gift:{silver:16}},

  slag:{ask:'The hatch is across the glass and the ring on it glows. Smoke is still coming out round the edges.',
    line:'The ring burns through your glove. You prop the hatch to let the smoke out. A purse is nailed inside the lid.',
    cost:{health:8},gift:{silver:18}},
  smoke:{ask:'The handprints go up from the soot door, a hand’s breadth apart. Yours would fit between them.',
    line:'You put your hands where the others went. You come down coughing, and with a good idea of the roofs.',
    cost:{drawLess:1},gift:{startFocus:4}},
  stove:{ask:'There is one live coal in the pantry. The stove is on the far side of the ash, and you have no shovel.',
    line:'You carry it over in your bare hands. An hour later your blade is still too warm to touch.',
    cost:{health:8},gift:{attackBurn:3}},
  ore:{ask:'The night shift is a hand short. The lamp, the pick and the time card at the lift are all in your size.',
    line:'You cut coal in the dark beside people you never see. There is a pay packet at the lift with your name on it.',
    cost:{slowStart:1},gift:{silver:20}},

  fern:{ask:'The roots have closed across the green arch. They give a little when you lean on them.',
    line:'You wedge yourself in the gap until it holds. The bark leaves its pattern on your coat, hard as horn.',
    cost:{health:8},gift:{blockPlus:3}},
  fang:{ask:'One of the dozen paths is marked with a coin every few steps. The grass beside it is moving.',
    line:'You pick up every coin. Near the shed something has a look at your ankle, and then a taste.',
    cost:{startBleed:4},gift:{silver:20}},
  coil:{ask:'The wheel can be stopped by hand if you can find the spokes. No lamp stays lit beside it.',
    line:'You find the spokes with your shins. When the wheel gives up, silver drops out of the buckets.',
    cost:{health:8},gift:{silver:20}},

  lace:{ask:'The loose thread runs out of the shroud room and through the house. A black cloth hangs beside it.',
    line:'It takes you up two stairs and out along a ledge you would not have tried with your eyes open. Three pearls are sewn into the end.',
    cost:{drawLess:1},gift:{pearls:3}},
  march:{ask:'The boots come down the drill line eight abreast. There is no room between them.',
    line:'They knock you over twice and never break step. By the end you know the drill as well as they do.',
    cost:{health:10},gift:{guardPlus:3}},
  cross:{ask:'The swords have two edges each and one hilt between them. You would have to hold them by the blades.',
    line:'They come apart and each one cuts you. When you look back they are standing together again. Your own blade has a new edge.',
    cost:{health:10},gift:{attackBleed:3}},
};

const WORDS={
  health:n=>n+' health',
  silver:n=>n+' silver',
  pearls:n=>n+' pearls',
  drawLess:()=>'draw one fewer card against the last guard',
  startBleed:n=>'start the last fight with '+n+' Bleed',
  slowStart:()=>'one less opening energy against the last guard',
  blockPlus:n=>'+'+n+' Block from cards against the last guard',
  guardPlus:n=>'Guard blocks '+n+' more against the last guard',
  startFocus:n=>'start the last fight with '+n+' more Focus',
  attackBurn:n=>'basic attacks burn for '+n+' more against the last guard',
  attackBleed:n=>'basic attacks bleed for '+n+' more against the last guard',
};
const NOW=['health','silver','pearls'];
const words=o=>Object.entries(o).map(([k,n])=>WORDS[k](n)).join(', ');
export const deedCost=d=>words(d.cost);
export const deedGift=d=>words(d.gift);
/** The rules a deed done leaves on the fight with that island's last guard. */
export const deedRules=d=>Object.fromEntries([...Object.entries(d.cost),...Object.entries(d.gift)].filter(([k])=>!NOW.includes(k)));
