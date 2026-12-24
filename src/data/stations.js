/** What the crew learns to do at each station. In a card campaign every
 * technique is free with the system rank it needs, and all of them are at
 * work. On the older station rules they are bought once for the fleet, and
 * only one can occupy each station on a particular hull. */
export const STATION_NAMES=['Helm','Guns','Bow'];

const skills=[
  ['wheel',0,'Line up','Aim',1,'silks',1,36,
    'Swing the bow onto the weak point. The helm can turn and cross several lanes in one order.'],
  ['surf',0,'Ride the crest','Ride',0,'keel',3,165,
    'Turn and shift to meet the breaker bow-first. Check where this puts your other stations.'],
  ['felt',1,'Muffled salvo','Hush',0,'felt',2,64,
    'Fire your next broadside this round without raising Wake. The guns still cost two crew.'],
  ['grape',1,'Point-blank','Shot',1,'guns',4,205,
    'Fire an extra load into an overlapping lane. Armour reduces the hit. Loud.'],
  ['lines',2,'Cut lines','Cut',1,'point',2,54,
    'Interrupt the enemy manoeuvre without spending your harpoon. Red fire and the sea still strike.'],
  ['lance',2,'Boarding pike','Pike',1,'point',4,190,
    'Strike the weak point with a second quiet weapon. Ignores armour. Line up the bow before calling.'],
];
export const STATION_SKILLS=Object.fromEntries(skills.map(([id,station,name,short,cost,system,rank,price,text])=>
  [id,{id,station,name,short,cost,system,rank,price,text}]));

export const watchOf=(s,hull=s.hullId)=>s.stations?.berths[hull]??[null,null,null];
export const trained=(s,id)=>!!s.stations?.known.includes(id);
export const readyToTrain=(s,id)=>s.ranks[STATION_SKILLS[id].system]>=STATION_SKILLS[id].rank;
/** The techniques at work aboard, by whichever rules she sails. */
export const techniques=s=>s.bells?Object.keys(STATION_SKILLS).filter(id=>readyToTrain(s,id)):watchOf(s).filter(Boolean);
export function stationPower(s,id) {
  const {rank,system}=STATION_SKILLS[id];
  // Untrained orders quote their first usable rank at the yard.
  const level=Math.max(rank,s.ranks[system]);
  return id==='grape'?4+2*level:id==='lance'?6+level:0;
}
