import { HULLS } from '../data/hulls.js';
import { roleFor } from './roles.js';
import { sail, iron, gun, ward, crew, repair, charge } from './patterns.js';

// These cards come from what is equipped. They never enter prize pools
// or individual captain slots. The first card of a pair leads a new hand.
const pair=(type,id,name,style,...cards)=>({
  type,id,name,style,cards:cards.map(c=>({...c,rarity:type,owner:id})),
});
const hull=(id,weapon,fitting,style,...cards)=>({
  ...pair('hull',id,HULLS[id].name,style,...cards),weapon,fitting,
});

export const HULL_CARDS=[
  hull(0,'ballista','winches','Turn quietly and pick out the stern.',
    sail('veilTurn','Veiled tack',1,-45,'Left · Next +4','Turn left 45°. Shed 10 Wake. Next hit +4.',{noise:-10,bonus:4}),
    iron('bullseye','Deadeye',1,7,-5,'{power} · Stern +10','Narrow bow {power} out to 344 m. Add 10 on a stern hit.',{range:344,half:34,stern:10})),
  hull(1,'swivels','locker','Slip across a gun arc and strike on the turn.',
    gun('crossfire','Crossfire',1,6,12,'{power} · Turn → +8','Wide side shot for {power}. Add 8 after turning.',{half:50,range:260,when:'turned',then:{power:8}}),
    sail('reefSkip','Skip the reef',0,104,'Right · Fast · 6','Turn right 104°. Speed up 10 m per bell. Gain 6 guard.',{extra:10,guard:6})),
  hull(2,'ballista','winches','Chain quiet bow hits and hunt at low Wake.',
    iron('towline','Towing iron',1,5,-13,'{power} · Next +6','Bow {power} out to 307 m. On hit, next hit +6.',{range:307,hit:{bonus:6}}),
    sail('dive','Dive turn',1,80,'Right · Quiet +7','Turn right 80°. At 30 Wake or less, next hit +7.',{when:'quiet',then:{bonus:7}})),
  hull(3,'cannon','sails','Fire hot and repair the flooded battery.',
    repair('stormPump','Flash boil',1,1,2,'Fix · Hot +8','Fix one. Heal {heal}. At 60+ Wake, next hit +8.',{when:'hot',then:{bonus:8}}),
    gun('aftershock','Aftershock',1,7,19,'{power} · Guns → +10','Wide side {power}. Add 10 after firing guns this turn.',{half:44,when:'fired',then:{power:10}})),
  hull(4,'cannon','locker','Build a wall of guard and fire from cover.',
    ward('ironWall','Iron wall',1,8,'8 guard · Next +4','Gain 8 guard. Next hit +4.',{bonus:4}),
    gun('ironTeeth','Iron teeth',2,11,24,'{power} · Guard +10','Side {power}. Add 10 if you have at least 6 guard.',{when:'guarded',then:{power:10},half:41})),
  hull(5,'swivels','winches','Mute a shot and punish a quiet approach.',
    charge('smokeVeil','Smokescreen',0,'Silent · Guard 4','Silence the next powder shot. Gain 4 guard.',{silence:1,guard:4}),
    gun('lanternRaid','Night raid',1,8,13,'{power} · Quiet +9','Wide side {power}. Add 9 at 30 Wake or less.',{range:270,half:47,when:'quiet',then:{power:9}})),
  hull(6,'ballista','locker','Pass orders forward to help the next watch.',
    crew('fleetSignal','Raise the flags',0,'+3 · Bank assist','Next hit +3. Save 1 crew on a paid order next turn.',{bonus:3,next:{assist:1}}),
    sail('countermarch','Countermarch',1,-101,'Left · 5 · Bank 6','Turn left 101°. Gain 5 guard and start next turn with 6.',{guard:5,next:{guard:6}})),
];

