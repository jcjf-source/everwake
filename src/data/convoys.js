import { REGIONS, SEAS } from './archipelago.js';

/** After a chain falls, the pilots can escort slower ships back into
 * those waters. The letters in each route name existing landing sites.
 * A crew can put in to repair its own ship, but the tender must survive
 * every interception on the same hull. */
export const CONVOYS=[
  [
    ['Lamp oil','The first lamps have burned dry. Get the oil to the empty belfry before the raiders cut the line.',['gulls','bell']],
    ['The signal wire','String a copper line between the watch stations. The cable ship cannot turn with the wire down.',['steps','moss','pines']],
    ['Fire for the Crown','The pilots are taking fire back to the Crown. Protect the flame in the keeper’s brazier.',['pines','tide','gulls','crown']],
  ],[
    ['Free timber','Take the sound timber from the drowned mill. A hull of uncut oak makes a fine prize for the hooks.',['log','rafts']],
    ['The prison barge','The Queen’s old barge goes back to three gallows, loaded with nameboards. Her captains want them burned.',['knot','tar','oar']],
    ['A bridge of boats','The tide is drawing the wrecks together. Cover the anchor ship as it cuts a passage to Hullcourt.',['spar','knot','rafts','court']],
  ],[
    ['Under glass','The ice holds the silhouettes of a fishing party. Guard the cutter carrying their last catch.',['white','floe']],
    ['The quiet freight','A cold hold of tuning forks will shatter if the choir reaches it. Guard the courier.',['gale','rink','snow']],
    ['The broken choir','Three bells have to sound in turn. Your tender carries the only striker that can wake them.',['snow','spire','white','choir']],
  ],[
    ['The fire pump','The strait is burning under the water. Take a steam pump to the dry wells.',['stove','flint']],
    ['The forge train','Tow a live furnace out of the ruins. Its glow gives the tender away for miles.',['smoke','ore','anvil']],
    ['Clean air','Lead a ship full of fresh water down the vent line. The main valve lies under the Iron Kiln.',['slag','flint','stove','kiln']],
  ],[
    ['Green fingers','A pilots’ skiff is moving a cutting that shrinks from the light. Keep its canopy intact.',['mint','fern']],
    ['The rust harvest','The pilots want copper blossom from three coasts. Its scent draws reef beasts.',['fang','copper','coil']],
    ['A graft of salt','The root is healing over. Get the tender to the Maw with the grafts still alive.',['vine','mint','coil','maw']],
  ],[
    ['The ferryman','A ferryman has agreed to carry letters to the drowned. His passengers have been waiting a century.',['keel','march']],
    ['Roll call','The tender carries the names of the missing, copied onto sailcloth. Dead officers want the list sunk.',['vigil','cross','brass']],
    ['The homecoming','An empty ship will collect the lost at three headlands. Bring it home to the Port of Silence.',['lace','keel','vigil','fleet']],
  ],
];

// One carving can be mounted above the bow. Its ranks follow the three
// routes in the region that made it. Use prowRank in the combat rules.
export const FIGUREHEADS=[
  ['Kingfisher',n=>'Weak-point harpoons give '+(2*n)+' guard.'],
  ['Oak ram',n=>'Mending one station gives '+(2*n)+' guard.'],
  ['Snow petrel',n=>'Brace quiets the Wake by '+(5*n)+'.'],
  ['Forge hound',n=>'Broadside after a harpoon deals '+(3*n)+' extra damage before armour.'],
  ['Green serpent',n=>'The first shift each round repairs '+n+' hull.'],
  ['Pale moth',n=>'Start with '+n+' more crew if your hull is below half at round start.'],
];
export const prowRank=(s,i)=>s.prow===i?s.carvings[i]:0;
export const nextConvoy=(s,i)=>CONVOYS[i][s.delivered?.[i]??0];
export const routeOf=c=>CONVOYS[c.sea][c.rank][2];
export const destination=c=>routeOf(c)[c.stage];
export const convoyStart=i=>REGIONS[i].at(-1);
export const tenderHull=c=>15+c.rank;
export const convoyDamage=c=>3+c.rank;
export const convoyFoe=c=>c.rank===2 && c.stage===3 ? SEAS[c.sea].guardian : SEAS[c.sea].foes[(c.stage+c.rank)%3];
export const carvingCost=(s,i)=>s.carvings[i]===1?60+i*24:185+i*65;
export const convoyPay=c=>18+c.sea*8+c.rank*9;
