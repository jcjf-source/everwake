import { REGIONS } from './archipelago.js';

// One fitting lies below each sea. Every deep strongbox there provides
// a chance to recover it. It stays in the shared locker on later tides.
export const LIFT_AIR=2;
export const LIFT_WAKE=22;
export const REBUILD_PEARLS=18;

export const SUNKEN=[
  {id:'leadline',name:'Lead line',bell:0,cost:1,uses:1,place:'The beacon vault',
    story:'The line is still tied around the keeper’s wrist.',
    text:'Free the helm. Swing the ship until the bow faces the weak point. Quiet.'},
  {id:'ballast',name:'Grave ballast',bell:1,cost:1,uses:2,place:'The floating graveyard',
    story:'They filled the coffins with stones. The stones floated back.',
    text:'Gain 3 guard plus 4 per damaged station. Leave the faults in place.'},
  {id:'needle',name:'Glass needle',bell:1,cost:1,uses:1,place:'The frozen choir',
    story:'A single note pierces the glass above the singers.',
    text:'Pierce for 9 damage, plus 7 if the enemy still has armour. Quiet.'},
  {id:'maul',name:'Furnace maul',bell:2,cost:2,uses:1,place:'The drowned foundry',
    story:'The anvil is red. A giant hand is still curled around its hammer.',
    text:'Strike any lane for 12 damage and break armour for the round. Loud.'},
  {id:'bloodcoral',name:'Blood coral',bell:3,cost:1,uses:1,place:'The garden of teeth',
    story:'Roots coil about the keel. A stolen heartbeat runs through them.',
    text:'Spend 12 Wake to mend 9 hull. Return the crew used to play this.'},
  {id:'knell',name:'Funeral knell',bell:4,cost:2,uses:1,place:'The bell of the dead',
    story:'Every ship in the Admiral’s fleet has a name cast into the iron.',
    text:'Spend all guard. Deal 12 damage plus up to 18 from guard. Loud.'},
].map((p,sea)=>({...p,sea,sunken:true,price:0}));

export function wrecksRecovered(s,sea) {
  return REGIONS[sea].filter(id=>s.taken?.includes('dive-'+id)).length;
}
