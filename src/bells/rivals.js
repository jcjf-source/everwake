import { cardStrike, STRIKES, TACTICS } from './tactics.js';

// The lookout and the battle share these numbers. Neither scales to the
// captain's purchases. Ships of the same kind share their turning pattern.
const styles={
  reef:[-29,158,2,0,'Fangs','Close for a biting strike.'],
  corsair:[-38,143,1,1,'Round shot','Heavy powder broadside.'],
  eel:[-48,169,3,0,'Lightning','Stronger above 60 Wake.'],
  ghost:[-56,146,4,1,'Grave fire','Long reach through the mist.'],
  kraken:[-23,114,2,2,'Tentacles','Keeps a wide firing arc.'],
  raider:[-33,175,3,0,'Grapnels','Fast, with a short chase.'],
  queen:[-50,120,2,2,'Splinters','Layered hull armour.'],
  siren:[-17,153,4,0,'Refrain','Stronger above 60 Wake.'],
  ironclad:[-64,119,1,2,'Hot shot','Heavy powder broadside.'],
  hydra:[-25,131,2,1,'Venom','Keeps a wide firing arc.'],
  admiral:[-43,174,4,2,'Volley','Long reach through the mist.'],
  leviathan:[-18,126,4,3,'Undertow','Four phases. The eye opens in the fourth phase.'],
};
// Each ship declares its intent before the hand. Lead is the fraction of
// the gap it aims ahead of us. Bearing offsets and arc widths are degrees.
// The safe-route search can soften a turn to leave a way past a jammed helm.
const stalk={name:'Stalk',lead:.52,skew:0,speed:0,aim:null,width:0,power:0,
  advice:'Tracks your current heading. Tack to put your bow on target.'};
const rush={name:'Rush',lead:.64,skew:-38,speed:39,aim:0,width:-3,power:3,
  advice:'Closes the gap and aims straight ahead. Turn early to escape the narrow strike.'};
const sweep={name:'Sweep',lead:.77,skew:-6,speed:27,aim:36,width:10,power:0,
  advice:'Cuts across your course with a wide strike. Turn away from the stripes or put up guard.'};
const circle={name:'Circle',lead:.45,skew:25,speed:-17,aim:8,width:0,power:4,
  advice:'Circles out for a heavy hit. Fire from the side, then turn clear.'};
const breakOff={name:'Veer off',lead:.34,skew:42,speed:20,aim:45,width:-2,power:1,
  advice:'Pulls away and covers a turn. Shoot early or close with a sail card.'};
const crush={name:'Crush',lead:.68,skew:-29,speed:10,aim:16,width:12,power:5,
  advice:'Closes in with a heavy sweeping strike. Find cover or break the phase before IV.'};
const patterns={
  reef:[stalk,rush,breakOff,rush],
  corsair:[circle,sweep,circle,breakOff],
  eel:[sweep,breakOff,rush,sweep],
  ghost:[breakOff,circle,stalk,sweep],
  kraken:[sweep,circle,rush,crush],
  raider:[rush,stalk,sweep,rush],
  queen:[circle,breakOff,crush,circle],
  siren:[breakOff,sweep,circle,crush],
  ironclad:[circle,rush,circle,crush],
  hydra:[sweep,rush,crush,sweep],
  admiral:[circle,sweep,crush,breakOff],
  leviathan:[rush,crush,circle,crush],
};

// Card fights alternate lighter and heavier hands. A move sets the
// pressure before planning. Neither helm cards nor the camera change it.
const attacks=new Map([
  [stalk,{name:'Probe',power:9,advice:'Raise guard to protect the station. Use spare crew to set up your next hit.'}],
  [rush,{name:'Rush',power:12,advice:'Block the hit or repair the station before its next order.'}],
  [sweep,{name:'Sweep',power:8,advice:'A lighter attack leaves room for a second hit.'}],
  [circle,{name:'Volley',power:11,advice:'Raise guard before the volley or spend a fitting to absorb it.'}],
  [breakOff,{name:'Reload',power:5,advice:'A light attack. Use the opening to boost a heavy hit or repair.'}],
  [crush,{name:'Crush',power:14,advice:'Stack guard or break the phase to stop the attack.'}],
]);
const tacticsByKind={
  reef:'Keep your bow weapons ready for Bone bite.',
  corsair:'Chain two hits to stop the volley.',
  eel:'At 60 Wake or more the lightning hits harder.',
  ghost:'Hold your guns to break the spell.',
  kraken:'Play two cards that grant guard to stop the crush.',
  raider:'Boost a bow hit before the hooks land.',
  queen:'Boost a hit to pierce her armour and break the crown.',
  siren:'At 60 Wake or more the song hits harder.',
  ironclad:'Stack boosts on one heavy shot to stop the blast.',
  hydra:'Chain three weapon hits to stop the bite.',
  admiral:'Alternate boosts and attacks to silence the flagship.',
  leviathan:'Four phases. Each brings a new way to interrupt.',
};

