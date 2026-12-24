/** Permanent hull IDs are also save, berth and model indices. A tier sets
 * a common commission price, never the relative strength of its ships. */
export const TIERS=[
  {tier:1,label:'Tier I',name:'Coastal boats',chains:0,price:0},
  {tier:2,label:'Tier II',name:'Hunters',chains:2,price:110},
  {tier:3,label:'Tier III',name:'Flagships',chains:4,price:260},
];

export const HULLS=[
  { name:'Lantern Skiff', tier:1, role:'Sharpshooter', health:20, slots:2, hold:12, knots:9,
    turn:true, precision:2, perk:'First turn free each round. Weak-point harpoons deal +2 damage.' },
  { name:'Reef Cutter', tier:1, role:'Skirmisher', health:25, slots:3, hold:17, knots:12,
    shift:true, perk:'First shift free each round, even with a snared helm.' },
  { name:'Whaler', tier:2, role:'Silent hunter', health:42, slots:4, hold:30, knots:13,
    bolt:3, drain:6, perk:'Harpoons deal +3 damage and remove 6 Wake on hit.' },
  { name:'Storm Brig', tier:2, role:'Gun runner', health:38, slots:5, hold:27, knots:15,
    salvo:1, stormHand:true, perk:'Broadsides deal +1 per lane. Gain a fifth crew member in squalls.' },
  { name:'Iron Galleon', tier:3, role:'Bulwark', health:74, slots:6, hold:40, knots:10,
    guard:4, perk:'Start every round with 4 guard. The thickest hull in the fleet.' },
  { name:'The Far Lantern', tier:3, role:'Privateer', health:62, slots:7, hold:48, knots:18,
    crew:5, hush:10, guard:2, perk:'Five crew and 2 guard each round. Powder makes 10 less Wake, down to 3 per shot.' },
  { name:'Ancient Ark', tier:3, role:'Command ship', health:65, slots:8, hold:42, knots:12,
    crew:5, turn:true, perk:'Five crew and a free turn each round. All eight slots open.' },
].map((h,id)=>({crew:4,...h,id,price:TIERS[h.tier-1].price}));

export const tierOf=id=>TIERS[HULLS[id].tier-1];
export const tierHulls=tier=>HULLS.filter(h=>h.tier===tier);
export const chainsForHull=id=>tierOf(id).chains;
