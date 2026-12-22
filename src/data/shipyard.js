import { LEGENDS } from './legends.js';
import { SUNKEN } from './sunkenGear.js';

/** Hulls are permanent purchases. Fittings can move between owned hulls.
 * Slots are shared by passive parts and active orders. */
export const HULLS = [
  { name:'Lantern Skiff', health:20, slots:2, price:0, perk:'A free turn each round' },
  { name:'Reef Cutter', health:25, slots:3, price:34, perk:'First shift each round is free' },
  { name:'Whaler', health:31, slots:4, price:76, perk:'Harpoons deal 3 more damage' },
  { name:'Storm Brig', health:38, slots:5, price:135, perk:'One more crew in a squall' },
  { name:'Iron Galleon', health:48, slots:6, price:215, perk:'Start each round with 2 guard' },
  { name:'The Far Lantern', health:55, slots:7, price:320, perk:'A fifth crew member every round' },
  { name:'Ancient Ark', health:65, slots:8, price:440, perk:'Five crew and a free turn each round' },
];

export const SYSTEMS = {
  keel: ['Hull', '+3 hull · −1 breaker force', 8],
  point: ['Harpoon', '+1 hit', 12],
  guns: ['Battery', '+1 broadside damage per lane', 16],
  struts: ['Bulkheads', '+1 brace', 12],
  pump: ['Bilge', '+1 hull on damage control', 8],
  silks: ['Sails', '+2 knots · Better visibility every other rank', 6],
  hold: ['Hold', '+6 cargo capacity', 6],
  felt: ['Baffles', 'Less powder noise', 11],
};
export const MAX_RANK = 6;
export const rankLimit=s=>Math.min(MAX_RANK,s.chains+2);
export const upgradeCost = (s,id) => SYSTEMS[id][2]*(s.ranks[id]+1);
// Refits belong to one hull, unlike the shipyard's shared systems.
export const REFIT_WINS=[2,5,9,14,20,27];
export const gradeOf=(s,i=s.hullId)=>s.refits?.[i]??0;
export function hullOf(s,i=s.hullId) {
  const h=HULLS[i], grade=gradeOf(s,i);
  return grade?{...h,health:h.health+7*grade,slots:h.slots+grade}:h;
}
export const refitCost=s=>25*(1+gradeOf(s))**2+10*s.hullId;
export const capacity = (s,i=s.hullId) => 12 + 5*i + 4*gradeOf(s,i) + 6*s.ranks.hold;
export function knots(s) {
  const full=9+s.hullId+gradeOf(s)+2*s.ranks.silks;
  return s.quiet?full*6/10:full;
}
// Whole-mile legs for the simulator. Map movement uses the exact speed.
export const rangeOf = s => Math.ceil(knots(s));

// Each row supplies its unlock, price, activation cost, uses per fight and text.
const parts = [
  ['oak','Oak ribs',0,0,0,0,'Six extra hull.'],
  ['barb','Barbed iron',0,0,0,0,'Harpoons hit for one extra damage.'],
  ['mist','Mist flask',0,0,1,1,'Hide in fog. Cancel all red fire this round.'],
  ['flare','Signal flare',0,8,1,2,'Mark the lane opposite your bow as the weak point.'],
  ['patch','Pitch barrel',0,10,1,1,'Restore 5 hull and clear every fault.'],
  ['double','Twin bolt',0,16,1,1,'Reload the harpoon. Return one crew.'],
  ['net','Boarding net',1,14,0,0,'Free a snared helm at round start.'],
  ['ram','Bronze ram',1,16,1,2,'At full overlap deal 9 damage and take 2 hull damage.'],
  ['salt','Salt charges',1,22,0,0,'Chain shot deals 5 extra damage.'],
  ['saw','Shipwright',1,27,0,0,'Mend one damaged station for free each round.'],
  ['ward','Bell of glass',2,24,1,2,'Gain 8 guard. Quiet.'],
  ['lens','Storm lens',2,30,0,0,'A harpoon to the weak point adds 4 damage.'],
  ['still','Still water',2,35,2,1,'Reduce Wake by 34.'],
  ['spark','Firepot',2,30,1,2,'Burn the enemy for 4 damage at each of the next 3 round ends.'],
  ['reload','Powder boy',3,42,1,1,'Reload both guns and gain two crew.'],
  ['brace','Iron knees',3,48,0,0,'Start each fight with 6 guard.'],
  ['mortar','Deck mortar',3,52,2,2,'Hit any lane for 18. Thunderous.'],
  ['spring','Coiled spring',3,55,0,0,'Moving the helm gives 1 guard on the first shift each round.'],
  ['doctor','Surgeon',4,62,0,0,'Recover 8 health after a shore victory.'],
  ['ink','Ink cloud',4,68,0,1,'Cancel a salvo and slide the enemy towards your guns.'],
  ['coral','Living coral',4,72,0,0,'Regain 2 hull at each round end.'],
  ['echo','Echo shell',4,75,1,1,'Gain 3 crew. Loud.'],
  ['siphon','Siphon',5,82,0,0,'Every harpoon hit draws some noise out of the sea.'],
  ['relic','Deep bell',5,97,3,1,'Deal 30 damage to an enemy on its last half of health. Loud.'],
  ['star','North star',5,105,0,0,'Begin every encounter with two extra crew.'],
  ['chainmail','Chain curtains',5,110,0,0,'Guns work while flooding.'],
  ['anchor','Anchor of dawn',6,140,0,0,'Raise all three opening shields. Gain 9 guard and 1 crew.'],
  ['sun','Daybreak',6,160,2,1,'Deal 24 damage and mend every station. Quiet.'],
  ['hook','Keeper’s hook',0,0,1,2,'Pull the foe alongside. Put its weak point under your bow.'],
  ['ribs','Heartwood',1,0,0,0,'Survive one lethal enemy volley per fight on 1 hull.'],
  ['mirror','Mirror sail',2,0,2,1,'Cancel red fire and return its force as quiet damage, up to 26.'],
  ['quench','Kiln valve',3,0,1,1,'Vent 25 Wake and gain 6 guard. Clear flooding.'],
  ['graft','Salt graft',4,0,0,0,'Weak-point harpoons mend 4 hull and drain 8 Wake.'],
  ['pennant','Seventh standard',5,0,2,1,'Stop enemy attacks. Refill crew and reload guns and harpoon.'],
];
export const PARTS = Object.fromEntries(parts.map(([id,name,sea,price,cost,uses,text]) =>
  [id,{id,name,sea,price,cost,uses,text,legend:LEGENDS.find(l=>l.reward===id)?.title}])
  .concat(SUNKEN.map(p=>[p.id,p])));
export const fitted = (s,id) => !!s.slots?.includes(id);
export const crewOf = s => 4 + Number(s.hullId >= 5 || (s.hullId === 3 && s.storm));
export const dockPrice = (s,id) => PARTS[id].price;
export const chargeLimit = (s,id) => PARTS[id].uses+Number(s.etched?.includes(id)??false);
export const etchCost = id => 12+PARTS[id].sea*8;
export const bellCost = s => 20+25*(s.bell??0);
