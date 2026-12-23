/** A descent is saved as footsteps. Costs, gates, burdens and treasure
 * are derived from those footsteps for both the preview and the next turn. */
import { VAULTS } from '../data/islandVaults.js';

function start(id) {
  const {start,light}=VAULTS[id];
  return {id,at:start,light,visited:[start],found:'',loot:0,carrying:'',heat:0,rust:false,bowls:2};
}

export function vaultGoal(v) {
  const {found,carrying,heat,rust,bowls}=v;
  switch(v.id) {
    case 'pines': return `${found.length}/2 pipes shut`;
    case 'log': return `${found.length}/2 boards lifted`+(carrying?' · Carrying '+(carrying==='a'?'bow':'stern'):'');
    case 'rink': return `${found.length}/3 reflections`;
    case 'anvil': return (found==='q'?'Quenched':found?'Hot casting':'No casting')+` · Heat ${heat}/4`;
    case 'copper': return `${found.length}/2 seeds · ${rust?'Rust':'Leaf'} open`;
    case 'keel': return `${found.length}/3 fed · ${bowls} bowl${bowls===1?'':'s'}`;
  }
}

// Resolve one neighbouring room without mutating the state. A blocked
// door still has a reason and can be inspected on the floor plan.
function enter(v,room) {
  const {mark:m,id}=room;
  const next={...v,at:id,visited:[...v.visited,id]};
  let cost=1,why='';
  const fresh=!v.visited.includes(id);
  const item='abc'.includes(m) && !v.found.includes(m);
  const exit=m==='V';
  switch(v.id) {
    case 'pines':
      if(item) next.found+=m;
      if((m==='x' && !v.found.includes('a')) || (m==='y' && !v.found.includes('b'))) cost+=2;
      if(exit && v.found.length<2) why='Shut both pipes';
      break;
    case 'log':
      if(item && m!=='c' && !v.carrying) next.carrying=m;
      if(m==='c' && v.carrying) {
        next.found+=v.carrying;
        next.carrying='';
      }
      if(m==='x' && v.carrying) why='Leave the board at the lift first';
      if(exit && v.found.length<2) why='Lift both nameboards';
      break;
    case 'rink':
      if(!fresh) why='Broken ice';
      else if(item) {
        if(m!=='abc'[v.found.length]) why='Find reflection '+(v.found.length+1)+' first';
        else next.found+=m;
      }
      if(exit && v.found.length<3) why='Find all three reflections';
      break;
    case 'anvil':
      next.heat=m==='w'?0:v.heat+1;
      if(m==='h' && !v.found) next.found='h';
      if(m==='w' && v.found) next.found='q';
      if(next.heat>4) why='Too hot · Reach a pool';
      else if(exit && !next.found) why='Take a casting';
      else if(exit && next.found!=='q') why='Quench the casting in a pool';
      else if(exit && next.heat<2) why='Need 2 heat on arrival';
      break;
    case 'copper':
      if(item) next.found+=m;
      if(m==='k') next.rust=!v.rust;
      if(('ga'.includes(m) && v.rust) || ('rb'.includes(m) && !v.rust)) why='Turn a knot first';
      if(exit && v.found.length<2) why='Find both seeds';
      else if(exit && v.rust) why='Turn a knot to leaf';
      break;
    case 'keel':
      if(m==='p' && fresh) next.bowls++;
      if(item || m==='!') {
        if(!next.bowls) why='Need a bowl';
        else next.bowls--;
        if(item) next.found+=m;
      }
      if(exit && v.found.length<3) why='Feed all three mouths';
      break;
  }
  if(m==='1' || m==='2') next.loot|=Number(m);
  next.light-=cost;
  if(!why && next.light<0) why='Not enough oil';
  return {room,cost,why,next:why?null:next};
}

export function vaultMoves(v) {
  const {rooms}=VAULTS[v.id];
  if(rooms[v.at].mark==='V') return [];
  return rooms[v.at].next.map(i=>enter(v,rooms[i]));
}

export function walkVault(id,path) {
  const map=VAULTS[id];
  if(!map || !Array.isArray(path) || path.length>map.light) return null;
  let v=start(id);
  for(const i of path) {
    if(!map.rooms[v.at].next.includes(i) || map.rooms[v.at].mark==='V') return null;
    const {next}=enter(v,map.rooms[i]);
    if(!next) return null;
    v=next;
  }
  return v;
}
