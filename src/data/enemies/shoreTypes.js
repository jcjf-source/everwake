/** The lost companies. Each pair teaches the moves of a captain who
 * guards one of the six chain islands. Only the Reach loads this roster. */
import { supplyShoreEnemies } from '../enemies.js';

const blow=(name,fields)=>({kind:'attack',name,...fields});
const pause=(name,fields)=>({kind:'wait',name,...fields});
const shield=(block,fields)=>({kind:'guard',block,...fields});
const parry=(less,fields)=>({kind:'counter',name:'parry',less,...fields});
const raise=(rage,balk)=>({kind:'roar',rage,balk});
const observe=(strike,guard,still)=>({kind:'watch',answers:{strike,guard,still}});
const hide=(block)=>({id:'thickHide',name:'Shell armour',block,
  about:'soaks up '+block+' of the first strike each turn. Pierce, Sunder and spells slip through.'});
const thorn=(heal)=>({id:'regrowth',name:'Blood root',heal,
  about:'regains '+heal+' health each turn unless bleeding.'});
const glass={id:'brittle',name:'Glass bones',from:11,about:'single hits of 11 or more deal half as much again.'};
const coal={id:'fireborn',name:'Live coal',about:'Burn cannot take hold.'};

function soldier(id,name,health,attack,defense,pattern,behaviour,extra={}) {
  return {id,name,health,attack,defense,pattern,behaviour,...extra};
}
function captain(id,name,health,attack,defense,staged,patterns,behaviour,extra={}) {
  const [pattern,...more]=patterns;
  const phases=more.map((next,i)=>({below:(more.length-i)/patterns.length,pattern:next}));
  return soldier(id,name,health,attack,defense,pattern,behaviour,{phases,staged,...extra});
}

