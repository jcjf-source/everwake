import {projects,stations} from './plans.js';

// Disposable numbers for the interaction study. Nothing in here reads a
// campaign save. All three arrangements share this one little inventory.
export const materials=['timber','iron','glass'];
export const alternatives=[
  {id:'rock',name:'Gull Rock',description:'Salvage spars off the beach.'},
  {id:'wreck',name:'Bell Reef',description:'Cut iron from a wreck in the shallows.'},
];
export function createHarbour() {
  const store={voyage:3,repaired:new Set(['beacon','refuge','forge']),stock:[6,4,2]};
  const canBuild=id=>projects.includes(id)&&!store.repaired.has(id)&&
    stations[id].cost.every((n,i)=>store.stock[i]>=n);
  function build(id){
    if(!canBuild(id))return false;
    store.stock=store.stock.map((n,i)=>n-stations[id].cost[i]);
    store.repaired.add(id);
    return true;
  }
  function fresh() {
    store.repaired.clear();
    store.stock=[7,4,2];
    store.voyage=1;
  }
  function active(when){
    if(when==='ruins')return new Set();
    if(when==='lit')return new Set(projects);
    return store.repaired;
  }
  return {store,active,build,canBuild,fresh,
    land(route){
      if(!alternatives.some(r=>r.id===route))throw Error('Unknown passage');
      const result=passage(store.repaired,route);
      store.stock=store.stock.map((n,i)=>n+result.cargo[i]);
      store.voyage++;
      return result;
    },
  };
}
export function passage(lit,route) {
  const wreck=route==='wreck';
  const cargo=wreck?[2,4,1]:[5,2,1];
  const notes=[];
  if(lit.has('beacon')) {
    notes.push(['beacon','The light picked out a squall. You passed behind it with the cargo dry.']);
  } else if(!wreck){
    notes.push(['boat','A squall took two lengths of timber off the foredeck.']);
    cargo[0]-=2;
  }
  if(lit.has('yard')) {
    notes.push(['yard','The spare kit held the winch together. You brought the iron home.']);
  } else if(wreck){
    notes.push(['boat','A broken winch cost one bar of iron.']);
    cargo[1]--;
  }
  if(lit.has('forge')) {
    notes.push(['forge','Tack cost one less crew. The free hand brought up another bar of iron.']);
    cargo[1]++;
  }
  if(lit.has('chart')){
    notes.push(['chart','Your chart led to a second wreck. You towed two sound beams home.']);
    cargo[0]+=2;
  }
  if(lit.has('refuge')){
    notes.push(['refuge','Nell knew a beach where sea glass still catches the light. You found two pieces.']);
    cargo[2]+=2;
  }
  return {cargo,notes};
}
