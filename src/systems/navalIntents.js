/** Named attacks resolve separately from red gun lanes. A harpoon in
 * the marked weak point breaks the manoeuvre for the rest of this watch.
 * Its position is committed before the helm or enemy moves. */
import { afterArmour } from './seaThreat.js';

const tactics={
  shell:{name:'Iron facing',desc:'Half powder damage',armour:true},
  dive:{name:'Dive',desc:'Surface guns deal a third',dive:true},
  hook:{name:'Grapnel',desc:'Disable the station',fault:true},
  bolt:{name:'Live water',desc:'3 hull and a fault',hit:3,fault:true},
  flare:{name:'Hot shot',desc:'4 hull through guard',hit:4},
  song:{name:'Death song',desc:'Raise Wake by 18',noise:18},
  board:{name:'Boarders',desc:'Lose one crew next round',crew:1},
  drain:{name:'Leech',desc:'Foe heals 7',heal:7},
  crush:{name:'Crush',desc:'5 hull and a fault',hit:5,fault:true},
  undertow:{name:'Undertow',desc:'6 hull and +15 Wake',hit:6,noise:15},
  swarm:{name:'Razor shoal',desc:'4 hull and pushed aside',hit:4,push:true},
};
const sequences={
  reef:[null,'dive','hook'],
  corsair:[null,'board','shell'],
  eel:['bolt',null,'song'],
  ghost:['dive','song','board'],
  kraken:['hook','crush','dive','board'],
  raider:['board','hook','shell'],
  queen:['shell','board','hook','flare'],
  siren:['song','dive','board','song'],
  ironclad:['shell','flare','bolt'],
  hydra:['drain','hook','crush','drain'],
  admiral:['flare','board','shell','bolt'],
  leviathan:['undertow','crush','dive','song','drain'],
};
const stages=['Awakening','The Rising','Maelstrom','The Heart'];
export const phaseName=b=>b.kind==='leviathan'?((b.phase??0)+1)+'/4 '+stages[b.phase??0]:['Approach','Frenzy','Last stand'][b.phase??0];
export const heart=b=>b.kind==='leviathan' && b.phase===3;
export const boundary=b=>b.kind==='leviathan' && b.boss ? Math.floor(b.maxHp*(3-(b.phase??0))/4) : 0;
export const submerged=b=>boundary(b)>0 && b.hp<=boundary(b);

export function prepareIntent(b,roll) {
  const phase=b.boss ? b.kind==='leviathan' ? Math.min(3,4-Math.ceil(4*b.hp/b.maxHp))
    : Math.min(2,Math.floor(3*(1-b.hp/b.maxHp))) : 0;
  const entered=phase>(b.phase??0);
  b.phase=phase;
  const seq=sequences[b.kind];
  b.intent=seq[(b.round-1+phase)%seq.length];
  if (b.kind==='leviathan' && b.boss) {
    if (phase===0) b.intent=b.round%2?'undertow':'dive';
    if (phase===1) b.intent=b.pierced?'bolt':'shell';
    if (phase===2) b.intent='swarm';
    if (phase===3) b.intent='crush';
  }
  b.mark=b.pos+((roll>>>16)%3-1);
  b.interrupted=false;
  if (entered) {
    // A boss changes formation. The counterattack is announced for
    // a full round before it lands. A chain shot can still stop it.
    b.targets=[b.pos-1,b.pos,b.pos+1];
    b.power+=phase;
  }
  if (phase>=2) b.power++;
}

export function intentOf(b) {
  if (!b.intent || b.interrupted) return null;
  const t=tactics[b.intent];
  if (t.armour || t.dive) return {...t,station:-1};
  const station=[b.pos-b.facing,b.pos,b.pos+b.facing].indexOf(b.mark);
  return {...t,lane:b.mark,station,shift:t.push?(b.pos<=3?1:-1):0};
}
export function intentOK(b) {
  // Old saves made before telegraphs first gain one on the next watch.
  return b.mark===undefined || (Number.isInteger(b.mark) && b.mark>=0 && b.mark<=6 &&
    Number.isInteger(b.phase) && b.phase>=0 && b.phase<=(b.kind==='leviathan'?3:2) && typeof b.interrupted==='boolean' &&
    (b.intent===null || (typeof b.intent==='string' && Object.hasOwn(tactics,b.intent))));
}
export function strikePower(b,hit) {
  if (!hit) return hit;
  hit=afterArmour(b,hit);
  const t=intentOf(b);
  return t?.armour?Math.ceil(hit/2):t?.dive?Math.ceil(hit/3):hit;
}
export function intentText(b) {
  if (submerged(b)) return 'Driven under · Mend stations, then end the round';
  if (b.interrupted) return '◆ Manoeuvre broken';
  const t=intentOf(b);
  if (!t) return '';
  const lane=t.lane===undefined ? '' : ' · '+(t.lane+1)+(t.station<0?' clear':'');
  return t.name+lane+' · '+t.desc+(t.shift?(t.shift>0?' →':' ←'):'')+(heart(b)?' · ◆ +12 hit':' · ◆ interrupts');
}
