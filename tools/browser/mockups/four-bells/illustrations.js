import { engraving } from './engravings.js';
import { INDEX } from '../../../../src/bells/catalogue.js';
import { ROLE_CARDS } from '../../../../src/bells/roles.js';
import { SEAS } from '../../../../src/data/archipelago.js';

// Small illustrated scenes for the fan, deck browser and bell markers.
// Use the same faceted silhouettes as the inland battle cards.
const path=(d,fill,extra='')=>`<path d="${d}" fill="${fill}" ${extra}/>`;
const line=(d,tone,width=1)=>path(d,'none',`stroke="${tone}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
const disc=(x,y,r,tone)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${tone}"/>`;
const oval=(x,y,w,h,tone)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${tone}"/>`;
const move=(x,y,scale,angle,scene)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${scene}</g>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const salt='#fff1cb',ink='#130f1a',amber='#ffb467',fire='#f65b21',mint='#7ffadd',ice='#a3ddff';

function burst(x,y,r,tone) {
  return move(x,y,r,0,repeat(13,i=>move(0,0,.55+i*17%8/13,360*i/13,
    path('M-3 0 0-36 4-6Z',i%2?tone:salt))))+disc(x,y,r*11,salt);
}
function stars(tone) {
  return repeat(23,i=>move((19+71*i)%167,(i*47)%61,.35+i%5*.15,19,
    i%4?disc(0,0,1,tone):path('M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z',salt)));
}
function wash(tone) {
  return path('M-4 67 36 60 62 63 96 55 135 63 170 53 170 100H-4Z','#0e1d2e')+
    path('M0 80 33 64 59 78 125 66 168 72V100H0Z','#162e3f')+
    repeat(23,i=>move((i*57)%170,(i*37)%27+64,.58+i%4*.24,-6,path('M-13 2 4-2 14 0 5 0-2 2Z',i%3?tone+'73':salt+'c7')));
}
function sky(tone) {
  return path('M-5 14 32 19 72 7 39 25 65 22 15 39-6 36ZM174 5 125 11 78 38 134 21 111 34 174 18Z',ink+'77')+
    path('M-4 39 35 36 64 27 40 41-4 53ZM173 20 138 36 98 45 170 39Z',tone+'36')+stars(tone)+wash(tone);
}
function eclipse(x,y,hue) {
  return disc(x,y,24,hue+'1a')+disc(x,y,18,hue+'40')+disc(x,y,14,hue+'99')+disc(x,y,12,salt)+disc(x+.6,y,10.6,ink);
}
const deck=path('M0 80 168 68V100H0Z','#301720')+repeat(10,i=>path(`M${i*17} 76 l-12 25h11l8-27Z`,i%2?'#ab5142':'#6a3331'))+line('M0 79 168 69','#f29c5e',2);
function cannon() {
  const wheel=disc(0,0,14,ink)+disc(0,0,11,'#b55d35')+disc(0,0,8,'#462434')+
    repeat(5,i=>move(0,0,1,i*72,line('M0 0 0-11','#faab61',2)))+disc(0,0,4,salt)+disc(0,0,2,ink);
  return deck+burst(125,30,1.6,fire)+burst(125,30,1.05,amber)+
    move(68,54,1,-23,
    path('M-31-15H-21L41-9V-12H51V12H41V9L-25 15-35 10-40 2-38-8Z',ink)+
    path('M-31-13H-21L43-7V6L-22 8-36 3Z','#815669')+
    path('M-32-10 -27-13 42-7 43-4-34-5Z',salt)+path('M-34-4 42-3V1L-36 2Z','#b68779')+
    repeat(4,i=>move([-25,-16,30,43][i],0,i<2?1:.76,0,path('M0-16H5V15H0Z',amber)+path('M0 0H5V15H0Z','#8b442d')))+
    path('M47-12 55-9V10L47 12Z','#48212c')+oval(52,0,4,8,ink)+oval(52,0,2,6,fire))+
    path('M17 72 41 61 87 53 107 69 104 79 14 85Z','#4b2324')+
    path('M21 71 79 56 90 65 18 79Z','#db803e')+move(48,76,.87,0,wheel)+move(94,70,1.08,0,wheel)+
    repeat(13,i=>move(113+47*Math.sin(i*2.42),25+34*Math.cos(i*2.42),.47+i%3*.22,i*139,path('M-1-3 2 4 1-4Z',salt)));
}
function schooner(dir,tone) {
  const canvas=tone===mint?'#afffeb':'#ffdda1';
  const hull=path('M-38-3-21 0 26-2 47-12 32 6 13 12-27 11Z',ink)+
    path('M-37-4 12-2 44-11 29-2 0 4-33 1Z','#d17e45')+
    line('M-27 6 20 4 37-4M-14-3V-53M11-2V-66M21-2 54-18',amber,1.7)+
    path('M10-64 31-62 24-59 28-55 11-57Z',tone)+
    repeat(4,i=>disc(10-i*8,4,1.1,salt));
  const sail=path('M-16-5-13-25 16-24 22 0 2-6-20 1Z',canvas)+
    path('M-13-25-5-15 16-24 1-8-20 1Z',salt)+path('M1-7 16-24 22 0Z',tone+'ad')+line('M-17-26 18-25',ink,2);
  return move(84,67,1,-14*dir,hull+move(-16,-8,.7,0,sail)+move(-16,-27,.57,0,sail)+
    move(9,-10,1,0,sail)+move(8,-36,.81,0,sail)+path('M24-14 24-43 45-22Z',salt))+
    path('M0 76 21 69 60 81 94 76 112 68 153 64 106 84 89 86 124 86 53 103 2 98Z','#215773')+
    path('M4 75 37 72 86 86 126 64 161 61 120 72 93 90 26 81Z',ice)+
    path('M48 89 94 89 119 75 161 64 116 81 86 95Z',salt)+
    repeat(15,i=>move(44+i*6,61+(i*9)%22,.4+i%4*.22,i*7,path('M0-6 2 4H0Z',salt)));
}
function seaTurn(dir,tone) {
  const sign=line('M127 69C178 81 128 98 47 83L19 69',ink,8)+line('M127 69C178 81 128 98 47 83L19 69',tone,4)+
    path('M8 60 42 63 22 71 20 87Z',tone);
  return eclipse(dir===1?124:42,20,tone)+schooner(dir,tone)+(dir===1?sign:'<g transform="translate(168 0) scale(-1 1)">'+sign+'</g>');
}
const keg=path('M-21-23Q0-34 21-23L25-3 20 23Q0 33-20 23L-25-3Z',ink)+
  path('M-20-20 19-20 22 0 17 22 0 25-18 21-22 4Z','#b7512b')+
  path('M-20-21-11-20-14 21-18 20-23 0Z',amber)+
  repeat(5,i=>line(`M${-14+i*7} -21l${i-2} 20 ${2-i} 23`,'#66312c',1.7))+
  repeat(2,i=>move(0,i?13:-12,1,0,path('M-23-4Q0 3 23-4V2Q0 10-23 2Z','#342334')+line('M-21-4Q0 3 21-4',salt,1.8)))+
  oval(0,-22,20,6,'#ffd081')+oval(0,-22,17,4,'#562226');
function barrels(){
  return deck+move(108,55,.96,19,keg)+move(64,55,1.22,-12,keg)+
    line('M58 29Q55 12 75 17T98 10M116 35Q120 14 95 13',amber,3.6)+burst(93,14,.67,amber)+
    line('M56 45 69 68M68 45 56 68',salt,3);
}

function pail() {
  const bucket=path('M-27-17H27L21 23 3 28-20 23Z','#51252a')+
    path('M-26-16-5-9 18-15 13 25-8 25-20 21Z','#b77246')+
    repeat(6,i=>line(`M${-23+i*9} -14l${5-i*2} 36`,'#5e302c',1.73))+
    line('M-24-5Q0 7 24-5M-21 15Q0 26 21 15',ink,6)+
    line('M-24-8Q0 4 24-8M-21 12Q0 23 21 12',salt,1.89)+
    oval(0,-17,27,9,salt)+oval(0,-17,24,7,'#224162')+oval(-3,-16,19,5,ice)+
    line('M-21-5Q-23-58 6-47Q24-42 22-7','#c6ab92',3);
  return deck+move(69,54,1,20,bucket)+
    path('M59 35 96 34 118 45 126 63 152 83 127 82 104 65 92 51Z','#2c8cba')+
    path('M64 37 93 39 106 50 126 73 105 62 94 47Z',ice)+
    path('M24 90 92 78 110 74 91 60 121 74 156 56 136 77 168 82 149 90Z',ice)+
    path('M100 67 125 79 145 72 132 84Z',salt)+repeat(14,i=>disc(92+65*Math.sin(i*.17),43+27*Math.cos(i*1.72),i%3+.5,ice));
}
function shield(tone) {
  return burst(46,33,.86,'#fa9476')+move(86,50,1,9,
    path('M-33-26 0-42 33-26 29 10 17 29 0 41-17 29-29 10Z',ink)+
    path('M-30-25 0-39 30-25 26 10 14 27 0 38-14 27-26 10Z','#d69a56')+
    path('M-30-25 0-39 0 37-16 26-26 10Z',salt)+
    path('M-25-22 0-32 24-22 20 7 12 21 0 31-12 21-20 7Z','#382d57')+
    path('M-25-22 0-32 0 31-12 21-20 7Z','#605184')+
    path('M-22-18 0-30 22-19 0-15Z',tone)+
    line('M0-22V18M-9-12H9M-14 4Q-11 13 0 18Q11 13 14 4',salt,3.1)+
    disc(0,-21,5,salt)+disc(0,-21,2,ink)+path('M-18-2-8 4-16 9ZM18-2 8 4 16 9Z',salt))+
    repeat(8,i=>move(113+i*6,-1+i*6,1,35,line('M0-8V24',salt,1.1)));
}
function hammer() {
  return deck+burst(115,65,.71,amber)+
    move(80,47,1,39,path('M-6-30H6V53H-6Z','#4c1c21')+path('M-4-25H1V52H-4Z','#d79d66')+
    path('M-35-35H27L33-29V-9H-28L-35-17Z',ink)+
    path('M-31-33H26L18-26H-24Z',salt)+path('M-24-26H20V-12H-24Z','#b7c8cd')+
    path('M20-26 28-32 31-26V-10H20Z','#576073')+line('M-4-32V-12',amber,6))+
    line('M123 65 111 80M116 60 129 70',ice,3);
}
function shot() {
  return line('M-1 84 69 49 134 34 171 13',ink,7)+
    repeat(17,i=>move(10+i*10,76-i*4,1,-18,line('M-7 3Q-14-3 0-3T4 3H-7','#c9c6bc',2.3)))+
    [[46,61,22],[115,28,18]].map(([x,y,r])=>disc(x,y,r+2,amber)+disc(x,y,r,ink)+disc(x-5,y-6,r*.66,'#434161')+oval(x-10,y-10,5,3,salt)).join('');
}
const harpoon=line('M-8 96 117 26',ink,13)+line('M-8 92 117 22',amber,4)+
  path('M63 34 157 4 100 69 101 40Z',salt)+path('M77 34 157 4 101 40 100 69 110 28Z','#5fadb2')+
  path('M103 35 153 7 98 49Z',mint)+line('M55 47 63 60M59 45 67 58M63 43 71 56',salt,2)+
  line('M59 53Q89 92 26 85T3 58','#ffd07c',3);
function tack(left) {
  const curl='M124 88C132 32 100 31 59 33';
  const arrow=line(curl,ink,18)+line(curl,ice,10)+
    path('M27 34 69 7 63 33 70 59Z',ink)+path('M34 34 64 14 58 33 65 54Z',salt)+
    line('M112 88C117 60 110 50 93 46M136 78Q136 51 128 42',salt,1.8);
  return eclipse(left?139:34,17,ice)+(left?arrow:'<g transform="translate(168 0) scale(-1 1)">'+arrow+'</g>');
}
const art={
  cutRig:()=>eclipse(37,25,mint)+move(15,5,.79,3,schooner(-1,fire))+
    line('M2 89Q74 61 142 28M-3 80Q64 54 135 20',salt,2)+move(88,47,.98,35,engraving('anchor',mint)),
  kegRaid:()=>move(37,5,.8,7,schooner(1,amber))+burst(105,43,1.47,fire)+
    move(-11,17,.8,-9,barrels())+burst(72,53,.56,amber),
  guns:cannon,port:()=>seaTurn(1,amber),star:()=>seaTurn(-1,amber),pump:pail,brace:()=>shield('#c7b3ff'),
  screen:()=>eclipse(125,18,'#b6a5fb')+shield(ice),mend:hammer,charge:barrels,
  shelter:()=>eclipse(42,23,ice)+move(88,43,1,-8,engraving('wall',ice)),
  rally:()=>burst(87,41,1.64,fire)+move(86,42,.96,18,engraving('bell',amber)),
  left:()=>tack(true),right:()=>tack(false),patch:()=>deck+move(85,48,.88,40,engraving('spanner',ice)),
  iron:()=>harpoon,snap:shot,
  slip:()=>eclipse(126,22,ice)+move(20,28,.75,-1,schooner(1,ice))+line('M40 29 136 13M46 39 145 21',ice,3),ghost:()=>seaTurn(1,mint),
  run:()=>schooner(-1,amber)+repeat(4,i=>line(`M${18+i*7} ${26+i*10}l-34 14`,salt,1.65)),
  salvage:()=>eclipse(114,22,mint)+hammer(),thunder:()=>cannon()+line('M81 0 75 20 90 15 75 45 103 9 87 12 94 0',ice,3),
};
// The centrepiece identifies the order. Behind it, each region has a
// different light and the signature cards show a ship passing astern.
const scenes={
  lee:['anchor',-19,'turn'],weather:['rose',24,'turn'],grapnel:['anchor',38,'rope'],
  traverse:['rose',36,'guns'],coils:['coil',13,'deck'],reefWall:['wall',-5,'reef'],
  keelTurn:['anchor',-48,'storm'],sally:['wall',9,'guns'],
  dart:['bolt',29,'bow'],sling:['coil',-24,'chain'],planks:['spanner',37,'deck'],
  scatter:['mask',7,'chain'],barb:['trident',37,'bow'],salvors:['anchor',12,'deck'],
  splinter:['bolt',24,'guns'],flotsam:['mask',-17,'deck'],
  fog:['eye',1,'turn'],needle:['trident',62,'bow'],felt:['coil',-8,'moon'],
  shade:['eye',-12,'bow'],haze:['pillar',0,'mist'],choir:['bell',-18,'guns'],
  sable:['mask',-12,'moon'],tuning:['trident',-7,'resonance'],
  bucket:['anchor',-29,'mist'],flare:['bolt',-20,'storm'],boiler:['wall',-7,'storm'],
  redShot:['eye',-20,'guns'],coolant:['lantern',-9,'mist'],blast:['bolt',12,'turn'],
  quench:['spanner',-38,'storm'],furnace:['pillar',6,'guns'],
  tar:['coil',13,'grove'],timbers:['wall',-7,'grove'],thorn:['sprout',34,'bow'],
  graft:['sprout',-28,'moon'],stitch:['spanner',47,'grove'],roots:['sprout',-4,'guns'],
  rebirth:['sprout',0,'reef'],bark:['wall',18,'deck'],
  relief:['bell',13,'deck'],firstLight:['lantern',14,'moon'],lastLight:['lantern',-21,'turn'],
  bosun:['bell',-23,'resonance'],toll:['bell',27,'bow'],watchGun:['lunette',22,'guns'],
  shadows:['lunette',-4,'moon'],requiem:['mask',7,'guns'],
  veilTurn:['lantern',-32,'turn'],bullseye:['eye',-1,'resonance'],
  crossfire:['rose',16,'guns'],reefSkip:['anchor',26,'reef'],
  towline:['whale',-35,'rope'],dive:['whale',39,'turn'],
  stormPump:['spanner',24,'storm'],aftershock:['bolt',-22,'chain'],
  ironWall:['wall',11,'deck'],ironTeeth:['crown',-27,'guns'],
  smokeVeil:['mask',-11,'mist'],lanternRaid:['lunette',-19,'guns'],
  fleetSignal:['bell',-18,'deck'],countermarch:['pillar',-12,'turn'],
  hushBolt:['trident',27,'mist'],boardingRun:['anchor',-45,'turn'],redFuse:['lantern',29,'guns'],
  leeGuns:['rose',-12,'guns'],coralKnife:['bolt',48,'reef'],runningPatch:['spanner',21,'turn'],
  ivoryLance:['whale',-41,'bow'],whaleLine:['coil',32,'turn'],flensing:['whale',18,'guns'],
  firebreak:['spanner',-14,'storm'],furnaceShell:['pillar',-15,'chain'],squallWheel:['rose',-24,'storm'],
  doubleHull:['wall',0,'resonance'],parapet:['crown',15,'guns'],beak:['wall',-35,'bow'],
  moonWake:['lunette',-44,'turn'],nightGuns:['eye',-7,'moon'],shootingStar:['bolt',13,'bow'],
  grandTurn:['crown',35,'turn'],mercy:['bell',9,'grove'],finalOrder:['bell',23,'chain'],
  steelBolt:['trident',40,'resonance'],netBolt:['trident',-8,'rope'],
  roundShot:['eye',15,'chain'],heatedShot:['bolt',31,'guns'],
  grape:['coil',-36,'chain'],pursuitGun:['anchor',-21,'guns'],
  backwind:['bolt',-13,'turn'],redTack:['lantern',20,'turn'],
  bail:['spanner',-19,'deck'],valves:['coil',18,'mist'],
  haul:['bell',38,'rope'],freshWatch:['rose',-14,'moon'],
  wick:['lantern',18,'bow'],wisp:['lantern',-10,'mist'],shutter:['eye',13,'moon'],
  reefRun:['rose',-30,'reef'],flyby:['bolt',-36,'guns'],jibe:['rose',-28,'turn'],
  narwhal:['whale',22,'bow'],sound:['whale',-20,'resonance'],tow:['whale',7,'rope'],
  squall:['bolt',0,'guns'],dryPowder:['spanner',13,'mist'],relay:['coil',-20,'guns'],
  casemate:['wall',-5,'guns'],citadel:['crown',27,'reef'],anvil:['spanner',44,'chain'],
  hollow:['eye',-6,'guns'],smuggler:['mask',7,'turn'],lantern:['lantern',-24,'bow'],
  conclave:['bell',18,'moon'],arkWheel:['rose',12,'resonance'],rites:['pillar',0,'grove'],
  reefCrown:['crown',-13,'reef'],wreck:['anchor',33,'chain'],glass:['trident',21,'resonance'],
  sunfall:['eye',-7,'storm'],garden:['sprout',0,'grove'],still:['bell',4,'mist'],
  keelhaul:['mask',-20,'guns'],blackMoon:['whale',0,'moon'],tempest:['bolt',26,'storm'],
};

function cut(id) {
  const [type,tilt,back]=scenes[id];
  const {rarity,sea,hullId,index,owner}=INDEX[id]??ROLE_CARDS.get(id);
  const gilded=rarity==='legendary',unique=rarity==='signature' || rarity==='hull';
  const colour=[amber,ice,'#a7deff','#ff8551','#cb99fa',mint,'#ffec94'];
  const hue=rarity==='weapon'?'#ff976f':rarity==='fitting'?mint:
    SEAS[sea??index]?.colour??colour[hullId??owner??index%7];
  const moon=eclipse(131,25,hue);
  const bolt=line('M39-5 62 21 49 29 70 50 51 44 73 82M54 29 36 30 25 45',ice,2.6);
  const stone=move(83,55,.97,0,engraving('pillar','#6b475d'));
  const rear={
    deck:()=>moon+deck,
    reef:()=>stone+wash(hue),
    bow:()=>moon+move(4,12,.86,10,harpoon),
    turn:()=>move(-15,24,.83,tilt/4,schooner(tilt<0?1:-1,hue)),
    storm:()=>bolt+burst(126,51,1.28,fire),
    moon:()=>move(-122,1,2.2,0,eclipse(96,20,hue)),
    mist:()=>moon+repeat(6,i=>path(`M0 ${24+i*11}l168 -12v9L0 ${24+i*11}Z`,hue+'78')),
    guns:()=>move(0,12,.85,0,cannon()),
    chain:()=>move(10,8,.88,-4,shot()),
    rope:()=>repeat(3,i=>line(`M-8 ${30+i*6}Q70 ${114+i*3} 181 ${21+i*7}`,goldTone,2)),
    grove:()=>repeat(4,i=>move(21+i*44,61+i%2*13,.47+i*.04,i*12-23,engraving('sprout','#53ad88'))),
    resonance:()=>repeat(4,i=>`<circle cx="84" cy="48" r="${19+i*13}" stroke="${hue}" stroke-width="2" fill="none"/>`),
  };
  const goldTone='#ffba64';
  const x=back==='guns'?106:back==='bow'?68:back==='turn'?104:84;
  const cameo=unique?move(2,25,.56,-7,schooner(1,hue)):'';
  const rays=gilded?burst(84,48,1.93,hue)+disc(84,47,38,ink+'c9'):'';
  return rear[back]()+cameo+rays+move(x,48,gilded?1.04:unique?.93:.84,tilt,engraving(type,gilded?goldTone:hue));
}

const pictures=new Map();
export function vignette(id) {
  if(!pictures.has(id)) {
    const scene=art[id]?art[id]():cut(id);
    pictures.set(id,`<svg viewBox="0 0 168 96" aria-hidden="true" preserveAspectRatio="xMidYMid slice">${sky('#dcbda3')}${scene}</svg>`);
  }
  return pictures.get(id);
}
