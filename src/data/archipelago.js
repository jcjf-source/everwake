/** Seven landfalls in each sea. The last holds its chain. Coordinates
 * reserve navigable channels even after the generator shifts the coast. */
import { ISLANDS } from './reach.js';

export const SEAS = [
  { name:'Shattered Coast', colour:'#75d6bd', boss:'Keeper of the Shoals', guardian:'kraken',
    lore:'The beacon keepers vanished on the same night. A chain still hums below the Crown.',
    land:['crows','adder','wolf','boar','skeleton'], foes:['reef','corsair','eel'] },
  { name:'The Driftwood Sea', colour:'#f1c581', boss:'The Timber Queen', guardian:'queen',
    lore:'Hull after hull drifts in from the west. The raiders have lashed the wrecks into a floating palace.',
    land:['boar','wolf','rustantler','bear','crows'], foes:['corsair','raider','reef'] },
  { name:'The Glass Sound', colour:'#b4e7fb', boss:'Choir of Glass', guardian:'siren',
    lore:'The sea has frozen in the shape of a breaking wave. Voices ring inside it when the wind drops.',
    land:['rimewolf','skeleton','wight','wisp','crows'], foes:['eel','siren','ghost'] },
  { name:'Cinder Strait', colour:'#fd9768', boss:'Furnace of the East', guardian:'ironclad',
    lore:'The drowned forges burn again. Dead hands stoke the boilers of a ship too heavy to float.',
    land:['cinderling','husk','boar','skeleton','wisp'], foes:['ironclad','corsair','raider'] },
  { name:'The Verdigris Deep', colour:'#a6d988', boss:'The Green Maw', guardian:'hydra',
    lore:'Copper vines run between the islands. Wound one root and the whole forest tastes blood.',
    land:['mirelurk','gloamcap','adder','bear','rustantler'], foes:['hydra','eel','kraken'] },
  { name:'The Mourning Sea', colour:'#c4a2ef', boss:'The Drowned Admiral', guardian:'admiral',
    lore:'A fleet waits at anchor in a sea without wind. The Admiral has been counting his dead for a hundred years.',
    land:['wight','husk','rimewolf','gloamcap','skeleton'], foes:['ghost','admiral','siren'] },
];

const outlying = [
  // Shattered Coast, then clockwise around the abyss.
  [['moss','Mossback',-86,27]],
  [['rafts','Raft Haven',-86,56],['oar','Oarfall',-67,54],['tar','Tarwater',-84,73],
   ['spar','Split Spar',-69,86],['log','The Long Cut',-50,70],['knot','Gallows Knot',-23,49],['court','Hullcourt',-37,79,9]],
  [['floe','Floe End',-86,0],['rink','Mirror Keep',-44,-42],['white','Whitecairn',-28,-38],
   ['gale','Gale House',1,-45],['spire','Half Spire',11,-31],['snow','Snow Lantern',11,-66],['choir','Chorus Isle',-12,-62,9]],
  [['slag','Slag Beach',0,-86],['flint','Flint Harbour',23,-86],['smoke','Smoke Stack',44,-84],
   ['anvil','Red Anvil',31,-58,9],['stove','Stove Rock',43,-40],['ore','Black Vein',56,-64],['kiln','The Iron Kiln',75,-56,9]],
  [['fern','Fern Grotto',11,20],['copper','Copper Head',6,50,9],['mint','Mint Pools',-15,72],
   ['vine','Vinehook',-8,86],['fang','Fang Orchard',19,67],['coil','Coilwater',34,16],['maw','Maw Island',51,26,9]],
  [['keel','Keel Abbey',42,-10,9],['brass','Brass Standard',58,0],['vigil','Last Vigil',67,-31],
   ['lace','Lace of Bones',68,-86],['march','Widow’s March',81,4],['cross','Crossed Swords',82,-23],['fleet','Port of Silence',85,-81]],
];

export const ARCHIPELAGO = [
  ...ISLANDS, ...outlying.flat().map(([id,name,q,r,extent=6])=>({
    id,name,q,r,extent,major:extent>6,line:SEAS[outlying.findIndex(a=>a.some(t=>t[0]===id))].lore,
  })),
];
export const REGIONS = outlying.map((rows,i) => i
  ? rows.map(r=>r[0]) : ['gulls','pines','tide','moss','steps','bell','crown']);
export const regionOf = id => Math.max(0,REGIONS.findIndex(row=>row.includes(id)));
/** Docks to secure in each sea before its fortress will answer. Every text that counts them reads it here. */
const ASKED = REGIONS.map((_,sea)=>sea?3:4);
export const docksNeeded = sea => ASKED[sea];
/** Sentries to get past before an island’s last guard will fight: one on an ordinary island, both at a fortress.
 * An oath always asks for both. The rule itself is sentriesToGo in systems/firstChain.js. */
export const sentriesNeeded = id => flagship(id) ? 2 : 1;
export const inWords = n => ['no','one','two','three','four','five','six'][n] ?? String(n);
export const flagship = id => REGIONS[regionOf(id)].at(-1) === id;
export const portName = id => ARCHIPELAGO.find(p=>p.id===id)?.name;
/** A name inside a sentence: “the Iron Kiln”, “Hullcourt”, “the Shattered Coast”. */
export const inText = name => name===SEAS[0].name ? 'the '+name : name.replace(/^The /,'the ');
/** The same where the sentence needs an article whatever the name has: “the Hullcourt dock”, “the Furnace of the East”. */
export const withThe = name => 'the '+name.replace(/^The /,'');
export const asStart = words => words[0].toUpperCase()+words.slice(1);