export const WEAPONS=[
  pair('weapon','ballista','Bow ballista','Quiet shots ahead. A narrow angle rewards careful turns.',
    iron('steelBolt','Steel bolt',1,9,-8,'{power} · 380 m','Narrow bow {power} out to 380 m. Add 3 on a stern hit.',{range:380,half:42,stern:3}),
    iron('netBolt','Net bolt',1,5,-7,'{power} · Hit → 7 guard','Wide bow {power}. Gain 7 guard on hit.',{half:64,range:258,hit:{guard:7}})),
  pair('weapon','cannon','Long guns','Heavy side volleys. Budget crew and watch your Wake.',
    gun('roundShot','Round shot',2,15,29,'{power} · 360 m','Fire a long side shot for {power} within 360 m.',{range:360,half:36}),
    gun('heatedShot','Heated shot',2,11,21,'{power} · Hot +8','Side {power}. Add 8 at 60 Wake or more.',{when:'hot',then:{power:8}})),
  pair('weapon','swivels','Swivel guns','Two cheap side shots. Go in close for the follow-up.',
    gun('grape','Grapeshot',1,6,13,'{power} · Next +3','Wide side {power} within 184 m. On hit, next hit +3.',{range:184,half:56,hit:{bonus:3}}),
    gun('pursuitGun','Pursuit gun',1,6,10,'{power} · Hit → +7','Side {power} within 168 m. Add 7 after another hit.',{range:168,half:44,when:'struck',then:{power:7}})),
];

export const FITTINGS=[
  pair('fitting','sails','Red sails','Bend the course, outrun the salvo or guard the turn.',
    sail('backwind','Backwind',1,58,'Right · 6 guard','Turn right 58°. Gain 6 guard.',{guard:6}),
    sail('redTack','Red tack',1,-72,'Left · Fast · +3','Turn left 72°. Speed up 8 m per bell. Next hit +3.',{extra:8,bonus:3})),
  pair('fitting','locker','Repair locker','Clear faults and stay afloat under sustained fire.',
    repair('bail','Bail out',1,1,3,'Fix · Heal {heal} · 3','Fix one. Restore {heal} hull and gain 3 guard.',{guard:3}),
    repair('valves','Open valves',1,2,1,'Fix two · −13','Fix two. Restore {heal} hull and shed 13 Wake.',{noise:-13,icon:'pump'})),
  pair('fitting','winches','Crew winches','Free a sailor or invest in the next watch.',
    crew('haul','All hands',0,'Assist · 3 guard','Save 1 crew on the next paid order. Gain 3 guard.',{assist:1,guard:3}),
    crew('freshWatch','Fresh watch',1,'Bank 5 · Assist','Start next turn with 5 guard and a crew assist.',{next:{guard:5,assist:1}})),
];

export const SOURCES=[...HULL_CARDS,...WEAPONS,...FITTINGS];
export const SUPPLIED=SOURCES.flatMap(part=>part.cards);
export const choices=type=>type==='weapon'?WEAPONS:type==='fitting'?FITTINGS:[];
export const sourceFor=card=>card?.owner===undefined?undefined:SOURCES.find(s=>s.type===card.rarity && s.id===card.owner);
export const validGear=s=>(s.lead===undefined || s.lead==='ship' || s.lead==='orders') &&
  ['weapon','fitting'].every(type=>s[type]==null ||
    choices(type).some(part=>part.id===s[type]));
// With no explicit choice, the next hull supplies its own defaults.
export function gearFields(s) {
  const fields={};
  for(const key of ['weapon','fitting','lead']) if(s[key]!==undefined) fields[key]=s[key];
  return fields;
}
export const gearOf=s=>({
  weapon:s.weapon??HULL_CARDS[s.hullId].weapon,
  fitting:s.fitting??HULL_CARDS[s.hullId].fitting,
});

export function equipment(s) {
  const {weapon,fitting}=gearOf(s);
  const stock=HULL_CARDS[s.hullId];
  const role=roleFor(s.hullId,s.role??s.fit?.role);
  const tuned=role && stock.cards.find(c=>c.id===(s.tuned??s.fit?.tuned));
  const hull=tuned?{...stock,cards:[tuned,role.card]}:stock;
  return [hull,WEAPONS.find(p=>p.id===weapon),FITTINGS.find(p=>p.id===fitting)];
}

export function changeGear(s,type,id) {
  const parts=choices(type);
  if(!parts.length || id!==null && !parts.some(part=>part.id===id)) return null;
  return {...s,[type]:id};
}
