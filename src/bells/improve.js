// A card's cost, text and forecast all use the same equipped values.
export function improve(c,fit) {
  const rank=fit.levels[c.owner]??0;
  if(c.rarity==='weapon' || c.rarity==='fitting') {
    c.grade=rank;
    if(rank===2 && ['roundShot','steelBolt','grape','bail','backwind','freshWatch'].includes(c.id)) c.cost--;
  }
  if(c.power) c.power+=(c.school==='iron'?fit.bow:fit.guns)+(c.rarity==='weapon'?2*rank:0);
  if(!rank || c.rarity!=='fitting') return;
  if(c.fix) {
    c.heal+=2*rank;
    c.effect=c.id==='valves'?'Fix two · +{heal} · −13 Wake':'Fix one · +{heal} · 3 guard';
  }
  if(c.id==='backwind') {
    c.guard+=rank*3;
    c.effect='Right · '+c.guard+' guard';
    c.text='Turn right 58°. Gain '+c.guard+' guard.';
  } else if(c.id==='redTack') {
    c.bonus+=rank*2;
    c.effect='Left · Fast · +'+c.bonus;
    c.text='Turn left 72°. Speed up 8 m per bell. Next hit +'+c.bonus+'.';
  } else if(c.id==='haul') {
    c.guard+=rank*2;
    c.effect='Assist · '+c.guard+' guard';
    c.text='Save 1 crew on the next paid order. Gain '+c.guard+' guard.';
  } else if(c.id==='freshWatch') {
    c.next={...c.next,guard:c.next.guard+rank*3};
    c.effect='Bank '+c.next.guard+' · Assist';
    c.text='Start next turn with '+c.next.guard+' guard and a crew assist.';
  }
}