const companies=[
  [
    soldier('saltHook','Salt hook',51,9,0,[
      blow('drag',{grip:10}),blow('pullUnder',{on:'hold',by:7}),pause('circle',{open:3}),
    ],'A line runs from his hook into the surf. Block the hook or hit him for 10 to cut yourself free.'),
    soldier('bellGuard','Bell guard',59,10,1,[
      shield(9),blow('hammer',{behind:true,more:7}),blow('sweep',{bleed:2}),
    ],'A child rings the bell inside its chest. Strip all its Block to silence the hammer.'),
    captain('sexton','Drowned Sexton',128,12,1,['Vespers','The toll'],[
      [blow('drag',{grip:12}),blow('pullUnder',{on:'hold',by:8}),shield(12),blow('hammer',{more:8,behind:true})],
      [pause('gather',{open:3}),blow('slam',{more:9,breaks:12}),blow('sweep',{hits:2,less:5})],
    ],'The bell swings faster as it cracks. Cut the first line. After the toll, meet the slam with 12 Block or Ward to throw him.'),
  ],
  [
    soldier('oarBreaker','Oar breaker',78,12,1,[
      blow('sweep',{bleed:2}),blow('lunge',{on:'bleed',by:7,breaks:12}),pause('circle',{open:4}),
    ],'Two hands grip each end of the oar. Stop the cut or the lunge finds the wound. Meet it with 12 Block.'),
    soldier('gibbet','Gibbet man',73,11,2,[
      parry(6,{bleed:1}),blow('drag',{grip:13}),blow('pullUnder',{drain:1,on:'hold',by:5}),
    ],'They hanged him from the mainmast with his own net. Cast a spell or strike with Reach during his parry.'),
    captain('shipBreaker','Shipbreaker',168,15,2,['Oak ribs','Bare iron'],[
      [shield(15,{rage:2,balk:20}),blow('hammer',{behind:true,more:9}),blow('drag',{grip:14})],
      [parry(8,{bleed:2}),blow('sweep',{on:'bleed',by:6}),blow('slam',{breaks:16,more:9})],
    ],'A hundred figureheads line her armour. Deal 20 before the guard rises or crack it before the hammer. She parries in bare iron.',{trait:hide(4)}),
  ],
  [
    soldier('rimeBride','Rime bride',96,14,1,[
      blow('chillTouch',{chill:2}),blow('blast',{on:'chill',by:8}),pause('breath',{chill:1,open:3}),
    ],'The frost spreads from her wedding ring. Spend Glow to clear Chill before the blast.',{trait:glass}),
    soldier('glassSinger','Glass singer',88,13,1,[
      {kind:'ward',block:11,shroud:true},blow('blast',{on:'glow',by:2}),blow('chillTouch',{chill:2,drain:1}),
    ],'The choir sings through one open mouth. Strike before it wards the line. Spend Glow before the note breaks.'),
    captain('cantor','Hollow Cantor',216,17,2,['First voice','Answering choir'],[
      [blow('chillTouch',{chill:2}),blow('blast',{on:'chill',by:9}),pause('breath',{chill:2,balk:23})],
      [pause('channel',{chill:1,block:14}),blow('blast',{hits:2,less:7,on:'glow',by:1}),blow('lash',{past:true,less:7})],
    ],'The voice below the ice sings back a beat later. Break the glass with heavy blows and spend Glow before the double blast.',{trait:glass}),
  ],
  [
    soldier('ashTender','Ash tender',96,15,1,[
      raise(6,19),blow('hammer',{vent:true}),blow('sweep',{hits:2,less:7}),
    ],'Stolen breath feeds the coals. Deal 19 damage now to stop the roar. The hammer spends double Rage.',{trait:coal,fireborn:true}),
    soldier('slagKnight','Slag knight',116,16,3,[
      blow('hammer',{breaks:16,more:4}),shield(14,{rage:4}),blow('slam',{vent:true,behind:true}),
    ],'Steam whistles from every joint. Catch the hammer on 16 Block or break through the raised shield.',{trait:hide(5)}),
    captain('provost','Cinder Provost',252,19,3,['Red heat','White heat'],[
      [raise(7,24),blow('hammer',{vent:true,on:'block',by:1,less:7}),shield(16,{rage:4}),blow('slam',{vent:true,behind:true})],
      [blow('sweep',{hits:2,less:7}),pause('draw',{rage:6,open:4,balk:27}),blow('slam',{vent:true,more:4,breaks:20})],
    ],'Each point of Block feeds the red hammer. Use Ward or Dodge. Hit hard before the furnace draws breath. Meet the white slam with 20 Block.',{trait:hide(5),unbowed:50,unbowedRage:1}),
  ],
  [
    soldier('vineWidow','Vine widow',117,16,2,[
      blow('lash',{spores:3}),pause('puff',{spores:3,open:2,balk:20}),blow('blast',{on:'spores',by:3}),
    ],'Flowers grow through the cloth over her eyes. Guard brushes off two Spores. Six burst for 9 damage.',{trait:thorn(5)}),
    soldier('gardenHand','Garden hand',110,17,2,[
      blow('drag',{grip:18}),blow('pullUnder',{drain:1,on:'hold',by:8}),parry(9,{drain:1}),
    ],'The hand has buried its owner. Strike it loose and block the next blow or it eats what it takes.'),
    captain('rootSaint','Root Saint',302,19,3,['The graft','Flowering'],[
      [blow('drag',{grip:21}),blow('pullUnder',{drain:1,on:'hold',by:9}),pause('roots',{grip:19,open:3})],
      [blow('lash',{past:true,less:6,spores:3}),pause('puff',{spores:4,balk:28}),blow('blast',{hits:2,less:8,on:'spores',by:2})],
    ],'Bleed keeps the roots from mending. Dodge the first lash when the flowers open. Guard sweeps off Spores before the double blast.',{trait:thorn(8),unbowed:50}),
  ],
  [
    soldier('gravePilot','Grave pilot',124,18,2,[
      observe(blow('sweep',{bleed:2}),pause('circle',{open:4}),raise(5,17)),
      blow('lunge',{on:'bleed',by:9}),blow('lash',{past:true,less:8}),
    ],'The pilot steers by your hands. Finish the watch with a guard to make him circle. Ward or Dodge catches the lash.'),
    soldier('boneMarine','Bone marine',132,18,3,[
      blow('hammer',{breaks:20,more:4}),parry(10,{bleed:2}),blow('sweep',{hits:2,less:7}),
    ],'His drowned comrades stand inside the cuirass. Throw him with 20 Block and save spells for the parry.',{trait:hide(6)}),
    captain('pallbearer','Last Pallbearer',354,21,3,['The muster','Burial at sea','No survivors'],[
      [observe(blow('sweep',{bleed:3}),pause('circle',{open:3}),raise(6,20)),blow('lunge',{on:'bleed',by:10}),shield(18,{rage:3})],
      [blow('drag',{grip:22,past:true,less:7}),blow('pullUnder',{on:'hold',by:10,drain:1}),blow('lash',{past:true,less:10})],
      [blow('hammer',{breaks:24,more:8}),raise(6,30),blow('sweep',{vent:true,hits:2,less:7})],
    ],'One coffin still lies open. Finish the watch with Guard. Dodge the line at sea. Meet the last hammer with 24 Block.',{unbowed:46,unbowedRage:1}),
  ],
];

export const COMPANIES=companies.map((row,sea)=>row.map((d,role)=>({
  ...d,shore:{sea,role},detectRange:3,leashRange:7,moveEvery:1,attackRange:1,habitat:{},
  loot:role===2?[[1,{healingPotion:1}]]:[[5,{food:1}],[2,{herbs:1}],[1,{healingPotion:1}]],
})));
for(const row of COMPANIES) for (const d of row) Object.freeze(d.shore);

/** How strong each of them is on a new chart: { type: { health, attack } }. The numbers above were set against a
 * traveller fresh from the sanctuary. Nobody comes down the stair like that, so a chart drawn since 2026-12-24 brings
 * them up to a deck that has beaten a keeper (tools/sim/landfalls.mjs). An older chart keeps the numbers above.
 * A weaker deck than that loses to a pair of them, in every sea: what lets it through is that a pair that has beaten a
 * captain leaves one behind (world/seaChart.js shoreGuard), not these numbers. */
const HARDER=[[1.2,3],[1.25,7],[1.15,2],[1.2,6],[1.2,6],[1.25,6]],CAPTAIN=[1.25,2];
export const SHORE_STRENGTH=Object.freeze(Object.fromEntries(COMPANIES.flatMap((row,sea)=>row.map((d,i)=>{
  const [times,more]=i===2?CAPTAIN:HARDER[sea];
  return [d.id,Object.freeze({health:Math.round(d.health*times),attack:d.attack+more})];
}))));
supplyShoreEnemies(COMPANIES.flat());
