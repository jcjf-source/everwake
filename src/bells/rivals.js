import { STRIKES, TACTICS } from './tactics.js';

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

export function rivalFor(m,rank,boss,name,base,tactics=TACTICS) {
  const kind=m.kind;
  const [turn,run,chase,force,attack,style]=styles[kind];
  const depth=Math.min(rank,6);
  const patrol=m.type==='hunt'||m.type==='pursuit';
  const stages=kind==='leviathan'?4:boss?2:1;
  const hp=base+36+rank*14+depth*depth+(boss?34+rank*7:0)-(patrol?9:0);
  // Later captains bring thicker plate. A stern hit or a second weapon
  // still gets through, and existing battles keep their original armour.
  const plate=tactics===TACTICS?rank+(boss && rank>0?2:0):Math.floor(rank*.6);
  const armour=Math.min(7,plate+Number(boss)+Number(kind==='queen'));
  const power=force+Math.floor(rank*1.7)+4*Number(boss);
  const bow=5+Math.round(rank*1.6)+force+3*Number(boss);
  return {name,kind,turn,run,attack,style,hp,power,bow,...(tactics?{pattern:patterns[kind]}:{}),reach:184+chase*32+depth*6,
    ...(tactics===TACTICS?{strike:STRIKES[kind]}:{}),
    stages,armour,wide:['kraken','hydra','leviathan'].includes(kind),echo:['eel','siren'].includes(kind)};
}
// The scout sees the same salvo, station and width the next hand sees.
export function salvoAt({round,rival,firepower=0,wake,primed},phase=0) {
  const i=(round-1+phase)%4;
  const move=rival?.pattern?.[i];
  const extra=phase*2+(move?.power??0)+(rival?.echo && wake>=60?4:0);
  const strike=primed?rival?.strike:null;
  return {i,move,power:[9,11,12,10][i]+firepower+extra+(strike?.extra??0),
    station:strike?.station??['helm','bow','guns','helm'][i],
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
