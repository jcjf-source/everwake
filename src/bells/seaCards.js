import { sail, iron, gun, crew, repair, ward, charge } from './patterns.js';

// Three common, three uncommon and two rare cards per sea. The harbour
// offers any learned design in a later voyage, even in foreign waters.
export const SEA_CARDS=[
  // Shattered Coast. Set a course, then use the shelter it earns.
  [
    sail('lee','Lee turn',1,-38,'Left · 5 guard','Turn left 38°. Gain 5 guard.',{guard:5}),
    sail('weather','Weather turn',1,38,'Right · −14 Wake','Turn right 38°. Shed 14 Wake.',{noise:-14}),
    iron('grapnel','Grapnel',1,4,-6,'{power} hit · 4 guard','Bow {power}. Gain 4 guard on hit.',{hit:{guard:4}}),

    gun('traverse','Traversing guns',1,6,14,'{power} · +6 after turn','Side {power}. Add 6 after a turn.',{when:'turned',then:{power:6}}),
    crew('coils','Ready coils',0,'+3 · Free next','Next hit +3. After a turn, save 1 crew on the next paid order.',{bonus:3,when:'turned',then:{assist:1}}),
    ward('reefWall','Reef wall',1,6,'6 · +6 if turning','Gain 6 guard. Double it after turning.',{when:'turned',then:{guard:6}}),

    sail('keelTurn','Keel turn',1,-136,'Hard left · +5','Turn left 136°. Add 5 to the next hit.',{bonus:5}),
    gun('sally','Sally ports',2,10,21,'{power} · +8 guarded','Side {power}. Add 8 with at least 6 guard.',{when:'guarded',then:{power:8}}),
  ],
  // Driftwood. A cheap first hit strips the raft and feeds the next shot.
  [
    iron('dart','Bone dart',0,3,-3,'{power} · Short reach','Bow {power} at up to 182 m. Costs no crew.',{range:182,half:60}),
    charge('sling','Bar shot',1,'+6 after hit','Next hit +2, or +6 if you already hit this turn.',{bonus:2,when:'struck',then:{bonus:4}}),
    repair('planks','Spare planks',1,1,1,'Fix · 4 guard','Fix one. Restore {heal} hull and gain 4 guard.',{guard:4}),

    gun('scatter','Scattershot',1,5,16,'{power} · Wide arc','Wide side shot for {power}. On hit, next hit +3.',{range:256,half:60,hit:{bonus:3},icon:'chain'}),
    iron('barb','Barbed line',1,6,-4,'{power} · +6 after hit','Bow {power}. Add 6 if you already hit this turn.',{when:'struck',then:{power:6}}),
    crew('salvors','Salvage crew',1,'Hit → 2 assists','Gain 4 guard. After a hit, save 1 crew on each of the next two paid orders.',{guard:4,when:'struck',then:{assist:2}}),

    gun('splinter','Splinter storm',2,9,23,'{power} · +11 after hit','Side {power}. Add 11 after another hit this turn.',{when:'struck',then:{power:11}}),
    repair('flotsam','Boarding party',1,1,3,'Fix · Hit → +5','Fix one. Heal {heal}. After a hit, heal 5 more.',{when:'struck',then:{heal:5}}),
  ],
  // Glass Sound. A bow hit silences the echo. Stay under 31 Wake for ambushes.
  [
    sail('fog','Fog bank',1,0,'Slow · −22 Wake','Slow by 12 m per bell. Shed 22 Wake.',{extra:-12,noise:-22}),
    iron('needle','Long needle',1,5,-8,'{power} · 335 m','Bow {power} at up to 335 m. Narrow aim.',{range:335,half:32}),
    crew('felt','Felt wads',1,'Quiet powder','Silence the next powder shot this turn. Shed 8 Wake.',{silence:1,noise:-8}),

    iron('shade','In the lee',1,5,-7,'{power} · +7 if quiet','Bow {power}. Add 7 at 30 Wake or less.',{when:'quiet',then:{power:7}}),
    ward('haze','Pale mist',1,5,'5 · +8 if quiet','Gain 5 guard. Add 8 at 30 Wake or less.',{when:'quiet',then:{guard:8},noise:-5}),
    gun('choir','Choir shot',1,7,17,'{power} · Bow → +6','Side {power}. Add 6 after a bow hit this turn.',{when:'bowHit',then:{power:6}}),

    charge('sable','Black powder',1,'Quiet · +5 hit','Silence the next powder shot. Add 5 to the next hit.',{silence:1,bonus:5}),
    iron('tuning','Tuning fork',2,12,-16,'{power} · Bank +5','Bow {power}. A hit adds 5 to your first hit next turn.',{hit:{next:{bonus:5}}}),
  ],
  // Cinder Strait. Work with hot guns, spend Wake and keep a repair in hand.
  [
    repair('bucket','Bucket chain',1,1,2,'Fix · −11 Wake','Fix one. Restore {heal} hull. Shed 11 Wake.',{noise:-11,icon:'pump'}),
    gun('flare','Signal flare',0,3,18,'{power} · 370 m','Wide side shot for {power} at up to 370 m.',{range:370,half:49}),
    ward('boiler','Boiler doors',1,7,'7 · +6 if hot','Gain 7 guard. Add 6 at 60 Wake or more.',{when:'hot',then:{guard:6}}),

    gun('redShot','Red shot',1,8,19,'{power} · +7 if hot','Side {power}. Add 7 at 60 Wake or more.',{when:'hot',then:{power:7}}),
    crew('coolant','Draw steam',0,'−15 · 5 if hot','Shed 15 Wake. Gain 5 guard if you had 60 or more.',{noise:-15,when:'hot',then:{guard:5}}),
    sail('blast','Blast turn',1,72,'Right · Hot +6','Turn right 72°. At 60+ Wake, next hit +6.',{when:'hot',then:{bonus:6}}),

    repair('quench','Quench',0,1,2,'Fix · Guns → −22','Fix one. Heal {heal}. Shed 22 Wake after firing guns.',{when:'fired',then:{noise:-22}}),
    gun('furnace','Furnace mouth',2,18,36,'{power} · Wide arc','Wide side shot for {power} within 245 m. Loud.',{range:245,half:52}),
  ],
  // Verdigris. Clear faults before attacking or build a breastwork of timber.
  [
    repair('tar','Tar seams',1,1,2,'Fix · Next +3','Fix one. Restore {heal} hull. Next hit +3.',{bonus:3}),
    ward('timbers','Green timber',1,5,'5 · Bank 4','Gain 5 guard and start next turn with 4.',{next:{guard:4}}),
    iron('thorn','Thorn',1,5,-5,'{power} · Fix → +6','Bow {power}. Add 6 after fixing a fault this turn.',{when:'fixed',then:{power:6}}),

    crew('graft','Graft wood',0,'Fix → 9 guard','Gain 2 guard, or 9 after fixing a fault.',{guard:2,when:'fixed',then:{guard:7}}),
    repair('stitch','Copper stitch',1,2,3,'Fix two · Heal {heal}','Repair up to two stations and restore {heal} hull.'),
    gun('roots','Root cannon',1,6,14,'{power} · Fix → +8','Side {power}. Add 8 after fixing a fault.',{when:'fixed',then:{power:8}}),

    repair('rebirth','Second spring',2,3,5,'Fix all · Bank 7','Fix all faults. Heal {heal}. Begin next turn with 7 guard.',{next:{guard:7}}),
    ward('bark','Living armour',1,7,'7 · Fix → +9','Gain 7 guard. Add 9 after fixing a fault.',{when:'fixed',then:{guard:9}}),
  ],
  // Mourning. The order clock and a spare pair of hands matter here.
  [
    crew('relief','Relief watch',0,'1 assist · −4','Save 1 crew on the next paid order. Shed 4 Wake.',{assist:1,noise:-4}),
    ward('firstLight','First light',1,6,'6 · Bell I +6','Gain 6 guard. Double it at bell I.',{when:'first',then:{guard:6}}),
    sail('lastLight','Last light',1,-64,'Left · IV 9 guard','Turn left 64°. Gain 9 guard at bell IV.',{when:'last',then:{guard:9}}),

    crew('bosun','Bosun’s call',1,'2 assists · +3','Save 1 crew on each of the next two paid orders. Next hit +3.',{assist:2,bonus:3}),
    iron('toll','Toll collector',1,7,-10,'{power} · IV +8','Bow {power}. Add 8 at bell IV.',{when:'last',then:{power:8}}),
    gun('watchGun','Watch gun',2,11,20,'{power} · I saves 1','Side {power}. Costs 1 less crew at bell I.',{when:'first',then:{cost:-1}}),

    crew('shadows','Night watch',0,'Bank crew · +5','Next turn, save 1 crew on a paid order and add 5 to the first hit.',{next:{assist:1,bonus:5}}),
    gun('requiem','Requiem',2,12,24,'{power} · IV +10','Side {power}. Add 10 at bell IV.',{when:'last',then:{power:10}}),
  ],
];
