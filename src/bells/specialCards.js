import { sail, iron, gun, crew, repair, ward, charge } from './patterns.js';

// A berth lends one of these three cards. Changing ship returns it to
// the berth, so a Skiff ability cannot accidentally travel onto the Ark.
export const SIGNATURES=[
  [
    iron('wick','Lantern wick',1,6,-8,'{power} · Stern +9','Bow {power}. Add 9 more on a stern hit.',{stern:9}),
    sail('wisp','Wisp turn',0,48,'Right · Next +4','Turn right 48°. Next hit +4.',{bonus:4}),
    ward('shutter','Shutter lamp',0,5,'5 · −18 Wake','Gain 5 guard and shed 18 Wake.',{noise:-18}),
  ],
  [
    sail('reefRun','Reef run',0,-63,'Left · Fast','Turn left 63°. Speed up 13 m per bell. Gain 5 guard.',{extra:13,guard:5}),
    gun('flyby','Flyby',1,7,13,'{power} · Turn → +9','Side {power} in a wide arc. Add 9 after a turn.',{half:45,range:285,when:'turned',then:{power:9}}),
    sail('jibe','Snap gybe',0,123,'Hard right · +4','Turn right 123°. Gain 4 guard and shed 9 Wake.',{guard:4,noise:-9}),
  ],
  [
    iron('narwhal','Narwhal',1,9,-10,'{power} · 350 m','Bow {power} at up to 350 m. A hit readies a free crew assist.',{range:350,half:45,hit:{assist:1}}),
    iron('sound','Sounding line',1,6,-16,'{power} · Quiet +8','Wide bow shot for {power}. Add 8 at 30 Wake or less.',{half:76,when:'quiet',then:{power:8}}),
    crew('tow','Whale tow',0,'Bow → 10 guard','Gain 3 guard, or 10 after a bow hit. Next hit +3.',{guard:3,bonus:3,when:'bowHit',then:{guard:7}}),
  ],
  [
    gun('squall','Squall battery',2,13,20,'{power} · Storm +9','Side {power}. Add 9 if you chose a squall.',{when:'storm',then:{power:9}}),
    repair('dryPowder','Dry powder',1,2,2,'Fix two · Quiet','Fix two. Heal {heal}. Silence your next powder shot.',{silence:1}),
    charge('relay','Gun relay',0,'Guns → 2 assists','Next hit +4. After firing guns, save 1 crew on each of two paid orders.',{bonus:4,when:'fired',then:{assist:2}}),
  ],
  [
    gun('casemate','Casemate',2,11,17,'{power} · 9 guard','Side {power}. Gain 9 guard.',{guard:9}),
    ward('citadel','Citadel',1,10,'10 · Bank 6','Gain 10 guard. Start next turn with 6.',{next:{guard:6}}),
    charge('anvil','Anvil blow',1,'+4 · Guard → +10','Next hit +4, or +10 with at least 6 guard.',{bonus:4,when:'guarded',then:{bonus:6}}),
  ],
  [
    gun('hollow','Hollow shot',1,11,10,'{power} · Quiet +5','Side {power}. Add 5 at 30 Wake or less.',{when:'quiet',then:{power:5}}),
    sail('smuggler','Smuggler’s turn',1,55,'Right · Quiet shot','Turn right 55°. Silence your next powder shot. Shed 14 Wake.',{noise:-14,silence:1}),
    iron('lantern','Far light',1,8,-11,'{power} · Guns → +9','Bow {power} at up to 315 m. Add 9 after firing guns.',{range:315,when:'fired',then:{power:9}}),
  ],
  [
    crew('conclave','Conclave',0,'Bank 7 · +6','Start next turn with 7 guard and +6 on your first hit.',{next:{guard:7,bonus:6}}),
    sail('arkWheel','Ancient wheel',1,-162,'Reverse · Guard','Turn left 162°. Gain 8 guard. Next hit +3.',{guard:8,bonus:3}),
    repair('rites','Old rites',1,3,3,'Fix all · Assist','Fix all faults. Restore {heal} hull. Save 1 crew on the next paid order.',{assist:1}),
  ],
];

// One legendary berth, one use in a duel. The first six answer local
// hazards. The last three reward overcoming the Admiral in different approaches.
export const LEGENDS=[
  sail('reefCrown','Reef crown',0,-108,'Left · 10 · +7','Turn left 108°. Gain 10 guard. Next hit +7.',{guard:10,bonus:7}),
  gun('wreck','Wreck breaker',1,13,22,'{power} · Next +12','Wide side {power}. On hit, add 12 to the next hit.',{half:56,hit:{bonus:12}}),
  iron('glass','Glass lance',1,17,-27,'{power} · Silent guns','Wide bow {power} out to 365 m. Silence the next powder shot.',{range:365,half:72,silence:1}),
  gun('sunfall','Sunfall',2,23,31,'{power} · Hot +10','Side {power}. Add 10 at 60 Wake or more. Wide arc.',{half:51,when:'hot',then:{power:10}}),
  repair('garden','Sunken garden',1,3,10,'Fix all · {heal} · 10','Fix all stations. Heal {heal} and gain 10 guard.',{guard:10}),
  crew('still','Still the bell',0,'3 assists · 9','Save 1 crew on each of three paid orders. Gain 9 guard. Shed 24 Wake.',{assist:3,guard:9,noise:-24}),
  gun('keelhaul','Keelhaul',1,21,19,'Left · Fire {power}','Turn left 54°, then fire a wide side shot for {power}.',{bend:-54,half:48,range:360}),
  iron('blackMoon','Black moon',1,19,-26,'Right · Bow {power}','Turn right 90°, then fire ahead for {power}. On hit gain 12 guard.',{bend:90,half:75,range:325,hit:{guard:12}}),
  sail('tempest','Ride the storm',0,116,'Right · +13','Turn right 116°. Next hit +13. Silence two powder shots. Gain 8 guard.',{silence:2,guard:8,bonus:13}),
];
