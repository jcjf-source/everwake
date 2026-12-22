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
export function rivalFor(m,rank,boss,name,base) {
  const kind=m.kind;
  const [turn,run,chase,force,attack,style]=styles[kind];
  const depth=Math.min(rank,6);
  const patrol=m.type==='hunt'||m.type==='pursuit';
  const stages=kind==='leviathan'?4:boss?2:1;
  const hp=base+36+rank*14+depth*depth+(boss?34+rank*7:0)-(patrol?9:0);
  const armour=Math.min(7,Math.floor(rank*.6)+Number(boss)+Number(kind==='queen'));
  const power=force+Math.floor(rank*1.7)+4*Number(boss);
  const bow=5+Math.round(rank*1.6)+force+3*Number(boss);
  return {name,kind,turn,run,attack,style,hp,power,bow,reach:184+chase*32+depth*6,
    stages,armour,wide:['kraken','hydra','leviathan'].includes(kind),echo:['eel','siren'].includes(kind)};
}
// The scout sees the same salvo, station and width the next hand sees.
export function salvoAt({round,rival,firepower=0,wake},phase=0) {
  const i=(round-1+phase)%4;
  const extra=phase*2+(rival?.echo && wake>=60?4:0);
  return {i,power:[9,11,12,10][i]+firepower+extra,station:['helm','bow','guns','helm'][i],
    half:[16,21,23,18][i]+(rival?.wide?7:0)};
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