// One rule that belongs to a single ship. The line sits on the board for
// the whole fight, so each asks for something the captain can see coming.
export const TRAITS={
  ironclad:{sealed:true,line:'Armour never opens · Boost every hit',
    text:'A hit never opens this plate for the next one. Boosted hits still go through.'},
  queen:{thorns:3,line:'Unboosted hits cost you 3 hull',
    text:'Thorns answer each weapon hit without a boost. You lose the hull at the end of the turn, through guard. The hit that sinks her or breaks a phase is free.'},
  hydra:{regrow:8,hits:3,line:'Heals 8 unless hit 3 times',
    text:'Land three weapon hits in a turn or it heals 8 hull after its attack. It never heals back into an earlier phase.'},
};

// A patrol has to outlast a good opening hand, or reading it is pointless.
// Beyond the first sea they carry 30% more hull and hit for 1 more, plus 1
// a sea. A captain learns the cards on the first ship they meet, so she
// keeps the lightest numbers (ease 2). The rest of the first sea takes half
// the hull and none of the attack (ease 1). Guardians have their own scale.
// The fifth sea is met in a hunter's hull while its captain earns the 260
// silver a flagship costs. Its attacks were a wall there: a Kraken took most
// of a sound Storm Brig. On a first tide its patrols add 2, not 5.
const share=[1,.5,0];

export function rivalFor(m,rank,boss,name,base,tactics=TACTICS) {
  const kind=m.kind;
  const [turn,run,chase,force,attack,style]=styles[kind];
  const depth=Math.min(rank,6);
  const patrol=m.type==='hunt'||m.type==='pursuit';
  const stages=kind==='leviathan'?4:boss?2:1;
  const orders=tactics===TACTICS;
  const hp=base+36+rank*14+depth*depth+(boss?34+rank*7:0)-(patrol?9:0)+
    (orders?12+depth*4+(boss?12:0):0);
  // Later captains bring thicker plate. A stern hit or a second weapon
  // still gets through, and existing battles keep their original armour.
  const plate=tactics>=2?rank+(boss && rank>0?2:0):Math.floor(rank*.6);
  const armour=Math.min(7,plate+Number(boss)+Number(kind==='queen'));
  const power=force+Math.floor(rank*1.7)+4*Number(boss);
  if(orders) {
    const ease=m.ease??Number(rank===0),weight=boss?0:share[ease];
    // The second guardian meets a starter hull. She was a wall between two
    // gentler ones, and her thorns are paid for in hull and attack.
    const young=boss && kind==='queen' && rank<2;
    const trait=TRAITS[kind];
    const press=m.sea===4 && rank===4?2:depth+1;
    // Plate that never opens counts on every hit, so a guardian wears less of it.
    const thin=2*Number(young)+2*Number(boss && !!trait?.sealed);
    return {name,kind,attack,style:tacticsByKind[kind],hp:Math.round(hp*(1+.3*weight))-36*Number(young),
      stages,armour:armour-thin,
      pattern:patterns[kind].map(m=>attacks.get(m)),strike:cardStrike(kind,ease>0),echo:['eel','siren'].includes(kind),
      power:force+rank*2+4*Number(boss)-4*Number(young)+(weight===1?press:0),
      ...(trait?{trait}:{}),cardOrders:true};
  }
  const bow=5+Math.round(rank*1.6)+force+3*Number(boss);
  return {name,kind,turn,run,attack,style,hp,power,bow,...(tactics?{pattern:patterns[kind]}:{}),reach:184+chase*32+depth*6,
    ...(tactics===2?{strike:STRIKES[kind]}:{}),
    stages,armour,wide:['kraken','hydra','leviathan'].includes(kind),echo:['eel','siren'].includes(kind)};
}
// The scout sees the same salvo, station and width the next hand sees.
export function salvoAt({round,rival,firepower=0,wake,primed},phase=0) {
  const i=(round-1+phase)%4;
  const move=rival?.pattern?.[i];
  const extra=phase*2+(rival?.echo && wake>=60?4:0);
  const strike=primed?rival?.strike:null;
  const power=firepower+extra+(strike?.extra??0);
  const station=strike?.station??['helm','bow','guns','helm'][i];
  if(rival?.cardOrders) return {i,move,power:power+move.power,station};
  return {i,move,power:power+[9,11,12,10][i]+(move?.power??0),station,
    half:strike?.half??[16,21,23,18][i]+(rival?.wide?7:0)+(move?.width??0)};
}
export function phaseOf(s) {
  const n=s.rival?.stages??1;
  return Math.min(n-1,Math.floor((s.maxFoe-s.foe)*n/s.maxFoe));
}
export function phaseCeiling(s) {
  if(!s.rival) return s.maxFoe;
  const n=s.rival.stages;
  return Math.floor(s.maxFoe*(n-phaseOf(s))/n);
}
export function threshold(s) {
  if(!s.rival) return 0;
  const n=s.rival.stages;
  return Math.floor(s.maxFoe*(n-1-phaseOf(s))/n);
}
