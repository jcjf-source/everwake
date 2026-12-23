/** Fixed offset rows of pointy-top hexes. A dot is rock, a dash is
 * ordinary floor. Numbered alcoves hold a cache and a black pearl. */
import { hexDistance } from '../world/hex.js';

function vault(light,rule,grid,names,loot) {
  const rooms=[];
  for(const [r,row] of grid.entries()) for(const [col,mark] of [...row].entries()) {
    if(mark==='.') continue;
    const name=names[mark]??({'-':'Gallery',S:'Daylight',V:'Reliquary',1:loot[0],2:loot[1]})[mark];
    const q=col-Math.floor(r/2);
    rooms.push({id:rooms.length,mark,name,q,r,col});
  }
  for(const a of rooms) a.next=rooms.filter(b=>hexDistance(a,b)===1).map(b=>b.id);
  return {light,rule,rooms,start:rooms.find(a=>a.mark==='S').id};
}

export const VAULTS={
  pines:vault(10,'Shut both pipes before reaching the lung. A gas cloud burns 2 extra oil until its pipe is shut.',[
    '1a--V',
    '-x-y.',
    'S--b-',
    '.2--.',
  ],{a:'Bone pipe',b:'Brass pipe',x:'Bone gas',y:'Brass gas'},['Sawyer’s tin','Bird’s nest']),
  log:vault(14,'Carry both nameboards to the lift, one at a time. A board will not fit through a saw cut.',[
    '.1a-.',
    '-x--2',
    'S-cxV',
    '.--b-',
  ],{a:'Bow board',b:'Stern board',c:'Cage lift',x:'Saw cut'},['Rigging chest','Pilot’s ring']),
  rink:vault(13,'Follow the three reflections in order. Each hex of ice breaks when you leave it.',[
    '1-b--',
    '-a.-V',
    'S---c',
    '.2--.',
  ],{a:'First reflection',b:'Second reflection',c:'Third reflection'},['Frozen till','Face in the ice']),
  anvil:vault(10,'Take a casting at either mould and quench it in a pool. Each step adds 1 heat, pools reset to 0. Reach the die at 2–4 heat.',[
    '.1-wV',
    'w-h--',
    'S--w2',
    '.-h-.',
  ],{w:'Quench pool',h:'Hot mould'},['Wages','Glass bubble']),
  copper:vault(14,'Take both seeds. Knots switch which seeds and gates are open. Return to leaf for the vault.',[
    'a-g-b',
    'gk.kr',
    'S-r-V',
    '.1k2.',
  ],{a:'Leaf seed',b:'Rust seed',k:'Turn knot',g:'Leaf gate',r:'Rust gate'},['Lost shears','Gilt bud']),
  keel:vault(14,'Feed three mouths. Start with two bowls. Each shrine gives one more. Every crossing of a hungry shade costs a bowl.',[
    '.a!b1',
    '-2p.-',
    'S!-.V',
    '.p-c-',
  ],{a:'The cook',b:'The child',c:'The admiral',p:'Bowl shrine','!':'Hungry shade'},['Burial tithe','Salt tear']),
};
