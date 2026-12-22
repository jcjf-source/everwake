import { orders, incoming, lanes } from '../systems/naval.js';

// Capture positions and actual overlaps before the next forecast moves
// either vessel. There is no prediction of the random powder roll here.
const actions={
  spear:'harpoon','station.lance':'pike',guns:'powder','station.grape':'grape',chain:'chain',
  mortar:'mortar',spark:'ember',ram:'ram',relic:'toll',sun:'sun',mirror:'mirror',
  guard:'brace',ward:'brace',mist:'mist',ink:'ink',repair:'mend',patch:'mend',quench:'mend',
  'station.felt':'muffle',hook:'hook','station.lines':'cut',
  leadline:'cut',ballast:'brace',needle:'mirror',maul:'mortar',bloodcoral:'mend',knell:'toll',
};
export function firePlan(s,id,at) {
  const b=s.battle;
  if (!b || b.breach) return null;
  const returning=id==='end';
  const repair=id.startsWith('fix');
  const style=returning?b.kind:repair?'mend':id==='guns' && b.muffled?'hush':actions[id];
  if(!style) return null;
  const order=orders(s).find(o=>o.id===id);
  if(!order || order.disabled) return null;
  const home=lanes(b);
  const forecast=returning?incoming(s):null;
  const crest=forecast?.wave;
  const target=repair?home[Number(id.at(-1))]:b.pos;
  const projectiles=[];
  const send=(from,to,result='hit')=>projectiles.push({from,to,result});
  if (returning) {
    for(const to of b.targets) {
      const i=home.indexOf(to);
      const reach=b.kind==='kraken'?.43:.73;
      const origin=b.enemy+Math.max(-reach,Math.min(to-b.enemy,reach));
      send(origin,to,i<0?'water':forecast.harm[i]>0?'hit':'guard');
    }
  } else if (id==='guns') {
    for(const to of home) send(b.pos+(to-b.pos)*.67,to,Math.abs(to-b.enemy)<=1?'hit':'water');
  } else if (style==='harpoon' || style==='pike') send(b.pos+.82*b.facing,home[2]);
  else if (order.hit || id==='spark' || id==='hook') send(b.pos,b.enemy);
  const loss=forecast?.loss??0;
  return {at,id,style,returning,projectiles,crest,falling:forecast?.chain,loss,target,lost:loss>0,
    hp:b.hp,hit:Math.min(b.hp,order.hit??0),enemy:b.enemy,shatters:!!order.shatters,
    direct:style==='harpoon' && home[2]===b.weak};
}
